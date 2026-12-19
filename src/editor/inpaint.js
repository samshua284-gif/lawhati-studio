// Blemish removal by harmonic (Laplace) inpainting.
//
// Why the old layer-diffusion left a faint dark shadow / patch beside the
// removal (measured 2026-12-19): the pixels immediately outside the user's
// brush mask are contaminated by the blemish's anti-aliased edge, and the
// one-pass inward diffusion propagated that darkness through the whole
// repaired area (mean error ~54/255 inside the mask on a light gradient).
//
// Fix, proven by scripts/test-inpaint.mjs:
// 1. Dilate the repair mask by 3px so the boundary colours feeding the fill
//    come from clean pixels beyond the blemish feather, not from its rim.
// 2. Solve the Laplace equation over the mask (pyramid-initialised SOR
//    relaxation) instead of one-pass layer averaging, so gradients pass
//    through smoothly with no faceted patch or centre ridge.
// 3. Work in premultiplied-alpha space so transparent black pixels
//    (0,0,0,0) cannot darken the fill next to logos / cut-outs.

function dilateMask(mask, width, height, radius) {
  if (radius <= 0) return mask.slice();
  const out = new Uint8Array(mask.length);
  const offsets = [];
  for (let dy = -radius; dy <= radius; dy++)
    for (let dx = -radius; dx <= radius; dx++)
      if (dx * dx + dy * dy <= radius * radius) offsets.push([dx, dy]);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!mask[y * width + x]) continue;
      for (const [dx, dy] of offsets) {
        const xx = x + dx, yy = y + dy;
        if (xx >= 0 && yy >= 0 && xx < width && yy < height) out[yy * width + xx] = 1;
      }
    }
  }
  return out;
}

// One pyramid level: premultiplied RGBA floats, mask = pixels to solve.
function makeLevel(w, h) {
  return { w, h, mask: new Uint8Array(w * h), vals: new Float32Array(w * h * 4) };
}

function downsample(level) {
  const w = Math.max(1, Math.ceil(level.w / 2)), h = Math.max(1, Math.ceil(level.h / 2));
  const coarse = makeLevel(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let fixed = 0, masked = 0;
      const sum = [0, 0, 0, 0], all = [0, 0, 0, 0];
      for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
        const xx = x * 2 + dx, yy = y * 2 + dy;
        if (xx >= level.w || yy >= level.h) continue;
        const i = yy * level.w + xx, k = i * 4;
        for (let ch = 0; ch < 4; ch++) all[ch] += level.vals[k + ch];
        if (level.mask[i]) masked++;
        else { fixed++; for (let ch = 0; ch < 4; ch++) sum[ch] += level.vals[k + ch]; }
      }
      const i = y * w + x, k = i * 4, n = fixed + masked;
      coarse.mask[i] = masked ? 1 : 0;
      const src = fixed ? sum : all, div = fixed || n;
      for (let ch = 0; ch < 4; ch++) coarse.vals[k + ch] = src[ch] / div;
    }
  }
  return coarse;
}

// Neighbour offsets with anisotropic weights. When a strong, coherent edge
// crosses the repair area, diffusion across the edge is suppressed so the
// fill travels along the edge and the step stays sharp instead of becoming
// a wide grey ramp (measured: edge case error 38.8 isotropic). On smooth
// skin/gradients the weights stay isotropic.
function neighbourWeights(strength, gx, gy) {
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  return dirs.map(([dx, dy]) => {
    const len = Math.hypot(dx, dy);
    const across = (dx / len) * gx + (dy / len) * gy;
    return { dx, dy, w: Math.exp(-14 * strength * across * across) / (len * len) };
  });
}

