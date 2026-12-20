// Clone-patch element removal (Hilal's own idea, 2026-12-20:
// «لماذا لانقص بقعة الجدار ونلصقها مكان المكيف»): the user boxes the
// element, then boxes a clean patch of the real background, and the app
// pastes that real texture over the element with feathered edges.
// Automatic fill left a ghost on the tilted air-conditioner photo
// through 0.2.72; real wall pixels cannot reflect a ceiling mural.
import { boxAngle, clampBox, fromBoxLocal, toBoxLocal } from './retouchBox.js';

// Default clean-patch box: same size and tilt as the element box,
// placed below it when it fits, else above, else beside, else clamped
// into the image. The user then drags/resizes/tilts it freely.
export function defaultSourceBox(dest, width, height) {
  const gap = Math.max(8, Math.round(dest.h * 0.08));
  const candidates = [
    { ...dest, y: dest.y + dest.h + gap },
    { ...dest, y: dest.y - dest.h - gap },
    { ...dest, x: dest.x + dest.w + gap },
    { ...dest, x: dest.x - dest.w - gap },
  ];
  for (const c of candidates)
    if (c.x >= 0 && c.y >= 0 && c.x + c.w <= width && c.y + c.h <= height)
      return clampBox(c, width, height);
  return clampBox({ ...dest, y: dest.y + dest.h + gap }, width, height);
}

const smooth = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };

// Bilinear sample of the source image at fractional pixel coords,
// clamped to the image edge. Reads the ORIGINAL pixels only, so a
// source box overlapping the element box still copies pre-paste data.
function sample(data, width, height, x, y, out) {
  const x0 = Math.max(0, Math.min(width - 1, Math.floor(x)));
  const y0 = Math.max(0, Math.min(height - 1, Math.floor(y)));
  const x1 = Math.min(width - 1, x0 + 1), y1 = Math.min(height - 1, y0 + 1);
  const fx = Math.max(0, Math.min(1, x - x0)), fy = Math.max(0, Math.min(1, y - y0));
  for (let ch = 0; ch < 4; ch++) {
    const a = data[(y0 * width + x0) * 4 + ch], b = data[(y0 * width + x1) * 4 + ch];
    const c = data[(y1 * width + x0) * 4 + ch], d = data[(y1 * width + x1) * 4 + ch];
    out[ch] = (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
  }
}

// Paste source-box pixels into the element (dest) box. Both boxes may
// be tilted independently: each dest pixel maps through dest-local
// coordinates, scaled to source-local coordinates, then to the image.
// Feather: blend weight rises smoothly from 0 at the dest edge to 1
// `feather` pixels inside, so no hard rectangle edge can appear.
// Pixels outside the dest box are byte-identical to the input; alpha
// inside blends toward the source alpha (transparent stays honest).
// Chunked by rows with yields, progress and cancel, like inpaintAsync.
export async function clonePatchAsync(imageData, dest, source, width, height, opts = {}) {
  const { signal, onProgress } = opts;
  const feather = Math.max(2, Math.min(24,
    opts.feather ?? (Math.round(Math.min(dest.w, dest.h) * 0.06) || 8)));
  const src = imageData.data;
  const out = new Uint8ClampedArray(src); // the one full copy
  const corners = [[0, 0], [dest.w, 0], [dest.w, dest.h], [0, dest.h]]
    .map(([x, y]) => fromBoxLocal(dest, { x, y }));
  const minX = Math.max(0, Math.floor(Math.min(...corners.map(c => c.x))));
  const maxX = Math.min(width - 1, Math.ceil(Math.max(...corners.map(c => c.x))));
  const minY = Math.max(0, Math.floor(Math.min(...corners.map(c => c.y))));
  const maxY = Math.min(height - 1, Math.ceil(Math.max(...corners.map(c => c.y))));
  const rows = Math.max(1, maxY - minY + 1);
  const px = [0, 0, 0, 0];
  const chunkRows = Math.max(4, Math.floor(40000 / Math.max(1, maxX - minX + 1)));
  for (let y = minY; y <= maxY; y++) {
    if ((y - minY) % chunkRows === 0) {
      if (signal?.aborted) { const e = new Error('aborted'); e.name = 'AbortError'; throw e; }
      onProgress?.((y - minY) / rows);
      await new Promise(r => setTimeout(r, 0));
    }
    for (let x = minX; x <= maxX; x++) {
      const local = toBoxLocal(dest, { x: x + 0.5, y: y + 0.5 });
      if (local.x < 0 || local.x >= dest.w || local.y < 0 || local.y >= dest.h) continue;
      const edge = Math.min(local.x, local.y, dest.w - local.x, dest.h - local.y);
      // Weight is already high at the border itself: feathering must
      // soften the texture join, never leave a dark element rim.
      const weight = smooth((edge + feather * 2.5) / (feather * 2.8));
      if (weight <= 0) continue;
      const sLocal = { x: local.x / dest.w * source.w, y: local.y / dest.h * source.h };
      const sPoint = fromBoxLocal(source, sLocal);
      sample(src, width, height, sPoint.x - 0.5, sPoint.y - 0.5, px);
      const p = (y * width + x) * 4;
      for (let ch = 0; ch < 4; ch++)
        out[p + ch] = Math.round(src[p + ch] * (1 - weight) + px[ch] * weight);
    }
  }
  onProgress?.(1);
  const result = typeof ImageData !== 'undefined'
    ? new ImageData(out, width, height)
    : { data: out, width, height };
  return result;
}

export { boxAngle };
