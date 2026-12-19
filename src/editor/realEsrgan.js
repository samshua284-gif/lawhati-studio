import {upscaleRgbaWithSession} from './realEsrganCore.js';

let runtimePromise;
let sessionPromise;

async function getRuntime() {
  if (!runtimePromise) {
    runtimePromise = import('onnxruntime-web').then((ort) => {
      // ORT 1.18.0 retains the non-threaded SIMD binary. ORT 1.19+ removed it
      // and defaults to pthread/SAB, which is not reliable in Android WebView.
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