function relax(level, maxIters, omega, neighbours) {
  const { w, h, mask, vals } = level;
  for (let iter = 0; iter < maxIters; iter++) {
    let maxDelta = 0;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (!mask[i]) continue;
        const k = i * 4;
        let n = 0;
        const sum = [0, 0, 0, 0];
        for (const { dx, dy, w: weight } of neighbours) {
          const xx = x + dx, yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
          const q = (yy * w + xx) * 4;
          for (let ch = 0; ch < 4; ch++) sum[ch] += vals[q + ch] * weight;
          n += weight;
        }
        if (!n) continue;
        for (let ch = 0; ch < 4; ch++) {
          const next = vals[k + ch] + omega * (sum[ch] / n - vals[k + ch]);
          const delta = Math.abs(next - vals[k + ch]);
          if (delta > maxDelta) maxDelta = delta;
          vals[k + ch] = next;
        }
      }
    }
    if (maxDelta < 0.2) break;
  }
}

function upsampleInit(coarse, level) {
  for (let y = 0; y < level.h; y++) {
    for (let x = 0; x < level.w; x++) {
      const i = y * level.w + x;
      if (!level.mask[i]) continue;
      // Bilinear sample of the coarse solution at this pixel's centre.
      const cx = Math.min(coarse.w - 1, Math.max(0, (x + 0.5) / 2 - 0.5));
      const cy = Math.min(coarse.h - 1, Math.max(0, (y + 0.5) / 2 - 0.5));
      const x0 = Math.floor(cx), y0 = Math.floor(cy);
      const x1 = Math.min(coarse.w - 1, x0 + 1), y1 = Math.min(coarse.h - 1, y0 + 1);
      const fx = cx - x0, fy = cy - y0, k = i * 4;
      for (let ch = 0; ch < 4; ch++) {
        const top = coarse.vals[(y0 * coarse.w + x0) * 4 + ch] * (1 - fx) + coarse.vals[(y0 * coarse.w + x1) * 4 + ch] * fx;
        const bot = coarse.vals[(y1 * coarse.w + x0) * 4 + ch] * (1 - fx) + coarse.vals[(y1 * coarse.w + x1) * 4 + ch] * fx;
        level.vals[k + ch] = top * (1 - fy) + bot * fy;
      }
    }
  }
}

