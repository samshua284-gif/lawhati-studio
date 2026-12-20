// Measured regression test for blemish removal (2026-12-19).
// Hilal reported a faint dark shadow / patch beside the removal. Baseline
// (old one-pass layer diffusion) mean error inside the mask: light gradient
// 54.4, skin 20.2, strong edge 32.0, large blemish 48.2, transparency 34.4,
// under-painted mask 168.2 (all /255, premultiplied). Thresholds below sit
// far under the baseline and above the fixed algorithm's measured values
// (0.02 / 2.66 / 1.21 / 0.07 / 2.11 / 0) so a regression to rim-contaminated
// diffusion fails loudly.
import { inpaint } from '../src/editor/inpaint.js';

const noise = (x, y, s) => { const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return ((v - Math.floor(v)) - 0.5) * 2 * s; };

function makeCase(W, H, cleanFn, bx, by, br, bcol, maskR, alphaFn) {
  const clean = new Uint8ClampedArray(W * H * 4), dirty = new Uint8ClampedArray(W * H * 4), mask = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, k = i * 4, c = cleanFn(x, y);
    clean[k] = c[0]; clean[k + 1] = c[1]; clean[k + 2] = c[2]; clean[k + 3] = alphaFn ? alphaFn(x, y) : 255;
    const d = Math.hypot(x - bx, y - by), t = Math.max(0, Math.min(1, (br + 0.75 - d) / 1.5));
    for (let ch = 0; ch < 3; ch++) dirty[k + ch] = clean[k + ch] * (1 - t) + bcol[ch] * t;
    dirty[k + 3] = clean[k + 3];
    if (d <= maskR) mask[i] = 1;
  }
  return { W, H, clean, dirty, mask, bx, by, br };
}

function metrics(c, out) {
  let inErr = 0, inN = 0, ringErr = 0, ringN = 0, maxDark = 0, farErr = 0, farN = 0;
  for (let y = 0; y < c.H; y++) for (let x = 0; x < c.W; x++) {
    const i = y * c.W + x, k = i * 4, d = Math.hypot(x - c.bx, y - c.by);
    let e = 0, dark = 0;
    for (let ch = 0; ch < 3; ch++) {
      const o = out[k + ch] * out[k + 3] / 255, cl = c.clean[k + ch] * c.clean[k + 3] / 255;
      e += Math.abs(o - cl); dark = Math.max(dark, cl - o);
    }
    e /= 3;
    if (c.mask[i]) { inErr += e; inN++; }
    else if (d <= c.br + 3.5) { ringErr += e; ringN++; maxDark = Math.max(maxDark, dark); }
    else { farErr += e; farN++; }
  }
  return { inside: inErr / inN, ring: ringErr / ringN, maxDark, far: farErr / farN };
}

const cases = [
  ['light gradient', makeCase(160, 120, (x, y) => [205 + x * 0.18, 215 + y * 0.15, 225 + x * 0.08], 80, 60, 11, [55, 45, 40], 11), { inside: 2, ring: 2, maxDark: 8 }],
  ['skin + texture', makeCase(160, 120, (x, y) => { const n = noise(x, y, 5); return [198 + x * 0.12 + n, 150 + y * 0.1 + n, 118 + n]; }, 80, 60, 10, [120, 55, 45], 10), { inside: 6, ring: 5, maxDark: 15 }],
  ['strong edge', makeCase(160, 120, x => x < 80 ? [85, 90, 100] : [225, 228, 232], 80, 60, 10, [40, 40, 40], 10), { inside: 6, ring: 4, maxDark: 15 }],
  ['large blemish', makeCase(220, 170, (x, y) => [190 + x * 0.2, 200 + y * 0.18, 210], 110, 85, 26, [70, 60, 55], 26), { inside: 2, ring: 2, maxDark: 8 }],
  ['transparency', makeCase(160, 120, () => [240, 240, 240], 80, 60, 11, [30, 30, 30], 11, x => x < 80 ? 0 : 255), { inside: 8, ring: 4, maxDark: 20 }],
  ['under-painted mask', makeCase(160, 120, () => [215, 220, 225], 80, 60, 12, [60, 50, 45], 10), { inside: 2, ring: 2, maxDark: 8 }],
];

let failed = 0;
for (const [name, c, limit] of cases) {
  const out = inpaint({ data: new Uint8ClampedArray(c.dirty) }, c.mask, c.W, c.H);
  const m = metrics(c, out.data);
  const ok = m.inside <= limit.inside && m.ring <= limit.ring && m.maxDark <= limit.maxDark && m.far === 0;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}: inside=${m.inside.toFixed(2)} ring=${m.ring.toFixed(2)} maxDarkRing=${m.maxDark.toFixed(1)} far=${m.far}`);
  if (!ok) failed++;
}

// Performance guard: 2000x1500, ~9.5k mask pixels must stay well under 1s.
{
  const c = makeCase(2000, 1500, x => [200 + x * 0.01, 205, 210], 1000, 750, 55, [60, 50, 45], 55);
  const t0 = performance.now();
  const out = inpaint({ data: new Uint8ClampedArray(c.dirty) }, c.mask, c.W, c.H);
  const ms = performance.now() - t0, m = metrics(c, out.data);
  const ok = ms < 1000 && m.inside <= 2;
  console.log(`${ok ? 'PASS' : 'FAIL'} large image: ${ms.toFixed(0)}ms inside=${m.inside.toFixed(2)}`);
  if (!ok) failed++;
}

if (failed) { console.error(`test-inpaint: ${failed} failing case(s)`); process.exit(1); }
console.log('test-inpaint: all cases pass');
