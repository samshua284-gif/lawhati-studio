// Per-section resets (Hilal 2026-12-21 04:34 «وغيرها من المواضع»):
// change -> reset -> that section's defaults only; other element/section
// untouched; persisted through a save/reload round-trip. No global reset.
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import {
  DESIGN_COLOR_DEFAULTS, EXPORT_QUALITY_DEFAULT, ENHANCE_DEFAULTS,
  elementEffectDefaults, resetElementEffects, resetTextStyle,
  resetShapeStyle, shapeResetPlan, resetLayers, resetCompany, resetLocation,
} from '../src/editor/sectionResets.js';

// Hilal's screenshot case: rotation -31, opacity 88%, shadow/border changed.
const text = { id: 't1', type: 'text', text: 'محل مجوهرات تجاري', x: 120, y: 80, width: 340, fontSize: 42, rotation: -31, opacity: 0.88, shadowBlur: 18, shadowColor: '#ff0000', stroke: '#00ff00', strokeWidth: 5 };
const other = { id: 's1', type: 'shape', x: 10, y: 10, width: 90, height: 60, rotation: 20, opacity: 0.5, shadowBlur: 9 };
const reset = resetElementEffects(text);
assert.equal(reset.rotation, 0, 'rotation back to 0');
assert.equal(reset.opacity, 1, 'opacity back to 100%');
assert.equal(reset.shadowBlur, 0, 'shadow strength back to 0');
assert.equal(reset.shadowColor, '#000000', 'shadow colour default');
assert.equal(reset.stroke, '', '0.4.8: text border back to original (none)');
assert.equal(reset.strokeWidth, 0, '0.4.8: border width back to original 0');
assert.equal(reset.text, text.text, 'content untouched');
assert.deepEqual([reset.x, reset.y, reset.width], [120, 80, 340], 'position/size untouched');
assert.equal(other.rotation, 20, 'other element untouched');
assert.equal(elementEffectDefaults(other).stroke, other.stroke || '', 'unknown legacy shape border identity kept');
assert.equal(elementEffectDefaults(other).strokeWidth, other.strokeWidth || 0, 'unknown legacy shape border width kept');
assert.equal(elementEffectDefaults({ type: 'image' }).opacity, 1, 'image opacity default');
// persistence round-trip
const reloaded = JSON.parse(JSON.stringify([reset, other]));
assert.equal(reloaded[0].rotation, 0, 'reset persists after reload');
assert.equal(reloaded[0].opacity, 1, 'opacity persists after reload');

// Text style reset keeps words/position/width.
const styled = { ...text, fontSize: 120, fontFamily: 'Cairo', align: 'left', lineHeight: 2.2, letterSpacing: 9, fill: '#123456', bold: false };
const textReset = resetTextStyle(styled, '#e9b94f');
assert.deepEqual(
  [textReset.fontSize, textReset.fontFamily, textReset.align, textReset.lineHeight, textReset.letterSpacing, textReset.fill, textReset.bold],
  [120, 'Cairo', 'left', 2.2, 0, '#123456', false], 'text reset preserves size/font/colour/align/lineHeight/bold (template layout)');
assert.equal(textReset.text, styled.text, 'words kept');
assert.equal(textReset.width, 340, 'box width kept');

// Shape reset (0.4.9, Hilal: «اعادة الضبط الافتراضي لخصائص
// الشكل لاتعمل»): gradient/fill/border/opacity/shadow back to the
// shape's own original, first position/size restored (0.7.43),
// honest changed plan.
const shape = { id: 'shape1700000000000', type: 'shape', shapeKind: 'rectangle', x: 5, y: 6, width: 200, height: 120, fill: '#000', gradientStops: [0, '#f00', 1, '#00f'], gradientPreset: 'ocean', gradientDirection: 'vertical', opacity: 0.4, shadowBlur: 22, shadowColor: '#ff0000', stroke: '#111', strokeWidth: 9 };
const shapeReset = resetShapeStyle(shape, '#e9b94f');
assert.equal(shapeReset.gradientStops, null, 'gradient cleared');
assert.equal(shapeReset.gradientPreset, null, 'preset cleared');
assert.deepEqual([shapeReset.fill, shapeReset.stroke, shapeReset.strokeWidth, shapeReset.opacity, shapeReset.shadowBlur, shapeReset.shadowColor],
  ['#e9b94f', '#f5dfaa', 2, 1, 0, '#000000'], 'added shape back to creation fill/border, opacity full, shadow off');
