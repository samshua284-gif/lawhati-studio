import wasmUrl from 'onnxruntime-web/dist/ort-wasm-simd-threaded.wasm?url';
import mjsUrl from 'onnxruntime-web/dist/ort-wasm-simd-threaded.mjs?url';

const TILE = 128;
const OVERLAP = 16;
const STRIDE = TILE - OVERLAP * 2;
let sessionPromise;

async function getSession(modelUrl) {
  if (!sessionPromise) {
    sessionPromise = (async () => {
      const ort = await import('onnxruntime-web');
      ort.env.wasm.numThreads = 1;
      ort.env.wasm.simd = true;
      ort.env.wasm.wasmPaths = { wasm: wasmUrl, mjs: mjsUrl };
      return ort.InferenceSession.create(modelUrl, {
        executionProviders: ['wasm'],
        graphOptimizationLevel: 'all',
      });
    })().catch((error) => {
      sessionPromise = null;
      throw error;
    });
  }
  return sessionPromise;
}

const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const starts = (length) => {
  if (length <= TILE) return [0];
  const result = [];
  for (let p = 0; p < length; p += STRIDE) result.push(p);
  return result;
};

/**
 * Runs the fixed 128x128 Real-ESRGAN x4 model over RGBA pixels.
 * Input pixels must be the image already resized to the desired output / 4.
 * Tiles overlap to reduce visible seams. The returned buffer is RGB-upscaled
 * to exactly outputWidth x outputHeight; alpha is initialized opaque and
 * should be restored by the caller when the source contains transparency.
 */
export async function upscaleRgbaWithRealEsrgan(
  rgba, width, height, outputWidth, outputHeight, modelUrl, onProgress = () => {},
) {
  if (!(rgba instanceof Uint8ClampedArray) || rgba.length !== width * height * 4) {
    throw new Error('Invalid RGBA input buffer');
  }
  if (Math.ceil(outputWidth / 4) !== width || Math.ceil(outputHeight / 4) !== height) {
    throw new Error('Input dimensions must match the requested x4 output');
  }

  const session = await getSession(modelUrl);
  const inputName = session.inputNames[0];
  const outputName = session.outputNames[0];
  if (!inputName || !outputName) throw new Error('Unexpected ONNX model signature');

  const xs = starts(width);
  const ys = starts(height);
  const total = xs.length * ys.length;
  const output = new Uint8ClampedArray(outputWidth * outputHeight * 4);
  const input = new Float32Array(3 * TILE * TILE);

  let completed = 0;
  for (const y0 of ys) {
    for (const x0 of xs) {
      // Replicate edge pixels when a source image is smaller than a model tile.
      for (let y = 0; y < TILE; y++) {
        const sy = clamp(y0 + y, 0, height - 1);
        for (let x = 0; x < TILE; x++) {
          const sx = clamp(x0 + x, 0, width - 1);
          const src = (sy * width + sx) * 4;
          const p = y * TILE + x;
          input[p] = rgba[src] / 255;
          input[TILE * TILE + p] = rgba[src + 1] / 255;
          input[2 * TILE * TILE + p] = rgba[src + 2] / 255;
        }
      }

      const tensor = new (await import('onnxruntime-web')).Tensor('float32', input, [1, 3, TILE, TILE]);
      const result = await session.run({ [inputName]: tensor });
      const out = result[outputName];
      if (!out?.data || out.dims?.length !== 4 ||
          out.dims[0] !== 1 || out.dims[1] !== 3 ||
          out.dims[2] !== TILE * 4 || out.dims[3] !== TILE * 4) {
        throw new Error('Unexpected Real-ESRGAN output tensor');
      }

      const left = x0 > 0 ? OVERLAP : 0;
      const top = y0 > 0 ? OVERLAP : 0;
      const right = x0 + TILE < width ? OVERLAP : 0;
      const bottom = y0 + TILE < height ? OVERLAP : 0;
      const cropX = left * 4;
      const cropY = top * 4;
      const copyW = Math.max(0, Math.min((TILE - left - right) * 4, outputWidth - (x0 + left) * 4));
      const copyH = Math.max(0, Math.min((TILE - top - bottom) * 4, outputHeight - (y0 + top) * 4));
      const dstX = (x0 + left) * 4;
      const dstY = (y0 + top) * 4;
      const plane = TILE * TILE * 16;
      const values = out.data;
      for (let y = 0; y < copyH; y++) {
        const outY = cropY + y;
        const dstRow = ((dstY + y) * outputWidth + dstX) * 4;
        for (let x = 0; x < copyW; x++) {
          const p = outY * TILE * 4 + cropX + x;
          const di = dstRow + x * 4;
          output[di] = clamp(Math.round(values[p] * 255), 0, 255);
          output[di + 1] = clamp(Math.round(values[plane + p] * 255), 0, 255);
          output[di + 2] = clamp(Math.round(values[plane * 2 + p] * 255), 0, 255);
          output[di + 3] = 255;
        }
      }

      completed++;
      onProgress(completed, total);
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  }
  return output;
}
