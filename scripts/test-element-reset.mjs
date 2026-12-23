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
  originalElementBorder, shapeResetPlan, stampElementGeometry,
} from '../src/editor/sectionResets.js';
import {
  FIELD_TEMPLATES, buildFieldTemplateItems, fitFieldTemplatePanels,
  fieldTemplateCanvasHeight,
} from '../src/editor/fieldTemplates.js';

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
assert.equal(elementResetPlan({ id: 'shape1700000000000', type: 'shape', shapeKind: 'rectangle', x: 350, y: 90, width: 200, height: 120, rotation: 0, opacity: 1, shadowBlur: 0, shadowColor: '#000000', stroke: '#f5dfaa', strokeWidth: 2 }).changed, false, 'screenshot state already-default');
// Missing fields count as defaults.
assert.equal(elementResetPlan({ id: 'brand', type: 'text', text: 'x', x: 110, y: 65, width: 680, fontSize: 92 }).changed, false, 'bare text already-default');
assert.equal(elementResetPlan({ id: 'brand', type: 'text', text: 'x', x: 110, y: 65, width: 680, fontSize: 92, rotation: 5 }).changed, true, 'rotated text changed');

// Other elements untouched + persistence round-trip.
const items = [dirty({ id: 'brand', type: 'text', text: 'أ', x: 1, y: 2, width: 300, fontSize: 40 }),
  dirty({ id: 'shape1700000000000', type: 'shape', shapeKind: 'ellipse', x: 3, y: 4, width: 90, height: 60, fill: '#111111' })];
const next = items.map((x, i) => i === 0 ? resetElementEffects(x) : x);
assert.deepEqual(next[1], items[1], 'other element untouched');
const reloaded = JSON.parse(JSON.stringify(next));
assert.deepEqual([reloaded[0].rotation, reloaded[0].opacity, reloaded[0].shadowBlur, reloaded[0].strokeWidth], [0, 1, 0, 0], 'reset persists after reload');

