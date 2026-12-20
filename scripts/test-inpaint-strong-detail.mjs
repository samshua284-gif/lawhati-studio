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
console.log('test-inpaint-strong-detail: all cases pass');
