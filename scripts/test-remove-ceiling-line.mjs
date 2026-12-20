// 0.2.70 (Hilal): removing the tilted air conditioner in 0.2.69 left
// its brown rectangular ghost on the wall under the ceiling line.
// Scene like his screenshot: cream wall, blue/green mural ceiling,
// tilted wooden trim band between them, tilted element box crossing
// the trim. The fill must continue wall, trim and ceiling each on
// its own side: low RMSE against ground truth and almost no brown
// excess where the ground truth is wall.
import { inpaintAsync } from '../src/editor/inpaint.js';

let failed = 0;
const check = (name, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}: ${detail}`); if (!ok) failed++; };

function scene(W, H, cyFrac) {
  const gt = new Uint8ClampedArray(W * H * 4), data = new Uint8ClampedArray(W * H * 4), mask = new Uint8Array(W * H);
  let seed = 11; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const lineY = x => H * 0.34 - (x / W) * H * 0.07;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const k = (y * W + x) * 4;
    const tex = Math.sin(x * 0.11) * Math.cos(y * 0.09) * 4 + (rnd() - 0.5) * 7;
    const ly = lineY(x);
    if (y < ly - 14) {
      const blob = Math.sin(x * 0.012 + Math.sin(y * 0.02) * 2) * 0.5 + 0.5;
      gt[k] = 70 + blob * 40 + tex; gt[k + 1] = 150 + blob * 45 + tex; gt[k + 2] = 205 - blob * 55 + tex;
    } else if (y < ly + 14) { gt[k] = 150 + tex; gt[k + 1] = 102 + tex; gt[k + 2] = 55 + tex; }
    else { const g = y / H; gt[k] = 232 - g * 18 + tex; gt[k + 1] = 210 - g * 16 + tex; gt[k + 2] = 160 - g * 12 + tex; }
    gt[k + 3] = 255;
  }
  data.set(gt);
  const cx = W * 0.72, cy = H * cyFrac, hw = W * 0.17, hh = H * 0.038;
  const ang = -10 * Math.PI / 180, cos = Math.cos(ang), sin = Math.sin(ang);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const dx = x - cx, dy = y - cy, u = dx * cos + dy * sin, v = -dx * sin + dy * cos;
    const k = (y * W + x) * 4;
    if (Math.abs(u) < hw && Math.abs(v) < hh + 10 && v > hh - 2) { data[k] = 190; data[k + 1] = 165; data[k + 2] = 130; }
    if (Math.abs(u) < hw && Math.abs(v) < hh) { data[k] = 242; data[k + 1] = 240; data[k + 2] = 238; }
    if (Math.abs(u) < hw + 16 && Math.abs(v) < hh + 16) mask[y * W + x] = 1;
  }
  return { gt, data, mask };
}

for (const cyFrac of [0.325, 0.355, 0.385]) {
  const W = 1200, H = 1600, { gt, data, mask } = scene(W, H, cyFrac);
  let lastP = 0, monotonic = true;
  const out = await inpaintAsync({ data }, mask, W, H, {
    element: true,
    onProgress: p => { if (p < lastP) monotonic = false; lastP = p; },
  });
  let se = 0, n = 0, brown = 0;
  for (let i = 0; i < W * H; i++) {
    if (!mask[i]) continue;
    const k = i * 4;
    for (let c = 0; c < 3; c++) { const d = out.data[k + c] - gt[k + c]; se += d * d; }
    if ((out.data[k] - out.data[k + 2]) - (gt[k] - gt[k + 2]) > 35) brown++;
    n++;
  }
  const rmse = Math.sqrt(se / (n * 3));
  check(`ceiling-line cy=${cyFrac} no ghost`, rmse < 12 && brown / n < 0.02,
    `RMSE=${rmse.toFixed(2)} brownExcess=${(100 * brown / n).toFixed(2)}% (0.2.69: RMSE 39, brown 3.5%)`);
  check(`ceiling-line cy=${cyFrac} progress`, monotonic && lastP === 1, `monotonic=${monotonic}`);
}

// 0.2.71: Hilal's tilted box covers the unit but not its shadow /
// beige lower edge, and the unit sits near the right image edge.
// The mask must grow over the connected shadow itself (fill inside
// the box was already RMSE 5.8; the shadow outside was 79.8% gross).
{
  const W = 1200, H = 1600;
  const gt = new Uint8ClampedArray(W * H * 4), data = new Uint8ClampedArray(W * H * 4);
  const mask = new Uint8Array(W * H), truth = new Uint8Array(W * H);
  let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const lineY = x => H * 0.30 - (x / W) * H * 0.085;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const k = (y * W + x) * 4, tex = Math.sin(x * 0.13) * Math.cos(y * 0.1) * 4 + (rnd() - 0.5) * 8, ly = lineY(x);
    if (y < ly - 16) {
      const blob = Math.sin(x * 0.014 + Math.sin(y * 0.025) * 2.4) * 0.5 + 0.5;
      const green = Math.max(0, Math.sin(x * 0.006 + 1.2)) * Math.max(0, 1 - y / (H * 0.3));
      gt[k] = 55 + blob * 45 + green * 20 + tex; gt[k + 1] = 135 + blob * 55 + green * 55 + tex; gt[k + 2] = 205 - blob * 70 - green * 80 + tex;
    } else if (y < ly + 16) { gt[k] = 145 + tex; gt[k + 1] = 96 + tex; gt[k + 2] = 48 + tex; }
    else { const g = y / H; gt[k] = 235 - g * 20 + tex; gt[k + 1] = 214 - g * 18 + tex; gt[k + 2] = 164 - g * 14 + tex; }
    gt[k + 3] = 255;
  }
  data.set(gt);
  const cx = W * 0.79, cy = H * 0.315, hw = W * 0.185, hh = H * 0.034;
  const ang = -8 * Math.PI / 180, cos = Math.cos(ang), sin = Math.sin(ang);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const dx = x - cx, dy = y - cy, u = dx * cos + dy * sin, v = -dx * sin + dy * cos, k = (y * W + x) * 4;
    if (Math.abs(u - 14) < hw + 8 && v > hh - 4 && v < hh + 38) { data[k] = 185; data[k + 1] = 160; data[k + 2] = 125; truth[y * W + x] = 1; }
    if (Math.abs(u) < hw && Math.abs(v) < hh) {
      data[k] = 243; data[k + 1] = 241; data[k + 2] = 239; truth[y * W + x] = 1;
      if (v > hh - 12) { data[k] = 205; data[k + 1] = 190; data[k + 2] = 170; }
    }
    if (Math.abs(u + 10) < hw - 6 && Math.abs(v + 8) < hh - 2) mask[y * W + x] = 1;
  }
  const out = await inpaintAsync({ data }, mask, W, H, { element: true });
  let se = 0, n = 0, gross = 0;
  for (let i = 0; i < W * H; i++) {
    if (!truth[i]) continue;
    const k = i * 4;
    for (let c = 0; c < 3; c++) { const d = out.data[k + c] - gt[k + c]; se += d * d; }
    if (Math.abs(out.data[k] - gt[k]) + Math.abs(out.data[k + 1] - gt[k + 1]) + Math.abs(out.data[k + 2] - gt[k + 2]) > 90) gross++;
    n++;
  }
  const rmse = Math.sqrt(se / (n * 3));
  check('tight box + shadow outside, near edge', rmse < 8 && gross / n < 0.01,
    `RMSE=${rmse.toFixed(2)} gross=${(100 * gross / n).toFixed(2)}% (0.2.70: RMSE 23.53, gross 28.55%)`);
}

// 0.2.72: Hilal fitted the box exactly on the unit at 14° and the
// ghost remained — «الظل العلوي ينعكس على مكان الازاله». Element
// steeper than the ceiling line (-14° vs -6.5°), top crossing the
// trim, near the right edge, mask exactly the element (no padding).
// The fill must not reflect the mural/trim from far along the line:
// measured before the fix RMSE 12.03, gross 4.96%, brown 3.02%.
{
  const W = 1200, H = 1600;
  const gt = new Uint8ClampedArray(W * H * 4), data = new Uint8ClampedArray(W * H * 4);
  const mask = new Uint8Array(W * H), truth = new Uint8Array(W * H);
  let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const slope = Math.tan(-6.5 * Math.PI / 180);
  const lineY = x => H * 0.30 + slope * (x - W * 0.5);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const k = (y * W + x) * 4, tex = Math.sin(x * 0.13) * Math.cos(y * 0.1) * 4 + (rnd() - 0.5) * 8, ly = lineY(x);
    if (y < ly - 16) {
      const blob = Math.sin(x * 0.014 + Math.sin(y * 0.025) * 2.4) * 0.5 + 0.5;
      const green = Math.max(0, Math.sin(x * 0.006 + 1.2)) * Math.max(0, 1 - y / (H * 0.3));
      gt[k] = 55 + blob * 45 + green * 20 + tex; gt[k + 1] = 135 + blob * 55 + green * 55 + tex; gt[k + 2] = 205 - blob * 70 - green * 80 + tex;
    } else if (y < ly + 16) { gt[k] = 145 + tex; gt[k + 1] = 96 + tex; gt[k + 2] = 48 + tex; }
    else { const g = y / H; gt[k] = 235 - g * 20 + tex; gt[k + 1] = 214 - g * 18 + tex; gt[k + 2] = 164 - g * 14 + tex; }
    gt[k + 3] = 255;
  }
  data.set(gt);
  const cx = W * 0.78, cy = lineY(cx) + 26, hw = W * 0.19, hh = H * 0.035;
  const ang = -14 * Math.PI / 180, cos = Math.cos(ang), sin = Math.sin(ang);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const dx = x - cx, dy = y - cy, u = dx * cos + dy * sin, v = -dx * sin + dy * cos, k = (y * W + x) * 4;
    if (Math.abs(u - 14) < hw + 8 && v > hh - 4 && v < hh + 38) { data[k] = 185; data[k + 1] = 160; data[k + 2] = 125; truth[y * W + x] = 1; }
    if (Math.abs(u) < hw && Math.abs(v) < hh) {
      data[k] = 243; data[k + 1] = 241; data[k + 2] = 239; truth[y * W + x] = 1; mask[y * W + x] = 1;
      if (v > hh - 12) { data[k] = 205; data[k + 1] = 190; data[k + 2] = 170; }
      if (Math.abs(v) < 4) { data[k] = 120; data[k + 1] = 115; data[k + 2] = 110; }
    }
  }
  const out = await inpaintAsync({ data }, mask, W, H, { element: true });
  let se = 0, n = 0, gross = 0, brown = 0;
  for (let i = 0; i < W * H; i++) {
    if (!truth[i]) continue;
    const k = i * 4;
    for (let c = 0; c < 3; c++) { const d = out.data[k + c] - gt[k + c]; se += d * d; }
    if (Math.abs(out.data[k] - gt[k]) + Math.abs(out.data[k + 1] - gt[k + 1]) + Math.abs(out.data[k + 2] - gt[k + 2]) > 90) gross++;
    if ((out.data[k] - out.data[k + 2]) - (gt[k] - gt[k + 2]) > 35) brown++;
    n++;
  }
  const rmse = Math.sqrt(se / (n * 3));
  check('exact-fit 14° box crossing trim, near edge', rmse < 11.5 && gross / n < 0.04 && brown / n < 0.035,
    `RMSE=${rmse.toFixed(2)} gross=${(100 * gross / n).toFixed(2)}% brown=${(100 * brown / n).toFixed(2)}% (0.2.71: RMSE 12.03, gross 4.96%, brown 3.02%)`);
}

if (failed) { console.error(`test-remove-ceiling-line: ${failed} failing case(s)`); process.exit(1); }
console.log('test-remove-ceiling-line: all cases pass');
