// Clone-patch element removal (Hilal's own idea, 2026-12-20:
// «لماذا لانقص بقعة الجدار ونلصقها مكان المكيف»): the user boxes the
// element, then boxes a clean patch of the real background, and the app
// pastes that real texture over the element with feathered edges.
// Automatic fill left a ghost on the tilted air-conditioner photo
// through 0.2.72; real wall pixels cannot reflect a ceiling mural.
//
// 0.2.75 field fix: Hilal's 0.2.74 paste was a flat beige rectangle.
// Pixel analysis of his result: wall left of the patch lum ~128,
// wall below ~240, patch flat ~150, bottom edge jump ~66. The plane
// fit's chroma filter rejected the near-white wall below/right as
// foreign material, so it fitted only the cream left/top. Now the
// correction is boundary-anchored: mismatch (outside ring minus
// patch edge) is sampled around the whole perimeter, foreign
// segments (ceiling frame) and the shadow dip are repaired by robust
// circular smoothing, and the mismatch is diffused across the box
// (Coons interpolation + harmonic relaxation on a coarse grid), so
// the patch follows the wall's two-axis light gradient. The blend
// zone also extends outward over the surrounding wall (~9% of the
// short side), dissolving the rectangle perimeter; outward painting
// is suppressed over foreign material (frame) but allowed over a
// same-material shadow. Outside the expanded zone: byte-identical.
// The 0.2.74 plane path remains as opts.harmonize === 'plane' so the
// test can measure before/after on the same scene.
//
// 0.2.74 field fix: Hilal's first clone paste (2026-12-21) showed a
// bright white tilted rectangle with hard edges — the clean wall patch
// lower in his photo is brighter than the wall around the element
// (light gradient), the old feather weight was already ~0.97 at the
// border, and nothing matched colour/brightness. Now the patch's
// low-frequency colour is harmonised to the destination surroundings:
// a robust colour plane (per channel, IRLS) is fitted to a ring just
// outside the dest box and to the source patch, and the plane
// difference is added to the pasted pixels, preserving texture.
// Ring sampling takes, per perimeter ray, the brightest sample along
// the ray outward, so the element's own shadow remnant beside the box
// (darker) and a ceiling frame (darker) do not drag the fit; the
// sample keeps its true local coordinates so a real brightness
// gradient is modelled, not flattened. Measured against a Poisson
// boundary-mismatch diffusion on a synthetic gradient wall: plane
// RMSE 4.7 vs Poisson 26.9 (shadow bleed) vs old paste 13.2, clean-
// side border jump median 17 -> 6.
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
const clampNum = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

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

// Robust per-channel colour plane over normalised box coords (u, v):
// value ~= c0 + c1*u + c2*v. IRLS with Huber weights so a minority of
// foreign samples (frame, shadow, furniture) cannot tilt the fit, and
// a small ridge on the slopes so a degenerate ring (box at the image
// edge, one side missing) degrades to a constant instead of blowing up.
function fitPlane(samples) {
  const planes = [];
  for (let ch = 0; ch < 3; ch++) {
    let c = [samples.reduce((s, a) => s + a.rgb[ch], 0) / samples.length, 0, 0];
    for (let it = 0; it < 14; it++) {
      const A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], B = [0, 0, 0];
      for (const s of samples) {
        const f = [1, s.u, s.v];
        const res = s.rgb[ch] - (c[0] + c[1] * s.u + c[2] * s.v);
        const w = 1 / Math.max(1, Math.abs(res) / 8);
        for (let i = 0; i < 3; i++) {
          B[i] += w * f[i] * s.rgb[ch];
          for (let j = 0; j < 3; j++) A[i][j] += w * f[i] * f[j];
        }
      }
      const ridge = samples.length * 0.002;
      A[1][1] += ridge; A[2][2] += ridge;
      const M = A.map((row, i) => [...row, B[i]]);
      let ok = true;
      for (let i = 0; i < 3; i++) {
        let piv = i;
        for (let k = i + 1; k < 3; k++) if (Math.abs(M[k][i]) > Math.abs(M[piv][i])) piv = k;
        if (Math.abs(M[piv][i]) < 1e-9) { ok = false; break; }
        [M[i], M[piv]] = [M[piv], M[i]];
        const d = M[i][i];
        for (let j = i; j < 4; j++) M[i][j] /= d;
        for (let k = 0; k < 3; k++) if (k !== i) {
          const f = M[k][i];
          for (let j = i; j < 4; j++) M[k][j] -= f * M[i][j];
        }
      }
      if (!ok) break;
      c = [M[0][3], clampNum(M[1][3], -140, 140), clampNum(M[2][3], -140, 140)];
    }
    planes.push(c);
  }
  return planes;
}
const evalPlane = (planes, u, v, out) => {
  for (let ch = 0; ch < 3; ch++) out[ch] = planes[ch][0] + planes[ch][1] * u + planes[ch][2] * v;
};

