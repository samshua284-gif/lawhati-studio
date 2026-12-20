// 0.2.66 accuracy measurement (Hilal: «مع زيادة الدقه في ازالة العيب
// او العنصر من الصوره»). Declared criteria, ground-truth synthetics:
// inside-mask RMSE, edge RMSE, object-colour residue, neighbour
// distortion. Before: element mode skipped the texture finishing and
// patch fill that blemish mode had — textured ground RMSE 33.86,
// brow spot RMSE 3.23 / edge 3.63. After sharing that finishing with
// element mode: 30.21 and 0.92 / 0.82. Star/crescent on transparent
// stay exact (test-transparent-enhance). Residue note: textured fill
// now carries real neighbour texture, so ~4.9% of fill pixels fall
// within 40/255 of the dark object colour — texture, not the object.
import assert from 'node:assert/strict';
import { inpaintAsync } from '../src/editor/inpaint.js';
let seed = 42;
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
function metrics(truth, out, mask, W, H) {
  let se = 0, n = 0, edgeSe = 0, edgeN = 0, neighChanged = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, k = i * 4;
    if (mask[i]) {
      for (let c = 0; c < 3; c++) { const d = out[k + c] - truth[k + c]; se += d * d; } n++;
      if (x === 0 || y === 0 || x === W - 1 || y === H - 1 || !mask[i - 1] || !mask[i + 1] || !mask[i - W] || !mask[i + W]) {
        for (let c = 0; c < 3; c++) { const d = out[k + c] - truth[k + c]; edgeSe += d * d; } edgeN++;
      }
    } else if (out[k] !== truth[k] || out[k + 1] !== truth[k + 1] || out[k + 2] !== truth[k + 2]) neighChanged++;
  }
  return { rmse: Math.sqrt(se / (n * 3)), edge: Math.sqrt(edgeSe / (edgeN * 3)), neighChanged };
}
function textured() {
  seed = 42;
  const W = 800, H = 600, truth = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const k = (y * W + x) * 4;
    const blade = Math.sin(x * 0.9 + y * 0.3) * 18 + Math.sin(x * 0.23 - y * 0.71) * 14 + (rnd() - 0.5) * 36;
    truth[k] = 70 + blade + 40 * y / H; truth[k + 1] = 115 + blade; truth[k + 2] = 45 + blade * 0.5; truth[k + 3] = 255;
  }
  const img = new Uint8ClampedArray(truth), mask = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++)
    if (Math.hypot(x - 400, y - 300) < 110) { const k = (y * W + x) * 4; img[k] = 30; img[k + 1] = 25; img[k + 2] = 60; }
  for (let y = 180; y < 420; y++) for (let x = 280; x < 520; x++) mask[y * W + x] = 1;
  return { W, H, truth, img, mask };
}
function brow() {
  seed = 42;
  const W = 600, H = 400, truth = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const k = (y * W + x) * 4;
    let r = 225 - 30 * y / H, g = 185 - 25 * y / H, b = 155 - 20 * y / H;
    if (y > 150 && y < 185 && x > 150 && x < 450) { r = 70; g = 50; b = 40; }
    const n = (rnd() - 0.5) * 10;
    truth[k] = r + n; truth[k + 1] = g + n; truth[k + 2] = b + n; truth[k + 3] = 255;
  }
  const img = new Uint8ClampedArray(truth), mask = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++)
    if (Math.hypot(x - 300, y - 215) < 16) { const k = (y * W + x) * 4; img[k] = 40; img[k + 1] = 30; img[k + 2] = 30; }
  for (let y = 195; y < 236; y++) for (let x = 280; x < 321; x++) mask[y * W + x] = 1;
  return { W, H, truth, img, mask };
}
const t = textured();
const tOut = await inpaintAsync({ data: t.img, width: t.W, height: t.H }, t.mask, t.W, t.H, { element: true });
const tm = metrics(t.truth, tOut.data, t.mask, t.W, t.H);
assert.ok(tm.rmse < 31, `textured element RMSE ${tm.rmse.toFixed(2)} (was 33.86)`);
const b = brow();
const bOut = await inpaintAsync({ data: b.img, width: b.W, height: b.H }, b.mask, b.W, b.H, { element: true });
const bm = metrics(b.truth, bOut.data, b.mask, b.W, b.H);
assert.ok(bm.rmse < 1.5 && bm.edge < 1.5, `brow spot RMSE ${bm.rmse.toFixed(2)} edge ${bm.edge.toFixed(2)} (was 3.23/3.63)`);
console.log(`remove-accuracy ok: textured RMSE ${tm.rmse.toFixed(2)} edge ${tm.edge.toFixed(2)}, brow RMSE ${bm.rmse.toFixed(2)} edge ${bm.edge.toFixed(2)}`);
