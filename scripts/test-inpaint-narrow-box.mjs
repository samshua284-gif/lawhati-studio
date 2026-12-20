// Narrow tall box regression test (2026-12-19, 0.2.8): Hilal field-tested
// 0.2.7 with a tall narrow rectangle between the donkey's front legs on his
// enhanced image and reported «ما زال الظل باقيا» — the white column stayed.
// On his photo upscaled to enhanced sizes with that box, the fill sat
// +37..+46 luminance above the same-row neighbour median (patch gate stopped
// at 20000 selected pixels, and patch fill copied bright ground). This
// synthetic analogue at enhanced scale — bright top, ground with a shadow
// band, dark legs, a cord — uses a tall narrow box selecting >20000 pixels
// and must land near the neighbour median, not a white column.
import { inpaint } from '../src/editor/inpaint.js';

let failed = 0;
const check = (name, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}: ${detail}`); if (!ok) failed++; };
const noise = (x, y, s) => { const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return ((v - Math.floor(v)) - 0.5) * 2 * s; };

function scene(W, H) {
  const data = new Uint8ClampedArray(W * H * 4), mask = new Uint8Array(W * H);
  const sx = W / 335, sy = H / 597;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const k = (y * W + x) * 4, ox = x / sx, oy = y / sy;
    let v;
    if (oy < 440) v = 215 + noise(ox, oy, 6);
    else v = 175 - (oy - 440) * 0.12 + noise(ox, oy, 7);
    if (oy >= 505 && oy <= 522) v = 118 + noise(ox, oy, 5);
    if ((ox >= 196 && ox <= 212) || (ox >= 252 && ox <= 268)) v = 45 + noise(ox, oy, 5);
    if (ox >= 224 && ox <= 232 && oy >= 455 && oy <= 530) v = 40 + noise(ox, oy, 5); // cord
    data[k] = data[k + 1] = data[k + 2] = v; data[k + 3] = 255;
  }
  // Tall narrow box between the legs, as Hilal drew it.
  const bx = Math.round(218 * sx), bw = Math.round(24 * sx);
  const by = Math.round(452 * sy), bh = Math.round(80 * sy);
  for (let y = by; y < by + bh; y++) for (let x = bx; x < bx + bw; x++) mask[y * W + x] = 1;
  return { data, mask, bx, bw, by, bh };
}

for (const [W, H] of [[670, 1194], [1170, 2085]]) {
  const { data, mask, bx, bw, by, bh } = scene(W, H);
  const selected = bw * bh;
  const t0 = performance.now();
  const out = inpaint({ data: new Uint8ClampedArray(data) }, mask, W, H).data;
  const ms = performance.now() - t0;
  const lum = (d, x, y) => d[(y * W + x) * 4];
  let diff = 0, inside = 0, ref = 0;
  for (let y = by; y < by + bh; y++) {
    let s = 0; for (let x = bx; x < bx + bw; x++) s += lum(out, x, y);
    const refs = [];
    for (let x = Math.max(0, bx - 2 * bw); x < bx; x++) refs.push(lum(data, x, y));
    for (let x = bx + bw; x < Math.min(W, bx + 3 * bw); x++) refs.push(lum(data, x, y));
    refs.sort((a, b) => a - b);
    const med = refs[refs.length >> 1];
    diff += s / bw - med; inside += s / bw; ref += med;
  }
  diff /= bh; inside /= bh; ref /= bh;
  check(`narrow box ${W}px`, Math.abs(diff) <= 14,
    `selected=${selected} inside=${inside.toFixed(1)} neighbourMedian=${ref.toFixed(1)} diff=${diff.toFixed(1)} ${ms.toFixed(0)}ms`);
  // 0.2.9: luminance alone passed while Hilal saw a rectangle patch.
  // Edge discontinuity at the box border must stay near the natural
  // texture level (patch fill measured 22.9 on his photo; smooth fill 2.8).
  const rx0 = bx - 3, rx1 = bx + bw + 2, ry0 = by - 3, ry1 = by + bh + 2;
  let edge = 0, en = 0;
  for (let y = ry0; y <= ry1; y++) { edge += Math.abs(lum(out, rx0, y) - lum(out, rx0 - 1, y)) + Math.abs(lum(out, rx1, y) - lum(out, rx1 + 1, y)); en += 2; }
  for (let x = rx0; x <= rx1; x++) { edge += Math.abs(lum(out, x, ry0) - lum(out, x, ry0 - 1)) + Math.abs(lum(out, x, ry1) - lum(out, x, ry1 + 1)); en += 2; }
  check(`narrow box ${W}px no rectangle edge`, edge / en <= 12, `edgeJump=${(edge / en).toFixed(1)}`);
}

if (failed) { console.error(`test-inpaint-narrow-box: ${failed} failing case(s)`); process.exit(1); }
console.log('test-inpaint-narrow-box: all cases pass');