// Colour harmonisation planes, or null when it must not run: the user
// disabled it, or either side is meaningfully transparent (a logo's
// transparent patch must stay transparent, never tinted to a ring).
export function harmonisationPlanes(src, dest, source, width, height) {
  const px = [0, 0, 0, 0];
  const lum = () => 0.299 * px[0] + 0.587 * px[1] + 0.114 * px[2];
  const shortSide = Math.min(dest.w, dest.h);
  const offsets = [0.03, 0.06, 0.1, 0.15, 0.21]
    .map(f => clampNum(Math.round(shortSide * f), 4, 48));
  const step = Math.max(3, Math.round(shortSide / 50));
  const ring = [];
  let ringAlpha = 0;
  const rayBest = (lx, ly, dx, dy) => {
    let best = null;
    for (const off of offsets) {
      const qx = lx + dx * off, qy = ly + dy * off;
      // Average along the tangent so choosing the brightest offset
      // does not hunt texture peaks (a striped/mottled wall would
      // bias the plane bright by the texture amplitude).
      const avg = [0, 0, 0, 0];
      let counted = 0;
      for (const t of [-12, -6, 0, 6, 12]) {
        const pt = fromBoxLocal(dest, { x: qx - dy * t, y: qy + dx * t });
        if (pt.x < 1 || pt.y < 1 || pt.x > width - 2 || pt.y > height - 2) continue;
        sample(src, width, height, pt.x - 0.5, pt.y - 0.5, px);
        for (let ch = 0; ch < 4; ch++) avg[ch] += px[ch];
        counted++;
      }
      if (!counted) continue;
      for (let ch = 0; ch < 4; ch++) avg[ch] /= counted;
      const avgLum = 0.299 * avg[0] + 0.587 * avg[1] + 0.114 * avg[2];
      // Brightest along the ray: skips the element's shadow remnant
      // and a darker ceiling frame; true coords keep the gradient.
      if (!best || avgLum > best.lum)
        best = { u: qx / dest.w, v: qy / dest.h, rgb: [avg[0], avg[1], avg[2]], alpha: avg[3], lum: avgLum };
    }
    if (best) { ring.push(best); ringAlpha += best.alpha; }
  };
  for (let lx = 0; lx <= dest.w; lx += step) { rayBest(lx, 0, 0, -1); rayBest(lx, dest.h, 0, 1); }
  for (let ly = 0; ly <= dest.h; ly += step) { rayBest(0, ly, -1, 0); rayBest(dest.w, ly, 1, 0); }

  const patch = [];
  let patchAlpha = 0;
  const gridStep = Math.max(3, Math.round(shortSide / 40));
  for (let ly = gridStep / 2; ly < dest.h; ly += gridStep)
    for (let lx = gridStep / 2; lx < dest.w; lx += gridStep) {
      const sp = fromBoxLocal(source, { x: lx / dest.w * source.w, y: ly / dest.h * source.h });
      sample(src, width, height, sp.x - 0.5, sp.y - 0.5, px);
      patch.push({ u: lx / dest.w, v: ly / dest.h, rgb: [px[0], px[1], px[2]] });
      patchAlpha += px[3];
    }
  if (ring.length < 12 || patch.length < 12) return null;
  if (ringAlpha / ring.length < 200 || patchAlpha / patch.length < 200) return null;
  // Material filter: the user chose a clean patch of the same
  // background, so ring/patch samples whose colour ratios (chroma)
  // differ from the patch median are foreign material — a ceiling
  // mural or wood frame above the element, furniture beside it —
  // and must not drag the plane. Shadow keeps the wall's chroma,
  // and the ray-brightest sampling already skips it.
  const median = [0, 1, 2].map(ch => {
    const vals = patch.map(a => a.rgb[ch]).sort((a, b) => a - b);
    return vals[Math.floor(vals.length / 2)];
  });
  const medSum = Math.max(1, median[0] + median[1] + median[2]);
  const medChroma = median.map(v => v / medSum);
  const sameMaterial = rgb => {
    const sum = Math.max(1, rgb[0] + rgb[1] + rgb[2]);
    return Math.abs(rgb[0] / sum - medChroma[0])
      + Math.abs(rgb[1] / sum - medChroma[1])
      + Math.abs(rgb[2] / sum - medChroma[2]) < 0.09;
  };
  const ringSame = ring.filter(a => sameMaterial(a.rgb));
  const patchSame = patch.filter(a => sameMaterial(a.rgb));
  if (ringSame.length < 12 || patchSame.length < 12) return null;
  return { destPlane: fitPlane(ringSame), sourcePlane: fitPlane(patchSame) };
}

