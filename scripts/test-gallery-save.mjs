// 0.2.66 field fault (Hilal, 2026-12-20): enhanced transparent logo
// preview showed checkerboard, but «عند حفظها تظهر كالصوره السابقه» —
// the gallery file appeared white like the previous save. Root causes
// closed here: the unique-name regex never matched (every save reused
// the same file name, colliding with older white saves), and the save
// path trusted the declared MIME type without verifying the bytes.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { deflateSync, inflateSync } from 'node:zlib';
import {
  parseImageDataUrl, sniffImageMime, pngHasAlphaChannel,
  uniqueGalleryFileName, gallerySavePayload,
} from '../src/editor/gallerySave.js';

// --- unique name really is unique (the old regex never matched) ---
assert.equal(
  uniqueGalleryFileName('lawhati-enhanced-1600x1600.png', '123-abc'),
  'lawhati-enhanced-1600x1600-123-abc.png');
assert.notEqual(
  uniqueGalleryFileName('lawhati-enhanced-1600x1600.png', '1-a'),
  uniqueGalleryFileName('lawhati-enhanced-1600x1600.png', '2-b'));

// --- synthetic transparent logo PNG (RGBA, colour type 6) ---
const W = 800, H = 800;
const data = new Uint8ClampedArray(W * H * 4);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const i = (y * W + x) * 4;
  if (Math.hypot(x - 340, y - 400) < 270 && Math.hypot(x - 470, y - 370) > 225) {
    data[i] = 245; data[i + 1] = 166; data[i + 2] = 0; data[i + 3] = 255; // crescent
  } else if (Math.hypot(x - 560, y - 260) < 90) {
    data[i] = 0; data[i + 1] = 60; data[i + 2] = 90; data[i + 3] = 255; // star
  }
}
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
function encodePng(data, w, h, colourType) {
  const bpp = colourType === 6 ? 4 : 3;
  const raw = Buffer.alloc(h * (1 + w * bpp));
  for (let y = 0; y < h; y++) {
    raw[y * (1 + w * bpp)] = 0;
    for (let x = 0; x < w; x++) {
      const src = (y * w + x) * 4, dst = y * (1 + w * bpp) + 1 + x * bpp;
      raw[dst] = data[src]; raw[dst + 1] = data[src + 1]; raw[dst + 2] = data[src + 2];
      if (bpp === 4) raw[dst + 3] = data[src + 3];
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = colourType;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr), pngChunk('IDAT', deflateSync(raw)), pngChunk('IEND', Buffer.alloc(0)),
  ]);
}
const rgbaPng = encodePng(data, W, H, 6);
const rgbPng = encodePng(data, W, H, 2); // flattened, no alpha
assert.equal(sniffImageMime(rgbaPng), 'image/png');
assert.equal(pngHasAlphaChannel(rgbaPng), true, 'RGBA PNG carries alpha');
assert.equal(pngHasAlphaChannel(rgbPng), false, 'RGB PNG has no alpha');
assert.equal(sniffImageMime(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0])), 'image/jpeg');

// --- payload: transparent logo saves as verified PNG, unique name ---
const payload = gallerySavePayload({
  base64: rgbaPng.toString('base64'), transparent: true,
  width: 1600, height: 1600, suffix: '999-xyz',
});
assert.equal(payload.mime, 'image/png');
assert.equal(payload.fileName, 'lawhati-enhanced-1600x1600-transparent-999-xyz.png');

// the saved file itself, written and read back: alpha channel + ratio
const file = join(mkdtempSync(join(tmpdir(), 'lawhati-gallery-')), payload.fileName);
writeFileSync(file, Buffer.from(payload.base64, 'base64'));
const bytes = readFileSync(file);
assert.equal(bytes[25], 6, 'saved file colour type 6 = RGBA');
const idatAt = bytes.indexOf('IDAT');
const rawBack = inflateSync(bytes.subarray(idatAt + 4, idatAt + 4 + bytes.readUInt32BE(idatAt - 4)));
let alphaZero = 0;
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++)
  if (rawBack[y * (1 + W * 4) + 1 + x * 4 + 3] === 0) alphaZero++;
const ratio = alphaZero / (W * H);
assert.ok(ratio > 0.7, `saved file transparent ratio ${(ratio * 100).toFixed(1)}%`);

// --- a flattened file for a transparent image is refused, not saved ---
assert.throws(
  () => gallerySavePayload({ base64: rgbPng.toString('base64'), transparent: true, width: W, height: H, suffix: '1-a' }),
  /بلا قناة شفافة/, 'flattened RGB refused for transparent image');
