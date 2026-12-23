// 0.7.49, Hilal «جيد، لكن كان يوجد خط ثابت تحت اسم مؤسسة
// عبدالله لكنه اختفى وايضا تحريك العناصر لايعمل ومشكله في
// تكبير وتصغير العناصر» + «اجعلي القالب يحمل خط المربع
// الثابت من الأطراف مع شريط ملون في الاعلى»: every field
// template carries one fixed square frame line around its
// sides with the coloured band at the top and one fixed
// line under the title — fresh and saved, both orientations,
// grown frames. Fixed pieces are never picked/moved/resized.
// Moving: the selected element drags from inside its shown
// box; resizing: a finger-sized handle zone for normal
// elements, thin lines keep body-move.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FIELD_TEMPLATES, buildFieldTemplateItems,
  fieldTemplateCanvasHeight, fitFieldTemplatePanels,
  structuralPartOf } from '../src/editor/fieldTemplates.js';
import { pickExactElement, pointInElementBox,
  anchorPressAction } from '../src/editor/exactHit.js';

assert.equal(JSON.parse(readFileSync('package.json', 'utf8')).version, '0.7.49');
assert.equal(structuralPartOf('field-banner-classic-frame-frame-square'), 'frame-square');
assert.equal(structuralPartOf('field-banner-classic-frame-title-rule'), 'title-rule');

let cells = 0;
for (const t of FIELD_TEMPLATES) {
  const H = fieldTemplateCanvasHeight(t);
  for (const [W, CH] of [[900, H], [1575, Math.round(H * 1.75)],
    [900, H * 3], [900, H * 2], [1800, H * 2]]) {
    cells++;
    const fresh = buildFieldTemplateItems(t, {});
    // Saved pre-0.7.49 design: no fixed pieces at all, plus a
    // moved/resized/hidden copy of each to be re-placed.
    const saved = fresh.filter((x) => !x.id.endsWith('-frame-square')
      && !x.id.endsWith('-title-rule'));
    const junk = [
      { id: `${t.id}-frame-square`, type: 'shape', shapeKind: 'rectangle',
        x: 200, y: 90, width: 200, height: 90, fill: '#ff0000',
        stroke: '#ff0000', strokeWidth: 9, hidden: true },
      { id: `${t.id}-title-rule`, type: 'shape', shapeKind: 'line',
        x: 0, y: 0, width: 900, height: 80, fill: '#ff0000',
        stroke: '#ff0000', strokeWidth: 9, rotation: 30 },
    ];
    for (const input of [fresh, saved, [...saved, ...junk]]) {
      const items = fitFieldTemplatePanels(input, W, CH);
      const frames = items.filter((x) => x.id === `${t.id}-frame-square`);
      const rules = items.filter((x) => x.id === `${t.id}-title-rule`);
      const panels = items.filter((x) => x.id === `${t.id}-panel`);
      const title = items.find((x) => x.id === `${t.id}-title`);
      const sub = items.find((x) => x.id === `${t.id}-sub`);
      assert.equal(frames.length, 1, `${t.id} ${W}x${CH}: one fixed square frame`);
      assert.equal(rules.length, 1, `${t.id} ${W}x${CH}: one fixed title line`);
      assert.equal(panels.length, 1, `${t.id} ${W}x${CH}: one coloured band`);
      assert.equal(panels[0].y, 0, `${t.id} ${W}x${CH}: band at top`);
      const f = frames[0], r = rules[0];
      assert.ok(f.fixed && f.locked && !f.hidden, `${t.id}: frame fixed`);
      assert.ok(r.fixed && r.locked && !r.hidden, `${t.id}: title line fixed`);
      assert.equal(f.fill, 'rgba(0,0,0,0)', `${t.id}: frame is a line, not a band`);
      assert.ok(f.x > 0 && f.y > 0 && f.x + f.width < W && f.y + f.height < CH,
        `${t.id} ${W}x${CH}: frame inside all sides`);
      assert.ok(f.width > W * 0.8 && f.height > CH * 0.7,
        `${t.id} ${W}x${CH}: frame spans the sides`);
      assert.ok(r.y > title.y + title.fontSize * 0.9,
        `${t.id} ${W}x${CH}: line under the title`);
      if (sub) assert.ok(r.y < sub.y + sub.fontSize,
        `${t.id} ${W}x${CH}: line above the sub line`);
      assert.equal(r.height, 1, `${t.id}: title line thin`);
      assert.equal(r.rotation || 0, 0, `${t.id}: title line horizontal`);
      // Fixed pieces never picked, even dead-on.
      assert.notEqual(pickExactElement(items, { x: f.x, y: CH / 2 },
        { canvasWidth: W, canvasHeight: CH, displayScale: 0.4 })?.id, f.id,
        `${t.id}: frame never picked`);
      assert.notEqual(pickExactElement(items, { x: W / 2, y: r.y },
        { canvasWidth: W, canvasHeight: CH, displayScale: 0.4 })?.id, r.id,
        `${t.id}: title line never picked`);
      // Idempotent refit.
      const again = fitFieldTemplatePanels(items, W, CH);
      const geom = (list) => list.map((x) => [x.id, x.x, x.y, x.width,
        x.height ?? null, x.fontSize ?? null]);
      assert.deepEqual(geom(again), geom(items),
        `${t.id} ${W}x${CH}: refit geometry idempotent`);
    }
  }
}
assert.equal(cells, 100, '0.7.49 fixed-frame matrix cells');