// --- Boundary-anchored correction (0.2.75) ---------------------------
// Sample mismatch m = (wall just outside dest edge) - (patch edge
// value) around the perimeter, repair contaminated segments, diffuse
// across the box. Returns {grid, nx, ny, featherOut, outward} or null
// when harmonisation must not run (transparent either side).
export function boundaryCorrection(src, dest, source, width, height) {
  const px = [0, 0, 0, 0];
  const shortSide = Math.min(dest.w, dest.h);
  const step = Math.max(2, Math.round(shortSide / 70));
  const avgAt = (lx, ly, tx, ty) => {
    const avg = [0, 0, 0, 0]; let n = 0;
    for (const t of [-9, -4.5, 0, 4.5, 9]) {
      const pt = fromBoxLocal(dest, { x: lx + tx * t, y: ly + ty * t });
      if (pt.x < 1 || pt.y < 1 || pt.x > width - 2 || pt.y > height - 2) continue;
      sample(src, width, height, pt.x - 0.5, pt.y - 0.5, px);
      for (let ch = 0; ch < 4; ch++) avg[ch] += px[ch];
      n++;
    }
    if (!n) return null;
    for (let ch = 0; ch < 4; ch++) avg[ch] /= n;
    return avg;
  };
  const patchAt = (lx, ly) => {
    const sp = fromBoxLocal(source,
      { x: lx / dest.w * source.w, y: ly / dest.h * source.h });
    sample(src, width, height, sp.x - 0.5, sp.y - 0.5, px);
    return [px[0], px[1], px[2], px[3]];
  };
  // Perimeter walk: top L->R, right T->B, bottom R->L, left B->T.
  const pts = [];
  const add = (lx, ly, nx, ny) => pts.push({ lx, ly, nx, ny });
  for (let lx = 0; lx < dest.w; lx += step) add(lx, 0, 0, -1);
  for (let ly = 0; ly < dest.h; ly += step) add(dest.w, ly, 1, 0);
  for (let lx = dest.w; lx > 0; lx -= step) add(lx, dest.h, 0, 1);
  for (let ly = dest.h; ly > 0; ly -= step) add(0, ly, -1, 0);
  if (pts.length < 24) return null;
  let alphaSum = 0, patchAlphaSum = 0;
  for (const q of pts) {
    // Ray outward: near sample normally; if a farther sample is much
    // brighter with similar chroma, the near ring is the element's
    // shadow remnant — use the farther true wall instead of baking
    // the shadow into the correction. (Legit gradient over this ray
    // is far smaller than a shadow step; measured on Hilal's photo.)
    const ray = [7, 18, 32, 48]
      .map(off => avgAt(q.lx + q.nx * off, q.ly + q.ny * off, -q.ny, q.nx))
      .filter(Boolean);
    q.outside = ray[0] || null;
    if (q.outside) {
      const lum = a => 0.299 * a[0] + 0.587 * a[1] + 0.114 * a[2];
      const chroma = a => { const t = Math.max(1, a[0] + a[1] + a[2]);
        return [a[0] / t, a[1] / t, a[2] / t]; };
      const baseChroma = chroma(q.outside);
      for (const far of ray.slice(1)) {
        const fc = chroma(far);
        const cd = Math.abs(fc[0] - baseChroma[0]) + Math.abs(fc[1] - baseChroma[1])
          + Math.abs(fc[2] - baseChroma[2]);
        if (lum(far) - lum(q.outside) > 22 && cd < 0.08) { q.outside = far; break; }
      }
    }
    q.patch = patchAt(q.lx - q.nx * 7, q.ly - q.ny * 7);
    if (q.outside) alphaSum += q.outside[3];
    patchAlphaSum += q.patch[3];
  }
  const withOutside = pts.filter(q => q.outside);
  if (withOutside.length < 24) return null;
  if (alphaSum / withOutside.length < 200 || patchAlphaSum / pts.length < 200)
    return null;
  // Patch median chroma: foreign material (wood frame, blue ceiling)
  // differs strongly; near-white wall and shadow keep wall chroma
  // closely enough (measured on Hilal's photo: white-wall chroma
  // distance ~0.07, frame ~0.28 — threshold between them).
  const patchGrid = [];
  const gridStep = Math.max(3, Math.round(shortSide / 40));
  for (let ly = gridStep / 2; ly < dest.h; ly += gridStep)
    for (let lx = gridStep / 2; lx < dest.w; lx += gridStep)
      patchGrid.push(patchAt(lx, ly));
  const median = [0, 1, 2].map(ch => {
    const vals = patchGrid.map(a => a[ch]).sort((a, b) => a - b);
    return vals[Math.floor(vals.length / 2)];
  });
  const medSum = Math.max(1, median[0] + median[1] + median[2]);
  const medChroma = median.map(v => v / medSum);
  const chromaDist = rgb => {
    const sum = Math.max(1, rgb[0] + rgb[1] + rgb[2]);
    return Math.abs(rgb[0] / sum - medChroma[0])
      + Math.abs(rgb[1] / sum - medChroma[1])
      + Math.abs(rgb[2] / sum - medChroma[2]);
  };
  for (const q of pts) {
    q.foreign = !q.outside || chromaDist(q.outside) > 0.15;
    q.m = q.outside
      ? [0, 1, 2].map(ch => clampNum(q.outside[ch] - q.patch[ch], -120, 120))
      : [0, 0, 0];
  }
  // Robust circular smoothing of the mismatch: foreign segments get
  // zero weight (repaired from neighbours), the shadow dip (same
  // chroma, darker) is Huber-downweighted against the smooth trend,
  // while the legit two-axis gradient (m from ~0 left to ~+80
  // bottom on Hilal's wall) is followed.
  const N = pts.length;
  const win = Math.max(5, Math.round(N / 18));
  let cur = pts.map(q => [...q.m]);
  // Seed foreign points from nearest non-foreign neighbours.
  for (let i = 0; i < N; i++) if (pts[i].foreign) {
    let a = i, b = i;
    while (pts[(a + N) % N].foreign && i - a < N) a--;
    while (pts[b % N].foreign && b - i < N) b++;
    const va = pts[(a + N) % N].m, vb = pts[b % N].m;
    const t = (i - a) / Math.max(1, b - a);
    cur[i] = [0, 1, 2].map(ch => va[ch] * (1 - t) + vb[ch] * t);
  }
  for (let iter = 0; iter < 8; iter++) {
    const next = cur.map((v, i) => {
      const out = [0, 0, 0]; let wSum = 0;
      for (let k = -win; k <= win; k++) {
        const j = (i + k + N) % N;
        if (pts[j].foreign) continue;
        const res = Math.max(...[0, 1, 2].map(ch => Math.abs(pts[j].m[ch] - cur[j][ch])));
        const w = (1 - Math.abs(k) / (win + 1)) / Math.max(1, res / 10);
        for (let ch = 0; ch < 3; ch++) out[ch] += w * pts[j].m[ch];
        wSum += w;
      }
      return wSum > 0 ? out.map(v2 => v2 / wSum) : v;
    });
    cur = next;
  }
  pts.forEach((q, i) => { q.corr = cur[i]; });
  // Edge profiles resampled from the smoothed perimeter.
  const profile = (filter, key, size) => {
    const seg = pts.filter(filter)
      .map(q => ({ t: q[key] / size, corr: q.corr }))
      .sort((a, b) => a.t - b.t);
    return t => {
      if (!seg.length) return [0, 0, 0];
      if (t <= seg[0].t) return seg[0].corr;
      if (t >= seg[seg.length - 1].t) return seg[seg.length - 1].corr;
      let lo = 0, hi = seg.length - 1;
      while (hi - lo > 1) { const mid = (lo + hi) >> 1; (seg[mid].t <= t ? lo = mid : hi = mid); }
      const f = (t - seg[lo].t) / Math.max(1e-6, seg[hi].t - seg[lo].t);
      return [0, 1, 2].map(ch => seg[lo].corr[ch] * (1 - f) + seg[hi].corr[ch] * f);
    };
  };
  const top = profile(q => q.ny === -1, 'lx', dest.w);
  const bottom = profile(q => q.ny === 1, 'lx', dest.w);
  const left = profile(q => q.nx === -1, 'ly', dest.h);
  const right = profile(q => q.nx === 1, 'ly', dest.h);
  // Coarse grid: Coons interpolation of the four edge profiles, then
  // harmonic (Laplace) relaxation with boundary fixed.
  const nx = clampNum(Math.round(dest.w / 6), 16, 80);
  const ny = clampNum(Math.round(dest.h / 6), 12, 64);
  const grid = new Float32Array(nx * ny * 3);
  const c00 = top(0), c10 = top(1), c01 = bottom(0), c11 = bottom(1);
  for (let gy = 0; gy < ny; gy++) for (let gx = 0; gx < nx; gx++) {
    const u = gx / (nx - 1), v = gy / (ny - 1);
    const T = top(u), B = bottom(u), L = left(v), R = right(v);
    for (let ch = 0; ch < 3; ch++) {
      const bilin = c00[ch] * (1 - u) * (1 - v) + c10[ch] * u * (1 - v)
        + c01[ch] * (1 - u) * v + c11[ch] * u * v;
      grid[(gy * nx + gx) * 3 + ch] =
        (1 - v) * T[ch] + v * B[ch] + (1 - u) * L[ch] + u * R[ch] - bilin;
    }
  }
  // Harmonic relaxation. Boundary cells over foreign material
  // (ceiling frame above the element) are NOT fixed: a wall patch
  // cannot restore the ceiling, and fixing them would drag the
  // ceiling mismatch down into the wall part of the box. Free
  // boundary cells relax from their neighbours instead.
  const foreignAt = (filter, key, size) => {
    const seg = pts.filter(filter).sort((a, b) => a[key] - b[key]);
    return t => {
      if (!seg.length) return true;
      let best = seg[0], bd = Infinity;
      for (const q of seg) { const d = Math.abs(q[key] / size - t); if (d < bd) { bd = d; best = q; } }
      return best.foreign;
    };
  };
  const fTop = foreignAt(q => q.ny === -1, 'lx', dest.w);
  const fBottom = foreignAt(q => q.ny === 1, 'lx', dest.w);
  const fLeft = foreignAt(q => q.nx === -1, 'ly', dest.h);
  const fRight = foreignAt(q => q.nx === 1, 'ly', dest.h);
  const fixed = new Uint8Array(nx * ny);
  for (let gx = 0; gx < nx; gx++) {
    const u = gx / (nx - 1);
    if (!fTop(u)) fixed[gx] = 1;
    if (!fBottom(u)) fixed[(ny - 1) * nx + gx] = 1;
  }
  for (let gy = 0; gy < ny; gy++) {
    const v = gy / (ny - 1);
    if (!fLeft(v)) fixed[gy * nx] = 1;
    if (!fRight(v)) fixed[gy * nx + nx - 1] = 1;
  }
  for (let iter = 0; iter < 600; iter++)
    for (let gy = 0; gy < ny; gy++) for (let gx = 0; gx < nx; gx++) {
      if (fixed[gy * nx + gx]) continue;
      for (let ch = 0; ch < 3; ch++) {
        const i = (gy * nx + gx) * 3 + ch;
        let sum = 0, n = 0;
        if (gx > 0) { sum += grid[i - 3]; n++; }
        if (gx < nx - 1) { sum += grid[i + 3]; n++; }
        if (gy > 0) { sum += grid[i - nx * 3]; n++; }
        if (gy < ny - 1) { sum += grid[i + nx * 3]; n++; }
        grid[i] = sum / n;
      }
    }
  const featherOut = clampNum(Math.round(shortSide * 0.09), 8, 48);
  return { grid, nx, ny, featherOut, pts };
}

