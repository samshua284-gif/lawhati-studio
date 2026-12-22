// Real print PDF (0.2.56): the page is the design's actual chosen
// size plus the configured bleed, rasterised at a true 300 DPI for
// small/medium sizes. Large boards are capped by a declared memory
// budget instead of pretending to be 300 DPI: the plan reports the
// effective DPI the file will really carry, and the preflight shows
// it before export. No misleading numbers.
import { savedFileName } from './projectName.js';

export const PRINT_TARGET_DPI = 300;
// ~20 megapixels: an A3 page at 300 DPI (17.4 MP) fits whole; a
// 300x100 cm sign would need 125 MP at 300 DPI, which would kill a
// weak phone, so it is capped and the lower DPI is announced.
export const PRINT_MAX_PIXELS = 20_000_000;
// 8192 is the common WebView/GPU texture dimension ceiling; a
// wider canvas can silently fail to rasterise on a weak phone.
export const PRINT_MAX_DIMENSION = 8192;
// One canvas of 2600x7692 (Hilal's 100x300 cm sign) is 20 MP =
// 80 MB of RGBA and over the ~16.7 MP canvas-area limit of many
// Android WebViews, so drawImage/toBlob failed on his phone
// (0.2.57 field report). The page is therefore rendered in
// horizontal strips and the strips are stacked as image
// XObjects in the PDF: the total pixels and the announced
// effective DPI stay exactly as planned, only the peak canvas
// memory drops by an order of magnitude.
// 0.7.7, Hilal «عد رسم الشريط بطيء»: every strip re-draws the
// stage slice and JPEG-encodes, so strip COUNT is the cost.
// Strips grow 2 MP -> 4 MP (16 MB RGBA peak, still far under
// the ~16.7 MP canvas-area ceiling): measured strip counts
// halve — 4472x4472 page 11 -> 6 strips, 2600x7692 sign
// 11 -> 6 — with identical pixels/DPI/quality. Cache behaviour
// unchanged (unchanged design at same size still skips drawing).
export const PRINT_STRIP_MAX_PIXELS = 4_000_000;
export const PRINT_LOSSLESS_MAX_PIXELS = 20_000_000; // 0.7.38: was 10MP; strips stay <=4MP so memory is unchanged

export function planPrintStrips(plan, maxStripPixels = PRINT_STRIP_MAX_PIXELS) {
  if (!plan) return [];
  const { pixelWidth, pixelHeight } = plan;
  const maxStripHeight = Math.max(1, Math.floor(maxStripPixels / pixelWidth));
  const count = Math.max(1, Math.ceil(pixelHeight / maxStripHeight));
  const stripHeight = Math.ceil(pixelHeight / count);
  const strips = [];
  for (let y = 0; y < pixelHeight; y += stripHeight) {
    strips.push({ y, height: Math.min(stripHeight, pixelHeight - y) });
  }
  return strips;
}


// 0.2.60, Hilal's choice: «المقاس يتبع نسبة المحرر تلقائيًا».
// The print trim size follows the CURRENT editor frame ratio
// (including its grown workspace, canvasWidth x canvasHeight),
// so the design is never stretched in the PDF: entering the
// width computes the height at the frame ratio and entering the
// height computes the width. Opening the print window anchors
// on the stored width and corrects a previous size that
// disagreed with the frame ratio (his 100x300 cm against a
// grown vertical frame stretched both photos lengthwise).
export function fitPrintSizeToFrame({ widthCm, heightCm, frameWidth, frameHeight, anchor = 'width' } = {}) {
  const ratio = Number(frameWidth) / Number(frameHeight);
  if (!Number.isFinite(ratio) || ratio <= 0) return null;
  const round2 = v => Math.round(v * 100) / 100;
  if (anchor === 'height') {
    const h = Number(heightCm);
    if (!Number.isFinite(h) || h <= 0) return null;
    return { widthCm: round2(h * ratio), heightCm: round2(h), ratio };
  }
  const w = Number(widthCm);
  if (!Number.isFinite(w) || w <= 0) return null;
  return { widthCm: round2(w), heightCm: round2(w / ratio), ratio };
}

const CM_PER_INCH = 2.54;
export const cmToPoints = cm => (Number(cm) / CM_PER_INCH) * 72;

