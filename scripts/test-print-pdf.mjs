// Real print PDF (0.2.56, dimensions fixed 0.2.57): actual chosen size + configured bleed,
// true 300 DPI for small/medium, declared memory cap with honest
// effective DPI for large boards, saved to Downloads under the
// project name. Dimensions, DPI and name are proven here.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  planPrintPdf, buildPrintPdf, printPdfFileName, cmToPoints, planPrintStrips, fitPrintSizeToFrame,
  PRINT_MAX_PIXELS, PRINT_STRIP_MAX_PIXELS, PRINT_MAX_DIMENSION,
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

// Hilal's exact field case (0.2.56 screenshots): signs, Flex,
// 100x300 cm VERTICAL, 300 DPI, 10mm bleed. The modal showed
// 11185x1788 px at 23 DPI because editor frame growth leaked into
// the plan. The page must be the chosen size + bleed literally:
// 102x302 cm, capped pixels in the same ratio, ~64 effective DPI.
const signV = planPrintPdf({ widthCm: 100, heightCm: 300, bleedMm: 10 });
assert.equal(signV.trimWidthCm, 100);
assert.equal(signV.trimHeightCm, 300);
assert.ok(near(signV.pageWidthCm, 102, 0.001) && near(signV.pageHeightCm, 302, 0.001),
  `vertical page ${signV.pageWidthCm}x${signV.pageHeightCm} cm`);
assert.equal(signV.pixelWidth, 2600, `vertical pixel width ${signV.pixelWidth}`);
assert.equal(signV.pixelHeight, 7692, `vertical pixel height ${signV.pixelHeight}`);
assert.ok(near(signV.pixelHeight / signV.pixelWidth, 302 / 102, 0.005),
  'vertical pixel ratio matches 102x302 page ratio');
assert.equal(signV.effectiveDpi, 64, `vertical dpi ${signV.effectiveDpi}`);
assert.equal(signV.capped, true);
assert.ok(signV.pixelWidth * signV.pixelHeight <= PRINT_MAX_PIXELS);
assert.ok(near(signV.mediaBox[2], cmToPoints(102), 0.01));
assert.ok(near(signV.mediaBox[3], cmToPoints(302), 0.01));
assert.ok(near(signV.trimBox[2] - signV.trimBox[0], cmToPoints(100), 0.01));
assert.ok(near(signV.trimBox[3] - signV.trimBox[1], cmToPoints(300), 0.01));

// The same sign HORIZONTAL, 300x100 cm, 10mm bleed: exact transpose.
const sign = planPrintPdf({ widthCm: 300, heightCm: 100, bleedMm: 10 });
assert.equal(sign.trimWidthCm, 300);
assert.equal(sign.trimHeightCm, 100);
assert.ok(near(sign.pageWidthCm, 302, 0.001) && near(sign.pageHeightCm, 102, 0.001));
assert.equal(sign.pixelWidth, 7692, `horizontal pixel width ${sign.pixelWidth}`);
assert.equal(sign.pixelHeight, 2600, `horizontal pixel height ${sign.pixelHeight}`);
assert.ok(near(sign.pixelWidth / sign.pixelHeight, 302 / 102, 0.005),
  'horizontal pixel ratio matches 302x102 page ratio');
assert.equal(sign.effectiveDpi, 64, `horizontal dpi ${sign.effectiveDpi}`);
assert.equal(sign.capped, true);
assert.ok(sign.pixelWidth * sign.pixelHeight <= PRINT_MAX_PIXELS,
  `sign pixels ${sign.pixelWidth}x${sign.pixelHeight} over cap`);
// Effective DPI never overstates the written pixels.
assert.ok(sign.pixelWidth / (sign.pageWidthCm / 2.54) >= sign.effectiveDpi);
assert.ok(sign.pixelHeight / (sign.pageHeightCm / 2.54) >= sign.effectiveDpi);
assert.ok(signV.pixelWidth / (signV.pageWidthCm / 2.54) >= signV.effectiveDpi);
assert.ok(signV.pixelHeight / (signV.pageHeightCm / 2.54) >= signV.effectiveDpi);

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
assert.ok(app.includes('planPrintPdf({widthCm:printSize.widthCm,heightCm:printSize.heightCm'),
  'PDF plan uses the frame-fitted print size (0.2.60)');
assert.ok(!app.includes('planPrintPdf({widthCm:effectiveWidthCm'),
  'grown-frame absolute size must not drive the PDF plan');
assert.ok(app.includes('printPlan.effectiveDpi') && app.includes('printPlan.capped'));
assert.ok(app.includes('buildPrintPdfParts({strips'), 'PDF built from rendered strips as Blob parts, no full-size copy');
assert.ok(app.includes('planPrintStrips(plan)'), 'export renders strip by strip');
assert.ok(!app.includes('canvas.height=plan.pixelHeight'), 'no single full-page canvas');
assert.ok(app.includes('تعذر إنشاء ملف PDF عند مرحلة'), 'error names the failing stage');
// 0.2.59 field reports: all 11 strips completed, then saving failed,
// and the progress notice kept vanishing between strips (2 s timer).
// Progress, assembly, saving, success and failure notices are all
// persistent (duration 0) until Hilal closes them.
assert.ok(app.includes('جارٍ تجهيز ملف PDF للطباعة بالمقاس الفعلي… ")+stageLabel,0)'),
  'PDF progress notice stays visible until 11/11 and saving');
