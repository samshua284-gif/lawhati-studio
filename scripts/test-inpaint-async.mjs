// Freeze regression test (2026-12-19): Hilal reported the app hangs when
// removing the selected blemish. The old synchronous solve rescanned the
// repair bounding box every relaxation iteration; a long diagonal stroke
// on a 4000x3000 image measured 1402ms as ONE main-thread block on a fast
// host (several seconds frozen on a phone). inpaintAsync must keep every
// event-loop gap short, report progress to 100%, honour cancellation, and
// keep the fill accurate. Also guards the picker-box background Hilal
// ordered: slightly transparent white, readable text.
import { readFileSync } from 'node:fs';
import { inpaintAsync } from '../src/editor/inpaint.js';

let failed = 0;
const check = (name, ok, detail) => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}: ${detail}`);
  if (!ok) failed++;
};

function gradientImage(w, h) {
  const d = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const k = (y * w + x) * 4;
    d[k] = 100 + x / w * 80; d[k + 1] = 120 + y / h * 60; d[k + 2] = 140; d[k + 3] = 255;
  }
  return { data: d, width: w, height: h };
}

// Long diagonal stroke, 4000x3000, ~37k selected pixels, huge bounding box.
{
  const w = 4000, h = 3000, mask = new Uint8Array(w * h);
  for (let t = 0; t <= 1; t += 0.0001) {
    const cx = 200 + t * 3600, cy = 200 + t * 2600;
    for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++)
      if (x * x + y * y <= 16) mask[Math.round(cy + y) * w + Math.round(cx + x)] = 1;
  }
  let selected = 0; for (const v of mask) if (v) selected++;
  const image = gradientImage(w, h);
  let last = performance.now(), maxGap = 0;
  const iv = setInterval(() => { const now = performance.now(); maxGap = Math.max(maxGap, now - last); last = now; }, 5);
  const t0 = performance.now();
  const progress = [];
  const out = await inpaintAsync(image, mask, w, h, { onProgress: p => progress.push(p) });
  const ms = performance.now() - t0;
  clearInterval(iv);
  let err = 0, n = 0;
  for (let i = 0; i < mask.length; i++) if (mask[i]) {
    const x = i % w, y = (i / w) | 0, k = i * 4;
    err += Math.abs(out.data[k] - (100 + x / w * 80)) + Math.abs(out.data[k + 1] - (120 + y / h * 60));
    n++;
  }
  check('large diagonal async', maxGap < 120 && progress[progress.length - 1] === 1 && err / n / 2 <= 2,
    `selected=${selected} total=${ms.toFixed(0)}ms maxLoopGap=${maxGap.toFixed(0)}ms progressCalls=${progress.length} meanErr=${(err / n / 2).toFixed(2)}`);

  // Cancellation rejects promptly with AbortError and applies nothing.
  const controller = new AbortController();
  setTimeout(() => controller.abort(), 40);
  const tc = performance.now();
  let cancelOk = false;
  try { await inpaintAsync(image, mask, w, h, { signal: controller.signal }); }
  catch (e) { cancelOk = e.name === 'AbortError'; }
  check('cancellation', cancelOk && performance.now() - tc < 1000,
    `rejected after ${(performance.now() - tc).toFixed(0)}ms`);
}

// Wide blob selection on a large image stays accurate and non-blocking.
{
  const w = 2000, h = 1500, mask = new Uint8Array(w * h);
  for (let y = 650; y < 820; y++) for (let x = 900; x < 1070; x++) mask[y * w + x] = 1;
  const image = gradientImage(w, h);
  const t0 = performance.now();
  const out = await inpaintAsync(image, mask, w, h);
  const ms = performance.now() - t0;
  let err = 0, n = 0;
  for (let i = 0; i < mask.length; i++) if (mask[i]) {
    const x = i % w, y = (i / w) | 0, k = i * 4;
    err += Math.abs(out.data[k] - (100 + x / w * 80)) + Math.abs(out.data[k + 1] - (120 + y / h * 60));
    n++;
  }
  check('wide blob async', ms < 2000 && err / n / 2 <= 2, `total=${ms.toFixed(0)}ms meanErr=${(err / n / 2).toFixed(2)}`);
}

// Picker box: slightly transparent white background, readable label.
{
  const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');
  const ok = /\.upload-placeholder\{[^}]*background:rgba\(255,255,255,\.14\)/.test(css)
    && /\.upload-placeholder small\{color:#d8cbb2\}/.test(css);
  check('picker box background', ok, 'rgba(255,255,255,.14) with light label colour');
  const retouch = readFileSync(new URL('../src/editor/RetouchEditor.jsx', import.meta.url), 'utf8');
  check('retouch uses async removal', retouch.includes('inpaintAsync') && retouch.includes('إلغاء الإزالة'),
    'progress + cancel wired in RetouchEditor');
}

if (failed) { console.error(`test-inpaint-async: ${failed} failing case(s)`); process.exit(1); }
console.log('test-inpaint-async: all cases pass');
