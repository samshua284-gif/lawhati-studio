// Strong-detail white patch (0.2.29): Hilal «عند ازالة العيب في تحسين
// تفاصيل أقوى يترك بقعه بيضاء في مكان الازاله ، واقعي متوازن ناجح».
// The strong look keeps full model texture + tone/sharpen; the smooth
// harmonic fill stood as a pale smooth patch in textured skin
// (measured fill std 1.2 vs ring 26.4, +3.1 brighter), while the
// natural blend (ring std 5.1) showed no patch. Fill must now carry
// grain matched to the neighbours' residual, brightness untouched,
// and the natural look must stay successful.
import assert from 'node:assert/strict';
import { inpaint } from '../src/editor/inpaint.js';
import { enhancePixels, blendWithNaturalBase } from '../src/editor/localEnhance.js';

const W = 600, H = 600;
function make(texAmp, bright, seed0 = 7) {
  const d = new Uint8ClampedArray(W * H * 4);
  let seed = seed0;
  const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const noise = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) noise[i] = rnd() * 2 - 1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4;
    const pore = Math.sin(x * 0.55) * Math.cos(y * 0.5) * 0.6 + noise[y * W + x] * 0.4;
    const v = 155 + 25 * Math.sin(x / W * 3) + 10 * Math.cos(y / H * 2) + bright + pore * texAmp;
    d[i] = v + 28; d[i + 1] = v - 2; d[i + 2] = v - 38; d[i + 3] = 255;
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (Math.hypot(x - 300, y - 300) < 12) { const i = (y * W + x) * 4; d[i] = 85; d[i + 1] = 50; d[i + 2] = 42; }
  }
  return d;
}
const mask = r => {
  const m = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++)
    if (Math.hypot(x - 300, y - 300) < r) m[y * W + x] = 1;
  return m;
};
function stats(d, fr) {
  const lum = (x, y) => { const i = (y * W + x) * 4; return .299 * d[i] + .587 * d[i + 1] + .114 * d[i + 2]; };
  const fs = [], rs = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const dist = Math.hypot(x - 300, y - 300);
    if (dist < fr) fs.push(lum(x, y));
    else if (dist > fr + 18 && dist < fr + 45) rs.push(lum(x, y));
  }
  const mean = a => a.reduce((s, v) => s + v, 0) / a.length;
  const std = a => { const m = mean(a); return Math.sqrt(mean(a.map(v => (v - m) ** 2))); };
  return { diff: mean(fs) - mean(rs), fillStd: std(fs), ringStd: std(rs) };
}