assert.ok(app.includes('تصميمك ما زال محفوظاً داخل التطبيق."),0)'),
  'PDF failure notice stays until closed');
assert.ok(app.includes('فافحص حدود القص مع المطبعة.")') && app.includes("outsideCount?(' '+outsideCount"),
  'PDF success notice stays until closed');
// The native Downloads plugin must accept the PDF mime type: its
// whitelist rejected application/pdf, so every print PDF failed at
// the save stage after the strips completed (0.2.58 field failure).
const downloadJava = readFileSync(new URL('../native/android/PublicDownloadPlugin.java', import.meta.url), 'utf8');
assert.ok(downloadJava.includes('!"application/pdf".equals(mimeType)'),
  'PublicDownload accepts application/pdf');
assert.ok(downloadJava.includes('".pdf"'), 'PublicDownload keeps the .pdf extension');
assert.ok(app.includes('printPdfFileName(projectName,boardOrientation(print),print.kind)'));
assert.equal(printPdfFileName('تصميم','vertical','banner'),'تصميم - بنرات - عمودي.pdf');
assert.equal(printPdfFileName('تصميم - بنرات - عمودي','horizontal','fabric'),'تصميم - أقمشة - أفقي.pdf');
assert.ok(!app.includes('win.print()'), 'no browser print window for the PDF');
assert.ok(app.includes('دقة PDF الفعلية') && app.includes('بكسل PDF الفعلي'));

// 0.2.58 field failure: one 2600x7692 canvas (20 MP) failed whole
// on Hilal's phone. Strips must cover the page exactly, each at
// most the strip cap, keeping total pixels and announced DPI.
const stripsV = planPrintStrips(signV);
assert.ok(stripsV.length >= 5 && stripsV.length <= 6, `vertical strips ${stripsV.length} (0.7.7: 4MP strips, was 11)`);
assert.equal(stripsV.reduce((a, s) => a + s.height, 0), signV.pixelHeight);
let expectY = 0;
for (const s of stripsV) {
  assert.equal(s.y, expectY);
  assert.ok(signV.pixelWidth * s.height <= PRINT_STRIP_MAX_PIXELS,
    `strip ${signV.pixelWidth}x${s.height} over strip cap`);
  expectY += s.height;
}
assert.ok(PRINT_MAX_DIMENSION <= 8192, 'canvas dimension within WebView ceiling');
// A small page is a single strip.
assert.equal(planPrintStrips(card).length, 1);
// Strip PDF: every strip is an image XObject stacked to cover the
// page, xref offsets valid, page size unchanged.
const stripPdf = buildPrintPdf({
  strips: stripsV.map(s => ({ jpegBytes: fakeJpeg, y: s.y, height: s.height })),
  plan: signV, title: 'لافتة',
});
const stripText = Buffer.from(stripPdf).toString('latin1');
assert.equal((stripText.match(/\/Subtype \/Image/g) || []).length, stripsV.length);
for (let i = 0; i < stripsV.length; i++) {
  assert.ok(stripText.includes(`/Im${i} ${5 + i} 0 R`), `strip ${i} in resources`);
  assert.ok(stripText.includes(`/Height ${stripsV[i].height}`), `strip ${i} height`);
}
const stripMedia = /\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/.exec(stripText);
assert.ok(near(Number(stripMedia[1]), cmToPoints(102), 0.05));
assert.ok(near(Number(stripMedia[2]), cmToPoints(302), 0.05));
const stripXrefAt = Number(/startxref\n(\d+)/.exec(stripText)[1]);
assert.ok(stripText.slice(stripXrefAt).startsWith('xref'));
for (const m of stripText.matchAll(/^(\d{10}) 00000 n $/gm)) {
  assert.ok(/^\d+ 0 obj/.test(stripText.slice(Number(m[1]), Number(m[1]) + 12)));
}

// 0.2.60, Hilal's choice «المقاس يتبع نسبة المحرر تلقائيًا»:
// his grown vertical editor frame (canvas 1800x3600, ratio 1:2)
// against the previous stored 100x300 cm stretched both photos
// lengthwise in the PDF. Opening the print window anchors on
// the width and corrects the height to the frame ratio.
const grown = fitPrintSizeToFrame({ widthCm: 100, heightCm: 300, frameWidth: 1800, frameHeight: 3600 });
assert.deepEqual([grown.widthCm, grown.heightCm], [100, 200], 'opening corrects 100x300 to the frame ratio');
assert.ok(near(grown.widthCm / grown.heightCm, 1800 / 3600, 0.001));
// Entering the width computes the height; entering the height
// computes the width, both at the same frame ratio.
assert.deepEqual(
  (() => { const f = fitPrintSizeToFrame({ widthCm: 50, frameWidth: 1800, frameHeight: 3600 }); return [f.widthCm, f.heightCm]; })(),
  [50, 100]);
