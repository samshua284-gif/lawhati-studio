// On-device image enhancement: free, offline, no server and no API key.
// Tone correction (auto levels / white balance / saturation) plus an
// unsharp mask, all on raw RGBA pixels so it can be unit-tested in Node.

const clamp = (v, lo = 0, hi = 255) => (v < lo ? lo : v > hi ? hi : v);
const yieldToUi = () => new Promise((r) => setTimeout(r, 0));

export function computeStats(data) {
  const hist = new Uint32Array(256);
  let rSum = 0, gSum = 0, bSum = 0, count = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 16) continue; // ignore (near-)transparent pixels
    const r = data[i], g = data[i + 1], b = data[i + 2];
    hist[Math.round(0.2126 * r + 0.7152 * g + 0.0722 * b)]++;
    rSum += r; gSum += g; bSum += b; count++;
  }
  if (!count) return { low: 0, high: 255, mean: 128, gains: [1, 1, 1] };
  const at = (frac) => {
    const target = count * frac;
    let seen = 0;
    for (let v = 0; v < 256; v++) { seen += hist[v]; if (seen >= target) return v; }
    return 255;
  };
  const means = [rSum / count, gSum / count, bSum / count];
  const gray = (means[0] + means[1] + means[2]) / 3;
  // Mild gray-world white balance, clamped so strongly coloured
  // designs (signs, logos) are not washed out.
  const gains = means.map((m) => clamp(gray / Math.max(1, m), 0.92, 1.08));
  return { low: at(0.01), high: at(0.99), mean: gray, gains };
}

async function applyTone(data, width, height, auto) {
  const stats = computeStats(data);
  // Blend the percentile stretch in partially; full stretch can clip
  // deliberate dark/light design backgrounds.
  const low = auto ? stats.low * 0.75 : 0;
  const high = auto ? 255 - (255 - stats.high) * 0.75 : 255;
  const stretch = 255 / Math.max(1, high - low);
  const contrast = auto ? 1.04 : 1.06;
  const saturation = auto ? 1.1 : 1.05;
  const gamma = auto ? clamp(Math.pow(0.5 / Math.max(0.05, stats.mean / 255), 0.18), 0.9, 1.12) : 1;
  const gains = auto ? stats.gains : [1, 1, 1];
  const lut = new Uint8ClampedArray(256);
  for (let v = 0; v < 256; v++) {
    let x = clamp((v - low) * stretch);
    x = clamp((x - 128) * contrast + 128);
    lut[v] = clamp(255 * Math.pow(x / 255, 1 / gamma));
  }
  const rowBytes = width * 4;
  for (let y = 0; y < height; y++) {
    const end = (y + 1) * rowBytes;
    for (let i = y * rowBytes; i < end; i += 4) {
      if (data[i + 3] === 0) continue;
      let r = lut[clamp(Math.round(data[i] * gains[0]))];
      let g = lut[clamp(Math.round(data[i + 1] * gains[1]))];
      let b = lut[clamp(Math.round(data[i + 2] * gains[2]))];
      const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      data[i] = clamp(lum + (r - lum) * saturation);
      data[i + 1] = clamp(lum + (g - lum) * saturation);
      data[i + 2] = clamp(lum + (b - lum) * saturation);
    }
    if (y % 256 === 255) await yieldToUi();
  }
  return stats;
}

