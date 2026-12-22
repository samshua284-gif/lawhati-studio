// 0.7.35, Hilal «ما زالت خطوط في اللون»: the saved gradient
// showed visible vertical lines. That is gradient banding: an
// 8-bit canvas can only hold 256 levels per channel, so a slow
// gradient (turquoise band across a sticker) changes colour in
// discrete steps several pixels wide, and JPEG keeps the step
// edges. The cure is dithering: a tiny deterministic noise
// added inside gradient areas before encoding breaks the
// coherent step edges; the eye averages it back into a smooth
// gradient. Applied to the PDF print strips (gradient rects
// only) and the PNG preview export (whole canvas, only when
// the design has a gradient), for all fields/templates/
// orientations. Editor display is untouched.
//
// 0.7.36, Hilal «لاتزال»: lines still showed after 0.7.35.
// Measured through real JPEG q97 encode + phone-viewer
// downscale on his indigo/turquoise ramps: single-pixel noise
// at ±1.8, same on all channels, is mostly erased by JPEG
// chroma subsampling and viewer scaling, leaving column step
// peaks ~1.5-2 levels. Independent noise per channel in 4x4
// blocks at ±2.6 survives both and cuts those peaks to
// ~0.4-0.8 levels, while 4 print pixels is far below visible
// grain at print size. Faded out near pure black/white so
// text stays clean.

export const GRADIENT_DITHER_AMP = 2.6;
export const GRADIENT_DITHER_BLOCK = 4;

// Deterministic noise in [-1, 1): integer hash of the page
// block coordinates and channel, so strips dither consistently
// (page coordinates, any strip offset) and re-saves of the
// same design produce the same pixels.
export function ditherNoiseAt(x, y, channel = 0) {
  const bx = Math.floor(x / GRADIENT_DITHER_BLOCK);
  const by = Math.floor(y / GRADIENT_DITHER_BLOCK);
  let h = Math.imul(bx | 0, 374761393) ^ Math.imul(by | 0, 668265263)
    ^ Math.imul((channel | 0) + 1, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 2147483648 - 1;
}

export function designHasGradient(items) {
  return (items || []).some((it) => it && !it.hidden
    && Array.isArray(it.gradientStops) && it.gradientStops.length >= 4);
}

// Dither RGBA pixel data in place. rects (canvas coordinates)
// limit the work to gradient areas; omitted rects dither the
// whole canvas. offsetY is the strip's page Y so the noise is
// continuous across strip boundaries. Alpha is never touched,
// and near-black/near-white pixels (text, outlines) are left
// almost alone by the extreme fade.
export function ditherPixels(data, width, height, { rects = null, offsetY = 0, amp = GRADIENT_DITHER_AMP } = {}) {
  if (!data || !(width > 0) || !(height > 0)) return 0;
  const areas = Array.isArray(rects)
    ? rects.map((r) => ({
      x0: Math.max(0, Math.floor(r.x)), y0: Math.max(0, Math.floor(r.y)),
      x1: Math.min(width, Math.ceil(r.x + r.width)),
      y1: Math.min(height, Math.ceil(r.y + r.height)),
    })).filter((r) => r.x1 > r.x0 && r.y1 > r.y0)
    : [{ x0: 0, y0: 0, x1: width, y1: height }];
  let touched = 0;
  for (const a of areas) {
    for (let y = a.y0; y < a.y1; y++) {
      let i = (y * width + a.x0) * 4;
      for (let x = a.x0; x < a.x1; x++, i += 4) {
        if (data[i + 3] === 0) continue;
        for (let c = 0; c < 3; c++) {
          const n = ditherNoiseAt(x, y + offsetY, c) * amp;
          const v = data[i + c];
          // Fade near 0 and 255: white text on the band and
          // black outlines keep their exact colour.
          const fade = Math.min(1, Math.min(v, 255 - v) / 24);
          if (fade > 0) data[i + c] = v + n * fade;
        }
        touched++;
      }
    }
  }
  return touched;
}

// Canvas wrapper used by the exporters. Returns pixels touched;
// a missing 2d context or tainted canvas leaves pixels as they
// were instead of failing the save.
export function ditherCanvas(canvas, options = {}) {
  try {
    const ctx = canvas?.getContext?.('2d');
    if (!ctx || !(canvas.width > 0) || !(canvas.height > 0)) return 0;
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const touched = ditherPixels(img.data, canvas.width, canvas.height, options);
    if (touched > 0) ctx.putImageData(img, 0, 0);
    return touched;
  } catch {
    return 0;
  }
}
