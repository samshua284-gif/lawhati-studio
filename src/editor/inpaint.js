import {tr} from '../i18n.js';

// Selection-size ceiling (0.2.65, Hilal: «إصلاح مشكله التحديد
// بالاحمر» — a box around the star of his enhanced 2000x2000
// transparent logo was refused as «مساحة التحديد كبيرة» although
// the box was exactly the element's size). The old ceiling was a
// flat 40,000 pixels (a 200x200 box) however large the image.
// The ceiling now scales with the image: 90% of its pixels for
// whole-element removal («إزالة عنصر» — 0.2.66, Hilal: star removal
// succeeded but a box around the whole crescent, ~70% of his
// 2000x2000 logo, was still refused at the old 30% element ceiling)
// and likewise for blemish removal by brush or box (Hilal: «وفي
// ازالة العيب تظهر الرساله باللون الأحمر عندما يكون حجم الفرشاه او
// المربع كبير»). Memory stays bounded: the solve is async, chunked
// with progress/cancellation, pyramid-reduced, its bounding box is
// scale-reduced on huge selections, and a selection on a transparent
// background clears without any solve at all.
export function maxSelectionFor(width, height, element = false) {
  const pixels = Math.max(1, width * height);
  return Math.max(12000, Math.floor(pixels * 0.90));
}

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
//
// Freeze fix (2026-12-19, Hilal: «عند ازالة العيب المحدد تعليق التطبيق»):
// the whole solve used to run synchronously on the main thread, and relax()
// rescanned the repair bounding box on every iteration — a long diagonal
// stroke on a 4000x3000 image has a ~3600x2600 box, so up to 600 iterations
// scanned ~9.4M cells each although only ~37k pixels were selected
// (measured 1.4s on a fast host; several seconds of frozen UI on a phone).
// Now relax() iterates only the masked pixel indices (same row-major order,
// identical maths), and the core is a generator: inpaintAsync() drains it in
// short time slices, yielding to the event loop between slices, reporting
// progress and honouring cancellation. inpaint() keeps the old synchronous
// behaviour for tests.

function* dilateSteps(indices, width, height, radius) {
  const out = new Uint8Array(width * height);
  if (radius <= 0) {
    for (const i of indices) out[i] = 1;
    return out;
  }
  const offsets = [];
  for (let dy = -radius; dy <= radius; dy++)
    for (let dx = -radius; dx <= radius; dx++)
      if (dx * dx + dy * dy <= radius * radius) offsets.push([dx, dy]);
  let n = 0;
  for (const i of indices) {
    const x = i % width, y = (i / width) | 0;
    for (const [dx, dy] of offsets) {
      const xx = x + dx, yy = y + dy;
      if (xx >= 0 && yy >= 0 && xx < width && yy < height) out[yy * width + xx] = 1;
    }
    if ((++n & 16383) === 0) yield 0.02;
  }
  return out;
}

// One pyramid level: premultiplied RGBA floats, mask = pixels to solve.
function makeLevel(w, h) {
  return { w, h, mask: new Uint8Array(w * h), vals: new Float32Array(w * h * 4), indices: null };
}

function maskedIndices(level) {
  if (level.indices) return level.indices;
  const list = [];
  for (let i = 0; i < level.mask.length; i++) if (level.mask[i]) list.push(i);
  level.indices = Int32Array.from(list);
  return level.indices;
}

function* downsampleSteps(level) {
  const w = Math.max(1, Math.ceil(level.w / 2)), h = Math.max(1, Math.ceil(level.h / 2));
  const coarse = makeLevel(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let fixed = 0, masked = 0;
      let s0 = 0, s1 = 0, s2 = 0, s3 = 0, a0 = 0, a1 = 0, a2 = 0, a3 = 0;
      for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
        const xx = x * 2 + dx, yy = y * 2 + dy;
        if (xx >= level.w || yy >= level.h) continue;
        const i = yy * level.w + xx, k = i * 4;
        a0 += level.vals[k]; a1 += level.vals[k + 1]; a2 += level.vals[k + 2]; a3 += level.vals[k + 3];
        if (level.mask[i]) masked++;
        else { fixed++; s0 += level.vals[k]; s1 += level.vals[k + 1]; s2 += level.vals[k + 2]; s3 += level.vals[k + 3]; }
      }
      const i = y * w + x, k = i * 4, n = fixed + masked;
      coarse.mask[i] = masked ? 1 : 0;
      const div = fixed || n;
      coarse.vals[k] = (fixed ? s0 : a0) / div;
      coarse.vals[k + 1] = (fixed ? s1 : a1) / div;
      coarse.vals[k + 2] = (fixed ? s2 : a2) / div;
      coarse.vals[k + 3] = (fixed ? s3 : a3) / div;
    }
    if ((y & 15) === 15) yield;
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

// Yields the number of masked indices processed since the last yield, so
// the caller can report progress by real work done. (0.2.69, Hilal: the
// counter stood at 90% for a long time removing a tilted air conditioner
// and likewise for blemishes — progress was capped at 0.9 after ~120
// yield chunks while the finest level still had most of its iterations
// to run, so most of the solve happened behind a frozen 90%.)
function* relaxSteps(level, maxIters, omega, neighbours) {
  const { w, h, vals } = level;
  const indices = maskedIndices(level);
  const ndx = [], ndy = [], nw = [], noff = [];
  let totalW = 0;
  for (const { dx, dy, w: weight } of neighbours) {
    ndx.push(dx); ndy.push(dy); nw.push(weight); noff.push((dy * w + dx) * 4); totalW += weight;
  }
  const nn = ndx.length;
  for (let iter = 0; iter < maxIters; iter++) {
    let maxDelta = 0, sinceYield = 0;
    for (let n = 0; n < indices.length; n++) {
      const i = indices[n];
      const x = i % w, y = (i / w) | 0, k = i * 4;
      let s0 = 0, s1 = 0, s2 = 0, s3 = 0, weightSum = totalW;
      if (x > 0 && x < w - 1 && y > 0 && y < h - 1) {
        for (let j = 0; j < nn; j++) {
          const q = k + noff[j], weight = nw[j];
          s0 += vals[q] * weight; s1 += vals[q + 1] * weight;
          s2 += vals[q + 2] * weight; s3 += vals[q + 3] * weight;
        }
      } else {
        weightSum = 0;
        for (let j = 0; j < nn; j++) {
          const xx = x + ndx[j], yy = y + ndy[j];
          if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
          const q = (yy * w + xx) * 4, weight = nw[j];
          s0 += vals[q] * weight; s1 += vals[q + 1] * weight;
          s2 += vals[q + 2] * weight; s3 += vals[q + 3] * weight;
          weightSum += weight;
        }
        if (!weightSum) continue;
      }
      const inv = omega / weightSum;
      let next = vals[k] + (s0 - vals[k] * weightSum) * inv;
      let delta = Math.abs(next - vals[k]); if (delta > maxDelta) maxDelta = delta; vals[k] = next;
      next = vals[k + 1] + (s1 - vals[k + 1] * weightSum) * inv;
      delta = Math.abs(next - vals[k + 1]); if (delta > maxDelta) maxDelta = delta; vals[k + 1] = next;
      next = vals[k + 2] + (s2 - vals[k + 2] * weightSum) * inv;
      delta = Math.abs(next - vals[k + 2]); if (delta > maxDelta) maxDelta = delta; vals[k + 2] = next;
      next = vals[k + 3] + (s3 - vals[k + 3] * weightSum) * inv;
      delta = Math.abs(next - vals[k + 3]); if (delta > maxDelta) maxDelta = delta; vals[k + 3] = next;
      if ((++sinceYield & 4095) === 0) { yield sinceYield; sinceYield = 0; }
    }
    if (sinceYield) yield sinceYield;
    if (maxDelta < 0.2) break;
  }
}

function* upsampleInitSteps(coarse, level) {
  const indices = maskedIndices(level);
  for (let n = 0; n < indices.length; n++) {
    const i = indices[n];
    const x = i % level.w, y = (i / level.w) | 0;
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
    if ((n & 2047) === 2047) yield;
  }
}

