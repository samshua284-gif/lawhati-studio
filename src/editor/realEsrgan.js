import {upscaleRgbaWithSession} from './realEsrganCore.js';

let runtimePromise;
let sessionPromise;

async function getRuntime() {
  if (!runtimePromise) {
    runtimePromise = import('onnxruntime-web').then((ort) => {
      // Android System WebView is not guaranteed to be cross-origin isolated.
      // Pin the single-threaded SIMD binaries so inference does not depend on
      // SharedArrayBuffer / pthread support.
      ort.env.wasm.numThreads = 1;
      ort.env.wasm.simd = true;
      ort.env.wasm.proxy = false;
      const base = new URL(`${import.meta.env.BASE_URL}onnxruntime/`, window.location.origin);
      ort.env.wasm.wasmPaths = {
        wasm: new URL('ort-wasm-simd.wasm', base).href,
        mjs: new URL('ort-wasm-simd.mjs', base).href,
      };
      return ort;
    }).catch((error) => {
      runtimePromise = null;
      throw error;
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
