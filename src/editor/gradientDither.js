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
//
// 0.7.37, Hilal «تبدو أفضل قليلا» + «في كل إصلاحك استعملي كل
// الحلول مره واحده»: all solutions at once. Measured on his
// indigo/turquoise ramps through JPEG + viewer downscale
// (column-profile wobble vs the ideal ramp): 0.7.36 = 0.30,
// stronger block noise alone plateaus ~0.29 (JPEG is the
// bottleneck), analytic float gradient + TPDF pixel dither
// stored losslessly = 0.03-0.06, the same through JPEG q99 =
// 0.22-0.26. So now, for every field/template/orientation:
// 1. Gradient pixels are re-rendered analytically at float
//    precision from the stops (a pixel is only replaced when
//    its painted colour already matches the float gradient
//    within 5 levels, so text/shapes above the band are never
//    touched), with TPDF pixel dither ±1.5 plus the 4x4 block
//    noise at ±2.0 that survives JPEG on large designs.
// 2. PDF strips of gradient designs up to 10MP are stored
//    losslessly (FlateDecode, see printPdf.js/App.jsx) so no
//    JPEG step edges return; larger gradient designs encode
//    JPEG at q99 instead of q97.
// 3. PNG export gets the same analytic re-render (it is
//    already lossless).
// Non-matching pixels inside a gradient rect keep the 0.7.36
// block noise; white/black stay exact via the extreme fade.
//
// 0.7.38, Hilal «ما زال توجد ظلال لونيه» (colour shades remain,
// editor + saved screenshots): the remaining shades are in the
// colour path itself. Canvas interpolates stops in sRGB, so
// lightness steps vary ~2x along his indigo ramp and the path
// kinks at the middle stop — a visible darker purple shade
// band. All solutions at once, every field/template/orientation:
// 1. The gradient path is a Catmull-Rom spline through the
//    stops in OKLab (perceptual): lightness steps become
//    uniform (measured min/max step 0.0075/0.0148 sRGB ->
//    0.0121/0.0124 OKLab on the night ramp) and there is no
//    derivative kink at the middle stop. The painter (editor
//    Konva, band extension, SVG) receives the same path
//    densified to 33 stops, so editor and saved file match;
//    the analytic re-render uses the float spline directly.
// 2. Multi-scale dither: TPDF pixel noise +-2.0, 4x4 block
//    +-2.6 and a coarse 16x16 block +-1.1 that survives the
//    phone viewer's downscale, all per channel.
// 3. Lossless PDF strips for gradient designs up to 20MP
//    (was 10MP); larger still JPEG q99.

export const GRADIENT_DITHER_AMP = 2.6;
export const GRADIENT_DITHER_BLOCK = 4;
export const GRADIENT_TPDF_AMP = 2.0;
export const GRADIENT_BLOCK_AMP = 2.6;
export const GRADIENT_COARSE_BLOCK = 16;
export const GRADIENT_COARSE_AMP = 1.1;
export const GRADIENT_MATCH_TOL = 5;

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

// Coarse 16x16 block noise in [-1, 1): survives viewer
// downscaling that averages the fine dither away.
export function coarseNoiseAt(x, y, channel = 0) {
  const bx = Math.floor(x / GRADIENT_COARSE_BLOCK);
  const by = Math.floor(y / GRADIENT_COARSE_BLOCK);
  let h = Math.imul(bx | 0, 2246822519) ^ Math.imul(by | 0, 3266489917)
    ^ Math.imul((channel | 0) + 7, 374761393);
  h = Math.imul(h ^ (h >>> 13), 668265263);
  return ((h ^ (h >>> 16)) >>> 0) / 2147483648 - 1;
}

