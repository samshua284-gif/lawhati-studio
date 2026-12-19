// White-shadow regression test (2026-12-19): Hilal removed a hanging cord
// between a donkey's legs and got a bright vertical smear. On his original
// photo the harmonic fill made the horizontal shadow-band rows +45.8
// luminance brighter than the same rows outside the mask (patch fill:
// +31.1, column mean 145.0 vs harmonic 165.7). This synthetic analogue —
// bright top, ground with a horizontal shadow band, dark vertical legs,
// a dark cord — must keep the shadow band crossing the fill instead of a
// white column, while a small skin blemish keeps the smooth harmonic fill
// Hilal confirmed works on faces.
import { inpaint } from '../src/editor/inpaint.js';

let failed = 0;
const check = (name, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}: ${detail}`); if (!ok) failed++; };
const noise = (x, y, s) => { const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return ((v - Math.floor(v)) - 0.5) * 2 * s; };

function groundScene() {
  const W = 335, H = 597, data = new Uint8ClampedArray(W * H * 4), mask = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const k = (y * W + x) * 4;
    let v;
    if (y < 440) v = 215 + noise(x, y, 6);                       // bright background/belly
    else v = 175 - (y - 440) * 0.12 + noise(x, y, 7);           // ground gradient + texture
    if (y >= 505 && y <= 522) v = 118 + noise(x, y, 5);         // horizontal shadow band
    if ((x >= 196 && x <= 212) || (x >= 252 && x <= 268)) v = 45 + noise(x, y, 5); // dark legs
    data[k] = data[k + 1] = data[k + 2] = v; data[k + 3] = 255;
  }
  // Dark hanging cord between the legs, brushed over with r=11.
  const pts = [[234, 455], [232, 478], [228, 500], [220, 516], [214, 524], [224, 530]];
  for (let s = 0; s < pts.length - 1; s++) {
    const [x0, y0] = pts[s], [x1, y1] = pts[s + 1];
    const steps = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2);
    for (let t = 0; t <= steps; t++) {
      const cx = x0 + (x1 - x0) * t / steps, cy = y0 + (y1 - y0) * t / steps;
      for (let y = Math.floor(cy - 11); y <= cy + 11; y++) for (let x = Math.floor(cx - 11); x <= cx + 11; x++)
        if ((x - cx) ** 2 + (y - cy) ** 2 <= 121) mask[y * W + x] = 1;
    }
  }
  return { W, H, data, mask };
}

{
  const { W, H, data, mask } = groundScene();
  const t0 = performance.now();
  const out = inpaint({ data: new Uint8ClampedArray(data) }, mask, W, H).data;
  const ms = performance.now() - t0;
  const lum = (d, x, y) => d[(y * W + x) * 4];
  let bandIn = 0, bandN = 0, bandOut = 0, outN = 0, col = 0, colN = 0;
  for (let y = 505; y <= 522; y++) {
    for (let x = 218; x <= 242; x++) { bandIn += lum(out, x, y); bandN++; }
    for (let x = 150; x <= 190; x++) { bandOut += lum(out, x, y); outN++; }
    for (let x = 275; x <= 315; x++) { bandOut += lum(out, x, y); outN++; }
  }
  for (let y = 455; y <= 534; y++) for (let x = 218; x <= 242; x++) { col += lum(out, x, y); colN++; }
  const bandDiff = bandIn / bandN - bandOut / outN;
  // Harmonic-only fill measured on this scene erases the band (diff > 40);
  // patch fill keeps it (diff near the scene's own contrast).
  check('shadow band survives', bandDiff < 26, `bandDiff=${bandDiff.toFixed(1)} columnMean=${(col / colN).toFixed(1)} ${ms.toFixed(0)}ms`);
  check('no white column', col / colN < 168, `columnMean=${(col / colN).toFixed(1)}`);
}

// Face/skin: small blemish stays on the smooth harmonic path, accurate.
{
  const W = 160, H = 120, clean = new Uint8ClampedArray(W * H * 4), dirty = new Uint8ClampedArray(W * H * 4), mask = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, k = i * 4, n = noise(x, y, 5);
    clean[k] = 198 + x * 0.12 + n; clean[k + 1] = 150 + y * 0.1 + n; clean[k + 2] = 118 + n; clean[k + 3] = 255;
    const d = Math.hypot(x - 80, y - 60), t = Math.max(0, Math.min(1, (10.75 - d) / 1.5));
    dirty[k] = clean[k] * (1 - t) + 120 * t; dirty[k + 1] = clean[k + 1] * (1 - t) + 55 * t;
    dirty[k + 2] = clean[k + 2] * (1 - t) + 45 * t; dirty[k + 3] = 255;
    if (d <= 10) mask[i] = 1;
  }
  const out = inpaint({ data: dirty }, mask, W, H).data;
  let err = 0, n = 0;
  for (let i = 0; i < W * H; i++) if (mask[i]) {
    err += (Math.abs(out[i * 4] - clean[i * 4]) + Math.abs(out[i * 4 + 1] - clean[i * 4 + 1]) + Math.abs(out[i * 4 + 2] - clean[i * 4 + 2])) / 3;
    n++;
  }
  check('skin blemish unchanged', err / n <= 6, `insideErr=${(err / n).toFixed(2)} (0.2.2 measured 2.66)`);
}

if (failed) { console.error(`test-inpaint-white-shadow: ${failed} failing case(s)`); process.exit(1); }
console.log('test-inpaint-white-shadow: all cases pass');
