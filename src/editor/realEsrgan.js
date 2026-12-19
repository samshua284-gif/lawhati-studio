import {upscaleRgbaWithSession} from './realEsrganCore.js';

let runtimePromise;
let sessionPromise;

async function getRuntime() {
  if (!runtimePromise) {
    runtimePromise = import('onnxruntime-web').then((ort) => {
      ort.env.wasm.numThreads = 1;
      ort.env.wasm.simd = true;
      // These files are copied from the pinned npm package into public/ by CI.
      ort.env.wasm.wasmPaths = new URL(`${import.meta.env.BASE_URL}onnxruntime/`, window.location.origin).href;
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
