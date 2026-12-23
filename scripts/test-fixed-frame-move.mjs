// 0.7.49: one fixed square frame line around the sides with
// the coloured band at the top. 0.7.52, Hilal «عند ابعاد
// الاسم عن الخط بعدها الخط يذهب خلف الاسم تلقائيا ولا
// أستطيع تحريره»: the line under the title is ANCHORED to
// its template place — moving the name away never drags it
// after the name — separated below the name ink, and
// tapping the line itself edits it (move/resize/colour/
// hide/lock/delete persist). Fresh and saved (including a
// stuck pre-0.7.51 line and a fixed 0.7.51 line), both
// orientations, grown frames, every field/template. Moving:
// the selected element drags from inside its shown box;
// resizing: finger handle zone.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FIELD_TEMPLATES, buildFieldTemplateItems,
  fieldTemplateCanvasHeight, fitFieldTemplatePanels, titleInkBottom,
  structuralPartOf } from '../src/editor/fieldTemplates.js';
import { pickExactElement, pointInElementBox,
  anchorPressAction } from '../src/editor/exactHit.js';

assert.equal(JSON.parse(readFileSync('package.json', 'utf8')).version, '0.7.52');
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
      && !x.id.endsWith('-title-rule'))
      .map((x) => ({ ...x, topBandV: 49 })); // pre-0.7.50 saved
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
      assert.equal(rules.length, 1, `${t.id} ${W}x${CH}: one title line`);
      assert.equal(panels.length, 1, `${t.id} ${W}x${CH}: one coloured band`);
      assert.equal(panels[0].y, 0, `${t.id} ${W}x${CH}: band at top`);
      const f = frames[0], r = rules[0];
      assert.ok(f.fixed && f.locked && !f.hidden, `${t.id}: frame fixed`);
      assert.ok(!r.fixed && !r.locked && !r.hidden, `${t.id}: title line editable`);
      assert.equal(f.fill, 'rgba(0,0,0,0)', `${t.id}: frame is a line, not a band`);
      assert.ok(f.x > 0 && f.y > 0 && f.x + f.width < W && f.y + f.height < CH,
        `${t.id} ${W}x${CH}: frame inside all sides`);
      assert.ok(f.width > W * 0.8 && f.height > CH * 0.7,
        `${t.id} ${W}x${CH}: frame spans the sides`);
      assert.ok(r.y > titleInkBottom(title) + 7,
        `${t.id} ${W}x${CH}: line separated more below title ink (${r.y} vs ${Math.round(titleInkBottom(title))})`);
      if (sub) assert.ok(r.y < sub.y + sub.fontSize,
        `${t.id} ${W}x${CH}: line above the sub line`);
      assert.equal(r.height, 1, `${t.id}: title line thin`);
      assert.equal(r.rotation || 0, 0, `${t.id}: title line horizontal`);
      // Fixed frame never picked; the line itself is picked.
      assert.notEqual(pickExactElement(items, { x: f.x, y: CH / 2 },
        { canvasWidth: W, canvasHeight: CH, displayScale: 0.4 })?.id, f.id,
        `${t.id}: frame never picked`);
      assert.equal(pickExactElement(items, { x: r.x + r.width / 2, y: r.y },
        { canvasWidth: W, canvasHeight: CH, displayScale: 0.4 })?.id, r.id,
        `${t.id} ${W}x${CH}: title line picked on itself`);
      // Idempotent refit.
      const again = fitFieldTemplatePanels(items, W, CH);
      const geom = (list) => list.map((x) => [x.id, x.x, x.y, x.width,
        x.height ?? null, x.fontSize ?? null]);
      assert.deepEqual(geom(again), geom(items),
        `${t.id} ${W}x${CH}: refit geometry idempotent`);
    }
  }
}
assert.equal(cells, 100, '0.7.52 fixed-frame matrix cells');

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
assert.match(cache, /v: 52,/, 'strip cache key v52');

