import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resetFieldDefaults, switchPrintField, printFieldById, fieldDefaults } from '../src/editor/printFields.js';
import { recommendedDpi } from '../src/editor/printResolution.js';

const root = new URL('..', import.meta.url).pathname;
const app = readFileSync(`${root}src/App.jsx`, 'utf8');
const i18n = readFileSync(`${root}src/i18n.js`, 'utf8');

// Hilal 0.2.83: reset box after أفقي/عمودي resets ONLY the current
// field. His screenshot case: paper selected at 100x300, settings
// changed; reset returns paper defaults + automatic DPI for the
// current size, kind/size/design and other fields untouched.
const before = {
  kind: 'paper', material: 'Paper', finish: 'Glossy', dpi: 300, dpiManual: true,
  bleed: false, bleedMm: 9, notes: 'قص دقيق',
  width: 300, height: 100, printSizeW: 100, printSizeH: 300,
  frameGrow: 4, frameWidth: 1710,
  fieldSettings: { sign: { material: 'Flex', finish: 'Glossy', dpi: 200, dpiManual: true, bleed: false, bleedMm: 5, notes: 'لافتة' } },
};
const rec = recommendedDpi({ widthCm: 100, heightCm: 300 }).dpi;
assert.equal(rec, 150);
const after = resetFieldDefaults(before, rec);
assert.equal(after.kind, 'paper', 'reset does not change the field');
assert.equal(after.material, 'Paper');
assert.equal(after.finish, 'Matte');
assert.equal(after.dpi, 150, 'manual lock cleared, automatic DPI for current size');
assert.equal(after.dpiManual, false);
assert.equal(after.bleed, true);
assert.equal(after.bleedMm, 3, 'paper bleed default, not the old global 10');
assert.equal(after.notes, '');
for (const k of ['width', 'height', 'printSizeW', 'printSizeH', 'frameGrow', 'frameWidth']) {
  assert.equal(after[k], before[k], `${k} unchanged by reset`);
}
assert.deepEqual(after.fieldSettings.sign, before.fieldSettings.sign, 'other field saved settings preserved');
assert.equal(before.finish, 'Glossy', 'input object not mutated');
// Switching to sign afterwards still finds its saved changes.
const sign = switchPrintField(after, printFieldById('sign'));
assert.equal(sign.finish, 'Glossy'); assert.equal(sign.notes, 'لافتة'); assert.equal(sign.width, 300);

// Each field resets to its own defaults.
for (const id of ['sign', 'banner', 'fabric', 'sticker', 'paper']) {
  const changed = { kind: id, material: 'X', finish: 'Glossy', dpi: 300, dpiManual: true, bleed: false, bleedMm: 9, notes: 'y', width: 300, height: 100 };
  const r = resetFieldDefaults(changed, 200);
  const d = fieldDefaults(printFieldById(id));
  assert.equal(r.kind, id);
  assert.equal(r.material, d.material, `${id} material`);
  assert.equal(r.finish, d.finish, `${id} finish`);
  assert.equal(r.bleed, d.bleed, `${id} bleed`);
  assert.equal(r.bleedMm, d.bleedMm, `${id} bleedMm`);
  assert.equal(r.dpi, 200, `${id} automatic DPI`);
  assert.equal(r.width, 300, `${id} size untouched`);
}

// Wiring: reset is the last box after أفقي/عمودي in the shared
// orientation row (active print settings + print modal), the old
// bottom global reset is gone, explanation + English present.
const rowStart = app.indexOf('const boardOrientationButtons');
const row = app.slice(rowStart, rowStart + 1200);
assert.ok(row.indexOf('أفقي') < row.indexOf('عمودي'), 'horizontal then vertical');
assert.ok(row.indexOf('عمودي') < row.indexOf('إعادة الضبط الافتراضي لهذا المجال'), 'reset box last, after vertical');
assert.match(app, /resetFieldDefaults\(p,recommendedDpi/, 'reset uses automatic DPI for current size');
assert.ok(!app.includes('resetPrintDefaults'), 'old global reset unified away');
assert.match(app, /لا تغيّر التصميم أو المقاس أو إعدادات المجالات الأخرى/, 'explanation of what reset does not change');
assert.match(i18n, /Reset This Category to Defaults/, 'English label');

console.log('print reset ok');
