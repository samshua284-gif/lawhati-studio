// 0.2.65 field faults (Hilal, 2026-12-20):
// 1. Transparent 800x800 logo enhanced with «تفاصيل أقوى» returned as
//    2000x2000 JPEG on white — alpha lost in preview and saved file.
// 2. Red box around the star in blemish removal refused as
//    «مساحة التحديد كبيرة لهذه الصورة» although the box was the
//    element's own size on a 2000x2000 image.
// 3. New «إزالة عنصر» mode: box a whole element (the star), it is
//    removed and its place filled from the surrounding background;
//    in a transparent logo its place becomes transparent.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { deflateSync, inflateSync } from 'node:zlib';
import { hasTransparentPixels, imageMimeForTransparency, canvasHasTransparency, encodeCanvas } from '../src/editor/imageEncode.js';
import { blendWithNaturalBase } from '../src/editor/localEnhance.js';
import { inpaintAsync, maxSelectionFor } from '../src/editor/inpaint.js';

// --- synthetic crescent + star logo, transparent background ---
function makeLogo(w, h) {
  const data = new Uint8ClampedArray(w * h * 4);
  const cx = w * 0.42, cy = h * 0.5, r = w * 0.34;
  const sx = w * 0.68, sy = h * 0.32, sr = w * 0.11;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    const dOuter = Math.hypot(x - cx, y - cy);
    const dInner = Math.hypot(x - cx - r * 0.45, y - cy - r * 0.12);
    if (dOuter < r && dInner > r * 0.82) { // gold crescent
      data[i] = 212; data[i + 1] = 165; data[i + 2] = 32; data[i + 3] = 255;
    } else if (Math.hypot(x - sx, y - sy) < sr) { // teal star (disc stand-in)
      data[i] = 0; data[i + 1] = 105; data[i + 2] = 110; data[i + 3] = 255;
    }
  }
  return { data, star: { x: sx, y: sy, r: sr }, crescentPoint: { x: Math.round(cx - r * 0.8), y: Math.round(cy) } };
}

// --- 1. encode decision from the result pixels themselves ---
const W = 2000, H = 2000;
const logo = makeLogo(W, H);
// model output is opaque everywhere; blend restores source alpha
const model = new Uint8ClampedArray(W * H * 4);
for (let i = 0; i < model.length; i += 4) { model[i] = 240; model[i + 1] = 240; model[i + 2] = 240; model[i + 3] = 255; }
blendWithNaturalBase(model, logo.data, W, H, 1);
assert.equal(hasTransparentPixels(model), true, 'enhanced result pixels carry transparency');
assert.equal(imageMimeForTransparency(true), 'image/png');
assert.equal(imageMimeForTransparency(false), 'image/jpeg');
let transparentCount = 0;
for (let i = 3; i < model.length; i += 4) if (model[i] === 0) transparentCount++;
const ratio = transparentCount / (W * H);
assert.ok(ratio > 0.7, `transparent ratio ${(ratio * 100).toFixed(1)}%`);

// full-canvas strip scan (no 64x64 thumbnail) on a fake canvas
const fakeCanvas = {
  width: W, height: H,
  getContext: () => ({
    getImageData: (x, y, w, h) => {
      const out = new Uint8ClampedArray(w * h * 4);
      for (let row = 0; row < h; row++)
        out.set(model.subarray(((y + row) * W + x) * 4, ((y + row) * W + x + w) * 4), row * w * 4);
      return { data: out };
    },
  }),
  toBlob: null, // set below
};
assert.equal(canvasHasTransparency(fakeCanvas), true, 'strip scan sees alpha');

