// Clone-patch element removal (Hilal's own idea, 2026-12-20:
// «لماذا لانقص بقعة الجدار ونلصقها مكان المكيف»): the user boxes the
// element, then boxes a clean patch of the real background, and the app
// pastes that real texture over the element with feathered edges.
// Automatic fill left a ghost on the tilted air-conditioner photo
// through 0.2.72; real wall pixels cannot reflect a ceiling mural.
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

// Paste source-box pixels into the element (dest) box. Both boxes may
// be tilted independently: each dest pixel maps through dest-local
// coordinates, scaled to source-local coordinates, then to the image.
// Harmonised paste (default, opaque): patch colour is shifted by the
// dest-minus-source plane difference so a brighter/darker clean patch
// matches the wall around the element, and texture fades in from the
// dest plane colour over a feather of ~5% of the short side, so no
// hard rectangle edge and no element rim can appear. Legacy paste
// (opts.harmonize === false, or transparent either side): the 0.2.73
// blend toward the original pixels, alpha included.
// Pixels outside the dest box are byte-identical to the input.
// Chunked by rows with yields, progress and cancel, like inpaintAsync.
export async function clonePatchAsync(imageData, dest, source, width, height, opts = {}) {
  const { signal, onProgress } = opts;
  const feather = clampNum(
    opts.feather ?? Math.round(Math.min(dest.w, dest.h) * 0.05), 6, 40);
  const src = imageData.data;
  const out = new Uint8ClampedArray(src); // the one full copy
  const harm = opts.harmonize === false
    ? null : harmonisationPlanes(src, dest, source, width, height);
  const corners = [[0, 0], [dest.w, 0], [dest.w, dest.h], [0, dest.h]]
    .map(([x, y]) => fromBoxLocal(dest, { x, y }));
  const minX = Math.max(0, Math.floor(Math.min(...corners.map(c => c.x))));
  const maxX = Math.min(width - 1, Math.ceil(Math.max(...corners.map(c => c.x))));
  const minY = Math.max(0, Math.floor(Math.min(...corners.map(c => c.y))));
  const maxY = Math.min(height - 1, Math.ceil(Math.max(...corners.map(c => c.y))));
  const rows = Math.max(1, maxY - minY + 1);
  const px = [0, 0, 0, 0], destRgb = [0, 0, 0], sourceRgb = [0, 0, 0];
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
      const sLocal = { x: local.x / dest.w * source.w, y: local.y / dest.h * source.h };
      const sPoint = fromBoxLocal(source, sLocal);
      sample(src, width, height, sPoint.x - 0.5, sPoint.y - 0.5, px);
      const p = (y * width + x) * 4;
      if (harm) {
        const u = local.x / dest.w, v = local.y / dest.h;
        evalPlane(harm.destPlane, u, v, destRgb);
        evalPlane(harm.sourcePlane, u, v, sourceRgb);
        // Texture fades in from the surrounding colour at the border:
        // full patch texture `feather` pixels inside, no hard edge,
        // and the element itself never shows through as a rim.
        const f = smooth(edge / feather);
        for (let ch = 0; ch < 3; ch++) {
          const corrected = px[ch] + clampNum(destRgb[ch] - sourceRgb[ch], -90, 90);
          out[p + ch] = Math.round(destRgb[ch] * (1 - f) + corrected * f);
        }
        out[p + 3] = Math.round(px[3]);
      } else {
        // Legacy blend: weight is already high at the border itself,
        // so feathering softens the join without an element rim.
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
