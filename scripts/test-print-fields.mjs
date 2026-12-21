import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { PRINT_FIELDS, printFieldById, graduatedWidthRange, widthLevels, stepPrintWidth, clampPrintWidth, switchPrintField, fieldDefaults, normalizePrintFieldSettings, syncCurrentFieldSettings, resetFieldDefaults } from '../src/editor/printFields.js';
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

// No snap on switch: size/frame/orientation state untouched; the
// target field's suitable defaults apply. Even paper from a 300cm sign.
const print = { kind: 'sign', material: 'Flex', finish: 'Satin', width: 300, height: 100, printSizeW: 300, printSizeH: 100, frameGrow: 1.4, frameWidth: 1260, dpi: 150, bleed: true, bleedMm: 10 };
for (const f of PRINT_FIELDS) {
  const next = switchPrintField(print, f);
  assert.equal(next.kind, f.id);
  assert.equal(next.material, f.material);
  assert.equal(next.finish, f.finish);
  assert.equal(next.dpi, f.dpi);
  assert.equal(next.bleed, f.bleed);
  assert.equal(next.bleedMm, f.bleedMm);
  assert.equal(next.width, 300); assert.equal(next.height, 100);
  assert.equal(next.printSizeW, 300); assert.equal(next.printSizeH, 100);
  assert.equal(next.frameGrow, 1.4); assert.equal(next.frameWidth, 1260);
}
// Per-field defaults differ suitably (0.2.83 table).
assert.deepEqual(fieldDefaults(printFieldById('sign')), { material: 'Flex', finish: 'Satin', dpi: 150, dpiManual: false, bleed: true, bleedMm: 10, notes: '' });
assert.deepEqual(fieldDefaults(printFieldById('banner')), { material: 'Flex', finish: 'Matte', dpi: 150, dpiManual: false, bleed: true, bleedMm: 10, notes: '' });
assert.deepEqual(fieldDefaults(printFieldById('fabric')), { material: 'Polyester', finish: 'حسب الخامة', dpi: 200, dpiManual: false, bleed: false, bleedMm: 0, notes: '' });
assert.deepEqual(fieldDefaults(printFieldById('sticker')), { material: 'Vinyl', finish: 'Glossy', dpi: 200, dpiManual: false, bleed: true, bleedMm: 3, notes: '' });
assert.deepEqual(fieldDefaults(printFieldById('paper')), { material: 'Paper', finish: 'Matte', dpi: 300, dpiManual: false, bleed: true, bleedMm: 3, notes: '' });

// User changes remembered per field: change paper, leave, return.
let cur = switchPrintField(print, printFieldById('paper'));
cur = syncCurrentFieldSettings({ ...cur, finish: 'Glossy', dpi: 200, dpiManual: true, bleed: false, bleedMm: 9, notes: 'قص دقيق' });
cur = switchPrintField(cur, printFieldById('sign'));
assert.equal(cur.finish, 'Satin'); assert.equal(cur.bleedMm, 10);
cur = switchPrintField(cur, printFieldById('paper'));
assert.equal(cur.finish, 'Glossy'); assert.equal(cur.dpi, 200); assert.equal(cur.dpiManual, true);
assert.equal(cur.bleed, false); assert.equal(cur.bleedMm, 9); assert.equal(cur.notes, 'قص دقيق');
assert.equal(cur.width, 300, 'size never snapped through switches');

// Reset current field only: paper back to defaults and its
// recommended size (0.2.84), sign's saved settings untouched.
const signBefore = JSON.stringify(cur.fieldSettings.sign);
const reset = resetFieldDefaults(cur, 300, { widthCm: 21, heightCm: 7 });
assert.equal(reset.kind, 'paper');
assert.equal(reset.material, 'Paper'); assert.equal(reset.finish, 'Matte');
assert.equal(reset.dpi, 300, 'DPI back to automatic recommendation for restored size');
assert.equal(reset.dpiManual, false);
assert.equal(reset.bleed, true); assert.equal(reset.bleedMm, 3); assert.equal(reset.notes, '');
assert.equal(reset.width, 21); assert.equal(reset.printSizeW, 21); assert.equal(reset.printSizeH, 7);
assert.equal(JSON.stringify(reset.fieldSettings.sign), signBefore, 'other field preserved');
assert.deepEqual(reset.fieldSettings.paper, fieldDefaults(printFieldById('paper')));

// Migration: old save without fieldSettings keeps current settings
// exactly, other fields get defaults, size preserved.
const old = { kind: 'paper', material: 'Paper', finish: 'Glossy', dpi: 200, bleed: false, bleedMm: 9, notes: 'x', width: 100, height: 300, printSizeW: 100, printSizeH: 300 };
const migrated = normalizePrintFieldSettings(old);
assert.equal(migrated.finish, 'Glossy'); assert.equal(migrated.dpi, 200);
assert.equal(migrated.bleed, false); assert.equal(migrated.notes, 'x');
assert.equal(migrated.width, 100); assert.equal(migrated.printSizeH, 300);
assert.deepEqual(migrated.fieldSettings.sign, fieldDefaults(printFieldById('sign')));
assert.equal(migrated.fieldSettings.paper.finish, 'Glossy');
// Persistence: per-field settings survive JSON round-trip.
const roundTrip = normalizePrintFieldSettings(JSON.parse(JSON.stringify(cur)));
assert.equal(roundTrip.fieldSettings.paper.notes, 'قص دقيق');
assert.equal(roundTrip.finish, 'Glossy');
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
assert.ok(app.includes('switchPrintField(print,c)'));
assert.ok(app.includes('إعادة الضبط الافتراضي لهذا المجال'));
assert.ok(app.indexOf('إعادة الضبط الافتراضي لهذا المجال') > app.indexOf('عمودي'), 'reset box after horizontal/vertical');
assert.ok(!/const choose=c=>\{const nextH/.test(app), 'old snapping choose removed');
const i18n = readFileSync(new URL('../src/i18n.js', import.meta.url), 'utf8');
assert.ok(i18n.includes('"تصغير عرض الطباعة": "Decrease print width"'));
assert.ok(i18n.includes('"تكبير عرض الطباعة": "Increase print width"'));
console.log('PASS print-fields levels=' + PRINT_FIELDS.map(f => `${f.id}:${widthLevels(f)}`).join(' '));