// TPDF (triangular) pixel noise per channel in [-amp, amp]:
// sum of two independent uniforms, the textbook dither for
// quantisation — it decorrelates the step edges completely
// while averaging to zero. Two hashes per pixel, channel
// noises taken from hash bytes.
function tpdfNoise(x, y, out) {
  let h1 = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ 0x9e3779b9;
  h1 = Math.imul(h1 ^ (h1 >>> 13), 1274126177); h1 ^= h1 >>> 16;
  let h2 = Math.imul(x | 0, 2246822519) ^ Math.imul(y | 0, 3266489917) ^ 0x85ebca6b;
  h2 = Math.imul(h2 ^ (h2 >>> 13), 668265263); h2 ^= h2 >>> 16;
  out[0] = (((h1 & 255) + (h2 & 255)) / 255 - 1) * GRADIENT_TPDF_AMP;
  out[1] = ((((h1 >>> 8) & 255) + ((h2 >>> 8) & 255)) / 255 - 1) * GRADIENT_TPDF_AMP;
  out[2] = ((((h1 >>> 16) & 255) + ((h2 >>> 16) & 255)) / 255 - 1) * GRADIENT_TPDF_AMP;
}

export function designHasGradient(items) {
  return (items || []).some((it) => it && !it.hidden
    && Array.isArray(it.gradientStops) && it.gradientStops.length >= 4);
}

// Parse Konva gradientStops [at, '#rrggbb', ...] into sorted
// [at, [r, g, b]] float stops. Null when unusable.
export function parseGradientStops(stops) {
  if (!Array.isArray(stops) || stops.length < 4 || stops.length % 2) return null;
  const out = [];
  for (let i = 0; i < stops.length; i += 2) {
    const at = Number(stops[i]);
    const hex = String(stops[i + 1] || '');
    if (!Number.isFinite(at) || !/^#[0-9a-f]{3,8}$/i.test(hex)) return null;
    let v = hex.slice(1);
    if (v.length === 3 || v.length === 4) v = v.split('').map((c) => c + c).join('');
    const rgb = [parseInt(v.slice(0, 2), 16), parseInt(v.slice(2, 4), 16), parseInt(v.slice(4, 6), 16)];
    out.push([Math.min(1, Math.max(0, at)), rgb, rgbToOklab(rgb)]);
  }
  out.sort((a, b) => a[0] - b[0]);
  return out;
}

// OKLab (perceptual) conversions, float throughout.
const srgbToLin = (c) => { const v = c / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const linToSrgb = (c) => 255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.max(c, 0) ** (1 / 2.4) - 0.055);
export function rgbToOklab([r, g, b]) {
  const R = srgbToLin(r), G = srgbToLin(g), B = srgbToLin(b);
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s];
}
export function oklabToRgb([L, a, b], out) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.2914855480 * b) ** 3;
  out[0] = Math.min(255, Math.max(0, linToSrgb(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s)));
  out[1] = Math.min(255, Math.max(0, linToSrgb(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s)));
  out[2] = Math.min(255, Math.max(0, linToSrgb(-0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s)));
  return out;
}

// Float colour of parsed stops at t: monotone-cubic spline through
// the stops in OKLab (linear for two stops), so lightness moves
// uniformly and the path has no kink/shade band at a middle
// stop. Endpoints are the exact stop colours.
export function gradientFloatColor(stops, t, out) {
  const first = stops[0], last = stops[stops.length - 1];
  if (t <= first[0]) { out[0] = first[1][0]; out[1] = first[1][1]; out[2] = first[1][2]; return out; }
  if (t >= last[0]) { out[0] = last[1][0]; out[1] = last[1][1]; out[2] = last[1][2]; return out; }
  for (let i = 0; i + 1 < stops.length; i++) {
    const [a, , la] = stops[i], [b, , lb] = stops[i + 1];
    if (t >= a && t <= b) {
      const dt = b - a, f = dt === 0 ? 0 : (t - a) / dt;
      // Monotone-cubic (Fritsch-Carlson) tangents per channel:
      // no kink at interior stops, no end slowdown, no overshoot.
      const delta = (j) => {
        const d = stops[j + 1][0] - stops[j][0];
        return [0, 1, 2].map((c) => (d === 0 ? 0 : (stops[j + 1][2][c] - stops[j][2][c]) / d));
      };
      const tangent = (j) => {
        if (j <= 0) return delta(0);
        if (j >= stops.length - 1) return delta(stops.length - 2);
        const d0 = delta(j - 1), d1 = delta(j);
        const w0 = stops[j][0] - stops[j - 1][0], w1 = stops[j + 1][0] - stops[j][0];
        return [0, 1, 2].map((c) => {
          if (d0[c] * d1[c] <= 0) return 0;
          const wh = (w0 + w1) / 2;
          return wh / ((w0 / (2 * d0[c])) + (w1 / (2 * d1[c])));
        });
      };
      const ma = tangent(i), mb = tangent(i + 1);
      const f2 = f * f, f3 = f2 * f;
      const lab = [0, 1, 2].map((c) => (2 * f3 - 3 * f2 + 1) * la[c]
        + (f3 - 2 * f2 + f) * dt * ma[c]
        + (-2 * f3 + 3 * f2) * lb[c]
        + (f3 - f2) * dt * mb[c]);
      return oklabToRgb(lab, out);
    }
  }
  out[0] = last[1][0]; out[1] = last[1][1]; out[2] = last[1][2];
  return out;
}

