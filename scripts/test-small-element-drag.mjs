// 0.7.33, Hilal: «جيد نجح ، لكن هذا العنصر الصغير لايتحرك الا بعد
// تكبيره» — 0.7.32 project-pan in Move element succeeded, but the
// small white dot over the board-cover band only moved after he
// enlarged it: a finger missing the tiny ellipse landed on the
// cover beneath and panned the project. Rule for every field,
// template and orientation: a small/thin element gets a
// finger-sized invisible hit area (48 screen px) so it drags at
// its own size, visual size and his measurements unchanged; a
// press clear of it still pans the project (0.7.32), writing and
// larger elements above keep their drag, locked/frozen/hidden
// stay tap-through, handles still resize.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pickShapeDragTarget, dragShapePosition, pointInShape, shapeBox, smallShapeHitPad, SMALL_SHAPE_TOUCH_PX } from '../src/editor/shapeDrag.js';
import { FIELD_TEMPLATES, buildFieldTemplateItems, fieldTemplateCanvasHeight } from '../src/editor/fieldTemplates.js';

let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
assert.equal(JSON.parse(readFileSync('package.json', 'utf8')).version, '0.7.44');
ok(SMALL_SHAPE_TOUCH_PX === 48, 'finger-sized 48px touch target');

const DS = 0.9; // phone display scale near his 125% screenshot
for (const t of FIELD_TEMPLATES) {
  const H = fieldTemplateCanvasHeight(t);
  for (const [W, HH] of [[900, H], [900, H >= 900 ? 500 : 1273]]) {
    const items = buildFieldTemplateItems(t, {});
    const panel = items.find(it => it.id === `${t.id}-panel`);
    const cover = panel
      ? { ...panel, x: 0, y: 0, width: W, height: HH }
      : { id: `${t.id}-cover`, type: 'shape', shapeKind: 'rectangle', x: 0, y: 0, width: W, height: HH };
    // His small dot, and every shape kind the template carries,
    // shrunk to dot size: each must drag without enlarging.
    const kinds = [...new Set(['ellipse', ...items.filter(it => it.type === 'shape').map(it => it.shapeKind || 'rectangle')])];
    for (const kind of kinds) {
      const centered = ['ellipse', 'triangle', 'star'].includes(kind);
      const dot = { id: 'dot', type: 'shape', shapeKind: kind, x: centered ? 90 : 74, y: centered ? 70 : 64, width: 32, height: 12 };
      const withDot = [cover, dot];
      const box = shapeBox(dot);
      const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
      const opts = { canvasWidth: W, canvasHeight: HH, displayScale: DS };
      // Exact press on the dot itself.
      ok(pickShapeDragTarget(withDot, { x: cx, y: cy }, { ...opts, targetId: 'dot' }) === dot,
        `${t.id} ${kind} ${W}x${HH}: exact press drags small element`);
      // Finger misses the tiny body by ~10 screen px, lands on the
      // cover beneath: still the dot, never the project pan.
      const miss = { x: cx, y: cy + box.height / 2 + 10 / DS };
      if (kind !== 'line' && kind !== 'arrow') ok(!pointInShape(dot, miss), `${t.id} ${kind}: miss is outside the real body`); // line/arrow already carry a 22-unit touch band
      ok(pickShapeDragTarget(withDot, miss, { ...opts, targetId: cover.id }) === dot,
        `${t.id} ${kind} ${W}x${HH}: near miss on cover drags small element, no enlarge needed`);
      const missX = { x: cx + box.width / 2 + 6 / DS, y: cy };
      ok(pickShapeDragTarget(withDot, missX, { ...opts, targetId: cover.id }) === dot,
        `${t.id} ${kind} ${W}x${HH}: side near miss drags small element`);
      // Press clear of the hit area: no claim, project pan stands.
      ok(pickShapeDragTarget(withDot, { x: W / 2, y: HH / 2 }, { ...opts, targetId: cover.id }) === null,
        `${t.id} ${kind} ${W}x${HH}: clear press still pans project`);
      // Hit area is exactly finger-sized on screen, size untouched.
      const pad = smallShapeHitPad(dot, DS);
      ok(Math.abs((box.width + 2 * pad.x) * DS - 48) < 0.01 || pad.x === 0, `${t.id} ${kind}: hit width 48px`);
      ok(Math.abs((box.height + 2 * pad.y) * DS - 48) < 0.01, `${t.id} ${kind}: hit height 48px`);
      // Drag moves only x/y, clamped inside the board.
      const pos = dragShapePosition({ x: 0, y: 0 }, { x: 90, y: 45 }, { x: dot.x, y: dot.y }, dot, W, HH, DS);
      ok(pos.x > dot.x && pos.y > dot.y, `${t.id} ${kind}: small element follows finger`);
      ok(dot.width === 32 && dot.height === 12, `${t.id} ${kind}: his size unchanged`);
    }
  }
}

