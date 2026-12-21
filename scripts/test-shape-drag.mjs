// 0.4.6, Hilal: «عند وضع مستطيل تتحرك الكتابه خلفه ولايمكن تحريكه
// كاملا في اي اتجاه فقط بالمقابظ تصغير وتكبير» + «الإصلاح لكل أوضاع
// الشكل». Texts render above shapes, so his press on the rectangle
// dragged the writing behind. Prove: every shape kind drags whole
// body any direction, press over writing picks the shape, template
// shapes/board-cover/frozen/locked yield, text geometry untouched.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pickShapeDragTarget, dragShapePosition, pointInShape, shapeBox } from '../src/editor/shapeDrag.js';
import { frozenActive } from '../src/editor/imageFreeze.js';

let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const KINDS = ['rectangle', 'ellipse', 'triangle', 'star', 'line', 'arrow'];
// Both orientations: portrait board 900x1273, landscape 900x500.
for (const [W, H] of [[900, 1273], [900, 500]]) {
  for (const kind of KINDS) {
    const centered = ['ellipse', 'triangle', 'star'].includes(kind);
    const shape = { id: 's', type: 'shape', shapeKind: kind, x: centered ? 450 : 350, y: centered ? 260 : 200, width: 200, height: kind === 'line' || kind === 'arrow' ? 120 : 120, rotation: 0, gradientStops: [0, '#111', 1, '#eee'], shadowBlur: 9 };
    const text = { id: 't', type: 'text', x: 300, y: 150, width: 300, fontSize: 28, text: 'writing' };
    const items = [text, shape]; // shape added after writing, as Hilal placed it
    const box = shapeBox(shape);
    const press = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    ok(pointInShape(shape, press), `${kind} centre inside`);
    // Press hit the text above -> shape wins, in both orientations.
    const picked = pickShapeDragTarget(items, press, { selectedId: 's', targetId: 't', canvasWidth: W, canvasHeight: H });
    ok(picked === shape, `${kind} ${W}x${H} press over writing picks shape`);
    // Whole-body drag every direction at phone display scale.
    const ds = 0.38;
    for (const [dx, dy] of [[40,0],[-40,0],[0,40],[0,-40],[30,30],[-30,-30]]) {
      const orig = { x: shape.x, y: shape.y };
      const pos = dragShapePosition({ x: 100, y: 100 }, { x: 100 + dx, y: 100 + dy }, orig, shape, W, H, ds);
      ok(Math.sign(pos.x - orig.x) === Math.sign(dx) || dx === 0, `${kind} drag x ${dx}`);
      ok(Math.sign(pos.y - orig.y) === Math.sign(dy) || dy === 0, `${kind} drag y ${dy}`);
      ok(Math.abs((pos.x - orig.x) - dx / ds) < 0.01 && Math.abs((pos.y - orig.y) - dy / ds) < 0.01, `${kind} drag follows finger`);
    }
    // Clamped inside board, never lost off an edge.
    const far = dragShapePosition({ x: 0, y: 0 }, { x: 99999, y: 99999 }, { x: shape.x, y: shape.y }, shape, W, H, ds);
    const fb = shapeBox({ ...shape, ...far });
    ok(fb.x + fb.width <= W + 0.01 && fb.y + fb.height <= H + 0.01, `${kind} clamped bottom-right`);
    const far2 = dragShapePosition({ x: 0, y: 0 }, { x: -99999, y: -99999 }, { x: shape.x, y: shape.y }, shape, W, H, ds);
    const fb2 = shapeBox({ ...shape, ...far2 });
    ok(fb2.x >= -0.01 && fb2.y >= -0.01, `${kind} clamped top-left`);
    // Only x/y in the commit: size/rotation/gradient/effects intact,
    // and the text behind is a different item patch() never touches.
    ok(text.x === 300 && text.y === 150, `${kind} writing stays put`);
  }
}
// Template shape under writing yields to text; selected shape drags;
// board-cover frame never steals; frozen/locked tap-through.
const tpl = { id: 'band', type: 'shape', shapeKind: 'rectangle', x: 65, y: 395, width: 770, height: 58 };
const txt = { id: 't', type: 'text', x: 100, y: 400, width: 700, fontSize: 24 };
ok(pickShapeDragTarget([tpl, txt], { x: 450, y: 424 }, { targetId: 't', canvasWidth: 900, canvasHeight: 900 }) === null, 'template band yields to writing');
ok(pickShapeDragTarget([tpl, txt], { x: 450, y: 424 }, { targetId: 'band', canvasWidth: 900, canvasHeight: 900 }) === tpl, 'press on band itself drags it');
ok(pickShapeDragTarget([tpl, txt], { x: 450, y: 424 }, { selectedId: 'band', targetId: 't', canvasWidth: 900, canvasHeight: 900 }) === tpl, 'selected band drags over writing');
const frame = { id: 'f', type: 'shape', shapeKind: 'rectangle', x: 55, y: 55, width: 790, height: 790 };
ok(pickShapeDragTarget([txt, frame], { x: 450, y: 424 }, { selectedId: 'f', targetId: 't', canvasWidth: 900, canvasHeight: 900 }) === null, 'board-cover frame never steals text drag');
const frozen = { id: 'z', type: 'shape', shapeKind: 'rectangle', x: 350, y: 140, width: 200, height: 120, frozen: true };
ok(pickShapeDragTarget([txt, frozen], { x: 450, y: 200 }, { selectedId: 'z', targetId: 't', canvasWidth: 900, canvasHeight: 900, isFrozen: it => frozenActive(it, new Set()) }) === null, 'frozen shape tap-through');
const locked = { ...frozen, id: 'l', frozen: false, locked: true };
ok(pickShapeDragTarget([txt, locked], { x: 450, y: 200 }, { selectedId: 'l', targetId: 't', canvasWidth: 900, canvasHeight: 900 }) === null, 'locked shape not dragged');
// Rotated shape: point test follows rotation.
const rot = { id: 'r', type: 'shape', shapeKind: 'rectangle', x: 350, y: 140, width: 200, height: 60, rotation: 90 };
ok(pointInShape(rot, { x: 450, y: 260 }), 'rotated shape body hit');
ok(!pointInShape(rot, { x: 540, y: 170 }), 'rotated shape empty corner miss');
// Wiring: custom drag, no Konva draggable on shapes, pending text
// drag dropped, handles/transformer untouched, pan mode excluded.
const dc = readFileSync(new URL('../src/editor/DesignCanvas.jsx', import.meta.url), 'utf8');
ok(dc.includes('pickShapeDragTarget') && dc.includes('dragShapePosition'), 'wired shapeDrag');
ok(dc.includes('draggable:false,onClick:onPick'), 'shape not Konva-draggable');
ok(dc.includes('victim.draggable(false)') && dc.includes('victim.draggable(true)'), 'pending writing drag dropped+restored');
ok(dc.includes('if(panMode)return false'), 'pan mode untouched');
ok(dc.includes("target.getParent()?.className==='Transformer'"), 'handles still resize/rotate');
ok(dc.includes('patch(shape.id,{x:last.x,y:last.y})'), 'commit only shape x/y');
console.log(`test-shape-drag: ${n} PASS`);
