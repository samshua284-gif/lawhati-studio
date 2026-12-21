// 0.2.97, Hilal: logo picker rejected >3MB and failed a JPG.
// Large phone photos are accepted and downscaled on-device;
// transparency preserved; honest reason when truly unreadable.
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { logoFileKind, logoTargetSize, prepareLogoImage, LOGO_MAX_DIMENSION } from '../src/editor/logoImage.js';

// Types: mime, jpg alias, extension fallback when mime is empty.
assert.equal(logoFileKind({ type: 'image/jpeg', name: 'a.jpg' }), 'image/jpeg');
assert.equal(logoFileKind({ type: 'image/jpg', name: 'a.jpg' }), 'image/jpeg');
assert.equal(logoFileKind({ type: '', name: 'IMG_1.JPG' }), 'image/jpeg', 'JPG by extension');
assert.equal(logoFileKind({ type: '', name: 'logo.PNG' }), 'image/png');
assert.equal(logoFileKind({ type: 'image/webp', name: 'l.webp' }), 'image/webp');
assert.equal(logoFileKind({ type: 'application/pdf', name: 'x.pdf' }), '', 'unsupported rejected with reason');

// Downscale logic: large photo -> max dimension, ratio kept; small untouched.
assert.deepEqual(logoTargetSize(4000, 3000), { width: 1024, height: 768, scaled: true });
assert.deepEqual(logoTargetSize(3000, 4000), { width: 768, height: 1024, scaled: true });
assert.deepEqual(logoTargetSize(800, 600), { width: 800, height: 600, scaled: false });
assert.equal(LOGO_MAX_DIMENSION, 1024);

// Full prepare with injected decode/canvas/encode: 8MB JPG accepted.
function fakeDeps({ transparent = false } = {}) {
  const drawn = [];
  return {
    drawn,
    createImageBitmap: async () => ({ width: 4000, height: 3000, close() {} }),
    makeCanvas: () => ({
      width: 0, height: 0,
      getContext: () => ({ drawImage: (...a) => drawn.push(a) }),
    }),
    encodeCanvas: async (canvas) => ({
      data: 'data:' + (transparent ? 'image/png' : 'image/jpeg') + ';base64,AAAA',
      type: transparent ? 'image/png' : 'image/jpeg',
      canvasSize: [canvas.width, canvas.height],
    }),
  };
}
{
  const deps = fakeDeps();
  const logo = await prepareLogoImage(
    { type: 'image/jpeg', name: 'photo.jpg', size: 8 * 1024 * 1024 }, deps);
  assert.deepEqual([logo.width, logo.height], [1024, 768], 'large JPG downscaled, not rejected');
  assert.equal(logo.scaled, true);
  assert.equal(logo.type, 'image/jpeg', 'opaque photo stored JPEG');
  assert.equal(deps.drawn.length, 1, 'drawn once at target size');
}
{
  const deps = fakeDeps({ transparent: true });
  const logo = await prepareLogoImage(
    { type: '', name: 'logo.png', size: 5 * 1024 * 1024 }, deps);
  assert.equal(logo.kind, 'image/png');
  assert.equal(logo.type, 'image/png', 'transparency preserved as PNG');
}
{
  const deps = fakeDeps();
  const logo = await prepareLogoImage(
    { type: 'image/webp', name: 'logo.webp', size: 4 * 1024 * 1024 }, deps);
  assert.equal(logo.kind, 'image/webp', 'WebP accepted');
}
// Truly unreadable: decode failure carries a reason code.
await assert.rejects(
  prepareLogoImage({ type: 'image/jpeg', name: 'bad.jpg', size: 10 }, {
    createImageBitmap: async () => { throw new Error('bad'); },
    Image: class { set src(v) { this.onerror && this.onerror(); } },
    URL: { createObjectURL: () => 'blob:x', revokeObjectURL() {} },
    makeCanvas: () => ({}), encodeCanvas: async () => ({}),
  }),
  e => e.code === 'decode', 'unreadable file -> decode reason');
await assert.rejects(
  prepareLogoImage({ type: 'text/plain', name: 'x.txt', size: 10 }, fakeDeps()),
  e => e.code === 'unsupported', 'unsupported type -> reason');

// Wiring: no 3MB rejection remains; honest notices.
const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
assert.ok(!app.includes('3*1024*1024'), 'no hard 3MB logo rejection');
assert.ok(app.includes('prepareLogoImage(f,{encodeCanvas})'), 'logo prepared on-device');
assert.ok(app.includes('قُبل الشعار وصُغّر داخل هاتفك'), 'notice explains downscale');
assert.ok(app.includes('قد يكون تالفًا أو بصيغة غير مدعومة'), 'honest unreadable reason');
console.log('PASS logo image: 8MB JPG accepted -> 1024x768, PNG transparency kept, WebP ok, unreadable reason honest');