// White-shadow fix (2026-12-19, Hilal's donkey photo): removing a hanging
// cord between the legs left a bright vertical smear. Reproduced on his
// original: the harmonic fill is a smooth average of the bright belly/ground
// boundaries, so it erases the horizontal shadow band and ground texture
// crossing the mask (shadow-band rows measured +45.8 luminance brighter
// than the same rows outside the mask). Faces/small blemishes stay harmonic
// (Hilal: face removal works). For larger selections whose boundary ring
// has high luminance variance (real structure crossing the mask), fill by
// exemplar patches (Criminisi priority + best-matching source patch from
// the neighbourhood) so shadow bands and texture continue across instead
// of a white column (same rows measured +27.9, near the original +29.8).
function* patchSteps(source, output, repair, width, height, bbox, selected, patchRadius, line = null) {
  const { minX, minY, maxX, maxY } = bbox;
  const bw = maxX - minX + 1, bh = maxY - minY + 1;
  const pr = patchRadius ?? Math.max(4, Math.min(6, Math.round(Math.sqrt(selected) / 12)));
  const margin = Math.max(80, Math.min(120, Math.round(1.3 * Math.max(bw, bh))));
  const cx0 = Math.max(0, minX - margin), cy0 = Math.max(0, minY - margin);
  const cx1 = Math.min(width - 1, maxX + margin), cy1 = Math.min(height - 1, maxY + margin);
  const cw = cx1 - cx0 + 1, ch = cy1 - cy0 + 1;
  if (cw * ch > 3000000) return null; // keep the bounded harmonic path
  const vals = new Float32Array(cw * ch * 4);
  const known = new Uint8Array(cw * ch);
  const conf = new Float32Array(cw * ch);
  const gray = new Float32Array(cw * ch);
  let remaining = 0;
  for (let y = 0; y < ch; y++) {
    for (let x = 0; x < cw; x++) {
      const gi = (cy0 + y) * width + (cx0 + x), gk = gi * 4, i = y * cw + x, k = i * 4;
      const a = source[gk + 3];
      vals[k] = source[gk] * a / 255; vals[k + 1] = source[gk + 1] * a / 255;
      vals[k + 2] = source[gk + 2] * a / 255; vals[k + 3] = a;
      known[i] = repair[gi] ? 0 : 1;
      conf[i] = known[i] ? 1 : 0;
      if (!known[i]) remaining++;
      gray[i] = 0.299 * vals[k] + 0.587 * vals[k + 1] + 0.114 * vals[k + 2];
    }
    if ((y & 7) === 7) yield 0.05;
  }
  if (!remaining) return makeImageData(output, width, height);
  // Candidate source patches: fully known, strided to a bounded count so a
  // weak phone is not buried (progress + cancellation still apply).
  // Bounded candidate count (0.2.69): 6,000 candidates measured the same
  // fill quality as 90,000 on a wall/ceiling element case at a fraction
  // of the search time, so a large element patch fill is phone-viable.
  const stride = cw * ch <= 60000 ? 1
    : Math.max(1, Math.ceil(Math.sqrt((cw * ch) / 6000)));
  const candidates = [];
  for (let sy = pr; sy < ch - pr; sy += stride) {
    for (let sx = pr; sx < cw - pr; sx += stride) {
      let ok = 1;
      for (let dy = -pr; dy <= pr && ok; dy++)
        for (let dx = -pr; dx <= pr; dx++)
          if (!known[(sy + dy) * cw + sx + dx]) { ok = 0; break; }
      if (ok) candidates.push(sy * cw + sx);
    }
    if ((sy & 31) === 31) yield 0.08;
  }
  if (!candidates.length) return null;
  // Candidate patch means, for a cheap prefilter each step (0.2.69: a
  // large element patch fill searched every candidate at every step —
  // 28s host on a 177k-pixel tilted-element box. Mean-colour ordering
  // so the exact search's early break bites; no candidate is dropped.)
  const candMean = new Float32Array(candidates.length * 3);
  for (let ci = 0; ci < candidates.length; ci++) {
    const c = candidates[ci], sx = c % cw, sy = (c / cw) | 0;
    let m0 = 0, m1 = 0, m2 = 0, n = 0;
    for (let dy = -pr; dy <= pr; dy += 2) for (let dx = -pr; dx <= pr; dx += 2) {
      const k = ((sy + dy) * cw + sx + dx) * 4;
      m0 += vals[k]; m1 += vals[k + 1]; m2 += vals[k + 2]; n++;
    }
    candMean[ci * 3] = m0 / n; candMean[ci * 3 + 1] = m1 / n; candMean[ci * 3 + 2] = m2 / n;
    if ((ci & 2047) === 2047) yield 0.09;
  }
  // Line-aware candidates (0.2.70, Hilal: the removed tilted air
  // conditioner left a brown rectangular ghost under the ceiling line):
  // a patch copied from the wooden trim / ceiling into the wall (or the
  // reverse) prints that structure where it does not belong. Penalise
  // candidates by how far their signed distance from the dominant
  // straight edge (ceiling line) differs from the target's, so the fill
  // continues each side from its own side at its own distance.
  const candDist = line ? new Float32Array(candidates.length) : null;
  if (line) for (let ci = 0; ci < candidates.length; ci++) {
    const c = candidates[ci];
    candDist[ci] = line.nx * (c % cw) + line.ny * ((c / cw) | 0) - line.c;
  }
  const total = remaining;
  const front = new Set();
  const lx0 = minX - cx0, ly0 = minY - cy0, lx1 = maxX - cx0, ly1 = maxY - cy0;
  for (let y = ly0; y <= ly1; y++) for (let x = lx0; x <= lx1; x++) {
    const i = y * cw + x;
    if (!known[i] && (known[i - 1] || known[i + 1] || known[i - cw] || known[i + cw])) front.add(i);
  }
  while (remaining > 0) {
    if (!front.size) return null;
    let bestP = -1, tx = 0, ty = 0;
    for (const i of front) {
      const x = i % cw, y = (i / cw) | 0;
      let cs = 0, cn = 0;
      for (let dy = -pr; dy <= pr; dy++) for (let dx = -pr; dx <= pr; dx++) {
        const xx = x + dx, yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= cw || yy >= ch) continue;
        cs += conf[yy * cw + xx]; cn++;
      }
      const gx = known[i + 1] ? gray[i + 1] - gray[i] : known[i - 1] ? gray[i] - gray[i - 1] : 0;
      const gy = known[i + cw] ? gray[i + cw] - gray[i] : known[i - cw] ? gray[i] - gray[i - cw] : 0;
      const p = (cs / cn) * (0.3 + Math.min(1, Math.hypot(gx, gy) / 40));
      if (p > bestP) { bestP = p; tx = x; ty = y; }
    }
    // Prefilter by patch-mean colour against the target's known mean.
    let tm0 = 0, tm1 = 0, tm2 = 0, tn = 0;
    for (let dy = -pr; dy <= pr; dy++) for (let dx = -pr; dx <= pr; dx++) {
      const xx = tx + dx, yy = ty + dy;
      if (xx < 0 || yy < 0 || xx >= cw || yy >= ch || !known[yy * cw + xx]) continue;
      const k = (yy * cw + xx) * 4;
      tm0 += vals[k]; tm1 += vals[k + 1]; tm2 += vals[k + 2]; tn++;
    }
    let pool = null; // candidate indices, mean-ordered when large
    if (tn && candidates.length > 1200) {
      tm0 /= tn; tm1 /= tn; tm2 /= tn;
      const diffs = new Float32Array(candidates.length);
      const order = new Int32Array(candidates.length);
      for (let ci = 0; ci < candidates.length; ci++) {
        const d0 = candMean[ci * 3] - tm0, d1 = candMean[ci * 3 + 1] - tm1, d2 = candMean[ci * 3 + 2] - tm2;
        diffs[ci] = d0 * d0 + d1 * d1 + d2 * d2; order[ci] = ci;
      }
      // Order by mean diff only: the full exact search still runs, but
      // a good match early makes the per-candidate early break bite.
      order.sort((a, b) => diffs[a] - diffs[b]);
      pool = order;
    }
    let bestD = Infinity, bestSrc = candidates[0], searched = 0;
    const cmpStep = 1;
    const targetDist = line ? line.nx * tx + line.ny * ty - line.c : 0;
    for (let pi = 0; pi < candidates.length; pi++) {
      const ci = pool ? pool[pi] : pi;
      const c = candidates[ci];
      if ((++searched & 511) === 0) yield 0.1 + 0.82 * (1 - remaining / total);
      const sx = c % cw, sy = (c / cw) | 0;
      let d = line ? tn * (1.35 * (candDist[ci] - targetDist)) ** 2 : 0;
      if (d >= bestD) continue;
      for (let dy = -pr; dy <= pr && d < bestD; dy += cmpStep) {
        const trow = (ty + dy) * cw + tx, srow = (sy + dy) * cw + sx;
        for (let dx = -pr; dx <= pr; dx += cmpStep) {
          const ti = trow + dx;
          if (tx + dx < 0 || tx + dx >= cw || ty + dy < 0 || ty + dy >= ch || !known[ti]) continue;
          const si = srow + dx, tk = ti * 4, sk = si * 4;
          const dr = vals[tk] - vals[sk], dg = vals[tk + 1] - vals[sk + 1], db = vals[tk + 2] - vals[sk + 2];
          d += dr * dr + dg * dg + db * db;
          if (d >= bestD) break;
        }
      }
      if (d < bestD) { bestD = d; bestSrc = c; if (d === 0) break; }
    }
    const sx = bestSrc % cw, sy = (bestSrc / cw) | 0;
    let cs = 0, cn = 0;
    for (let dy = -pr; dy <= pr; dy++) for (let dx = -pr; dx <= pr; dx++) {
      const xx = tx + dx, yy = ty + dy;
      if (xx < 0 || yy < 0 || xx >= cw || yy >= ch) continue;
      const ti = yy * cw + xx;
      if (known[ti]) { cs += conf[ti]; cn++; }
    }
    const cval = cn ? cs / cn : 0;
    for (let dy = -pr; dy <= pr; dy++) for (let dx = -pr; dx <= pr; dx++) {
      const xx = tx + dx, yy = ty + dy;
      if (xx < 0 || yy < 0 || xx >= cw || yy >= ch) continue;
      const ti = yy * cw + xx;
      if (known[ti]) continue;
      const si = (sy + dy) * cw + sx + dx, tk = ti * 4, sk = si * 4;
      for (let chn = 0; chn < 4; chn++) vals[tk + chn] = vals[sk + chn];
      known[ti] = 1; conf[ti] = cval; remaining--;
      gray[ti] = 0.299 * vals[tk] + 0.587 * vals[tk + 1] + 0.114 * vals[tk + 2];
      front.delete(ti);
      for (const ni of [ti - 1, ti + 1, ti - cw, ti + cw])
        if (ni >= 0 && ni < cw * ch && !known[ni]) front.add(ni);
    }
    yield 0.1 + 0.82 * (1 - remaining / total);
  }
  for (let y = ly0; y <= ly1; y++) {
    for (let x = lx0; x <= lx1; x++) {
      const gi = (cy0 + y) * width + (cx0 + x);
      if (!repair[gi]) continue;
      const i = y * cw + x, k = i * 4, gk = gi * 4;
      const a = Math.max(0, Math.min(255, vals[k + 3]));
      output[gk + 3] = Math.round(a);
      if (a > 0.5) for (let chn = 0; chn < 3; chn++) output[gk + chn] = Math.round(vals[k + chn] * 255 / a);
      else output[gk] = output[gk + 1] = output[gk + 2] = 0;
    }
    if ((y & 31) === 31) yield 0.92 + 0.08 * ((y - ly0) / Math.max(1, ly1 - ly0));
  }
  yield 1;
  return makeImageData(output, width, height);
}

// Row tonal correction for structured selections (0.2.8): Hilal field-tested
// 0.2.7 with a tall narrow box between the donkey's front legs on his
// enhanced image and the white column remained («ما زال الظل باقيا»). Two
// causes measured on his photo upscaled to enhanced sizes with that box:
// (1) the patch gate stopped at 20000 selected pixels, so a ~22000-pixel box
// on a ~1170px-wide enhanced image fell back to the harmonic average
// (row-median luminance diff +37.2); gate now matches maxSelection (40000).
// (2) even patch fill sat +42..+46 brighter than the same-row neighbour
// median at 670/1005px widths, copying bright ground patches. Match each
// filled row's mean
// luminance to the median of the known neighbours on the same row (legs and
// bright ground together), smoothed vertically, feathered from the mask
// edge so no hard step appears. Texture from the fill is preserved.
function* tonalCorrectSteps(source, output, repair, width, height, bbox, scale = 1, featherDiv = 3, perChannel = false, line = null) {
  const { minX, minY, maxX, maxY } = bbox;
  const bw = maxX - minX + 1, bh = maxY - minY + 1;
  if (bw < 16 || bh < 16) return;
  const refHalf = Math.max(24, Math.min(160, Math.round(bw * 1.5)));
  const lumAt = (data, i) => { const k = i * 4, a = data[k + 3] / 255; return (0.299 * data[k] + 0.587 * data[k + 1] + 0.114 * data[k + 2]) * a; };
  // Per-channel mode (0.2.69 element on a wall under a coloured
  // ceiling): a luminance-only shift cannot turn a pale blue harmonic
  // average back into cream wall — the hue itself must match the row's
  // neighbours, channel by channel.
  // Left and right references separately (0.2.70): pooling both sides
  // of a row that crosses the ceiling line mixes ceiling and wall
  // pixels, and per-channel medians of the mix invent a brown colour
  // present on neither side — Hilal's rectangular ghost. Each side's
  // correction is computed alone and blended across the row, or, when
  // the dominant edge line is known, taken from the reference on the
  // pixel's own side of the line.
  const deltaL = new Float32Array(bh * 3), deltaR = new Float32Array(bh * 3);
  const hasL = new Uint8Array(bh), hasR = new Uint8Array(bh);
  for (let y = minY; y <= maxY; y++) {
    let fillSum = 0, fillN = 0; const fillCh = [0, 0, 0];
    for (let x = minX; x <= maxX; x++) { const i = y * width + x; if (repair[i]) { fillSum += lumAt(output, i); fillN++; if (perChannel) for (let c = 0; c < 3; c++) fillCh[c] += output[i * 4 + c]; } }
    if (!fillN) continue;
    const sides = [
      [Math.max(0, minX - refHalf), minX - 1, deltaL, hasL],
      [maxX + 1, Math.min(width - 1, maxX + refHalf), deltaR, hasR],
    ];
    for (const [x0, x1, delta, has] of sides) {
      const refs = [], refCh = [[], [], []];
      for (let x = x0; x <= x1; x++) { const i = y * width + x; if (!repair[i]) { refs.push(lumAt(source, i)); if (perChannel) for (let c = 0; c < 3; c++) refCh[c].push(source[i * 4 + c]); } }
      if (refs.length < 8) continue;
      has[y - minY] = 1;
      if (perChannel) {
        for (let c = 0; c < 3; c++) {
          refCh[c].sort((a, b) => a - b);
          delta[(y - minY) * 3 + c] = (refCh[c][refCh[c].length >> 1] - fillCh[c] / fillN) * scale;
        }
      } else {
        refs.sort((a, b) => a - b);
        const d = (refs[refs.length >> 1] - fillSum / fillN) * scale;
        delta[(y - minY) * 3] = delta[(y - minY) * 3 + 1] = delta[(y - minY) * 3 + 2] = d;
      }
    }
    if ((y & 3) === 3) yield 0.93;
  }
  const delta = deltaL; // smoothed/applied per side below via deltaL/deltaR
  // Smooth vertically (two box passes) so correction cannot band.
  const win = Math.max(3, Math.round(bh / 24) | 1), half = win >> 1;
  for (const deltaSide of [deltaL, deltaR]) for (let pass = 0; pass < 2; pass++) {
    const src = Float32Array.from(deltaSide);
    const cap = perChannel ? 95 : 70;
    for (let y = 0; y < bh; y++) for (let c = 0; c < 3; c++) {
      let s = 0, n = 0;
      for (let yy = Math.max(0, y - half); yy <= Math.min(bh - 1, y + half); yy++) { s += src[yy * 3 + c]; n++; }
      deltaSide[y * 3 + c] = Math.max(-cap, Math.min(cap, s / n));
    }
  }
  // Chamfer distance inside repair mask for edge feathering.
  const dist = new Float32Array(bw * bh);
  for (let y = 0; y < bh; y++) { for (let x = 0; x < bw; x++)
    dist[y * bw + x] = repair[(minY + y) * width + minX + x] ? 1e9 : 0;
    if ((y & 31) === 31) yield 0.945; }
  for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
    const i = y * bw + x; if (!dist[i]) continue;
    if (x > 0) dist[i] = Math.min(dist[i], dist[i - 1] + 1);
    if (y > 0) dist[i] = Math.min(dist[i], dist[i - bw] + 1);
  }
  for (let y = bh - 1; y >= 0; y--) { for (let x = bw - 1; x >= 0; x--) {
    const i = y * bw + x; if (!dist[i]) continue;
    if (x < bw - 1) dist[i] = Math.min(dist[i], dist[i + 1] + 1);
    if (y < bh - 1) dist[i] = Math.min(dist[i], dist[i + bw] + 1);
  } if ((y & 31) === 31) yield 0.95; }
  // Wide feather (0.2.9): an 8px feather left a visible rectangle edge on
  // Hilal's box; spreading the correction over half the narrow side makes
  // it a gradient with no edge to see.
  const featherR = Math.max(6, Math.min(bw, bh) / featherDiv);
  for (let y = minY; y <= maxY; y++) {
    const row = y - minY;
    if (!hasL[row] && !hasR[row]) continue;
    const leftSide = line ? Math.sign(line.nx * (minX - 1) + line.ny * y - line.c) : 0;
    const rightSide = line ? Math.sign(line.nx * (maxX + 1) + line.ny * y - line.c) : 0;
    for (let x = minX; x <= maxX; x++) {
      const i = y * width + x;
      if (!repair[i]) continue;
      let wL = hasL[row] ? 1 : 0, wR = hasR[row] ? 1 : 0;
      if (line && wL && wR) {
        const side = Math.sign(line.nx * x + line.ny * y - line.c);
        if (side === leftSide && side !== rightSide) wR = 0;
        else if (side === rightSide && side !== leftSide) wL = 0;
        else { const t = bw > 1 ? (x - minX) / (bw - 1) : 0.5; wL = 1 - t; wR = t; }
      } else if (wL && wR) {
        const t = bw > 1 ? (x - minX) / (bw - 1) : 0.5; wL = 1 - t; wR = t;
      }
      const wSum = wL + wR;
      if (!wSum) continue;
      const t = Math.min(1, dist[row * bw + (x - minX)] / featherR);
      const wgt = t * t * (3 - 2 * t);
      const k = i * 4;
      for (let c = 0; c < 3; c++) {
        const d = (deltaL[row * 3 + c] * wL + deltaR[row * 3 + c] * wR) / wSum;
        output[k + c] = Math.max(0, Math.min(255, output[k + c] + d * wgt));
      }
    }
    if ((y & 7) === 7) yield 0.96;
  }
}

