import wasmUrl from 'onnxruntime-web/dist/ort-wasm-simd-threaded.wasm?url';
import mjsUrl from 'onnxruntime-web/dist/ort-wasm-simd-threaded.mjs?url';
import {upscaleRgbaWithSession} from './realEsrganCore.js';

let runtimePromise;
let sessionPromise;

async function getRuntime() {
  if (!runtimePromise) {
    runtimePromise = import('onnxruntime-web').then((ort) => {
      ort.env.wasm.numThreads = 1;
      ort.env.wasm.simd = true;
      ort.env.wasm.wasmPaths = {wasm: wasmUrl, mjs: mjsUrl};
      return ort;
    });
  }
  return runtimePromise;
}

export async function upscaleRgbaWithRealEsrgan(
  rgba, width, height, outputWidth, outputHeight, modelUrl, onProgress = () => {},
) {
  const ort = await getRuntime();
  if (!sessionPromise) {
    sessionPromise = ort.InferenceSession.create(modelUrl, {
      executionProviders: ['wasm'],
      graphOptimizationLevel: 'all',
    }).catch((error) => {
      sessionPromise = null;
      throw error;
    });
  }
  const session = await sessionPromise;
  return upscaleRgbaWithSession(ort, session, rgba, width, height, outputWidth, outputHeight, onProgress);
}