// --- PNG file written and read back: real alpha channel on disk ---
const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0;
});
const crc32 = buf => { let c = 0xffffffff; for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function pngChunk(type, body) {
  const len = Buffer.alloc(4); len.writeUInt32BE(body.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), body]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function encodePngRgba(data, w, h) {
  const raw = Buffer.alloc(h * (1 + w * 4));
  for (let y = 0; y < h; y++) {
    raw[y * (1 + w * 4)] = 0;
    Buffer.from(data.buffer, data.byteOffset + y * w * 4, w * 4).copy(raw, y * (1 + w * 4) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = 6; // 8-bit RGBA
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr), pngChunk('IDAT', deflateSync(raw)), pngChunk('IEND', Buffer.alloc(0)),
  ]);
}
// fake canvas.toBlob stands in for the browser encoder; the app code
// under test chooses the MIME type and must choose PNG here.
globalThis.FileReader = class {
  readAsDataURL(blob) {
    blob.arrayBuffer().then(buf => {
      this.result = `data:${blob.type};base64,${Buffer.from(buf).toString('base64')}`;
      this.onload?.();
    });
  }
};
fakeCanvas.toBlob = (cb, type) => cb(new Blob([encodePngRgba(model, W, H)], { type }));
const { data: dataUrl, type } = await encodeCanvas(fakeCanvas, { transparent: hasTransparentPixels(model) });
assert.equal(type, 'image/png', 'transparent enhanced logo encodes PNG, never JPEG');
assert.ok(dataUrl.startsWith('data:image/png;base64,'));
const file = join(mkdtempSync(join(tmpdir(), 'lawhati-')), 'enhanced-logo.png');
writeFileSync(file, Buffer.from(dataUrl.split(',')[1], 'base64'));
const bytes = readFileSync(file);
assert.equal(bytes[25], 6, 'PNG colour type 6 = RGBA alpha channel present');
const idatStart = bytes.indexOf('IDAT') + 4;
const idatLen = bytes.readUInt32BE(bytes.indexOf('IDAT') - 4);
const rawBack = inflateSync(bytes.subarray(idatStart, idatStart + idatLen));
let alphaZero = 0;
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++)
  if (rawBack[y * (1 + W * 4) + 1 + x * 4 + 3] === 0) alphaZero++;
assert.ok(alphaZero / (W * H) > 0.7, `file on disk transparent ratio ${(alphaZero / (W * H) * 100).toFixed(1)}%`);

// --- 2. selection ceiling scales with the image ---
assert.ok(maxSelectionFor(2000, 2000) >= 500 * 500, 'star-size box passes on 2000x2000 (blemish)');
assert.ok(maxSelectionFor(2000, 2000, true) >= 1400 * 1400, 'crescent-size element box (~70% of image) passes on 2000x2000');
assert.ok(maxSelectionFor(2000, 2000) >= 1400 * 1400, 'large brush/box blemish selection passes on 2000x2000');
assert.ok(maxSelectionFor(4000, 3000) > maxSelectionFor(800, 800), 'ceiling grows with image size');

// --- 3. element removal: star gone, its place transparent, crescent intact ---
const mask = new Uint8Array(W * H);
const bx = Math.round(logo.star.x - logo.star.r * 1.25), by = Math.round(logo.star.y - logo.star.r * 1.25);
const bw = Math.round(logo.star.r * 2.5), bh = bw;
for (let y = by; y < by + bh; y++) for (let x = bx; x < bx + bw; x++) mask[y * W + x] = 1;
const t0 = Date.now();
const result = await inpaintAsync({ data: new Uint8ClampedArray(logo.data), width: W, height: H }, mask, W, H, { element: true });
const ms = Date.now() - t0;
const centre = (Math.round(logo.star.y) * W + Math.round(logo.star.x)) * 4;
assert.ok(result.data[centre + 3] < 10, `star centre alpha ${result.data[centre + 3]} (transparent)`);
let boxClear = 0;
for (let y = by; y < by + bh; y++) for (let x = bx; x < bx + bw; x++)
  if (result.data[(y * W + x) * 4 + 3] < 10) boxClear++;
assert.ok(boxClear / (bw * bh) > 0.95, `box transparent ${(boxClear / (bw * bh) * 100).toFixed(1)}%`);
let tealLeft = 0;
for (let i = 0; i < result.data.length; i += 4)
  if (result.data[i + 3] > 200 && result.data[i] < 40 && result.data[i + 1] > 80 && result.data[i + 2] > 80) tealLeft++;
assert.equal(tealLeft, 0, 'no trace of the star colour remains');
const cp = (logo.crescentPoint.y * W + logo.crescentPoint.x) * 4;
assert.deepEqual([...result.data.subarray(cp, cp + 4)], [212, 165, 32, 255], 'crescent untouched');