// Wiring: locked honest notice, changed/already notices, 4s visible.
const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
assert.ok(app.includes('elementResetPlan(active,`${canvasWidth}x${canvasHeight}`)'), 'reset uses changed/already plan for this board');
assert.ok(app.includes('shapeResetPlan(active,gold,`${canvasWidth}x${canvasHeight}`)'), 'shape reset uses board geometry');
assert.ok((app.match(/stampElementGeometry\(/g) || []).length >= 6, 'creation/duplicate/QR/signature/image/shape/text stamped');
assert.ok(app.includes('العنصر على الضبط الافتراضي أصلًا'), 'already-default notice wired');
assert.ok(/resetElement=\(\)=>\{if\(!active\)return;if\(active\.locked\)/.test(app), 'locked element honest notice, no fake success');
assert.ok(app.includes('إعادة الضبط الافتراضي للعنصر'), 'button label kept');
const i18n = readFileSync(new URL('../src/i18n.js', import.meta.url), 'utf8');
assert.ok(i18n.includes('The element is already at its defaults'), 'English already-default notice');
// 0.7.43, Hilal «ازحت عنصر من المحرر كيف اعيده الى موضعه الاول»
// then «لايعمل»: a MOVED element returns to its first position and
// size — every field template, both orientations, grown boards,
// legacy unstamped designs, paper/activity templates, added kinds.
const moveAway = (items, c) => items.map(x => x.id === c.id ? { ...x,
  x: x.x + 137, y: x.y + 89, width: Math.max(20, x.width * 0.6),
  ...(x.type === 'shape' || x.type === 'image'
    ? { height: Math.max(2, (x.height || 10) * 1.7) }
    : { fontSize: Math.max(12, (x.fontSize || 30) * 0.55) }),
  rotation: 17, userMovedElement: true, userMovedShape: x.type === 'shape',
  ...(/-panel$/.test(x.id) ? { userMovedPanel: true, userSizedPanel: true } : {}) } : x);
function assertReturns(label, canon, movedItems, id, W, CH, tolY = 2) {
  const c = canon.find(x => x.id === id), m = movedItems.find(x => x.id === id);
  // 0.7.49: fixed frame/title line cannot be moved; fit
  // itself re-places them canonically, so reset is a no-op.
  if (c.fixed) {
    const fitted = W ? fitFieldTemplatePanels(movedItems, W, CH) : movedItems;
    const fm = fitted.find(x => x.id === id);
    for (const k of ['x', 'y', 'width', 'height'])
      assert.ok(Math.abs(fm[k] - c[k]) < 2, `${label}/${id}: fixed ${k} restored by fit`);
    return fitted;
  }
  const plan = c.type === 'shape'
    ? shapeResetPlan(m, '#e9b94f', W ? `${W}x${CH}` : undefined)
    : elementResetPlan(m, W ? `${W}x${CH}` : undefined);
  assert.equal(plan.changed, true, `${label}/${id}: moved element reset reports changed`);
  let after = movedItems.map(x => x.id === id ? { ...x, ...plan.patch } : x);
  if (W) after = fitFieldTemplatePanels(after, W, CH);
  const a = after.find(x => x.id === id);
  for (const k of ['x', 'y', 'width', ...(c.type === 'shape' || c.type === 'image' ? ['height'] : []),
      ...(c.type === 'text' ? ['fontSize'] : [])])
    assert.ok(Math.abs(a[k] - c[k]) < (k === 'y' ? tolY : 2), `${label}/${id}: ${k} returns ${a[k]} vs ${c[k]}`);
  assert.equal(a.rotation || 0, 0, `${label}/${id}: rotation 0`);
  if (c.type === 'text') assert.equal(a.text, c.text, `${label}/${id}: words kept`);
  return after;
}
let movedCount = 0;
for (const t of FIELD_TEMPLATES) {
  const H = fieldTemplateCanvasHeight(t);
  for (const [W, CH] of [[900, H], [900, Math.round(H * 1.8)],
      [1350, Math.round(H * 1.5)], [900, 300], [900, 1200]]) {
    const settle = (items) => fitFieldTemplatePanels(
      fitFieldTemplatePanels(fitFieldTemplatePanels(items, W, CH), W, CH), W, CH);
    const canon = settle(buildFieldTemplateItems(t, {}));
    for (const c of canon) {
      assertReturns(`${t.id} ${W}x${CH}`, canon, moveAway(canon, c), c.id, W, CH);
      movedCount++;
    }
  }
  // Legacy design saved before stamping: unmoved on load (A) and
  // already moved when saved (B), both orientations.
  for (const [W, CH] of [[900, H], [900, 1200]]) {
    const settle = (items) => fitFieldTemplatePanels(
      fitFieldTemplatePanels(fitFieldTemplatePanels(items, W, CH), W, CH), W, CH);
    const canon = settle(buildFieldTemplateItems(t, {}));
    const legacy = canon.map(x => {
      const e = { ...(x.effectDefaults || {}) }; delete e.geometry;
      return { ...x, effectDefaults: e };
    });
    const canonA = settle(legacy);
    for (const c of canonA) {
      assertReturns(`legacyA ${t.id} ${W}x${CH}`, canonA,
        moveAway(canonA, c), c.id, W, CH);
      movedCount++;
    }
    for (const c of canon) {
      // Legacy already-moved: load fit may have shifted a
      // neighbour, so spacing repair can nudge y a little to
      // avoid overlap; x/width/font/height return exact.
      assertReturns(`legacyB ${t.id} ${W}x${CH}`, canon,
        fitFieldTemplatePanels(moveAway(legacy, c), W, CH), c.id, W, CH, 40);
      movedCount++;
    }
  }
}
for (const t of PAPER_TEMPLATES) {
  const canon = buildPaperTemplateItems(t, {});
  for (const c of canon) { assertReturns(`paper ${t.id}`, canon, moveAway(canon, c), c.id); movedCount++; }
}
for (const t of TEMPLATE_VARIANTS) {
  const canon = buildActivityTemplateItems(t);
  for (const c of canon) { assertReturns(`activity ${t.id}`, canon, moveAway(canon, c), c.id); movedCount++; }
}
const addedKinds = [
  stampElementGeometry({ id: 'shape1700000000000', type: 'shape', shapeKind: 'star', x: 350, y: 90, width: 200, height: 120, fill: '#123456' }, '900x600'),
  stampElementGeometry({ id: 'img1700000000000', type: 'image', src: 'data:,', x: 930, y: 60, width: 280, height: 180 }, '1350x600'),
  stampElementGeometry({ id: 'signature1700000000000', type: 'image', signature: true, src: 'data:,', x: 290, y: 330, width: 320, height: 112 }, '900x600'),
  stampElementGeometry({ id: 'location-qr1700000000000', type: 'image', src: 'data:,', x: 350, y: 80, width: 180, height: 180 }, '900x600'),
  stampElementGeometry({ id: 'copy1700000000000', type: 'text', text: 'نسخة', x: 424, y: 209, width: 340, fontSize: 42, textDefaults: { x: 424, y: 209, width: 340, fontSize: 42 } }, '900x600'),
  { id: 'shape1700000000001', type: 'shape', shapeKind: 'rectangle', x: 350, y: 90, width: 200, height: 120 },
  { id: 'txt1700000000001', type: 'text', text: 'نص', x: 280, y: 120, width: 340, fontSize: 42 },
  { id: 'img1700000000001', type: 'image', src: 'data:,', x: 300, y: 60, width: 280, height: 180 },
  { id: 'location-qr1700000000001', type: 'image', src: 'data:,', x: 350, y: 80, width: 180, height: 180 },
];
for (const c of addedKinds) { assertReturns('added', [c], moveAway([c], c), c.id); movedCount++; }
// Resetting one moved element leaves a deliberately moved neighbour.
{
  const t = FIELD_TEMPLATES[0], H = fieldTemplateCanvasHeight(t);
  const canon = fitFieldTemplatePanels(fitFieldTemplatePanels(
    fitFieldTemplatePanels(buildFieldTemplateItems(t, {}), 900, H), 900, H), 900, H);
  const title = canon.find(x => x.id.endsWith('-title'));
  const sub = canon.find(x => x.id.endsWith('-pill'));
  let items = moveAway(moveAway(canon, title), sub);
  const neighbour = items.find(x => x.id === sub.id);
  const after = assertReturns('neighbour', canon, items, title.id, 900, H);
  const n = after.find(x => x.id === sub.id);
  assert.deepEqual([n.x, n.y, n.width], [neighbour.x, neighbour.y, neighbour.width],
    'deliberately moved neighbour untouched by reset');
  // Persistence: returned geometry survives save/reload + refit.
  const reloaded = fitFieldTemplatePanels(JSON.parse(JSON.stringify(after)), 900, H);
  const rt = reloaded.find(x => x.id === title.id);
  assert.ok(Math.abs(rt.x - title.x) < 2 && Math.abs(rt.y - title.y) < 2,
    'returned position persists after reload');
}
console.log(`PASS element reset moved-return: ${movedCount} moved cases return to first position/size (all fields/templates/orientations/legacy/added)`);
console.log(`PASS element reset: ${count} template elements + all added kinds, rotation/opacity/shadow/border original, changed/already honest, locked notice, others untouched`);