// Texture injection for the smooth fill (0.2.9): Hilal field-tested 0.2.8
// and the white column was gone but a rectangle patch with clear edges and
// foreign texture stood between the donkey's legs. Comparing fills visually
// on his photo (enlarged crops, not just luminance): every patch radius,
// mirrored clones and directional interpolation left a rectangle or a ghost
// leg; the harmonic fill was cleanest but too smooth/bright. So a tall
// narrow structured selection now gets harmonic + half-strength row tonal
// + this: the high-frequency residual of the side strips, mirrored in and
// crossfaded, so ground grain continues across without copying structures.
function* textureSteps(source, output, repair, width, height, bbox, amp = 0.65, twoD = false, line = null) {
  const { minX, minY, maxX, maxY } = bbox;
  const bw = maxX - minX + 1;
  const strip = Math.max(8, Math.round(bw * 0.3));
  // Integral image over the sampled region: the residual averages are
  // identical to the old 81-tap rescans, without their long synchronous
  // chunks on a large element box (0.2.69, measured 168ms host gap).
  const ex0 = Math.max(0, minX - strip - 6), ex1 = Math.min(width - 1, maxX + strip + 6);
  const ey0 = Math.max(0, minY - 6), ey1 = Math.min(height - 1, maxY + 6);
  const ew = ex1 - ex0 + 1, eh = ey1 - ey0 + 1;
  const integral = [new Float64Array((ew + 1) * (eh + 1)), new Float64Array((ew + 1) * (eh + 1)), new Float64Array((ew + 1) * (eh + 1))];
  for (let y = 0; y < eh; y++) {
    let r0 = 0, r1 = 0, r2 = 0;
    for (let x = 0; x < ew; x++) {
      const k = ((ey0 + y) * width + ex0 + x) * 4;
      r0 += source[k]; r1 += source[k + 1]; r2 += source[k + 2];
      integral[0][(y + 1) * (ew + 1) + x + 1] = integral[0][y * (ew + 1) + x + 1] + r0;
      integral[1][(y + 1) * (ew + 1) + x + 1] = integral[1][y * (ew + 1) + x + 1] + r1;
      integral[2][(y + 1) * (ew + 1) + x + 1] = integral[2][y * (ew + 1) + x + 1] + r2;
    }
    if ((y & 31) === 31) yield 0.97;
  }
  const boxAvg = (x, y, c, halfX) => {
    const x0 = Math.max(ex0, x - halfX) - ex0, x1 = Math.min(ex1, x + halfX) - ex0;
    const y0 = Math.max(ey0, y - 4) - ey0, y1 = Math.min(ey1, y + 4) - ey0;
    const I = integral[c], st = ew + 1;
    return (I[(y1 + 1) * st + x1 + 1] - I[y0 * st + x1 + 1] - I[(y1 + 1) * st + x0] + I[y0 * st + x0]) /
      ((x1 - x0 + 1) * (y1 - y0 + 1));
  };
  const resid = (x, y, c) =>
    source[(y * width + x) * 4 + c] - boxAvg(x, y, c, twoD ? 4 : 0);
  const fadeR = Math.max(6, bw / 4);
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const i = y * width + x;
      if (!repair[i]) continue;
      const t = (x - minX + 0.5) / bw, k = i * 4;
      const lx = Math.max(0, minX - 1 - Math.round(t * strip));
      const rx = Math.min(width - 1, maxX + 1 + Math.round((1 - t) * strip));
      const edgeDist = Math.min(x - minX, maxX - x, y - minY, maxY - y);
      const fade = Math.min(1, Math.max(0, edgeDist) / fadeR);
      // Same-side texture only (0.2.70): mirrored residual from across
      // the ceiling line would print trim/ceiling grain into the wall.
      let wL = 1 - t, wR = t;
      if (line) {
        const side = Math.sign(line.nx * x + line.ny * y - line.c);
        if (Math.sign(line.nx * lx + line.ny * y - line.c) !== side) wL = 0;
        if (Math.sign(line.nx * rx + line.ny * y - line.c) !== side) wR = 0;
      }
      const wSum = wL + wR;
      if (!wSum) continue;
      for (let c = 0; c < 3; c++)
        output[k + c] = Math.max(0, Math.min(255,
          output[k + c] + (resid(lx, y, c) * wL + resid(rx, y, c) * wR) / wSum * amp * fade));
    }
    if ((y & 7) === 7) yield 0.97;
  }
}

// Matched grain (0.2.10): Hilal field-tested 0.2.9 — «بقي شي قليل جدا
// وينجح الامر» — a faint smoother/lighter trace remained between the legs.
// Mirrored 2D residual texture was compared visually and copied leg edges
// into a ghost leg; full-strength synthetic grain stood as a noise
// rectangle. What matched was gentle deterministic grain at a fraction of
// the neighbouring ground's own residual sigma (robust MAD of the side
// strips), value-noise at 2px plus a fine component, edge-faded.
function* grainSteps(source, output, repair, width, height, bbox, mult = 0.55, normalize = false) {
  const { minX, minY, maxX, maxY } = bbox;
  const bw = maxX - minX + 1, bh = maxY - minY + 1;
  // Normalized grain is for blemish-size fills; a long thin stroke's huge
  // bounding box must not rescan side strips (async gap measured 163ms).
  if (normalize && bw * bh > 250000) return;
  const lumAt = (x, y) => { const k = (y * width + x) * 4; return 0.299 * source[k] + 0.587 * source[k + 1] + 0.114 * source[k + 2]; };
  const resid = [];
  const stripW = Math.max(8, bw);
  // Luminance integral image: same 9x9 residual averages as the old
  // 81-tap rescans, without long synchronous chunks (0.2.69).
  const gx0 = Math.max(0, minX - stripW - 6), gx1 = Math.min(width - 1, maxX + stripW + 6);
  const gy0 = Math.max(0, minY - 6), gy1 = Math.min(height - 1, maxY + 6);
  const gw = gx1 - gx0 + 1, gh = gy1 - gy0 + 1;
  const lumInt = new Float64Array((gw + 1) * (gh + 1));
  for (let y = 0; y < gh; y++) {
    let run = 0;
    for (let x = 0; x < gw; x++) {
      run += lumAt(gx0 + x, gy0 + y);
      lumInt[(y + 1) * (gw + 1) + x + 1] = lumInt[y * (gw + 1) + x + 1] + run;
    }
    if ((y & 31) === 31) yield 0.975;
  }
  const lumAvg9 = (x, y) => {
    const x0 = x - 4 - gx0, x1 = x + 4 - gx0, y0 = y - 4 - gy0, y1 = y + 4 - gy0, st = gw + 1;
    return (lumInt[(y1 + 1) * st + x1 + 1] - lumInt[y0 * st + x1 + 1] -
      lumInt[(y1 + 1) * st + x0] + lumInt[y0 * st + x0]) / 81;
  };
  // Bounded residual sample: the sigma estimate needs thousands of
  // samples, not hundreds of thousands whose sort blocks the phone.
  const yStep = Math.max(2, Math.ceil(bh / 160)), xStep = Math.max(2, Math.ceil(stripW / 140));
  for (let y = minY + 5; y <= maxY - 5; y += yStep) {
    for (const [x0, x1] of [[Math.max(5, minX - stripW), minX - 6], [maxX + 6, Math.min(width - 6, maxX + stripW)]]) {
      for (let x = x0; x <= x1; x += xStep) resid.push(lumAt(x, y) - lumAvg9(x, y));
    }
    if ((y & 15) === 15) yield 0.975;
  }
  if (resid.length < 40) return;
  resid.sort((a, b) => a - b);
  const med = resid[resid.length >> 1];
  const devs = resid.map(v => Math.abs(v - med)).sort((a, b) => a - b);
  const sigma = Math.min(18, 1.4826 * devs[devs.length >> 1]);
  if (sigma < 1) return;
  const hash = (ix, iy) => {
    let h = (ix * 374761393 + iy * 668265263) | 0;
    h = Math.imul(h ^ (h >> 13), 1274126177);
    return (((h ^ (h >> 16)) >>> 0) / 4294967295) * 2 - 1;
  };
  const cell = 2, fadeR = normalize ? 3 : Math.max(6, bw / 4);
  // Normalized mode (0.2.29 strong-detail skin): the raw hash field over a
  // small round mask has a biased mean and far less std than the textured
  // surroundings, so collect it first, zero its mean and scale its std to
  // sigma*mult — texture matched, brightness untouched.
  const field = normalize ? new Float32Array(bw * bh) : null;
  let fSum = 0, fSq = 0, fN = 0;
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const i = y * width + x;
      if (!repair[i]) continue;
      const gx = x / cell, gy = y / cell;
      const x0 = Math.floor(gx), y0 = Math.floor(gy), fx = gx - x0, fy = gy - y0;
      const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
      const coarse = (hash(x0, y0) * (1 - sx) + hash(x0 + 1, y0) * sx) * (1 - sy) +
                     (hash(x0, y0 + 1) * (1 - sx) + hash(x0 + 1, y0 + 1) * sx) * sy;
      const fine = hash(x * 3 + 101, y * 3 + 57);
      const edgeDist = Math.min(x - minX, maxX - x, y - minY, maxY - y);
      const fade = Math.min(1, Math.max(0, edgeDist) / fadeR);
      const raw = (normalize ? coarse * 0.35 + fine * 0.85 : coarse * 1.15 + fine * 0.45) * fade;
      if (field) { field[(y - minY) * bw + (x - minX)] = raw; fSum += raw; fSq += raw * raw; fN++; continue; }
      const add = raw * sigma * mult;
      const k = i * 4;
      for (let c = 0; c < 3; c++) output[k + c] = Math.max(0, Math.min(255, output[k + c] + add));
    }
    if ((y & 3) === 3) yield 0.985;
  }
  if (field && fN) {
    const mean = fSum / fN;
    const std = Math.sqrt(Math.max(1e-9, fSq / fN - mean * mean));
    const scale = sigma * mult / std;
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const i = y * width + x;
        if (!repair[i]) continue;
        const add = (field[(y - minY) * bw + (x - minX)] - mean) * scale;
        const k = i * 4;
        for (let c = 0; c < 3; c++) output[k + c] = Math.max(0, Math.min(255, output[k + c] + add));
      }
      if ((y & 3) === 3) yield 0.99;
    }
  }
}

