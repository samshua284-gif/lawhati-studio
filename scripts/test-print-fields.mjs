import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { PRINT_FIELDS, printFieldById, graduatedWidthRange, widthLevels, stepPrintWidth, clampPrintWidth, switchPrintField } from '../src/editor/printFields.js';
import { recommendedDpi } from '../src/editor/printResolution.js';
import { planPrintPdf, fitPrintSizeToFrame } from '../src/editor/printPdf.js';

// Every field graduated: many fine width levels, recommended size inside range.
assert.equal(PRINT_FIELDS.length, 5);
for (const f of PRINT_FIELDS) {
  assert.ok(widthLevels(f) >= 40, `${f.id} levels=${widthLevels(f)}`);
  assert.ok(f.w >= f.minW && f.w <= f.maxW, `${f.id} recommended width in range`);
  assert.ok(f.textMin < f.textMax, `${f.id} text guidance`);
  // Stepper moves exactly one step, both ways, no jump.
  assert.equal(stepPrintWidth(f, f.w, 1), Math.round((f.w + f.stepW) * 100) / 100);
  assert.equal(stepPrintWidth(f, f.w, -1), Math.round((f.w - f.stepW) * 100) / 100);
  assert.equal(stepPrintWidth(f, f.maxW, 1), f.maxW);
  assert.equal(stepPrintWidth(f, f.minW, -1), f.minW);
}
// Known numbers: sign/banner 50-600 step5=111, fabric 10-200 step2=96,
// sticker 5-200 step1=196, paper 5-60 step0.5=111.
assert.equal(widthLevels(printFieldById('sign')), 111);
assert.equal(widthLevels(printFieldById('fabric')), 96);
assert.equal(widthLevels(printFieldById('sticker')), 196);
assert.equal(widthLevels(printFieldById('paper')), 111);

// No snap on switch: size/frame/orientation state untouched, only
// kind/material/finish change. Even paper from a 300cm sign.
const print = { kind: 'sign', material: 'Flex', finish: 'Satin', width: 300, height: 100, printSizeW: 300, printSizeH: 100, frameGrow: 1.4, frameWidth: 1260, dpi: 150, bleed: true, bleedMm: 10 };
for (const f of PRINT_FIELDS) {
  const next = switchPrintField(print, f);
  assert.equal(next.kind, f.id);
  assert.equal(next.material, f.material);
  assert.equal(next.width, 300); assert.equal(next.height, 100);
  assert.equal(next.printSizeW, 300); assert.equal(next.printSizeH, 100);
  assert.equal(next.frameGrow, 1.4); assert.equal(next.frameWidth, 1260);
  assert.equal(next.dpi, 150); assert.equal(next.bleedMm, 10);
}
// Out-of-range current width: range widens to include it, stepper
// walks back one step instead of snapping to the field bound.
const paper = printFieldById('paper');
assert.deepEqual(graduatedWidthRange(paper, 300), { min: 5, max: 300, step: 0.5 });
assert.equal(stepPrintWidth(paper, 300, -1), 299.5);
assert.equal(clampPrintWidth(paper, 300, 300), 300);
assert.equal(clampPrintWidth(paper, 21, 300), 21);

// Persistence round-trip: field + graduated size survive JSON.
const saved = JSON.parse(JSON.stringify({ ...switchPrintField(print, paper), printSizeW: 24.5, printSizeH: 34.65 }));
assert.equal(saved.kind, 'paper'); assert.equal(saved.printSizeW, 24.5);

// Print plan/DPI still correct at graduated sizes, ratio preserved.
const fitted = fitPrintSizeToFrame({ widthCm: 295, frameWidth: 900, frameHeight: 300 });
assert.equal(fitted.widthCm, 295); assert.equal(fitted.heightCm, 98.33);
const plan = planPrintPdf({ widthCm: fitted.widthCm, heightCm: fitted.heightCm, bleedMm: 10 });
assert.ok(plan.pixelWidth > 0 && plan.effectiveDpi > 0);
assert.equal(recommendedDpi({ widthCm: 295, heightCm: 98.33 }).dpi, 150);
assert.equal(recommendedDpi({ widthCm: 21, heightCm: 29.7 }).dpi, 300);

// Wiring: graduated control in category section + print modal,
// choose() no longer rescales items/fonts or snaps size.
const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
assert.ok(app.includes('graduatedWidthControl'));
assert.ok((app.match(/\{graduatedWidthControl\}/g) || []).length >= 2);
assert.ok(app.includes('stepPrintWidth(activeField,printSize.widthCm,-1)'));
assert.ok(app.includes('stepPrintWidth(activeField,printSize.widthCm,1)'));
assert.ok(app.includes('switchPrintField(p,c)'));
assert.ok(!/const choose=c=>\{const nextH/.test(app), 'old snapping choose removed');
const i18n = readFileSync(new URL('../src/i18n.js', import.meta.url), 'utf8');
assert.ok(i18n.includes('"تصغير عرض الطباعة": "Decrease print width"'));
assert.ok(i18n.includes('"تكبير عرض الطباعة": "Increase print width"'));
console.log('PASS print-fields levels=' + PRINT_FIELDS.map(f => `${f.id}:${widthLevels(f)}`).join(' '));
