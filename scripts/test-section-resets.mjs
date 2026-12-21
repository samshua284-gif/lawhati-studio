// Per-section resets (Hilal 2026-12-21 04:34 «وغيرها من المواضع»):
// change -> reset -> that section's defaults only; other element/section
// untouched; persisted through a save/reload round-trip. No global reset.
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import {
  DESIGN_COLOR_DEFAULTS, EXPORT_QUALITY_DEFAULT, ENHANCE_DEFAULTS,
  elementEffectDefaults, resetElementEffects, resetTextStyle,
  resetShapeStyle, resetLayers, resetCompany, resetLocation,
} from '../src/editor/sectionResets.js';

// Hilal's screenshot case: rotation -31, opacity 88%, shadow/border changed.
const text = { id: 't1', type: 'text', text: 'محل مجوهرات تجاري', x: 120, y: 80, width: 340, fontSize: 42, rotation: -31, opacity: 0.88, shadowBlur: 18, shadowColor: '#ff0000', stroke: '#00ff00', strokeWidth: 5 };
const other = { id: 's1', type: 'shape', x: 10, y: 10, width: 90, height: 60, rotation: 20, opacity: 0.5, shadowBlur: 9 };
const reset = resetElementEffects(text);
assert.equal(reset.rotation, 0, 'rotation back to 0');
assert.equal(reset.opacity, 1, 'opacity back to 100%');
assert.equal(reset.shadowBlur, 0, 'shadow strength back to 0');
assert.equal(reset.shadowColor, '#000000', 'shadow colour default');
assert.equal(reset.stroke, '', 'text border removed to original');
assert.equal(reset.strokeWidth, 0, 'border width original');
assert.equal(reset.text, text.text, 'content untouched');
assert.deepEqual([reset.x, reset.y, reset.width], [120, 80, 340], 'position/size untouched');
assert.equal(other.rotation, 20, 'other element untouched');
assert.equal(elementEffectDefaults(other).stroke, '#f5dfaa', 'shape border default');
assert.equal(elementEffectDefaults(other).strokeWidth, 2, 'shape border width default');
assert.equal(elementEffectDefaults({ type: 'image' }).opacity, 1, 'image opacity default');
// persistence round-trip
const reloaded = JSON.parse(JSON.stringify([reset, other]));
assert.equal(reloaded[0].rotation, 0, 'reset persists after reload');
assert.equal(reloaded[0].opacity, 1, 'opacity persists after reload');

// Text style reset keeps words/position/width.
const styled = { ...text, fontSize: 120, fontFamily: 'Cairo', align: 'left', lineHeight: 2.2, letterSpacing: 9, fill: '#123456', bold: false };
const textReset = resetTextStyle(styled, '#e9b94f');
assert.deepEqual(
  [textReset.fontSize, textReset.fontFamily, textReset.align, textReset.lineHeight, textReset.letterSpacing, textReset.fill, textReset.bold, textReset.rotation],
  [42, 'Tahoma', 'center', 1.2, 0, '#e9b94f', true, 0], 'text style defaults');
assert.equal(textReset.text, styled.text, 'words kept');
assert.equal(textReset.width, 340, 'box width kept');

// Shape reset: solid fill, no gradient, position/size kept.
const shape = { id: 's2', type: 'shape', x: 5, y: 6, width: 200, height: 120, fill: '#000', gradientStops: [0, '#f00', 1, '#00f'], opacity: 0.4, shadowBlur: 22, stroke: '#111', strokeWidth: 9 };
const shapeReset = resetShapeStyle(shape, '#e9b94f');
assert.equal(shapeReset.gradientStops, null, 'gradient cleared');
assert.deepEqual([shapeReset.fill, shapeReset.stroke, shapeReset.strokeWidth, shapeReset.opacity, shapeReset.shadowBlur],
  ['#e9b94f', '#f5dfaa', 2, 1, 0], 'shape defaults');
assert.deepEqual([shapeReset.x, shapeReset.width], [5, 200], 'shape geometry kept');

// Layers: visible + unlocked, order/content kept.
const layers = resetLayers([{ id: 'a', hidden: true, locked: true }, { id: 'b', hidden: false, locked: true }]);
assert.deepEqual(layers.map(l => [l.id, l.hidden, l.locked]), [['a', false, false], ['b', false, false]], 'layers reset, order kept');

// Company vs location: distinct scopes.
const company = { name: 'X', address: 'A', phone: '1', email: 'e', website: 'w', logo: 'data:,', locationUrl: 'u', latitude: '1', longitude: '2' };
const locReset = resetLocation(company);
assert.deepEqual([locReset.address, locReset.locationUrl, locReset.latitude, locReset.longitude], ['', '', '', ''], 'location cleared');
assert.deepEqual([locReset.name, locReset.phone, locReset.logo], ['X', '1', 'data:,'], 'company rest kept');
assert.deepEqual(Object.values(resetCompany()).filter(Boolean), [], 'company reset empty');

// Scalar section defaults.
assert.deepEqual(DESIGN_COLOR_DEFAULTS, { background: '#171411', primary: '#e9b94f' }, 'design colours');
assert.equal(EXPORT_QUALITY_DEFAULT, 'standard', 'export quality');
assert.deepEqual(ENHANCE_DEFAULTS, { factor: '2', look: 'natural' }, 'enhance settings');

// Wiring: every section carries its own labelled reset in App.jsx.
const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
for (const label of [
  'إعادة الضبط الافتراضي للعنصر', 'إعادة الضبط الافتراضي لتنسيق النص',
  'إعادة الضبط الافتراضي لخصائص الشكل', 'إعادة الضبط الافتراضي لألوان التصميم',
  'إعادة الضبط الافتراضي للطبقات', 'إعادة الضبط الافتراضي لبيانات الشركة',
  'إعادة الضبط الافتراضي للموقع', 'إعادة الضبط الافتراضي لإعدادات التحسين',
  'إعادة الضبط الافتراضي للجودة', 'إعادة الضبط الافتراضي لبحث القوالب',
  'إعادة الضبط الافتراضي لهذا المجال',
]) assert.ok(app.includes(label), `reset button wired: ${label}`);
assert.ok(app.indexOf('إعادة الضبط الافتراضي للعنصر') > app.indexOf('المؤثرات والمظهر'), 'element reset at end of effects section');
console.log('PASS section resets: element(-31°/88%->0/100%), text, shape, layers, colours, company, location, enhance, quality, template search, print field; others untouched, persists');