// Large shapes get no pad: a miss beside them claims nothing.
const big = { id: 'big', type: 'shape', shapeKind: 'rectangle', x: 300, y: 200, width: 300, height: 200 };
ok(smallShapeHitPad(big, DS).x === 0 && smallShapeHitPad(big, DS).y === 0, 'large shape no pad');
ok(pickShapeDragTarget([big], { x: 290, y: 300 }, { targetId: null, canvasWidth: 900, canvasHeight: 900, displayScale: DS }) === null,
  'miss beside large shape claims nothing');
// Thin wide bar (accent bar): height padded, width not.
const bar = { id: 'bar', type: 'shape', shapeKind: 'rectangle', x: 300, y: 800, width: 300, height: 10 };
ok(smallShapeHitPad(bar, DS).x === 0 && smallShapeHitPad(bar, DS).y > 0, 'thin bar padded vertically only');
ok(pickShapeDragTarget([{ id: 'c', type: 'shape', shapeKind: 'rectangle', x: 0, y: 0, width: 900, height: 900 }, bar],
  { x: 450, y: 800 - 8 / DS }, { targetId: 'c', canvasWidth: 900, canvasHeight: 900, displayScale: DS }) === bar,
  'near miss above thin bar drags the bar');
// Nearest small element wins a padded overlap; exact beats padded.
const cover = { id: 'c', type: 'shape', shapeKind: 'rectangle', x: 0, y: 0, width: 900, height: 900 };
const d1 = { id: 'd1', type: 'shape', shapeKind: 'ellipse', x: 100, y: 100, width: 24, height: 12 };
const d2 = { id: 'd2', type: 'shape', shapeKind: 'ellipse', x: 140, y: 100, width: 24, height: 12 };
ok(pickShapeDragTarget([cover, d1, d2], { x: 132, y: 100 }, { targetId: 'c', canvasWidth: 900, canvasHeight: 900, displayScale: DS }) === d2,
  'nearest small element wins');
// Locked/frozen/hidden small element: tap-through, no drag claim.
for (const extra of [{ locked: true }, { hidden: true }]) {
  ok(pickShapeDragTarget([cover, { ...d1, ...extra }], { x: 100, y: 118 },
    { targetId: 'c', canvasWidth: 900, canvasHeight: 900, displayScale: DS }) === null,
    `small element ${Object.keys(extra)[0]} not dragged`);
}
ok(pickShapeDragTarget([cover, { ...d1, frozen: true }], { x: 100, y: 118 },
  { targetId: 'c', canvasWidth: 900, canvasHeight: 900, displayScale: DS, isFrozen: it => !!it.frozen }) === null,
  'frozen small element tap-through');
// Writing above the dot keeps its drag (dot under text, unselected).
const txt = { id: 't', type: 'text', x: 60, y: 80, width: 200, fontSize: 24 };
ok(pickShapeDragTarget([cover, d1, txt], { x: 100, y: 118 },
  { targetId: 't', canvasWidth: 900, canvasHeight: 900, displayScale: DS }) === null,
  'writing above small element keeps drag');
// Selected small element drags from its handles box (back).
ok(pickShapeDragTarget([cover, d1], { x: 100, y: 118 },
  { selectedId: 'd1', targetId: '', canvasWidth: 900, canvasHeight: 900, displayScale: DS }) === d1,
  'selected small element claimed from handles box');

// Wiring: small claim before cover pan, displayScale passed,
// anchors still resize, cover pan itself untouched.
const dc = readFileSync(new URL('../src/editor/DesignCanvas.jsx', import.meta.url), 'utf8');
ok(dc.indexOf('const exact=exactPick(point,displayScale);') > -1
  && dc.indexOf('const exact=exactPick(point,displayScale);') < dc.indexOf('const cover=boardCoverPanTarget'),
  'small element claimed before project pan');
ok(dc.includes('displayScale,isFrozen:it=>frozenActive(it,thawed)});'), 'real display scale passed to hit pad');
ok(dc.includes("if(cover){e.cancelBubble=true;startPan(e,cover.id);return;}"), '0.7.32 cover pan preserved');
ok(dc.includes("if(isAnchor){suppressPickRef.current=performance.now()+600;return;}"), 'handles still resize');
ok(dc.includes("(target.name?.()||'')!=='back'"), 'handles-box drag allowed, anchors excluded');
console.log(`test-small-element-drag: ${n} PASS`);
