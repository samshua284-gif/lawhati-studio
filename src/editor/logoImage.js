// 0.2.97, Hilal: «حجم الشعار يجب ألا يتجاوز 3 ميجابايت» and
// «تعذر فتح ملف الشعار» for a JPG — a normal phone photo must be
// accepted and shrunk on-device to a sensible logo size instead of
// rejected. Transparency (PNG/WebP alpha) is preserved; opaque
// photos store as JPEG.
export const LOGO_MAX_DIMENSION = 1024;
export const LOGO_TYPES = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];

export function logoFileKind(file) {
  const type = String(file?.type || '').toLowerCase();
  if (LOGO_TYPES.includes(type)) return type === 'image/jpg' ? 'image/jpeg' : type;
  const name = String(file?.name || '').toLowerCase();
  if (name.endsWith('.png')) return 'image/png';
  if (name.endsWith('.jpg') || name.endsWith('.jpeg')) return 'image/jpeg';
  if (name.endsWith('.webp')) return 'image/webp';
  return '';
}

export function logoTargetSize(width, height, maxDimension = LOGO_MAX_DIMENSION) {
  const w = Math.max(1, Math.round(Number(width) || 1));
  const h = Math.max(1, Math.round(Number(height) || 1));
  const scale = Math.min(1, maxDimension / Math.max(w, h));
  return {
    width: Math.max(1, Math.round(w * scale)),
    height: Math.max(1, Math.round(h * scale)),
    scaled: scale < 1,
  };
}

// Decode + downscale + encode. deps injectable for tests.
export async function prepareLogoImage(file, deps = {}) {
  const kind = logoFileKind(file);
  if (!kind) {
    const error = new Error('unsupported-logo-type');
    error.code = 'unsupported';
    throw error;
  }
  const createBitmap = deps.createImageBitmap
    || (typeof createImageBitmap === 'function' ? createImageBitmap : null);
  const makeCanvas = deps.makeCanvas || (() => document.createElement('canvas'));
  const encode = deps.encodeCanvas;
  let bitmap = null, objectUrl = '';
  try {
    if (createBitmap) {
      try { bitmap = await createBitmap(file); } catch { bitmap = null; }
    }
    if (!bitmap) {
      const ImageCtor = deps.Image || Image;
      const urlApi = deps.URL || URL;
      objectUrl = urlApi.createObjectURL(file);
      bitmap = await new Promise((resolve, reject) => {
        const img = new ImageCtor();
        img.onload = () => resolve(img);
        img.onerror = () => reject(Object.assign(new Error('decode'), { code: 'decode' }));
        img.src = objectUrl;
      });
    }
    const sourceWidth = bitmap.naturalWidth || bitmap.width;
    const sourceHeight = bitmap.naturalHeight || bitmap.height;
    if (!sourceWidth || !sourceHeight)
      throw Object.assign(new Error('decode'), { code: 'decode' });
    const target = logoTargetSize(sourceWidth, sourceHeight);
    const canvas = makeCanvas();
    canvas.width = target.width;
    canvas.height = target.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw Object.assign(new Error('canvas'), { code: 'canvas' });
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, 0, 0, target.width, target.height);
    // encodeCanvas scans alpha: transparent -> PNG, opaque -> JPEG.
    const { data, type } = await encode(canvas, { quality: 0.9 });
    return {
      data, type, kind,
      width: target.width, height: target.height,
      sourceWidth, sourceHeight,
      scaled: target.scaled,
      originalBytes: Number(file.size) || 0,
      storedBytes: Math.round((String(data).length * 3) / 4),
    };
  } finally {
    if (bitmap && typeof bitmap.close === 'function') bitmap.close();
    if (objectUrl) (deps.URL || URL).revokeObjectURL(objectUrl);
  }
}