// --- 3b. whole-crescent element removal (Hilal: star succeeded,
// crescent box ~70% of the image was refused as too large) ---
const crescentMask = new Uint8Array(W * H);
const cx0 = 80, cy0 = 280, cw = 1400, ch = 1440; // 50.4% of all pixels
for (let y = cy0; y < cy0 + ch; y++) for (let x = cx0; x < cx0 + cw; x++) crescentMask[y * W + x] = 1;
assert.ok(cw * ch > 1200000, 'crescent box exceeds the old 30% element ceiling');
let progressSeen = [];
const t1 = Date.now();
const crescentResult = await inpaintAsync(
  { data: new Uint8ClampedArray(logo.data), width: W, height: H },
  crescentMask, W, H, { element: true, onProgress: p => progressSeen.push(p) });
const crescentMs = Date.now() - t1;
let goldLeft = 0, crescentBoxClear = 0;
for (let i = 0; i < crescentResult.data.length; i += 4)
  if (crescentResult.data[i + 3] > 200 && crescentResult.data[i] > 180 && crescentResult.data[i + 1] > 120) goldLeft++;
for (let y = cy0; y < cy0 + ch; y++) for (let x = cx0; x < cx0 + cw; x++)
  if (crescentResult.data[(y * W + x) * 4 + 3] < 10) crescentBoxClear++;
assert.equal(goldLeft, 0, 'crescent completely gone');
assert.ok(crescentBoxClear / (cw * ch) > 0.99,
  `crescent place transparent ${(crescentBoxClear / (cw * ch) * 100).toFixed(1)}%`);
assert.ok(progressSeen.length > 1 && progressSeen[progressSeen.length - 1] === 1,
  'large element removal reports progress to completion');
// cancellation still honoured on the large-element path
const abort = new AbortController(); abort.abort();
await assert.rejects(
  inpaintAsync({ data: new Uint8ClampedArray(logo.data), width: W, height: H },
    crescentMask, W, H, { element: true, signal: abort.signal }),
  /أُلغيت/, 'large element removal cancellable');

// --- 3c. same large box in blemish mode (brush/box): no red refusal ---
let blemishProgress = [];
const blemishResult = await inpaintAsync(
  { data: new Uint8ClampedArray(logo.data), width: W, height: H },
  crescentMask, W, H, { onProgress: p => blemishProgress.push(p) });
let blemishGoldLeft = 0;
for (let i = 0; i < blemishResult.data.length; i += 4)
  if (blemishResult.data[i + 3] > 200 && blemishResult.data[i] > 180 && blemishResult.data[i + 1] > 120) blemishGoldLeft++;
assert.equal(blemishGoldLeft, 0, 'large blemish box removes crescent without refusal');
assert.ok(blemishProgress.length > 1 && blemishProgress[blemishProgress.length - 1] === 1,
  'large blemish removal reports progress to completion');

// --- wiring: preview/editor checkerboard, element mode, i18n ---
const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
const retouch = readFileSync(new URL('../src/editor/RetouchEditor.jsx', import.meta.url), 'utf8');
const canvas = readFileSync(new URL('../src/editor/DesignCanvas.jsx', import.meta.url), 'utf8');
const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');
const i18n = readFileSync(new URL('../src/i18n.js', import.meta.url), 'utf8');
assert.ok(app.includes('transparent:hasTransparentPixels(result)'), 'enhancement encodes by measured result alpha');
assert.ok(!app.includes("background:'#111'"), 'enhanced preview is not solid dark/white');
assert.ok(app.includes('repeating-conic-gradient'), 'enhanced preview checkerboard');
assert.ok(canvas.includes('lawhati-transparency-checker'), 'editor checkerboard behind transparent PNG');
assert.ok(app.includes("stage.find('.lawhati-transparency-checker')"), 'PNG export hides checkerboard');
assert.ok(css.includes('.retouch-stage{background:repeating-conic-gradient'), 'retouch stage checkerboard');
assert.ok(retouch.includes("mode==='element'") && retouch.includes('إزالة عنصر'), 'element removal mode button');
assert.ok(i18n.includes('"إزالة عنصر": "Remove Element"'), 'element mode English text');

console.log(`crescent element ${cw}x${ch} on 2000x2000 removed in ${crescentMs}ms, place transparent ${(crescentBoxClear / (cw * ch) * 100).toFixed(1)}%`);
console.log(`transparent-enhance ok: PNG alpha file ratio ${(alphaZero / (W * H) * 100).toFixed(1)}%, star box ${bw}x${bh} on 2000x2000 removed in ${ms}ms, box transparent ${(boxClear / (bw * bh) * 100).toFixed(1)}%, crescent intact`);
