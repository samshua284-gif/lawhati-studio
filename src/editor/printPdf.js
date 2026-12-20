// Real print PDF (0.2.56): the page is the design's actual chosen
// size plus the configured bleed, rasterised at a true 300 DPI for
// small/medium sizes. Large boards are capped by a declared memory
// budget instead of pretending to be 300 DPI: the plan reports the
// effective DPI the file will really carry, and the preflight shows
// it before export. No misleading numbers.
import { baseProjectName, orientationLabel, DEFAULT_PROJECT_FILE_BASE } from './projectName.js';

export const PRINT_TARGET_DPI = 300;
// ~20 megapixels: an A3 page at 300 DPI (17.4 MP) fits whole; a
// 300x100 cm sign would need 125 MP at 300 DPI, which would kill a
// weak phone, so it is capped and the lower DPI is announced.
export const PRINT_MAX_PIXELS = 20_000_000;
export const PRINT_MAX_DIMENSION = 12000;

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

export function printPdfFileName(name, orientation) {
  const base = baseProjectName(name) || DEFAULT_PROJECT_FILE_BASE;
  return base + ' - ' + orientationLabel(orientation) + '.pdf';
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
// physical size, the rendered design as a JPEG image covering the
// bleed page, TrimBox/BleedBox set for the print shop, and crop
// marks in the bleed area when bleed is on.
export function buildPrintPdf({ jpegBytes, plan, title = '' } = {}) {
  if (!plan || !jpegBytes?.length) throw new Error('print pdf needs a plan and image bytes');
  const { mediaBox, bleedBox, trimBox, pixelWidth, pixelHeight } = plan;
  const pageW = mediaBox[2], pageH = mediaBox[3];
  let content = 'q ' + fmt(pageW) + ' 0 0 ' + fmt(pageH) + ' 0 0 cm /Im0 Do Q\n';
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
  addObject('<< /Type /Page /Parent 2 0 R /MediaBox ' + box(mediaBox)
    + ' /BleedBox ' + box(bleedBox) + ' /TrimBox ' + box(trimBox)
    + ' /Resources << /XObject << /Im0 5 0 R >> >> /Contents 4 0 R >>');
  addObject('<< /Length ' + enc.encode(content).length + ' >>', enc.encode(content));
  addObject('<< /Type /XObject /Subtype /Image /Width ' + pixelWidth
    + ' /Height ' + pixelHeight + ' /ColorSpace /DeviceRGB /BitsPerComponent 8'
    + ' /Filter /DCTDecode /Length ' + jpegBytes.length + ' >>', jpegBytes);
  addObject('<< /Title ' + utf16Hex(String(title || 'Lawhati print'))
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
  xref += 'trailer\n<< /Size ' + (objects.length + 1) + ' /Root 1 0 R /Info 6 0 R >>\n'
    + 'startxref\n' + xrefAt + '\n%%EOF\n';
  push(enc.encode(xref));
  const out = new Uint8Array(offset);
  let at = 0;
  for (const chunk of chunks) { out.set(chunk, at); at += chunk.length; }
  return out;
}