export function inpaint(imageData, mask, width, height, opts = {}) {
  const source = imageData.data;
  const output = new Uint8ClampedArray(source);
  let selected = 0;
  for (let i = 0; i < mask.length; i++) if (mask[i]) selected++;
  if (!selected) return makeImageData(output, width, height);
  const maxSelection = Math.max(12000, Math.min(40000, Math.floor(width * height * 0.01)));
  if (selected > maxSelection) throw new Error('مساحة التحديد كبيرة لهذه الصورة. قلّل حجم الفرشاة أو قسّم المنطقة إلى أجزاء أصغر.');

  const repair = dilateMask(mask, width, height, opts.dilate ?? 3);

  // Bounding box of the repair area plus a 1px fixed margin.
  let minX = width, minY = height, maxX = -1, maxY = -1;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    if (!repair[y * width + x]) continue;
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (y < minY) minY = y; if (y > maxY) maxY = y;
  }
  minX = Math.max(0, minX - 1); minY = Math.max(0, minY - 1);
  maxX = Math.min(width - 1, maxX + 1); maxY = Math.min(height - 1, maxY + 1);
  const bw = maxX - minX + 1, bh = maxY - minY + 1;

  const finest = makeLevel(bw, bh);
  let fixedSum = [0, 0, 0, 0], fixedCount = 0;
  for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
    const gi = (minY + y) * width + (minX + x), gk = gi * 4;
    const i = y * bw + x, k = i * 4, a = source[gk + 3];
    finest.mask[i] = repair[gi];
    finest.vals[k] = source[gk] * a / 255;
    finest.vals[k + 1] = source[gk + 1] * a / 255;
    finest.vals[k + 2] = source[gk + 2] * a / 255;
    finest.vals[k + 3] = a;
    if (!repair[gi]) { for (let ch = 0; ch < 4; ch++) fixedSum[ch] += finest.vals[k + ch]; fixedCount++; }
  }
  if (!fixedCount) return makeImageData(output, width, height);

  // Edge orientation from the clean ring around the repair area
  // (structure tensor of luminance gradients on untouched pixels only).
  let strength = 0, edgeGx = 1, edgeGy = 0;
  {
    let jxx = 0, jxy = 0, jyy = 0, gradCount = 0;
    const lum = (x, y) => {
      const k = (y * width + x) * 4, a = source[k + 3] / 255;
      return (0.299 * source[k] + 0.587 * source[k + 1] + 0.114 * source[k + 2]) * a;
    };
    const x0 = Math.max(1, minX - 24), x1 = Math.min(width - 2, maxX + 24);
    const y0 = Math.max(1, minY - 24), y1 = Math.min(height - 2, maxY + 24);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      if (repair[y * width + x] || repair[y * width + x - 1] || repair[y * width + x + 1] ||
          repair[(y - 1) * width + x] || repair[(y + 1) * width + x]) continue;
      const gx = (lum(x + 1, y) - lum(x - 1, y)) / 2;
      const gy = (lum(x, y + 1) - lum(x, y - 1)) / 2;
      jxx += gx * gx; jxy += gx * gy; jyy += gy * gy;
      gradCount++;
    }
    if (gradCount) {
      const trace = jxx + jyy;
      const disc = Math.sqrt(Math.max(0, (jxx - jyy) ** 2 + 4 * jxy * jxy));
      const coherence = trace > 0 ? disc / trace : 0;
      const rmsGrad = Math.sqrt(trace / gradCount);
      // Only trust anisotropy for a strong, coherent edge.
      strength = Math.max(0, Math.min(1, (coherence - 0.5) * 2)) *
                 Math.max(0, Math.min(1, (rmsGrad - 3) / 6));
      if (strength > 0) {
        const theta = 0.5 * Math.atan2(2 * jxy, jxx - jyy);
        edgeGx = Math.cos(theta); edgeGy = Math.sin(theta);
      }
    }
  }
  const neighbours = neighbourWeights(strength, edgeGx, edgeGy);

  // Pyramid: solve coarse first, use as initialisation for finer levels.
  const levels = [finest];
  while (levels[levels.length - 1].w > 24 || levels[levels.length - 1].h > 24) {
    levels.push(downsample(levels[levels.length - 1]));
  }
  const coarsest = levels[levels.length - 1];
  for (let i = 0; i < coarsest.mask.length; i++) {
    if (!coarsest.mask[i]) continue;
    // Keep any fixed-child average from downsampling; only seed pure-mask
    // cells (all-zero premultiplied) with the global fixed average.
    const k = i * 4;
    if (coarsest.vals[k + 3] === 0 && fixedSum[3] > 0) {
      for (let ch = 0; ch < 4; ch++) coarsest.vals[k + ch] = fixedSum[ch] / fixedCount;
    }
  }
  for (let li = levels.length - 1; li >= 0; li--) {
    if (li < levels.length - 1) upsampleInit(levels[li + 1], levels[li]);
    relax(levels[li], li === 0 ? 600 : 300, 1.7, neighbours);
  }

  for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
    const i = y * bw + x;
    if (!finest.mask[i]) continue;
    const gi = (minY + y) * width + (minX + x), gk = gi * 4, k = i * 4;
    const a = Math.max(0, Math.min(255, finest.vals[k + 3]));
    output[gk + 3] = Math.round(a);
    if (a > 0.5) {
      for (let ch = 0; ch < 3; ch++) output[gk + ch] = Math.round(finest.vals[k + ch] * 255 / a);
    } else {
      output[gk] = output[gk + 1] = output[gk + 2] = 0;
    }
  }
  return makeImageData(output, width, height);
}

function makeImageData(data, width, height) {
  if (typeof ImageData !== 'undefined') return new ImageData(data, width, height);
  return { data, width, height };
}