for (const look of ['natural', 'strong']) {
  const model = make(24, 12), base = make(4, 0);
  blendWithNaturalBase(model, base, W, H, look === 'natural' ? 0.45 : 1);
  if (look === 'strong') await enhancePixels(model, W, H, { auto: true, tone: true, sharpen: 0.2 });
  const out = inpaint({ data: model }, mask(16), W, H).data;
  const s = stats(out, 8);
  console.log(`${look}: diff ${s.diff.toFixed(1)} fillStd ${s.fillStd.toFixed(1)} ringStd ${s.ringStd.toFixed(1)}`);
  assert.ok(Math.abs(s.diff) < 5, `${look}: no white/dark patch (diff ${s.diff.toFixed(1)})`);
  if (look === 'strong')
    assert.ok(s.fillStd > 6, `strong: fill carries matched texture, not smooth white (std ${s.fillStd.toFixed(1)})`);
}
// 0.2.32: Hilal field-tested the grain — «ما زالت البقعه البيضاء ظاهره في
// تفاصيل أقوى في 2x و 4x». Coarse coloured skin texture at both scales:
// synthetic grain left a pale spot (fill std 5.9/5.3 vs ring 11.3/10.7,
// visible in enlarged crops); cloning the neighbours' real residual
// dissolved it (diff +1.8/+1.4, chosen visually over grain and patch).
function coarseSkin(S) {
  const w = 600 * S, h = 600 * S, d = new Uint8ClampedArray(w * h * 4);
  let seed = 11;
  const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const grids = [8 * S, 20 * S, 48 * S].map(cell => {
    const gw = Math.ceil(w / cell) + 2, gh = Math.ceil(h / cell) + 2, g = new Float32Array(gw * gh);
    for (let i = 0; i < g.length; i++) g[i] = rnd() * 2 - 1;
    return { cell, gw, g };
  });
  const vn = (gr, x, y) => {
    const gx = x / gr.cell, gy = y / gr.cell, x0 = Math.floor(gx), y0 = Math.floor(gy), fx = gx - x0, fy = gy - y0;
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy), v = (xx, yy) => gr.g[yy * gr.gw + xx];
    return (v(x0, y0) * (1 - sx) + v(x0 + 1, y0) * sx) * (1 - sy) + (v(x0, y0 + 1) * (1 - sx) + v(x0 + 1, y0 + 1) * sx) * sy;
  };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    const pore = vn(grids[0], x, y) * 16 + vn(grids[1], x, y) * 13 + vn(grids[2], x, y) * 10 + (rnd() * 2 - 1) * 5;
    const v = 168 + 22 * Math.sin(x / w * 2.6) + 12 * Math.cos(y / h * 2.2) + pore;
    d[i] = v + 30 + vn(grids[1], x + 99, y) * 6; d[i + 1] = v - 4; d[i + 2] = v - 42 + vn(grids[0], x, y + 77) * 5; d[i + 3] = 255;
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++)
    if (Math.hypot(x - w / 2, y - h / 2) < 13 * S) { const i = (y * w + x) * 4; d[i] = 92; d[i + 1] = 54; d[i + 2] = 46; }
  const m = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++)
    if (Math.hypot(x - w / 2, y - h / 2) < 17 * S) m[y * w + x] = 1;
  return { d, w, h, m };
}
for (const S of [1, 2]) {
  const { d, w, h, m } = coarseSkin(S);
  const out = inpaint({ data: d }, m, w, h).data;
  const lum = (x, y) => { const i = (y * w + x) * 4; return .299 * out[i] + .587 * out[i + 1] + .114 * out[i + 2]; };
  const fs = [], rs = [];
  for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) {
    const dist = Math.hypot(x - w / 2, y - h / 2);
    if (dist < 10 * S) fs.push(lum(x, y));
    else if (dist > 19 * S && dist < 31 * S) rs.push(lum(x, y));
  }
  const mean = a => a.reduce((s, v) => s + v, 0) / a.length;
  const std = a => { const mm = mean(a); return Math.sqrt(mean(a.map(v => (v - mm) ** 2))); };
  const diff = mean(fs) - mean(rs), ratio = std(fs) / std(rs);
  console.log(`coarse x${S * 2}: diff ${diff.toFixed(1)} fillStd ${std(fs).toFixed(1)} ringStd ${std(rs).toFixed(1)}`);
  assert.ok(Math.abs(diff) < 4, `coarse x${S * 2}: no white patch (diff ${diff.toFixed(1)})`);
  assert.ok(ratio > 0.38, `coarse x${S * 2}: real texture cloned (std ratio ${ratio.toFixed(2)})`);
}
// 0.2.34: Hilal — «كانت بقعه سوداء صغيره فوق الجفن الايسر بعد ازالته
// ظهر تشويه فقط في تفاصيل اقوى». Tiny black spot just below the brow on
// coarse skin: ring mixes skin with dark brow strokes, and an edge donor
// printed hair-like distortion. Fill must dissolve against the adjacent
// skin ring with no dark streaks, at x2 and x4.
function browSkin(S) {
  const w = 600 * S, h = 600 * S, d = new Uint8ClampedArray(w * h * 4);
  let seed = 23;
  const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const grids = [8 * S, 20 * S, 48 * S].map(cell => {
    const gw = Math.ceil(w / cell) + 2, gh = Math.ceil(h / cell) + 2, g = new Float32Array(gw * gh);
    for (let i = 0; i < g.length; i++) g[i] = rnd() * 2 - 1;
    return { cell, gw, g };
  });
  const vn = (gr, x, y) => {
    const gx = x / gr.cell, gy = y / gr.cell, x0 = Math.floor(gx), y0 = Math.floor(gy), fx = gx - x0, fy = gy - y0;
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy), v = (xx, yy) => gr.g[yy * gr.gw + xx];
    return (v(x0, y0) * (1 - sx) + v(x0 + 1, y0) * sx) * (1 - sy) + (v(x0, y0 + 1) * (1 - sx) + v(x0 + 1, y0 + 1) * sx) * sy;
  };
  const browEdge = x => (250 + 14 * Math.sin(x / (90 * S))) * S;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    const pore = vn(grids[0], x, y) * 16 + vn(grids[1], x, y) * 13 + vn(grids[2], x, y) * 10 + (rnd() * 2 - 1) * 5;
    const v = 168 + 22 * Math.sin(x / w * 2.6) + 12 * Math.cos(y / h * 2.2) + pore;
    d[i] = v + 30 + vn(grids[1], x + 99, y) * 6; d[i + 1] = v - 4; d[i + 2] = v - 42 + vn(grids[0], x, y + 77) * 5; d[i + 3] = 255;
    if (y < browEdge(x) && x > 120 * S && x < 520 * S) {
      const hair = 0.5 + 0.5 * Math.sin((x * 0.9 + y * 1.7) / (2.2 * S) + vn(grids[0], x, y) * 3);
      const t = Math.min(1, Math.max(0, (browEdge(x) - y) / (10 * S)));
      const hv = 38 + hair * 55 + (rnd() * 2 - 1) * 14;
      const tt = t * Math.min(1, Math.max(0, (hair - 0.35) * 2.2));
      d[i] = d[i] * (1 - tt) + (hv + 18) * tt;
      d[i + 1] = d[i + 1] * (1 - tt) + (hv + 2) * tt;
      d[i + 2] = d[i + 2] * (1 - tt) + (hv - 8) * tt;
    }
  }
  const cx = 360 * S, cy = 266 * S;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++)
    if (Math.hypot(x - cx, y - cy) < 6 * S) { const i = (y * w + x) * 4; d[i] = 30; d[i + 1] = 22; d[i + 2] = 20; }
  const m = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++)
    if (Math.hypot(x - cx, y - cy) < 14 * S) m[y * w + x] = 1;
  return { d, w, h, m, cx, cy };
}
for (const S of [1, 2]) {
  const { d, w, h, m, cx, cy } = browSkin(S);
  const out = inpaint({ data: d }, m, w, h).data;
  const lum = (x, y) => { const i = (y * w + x) * 4; return .299 * out[i] + .587 * out[i + 1] + .114 * out[i + 2]; };
  const fs = [], rs = [];
  let dark = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dist = Math.hypot(x - cx, y - cy);
    if (dist < 8 * S) { fs.push(lum(x, y)); if (lum(x, y) < 95) dark++; }
    // Adjacent skin ring: beside/below the spot, brow strokes excluded.
    else if (dist > 20 * S && dist < 42 * S && y > cy - 6 * S && lum(x, y) > 110) rs.push(lum(x, y));
  }
  const mean = a => a.reduce((s, v) => s + v, 0) / a.length;
  const std = a => { const mm = mean(a); return Math.sqrt(mean(a.map(v => (v - mm) ** 2))); };
  const diff = mean(fs) - mean(rs), ratio = std(fs) / std(rs), darkFrac = dark / fs.length;
  console.log(`brow x${S * 2}: diff ${diff.toFixed(1)} fillStd ${std(fs).toFixed(1)} skinStd ${std(rs).toFixed(1)} dark ${(darkFrac * 100).toFixed(1)}%`);
  assert.ok(Math.abs(diff) < 7, `brow x${S * 2}: no white/distorted patch (diff ${diff.toFixed(1)})`);
  assert.ok(darkFrac < 0.01, `brow x${S * 2}: no hair streaks printed (dark ${(darkFrac * 100).toFixed(1)}%)`);
  assert.ok(ratio > 0.35, `brow x${S * 2}: skin texture present (std ratio ${ratio.toFixed(2)})`);
}
console.log('test-inpaint-strong-detail: all cases pass');