assert.throws(
  () => gallerySavePayload({ base64: Buffer.from('not an image at all').toString('base64'), transparent: false, width: 1, height: 1, suffix: '1-a' }),
  /تعذر التحقق/, 'unknown bytes refused');

// --- opaque image keeps its real format from the signature ---
const opaque = gallerySavePayload({
  base64: rgbPng.toString('base64'), transparent: false, width: W, height: H, suffix: '2-b',
});
assert.equal(opaque.mime, 'image/png');
assert.ok(!opaque.fileName.includes('transparent'));

// --- data URL parsing ---
assert.deepEqual(parseImageDataUrl('data:image/png;base64,AAAA'), { mime: 'image/png', base64: 'AAAA' });
assert.throws(() => parseImageDataUrl('data:text/plain;base64,AAAA'));

// --- wiring: save/share prepare from pixels, native signature guard ---
const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
const java = readFileSync(new URL('../native/android/PublicMediaPlugin.java', import.meta.url), 'utf8');
const i18n = readFileSync(new URL('../src/i18n.js', import.meta.url), 'utf8');
assert.ok(app.includes('prepareEnhancedData'), 'save prepares from decoded pixels');
assert.ok(app.includes('canvasHasTransparency(canvas)'), 'transparency measured from pixels before save');
assert.ok(app.includes('encodeCanvas(canvas,{transparent:true})'), 'transparent image re-encoded as PNG for gallery');
assert.ok(app.includes('gallerySavePayload({base64,transparent'), 'payload bytes verified before MediaStore');
assert.ok(!app.includes('uniqueFileName=fileName.replace'), 'broken unique-name regex gone');
assert.ok(app.includes('بصيغة PNG مع الشفافية'), 'success notice names PNG transparency');
assert.ok(i18n.includes('"تم الحفظ بنجاح في معرض الصور بصيغة PNG مع الشفافية."'), 'notice translated');
assert.ok(java.includes('sniffImageMime(bytes)'), 'native plugin trusts signature, not declared type');
assert.ok(java.includes('output.write(bytes)'), 'native plugin writes bytes verbatim');

// --- 0.2.67: the button calls the NEW plugin, not the shadowed old one ---
// The shipped APK is repackaged over an older APK whose classes.dex
// carries the old PublicMediaPlugin; a same-name class in a later dex
// would be shadowed. The fixed saver therefore ships as
// PublicMediaAlpha in its own dex, and the save button path
// (saveFromPreview -> saveEnhancedImage) must call it, pass the
// measured transparency, and name the saved file in the notice so
// Hilal can tell the new file from older white saves.
const alphaJava = readFileSync(new URL('../native/android/PublicMediaAlphaPlugin.java', import.meta.url), 'utf8');
assert.ok(app.includes("registerPlugin('PublicMediaAlpha')"), 'new plugin registered in JS');
assert.ok(app.includes('PublicMediaAlpha.saveImage({base64,mimeType:mime,fileName,transparent})'),
  'save button path calls PublicMediaAlpha with measured transparency');
assert.ok(!app.includes('PublicMedia.saveImage'), 'old shadowed plugin no longer called');
assert.ok(app.includes('tr(" اسم الملف: ")+savedName'), 'success notice names the full saved file');
assert.ok(i18n.includes('" اسم الملف: ": " File name: "'), 'file-name notice translated');
assert.ok(alphaJava.includes('@CapacitorPlugin(name = "PublicMediaAlpha")'), 'native plugin name matches JS');
assert.ok(alphaJava.includes('transparent && !pngHasAlphaChannel(bytes)'),
  'native plugin refuses a flattened file for a transparent image');
assert.ok(alphaJava.includes('output.write(bytes)'), 'native plugin writes PNG bytes verbatim');
assert.ok(alphaJava.includes('result.put("fileName", safeName)'), 'native plugin returns the saved file name');
const installSh = readFileSync(new URL('./install-public-media-plugin.sh', import.meta.url), 'utf8');
assert.ok(installSh.includes('PublicMediaAlphaPlugin.java'), 'CI install copies the new plugin');
assert.ok(installSh.includes('registerPlugin(PublicMediaAlphaPlugin.class)'), 'CI MainActivity registers the new plugin');

console.log(`gallery-save ok: saved PNG alpha ratio ${(ratio * 100).toFixed(1)}%, unique transparent name, flattened file refused`);