// Move: selected element box press (beside glyphs) is inside
// its box; unselected beside press still picks nothing exact.
const word = { id: 't', type: 'text', text: 'نور', x: 90, y: 100,
  width: 720, fontSize: 40, align: 'center', lineHeight: 1.2 };
assert.ok(pointInElementBox(word, { x: 100, y: 120 }),
  'selected word box press inside box');
assert.equal(pickExactElement([word], { x: 100, y: 120 },
  { canvasWidth: 900, canvasHeight: 300, displayScale: 0.4 }), null,
  'unselected beside press picks nothing');
const rect = { id: 'r', type: 'shape', shapeKind: 'ellipse',
  x: 450, y: 150, width: 300, height: 200 };
assert.ok(pointInElementBox(rect, { x: 310, y: 60 }),
  'selected shape box corner inside box');

// Resize: finger-sized handle zone for normal elements;
// thin line body still moves, its visible ends resize.
const centre = { x: 200, y: 100 };
for (const item of [word, rect,
  { id: 'i', type: 'image', x: 100, y: 100, width: 300, height: 200 }]) {
  assert.equal(anchorPressAction('bottom-right', { x: 213, y: 112 },
    centre, 11, item, 0.4), false, `${item.type} finger handle press resizes`);
  assert.equal(anchorPressAction('bottom-right', { x: 221, y: 100 },
    centre, 11, item, 0.4), true, `${item.type} body beyond handle moves`);
}
const thin = { id: 'l', type: 'shape', shapeKind: 'line',
  x: 300, y: 120, width: 300, height: 1, strokeWidth: 3 };
assert.equal(anchorPressAction('middle-right', { x: 212, y: 100 },
  centre, 11, thin, 0.4), true, 'thin line body in band moves');
assert.equal(anchorPressAction('middle-right', centre,
  centre, 11, thin, 0.4), false, 'thin line visible end resizes');
assert.equal(anchorPressAction('top-center', centre,
  centre, 11, thin, 0.4), true, 'thin line centre anchor moves');

// Wiring: selected-box drag + stale transform cleared.
const dc = readFileSync(new URL('../src/editor/DesignCanvas.jsx', import.meta.url), 'utf8');
assert.ok(dc.includes('dragSelectedBox'), 'selected box drag wired');
assert.ok(dc.includes('pointInElementBox(selItem'), 'selected box geometry wired');
assert.ok(dc.includes('textTransformRef.current=null;'),
  'stopped transform state cleared');
const cache = readFileSync(new URL('../src/editor/printStripCache.js', import.meta.url), 'utf8');
assert.match(cache, /v: 49,/, 'strip cache key v49');
console.log(`PASS fixed frame + move/resize: one fixed square frame + top band + fixed title line in 20 templates x 5 sizes/orientations, fresh + saved, never picked; selected box drags, finger handle resizes, thin line moves`);