// Anchored + editable: moving the name never drags the
// line; editing the line persists; deletion stays deleted;
// a fixed 0.7.51 line migrates editable in place; a stuck
// pre-0.7.51 line is repaired separated + editable. All 20
// templates, landscape/portrait/grown.
for (const t of FIELD_TEMPLATES) {
  const H = fieldTemplateCanvasHeight(t);
  for (const [W, CH] of [[900, H], [900, H * 2], [1800, H * 2]]) {
    const base = fitFieldTemplatePanels(
      buildFieldTemplateItems(t, { name: 'مُؤسسة النور للتجارة', phone: '1' }), W, CH);
    const rule = base.find((x) => x.id === `${t.id}-title-rule`);
    const title = base.find((x) => x.id === `${t.id}-title`);
    assert.ok(rule.y > titleInkBottom(title) + title.fontSize * 0.11,
      `${t.id} ${W}x${CH}: separated more with Arabic line-height floor`);
    assert.ok(!rule.fixed && !rule.locked, `${t.id}: title line editable`);
    // Moving the name away (up, down, sideways) leaves the
    // line exactly at its anchored place.
    for (const [dx, dy] of [[0, -60], [0, 60], [-120, 0], [0, -20]]) {
      const moved = base.map((x) => x.id === title.id
        ? { ...x, x: x.x + dx, y: x.y + dy, userMovedElement: true } : x);
      const after = fitFieldTemplatePanels(moved, W, CH)
        .find((x) => x.id === rule.id);
      assert.deepEqual([after.x, after.y, after.width],
        [rule.x, rule.y, rule.width],
        `${t.id} ${W}x${CH}: line anchored when name moves ${dx},${dy}`);
    }
    // Editing the line itself persists across refits.
    const edited = base.map((x) => x.id === rule.id
      ? { ...x, x: x.x + 37, y: x.y + 29, width: Math.round(x.width * 0.7),
          fill: '#123456', stroke: '#123456',
          userMovedElement: true, userMovedShape: true } : x);
    const refit = fitFieldTemplatePanels(edited, W, CH)
      .find((x) => x.id === rule.id);
    assert.deepEqual([refit.x, refit.y, refit.width, refit.fill],
      [rule.x + 37, rule.y + 29, Math.round(rule.width * 0.7), '#123456'],
      `${t.id} ${W}x${CH}: edited title line persists`);
    // Its reset stamp still holds the anchored original.
    assert.equal(refit.effectDefaults.geometry.y, rule.y,
      `${t.id} ${W}x${CH}: line reset stamp is the anchor`);
    // Deletion while editable stays deleted.
    const deleted = fitFieldTemplatePanels(
      base.filter((x) => x.id !== rule.id), W, CH);
    assert.ok(!deleted.some((x) => x.id === rule.id),
      `${t.id} ${W}x${CH}: deleted title line stays deleted`);
    // A fixed/locked 0.7.51 line migrates editable, in place.
    const saved51 = base.map((x) => ({ ...x, topBandV: 51,
      ...(x.id === rule.id ? { fixed: true, locked: true } : {}) }));
    const migrated = fitFieldTemplatePanels(saved51, W, CH)
      .find((x) => x.id === rule.id);
    assert.ok(!migrated.fixed && !migrated.locked && migrated.y === rule.y,
      `${t.id} ${W}x${CH}: 0.7.51 fixed line migrates editable anchored`);
    // Old stuck line repaired separated + editable.
    const stuck = base.map((x) => ({ ...x, topBandV: 49,
      ...(x.id === rule.id ? { y: Math.round(title.y + title.fontSize * 1.18),
        fixed: true, locked: true, userMovedElement: undefined,
        userMovedShape: undefined } : {}) }));
    const repaired = fitFieldTemplatePanels(stuck, W, CH)
      .find((x) => x.id === rule.id);
    assert.ok(repaired.y > titleInkBottom(title) + title.fontSize * 0.11
      && !repaired.fixed && !repaired.locked,
      `${t.id} ${W}x${CH}: stuck line separated more + editable`);
    // An edited line scales proportionally with the board.
    const grown = fitFieldTemplatePanels(edited, W * 2, CH * 2)
      .find((x) => x.id === rule.id);
    assert.ok(Math.abs(grown.y - (rule.y + 29) * 2) <= 1
      && Math.abs(grown.width - Math.round(rule.width * 0.7) * 2) <= 1,
      `${t.id} ${W}x${CH}: edited line scales with board`);
  }
}
console.log(`PASS fixed frame + move/resize: one fixed square frame + top band + anchored editable title line separated below the name in 20 templates x 5 sizes/orientations, fresh + saved; moving the name never drags the line, editing/deleting the line persists, 0.7.51 fixed line migrates, stuck repaired; selected box drags, finger handle resizes, thin line moves`);
