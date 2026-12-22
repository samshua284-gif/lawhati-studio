// 0.7.32, Hilal's video: «عند تحريك العرض تتحرك صورة المشروع
// اريد تتحرك ايضا عند ضغط تحريك عنصر» — in Pan View dragging
// moves the whole project, in Move element the same drag on his
// fabric design (gradient band extended over the whole board)
// did nothing, because the board-cover shape grabbed the touch
// and is clamped to the board it covers. Rule for every field,
// template and orientation: dragging the board-cover project
// surface in Move element pans the project exactly as Pan View
// (same movePan/dragCanvasScroll), without switching mode and
// without moving any element; writing, photos and smaller
// elements above it still move themselves; a band that does not
// cover the board still drags as an element (his measurement);
// a tap on the cover still selects it, handles still resize it.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { boardCoverPanTarget, pickShapeDragTarget } from '../src/editor/shapeDrag.js';
import { dragCanvasScroll } from '../src/editor/canvasPan.js';
import { FIELD_TEMPLATES, buildFieldTemplateItems, fieldTemplateCanvasHeight } from '../src/editor/fieldTemplates.js';

let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
assert.equal(JSON.parse(readFileSync('package.json', 'utf8')).version, '0.7.43');

// Every field template, both orientations (board height as built
// and the swapped portrait/landscape height): the template's own
// panel extended over the whole board — Hilal's saved fabric —
// is a project-pan surface, never an element drag.
for (const t of FIELD_TEMPLATES) {
  const H = fieldTemplateCanvasHeight(t);
  for (const [W, HH] of [[900, H], [900, H >= 900 ? 500 : 1273]]) {
    const items = buildFieldTemplateItems(t, {});
    const panel = items.find(it => it.id === `${t.id}-panel`);
    const cover = panel
      ? { ...panel, x: 0, y: 0, width: W, height: HH }
      : { id: `${t.id}-cover`, type: 'shape', shapeKind: 'rectangle', x: 0, y: 0, width: W, height: HH };
    const withCover = [cover, ...items.filter(it => it.id !== cover.id)];
    const opts = { canvasWidth: W, canvasHeight: HH };
    ok(boardCoverPanTarget(withCover, { ...opts, targetId: cover.id }) === cover,
      `${t.id} ${W}x${HH}: cover drag pans project in Move element`);
    ok(boardCoverPanTarget(withCover, { ...opts, selectedId: cover.id, targetKind: 'back' }) === cover,
      `${t.id} ${W}x${HH}: cover handles-box drag pans project`);
    ok(pickShapeDragTarget(withCover, { x: W / 2, y: HH / 2 },
      { ...opts, targetId: cover.id, selectedId: cover.id }) !== cover,
      `${t.id} ${W}x${HH}: cover never drags as element body`);
    // Writing / smaller elements above the cover keep their drag.
    const title = items.find(it => it.type === 'text');
    if (title) ok(boardCoverPanTarget(withCover, { ...opts, targetId: title.id }) === null,
      `${t.id} ${W}x${HH}: writing press is not a project pan`);
    const small = items.find(it => it.type === 'shape' && it.id !== cover.id
      && it.width < W * 0.8);
    if (small) ok(boardCoverPanTarget(withCover, { ...opts, targetId: small.id }) === null,
      `${t.id} ${W}x${HH}: smaller element press is not a project pan`);
    // The un-extended band (16% of the board) still drags as an
    // element — his band measurement is untouched.
    if (panel) {
      ok(boardCoverPanTarget(items, { ...opts, targetId: panel.id }) === null,
        `${t.id} ${W}x${HH}: plain band is not a project pan`);
      ok(pickShapeDragTarget(items, { x: panel.x + panel.width / 2, y: panel.y + panel.height / 2 },
        { ...opts, targetId: panel.id }) === panel,
        `${t.id} ${W}x${HH}: plain band still drags as element`);
    }
  }
}

// Locked cover still pans (tap selects it for unlocking);
// frozen/hidden cover is tap-through, no pan claim.
const cover = { id: 'c', type: 'shape', shapeKind: 'rectangle', x: 0, y: 0, width: 900, height: 900 };
ok(boardCoverPanTarget([{ ...cover, locked: true }], { targetId: 'c', canvasWidth: 900, canvasHeight: 900 })?.id === 'c',
  'locked cover drag pans project');
ok(boardCoverPanTarget([{ ...cover, frozen: true }], { targetId: 'c', canvasWidth: 900, canvasHeight: 900, isFrozen: it => !!it.frozen }) === null,
  'frozen cover tap-through');
ok(boardCoverPanTarget([{ ...cover, hidden: true }], { targetId: 'c', canvasWidth: 900, canvasHeight: 900 }) === null,
  'hidden cover no pan');
ok(boardCoverPanTarget([cover], { targetId: null, canvasWidth: 900, canvasHeight: 900 }) === null,
  'no target no pan');

// The pan itself is the Pan View pan: board follows the finger
// both ways, clamped at the edges (shared dragCanvasScroll).
const start = { left: 100, top: 50 };
ok(dragCanvasScroll(start, 40, 0, { maxLeft: 300, maxTop: 300 }).left === 60, 'drag right moves project right');
ok(dragCanvasScroll(start, -40, 0, { maxLeft: 300, maxTop: 300 }).left === 140, 'drag left moves project left');
ok(dragCanvasScroll(start, 0, 30, { maxLeft: 300, maxTop: 300 }).top === 20, 'drag down moves project down');
ok(dragCanvasScroll(start, 0, -30, { maxLeft: 300, maxTop: 300 }).top === 80, 'drag up moves project up');

// Wiring: Move element cover press starts the shared pan with a
// tap-select, mode is never switched, anchors keep resizing.
const dc = readFileSync(new URL('../src/editor/DesignCanvas.jsx', import.meta.url), 'utf8');
ok(dc.includes('boardCoverPanTarget(items,{selectedId:selected'), 'cover pan wired in stage press');
ok(dc.includes('if(cover){e.cancelBubble=true;startPan(e,cover.id);return;}'), 'cover drag starts shared pan');
ok(dc.includes('pan.tapSelectId') && dc.includes('setSelected(pan.tapSelectId)'), 'cover tap still selects');
ok(dc.includes("if(isAnchor){suppressPickRef.current=performance.now()+600;return;}"), 'handles still resize, never pan');
ok(!dc.includes("setMode('pan')"), 'no forced mode switch');
console.log(`test-move-element-board-pan: ${n} PASS`);