assert.deepEqual([shapeReset.x, shapeReset.y, shapeReset.width, shapeReset.height], [350, 90, 200, 120], '0.7.43 shape returns to first position/size');
assert.equal(shapeResetPlan(shape, '#e9b94f').changed, true, 'changed plan');
assert.equal(shapeResetPlan(shapeReset, '#e9b94f').changed, false, 'already-default plan honest');
// Every shape kind/mode: reset visibly changes a styled shape.
for (const kind of ['rectangle', 'ellipse', 'triangle', 'star', 'line', 'arrow']) {
  const styled = { id: 'shape1700000000001', type: 'shape', shapeKind: kind, x: 0, y: 0, width: 110, height: 340, fill: '#123456', gradientStops: [0, '#22d3ee', 1, '#1d4ed8'], opacity: 0.5, shadowBlur: 16, shadowColor: '#ff0000', stroke: '#8be9fd', strokeWidth: 5 };
  const r = resetShapeStyle(styled, '#e9b94f');
  assert.deepEqual([r.fill, r.gradientStops, r.stroke, r.strokeWidth, r.opacity, r.shadowBlur],
    ['#e9b94f', null, '#f5dfaa', 2, 1, 0], `${kind} reset`);
}
// Unknown legacy/template frame keeps its fill identity.
const frame = { id: 'frame', type: 'shape', shapeKind: 'rectangle', x: 0, y: 0, width: 780, height: 780, fill: '#f7ead2', stroke: '#8a5a2b', strokeWidth: 6, opacity: 0.6, shadowBlur: 10 };
const frameReset = resetShapeStyle(frame, '#e9b94f');
assert.deepEqual([frameReset.fill, frameReset.stroke, frameReset.strokeWidth, frameReset.opacity, frameReset.shadowBlur],
  ['#f7ead2', '#8a5a2b', 6, 1, 0], 'template frame fill/border identity kept');

// Layers: visible + unlocked, order/content kept.
const layers = resetLayers([{ id: 'a', hidden: true, locked: true }, { id: 'b', hidden: false, locked: true }]);
assert.deepEqual(layers.map(l => [l.id, l.hidden, l.locked]), [['a', false, false], ['b', false, false]], 'layers reset, order kept');
assert.equal(resetLayers([{ id: 'p', type: 'image', frozen: true }])[0].frozen, true, 'layers reset keeps frozen image frozen');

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

// 0.2.92 regression (Hilal: «بعد الضغط على جميع خيارات إعادة الضبط»
// template became a big brown rectangle, texts gone): applying EVERY
// reset to a template-like design preserves count, texts, geometry,
// colours and layer order.
const template = [
  { id: 'frame', type: 'shape', shapeKind: 'rectangle', x: 60, y: 40, width: 780, height: 780, fill: '#f7ead2', stroke: '#8a5a2b', strokeWidth: 6, opacity: 1, rotation: 0 },
  { id: 'brand', type: 'text', text: 'البحرية', x: 300, y: 150, width: 300, fontSize: 72, fontFamily: 'Cairo', fill: '#8a5a2b', rotation: 0 },
  { id: 'sub', type: 'text', text: 'عطور', x: 350, y: 260, width: 200, fontSize: 48, fill: '#171411', rotation: 0 },
  { id: 'note', type: 'text', text: 'الوزن الصافي · صنع في عُمان', x: 250, y: 700, width: 400, fontSize: 28, fill: '#8a5a2b', rotation: 0 },
  { id: 'photo', type: 'image', x: 100, y: 400, width: 200, height: 150, frozen: true, hidden: false },
];
let after = template.map(x => x.type === 'text' ? resetTextStyle(x, '#e9b94f')
  : x.type === 'shape' ? resetShapeStyle(x, '#e9b94f') : x);
after = after.map(x => resetElementEffects(x));
after = resetLayers(after);
assert.equal(after.length, template.length, 'all resets: element count preserved');
assert.deepEqual(after.map(x => x.id), template.map(x => x.id), 'all resets: layer order preserved');
assert.deepEqual(after.filter(x => x.type === 'text').map(x => x.text),
  ['البحرية', 'عطور', 'الوزن الصافي · صنع في عُمان'], 'all resets: texts preserved');
// 0.7.43: brand/sub are template texts, so element reset returns
// them to their first template geometry; unknown frame/note/photo
// keep their geometry exactly.
const firstGeometry = { brand: [110, 65, 680, undefined, 92], sub: [100, 175, 700, undefined, 32] };
for (let i = 0; i < template.length; i++) {
  const want = firstGeometry[template[i].id]
    || [template[i].x, template[i].y, template[i].width, template[i].height, template[i].fontSize];
  assert.deepEqual([after[i].x, after[i].y, after[i].width, after[i].height, after[i].fontSize],
    want, `all resets: geometry ${template[i].id}`);
  assert.equal(after[i].fill, template[i].fill, `all resets: fill ${template[i].id}`);
}
assert.equal(after[0].fill, '#f7ead2', 'template frame never becomes opaque brown/gold rectangle');
console.log('PASS all-resets regression: template count/texts/geometry/colours/order preserved');