// Real-texture clone for small fills on strongly textured skin (0.2.32):
// Hilal field-tested 0.2.29-0.2.31 — «ما زالت البقعه البيضاء ظاهره في
// تفاصيل أقوى في 2x و 4x». The 0.2.29 synthetic grey grain is fine 2px
// noise; strong-detail skin texture is coarser and coloured, so the fill
// still read as a pale smooth spot at both scales. Instead copy the real
// high-frequency residual (per channel, source minus its local blur) from
// a clean donor patch of the same skin beside the repair, chosen among 8
// directions for clean pixels, similar mean colour and similar texture
// strength, and feather it in over the harmonic low-frequency fill. Also
// pull the fill mean toward the surrounding ring mean per channel (capped)
// so a bright harmonic average cannot stand white. Smooth surroundings
// (natural look) have low residual sigma and are left untouched.
//
// Edge guard (0.2.34): Hilal — «كانت بقعه سوداء صغيره فوق الجفن الايسر
// بعد ازالته ظهر تشويه فقط في تفاصيل اقوى». A tiny spot above the eyelid
// sits beside the brow: the ring then mixes skin with dark brow hair, so
// ring mean/sigma described neither, and a donor carrying brow strokes
// could win on texture strength and print hair-like distortion into the
// fill. Ring statistics now come from the skin majority alone (pixels far
// darker than the ring median excluded when they are the minority),
// donors are penalised for dark/edge pixels beyond the ring's own share,
// all donor reaches compete, and cloned residuals are soft-clipped at
// 2*ringSigma so a hair stroke can never print through.
function* cloneTextureSteps(source, output, repair, width, height, bbox) {
  const { minX, minY, maxX, maxY } = bbox;
  const bw = maxX - minX + 1, bh = maxY - minY + 1;
  if (bw * bh > 250000 || bw < 12 || bh < 12) return false;
  const blurR = Math.max(3, Math.min(7, Math.round(Math.min(bw, bh) / 10)));
  // Local blur via integral image over the region we may sample: bbox
  // expanded by the farthest donor reach in every direction plus blurR.
  const reachX = Math.round(bw * 2.3), reachY = Math.round(bh * 2.3);
  const ex0 = Math.max(0, minX - reachX - blurR - 2), ey0 = Math.max(0, minY - reachY - blurR - 2);
  const ex1 = Math.min(width - 1, maxX + reachX + blurR + 2), ey1 = Math.min(height - 1, maxY + reachY + blurR + 2);
  const ew = ex1 - ex0 + 1, eh = ey1 - ey0 + 1;
  if (ew * eh > 1200000) return false;
  const integral = [new Float64Array((ew + 1) * (eh + 1)), new Float64Array((ew + 1) * (eh + 1)), new Float64Array((ew + 1) * (eh + 1))];
  for (let y = 0; y < eh; y++) {
    let run = [0, 0, 0];
    for (let x = 0; x < ew; x++) {
      const k = ((ey0 + y) * width + ex0 + x) * 4;
      for (let c = 0; c < 3; c++) {
        run[c] += source[k + c];
        integral[c][(y + 1) * (ew + 1) + x + 1] = integral[c][y * (ew + 1) + x + 1] + run[c];
      }
    }
    if ((y & 31) === 31) yield 0.93;
  }
  const blurAt = (x, y, c) => {
    const x0 = Math.max(ex0, x - blurR) - ex0, x1 = Math.min(ex1, x + blurR) - ex0;
    const y0 = Math.max(ey0, y - blurR) - ey0, y1 = Math.min(ey1, y + blurR) - ey0;
    const I = integral[c], s = ew + 1;
    return (I[(y1 + 1) * s + x1 + 1] - I[y0 * s + x1 + 1] - I[(y1 + 1) * s + x0] + I[y0 * s + x0]) /
      ((x1 - x0 + 1) * (y1 - y0 + 1));
  };
  const lum = (x, y) => { const k = (y * width + x) * 4; return 0.299 * source[k] + 0.587 * source[k + 1] + 0.114 * source[k + 2]; };
  // Ring statistics: clean pixels in a band around the repair. Beside a
  // strong edge (brow/eye) the band mixes skin with dark hair; statistics
  // from the mix match neither and let an edge donor win. When pixels far
  // darker than the ring median are the minority, they are the edge, and
  // mean/sigma come from the skin majority alone.
  const band = Math.max(8, Math.round(Math.min(bw, bh) * 0.6));
  const ringPx = [];
  for (let y = Math.max(0, minY - band); y <= Math.min(height - 1, maxY + band); y++) {
    for (let x = Math.max(0, minX - band); x <= Math.min(width - 1, maxX + band); x++) {
      const i = y * width + x;
      if (repair[i]) continue;
      ringPx.push([x, y, lum(x, y)]);
    }
    if ((y & 15) === 15) yield 0.94;
  }
  if (ringPx.length < 100) return false;
  const ringLums = ringPx.map(p => p[2]).sort((a, b) => a - b);
  const ringMedLum = ringLums[ringLums.length >> 1];
  const darkCut = ringMedLum - 45;
  const darkN = ringPx.reduce((s, p) => s + (p[2] < darkCut ? 1 : 0), 0);
  const ringDarkFrac = darkN / ringPx.length;
  const skinOnly = ringDarkFrac > 0.04 && ringDarkFrac <= 0.45;
  let ringN = 0; const ringMean = [0, 0, 0]; const ringResid = [];
  for (const [x, y, l] of ringPx) {
    if (skinOnly && l < darkCut) continue;
    const k = (y * width + x) * 4;
    for (let c = 0; c < 3; c++) ringMean[c] += source[k + c];
    ringN++;
    if ((x + y) % 2 === 0) ringResid.push(l - (0.299 * blurAt(x, y, 0) + 0.587 * blurAt(x, y, 1) + 0.114 * blurAt(x, y, 2)));
  }
  if (ringN < 100 || ringResid.length < 40) return false;
  for (let c = 0; c < 3; c++) ringMean[c] /= ringN;
  ringResid.sort((a, b) => a - b);
  const rMed = ringResid[ringResid.length >> 1];
  const rDev = ringResid.map(v => Math.abs(v - rMed)).sort((a, b) => a - b);
  const ringSigma = 1.4826 * rDev[rDev.length >> 1];
  if (ringSigma < 3.2) return false; // natural/smooth: leave successful fill alone
  // Donor search: shifted copies of the bbox in 8 directions. All reaches
  // compete (0.2.34): beside a brow the nearest donor may carry the edge
  // while a farther one is clean skin.
  let best = null;
  for (const reach of [1, 1.6, 2.3]) {
    for (let dir = 0; dir < 8; dir++) {
      const ang = dir * Math.PI / 4;
      const dx = Math.round(Math.cos(ang) * bw * reach), dy = Math.round(Math.sin(ang) * bh * reach);
      if (!dx && !dy) continue;
      const dx0 = minX + dx, dy0 = minY + dy, dx1 = maxX + dx, dy1 = maxY + dy;
      if (dx0 < blurR || dy0 < blurR || dx1 > width - 1 - blurR || dy1 > height - 1 - blurR) continue;
      let clean = true, n = 0; const mean = [0, 0, 0]; let resSq = 0, gradSq = 0, dark = 0, edge = 0;
      for (let y = dy0; y <= dy1 && clean; y += 2) {
        if (((y - dy0) & 31) === 30) yield 0.955;
        for (let x = dx0; x <= dx1; x += 2) {
          const i = y * width + x;
          if (repair[i]) { clean = false; break; }
          const k = i * 4;
          for (let c = 0; c < 3; c++) mean[c] += source[k + c];
          const l = lum(x, y);
          const r = l - (0.299 * blurAt(x, y, 0) + 0.587 * blurAt(x, y, 1) + 0.114 * blurAt(x, y, 2));
          resSq += r * r;
          const gx = lum(Math.min(width - 1, x + 2), y) - lum(Math.max(0, x - 2), y);
          const gy = lum(x, Math.min(height - 1, y + 2)) - lum(x, Math.max(0, y - 2));
          gradSq += gx * gx + gy * gy;
          if (l < darkCut) dark++;
          if (Math.abs(gx) + Math.abs(gy) > 70) edge++;
          n++;
        }
      }
      if (!clean || n < 40) continue;
      for (let c = 0; c < 3; c++) mean[c] /= n;
      const donorSigma = Math.sqrt(resSq / n);
      const meanDiff = Math.hypot(mean[0] - ringMean[0], mean[1] - ringMean[1], mean[2] - ringMean[2]);
      // Edge guard: a donor carrying brow/eye structure beyond the ring's
      // own dark share would print that structure into the fill.
      const darkExcess = Math.max(0, dark / n - (skinOnly ? 0.03 : ringDarkFrac));
      const edgeFrac = edge / n;
      const score = meanDiff + Math.abs(donorSigma - ringSigma) * 2 + Math.sqrt(gradSq / n) * 0.15
        + darkExcess * 900 + Math.max(0, edgeFrac - 0.05) * 500;
      if (!best || score < best.score) best = { dx, dy, score, donorSigma };
    }
  }
  if (!best) return false;
  // Fill mean per channel, pulled toward ring mean (capped, feathered).
  let fillN = 0; const fillMean = [0, 0, 0];
  for (let y = minY; y <= maxY; y++) for (let x = minX; x <= maxX; x++) {
    const i = y * width + x;
    if (!repair[i]) continue;
    const k = i * 4;
    for (let c = 0; c < 3; c++) fillMean[c] += output[k + c];
    fillN++;
  }
  if (!fillN) return false;
  const shift = [0, 1, 2].map(c => Math.max(-14, Math.min(14, (ringMean[c] - fillMean[c] / fillN) * 0.85)));
  const fadeR = Math.max(4, Math.min(bw, bh) / 4);
  const amp = Math.max(0.8, Math.min(1.25, ringSigma / Math.max(1, best.donorSigma)));
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const i = y * width + x;
      if (!repair[i]) continue;
      const sx = x + best.dx, sy = y + best.dy, sk = (sy * width + sx) * 4, k = i * 4;
      const edgeDist = Math.min(x - minX, maxX - x, y - minY, maxY - y);
      const t = Math.min(1, Math.max(0, edgeDist) / fadeR);
      const fade = t * t * (3 - 2 * t);
      for (let c = 0; c < 3; c++) {
        // Soft-clip at 2*ringSigma: skin texture passes, a hair stroke or
        // eye edge in the donor cannot print as distortion (0.2.34).
        const cap = 2 * ringSigma;
        const resid = cap * Math.tanh((source[sk + c] - blurAt(sx, sy, c)) * amp / cap);
        output[k + c] = Math.max(0, Math.min(255, output[k + c] + (resid + shift[c]) * fade));
      }
    }
    if ((y & 15) === 15) yield 0.97;
  }
  return true;
}

// Poisson (gradient-domain) blend of a finished fill (0.2.9): keep the
// fill's internal texture/gradients but force its boundary to equal the
// untouched source, so no rectangle edge can show. Correction is harmonic
// over the repair mask with Dirichlet values (source - fill) on the ring.
function* poissonBlendSteps(source, output, repair, width, height, bbox) {
  const { minX, minY, maxX, maxY } = bbox;
  const bw = maxX - minX + 1, bh = maxY - minY + 1;
  if (bw * bh > 400000) return;
  const corr = new Float32Array(bw * bh * 3);
  const isBoundary = (x, y) => {
    const i = y * width + x;
    return x === minX || x === maxX || y === minY || y === maxY ||
      !repair[i - 1] || !repair[i + 1] || !repair[i - width] || !repair[i + width];
  };
  for (let y = minY; y <= maxY; y++) for (let x = minX; x <= maxX; x++) {
    const i = y * width + x;
    if (!repair[i] || !isBoundary(x, y)) continue;
    const k = i * 4, ci = ((y - minY) * bw + (x - minX)) * 3;
    for (let c = 0; c < 3; c++) corr[ci + c] = source[k + c] - output[k + c];
  }
  yield 0.94;
  for (let iter = 0; iter < 900; iter++) {
    let maxDelta = 0;
    for (let y = minY + 1; y < maxY; y++) {
      for (let x = minX + 1; x < maxX; x++) {
        const i = y * width + x;
        if (!repair[i] || isBoundary(x, y)) continue;
        const ci = ((y - minY) * bw + (x - minX)) * 3;
        for (let c = 0; c < 3; c++) {
          const avg = (corr[ci - 3 + c] + corr[ci + 3 + c] + corr[ci - bw * 3 + c] + corr[ci + bw * 3 + c]) / 4;
          const next = corr[ci + c] + 1.7 * (avg - corr[ci + c]);
          const d = Math.abs(next - corr[ci + c]);
          if (d > maxDelta) maxDelta = d;
          corr[ci + c] = next;
        }
      }
      if ((y & 15) === 15) yield 0.94 + 0.04 * (iter / 900);
    }
    yield 0.94 + 0.04 * ((iter + 1) / 900);
    if (maxDelta < 0.05) break;
  }
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const i = y * width + x;
      if (!repair[i]) continue;
      const k = i * 4, ci = ((y - minY) * bw + (x - minX)) * 3;
      for (let c = 0; c < 3; c++)
        output[k + c] = Math.max(0, Math.min(255, output[k + c] + corr[ci + c]));
    }
    if ((y & 31) === 31) yield 0.98;
  }
}

// Cord continuation (0.2.10): Hilal clarified «ما زال الحمار يُرى قيده
// يتدلى من قدمه» — the hanging cord shape itself was still visible, its
// dark tip entering the box from above where his rectangle started below
// the attachment. For a tall narrow selection, follow dark pixels
// continuing above/below the box within its central columns and add them
// (dilated sideways) to the repair mask, so the whole cord is erased, not
// just the part inside the rectangle. Bright ground rows stop the scan.
function* extendDarkContinuation(source, repair, width, height, bbox) {
  const { minX, maxX } = bbox;
  let { minY, maxY } = bbox;
  const bw = maxX - minX + 1, bh = maxY - minY + 1;
  const lumAt = (x, y) => { const k = (y * width + x) * 4; return 0.299 * source[k] + 0.587 * source[k + 1] + 0.114 * source[k + 2]; };
  const cx0 = minX + Math.round(bw * 0.2), cx1 = maxX - Math.round(bw * 0.2);
  const scan = function* (dir) {
    let empty = 0;
    for (let step = 1; step <= Math.round(bh / 2); step++) {
      const y = dir < 0 ? minY - step : maxY + step;
      if (y < 0 || y >= height) break;
      const refs = [];
      for (let x = Math.max(0, minX - bw); x < minX; x++) refs.push(lumAt(x, y));
      for (let x = maxX + 1; x <= Math.min(width - 1, maxX + bw); x++) refs.push(lumAt(x, y));
      refs.sort((a, b) => a - b);
      const med = refs.length ? refs[refs.length >> 1] : 200;
      const dark = [];
      for (let x = cx0; x <= cx1; x++) if (lumAt(x, y) < med - 45) dark.push(x);
      if (dark.length >= Math.max(2, (cx1 - cx0 + 1) * 0.12)) {
        empty = 0;
        for (const x of dark) for (let dx = -3; dx <= 3; dx++) {
          const xx = x + dx;
          if (xx >= minX && xx <= maxX) repair[y * width + xx] = 1;
        }
        if (dir < 0) bbox.minY = Math.min(bbox.minY, y); else bbox.maxY = Math.max(bbox.maxY, y);
      } else if (++empty >= 3) break;
      if ((step & 7) === 7) yield 0.03;
    }
  };
  yield* scan(-1); yield* scan(1);
}

// Remap a finishing stage's own progress yields into [lo,hi] of the whole
// removal, preserving its return value (0.2.69: finishing stages used to
// yield fixed 0.93..0.99 values, so the counter jumped then stood still).
function* mapSteps(gen, lo, hi, srcLo = 0, srcHi = 1) {
  let step = gen.next();
  while (!step.done) {
    if (typeof step.value === 'number') {
      const t = Math.max(0, Math.min(1, (step.value - srcLo) / Math.max(1e-9, srcHi - srcLo)));
      yield lo + (hi - lo) * t;
    } else yield lo;
    step = gen.next();
  }
  return step.value;
}


