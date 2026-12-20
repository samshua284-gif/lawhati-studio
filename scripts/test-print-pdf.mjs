// Real print PDF (0.2.56): actual chosen size + configured bleed,
// true 300 DPI for small/medium, declared memory cap with honest
// effective DPI for large boards, saved to Downloads under the
// project name. Dimensions, DPI and name are proven here.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  planPrintPdf, buildPrintPdf, printPdfFileName, cmToPoints,
  PRINT_MAX_PIXELS,
} from '../src/editor/printPdf.js';
import { saveBlobToDownloads } from '../src/editor/downloadSave.js';

const near = (a, b, tol = 0.6) => Math.abs(a - b) <= tol;

// A4 with 3mm bleed: page 21.6 x 30.3 cm, true 300 DPI, uncapped.
const a4 = planPrintPdf({ widthCm: 21, heightCm: 29.7, bleedMm: 3 });
assert.ok(near(a4.pageWidthCm, 21.6, 0.001) && near(a4.pageHeightCm, 30.3, 0.001));
assert.equal(a4.capped, false);
assert.ok(a4.effectiveDpi >= 299 && a4.effectiveDpi <= 300, `A4 dpi ${a4.effectiveDpi}`);
assert.ok(near(a4.pixelWidth, 21.6 / 2.54 * 300, 1));
assert.ok(near(a4.pixelHeight, 30.3 / 2.54 * 300, 1));
assert.ok(near(a4.mediaBox[2], cmToPoints(21.6), 0.01));
assert.ok(near(a4.trimBox[0], cmToPoints(0.3), 0.01));
assert.ok(near(a4.trimBox[2] - a4.trimBox[0], cmToPoints(21), 0.01));
assert.ok(near(a4.trimBox[3] - a4.trimBox[1], cmToPoints(29.7), 0.01));

// Business card 9x5, no bleed: exact size, 300 DPI.
const card = planPrintPdf({ widthCm: 9, heightCm: 5, bleedMm: 0 });
assert.equal(card.effectiveDpi, 300);
assert.deepEqual(card.trimBox, card.mediaBox);

// Hilal's 300x100 cm sign with 10mm bleed: page size stays actual,
// pixels respect the memory cap, effective DPI is honestly below 300.
const sign = planPrintPdf({ widthCm: 300, heightCm: 100, bleedMm: 10 });
assert.ok(near(sign.pageWidthCm, 302, 0.001) && near(sign.pageHeightCm, 102, 0.001));
assert.equal(sign.capped, true);
assert.ok(sign.pixelWidth * sign.pixelHeight <= PRINT_MAX_PIXELS,
  `sign pixels ${sign.pixelWidth}x${sign.pixelHeight} over cap`);
assert.ok(sign.effectiveDpi < 300 && sign.effectiveDpi >= 50, `sign dpi ${sign.effectiveDpi}`);
// Effective DPI never overstates the written pixels.
assert.ok(sign.pixelWidth / (sign.pageWidthCm / 2.54) >= sign.effectiveDpi);
assert.ok(sign.pixelHeight / (sign.pageHeightCm / 2.54) >= sign.effectiveDpi);

// Invalid sizes are refused, not guessed.
assert.equal(planPrintPdf({ widthCm: 0, heightCm: 10 }), null);
assert.equal(planPrintPdf({ widthCm: 10, heightCm: -5 }), null);
assert.equal(planPrintPdf({ widthCm: 5000, heightCm: 10 }), null);
assert.equal(planPrintPdf({ widthCm: 10, heightCm: 10, bleedMm: 200 }), null);

// The PDF bytes carry the actual page size, trim/bleed boxes and
// the planned image dimensions.
const fakeJpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 0xff, 0xd9]);
const pdf = buildPrintPdf({ jpegBytes: fakeJpeg, plan: a4, title: 'لافتة محل النور' });
const text = Buffer.from(pdf).toString('latin1');
assert.ok(text.startsWith('%PDF-1.4'));
assert.ok(text.trimEnd().endsWith('%%EOF'));
const media = /\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/.exec(text);
assert.ok(media, 'MediaBox present');
assert.ok(near(Number(media[1]), cmToPoints(21.6), 0.05), `page width pt ${media[1]}`);
assert.ok(near(Number(media[2]), cmToPoints(30.3), 0.05), `page height pt ${media[2]}`);
assert.ok(text.includes('/TrimBox [') && text.includes('/BleedBox ['));
assert.ok(text.includes(`/Width ${a4.pixelWidth}`) && text.includes(`/Height ${a4.pixelHeight}`));
assert.ok(text.includes('/Filter /DCTDecode'));
// xref offsets point at their objects.
const xrefAt = Number(/startxref\n(\d+)/.exec(text)[1]);
assert.ok(text.slice(xrefAt).startsWith('xref'));
for (const m of text.matchAll(/^(\d{10}) 00000 n $/gm)) {
  const at = Number(m[1]);
  assert.ok(/^\d+ 0 obj/.test(text.slice(at, at + 12)), `xref offset ${at}`);
}

// File name: project name + orientation, Arabic literal, .pdf.
assert.equal(printPdfFileName('لافتة محل النور', 'vertical'), 'لافتة محل النور - عمودي.pdf');
assert.equal(printPdfFileName('لافتة محل النور - عمودي', 'horizontal'), 'لافتة محل النور - أفقي.pdf');
assert.equal(printPdfFileName('', 'horizontal'), 'lawhati-project - أفقي.pdf');

// It reaches Downloads through the native plugin under that name.
let pluginCall = null;
const saved = await saveBlobToDownloads({
  blob: new Blob([pdf], { type: 'application/pdf' }),
  name: printPdfFileName('لافتة محل النور', 'vertical'),
  isNative: true,
  plugin: { saveFile: async opts => { pluginCall = opts; return { uri: 'content://x/1', fileName: opts.fileName, relativePath: 'Download' }; } },
  fallbackDownload: () => { throw new Error('fallback must not run on native'); },
});
assert.equal(saved.fileName, 'لافتة محل النور - عمودي.pdf');
assert.equal(pluginCall.mimeType, 'application/pdf');
assert.ok(Buffer.from(pluginCall.base64, 'base64').subarray(0, 4).toString() === '%PDF');

// App wiring: preflight announces actual size/DPI before export, the
// PDF button saves a file (no print window), spec shows actuals.
const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
assert.ok(app.includes('planPrintPdf({widthCm:effectiveWidthCm'));
assert.ok(app.includes('printPlan.effectiveDpi') && app.includes('printPlan.capped'));
assert.ok(app.includes('buildPrintPdf({jpegBytes'));
assert.ok(app.includes('printPdfFileName(projectName,boardOrientation(print))'));
assert.ok(!app.includes('win.print()'), 'no browser print window for the PDF');
assert.ok(app.includes('دقة PDF الفعلية') && app.includes('بكسل PDF الفعلي'));

console.log(`print pdf ok: A4 ${a4.pixelWidth}x${a4.pixelHeight}@${a4.effectiveDpi}dpi, sign capped ${sign.pixelWidth}x${sign.pixelHeight}@${sign.effectiveDpi}dpi`);
