// Gallery save preparation (0.2.66, Hilal's field fault: the enhanced
// transparent logo preview showed checkerboard, but the file saved to
// the gallery appeared white like the previous save).
//
// Two defects made that possible:
//  1. The "unique" file name never changed: its regex was written
//     /(\\.[^.]+)$/ in the source, which matches a literal backslash,
//     so every save reused lawhati-enhanced-WxH.png and collided with
//     earlier (white, pre-fix) saves of the same name in the gallery.
//  2. The save path trusted the data URL's declared MIME type and
//     handed the bytes on unchecked, so nothing guaranteed that a
//     transparent image reached MediaStore as a PNG with a real
//     alpha channel.
//
// Now the caller re-encodes from the decoded pixels when transparency
// is measured, and this module verifies the actual bytes — PNG
// signature and an alpha-bearing IHDR colour type (4 or 6) or a tRNS
// chunk — before anything is written. A transparent image that does
// not verify is refused with an honest error, never saved flattened.

import { tr } from '../i18n.js';

export function parseImageDataUrl(src) {
  const match = typeof src === 'string'
    && src.match(/^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]+={0,2})$/i);
  if (!match) throw new Error('Unsupported image data: expected a PNG, JPEG, or WebP base64 data URL');
  return { mime: match[1].toLowerCase(), base64: match[2] };
}

export function base64ToBytes(base64) {
  if (typeof Buffer !== 'undefined') return new Uint8Array(Buffer.from(base64, 'base64'));
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

// The real format from the file signature, never the declared type.
export function sniffImageMime(bytes) {
  if (!bytes || bytes.length < 12) return null;
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'image/png';
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  const riff = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
  const webp = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]);
  if (riff === 'RIFF' && webp === 'WEBP') return 'image/webp';
  return null;
}

// True only for a PNG whose IHDR colour type carries alpha (4 = grey+
// alpha, 6 = RGBA) or that carries a tRNS transparency chunk.
export function pngHasAlphaChannel(bytes) {
  if (sniffImageMime(bytes) !== 'image/png' || bytes.length < 33) return false;
  const colourType = bytes[25]; // IHDR: 8 sig + 4 len + 4 type + 4 w + 4 h + 1 depth
  if (colourType === 4 || colourType === 6) return true;
  let offset = 8;
  while (offset + 8 <= bytes.length) {
    const length = (bytes[offset] << 24) | (bytes[offset + 1] << 16)
      | (bytes[offset + 2] << 8) | bytes[offset + 3];
    const type = String.fromCharCode(bytes[offset + 4], bytes[offset + 5], bytes[offset + 6], bytes[offset + 7]);
    if (type === 'tRNS') return true;
    if (type === 'IDAT' || length < 0) return false;
    offset += 12 + length;
  }
  return false;
}

// Insert the suffix before the extension. The old inline regex never
// matched, so this is unit-tested with the exact gallery file name.
export function uniqueGalleryFileName(fileName, suffix) {
  return fileName.replace(/(\.[^.]+)$/, '-' + suffix + '$1');
}

// Verify prepared bytes and build the final gallery payload. When the
// image is transparent the bytes must be a PNG with a real alpha
// channel and the name says so, so the new file is distinguishable
// from older white saves in the gallery.
export function gallerySavePayload({ base64, transparent, width, height, suffix }) {
  const bytes = base64ToBytes(base64);
  const mime = sniffImageMime(bytes);
  if (!mime) throw new Error(tr('تعذر التحقق من صيغة الصورة قبل الحفظ.'));
  if (transparent && !pngHasAlphaChannel(bytes)) {
    throw new Error(tr('الصورة شفافة لكن ملف الحفظ بلا قناة شفافة؛ لم يُحفظ ملف مسطّح.'));
  }
  const extension = mime === 'image/jpeg' ? 'jpg' : mime === 'image/webp' ? 'webp' : 'png';
  const base = 'lawhati-enhanced-' + (width || 'image') + 'x' + (height || '')
    + (transparent ? '-transparent' : '');
  const fileName = uniqueGalleryFileName(base + '.' + extension, suffix);
  return { base64, mime, fileName, transparent: !!transparent };
}
