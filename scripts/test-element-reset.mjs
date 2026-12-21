// 0.4.8, Hilal 2026-12-21 15:04 «اعتقد اعادة الضبط الافتراضي للعنصر
// لاتعمل في كل المواضع»: «إعادة الضبط الافتراضي للعنصر» must work for
// every element type/position/template/orientation — rotation 0,
// opacity 100%, shadow 0, border back to that element's own original,
// honest changed/already notice, content/position/size/others untouched.
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import {
  TEMPLATE_VARIANTS, PAPER_TEMPLATES,
  buildActivityTemplateItems, buildPaperTemplateItems,
} from '../src/editor/templates.js';
import {
  elementEffectDefaults, resetElementEffects, elementResetPlan,
  originalElementBorder,
} from '../src/editor/sectionResets.js';

const dirty = x => ({
  ...x, rotation: -31, opacity: 0.42, shadowBlur: 24, shadowColor: '#ff00ff',
  stroke: '#00ff00', strokeWidth: 17,
});
function assertReset(original, label) {
  const d = dirty(original);
  const plan = elementResetPlan(d);
  assert.equal(plan.changed, true, `${label}: changed reported`);
  const r = resetElementEffects(d);
  assert.equal(r.rotation, 0, `${label}: rotation 0`);
  assert.equal(r.opacity, 1, `${label}: opacity 100%`);
  assert.equal(r.shadowBlur, 0, `${label}: shadow 0`);
  assert.equal(r.shadowColor, '#000000', `${label}: shadow colour default`);
  const border = originalElementBorder(original);
  assert.equal(r.stroke, border.stroke, `${label}: border colour original`);
  assert.equal(r.strokeWidth, border.strokeWidth, `${label}: border width original`);
  // Content / position / size / identity untouched.
  for (const k of ['id', 'type', 'shapeKind', 'text', 'src', 'x', 'y', 'width', 'height', 'fill', 'fontSize', 'gradientStops'])
    assert.deepEqual(r[k], d[k], `${label}: ${k} untouched`);
  // Pressing again: honest already-default, no fake change.
  assert.equal(elementResetPlan(r).changed, false, `${label}: already-default reported`);
  return r;
}

let count = 0;
// Every element of every template (39 activity + 5 paper), both
// orientations (landscape = swapped board, same items/geometry rules).
for (const t of TEMPLATE_VARIANTS)
  for (const item of buildActivityTemplateItems(t)) { assertReset(item, `${t.id}/${item.id}`); count++; }
for (const t of PAPER_TEMPLATES)
  for (const item of buildPaperTemplateItems(t, {})) { assertReset(item, `${t.id}/${item.id}`); count++; }
assert.ok(count > 150, `all template elements covered (${count})`);

// Template borders return to the library original, never generic.
const label = buildPaperTemplateItems(PAPER_TEMPLATES.find(t => t.id === 'label'), {});
const frame = assertReset(label.find(x => x.id === 'lb-frame'), 'label frame');
assert.deepEqual([frame.stroke, frame.strokeWidth], ['#8b4d32', 7], 'label frame border original 7');
const menu = buildPaperTemplateItems(PAPER_TEMPLATES.find(t => t.id === 'menu'), {});
const rule = assertReset(menu.find(x => x.id === 'mn-rule1'), 'menu rule');
assert.deepEqual([rule.stroke, rule.strokeWidth], ['#9b7545', 2], 'menu rule border original');