// Dominant straight edge through/near the repair box (0.2.70, Hilal:
// removing the tilted air conditioner in 0.2.69 left its brown
// rectangular ghost on the wall under the ceiling line). The ceiling
// line is a long straight edge crossing the box; fill stages that
// ignore it copy trim/ceiling structure into the wall and mix ceiling
// with wall in row statistics, inventing brown. Detect it by a small
// Hough vote of strong, aligned gradients in the ring around the box,
// refine by weighted PCA, and accept only a line that spans most of
// the box width and splits the mask into two real sides.
function* detectEdgeLineSteps(source, repair, width, height, bbox) {
  const { minX, minY, maxX, maxY } = bbox;
  const bw = maxX - minX + 1, bh = maxY - minY + 1;
  const margin = 90;
  const x0 = Math.max(1, minX - margin), x1 = Math.min(width - 2, maxX + margin);
  const y0 = Math.max(1, minY - margin), y1 = Math.min(height - 2, maxY + margin);
  const lum = (x, y) => { const k = (y * width + x) * 4; return 0.299 * source[k] + 0.587 * source[k + 1] + 0.114 * source[k + 2]; };
  const edges = [];
  for (let y = y0; y <= y1; y += 2) {
    for (let x = x0; x <= x1; x += 2) {
      const i = y * width + x;
      if (x >= minX && x <= maxX && y >= minY && y <= maxY) continue; // ring outside the box only
      if (repair[i] || repair[i - 1] || repair[i + 1] || repair[i - width] || repair[i + width]) continue;
      const gx = (lum(x + 1, y) - lum(x - 1, y)) / 2;
      const gy = (lum(x, y + 1) - lum(x, y - 1)) / 2;
      const mag = Math.hypot(gx, gy);
      if (mag > 24) edges.push([x, y, gx, gy, mag]);
    }
    if ((y & 31) === 31) yield 0.03;
  }
  if (edges.length < 60) return null;
  const bins = new Map();
  for (let deg = -40; deg <= 130; deg += 2) {
    if (deg > 40 && deg < 50) continue;
    const theta = deg * Math.PI / 180;
    const dirx = Math.cos(theta), diry = Math.sin(theta);
    const nx = -diry, ny = dirx;
    for (const [x, y, gx, gy, mag] of edges) {
      if (Math.abs(gx * nx + gy * ny) < 0.85 * mag) continue;
      const rho = nx * x + ny * y, t = dirx * x + diry * y;
      const key = deg * 100000 + Math.round(rho / 8);
      let bin = bins.get(key);
      if (!bin) { bin = { deg, nx, ny, rho: Math.round(rho / 8) * 8, w: 0, n: 0, tmin: t, tmax: t }; bins.set(key, bin); }
      bin.w += mag * Math.sqrt(mag); bin.n++;
      if (t < bin.tmin) bin.tmin = t;
      if (t > bin.tmax) bin.tmax = t;
    }
    yield 0.035;
  }
  let best = null;
  for (const bin of bins.values()) {
    const span = bin.tmax - bin.tmin;
    if (span < 0.5 * bw || bin.n < 24) continue;
    const score = bin.w * Math.min(1, span / bw);
    if (!best || score > best.score) best = { ...bin, score };
  }
  if (!best) return null;
  // Refine angle/rho by a fine Hough search around the coarse peak:
  // a degree of angle error thins the wooden trim to nothing over a
  // 400px walk along the line, so the angle must be sub-degree.
  let refined = null;
  for (let deg = best.deg - 3; deg <= best.deg + 3; deg += 0.25) {
    const theta = deg * Math.PI / 180;
    const nx = -Math.sin(theta), ny = Math.cos(theta);
    const hist = new Map();
    for (const [x, y, gx, gy, mag] of edges) {
      if (Math.abs(gx * nx + gy * ny) < 0.85 * mag) continue;
      const rho = nx * x + ny * y;
      if (Math.abs(rho - best.rho) > 26) continue;
      const bin = Math.round(rho / 3);
      hist.set(bin, (hist.get(bin) || 0) + mag * Math.sqrt(mag));
    }
    for (const [bin, w] of hist) {
      if (!refined || w > refined.w) refined = { deg, nx, ny, rho: bin * 3, w };
    }
  }
  if (!refined) return null;
  let { nx, ny } = refined;
  let sw = 0, rhoSum = 0; const near = [];
  for (const [x, y, gx, gy, mag] of edges) {
    const rho = nx * x + ny * y;
    if (Math.abs(rho - refined.rho) > 5) continue;
    if (Math.abs(gx * nx + gy * ny) < 0.8 * mag) continue;
    near.push([x, y, mag]); sw += mag; rhoSum += rho * mag;
  }
  if (near.length < 24 || !sw) return null;
  let c = rhoSum / sw;
  const lumAt = (x, y) => lum(Math.max(1, Math.min(width - 2, x)), Math.max(1, Math.min(height - 2, y)));
  let gDot = 0;
  for (const [x, y] of near) gDot += lumAt(x + Math.round(nx * 3), y + Math.round(ny * 3)) - lumAt(x - Math.round(nx * 3), y - Math.round(ny * 3));
  if (gDot < 0) { nx = -nx; ny = -ny; c = -c; }
  const line = { nx, ny, c };
  // The line must split the mask into two real sides.
  let pos = 0, neg = 0;
  for (let y = minY; y <= maxY; y += 2) for (let x = minX; x <= maxX; x += 2) {
    if (!repair[y * width + x]) continue;
    if (nx * x + ny * y - line.c > 0) pos++; else neg++;
  }
  const total = pos + neg;
  if (!total || Math.min(pos, neg) / total < 0.05) return null;
  return line;
}


// Line-continuation fill (0.2.70): when a dominant straight edge
// (ceiling line / wooden trim) crosses a large element box, exemplar
// patches still printed a brown wedge ghost on Hilal's wall — the
// thin triangle of mask above the line has almost no same-side source
// patches, so trim and ceiling colours leaked below it. Continue the
// picture along the line itself instead: each masked pixel takes the
// known colour found by walking along the line direction (same signed
// distance from the line, so wall stays wall, trim stays trim and
// ceiling stays ceiling) to just outside the mask, blended from both
// directions by distance. The line, the trim band and the wall
// gradient all continue straight through where the element was.
function* lineFillSteps(source, output, repair, width, height, bbox, line) {
  const { minX, minY, maxX, maxY } = bbox;
  const dirx = -line.ny, diry = line.nx;
  const sample = (x, y) => {
    const x0 = Math.max(0, Math.min(width - 2, Math.floor(x)));
    const y0 = Math.max(0, Math.min(height - 2, Math.floor(y)));
    const fx = Math.max(0, Math.min(1, x - x0)), fy = Math.max(0, Math.min(1, y - y0));
    const out = [0, 0, 0, 0];
    for (let c = 0; c < 4; c++) {
      const top = source[(y0 * width + x0) * 4 + c] * (1 - fx) + source[(y0 * width + x0 + 1) * 4 + c] * fx;
      const bot = source[((y0 + 1) * width + x0) * 4 + c] * (1 - fx) + source[((y0 + 1) * width + x0 + 1) * 4 + c] * fx;
      out[c] = top * (1 - fy) + bot * fy;
    }
    return out;
  };
  // Stratum profile (0.2.72, Hilal: «الظل العلوي ينعكس على مكان
  // الازاله» — with the box fitted exactly on the 14° unit the ghost
  // remained): copying the colour found far along the line verbatim
  // reflects the ceiling mural / trim from hundreds of pixels away
  // into the removal place as a sharp-edged patch. Blend each
  // along-line sample with the local mean colour of its own stratum
  // (same signed distance from the line, known pixels around the
  // box), the sample fading with distance, so the continuation is
  // the stratum itself, not a reflection of what sits above/beside.
  const sdOf = (x, y) => line.nx * x + line.ny * y - line.c;
  let sdMin = Infinity, sdMax = -Infinity;
  for (const [cx, cy] of [[minX, minY], [maxX, minY], [minX, maxY], [maxX, maxY]]) {
    const sd = sdOf(cx, cy);
    if (sd < sdMin) sdMin = sd;
    if (sd > sdMax) sdMax = sd;
  }
  const binW = 2, nBins = Math.max(1, Math.ceil((sdMax - sdMin) / binW) + 1);
  const profSum = new Float64Array(nBins * 4), profN = new Float64Array(nBins);
  const ex0 = Math.max(0, minX - 160), ex1 = Math.min(width - 1, maxX + 160);
  const ey0 = Math.max(0, minY - 160), ey1 = Math.min(height - 1, maxY + 160);
  for (let y = ey0; y <= ey1; y += 2) {
    for (let x = ex0; x <= ex1; x += 2) {
      const i = y * width + x;
      if (repair[i]) continue;
      const b = Math.floor((sdOf(x, y) - sdMin) / binW);
      if (b < 0 || b >= nBins) continue;
      const k = i * 4;
      for (let c = 0; c < 4; c++) profSum[b * 4 + c] += source[k + c];
      profN[b]++;
    }
    if ((y & 31) === 31) yield 0.04;
  }
  // Fill empty bins from the nearest populated one.
  const prof = new Float64Array(nBins * 4), profOk = new Uint8Array(nBins);
  for (let b = 0; b < nBins; b++) if (profN[b] >= 4) {
    profOk[b] = 1;
    for (let c = 0; c < 4; c++) prof[b * 4 + c] = profSum[b * 4 + c] / profN[b];
  }
  for (let b = 0; b < nBins; b++) if (!profOk[b]) {
    for (let d = 1; d < nBins; d++) {
      const src = profOk[b - d] ? b - d : (profOk[b + d] ? b + d : -1);
      if (src >= 0) { for (let c = 0; c < 4; c++) prof[b * 4 + c] = prof[src * 4 + c]; profOk[b] = 1; break; }
    }
  }
  let filled = 0, total = 0;
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const i = y * width + x;
      if (!repair[i]) continue;
      total++;
      let wSum = 0; const acc = [0, 0, 0, 0];
      const b = Math.max(0, Math.min(nBins - 1, Math.floor((sdOf(x, y) - sdMin) / binW)));
      if (profOk[b]) {
        const wp = 1 / 25;
        for (let c = 0; c < 4; c++) acc[c] += prof[b * 4 + c] * wp;
        wSum += wp;
      }
      for (const sign of [1, -1]) {
        let px = x, py = y, dist = 0, found = false;
        while (dist < 1600) {
          px += dirx * sign * 3; py += diry * sign * 3; dist += 3;
          const ix = Math.round(px), iy = Math.round(py);
          if (ix < 0 || iy < 0 || ix >= width || iy >= height) break;
          if (!repair[iy * width + ix]) { found = true; break; }
        }
        if (!found) continue;
        // Sample a little beyond the mask edge: the first known
        // pixels are the element's own shadow/rim, and copying them
        // along the line is the reflected ghost itself (0.2.72).
        const col = sample(px + dirx * sign * 10, py + diry * sign * 10);
        const w = 1 / (dist + 24);
        for (let c = 0; c < 4; c++) acc[c] += col[c] * w;
        wSum += w;
      }
      if (!wSum) continue;
      const k = i * 4;
      for (let c = 0; c < 4; c++) output[k + c] = Math.round(acc[c] / wSum);
      filled++;
    }
    if ((y & 7) === 7) yield 0.05 + 0.8 * ((y - minY) / Math.max(1, maxY - minY));
  }
  return total > 0 && filled / total > 0.98;
}

// Coarse boundary correction after a line fill (0.2.72): the stratum
// continuation can sit a few units pale/dark against the untouched
// picture, and its straight mask edges then stand as a wedge ghost
// (Hilal's exact-fit box). Solve the boundary delta (source - fill
// on the mask ring) harmonically on a coarse grid and add it back:
// boundary matches exactly, interior keeps the stratum structure,
// and the correction is smooth so no reflected edge can show.
function* coarseBoundarySteps(source, output, repair, width, height, bbox) {
  const { minX, minY, maxX, maxY } = bbox;
  const bw = maxX - minX + 1, bh = maxY - minY + 1, S = 8;
  const gw = Math.ceil(bw / S) + 2, gh = Math.ceil(bh / S) + 2;
  const corr = new Float32Array(gw * gh * 3);
  const fixed = new Uint8Array(gw * gh);
  const sum = new Float64Array(gw * gh * 3), cnt = new Float64Array(gw * gh);
  for (let y = minY; y <= maxY; y++) for (let x = minX; x <= maxX; x++) {
    const i = y * width + x;
    if (!repair[i]) continue;
    const boundary = x === minX || x === maxX || y === minY || y === maxY ||
      !repair[i - 1] || !repair[i + 1] || !repair[i - width] || !repair[i + width];
    if (!boundary) continue;
    // Delta against the nearest untouched neighbour, not the masked
    // source pixel itself (which still holds the element).
    let nx = x, ny = y;
    if (x > 0 && !repair[i - 1]) nx = x - 1;
    else if (x < width - 1 && !repair[i + 1]) nx = x + 1;
    else if (y > 0 && !repair[i - width]) ny = y - 1;
    else if (y < height - 1 && !repair[i + width]) ny = y + 1;
    else continue;
    const gx = Math.floor((x - minX) / S) + 1, gy = Math.floor((y - minY) / S) + 1;
    const gi = gy * gw + gx, k = i * 4, nk = (ny * width + nx) * 4;
    for (let c = 0; c < 3; c++) sum[gi * 3 + c] += source[nk + c] - output[k + c];
    cnt[gi]++;
  }
  for (let gi = 0; gi < gw * gh; gi++) if (cnt[gi]) {
    fixed[gi] = 1;
    for (let c = 0; c < 3; c++) corr[gi * 3 + c] = sum[gi * 3 + c] / cnt[gi];
  }
  yield 0.9;
  for (let iter = 0; iter < 3000; iter++) {
    let maxDelta = 0;
    for (let gy = 1; gy < gh - 1; gy++) for (let gx = 1; gx < gw - 1; gx++) {
      const gi = gy * gw + gx;
      if (fixed[gi]) continue;
      for (let c = 0; c < 3; c++) {
        const avg = (corr[(gi - 1) * 3 + c] + corr[(gi + 1) * 3 + c] +
          corr[(gi - gw) * 3 + c] + corr[(gi + gw) * 3 + c]) / 4;
        const next = corr[gi * 3 + c] + 1.7 * (avg - corr[gi * 3 + c]);
        const d = Math.abs(next - corr[gi * 3 + c]);
        if (d > maxDelta) maxDelta = d;
        corr[gi * 3 + c] = next;
      }
    }
    if ((iter & 255) === 255) yield 0.9 + 0.04 * (iter / 3000);
    if (maxDelta < 0.02) break;
  }
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const i = y * width + x;
      if (!repair[i]) continue;
      const fx = (x - minX) / S + 0.5, fy = (y - minY) / S + 0.5;
      const gx = Math.max(0, Math.min(gw - 2, Math.floor(fx))), gy = Math.max(0, Math.min(gh - 2, Math.floor(fy)));
      const tx = Math.max(0, Math.min(1, fx - gx)), ty = Math.max(0, Math.min(1, fy - gy));
      const k = i * 4;
      for (let c = 0; c < 3; c++) {
        const top = corr[(gy * gw + gx) * 3 + c] * (1 - tx) + corr[(gy * gw + gx + 1) * 3 + c] * tx;
        const bot = corr[((gy + 1) * gw + gx) * 3 + c] * (1 - tx) + corr[((gy + 1) * gw + gx + 1) * 3 + c] * tx;
        output[k + c] = Math.max(0, Math.min(255, output[k + c] + top * (1 - ty) + bot * ty));
      }
    }
    if ((y & 15) === 15) yield 0.95;
  }
}