function evalCorrection(corr, u, v, out) {
  const gx = clampNum(u, 0, 1) * (corr.nx - 1);
  const gy = clampNum(v, 0, 1) * (corr.ny - 1);
  const x0 = Math.floor(gx), y0 = Math.floor(gy);
  const x1 = Math.min(corr.nx - 1, x0 + 1), y1 = Math.min(corr.ny - 1, y0 + 1);
  const fx = gx - x0, fy = gy - y0;
  for (let ch = 0; ch < 3; ch++) {
    const a = corr.grid[(y0 * corr.nx + x0) * 3 + ch];
    const b = corr.grid[(y0 * corr.nx + x1) * 3 + ch];
    const c = corr.grid[(y1 * corr.nx + x0) * 3 + ch];
    const d = corr.grid[(y1 * corr.nx + x1) * 3 + ch];
    out[ch] = clampNum((a * (1 - fx) + b * fx) * (1 - fy)
      + (c * (1 - fx) + d * fx) * fy, -120, 120);
  }
}

// Outward-paint factor for a pixel outside the box: 0 over foreign
// material (ceiling frame must not be painted over), 1 over wall or
// same-material shadow. Nearest perimeter sample by clamped local
// position, smoothed over neighbouring samples.
function outwardFactor(corr, dest, lx, ly) {
  const cx = clampNum(lx, 0, dest.w), cy = clampNum(ly, 0, dest.h);
  let best = null, bestD = Infinity;
  for (const q of corr.pts) {
    const d = (q.lx - cx) ** 2 + (q.ly - cy) ** 2;
    if (d < bestD) { bestD = d; best = q; }
  }
  return best && best.foreign ? 0 : 1;
}

