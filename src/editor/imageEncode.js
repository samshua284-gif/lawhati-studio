// Encoding an enhanced/retouched canvas (0.2.65, Hilal's field fault:
// a transparent 800x800 logo enhanced with «تفاصيل أقوى» came back as
// a 2000x2000 JPEG on white — alpha lost, in preview and in the saved
// file). The old decision scanned a 64x64 thumbnail of the canvas and
// chose JPEG when it saw no alpha; that thumbnail is not proof. Now:
//  - when the caller already knows the result pixels (enhancement),
//    transparency is decided from those pixels themselves;
//  - otherwise the whole canvas is scanned in strips, never a
//    downscaled thumbnail;
//  - any doubt encodes PNG, which keeps alpha, never JPEG.
export function hasTransparentPixels(data, threshold = 250) {
  if (!data) return false;
  for (let i = 3; i < data.length; i += 4) if (data[i] < threshold) return true;
  return false;
}

export function imageMimeForTransparency(transparent) {
  return transparent ? 'image/png' : 'image/jpeg';
}

export function canvasHasTransparency(canvas) {
  try {
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return true;
    const strip = 128;
    for (let y = 0; y < canvas.height; y += strip) {
      const h = Math.min(strip, canvas.height - y);
      if (hasTransparentPixels(ctx.getImageData(0, y, canvas.width, h).data)) return true;
    }
    return false;
  } catch {
    return true;
  }
}

// Returns {data, type}. opts.transparent, when given, is the caller's
// measured knowledge of the result pixels and overrides scanning.
export function encodeCanvas(canvas, opts = {}) {
  const transparent = typeof opts.transparent === 'boolean'
    ? opts.transparent
    : canvasHasTransparency(canvas);
  const type = imageMimeForTransparency(transparent);
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => {
      if (!blob) { reject(new Error('encode')); return; }
      const reader = new FileReader();
      reader.onload = () => resolve({ data: reader.result, type });
      reader.onerror = () => reject(reader.error || new Error('encode'));
      reader.readAsDataURL(blob);
    }, type, opts.quality ?? 0.92);
  });
}
