import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resetPrintDefaults } from '../src/editor/printResolution.js';

const root = new URL('..', import.meta.url).pathname;
const app = readFileSync(`${root}src/App.jsx`, 'utf8');
const i18n = readFileSync(`${root}src/i18n.js`, 'utf8');

// Hilal's case: manual DPI 300 locked on his 100x300 sign, finish
// changed, bleed off, notes written. Reset returns the recommended
// 150 and every default, while size and frame/design state stay.
const before = {
  kind: 'paper', material: 'Paper', finish: 'Glossy', dpi: 300,
  bleed: false, bleedMm: 3, notes: 'قص دقيق',
  width: 300, height: 100, printSizeW: 100, printSizeH: 300,
  frameGrow: 4, frameWidth: 1710,
};
const after = resetPrintDefaults(before, { widthCm: 100, heightCm: 300 });
assert.equal(after.dpi, 150, 'manual 300 on 100x300 -> recommended 150');
assert.equal(after.kind, 'sign');
assert.equal(after.material, 'Flex');
assert.equal(after.finish, 'Satin');
assert.equal(after.bleed, true);
assert.equal(after.bleedMm, 10);
assert.equal(after.notes, '');
// Design/size untouched.
for (const k of ['width', 'height', 'printSizeW', 'printSizeH', 'frameGrow', 'frameWidth']) {
  assert.equal(after[k], before[k], `${k} unchanged by reset`);
}
assert.equal(before.dpi, 300, 'input object not mutated');

// Recommendation follows the current size, not a fixed value.
assert.equal(resetPrintDefaults(before, { widthCm: 21, heightCm: 29.7 }).dpi, 300, 'A4 -> 300');
assert.equal(resetPrintDefaults(before, { widthCm: 70, heightCm: 100 }).dpi, 200, 'medium -> 200');

// Wiring: small button at the bottom of the print dialog, clears
// the manual lock, both languages present.
assert.match(app, /إعادة الضبط الافتراضي/, 'reset button label');
assert.match(app, /resetPrintDefaults\(p,printSize\)/, 'button resets with current size');
assert.match(app, /setDpiManual\(false\)/, 'manual lock cleared');
assert.ok(app.indexOf('إعادة الضبط الافتراضي') > app.indexOf('تجهيز PDF بالمقاس الفعلي'), 'button below the PDF button');
assert.match(i18n, /Reset to Defaults/, 'English label');

console.log('print reset ok');