// Densify raw stops into many sRGB stops sampling the OKLab
// spline, for painters that only interpolate in sRGB (editor
// Konva, canvas band extension, SVG). Same path as the analytic
// re-render, so editor and saved file show the same colours.
// Returns the original stops when unusable.
export function densifyGradientStops(stops, samples = 33) {
  const parsed = parseGradientStops(stops);
  if (!parsed) return stops;
  const out = [], fc = [0, 0, 0];
  const hex = (v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0');
  for (let i = 0; i < samples; i++) {
    const t = i / (samples - 1);
    gradientFloatColor(parsed, t, fc);
    out.push(t, `#${hex(fc[0])}${hex(fc[1])}${hex(fc[2])}`);
  }
  return out;
}

// Gradient fraction t for one canvas pixel of a spec. A spec is
// either axis-mapped (panel: {ax0, ay0, ax1, ay1} canvas
// endpoints, projection exactly like createLinearGradient) or
// shape-mapped ({shape: {originX, originY, scale, rotation,
// width, height, shapeKind}, direction} — the Konva node box).
function specT(spec, x, y) {
  if (spec.shape) {
    const s = spec.shape;
    const dx = (x - s.originX) / s.scale, dy = (y - s.originY) / s.scale;
    const rad = -(Number(s.rotation) || 0) * Math.PI / 180;
    const cos = Math.cos(rad), sin = Math.sin(rad);
    const lx = dx * cos - dy * sin, ly = dx * sin + dy * cos;
    const centred = ['ellipse', 'star', 'triangle'].includes(s.shapeKind);
    const fx = centred ? lx / s.width + 0.5 : lx / s.width;
    const fy = centred ? ly / s.height + 0.5 : ly / s.height;
    if (spec.direction === 'horizontal') return fx;
    if (spec.direction === 'vertical') return fy;
    const w = s.width, h = s.height;
    return (fx * w * w + fy * h * h) / (w * w + h * h);
  }
  const vx = spec.ax1 - spec.ax0, vy = spec.ay1 - spec.ay0;
  const len2 = vx * vx + vy * vy;
  if (!(len2 > 0)) return 0;
  return ((x - spec.ax0) * vx + (y - spec.ay0) * vy) / len2;
}

const fadeOf = (v) => Math.min(1, Math.min(v, 255 - v) / 24);

// Dither RGBA pixel data in place. rects (canvas coordinates)
// limit the work to gradient areas; omitted rects dither the
// whole canvas. specs (see printRender.gradientDitherSpecs)
// additionally re-render matching gradient pixels at float
// precision. offsetY is the strip's page Y so the noise is
// continuous across strip boundaries. Alpha is never touched,
// and near-black/near-white pixels (text, outlines) are left
// almost alone by the extreme fade.
export function ditherPixels(data, width, height, { rects = null, specs = null, offsetY = 0, amp = GRADIENT_DITHER_AMP } = {}) {
  if (!data || !(width > 0) || !(height > 0)) return 0;
  const specList = (Array.isArray(specs) ? specs : [])
    .map((sp) => ({ ...sp, parsed: parseGradientStops(sp.stops) }))
    .filter((sp) => sp.parsed && sp.rect);
  const areas = Array.isArray(rects)
    ? rects.map((r) => ({
      x0: Math.max(0, Math.floor(r.x)), y0: Math.max(0, Math.floor(r.y)),
      x1: Math.min(width, Math.ceil(r.x + r.width)),
      y1: Math.min(height, Math.ceil(r.y + r.height)),
    })).filter((r) => r.x1 > r.x0 && r.y1 > r.y0)
    : specList.length ? [] : [{ x0: 0, y0: 0, x1: width, y1: height }];
  let touched = 0;
  const done = specList.length ? new Uint8Array(width * height) : null;
  const fc = [0, 0, 0], tn = [0, 0, 0];

  // 1. Analytic float re-render inside each spec rect.
  for (const sp of specList) {
    const x0 = Math.max(0, Math.floor(sp.rect.x)), y0 = Math.max(0, Math.floor(sp.rect.y));
    const x1 = Math.min(width, Math.ceil(sp.rect.x + sp.rect.width));
    const y1 = Math.min(height, Math.ceil(sp.rect.y + sp.rect.height));
    if (x1 <= x0 || y1 <= y0) continue;
    const analytic = (sp.opacity ?? 1) >= 0.99;
    // Horizontal axis: colour depends on x only — precompute.
    let colColors = null;
    if (analytic && !sp.shape && sp.ay0 === sp.ay1 && sp.ax0 !== sp.ax1) {
      colColors = new Float32Array((x1 - x0) * 3);
      for (let x = x0; x < x1; x++) {
        gradientFloatColor(sp.parsed, specT(sp, x, y0), fc);
        colColors.set(fc, (x - x0) * 3);
      }
    }
    for (let y = y0; y < y1; y++) {
      let i = (y * width + x0) * 4;
      for (let x = x0; x < x1; x++, i += 4) {
        if (data[i + 3] === 0 || done[y * width + x]) continue;
        let replaced = false;
        if (analytic) {
          if (colColors) { const o = (x - x0) * 3; fc[0] = colColors[o]; fc[1] = colColors[o + 1]; fc[2] = colColors[o + 2]; }
          else gradientFloatColor(sp.parsed, specT(sp, x, y), fc);
          if (Math.abs(data[i] - fc[0]) <= GRADIENT_MATCH_TOL
            && Math.abs(data[i + 1] - fc[1]) <= GRADIENT_MATCH_TOL
            && Math.abs(data[i + 2] - fc[2]) <= GRADIENT_MATCH_TOL) {
            tpdfNoise(x, y + offsetY, tn);
            for (let c = 0; c < 3; c++) {
              const n = tn[c] + ditherNoiseAt(x, y + offsetY, c) * GRADIENT_BLOCK_AMP
                + coarseNoiseAt(x, y + offsetY, c) * GRADIENT_COARSE_AMP;
              data[i + c] = fc[c] + n * fadeOf(fc[c]);
            }
            replaced = true;
          }
        }
        if (!replaced) {
          for (let c = 0; c < 3; c++) {
            const v = data[i + c];
            const f = fadeOf(v);
            if (f > 0) data[i + c] = v + (ditherNoiseAt(x, y + offsetY, c) * amp + coarseNoiseAt(x, y + offsetY, c) * GRADIENT_COARSE_AMP) * f;
          }
        }
        done[y * width + x] = 1;
        touched++;
      }
    }
  }

  // 2. Plain rects (no spec): the 0.7.36 block noise.
  for (const a of areas) {
    for (let y = a.y0; y < a.y1; y++) {
      let i = (y * width + a.x0) * 4;
      for (let x = a.x0; x < a.x1; x++, i += 4) {
        if (data[i + 3] === 0) continue;
        if (done && done[y * width + x]) continue;
        for (let c = 0; c < 3; c++) {
          const n = ditherNoiseAt(x, y + offsetY, c) * amp + coarseNoiseAt(x, y + offsetY, c) * GRADIENT_COARSE_AMP;
          const v = data[i + c];
          const fade = fadeOf(v);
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
