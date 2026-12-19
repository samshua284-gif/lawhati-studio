const TILE = 128;
const OVERLAP = 16;
const STRIDE = TILE - OVERLAP * 2;
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const starts = (length) => {
  if (length <= TILE) return [0];
  const result = [];
  for (let p = 0; p < length; p += STRIDE) result.push(p);
  return result;
};

export async function upscaleRgbaWithSession(
  ort, session, rgba, width, height, outputWidth, outputHeight, onProgress = () => {}, control = {},
) {
  if (!(rgba instanceof Uint8ClampedArray) || rgba.length !== width * height * 4) throw new Error('Invalid RGBA input buffer');
  if (Math.ceil(outputWidth / 4) !== width || Math.ceil(outputHeight / 4) !== height) throw new Error('Input dimensions must match the requested x4 output');
  const inputName = session.inputNames[0], outputName = session.outputNames[0];
  if (!inputName || !outputName) throw new Error('Unexpected ONNX model signature');
  const xs = starts(width), ys = starts(height), total = xs.length * ys.length;
  const output = new Uint8ClampedArray(outputWidth * outputHeight * 4);
  const input = new Float32Array(3 * TILE * TILE);
  const inputPlane = TILE * TILE, outputPlane = inputPlane * 16;
  let completed = 0;

  const checkpoint = async () => {
    if (control.cancelled) { const error = new Error('Enhancement cancelled'); error.name = 'AbortError'; throw error; }
    while (control.paused && !control.cancelled) await new Promise((resolve) => setTimeout(resolve, 40));
    if (control.cancelled) { const error = new Error('Enhancement cancelled'); error.name = 'AbortError'; throw error; }
  };

  for (const y0 of ys) for (const x0 of xs) {
    await checkpoint();
    for (let y = 0; y < TILE; y++) {
      const sy = clamp(y0 + y, 0, height - 1);
      for (let x = 0; x < TILE; x++) {
        const sx = clamp(x0 + x, 0, width - 1), src = (sy * width + sx) * 4, p = y * TILE + x;
        input[p] = rgba[src] / 255;
        input[inputPlane + p] = rgba[src + 1] / 255;
        input[2 * inputPlane + p] = rgba[src + 2] / 255;
      }
    }
    // Report the tile about to run, then yield once so Android WebView can
    // paint the status before the synchronous WASM inference begins.
    onProgress(completed, total, 'processing');
    await new Promise((resolve) => setTimeout(resolve, 0));
    await checkpoint();
    const tensor = new ort.Tensor('float32', input, [1, 3, TILE, TILE]);
    const result = await session.run({ [inputName]: tensor });
    // Pause/stop immediately after the active WASM inference returns, before copying its output.
    await checkpoint();
    const out = result[outputName];
    if (!out?.data || out.dims?.length !== 4 || out.dims[0] !== 1 || out.dims[1] !== 3 ||
        out.dims[2] !== TILE * 4 || out.dims[3] !== TILE * 4) throw new Error('Unexpected Real-ESRGAN output tensor');
    const left = x0 > 0 ? OVERLAP : 0, top = y0 > 0 ? OVERLAP : 0;
    const right = x0 + TILE < width ? OVERLAP : 0, bottom = y0 + TILE < height ? OVERLAP : 0;
    const cropX = left * 4, cropY = top * 4;
    const copyW = Math.max(0, Math.min((TILE - left - right) * 4, outputWidth - (x0 + left) * 4));
    const copyH = Math.max(0, Math.min((TILE - top - bottom) * 4, outputHeight - (y0 + top) * 4));
    const dstX = (x0 + left) * 4, dstY = (y0 + top) * 4, values = out.data;
    for (let y = 0; y < copyH; y++) {
      const outY = cropY + y, dstRow = ((dstY + y) * outputWidth + dstX) * 4;
      for (let x = 0; x < copyW; x++) {
        const p = outY * TILE * 4 + cropX + x, di = dstRow + x * 4;
        output[di] = clamp(Math.round(values[p] * 255), 0, 255);
        output[di + 1] = clamp(Math.round(values[outputPlane + p] * 255), 0, 255);
        output[di + 2] = clamp(Math.round(values[2 * outputPlane + p] * 255), 0, 255);
        output[di + 3] = 255;
      }
      // Break the large RGBA copy into small slices so WebView can process taps,
      // render customization panels, and observe pause/stop requests.
      if (y % 16 === 15) {
        await checkpoint();
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
    }
    completed++;
    onProgress(completed, total, 'completed');
    // Yield after every tile so Android WebView can paint progress and process pause/stop taps.
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  return output;
}