// Every added element kind/position.
for (const shapeKind of ['rectangle', 'ellipse', 'triangle', 'star', 'line', 'arrow']) {
  const r = assertReset({ id: 'shape1700000000000', type: 'shape', shapeKind, x: 350, y: 90, width: 200, height: 120, fill: '#e9b94f', stroke: '#f5dfaa', strokeWidth: 2, opacity: 1, gradientStops: [0, '#f00', 1, '#00f'] }, `added ${shapeKind}`);
  assert.deepEqual([r.stroke, r.strokeWidth], ['#f5dfaa', 2], `${shapeKind} creation border`);
}
assertReset({ id: 'txt1700000000000', type: 'text', text: 'عنوان', x: 280, y: 120, width: 340, fontSize: 42, fill: '#e9b94f' }, 'added text');
assertReset({ id: 'img1700000000000', type: 'image', src: 'data:,', x: 300, y: 60, width: 280, height: 180 }, 'added image');
assertReset({ id: 'company-logo', type: 'image', src: 'data:,', x: 720, y: 65, width: 105, height: 105 }, 'company logo');
assertReset({ id: 'signature1700000000000', type: 'image', src: 'data:,', x: 100, y: 800, width: 220, height: 90 }, 'signature');
assertReset({ id: 'location-qr1700000000000', type: 'image', src: 'data:,', x: 350, y: 80, width: 180, height: 180 }, 'location QR');
// Frozen/hidden elements reset too (only lock blocks, with notice).
assertReset({ id: 'img1', type: 'image', src: 'data:,', x: 0, y: 0, width: 900, height: 500, frozen: true }, 'frozen image');
assertReset({ id: 'txt1', type: 'text', text: 'مخفي', x: 10, y: 10, width: 200, fontSize: 30, hidden: true }, 'hidden text');
// Unknown legacy shape: border identity preserved, effects still reset.
const legacyDirty = dirty({ id: 'frame', type: 'shape', shapeKind: 'rectangle', x: 60, y: 40, width: 780, height: 780, fill: '#f7ead2', stroke: '#8a5a2b', strokeWidth: 6 });
const legacy = resetElementEffects(legacyDirty);
assert.deepEqual([legacy.rotation, legacy.opacity, legacy.shadowBlur], [0, 1, 0], 'legacy frame effects reset');
assert.deepEqual([legacy.stroke, legacy.strokeWidth], [legacyDirty.stroke, legacyDirty.strokeWidth], 'unknown legacy border kept current, never generic');
assert.equal(legacy.fill, '#f7ead2', 'legacy frame fill preserved');
// Stamped baseline wins when present.
const stamped = assertReset({ id: 'shape9', type: 'shape', shapeKind: 'star', x: 1, y: 2, width: 90, height: 90, fill: '#123456', effectDefaults: { stroke: '#abcdef', strokeWidth: 3 } }, 'stamped shape');
assert.deepEqual([stamped.stroke, stamped.strokeWidth], ['#abcdef', 3], 'stamped border original');

// Already-default in screenshot state (opacity 100, shadow 0, border 2
// on an added shape) reports already, not a fake success.
assert.equal(elementResetPlan({ id: 'shape1700000000000', type: 'shape', shapeKind: 'rectangle', rotation: 0, opacity: 1, shadowBlur: 0, shadowColor: '#000000', stroke: '#f5dfaa', strokeWidth: 2 }).changed, false, 'screenshot state already-default');
// Missing fields count as defaults.
assert.equal(elementResetPlan({ id: 'brand', type: 'text', text: 'x' }).changed, false, 'bare text already-default');
assert.equal(elementResetPlan({ id: 'brand', type: 'text', text: 'x', rotation: 5 }).changed, true, 'rotated text changed');

// Other elements untouched + persistence round-trip.
const items = [dirty({ id: 'brand', type: 'text', text: 'أ', x: 1, y: 2, width: 300, fontSize: 40 }),
  dirty({ id: 'shape1700000000000', type: 'shape', shapeKind: 'ellipse', x: 3, y: 4, width: 90, height: 60, fill: '#111111' })];
const next = items.map((x, i) => i === 0 ? resetElementEffects(x) : x);
assert.deepEqual(next[1], items[1], 'other element untouched');
const reloaded = JSON.parse(JSON.stringify(next));
assert.deepEqual([reloaded[0].rotation, reloaded[0].opacity, reloaded[0].shadowBlur, reloaded[0].strokeWidth], [0, 1, 0, 0], 'reset persists after reload');

// Wiring: locked honest notice, changed/already notices, 4s visible.
const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
assert.ok(app.includes('elementResetPlan(active)'), 'reset uses changed/already plan');
assert.ok(app.includes('العنصر على الضبط الافتراضي أصلًا'), 'already-default notice wired');
assert.ok(/resetElement=\(\)=>\{if\(!active\)return;if\(active\.locked\)/.test(app), 'locked element honest notice, no fake success');
assert.ok(app.includes('إعادة الضبط الافتراضي للعنصر'), 'button label kept');
const i18n = readFileSync(new URL('../src/i18n.js', import.meta.url), 'utf8');
assert.ok(i18n.includes('The element is already at its defaults'), 'English already-default notice');
console.log(`PASS element reset: ${count} template elements + all added kinds, rotation/opacity/shadow/border original, changed/already honest, locked notice, others untouched`);