// Paste source-box pixels into the element (dest) box. Both boxes may
// be tilted independently. Default (opaque): boundary-anchored
// correction + outward feather (0.2.75). opts.harmonize === 'plane'
// is the 0.2.74 plane path, kept for before/after measurement.
// opts.harmonize === false, or transparent either side: legacy blend.
// Chunked by rows with yields, progress and cancel, like inpaintAsync.
export async function clonePatchAsync(imageData, dest, source, width, height, opts = {}) {
  const { signal, onProgress } = opts;
  const feather = clampNum(
    opts.feather ?? Math.round(Math.min(dest.w, dest.h) * 0.05), 6, 40);
  const src = imageData.data;
  const out = new Uint8ClampedArray(src); // the one full copy
  const corr = (opts.harmonize === false || opts.harmonize === 'plane')
    ? null : boundaryCorrection(src, dest, source, width, height);
  const harm = corr ? null
    : (opts.harmonize === false ? null
      : harmonisationPlanes(src, dest, source, width, height));
  const expand = corr ? corr.featherOut : 0;
  const corners = [[-expand, -expand], [dest.w + expand, -expand],
    [dest.w + expand, dest.h + expand], [-expand, dest.h + expand]]
    .map(([x, y]) => fromBoxLocal(dest, { x, y }));
  const minX = Math.max(0, Math.floor(Math.min(...corners.map(c => c.x))));
  const maxX = Math.min(width - 1, Math.ceil(Math.max(...corners.map(c => c.x))));
  const minY = Math.max(0, Math.floor(Math.min(...corners.map(c => c.y))));
  const maxY = Math.min(height - 1, Math.ceil(Math.max(...corners.map(c => c.y))));
  const rows = Math.max(1, maxY - minY + 1);
  const px = [0, 0, 0, 0], destRgb = [0, 0, 0], sourceRgb = [0, 0, 0], corrRgb = [0, 0, 0];
  const chunkRows = Math.max(4, Math.floor(40000 / Math.max(1, maxX - minX + 1)));
  for (let y = minY; y <= maxY; y++) {
    if ((y - minY) % chunkRows === 0) {
      if (signal?.aborted) { const e = new Error('aborted'); e.name = 'AbortError'; throw e; }
      onProgress?.((y - minY) / rows);
      await new Promise(r => setTimeout(r, 0));
    }
    for (let x = minX; x <= maxX; x++) {
      const local = toBoxLocal(dest, { x: x + 0.5, y: y + 0.5 });
      const edge = Math.min(local.x, local.y, dest.w - local.x, dest.h - local.y);
      if (corr ? edge < -corr.featherOut
        : (local.x < 0 || local.x >= dest.w || local.y < 0 || local.y >= dest.h)) continue;
      const sLocal = { x: local.x / dest.w * source.w, y: local.y / dest.h * source.h };
      const sPoint = fromBoxLocal(source, sLocal);
      sample(src, width, height, sPoint.x - 0.5, sPoint.y - 0.5, px);
      const p = (y * width + x) * 4;
      if (corr) {
        evalCorrection(corr, local.x / dest.w, local.y / dest.h, corrRgb);
        // Inside: full corrected patch (boundary correction makes the
        // edge meet the wall; no element rim). Outside: dissolve over
        // the surrounding wall across the expanded blend zone.
        const w = edge >= 0 ? 1
          : smooth(1 + edge / corr.featherOut)
            * outwardFactor(corr, dest, local.x, local.y);
        if (w <= 0) continue;
        for (let ch = 0; ch < 3; ch++)
          out[p + ch] = Math.round(src[p + ch] * (1 - w) + (px[ch] + corrRgb[ch]) * w);
        out[p + 3] = Math.round(src[p + 3] * (1 - w) + px[3] * w);
      } else if (harm) {
        const u = local.x / dest.w, v = local.y / dest.h;
        evalPlane(harm.destPlane, u, v, destRgb);
        evalPlane(harm.sourcePlane, u, v, sourceRgb);
        const f = smooth(edge / feather);
        for (let ch = 0; ch < 3; ch++) {
          const corrected = px[ch] + clampNum(destRgb[ch] - sourceRgb[ch], -90, 90);
          out[p + ch] = Math.round(destRgb[ch] * (1 - f) + corrected * f);
        }
        out[p + 3] = Math.round(px[3]);
      } else {
        const weight = smooth((edge + feather * 2.5) / (feather * 2.8));
        if (weight <= 0) continue;
        for (let ch = 0; ch < 4; ch++)
          out[p + ch] = Math.round(src[p + ch] * (1 - weight) + px[ch] * weight);
      }
    }
  }
  onProgress?.(1);
  const result = typeof ImageData !== 'undefined'
    ? new ImageData(out, width, height)
    : { data: out, width, height };
  return result;
}

export { boxAngle };
