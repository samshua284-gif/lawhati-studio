// 0.2.69 (Hilal): removing a tilted air conditioner on a wall, the counter
// stood at 90% for a long time, likewise for blemish removal, and the
// element's place came out a white patch. Scene: cream wall, coloured
// ceiling above a diagonal line, tilted element box crossing the line.
// Progress must move by real work (90% only near the end), no long
// synchronous block, cancellation works, and the fill takes the wall's
// colour/texture instead of white.
import { inpaintAsync } from '../src/editor/inpaint.js';

let failed = 0;
const check = (name, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}: ${detail}`); if (!ok) failed++; };

function scene(W, H) {
  const gt = new Uint8ClampedArray(W * H * 4), data = new Uint8ClampedArray(W * H * 4), mask = new Uint8Array(W * H);
  let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const boundY = x => H * 0.30 - (x / W) * H * 0.10;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const k = (y * W + x) * 4;
    const tex = Math.sin(x * 0.09) * Math.cos(y * 0.07) * 5 + (rnd() - 0.5) * 8;
    if (y < boundY(x)) { gt[k] = 120 + tex; gt[k + 1] = 165 + tex; gt[k + 2] = 200 + tex; }
    else { gt[k] = 228 + tex - (y / H) * 16; gt[k + 1] = 208 + tex - (y / H) * 14; gt[k + 2] = 162 + tex - (y / H) * 10; }
    gt[k + 3] = 255;
  }
  data.set(gt);
  const cx = W * 0.68, cy = H * 0.30, hw = W * 0.16, hh = H * 0.055, ang = -12 * Math.PI / 180;
  const cos = Math.cos(ang), sin = Math.sin(ang);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const dx = x - cx, dy = y - cy, u = dx * cos + dy * sin, v = -dx * sin + dy * cos;
    if (Math.abs(u) < hw && Math.abs(v) < hh) { const k = (y * W + x) * 4; data[k] = 246; data[k + 1] = 246; data[k + 2] = 249; }
  }
  const ex = Math.abs(hw * cos) + Math.abs(hh * sin), ey = Math.abs(hw * sin) + Math.abs(hh * cos);
  const box = [Math.floor(cx - ex), Math.floor(cy - ey), Math.ceil(cx + ex), Math.ceil(cy + ey)];
  for (let y = box[1]; y <= box[3]; y++) for (let x = box[0]; x <= box[2]; x++) mask[y * W + x] = 1;
  return { gt, data, mask, box };
}

for (const element of [true, false]) {
  const W = 1600, H = 2000, { gt, data, mask, box } = scene(W, H);
  const t0 = performance.now();
  let t90 = null, last = t0, lastP = 0, maxGap = 0, monotonic = true, moves = 0;
  const out = await inpaintAsync({ data }, mask, W, H, {
    element,
    onProgress: p => {
      const now = performance.now();
      maxGap = Math.max(maxGap, now - last); last = now;
      if (p < lastP) monotonic = false;
      if (p > lastP) moves++;
      if (p >= 0.9 && t90 === null) t90 = now - t0;
      lastP = p;
    },
  });
  const total = performance.now() - t0;
  let se = 0, n = 0;
  for (let y = box[1]; y <= box[3]; y++) for (let x = box[0]; x <= box[2]; x++) {
    const k = (y * W + x) * 4;
    for (let c = 0; c < 3; c++) { const d = out.data[k + c] - gt[k + c]; se += d * d; }
    n++;
  }
  const rmse = Math.sqrt(se / (n * 3));
  const mode = element ? 'element' : 'blemish';
  check(`${mode} progress moves`, monotonic && moves >= 20 && lastP === 1,
    `monotonic=${monotonic} moves=${moves}`);
  check(`${mode} no 90% stall`, t90 !== null && (total - t90) / total < 0.45,
    `total=${total.toFixed(0)}ms after90=${(total - t90).toFixed(0)}ms (${(((total - t90) / total) * 100).toFixed(0)}%)`);
  check(`${mode} no long block`, maxGap < 200, `maxGap=${maxGap.toFixed(0)}ms host`);
  if (element) check('element no white patch', rmse < 20, `RMSE=${rmse.toFixed(2)} (was 27.6)`);
}

// Cancellation during the solve rejects and applies nothing.
{
  const W = 1600, H = 2000, { data, mask } = scene(W, H);
  const controller = new AbortController();
  let aborted = false;
  try {
    await inpaintAsync({ data }, mask, W, H, {
      element: true, signal: controller.signal,
      onProgress: p => { if (p > 0.3) controller.abort(); },
    });
  } catch (e) { aborted = e.name === 'AbortError'; }
  check('cancel works', aborted, 'AbortError after 30%');
}

if (failed) { console.error(`test-remove-progress: ${failed} failing case(s)`); process.exit(1); }
console.log('test-remove-progress: all cases pass');