assert.deepEqual(
  (() => { const f = fitPrintSizeToFrame({ heightCm: 300, frameWidth: 1800, frameHeight: 3600, anchor: 'height' }); return [f.widthCm, f.heightCm]; })(),
  [150, 300]);
// A horizontal grown frame fits the other way; invalid input refused.
assert.deepEqual(
  (() => { const f = fitPrintSizeToFrame({ widthCm: 300, heightCm: 100, frameWidth: 3600, frameHeight: 1800 }); return [f.widthCm, f.heightCm]; })(),
  [300, 150]);
assert.equal(fitPrintSizeToFrame({ widthCm: 0, frameWidth: 1800, frameHeight: 3600 }), null);
assert.equal(fitPrintSizeToFrame({ widthCm: 100, frameWidth: 0, frameHeight: 3600 }), null);
// The fitted trim ratio equals the frame ratio, so the rendered
// canvas maps onto the page with no stretch on either axis.
const fittedPlan = planPrintPdf({ widthCm: grown.widthCm, heightCm: grown.heightCm, bleedMm: 10 });
assert.ok(near(fittedPlan.trimWidthCm / fittedPlan.trimHeightCm, 1800 / 3600, 0.001),
  'trim ratio equals editor frame ratio');
// App wiring: every print-window opener corrects the stored size,
// width/height inputs compute each other, the PDF box shows the
// fitted size and the explanation is present for translation.
assert.ok(app.includes('const openPrintModal=()=>{const fitted=fitPrintSizeToFrame({widthCm:Number(print.printSizeW)||Number(print.width),frameWidth:boardRatioWidth,frameHeight:boardRatioHeight})'),
  'opening the print window corrects a mismatched stored size');
assert.equal((app.match(/onClick=\{openPrintModal\}/g) || []).length, 4, 'all print openers correct the size');
assert.ok(app.includes('onChange={e=>editPrintWidth(e.target.value)}'), 'width input computes height');
assert.ok(app.includes('onChange={e=>editPrintHeight(e.target.value)}'), 'height input computes width');
assert.ok(app.includes('المقاس يتبع نسبة لوحة التصميم تلقائيًا لا نمو تحريك العرض'), 'explanation text present');
assert.ok(app.includes('fmtCm(printPlan.trimWidthCm)'), 'PDF box shows the fitted size');

// 0.2.61: at 400% view growth Hilal's grown frame was
// 1710x10800 (base board 900x2700 from his 100x300 cm, frameGrow
// 4, frameWidth 1710) and the grown ratio turned width 100 into
// 631.58 cm at 32 DPI. The print size must follow the design
// board ratio (900x2700), so width 100 stays 100x300 at 64 DPI,
// and the grown canvas is contained undistorted in that page.
const board400 = fitPrintSizeToFrame({ widthCm: 100, heightCm: 631.58, frameWidth: 900, frameHeight: 2700 });
assert.deepEqual([board400.widthCm, board400.heightCm], [100, 300],
  '400% view growth: board ratio keeps 100x300, never 631.58');
const plan400 = planPrintPdf({ widthCm: board400.widthCm, heightCm: board400.heightCm, bleedMm: 10 });
assert.equal(plan400.effectiveDpi, 64, '400% case back to 64 DPI, not 32');
assert.ok(app.includes('const boardRatioWidth=900,boardRatioHeight=baseCanvasHeight;'),
  'print ratio anchored on the design board, not grown canvas');
assert.ok(!app.includes('frameWidth:canvasWidth,frameHeight:canvasHeight'),
  'grown canvas ratio no longer drives print size');
assert.ok(app.includes('bounds:designContentBounds(boundsItems,canvasWidth,canvasHeight,{background:bg})'),
  'design content contained undistorted in the board-ratio page (0.5.5 content fit)');
// 0.2.61: phone back in the print window closes the window only.
assert.ok(app.includes("registerPlugin('LawhatiBack')"), 'back plugin registered in JS');
assert.ok(app.includes("LawhatiBack.addListener('backButton'"), 'back press forwarded to JS');
assert.ok(app.includes('if(modalRef.current)setModal(false);'),
  'back closes the open print window first');
assert.ok(app.includes('LawhatiBack.exitApp()'), 'back exits only when nothing is open');

console.log(`print pdf ok: A4 ${a4.pixelWidth}x${a4.pixelHeight}@${a4.effectiveDpi}dpi, Hilal vertical 100x300+10mm ${signV.pixelWidth}x${signV.pixelHeight}@${signV.effectiveDpi}dpi, horizontal 300x100+10mm ${sign.pixelWidth}x${sign.pixelHeight}@${sign.effectiveDpi}dpi, vertical rendered in ${stripsV.length} strips of at most ${PRINT_STRIP_MAX_PIXELS} px`);
