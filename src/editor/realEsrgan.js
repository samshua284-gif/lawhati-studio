import {upscaleRgbaWithSession} from './realEsrganCore.js';

let runtimePromise;
let sessionPromise;

async function getRuntime() {
  if (!runtimePromise) {
    runtimePromise = import('onnxruntime-web').then((ort) => {
      // Keep the proven single-threaded SIMD runtime, but proxy inference to a worker
      // so long WASM runs do not block Android WebView input and rendering.
      ort.env.wasm.numThreads = 1;
      ort.env.wasm.proxy = false;
      ort.env.wasm.wasmPaths = new URL(
        `${import.meta.env.BASE_URL}onnxruntime/`, window.location.origin,
      ).href;
      return ort;
    }).catch((error) => {
      runtimePromise = null;
      throw error;
    });
  }
  return runtimePromise;
}

export async function upscaleRgbaWithRealEsrgan(
  rgba, width, height, outputWidth, outputHeight, modelUrl, onProgress = () => {}, control = {},
) {
  if (control.cancelled) { const error = new Error('Enhancement cancelled'); error.name = 'AbortError'; throw error; }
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
  if (control.cancelled) { const error = new Error('Enhancement cancelled'); error.name = 'AbortError'; throw error; }
  return upscaleRgbaWithSession(ort, session, rgba, width, height, outputWidth, outputHeight, onProgress, control);
}