// Vertical mirror texture after a line fill (0.2.72): the stratum
// continuation is smooth, and on a blotchy wall the smooth wedge
// itself reads as the ghost even when its colour is right. Mirror
// the high-frequency residual from the same wall below the mask
// (and the same ceiling above it) across the mask boundary, same
// side of the ceiling line only, so texture continues and no trim
// grain is reflected into the wall.
function* mirrorTextureSteps(source, output, repair, width, height, bbox, line) {
  const { minX, minY, maxX, maxY } = bbox;
  const bw = maxX - minX + 1, bh = maxY - minY + 1;
  const ex0 = Math.max(0, minX - 6), ex1 = Math.min(width - 1, maxX + 6);
  const ey0 = Math.max(0, minY - bh - 6), ey1 = Math.min(height - 1, maxY + bh + 6);
  const ew = ex1 - ex0 + 1, eh = ey1 - ey0 + 1;
  if (ew * eh > 2500000) return;
  const integral = [new Float64Array((ew + 1) * (eh + 1)), new Float64Array((ew + 1) * (eh + 1)), new Float64Array((ew + 1) * (eh + 1))];
  for (let y = 0; y < eh; y++) {
    let r0 = 0, r1 = 0, r2 = 0;
    for (let x = 0; x < ew; x++) {
      const k = ((ey0 + y) * width + ex0 + x) * 4;
      r0 += source[k]; r1 += source[k + 1]; r2 += source[k + 2];
      integral[0][(y + 1) * (ew + 1) + x + 1] = integral[0][y * (ew + 1) + x + 1] + r0;
      integral[1][(y + 1) * (ew + 1) + x + 1] = integral[1][y * (ew + 1) + x + 1] + r1;
      integral[2][(y + 1) * (ew + 1) + x + 1] = integral[2][y * (ew + 1) + x + 1] + r2;
    }
    if ((y & 31) === 31) yield 0.96;
  }
  const blurAt = (x, y, c) => {
    const x0 = Math.max(ex0, x - 4) - ex0, x1 = Math.min(ex1, x + 4) - ex0;
    const y0 = Math.max(ey0, y - 4) - ey0, y1 = Math.min(ey1, y + 4) - ey0;
    const I = integral[c], st = ew + 1;
    return (I[(y1 + 1) * st + x1 + 1] - I[y0 * st + x1 + 1] - I[(y1 + 1) * st + x0] + I[y0 * st + x0]) /
      ((x1 - x0 + 1) * (y1 - y0 + 1));
  };
  const sideOf = (x, y) => Math.sign(line.nx * x + line.ny * y - line.c);
  // Per-column mask segment bounds.
  const top = new Int32Array(bw).fill(-1), bot = new Int32Array(bw).fill(-1);
  for (let x = minX; x <= maxX; x++) for (let y = minY; y <= maxY; y++) {
    if (!repair[y * width + x]) continue;
    if (top[x - minX] < 0) top[x - minX] = y;
    bot[x - minX] = y;
  }
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const i = y * width + x;
      if (!repair[i]) continue;
      const t = top[x - minX], b = bot[x - minX];
      if (t < 0) continue;
      const side = sideOf(x, y);
      let donorY = -1;
      // Prefer the nearer boundary's mirror, same stratum only.
      const cand = (y - t < b - y) ? [2 * t - y - 1, 2 * b - y + 1] : [2 * b - y + 1, 2 * t - y - 1];
      for (const dy of cand) {
        if (dy < ey0 + 5 || dy > ey1 - 5 || dy < 0 || dy >= height) continue;
        if (repair[dy * width + x]) continue;
        if (sideOf(x, dy) !== side) continue;
        donorY = dy; break;
      }
      if (donorY < 0) continue;
      const edgeDist = Math.min(y - t, b - y);
      const fade = Math.min(1, edgeDist / 24);
      const k = i * 4, dk = (donorY * width + x) * 4;
      for (let c = 0; c < 3; c++) {
        const resid = source[dk + c] - blurAt(x, donorY, c);
        output[k + c] = Math.max(0, Math.min(255, output[k + c] + resid * 0.85 * fade));
      }
    }
    if ((y & 15) === 15) yield 0.97;
  }
}

// Edge support of a candidate ceiling line in the ring around the
// repair box: the line detected before mask growth and the one
// detected after it disagree on some scenes, and each wins on
// different ones (measured), so keep whichever the picture's own
// aligned gradients support more strongly.
function lineSupport(source, repair, width, height, bbox, line) {
  if (!line) return -1;
  const { minX, minY, maxX, maxY } = bbox, margin = 90;
  const x0 = Math.max(1, minX - margin), x1 = Math.min(width - 2, maxX + margin);
  const y0 = Math.max(1, minY - margin), y1 = Math.min(height - 2, maxY + margin);
  const lum = (x, y) => { const k = (y * width + x) * 4; return 0.299 * source[k] + 0.587 * source[k + 1] + 0.114 * source[k + 2]; };
  let support = 0;
  for (let y = y0; y <= y1; y += 2) for (let x = x0; x <= x1; x += 2) {
    if (x >= minX && x <= maxX && y >= minY && y <= maxY) continue;
    const i = y * width + x;
    if (repair[i]) continue;
    if (Math.abs(line.nx * x + line.ny * y - line.c) > 5) continue;
    const gx = (lum(x + 1, y) - lum(x - 1, y)) / 2;
    const gy = (lum(x, y + 1) - lum(x, y - 1)) / 2;
    const mag = Math.hypot(gx, gy);
    if (mag > 24 && Math.abs(gx * line.nx + gy * line.ny) > 0.85 * mag) support += mag;
  }
  return support;
}

// Element-mask growth (0.2.71, Hilal: the air-conditioner ghost was
// still there in 0.2.70). His tilted box covers the unit itself but
// not its shadow and beige lower edge, which live OUTSIDE the box
// and survived every fill (reproduced: fill inside the box RMSE 5.8,
// the shadow outside it 79.8% grossly wrong). Blind dilation is not
// the answer either: measured RMSE swung 23.5 -> 14.5 -> 46.5 as the
// radius grew, and it would eat a neighbouring object. Grow only
// into band pixels that are connected to the selection AND whose
// colour disagrees with the background predicted along the ceiling
// line (wall stays wall, trim stays trim, so the trim is not eaten
// and the mural beyond it is never reached), plus a thin uniform
// margin for the anti-aliased rim. Transparent-background elements
// (star/crescent logo) are never grown into their neighbour.
function* growElementMaskSteps(source, selectedIndices, width, height, selBbox) {
  const bw = selBbox.maxX - selBbox.minX + 1, bh = selBbox.maxY - selBbox.minY + 1;
  // Transparent ring: leave the mask exactly as drawn.
  let ringTotal = 0, ringClear = 0;
  for (let y = Math.max(0, selBbox.minY - 8); y <= Math.min(height - 1, selBbox.maxY + 8); y++)
    for (let x = Math.max(0, selBbox.minX - 8); x <= Math.min(width - 1, selBbox.maxX + 8); x++) {
      if (x >= selBbox.minX && x <= selBbox.maxX && y >= selBbox.minY && y <= selBbox.maxY) continue;
      ringTotal++;
      if (source[(y * width + x) * 4 + 3] < 10) ringClear++;
    }
  if (ringTotal && ringClear / ringTotal > 0.5) return null;

  const capX = Math.max(16, Math.min(56, Math.round(bw * 0.14)));
  const capY = Math.max(20, Math.min(64, Math.round(bh * 0.75)));
  const x0 = Math.max(0, selBbox.minX - capX - 2), x1 = Math.min(width - 1, selBbox.maxX + capX + 2);
  const y0 = Math.max(0, selBbox.minY - capY - 2), y1 = Math.min(height - 1, selBbox.maxY + capY + 2);
  const rw = x1 - x0 + 1, rh = y1 - y0 + 1;
  const dist = new Float32Array(rw * rh).fill(Infinity);
  const inSel = new Uint8Array(rw * rh);
  for (const i of selectedIndices) {
    const x = i % width, y = (i / width) | 0;
    dist[(y - y0) * rw + (x - x0)] = 0;
    inSel[(y - y0) * rw + (x - x0)] = 1;
  }
  const wx = 1 / capX, wy = 1 / capY;
  for (let y = 0; y < rh; y++) for (let x = 0; x < rw; x++) {
    const i = y * rw + x; let d = dist[i];
    if (x > 0) d = Math.min(d, dist[i - 1] + wx);
    if (y > 0) d = Math.min(d, dist[i - rw] + wy);
    if (x > 0 && y > 0) d = Math.min(d, dist[i - rw - 1] + Math.hypot(wx, wy));
    if (x < rw - 1 && y > 0) d = Math.min(d, dist[i - rw + 1] + Math.hypot(wx, wy));
    dist[i] = d;
  }
  yield 0.025;
  for (let y = rh - 1; y >= 0; y--) for (let x = rw - 1; x >= 0; x--) {
    const i = y * rw + x; let d = dist[i];
    if (x < rw - 1) d = Math.min(d, dist[i + 1] + wx);
    if (y < rh - 1) d = Math.min(d, dist[i + rw] + wy);
    if (x < rw - 1 && y < rh - 1) d = Math.min(d, dist[i + rw + 1] + Math.hypot(wx, wy));
    if (x > 0 && y < rh - 1) d = Math.min(d, dist[i + rw - 1] + Math.hypot(wx, wy));
    dist[i] = d;
  }
  yield 0.03;

  const repair0 = yield* dilateSteps(selectedIndices, width, height, 3);
  const line = yield* detectEdgeLineSteps(source, repair0, width, height, selBbox);
  const dirx = line ? -line.ny : 1, diry = line ? line.nx : 0;
  // Grow only on the selection's own side of the ceiling line: the
  // shadow lives on the wall side, and growing up into the mural
  // measurably worsened the crossing-trim case (RMSE 6.9 -> 18.3).
  let majoritySign = 0;
  if (line) {
    let pos = 0, neg = 0;
    for (const i of selectedIndices) {
      const x = i % width, y = (i / width) | 0;
      if (line.nx * x + line.ny * y - line.c > 0) pos++; else neg++;
    }
    majoritySign = pos >= neg ? 1 : -1;
  }
  const distAt = (x, y) => (x < x0 || y < y0 || x > x1 || y > y1) ? Infinity : dist[(y - y0) * rw + (x - x0)];
  const anomaly = new Uint8Array(rw * rh);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const li = (y - y0) * rw + (x - x0);
      if (inSel[li] || dist[li] > 1) continue;
      if (dist[li] <= 0.20) { anomaly[li] = 1; continue; }
      if (line) {
        const sd = line.nx * x + line.ny * y - line.c;
        if (Math.sign(sd) !== majoritySign && Math.abs(sd) > 10) continue;
      }
      const k = (y * width + x) * 4;
      if (source[k + 3] < 200) continue;
      let wSum = 0; const acc = [0, 0, 0];
      for (const sign of [1, -1]) {
        let px = x, py = y, travelled = 0, found = false;
        while (travelled < 1800) {
          px += dirx * sign * 3; py += diry * sign * 3; travelled += 3;
          const ix = Math.round(px), iy = Math.round(py);
          if (ix < 0 || iy < 0 || ix >= width || iy >= height) break;
          if (distAt(ix, iy) > 1.02) { found = true; break; }
        }
        if (!found) continue;
        const ix = Math.max(0, Math.min(width - 1, Math.round(px + dirx * sign * 2)));
        const iy = Math.max(0, Math.min(height - 1, Math.round(py + diry * sign * 2)));
        const sk = (iy * width + ix) * 4, w = 1 / (travelled + 24);
        for (let c = 0; c < 3; c++) acc[c] += source[sk + c] * w;
        wSum += w;
      }
      if (!wSum) continue;
      let diff = 0;
      for (let c = 0; c < 3; c++) diff += Math.abs(source[k + c] - acc[c] / wSum);
      if (diff > 80) anomaly[li] = 1;
    }
    if ((y & 15) === 15) yield 0.035;
  }
  // Keep only anomaly pixels connected to the selection.
  const grown = new Uint8Array(rw * rh);
  const queue = [];
  for (let y = 0; y < rh; y++) for (let x = 0; x < rw; x++) {
    const li = y * rw + x;
    if (!inSel[li]) continue;
    grown[li] = 1;
    if ((x > 0 && anomaly[li - 1]) || (x < rw - 1 && anomaly[li + 1]) ||
        (y > 0 && anomaly[li - rw]) || (y < rh - 1 && anomaly[li + rw])) queue.push(li);
  }
  const seen = new Uint8Array(rw * rh);
  for (const li of queue) seen[li] = 1;
  while (queue.length) {
    const li = queue.pop(), x = li % rw, y = (li / rw) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const xx = x + dx, yy = y + dy;
      if (xx < 0 || yy < 0 || xx >= rw || yy >= rh) continue;
      const ni = yy * rw + xx;
      if (seen[ni] || !anomaly[ni]) continue;
      seen[ni] = 1; grown[ni] = 1; queue.push(ni);
    }
  }
  const indices = [];
  for (let y = 0; y < rh; y++) for (let x = 0; x < rw; x++)
    if (grown[y * rw + x]) indices.push((y + y0) * width + (x + x0));
  yield 0.04;
  if (indices.length <= selectedIndices.length) return { indices: selectedIndices, line };
  return { indices, line };
}