export function planPrintPdf({
  widthCm, heightCm, bleedMm = 0,
  targetDpi = PRINT_TARGET_DPI,
  maxPixels = PRINT_MAX_PIXELS,
  maxDimension = PRINT_MAX_DIMENSION,
} = {}) {
  const trimWidthCm = Number(widthCm);
  const trimHeightCm = Number(heightCm);
  const bleed = Math.max(0, Number(bleedMm) || 0);
  if (!Number.isFinite(trimWidthCm) || !Number.isFinite(trimHeightCm)
      || trimWidthCm <= 0 || trimHeightCm <= 0
      || trimWidthCm > 2000 || trimHeightCm > 2000 || bleed > 100) {
    return null;
  }
  const pageWidthCm = trimWidthCm + (bleed * 2) / 10;
  const pageHeightCm = trimHeightCm + (bleed * 2) / 10;
  const wantedW = (pageWidthCm / CM_PER_INCH) * targetDpi;
  const wantedH = (pageHeightCm / CM_PER_INCH) * targetDpi;
  let scale = 1;
  if (wantedW * wantedH > maxPixels) scale = Math.sqrt(maxPixels / (wantedW * wantedH));
  scale = Math.min(scale, maxDimension / wantedW, maxDimension / wantedH, 1);
  // Ceil so an uncapped page really reaches the target DPI instead
  // of landing a fraction below it; then trim back under the cap.
  let pixelWidth = Math.max(1, Math.ceil(wantedW * scale));
  let pixelHeight = Math.max(1, Math.ceil(wantedH * scale));
  while (pixelWidth * pixelHeight > maxPixels) {
    if (pixelWidth >= pixelHeight) pixelWidth--; else pixelHeight--;
  }
  // Effective DPI is measured from the pixels actually written over
  // the actual page size, rounded down so it never overstates.
  const effectiveDpi = Math.floor(Math.min(
    pixelWidth / (pageWidthCm / CM_PER_INCH),
    pixelHeight / (pageHeightCm / CM_PER_INCH),
  ));
  const bleedPt = cmToPoints(bleed / 10);
  const pageWidthPt = cmToPoints(pageWidthCm);
  const pageHeightPt = cmToPoints(pageHeightCm);
  return {
    trimWidthCm, trimHeightCm, bleedMm: bleed,
    pageWidthCm, pageHeightCm,
    targetDpi, effectiveDpi,
    capped: scale < 1,
    pixelWidth, pixelHeight,
    maxPixels,
    mediaBox: [0, 0, pageWidthPt, pageHeightPt],
    bleedBox: [0, 0, pageWidthPt, pageHeightPt],
    trimBox: [bleedPt, bleedPt, pageWidthPt - bleedPt, pageHeightPt - bleedPt],
  };
}

export function printPdfFileName(name, orientation, field) {
  return savedFileName(name, field, orientation, 'pdf');
}

const fmt = n => {
  const v = Math.round(Number(n) * 100) / 100;
  return Object.is(v, -0) ? '0' : String(v);
};
const box = b => '[' + b.map(fmt).join(' ') + ']';

function utf16Hex(text) {
  let hex = 'FEFF';
  for (let i = 0; i < text.length; i++) {
    hex += text.charCodeAt(i).toString(16).padStart(4, '0').toUpperCase();
  }
  return '<' + hex + '>';
}

