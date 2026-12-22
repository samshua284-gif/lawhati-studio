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
const rec = recommendedDpi({ widthCm: 21, heightCm: 7 }).dpi;
const after = resetFieldDefaults(before, rec, { widthCm: 21, heightCm: 7 });
assert.equal(after.kind, 'paper', 'reset does not change the field');
assert.equal(after.material, 'Paper');
assert.equal(after.finish, 'Matte');
assert.equal(after.dpi, rec, 'manual lock cleared, automatic DPI for restored size');
assert.equal(after.dpiManual, false);
assert.equal(after.bleed, true);
assert.equal(after.bleedMm, 3, 'paper bleed default, not the old global 10');
assert.equal(after.notes, '');
// 0.2.84: reset restores the recommended print size too.
assert.equal(after.width, 21); assert.equal(after.height, 7);
assert.equal(after.printSizeW, 21); assert.equal(after.printSizeH, 7);
for (const k of ['frameGrow', 'frameWidth']) {
  assert.equal(after[k], before[k], `${k} unchanged by reset`);
}
// Hilal's screenshot case: sign width changed to 105.5x35.17,
// reset restores recommended 300x100, other field preserved.
const signChanged = { kind: 'sign', material: 'Flex', finish: 'Glossy', dpi: 200, dpiManual: true,
  bleed: false, bleedMm: 5, notes: 'x', width: 105.5, height: 35.17, printSizeW: 105.5, printSizeH: 35.17,
  fieldSettings: { paper: { material: 'Paper', finish: 'Glossy', dpi: 200, dpiManual: true, bleed: false, bleedMm: 9, notes: 'قص' } } };
const signReset = resetFieldDefaults(signChanged, 150, { widthCm: 300, heightCm: 100 });
assert.equal(signReset.printSizeW, 300, 'reset restores recommended width');
assert.equal(signReset.printSizeH, 100, 'height by board ratio');
assert.equal(signReset.width, 300); assert.equal(signReset.height, 100);
assert.equal(signReset.finish, 'Satin');
assert.deepEqual(signReset.fieldSettings.paper, signChanged.fieldSettings.paper, 'other field preserved');
assert.deepEqual(after.fieldSettings.sign, before.fieldSettings.sign, 'other field saved settings preserved');
assert.equal(before.finish, 'Glossy', 'input object not mutated');
// Switching to sign afterwards still finds its saved changes.
const sign = switchPrintField(after, printFieldById('sign'));
assert.equal(sign.finish, 'Glossy'); assert.equal(sign.notes, 'لافتة');

// Each field resets to its own defaults.
for (const id of ['sign', 'banner', 'fabric', 'sticker', 'paper']) {
  const changed = { kind: id, material: 'X', finish: 'Glossy', dpi: 300, dpiManual: true, bleed: false, bleedMm: 9, notes: 'y', width: 300, height: 100 };
  const f = printFieldById(id);
  const r = resetFieldDefaults(changed, 200, { widthCm: f.w, heightCm: f.h });
  const d = fieldDefaults(printFieldById(id));
  assert.equal(r.kind, id);
  assert.equal(r.material, d.material, `${id} material`);
  assert.equal(r.finish, d.finish, `${id} finish`);
  assert.equal(r.bleed, d.bleed, `${id} bleed`);
  assert.equal(r.bleedMm, d.bleedMm, `${id} bleedMm`);
  assert.equal(r.dpi, 200, `${id} automatic DPI`);
  assert.equal(r.printSizeW, f.w, `${id} recommended width restored`);
  assert.equal(r.printSizeH, f.h, `${id} recommended height restored`);
}

// Wiring (0.7.6): أفقي/عمودي selector directly above the editor,
// field reset stays below in print settings, old global reset gone.
const rowStart = app.indexOf('const boardOrientationSelector');
const row = app.slice(rowStart, rowStart + 900);
assert.ok(row.indexOf('أفقي') < row.indexOf('عمودي'), 'horizontal then vertical');
assert.ok(app.includes('{boardOrientationSelector}<div className="canvas-stage">'), 'selector above editor');
assert.ok(app.includes('const resetFieldButtons'), 'reset box below in print settings');
assert.match(app, /resetFieldDefaults\(p,recommendedDpi\(\{widthCm:fitted\.widthCm,heightCm:fitted\.heightCm\}\)\.dpi,fitted\)/, 'reset restores recommended size with automatic DPI');
assert.ok(!app.includes('resetPrintDefaults'), 'old global reset unified away');
assert.match(app, /ومقاس طباعته الموصى به إلى ما يناسبه، ولا تغيّر التصميم أو نصوصه أو إعدادات المجالات الأخرى/, 'explanation: size restored, design/texts/other fields untouched');
assert.match(i18n, /Reset This Category to Defaults/, 'English label');

console.log('print reset ok');