// Generator core: yields progress fractions in [0,1], returns ImageData.
function* inpaintSteps(imageData, mask, width, height, opts = {}) {
  const source = imageData.data;
  const selectedIndices = [];
  for (let i = 0; i < mask.length; i++) {
    if (mask[i]) selectedIndices.push(i);
    if ((i & 1048575) === 1048575) yield 0.01;
  }
  const output = new Uint8ClampedArray(source.length);
  for (let i = 0; i < source.length; i += 4194304) {
    output.set(source.subarray(i, Math.min(source.length, i + 4194304)), i);
    yield 0.015;
  }
  const selected = selectedIndices.length;
  if (!selected) return makeImageData(output, width, height);
  const maxSelection = maxSelectionFor(width, height, !!opts.element);
  if (selected > maxSelection) throw new Error(tr("مساحة التحديد كبيرة لهذه الصورة. قلّل حجم الفرشاة أو قسّم المنطقة إلى أجزاء أصغر."));
  yield 0.02;

  // Selected bounding box first: a large element box grows over its
  // own shadow/rim before the repair mask is built (0.2.71).
  let selMinX = width, selMinY = height, selMaxX = -1, selMaxY = -1;
  for (const i of selectedIndices) {
    const x = i % width, y = (i / width) | 0;
    if (x < selMinX) selMinX = x; if (x > selMaxX) selMaxX = x;
    if (y < selMinY) selMinY = y; if (y > selMaxY) selMaxY = y;
  }
  let repairIndices = selectedIndices, grownLine = null;
  if (opts.element && selected > 40000 && opts.grow !== false) {
    const grown = yield* growElementMaskSteps(source, selectedIndices, width, height,
      { minX: selMinX, minY: selMinY, maxX: selMaxX, maxY: selMaxY });
    if (grown) { repairIndices = grown.indices; grownLine = grown.line; }
  }
  const repair = yield* dilateSteps(repairIndices, width, height, opts.dilate ?? 3);

  // Bounding box of the repair area plus a 1px fixed margin, from the
  // repair indices expanded by the dilation radius (no full-image scan).
  const radius = opts.dilate ?? 3;
  let minX = width, minY = height, maxX = -1, maxY = -1;
  for (const i of repairIndices) {
    const x = i % width, y = (i / width) | 0;
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (y < minY) minY = y; if (y > maxY) maxY = y;
  }
  minX = Math.max(0, minX - radius - 1); minY = Math.max(0, minY - radius - 1);
  maxX = Math.min(width - 1, maxX + radius + 1); maxY = Math.min(height - 1, maxY + radius + 1);
  let bw = maxX - minX + 1, bh = maxY - minY + 1;
  if (Math.max(bw, bh) / Math.max(1, Math.min(bw, bh)) >= 1.8 && Math.min(bw, bh) >= 24 && opts.extendCord !== false) {
    const ext = { minX, minY, maxX, maxY };
    yield* extendDarkContinuation(source, repair, width, height, ext);
    minY = ext.minY; maxY = ext.maxY; bw = maxX - minX + 1; bh = maxY - minY + 1;
  }

  // Element removal on a transparent background (Hilal's star in a
  // transparent logo): harmonic alpha interpolation from the opaque
  // crescent on one side left the cleared place half-opaque
  // (measured centre alpha 139). When most of the ring around the
  // box is transparent, the cleared place is transparency itself.
  let elementTransparent = false;
  {
    let ringTotal = 0, ringClear = 0;
    const band = 8;
    for (let y = Math.max(0, minY - band); y <= Math.min(height - 1, maxY + band); y++)
      for (let x = Math.max(0, minX - band); x <= Math.min(width - 1, maxX + band); x++) {
        if (x >= minX && x <= maxX && y >= minY && y <= maxY) continue;
        ringTotal++;
        if (source[(y * width + x) * 4 + 3] < 10) ringClear++;
      }
    elementTransparent = ringTotal > 0 && ringClear / ringTotal > 0.5;
  }

  // Transparent-background element (crescent or star in a transparent
  // logo): the cleared place is transparency itself, so there is
  // nothing to solve — clear the repair mask in chunked rows with
  // progress. This is what makes a ~70%-of-image element box safe
  // on a weak phone: no pyramid, no float buffers, cancellable
  // between slices like every other path.
  if (elementTransparent) {
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const gi = y * width + x;
        if (!repair[gi]) continue;
        const gk = gi * 4;
        output[gk] = output[gk + 1] = output[gk + 2] = output[gk + 3] = 0;
      }
      if ((y & 31) === 31) yield 0.05 + 0.9 * ((y - minY) / Math.max(1, maxY - minY));
    }
    yield 1;
    return makeImageData(output, width, height);
  }

  // Large element removal (0.2.69, Hilal: the tilted air conditioner
  // left a white patch): the harmonic average of ceiling and cream
  // wall reads pale where the element was (measured RMSE 29.1 on a
  // cream-wall/coloured-ceiling tilted-element scene). Exemplar patch
  // fill continues the wall and the ceiling line (RMSE 16.7), run at
  // half scale on the crop around the box so a weak phone can carry
  // it, then per-channel row tonal + texture + grain at full size.
  let edgeLine = (opts.element && selected > 40000 && bw >= 96 && bh >= 64
    ? yield* detectEdgeLineSteps(source, repair, width, height, { minX, minY, maxX, maxY })
    : null);
  if (grownLine && lineSupport(source, repair, width, height, { minX, minY, maxX, maxY }, grownLine) >
      lineSupport(source, repair, width, height, { minX, minY, maxX, maxY }, edgeLine)) edgeLine = grownLine;
  if (edgeLine && opts.patch !== false) {
    const lineFilled = yield* lineFillSteps(source, output, repair, width, height, { minX, minY, maxX, maxY }, edgeLine);
    if (lineFilled) {
      // Light texture only after a line fill (0.2.71): full-strength
      // texture printed trim grain into the wall (brown excess 2.05%
      // -> 1.68%, RMSE down on every ceiling-line case measured).
      yield* mapSteps(coarseBoundarySteps(source, output, repair, width, height, { minX, minY, maxX, maxY }), 0.86, 0.93, 0.9, 0.95);
      yield* mapSteps(mirrorTextureSteps(source, output, repair, width, height, { minX, minY, maxX, maxY }, edgeLine), 0.93, 0.97, 0.96, 0.97);
      yield* mapSteps(textureSteps(source, output, repair, width, height, { minX, minY, maxX, maxY }, 0.35, true, edgeLine), 0.97, 0.985, 0.97, 0.97);
      yield* mapSteps(grainSteps(source, output, repair, width, height, { minX, minY, maxX, maxY }, 0.55), 0.96, 0.998, 0.975, 0.985);
      yield 1;
      return makeImageData(output, width, height);
    }
  }
  if (opts.element && selected > 40000 && bw >= 96 && bh >= 64 && opts.patch !== false) {
    const margin = 120, S = 2;
    const cx0 = Math.max(0, minX - margin), cy0 = Math.max(0, minY - margin);
    const cx1 = Math.min(width - 1, maxX + margin), cy1 = Math.min(height - 1, maxY + margin);
    const sw = Math.ceil((cx1 - cx0 + 1) / S), sh = Math.ceil((cy1 - cy0 + 1) / S);
    const smallSource = new Uint8ClampedArray(sw * sh * 4);
    const smallOutput = new Uint8ClampedArray(sw * sh * 4);
    const smallRepair = new Uint8Array(sw * sh);
    let smallSelected = 0;
    for (let y = 0; y < sh; y++) {
      for (let x = 0; x < sw; x++) {
        let r = 0, g = 0, b = 0, a = 0, n = 0, masked = 0;
        for (let dy = 0; dy < S; dy++) for (let dx = 0; dx < S; dx++) {
          const gx = cx0 + x * S + dx, gy = cy0 + y * S + dy;
          if (gx > cx1 || gy > cy1) continue;
          const gi = gy * width + gx, gk = gi * 4;
          r += source[gk]; g += source[gk + 1]; b += source[gk + 2]; a += source[gk + 3]; n++;
          if (repair[gi]) masked++;
        }
        const k = (y * sw + x) * 4;
        smallSource[k] = r / n; smallSource[k + 1] = g / n;
        smallSource[k + 2] = b / n; smallSource[k + 3] = a / n;
        if (masked) { smallRepair[y * sw + x] = 1; smallSelected++; }
      }
      if ((y & 15) === 15) yield 0.04;
    }
    smallOutput.set(smallSource);
    const smallBbox = {
      minX: Math.max(0, Math.floor((minX - cx0) / S)), minY: Math.max(0, Math.floor((minY - cy0) / S)),
      maxX: Math.min(sw - 1, Math.ceil((maxX - cx0) / S)), maxY: Math.min(sh - 1, Math.ceil((maxY - cy0) / S)),
    };
    const smallLine = edgeLine ? {
      nx: edgeLine.nx, ny: edgeLine.ny,
      c: (edgeLine.c - edgeLine.nx * cx0 - edgeLine.ny * cy0) / S,
    } : null;
    const patched = yield* mapSteps(
      patchSteps(smallSource, smallOutput, smallRepair, sw, sh, smallBbox, smallSelected, opts.patchRadius, smallLine),
      0.05, 0.85, 0.05, 1);
    if (patched) {
      for (let y = minY; y <= maxY; y++) {
        for (let x = minX; x <= maxX; x++) {
          const gi = y * width + x;
          if (!repair[gi]) continue;
          const sx = Math.min(sw - 1, Math.max(0, (x - cx0 + 0.5) / S - 0.5));
          const sy = Math.min(sh - 1, Math.max(0, (y - cy0 + 0.5) / S - 0.5));
          const x0 = Math.floor(sx), y0 = Math.floor(sy);
          const x1 = Math.min(sw - 1, x0 + 1), y1 = Math.min(sh - 1, y0 + 1);
          const fx = sx - x0, fy = sy - y0, gk = gi * 4;
          for (let c = 0; c < 4; c++) {
            const top = smallOutput[(y0 * sw + x0) * 4 + c] * (1 - fx) + smallOutput[(y0 * sw + x1) * 4 + c] * fx;
            const bot = smallOutput[(y1 * sw + x0) * 4 + c] * (1 - fx) + smallOutput[(y1 * sw + x1) * 4 + c] * fx;
            output[gk + c] = Math.round(top * (1 - fy) + bot * fy);
          }
        }
        if ((y & 15) === 15) yield 0.86 + 0.04 * ((y - minY) / Math.max(1, maxY - minY));
      }
      yield* mapSteps(tonalCorrectSteps(source, output, repair, width, height, { minX, minY, maxX, maxY }, 1, 6, true, edgeLine), 0.90, 0.95, 0.93, 0.96);
      yield* mapSteps(textureSteps(source, output, repair, width, height, { minX, minY, maxX, maxY }, 0.35, true, edgeLine), 0.95, 0.98, 0.97, 0.97);
      yield* mapSteps(grainSteps(source, output, repair, width, height, { minX, minY, maxX, maxY }, 0.55), 0.98, 0.998, 0.975, 0.985);
      yield 1;
      return makeImageData(output, width, height);
    }
  }

  // Structured large selection (shadow bands / texture crossing the mask):
  // exemplar patch fill instead of the harmonic average that left Hilal's
  // white smear. Small or smooth selections (faces, skin) keep harmonic.
  let structured = false;
  // Tall narrow structured selection (Hilal's box between the legs): patch
  // fill copies leg/bag structures and stands as a rectangle (0.2.8 field
  // report); visually compared on his photo, harmonic + gentle tonal +
  // texture was cleanest. Other structured shapes keep patch fill, now
  // Poisson-blended so its edges cannot show either.
  const narrowLong = Math.max(bw, bh) / Math.max(1, Math.min(bw, bh)) >= 1.8;
  if (((Math.max(bw, bh) >= 48 && Math.min(bw, bh) >= 32) || opts.forcePatch) && selected <= 40000 && opts.patch !== false) {
    let sum = 0, sumSq = 0, ringCount = 0;
    const ringPad = Math.max(10, Math.min(40, Math.round(Math.min(bw, bh) / 4)));
    const rx0 = Math.max(0, minX - ringPad), rx1 = Math.min(width - 1, maxX + ringPad);
    const ry0 = Math.max(0, minY - ringPad), ry1 = Math.min(height - 1, maxY + ringPad);
    const step = Math.max(1, Math.ceil(Math.sqrt(((rx1 - rx0 + 1) * (ry1 - ry0 + 1)) / 60000)));
    for (let y = ry0; y <= ry1; y += step) for (let x = rx0; x <= rx1; x += step) {
      const i = y * width + x;
      if (repair[i]) continue;
      const k = i * 4, a = source[k + 3] / 255;
      const lum = (0.299 * source[k] + 0.587 * source[k + 1] + 0.114 * source[k + 2]) * a;
      sum += lum; sumSq += lum * lum; ringCount++;
    }
    const ringStd = ringCount ? Math.sqrt(Math.max(0, sumSq / ringCount - (sum / ringCount) ** 2)) : 0;
    if (ringStd >= 24 || opts.forcePatch) {
      structured = true;
      if (!narrowLong || opts.forcePatch) {
        const patched = yield* mapSteps(patchSteps(source, output, repair, width, height,
          { minX, minY, maxX, maxY }, selected, opts.patchRadius), 0.05, 0.80, 0.05, 1);
        if (patched) {
          yield* mapSteps(tonalCorrectSteps(source, output, repair, width, height, { minX, minY, maxX, maxY }), 0.80, 0.90, 0.93, 0.96);
          yield* mapSteps(poissonBlendSteps(source, output, repair, width, height, { minX, minY, maxX, maxY }), 0.90, 0.995, 0.94, 0.98);
          return makeImageData(output, width, height);
        }
      }
    }
  }

  // A long thin stroke can span a huge bounding box (measured 3600x2600
  // for a 37k-pixel diagonal on 4000x3000): a full-resolution pyramid there
  // allocates ~200MB of floats and freezes/GCs the phone. Solve such boxes
  // at a reduced scale (the fill is smooth; writeback samples it bilinearly
  // inside the repair mask only). Ordinary blemishes keep scale 1 and the
  // exact measured behaviour.
  const scale = Math.max(1, Math.ceil(Math.sqrt((bw * bh) / (selected > 600000 ? 2500000 : 6000000))));
  const lw = Math.ceil(bw / scale), lh = Math.ceil(bh / scale);
  const finest = makeLevel(lw, lh);
  let fixedSum = [0, 0, 0, 0], fixedCount = 0;
  for (let y = 0; y < lh; y++) {
    for (let x = 0; x < lw; x++) {
      const i = y * lw + x, k = i * 4;
      let masked = 0, count = 0, r = 0, g = 0, b = 0, aSum = 0;
      for (let dy = 0; dy < scale; dy++) for (let dx = 0; dx < scale; dx++) {
        const gx = minX + x * scale + dx, gy = minY + y * scale + dy;
        if (gx > maxX || gy > maxY) continue;
        const gi = gy * width + gx, gk = gi * 4, a = source[gk + 3];
        if (repair[gi]) masked++;
        r += source[gk] * a / 255; g += source[gk + 1] * a / 255; b += source[gk + 2] * a / 255; aSum += a;
        count++;
      }
      finest.mask[i] = masked ? 1 : 0;
      finest.vals[k] = r / count; finest.vals[k + 1] = g / count;
      finest.vals[k + 2] = b / count; finest.vals[k + 3] = aSum / count;
      if (!masked) { for (let ch = 0; ch < 4; ch++) fixedSum[ch] += finest.vals[k + ch]; fixedCount++; }
    }
    if ((y & 7) === 7) yield 0.05;
  }
  if (!fixedCount) return makeImageData(output, width, height);
  yield 0.08;

  // Edge orientation from the clean ring around the repair area
  // (structure tensor of luminance gradients on untouched pixels only).
  // Sampled with a stride on huge bounding boxes so a long thin stroke
  // does not scan millions of untouched pixels for one orientation.
  let strength = 0, edgeGx = 1, edgeGy = 0;
  {
    let jxx = 0, jxy = 0, jyy = 0, gradCount = 0;
    const lum = (x, y) => {
      const k = (y * width + x) * 4, a = source[k + 3] / 255;
      return (0.299 * source[k] + 0.587 * source[k + 1] + 0.114 * source[k + 2]) * a;
    };
    const x0 = Math.max(1, minX - 24), x1 = Math.min(width - 2, maxX + 24);
    const y0 = Math.max(1, minY - 24), y1 = Math.min(height - 2, maxY + 24);
    const area = Math.max(1, (x1 - x0 + 1) * (y1 - y0 + 1));
    const step = Math.max(1, Math.ceil(Math.sqrt(area / 200000)));
    for (let y = y0; y <= y1; y += step) {
      for (let x = x0; x <= x1; x += step) {
        if (repair[y * width + x] || repair[y * width + x - 1] || repair[y * width + x + 1] ||
            repair[(y - 1) * width + x] || repair[(y + 1) * width + x]) continue;
        const gx = (lum(x + 1, y) - lum(x - 1, y)) / 2;
        const gy = (lum(x, y + 1) - lum(x, y - 1)) / 2;
        jxx += gx * gx; jxy += gx * gy; jyy += gy * gy;
        gradCount++;
      }
      if (((y - y0) / step & 15) === 15) yield 0.1;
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
  yield 0.12;

  // Pyramid: solve coarse first, use as initialisation for finer levels.
  const levels = [finest];
  while (levels[levels.length - 1].w > 24 || levels[levels.length - 1].h > 24) {
    levels.push(yield* downsampleSteps(levels[levels.length - 1]));
    yield 0.12 + 0.13 * (1 - levels[levels.length - 1].w / lw);
  }
  const coarsest = levels[levels.length - 1];
  for (const i of maskedIndices(coarsest)) {
    // Keep any fixed-child average from downsampling; only seed pure-mask
    // cells (all-zero premultiplied) with the global fixed average.
    const k = i * 4;
    if (coarsest.vals[k + 3] === 0 && fixedSum[3] > 0) {
      for (let ch = 0; ch < 4; ch++) coarsest.vals[k + ch] = fixedSum[ch] / fixedCount;
    }
  }
  // Progress by real solve work (masked indices x iterations), so the
  // counter moves through the whole solve instead of standing at 90%
  // while the finest level finishes (0.2.69). Early convergence on a
  // level only moves it forward faster.
  const levelWork = levels.map((level, li) =>
    maskedIndices(level).length * (li === 0 ? 600 : 300));
  const totalWork = Math.max(1, levelWork.reduce((a, b) => a + b, 0));
  let doneWork = 0;
  for (let li = levels.length - 1; li >= 0; li--) {
    if (li < levels.length - 1) yield* upsampleInitSteps(levels[li + 1], levels[li]);
    const maxIters = li === 0 ? 600 : 300;
    for (const chunk of relaxSteps(levels[li], maxIters, 1.7, neighbours)) {
      doneWork += chunk;
      yield 0.12 + 0.74 * Math.min(1, doneWork / totalWork);
    }
    doneWork = Math.max(doneWork, levelWork.slice(li).reduce((a, b) => a + b, 0));
    yield 0.12 + 0.74 * Math.min(1, doneWork / totalWork);
  }
  yield 0.86;

  for (let y = 0; y <= maxY - minY; y++) {
    for (let x = 0; x <= maxX - minX; x++) {
      const gi = (minY + y) * width + (minX + x);
      if (!repair[gi]) continue;
      const gk = gi * 4;
      const cx = Math.min(lw - 1, Math.max(0, (x + 0.5) / scale - 0.5));
      const cy = Math.min(lh - 1, Math.max(0, (y + 0.5) / scale - 0.5));
      const x0 = Math.floor(cx), y0 = Math.floor(cy);
      const x1 = Math.min(lw - 1, x0 + 1), y1 = Math.min(lh - 1, y0 + 1);
      const fx = cx - x0, fy = cy - y0;
      const sample = [0, 0, 0, 0];
      for (let ch = 0; ch < 4; ch++) {
        const top = finest.vals[(y0 * lw + x0) * 4 + ch] * (1 - fx) + finest.vals[(y0 * lw + x1) * 4 + ch] * fx;
        const bot = finest.vals[(y1 * lw + x0) * 4 + ch] * (1 - fx) + finest.vals[(y1 * lw + x1) * 4 + ch] * fx;
        sample[ch] = top * (1 - fy) + bot * fy;
      }
      const a = Math.max(0, Math.min(255, sample[3]));
      output[gk + 3] = Math.round(a);
      if (a > 0.5) {
        for (let ch = 0; ch < 3; ch++) output[gk + ch] = Math.round(sample[ch] * 255 / a);
      } else {
        output[gk] = output[gk + 1] = output[gk + 2] = 0;
      }
    }
    if ((y & 31) === 31) yield 0.86 + 0.04 * (y / Math.max(1, maxY - minY));
  }
  if (elementTransparent) {
    for (let y = minY; y <= maxY; y++) for (let x = minX; x <= maxX; x++) {
      const gi = y * width + x;
      if (!repair[gi]) continue;
      const gk = gi * 4;
      output[gk] = output[gk + 1] = output[gk + 2] = output[gk + 3] = 0;
    }
  }
  if (!structured) {
    // Strong-detail enhancement (0.2.29, Hilal: «عند ازالة العيب في تحسين
    // تفاصيل أقوى يترك بقعه بيضاء في مكان الازاله ، واقعي متوازن ناجح»):
    // the strong look keeps full model texture + tone/sharpen, so the smooth
    // harmonic fill stands as a pale smooth patch in textured skin
    // (measured: fill std 1.2 vs ring 26.4, +3.1 brighter; natural blend
    // ring std 5.1, no visible patch). Match the fill to its surroundings
    // with grain at the neighbours' own
    // residual sigma (grainSteps self-limits: smooth surroundings sigma<1
    // add nothing, so the natural look and smooth faces are untouched).
    // Row tonal correction was measured and rejected here: it darkened the
    // fill by 13.6 on textured skin (row medians chase the texture).
    // 0.2.32: real neighbour texture clone first (see cloneTextureSteps);
    // synthetic grain only when no clean donor / smooth surroundings.
    const cloned = opts.textureMode === 'grain' || opts.textureMode === 'none' ? false
      : yield* mapSteps(cloneTextureSteps(source, output, repair, width, height, { minX, minY, maxX, maxY }), 0.90, 0.94, 0.93, 0.97);
    if (!cloned && opts.textureMode !== 'none' && opts.textureMode !== 'clone')
      yield* mapSteps(grainSteps(source, output, repair, width, height, { minX, minY, maxX, maxY }, opts.grain ?? 1.2, true), 0.94, 0.96, 0.975, 0.99);
  }
  // Large element on a wall (0.2.69, Hilal: removing the tilted air
  // conditioner left a white patch): the harmonic average of ceiling
  // and cream wall reads pale white where the element was. Match each
  // filled row to the wall beside it and continue its texture/grain,
  // as structured selections already do. Measured on a cream wall
  // with a coloured ceiling above and a tilted element box crossing
  // the line: RMSE inside the box 27.6 -> 17.7, no white patch.
  if (opts.element && !structured && bw >= 96 && bh >= 64) {
    yield* mapSteps(tonalCorrectSteps(source, output, repair, width, height, { minX, minY, maxX, maxY }, 1, 6, true, edgeLine), 0.96, 0.98, 0.93, 0.96);
    yield* mapSteps(textureSteps(source, output, repair, width, height, { minX, minY, maxX, maxY }, 0.35, true, edgeLine), 0.98, 0.99, 0.97, 0.97);
    yield* mapSteps(grainSteps(source, output, repair, width, height, { minX, minY, maxX, maxY }, 0.55), 0.99, 0.998, 0.975, 0.985);
  }
  if (structured) {
    // 0.2.10 final tuning, compared visually on Hilal's photo enlarged:
    // two gentle tonal passes (0.6) beat one at 0.75 (row diff +6.8 -> +1.4
    // at 670px, +7.2 -> +3.5 at 1170px), texture 0.9, grain 0.55 sigma.
    // 0.2.11: Hilal field-tested 0.2.10 — «ظل خفيف جدا يكاد لا يرى» —
    // and asked to try erasing that last light shadow. Compared visually
    // (enlarged crops of his photo, two scales): stronger tonal passes
    // brightened the trace, 2D texture copied a diagonal ghost, but
    // texture 1.4 + grain 1.0 dissolved it best (row diff +1.15 -> +0.21
    // and +1.72 -> +0.27, no rectangle edge, no ghost leg).
    const tonalIters = narrowLong ? (opts.tonalIters ?? 2) : 1;
    for (let t = 0; t < tonalIters; t++)
      yield* mapSteps(tonalCorrectSteps(source, output, repair, width, height, { minX, minY, maxX, maxY }, narrowLong ? (opts.tonalScale ?? 0.6) : 1, opts.featherDiv ?? (narrowLong ? 6 : 3)), 0.90, 0.95, 0.93, 0.96);
    if (narrowLong) {
      yield* mapSteps(textureSteps(source, output, repair, width, height, { minX, minY, maxX, maxY }, opts.textureAmp ?? 1.4, opts.texture2d ?? false), 0.95, 0.98, 0.97, 0.97);
      yield* mapSteps(grainSteps(source, output, repair, width, height, { minX, minY, maxX, maxY }, opts.grain ?? 1.0), 0.98, 0.998, 0.975, 0.985);
    }
  }
  yield 1;
  return makeImageData(output, width, height);
}

export function inpaint(imageData, mask, width, height, opts = {}) {
  const steps = inpaintSteps(imageData, mask, width, height, opts);
  let step = steps.next();
  while (!step.done) step = steps.next();
  return step.value;
}

// Non-blocking variant: runs the same solve in short slices, yielding to
// the event loop so the UI stays responsive, reports progress in [0,1],
// and rejects with an AbortError if opts.signal aborts. Nothing is applied
// anywhere until it resolves, so cancelling keeps mask and design intact.
export async function inpaintAsync(imageData, mask, width, height, opts = {}) {
  const { onProgress, signal, sliceMs = 8, ...rest } = opts;
  const steps = inpaintSteps(imageData, mask, width, height, rest);
  let lastProgress = 0;
  for (;;) {
    if (signal?.aborted) {
      const error = new Error(tr("أُلغيت إزالة العيب."));
      error.name = 'AbortError';
      throw error;
    }
    const sliceStart = performance.now();
    let step = steps.next();
    while (!step.done && performance.now() - sliceStart < sliceMs) {
      if (typeof step.value === 'number' && step.value > lastProgress) lastProgress = Math.min(1, step.value);
      step = steps.next();
    }
    if (!step.done && typeof step.value === 'number' && step.value > lastProgress) lastProgress = Math.min(1, step.value);
    if (step.done) lastProgress = 1;
    onProgress?.(lastProgress);
    if (step.done) return step.value;
    await new Promise(resolve => setTimeout(resolve, 0));
  }
}

function makeImageData(data, width, height) {
  if (typeof ImageData !== 'undefined') return new ImageData(data, width, height);
  return { data, width, height };
}