// Minimal, dependency-free PDF 1.4 writer: one page at the actual
// physical size, the rendered design as JPEG image strips stacked
// to cover the bleed page exactly, TrimBox/BleedBox set for the
// print shop, and crop marks in the bleed area when bleed is on.
// strips: [{ jpegBytes, y, height }] in page pixels from the top,
// as planned by planPrintStrips. A single jpegBytes is one strip.
// 0.7.37, Hilal «استعملي كل الحلول مره واحده»: a strip may carry
// flateBytes instead — lossless zlib RGB rows with a PNG Sub
// predictor byte per row (DecodeParms Predictor 15). Gradient
// designs up to PRINT_LOSSLESS_MAX_PIXELS save losslessly so
// JPEG step edges never return to the dithered gradient; larger
// designs keep JPEG (q99 for gradients, in App.jsx).
export function buildPrintPdfParts({ jpegBytes, strips, plan, title = '' } = {}) {
  const parts = strips?.length ? strips
    : (jpegBytes?.length ? [{ jpegBytes, y: 0, height: plan?.pixelHeight }] : null);
  if (!plan || !parts?.length || parts.some(s => !s.jpegBytes?.length && !s.flateBytes?.length)) {
    throw new Error('print pdf needs a plan and image bytes');
  }
  const { mediaBox, bleedBox, trimBox, pixelWidth, pixelHeight } = plan;
  const pageW = mediaBox[2], pageH = mediaBox[3];
  let content = '';
  parts.forEach((strip, i) => {
    // PDF origin is bottom-left; strip y is measured from the top.
    const hPt = pageH * strip.height / pixelHeight;
    const yPt = pageH * (1 - (strip.y + strip.height) / pixelHeight);
    content += 'q ' + fmt(pageW) + ' 0 0 ' + fmt(hPt) + ' 0 ' + fmt(yPt) + ' cm /Im' + i + ' Do Q\n';
  });
  if (plan.bleedMm > 0) {
    const [x0, y0, x1, y1] = trimBox;
    const gap = Math.min(4, (x0 || 4) / 3);
    const len = Math.max(2, Math.min(x0, y0) - gap - 1);
    const seg = (a, b, c, d) => fmt(a) + ' ' + fmt(b) + ' m ' + fmt(c) + ' ' + fmt(d) + ' l ';
    content += '0.25 w 0 G '
      + seg(x0 - gap - len, y0, x0 - gap, y0) + seg(x0, y0 - gap - len, x0, y0 - gap)
      + seg(x1 + gap, y0, x1 + gap + len, y0) + seg(x1, y0 - gap - len, x1, y0 - gap)
      + seg(x0 - gap - len, y1, x0 - gap, y1) + seg(x0, y1 + gap, x0, y1 + gap + len)
      + seg(x1 + gap, y1, x1 + gap + len, y1) + seg(x1, y1 + gap, x1, y1 + gap + len)
      + 'S\n';
  }
  const enc = new TextEncoder();
  const objects = [];
  const addObject = (body, stream) => { objects.push({ body, stream }); return objects.length; };
  addObject('<< /Type /Catalog /Pages 2 0 R >>');
  addObject('<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  const xobjects = parts.map((_, i) => '/Im' + i + ' ' + (5 + i) + ' 0 R').join(' ');
  addObject('<< /Type /Page /Parent 2 0 R /MediaBox ' + box(mediaBox)
    + ' /BleedBox ' + box(bleedBox) + ' /TrimBox ' + box(trimBox)
    + ' /Resources << /XObject << ' + xobjects + ' >> >> /Contents 4 0 R >>');
  addObject('<< /Length ' + enc.encode(content).length + ' >>', enc.encode(content));
  for (const strip of parts) {
    if (strip.flateBytes?.length) {
      addObject('<< /Type /XObject /Subtype /Image /Width ' + pixelWidth
        + ' /Height ' + strip.height + ' /ColorSpace /DeviceRGB /BitsPerComponent 8'
        + ' /Filter /FlateDecode /DecodeParms << /Predictor 15 /Colors 3'
        + ' /BitsPerComponent 8 /Columns ' + pixelWidth + ' >>'
        + ' /Length ' + strip.flateBytes.length + ' >>', strip.flateBytes);
    } else {
      addObject('<< /Type /XObject /Subtype /Image /Width ' + pixelWidth
        + ' /Height ' + strip.height + ' /ColorSpace /DeviceRGB /BitsPerComponent 8'
        + ' /Filter /DCTDecode /Length ' + strip.jpegBytes.length + ' >>', strip.jpegBytes);
    }
  }
  const infoObject = addObject('<< /Title ' + utf16Hex(String(title || 'Lawhati print'))
    + ' /Producer (Lawhati Studio) >>');

  const chunks = [];
  let offset = 0;
  const push = bytes => { chunks.push(bytes); offset += bytes.length; };
  push(enc.encode('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n'));
  const offsets = [0];
  objects.forEach((obj, i) => {
    offsets.push(offset);
    push(enc.encode((i + 1) + ' 0 obj\n' + obj.body + '\n'));
    if (obj.stream) {
      push(enc.encode('stream\n'));
      push(obj.stream);
      push(enc.encode('\nendstream\n'));
    }
    push(enc.encode('endobj\n'));
  });
  const xrefAt = offset;
  let xref = 'xref\n0 ' + (objects.length + 1) + '\n0000000000 65535 f \n';
  for (let i = 1; i <= objects.length; i++) {
    xref += String(offsets[i]).padStart(10, '0') + ' 00000 n \n';
  }
  xref += 'trailer\n<< /Size ' + (objects.length + 1) + ' /Root 1 0 R /Info ' + infoObject + ' 0 R >>\n'
    + 'startxref\n' + xrefAt + '\n%%EOF\n';
  push(enc.encode(xref));
  // Return the chunks themselves: the caller hands them to Blob as
  // parts, so no second full-size copy of the PDF is built beside
  // the retained strip JPEGs on a weak phone (0.2.59).
  return chunks;
}

export function buildPrintPdf(options = {}) {
  const chunks = buildPrintPdfParts(options);
  const out = new Uint8Array(chunks.reduce((a, c) => a + c.length, 0));
  let at = 0;
  for (const chunk of chunks) { out.set(chunk, at); at += chunk.length; }
  return out;
}