// Separable box blur on premultiplied RGBA, so transparent logo edges
// do not bleed black into the sharpened result.
async function boxBlurPremultiplied(data, width, height, radius) {
  const tmp = new Uint8ClampedArray(data.length);
  const out = new Uint8ClampedArray(data.length);
  const win = radius * 2 + 1;
  for (let y = 0; y < height; y++) {
    const row = y * width * 4;
    const sums = [0, 0, 0, 0];
    for (let x = -radius; x <= radius; x++) {
      const i = row + clamp(x, 0, width - 1) * 4, a = data[i + 3] / 255;
      sums[0] += data[i] * a; sums[1] += data[i + 1] * a; sums[2] += data[i + 2] * a; sums[3] += data[i + 3];
    }
    for (let x = 0; x < width; x++) {
      const o = row + x * 4;
      tmp[o] = sums[0] / win; tmp[o + 1] = sums[1] / win; tmp[o + 2] = sums[2] / win; tmp[o + 3] = sums[3] / win;
      const iOut = row + clamp(x - radius, 0, width - 1) * 4, aOut = data[iOut + 3] / 255;
      const iIn = row + clamp(x + radius + 1, 0, width - 1) * 4, aIn = data[iIn + 3] / 255;
      sums[0] += data[iIn] * aIn - data[iOut] * aOut;
      sums[1] += data[iIn + 1] * aIn - data[iOut + 1] * aOut;
      sums[2] += data[iIn + 2] * aIn - data[iOut + 2] * aOut;
      sums[3] += data[iIn + 3] - data[iOut + 3];
    }
    if (y % 256 === 255) await yieldToUi();
  }
  for (let x = 0; x < width; x++) {
    const sums = [0, 0, 0, 0];
    for (let y = -radius; y <= radius; y++) {
      const i = (clamp(y, 0, height - 1) * width + x) * 4;
      sums[0] += tmp[i]; sums[1] += tmp[i + 1]; sums[2] += tmp[i + 2]; sums[3] += tmp[i + 3];
    }
    for (let y = 0; y < height; y++) {
      const o = (y * width + x) * 4;
      out[o] = sums[0] / win; out[o + 1] = sums[1] / win; out[o + 2] = sums[2] / win; out[o + 3] = sums[3] / win;
      const iOut = (clamp(y - radius, 0, height - 1) * width + x) * 4;
      const iIn = (clamp(y + radius + 1, 0, height - 1) * width + x) * 4;
      sums[0] += tmp[iIn] - tmp[iOut];
      sums[1] += tmp[iIn + 1] - tmp[iOut + 1];
      sums[2] += tmp[iIn + 2] - tmp[iOut + 2];
      sums[3] += tmp[iIn + 3] - tmp[iOut + 3];
    }
    if (x % 512 === 511) await yieldToUi();
  }
  return out;
}

async function unsharp(data, width, height, amount, radius = 2) {
  if (amount <= 0 || width < 3 || height < 3) return;
  const blurred = await boxBlurPremultiplied(data, width, height, radius);
  const rowBytes = width * 4;
  for (let y = 0; y < height; y++) {
    const end = (y + 1) * rowBytes;
    for (let i = y * rowBytes; i < end; i += 4) {
      const a = data[i + 3];
      if (a === 0) continue;
      const af = a / 255;
      for (let c = 0; c < 3; c++) {
        const premult = data[i + c] * af;
        const diff = premult - blurred[i + c];
        // Small threshold: do not amplify flat-area noise/JPEG artefacts.
        if (Math.abs(diff) > 2) data[i + c] = clamp((premult + diff * amount) / af);
      }
    }
    if (y % 256 === 255) await yieldToUi();
  }
}

// Mutates `data` (RGBA, length width*height*4) in place.
export async function enhancePixels(data, width, height, { auto = false, tone = true, sharpen = 0.55 } = {}) {
  if (tone) await applyTone(data, width, height, auto);
  await unsharp(data, width, height, sharpen);
  return data;
}

// Target size for a scale factor, capped at 4MP so a weak phone does not run
// out of memory (8MP plus blur buffers and a PNG data-URL crashed the WebView
// to a black screen on Hilal's phone).
export function targetSize(srcW, srcH, factor, maxPixels = 4000000) {
  let width = Math.max(1, Math.round(srcW * factor));
  let height = Math.max(1, Math.round(srcH * factor));
  let capped = false;
  if (width * height > maxPixels) {
    const s = Math.sqrt(maxPixels / (width * height));
    width = Math.max(1, Math.floor(width * s));
    height = Math.max(1, Math.floor(height * s));
    capped = true;
  }
  return { width, height, capped };
}


// Blend the AI reconstruction with a high-quality enlargement of the source.
// This tempers invented skin/eye texture while retaining most AI detail.
export function blendWithNaturalBase(enhanced, sourceBase, width, height, modelWeight = 0.68) {
  const expected = width * height * 4;
  if (!(enhanced instanceof Uint8ClampedArray) || enhanced.length !== expected ||
      !sourceBase || sourceBase.length !== expected) {
    throw new Error('Invalid image buffers for natural-detail blending');
  }
  const weight = Math.max(0, Math.min(1, Number(modelWeight)));
  const sourceWeight = 1 - weight;
  for (let i = 0; i < expected; i += 4) {
    if (sourceBase[i + 3] === 0) {
      enhanced[i] = enhanced[i + 1] = enhanced[i + 2] = 0;
      enhanced[i + 3] = 0;
      continue;
    }
    enhanced[i] = Math.round(enhanced[i] * weight + sourceBase[i] * sourceWeight);
    enhanced[i + 1] = Math.round(enhanced[i + 1] * weight + sourceBase[i + 1] * sourceWeight);
    enhanced[i + 2] = Math.round(enhanced[i + 2] * weight + sourceBase[i + 2] * sourceWeight);
    enhanced[i + 3] = sourceBase[i + 3];
  }
  return enhanced;
}
