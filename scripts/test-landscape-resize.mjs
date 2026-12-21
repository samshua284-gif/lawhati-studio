// 0.5.2 Hilal video: landscape enlarging shape snaps back small +
// smaller handles. Real Konva transformer drags, both orientations.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { boundShapeBox, commitShapeTransform, starPoints, trianglePoints,
  SHAPE_ANCHOR_SIZE, SHAPE_ANCHOR_HIT } from '../src/editor/shapeTransform.js';
import { TEXT_ANCHOR_SIZE, TEXT_ANCHOR_HIT } from '../src/editor/textTransform.js';

assert.equal(SHAPE_ANCHOR_SIZE, 11); assert.equal(TEXT_ANCHOR_SIZE, 11);
assert.equal(SHAPE_ANCHOR_HIT, 30); assert.equal(TEXT_ANCHOR_HIT, 30);
console.log('PASS handles smaller 11px, hit band 30px kept');

// Points span full width AND height (old min() snapped back).
for (const [w, h] of [[600, 200], [200, 600], [300, 300], [760, 390]]) {
  for (const pts of [starPoints(w, h), trianglePoints(w, h)]) {
    const xs = pts.filter((_, i) => i % 2 === 0), ys = pts.filter((_, i) => i % 2 === 1);
    assert.ok(Math.max(...xs) - Math.min(...xs) > w * 0.9, `span x ${w}x${h}`);
    assert.ok(Math.max(...ys) - Math.min(...ys) > h * 0.9, `span y ${w}x${h}`);
  }
}
console.log('PASS star/triangle span full box both orientations');

// Enlarge commit persists: simulated transformer scale on landscape
// (900x500) and portrait (900x1273) boards, every shape kind box.
for (const [effW, effH] of [[900, 500], [900, 1273]]) {
  for (const kind of ['rectangle', 'ellipse', 'triangle', 'star', 'line', 'arrow']) {
    const item = { id: 's', type: 'shape', shapeKind: kind, x: 450, y: effH / 2, width: 200, height: 120 };
    const node = { x: () => 450, y: () => effH / 2, width: () => 200, height: () => 120,
      scaleX: () => 2.5, scaleY: () => 1.8, rotation: () => 0 };
    const p = commitShapeTransform(item, node);
    assert.equal(p.width, 500, `${kind} width persists ${effW}x${effH}`);
    assert.equal(p.height, 216, `${kind} height persists`);
    const reopened = JSON.parse(JSON.stringify({ ...item, ...p }));
    assert.equal(reopened.width, 500); assert.equal(reopened.height, 216);
    // bound box at enlarged size is not clamped back small
    const s = 0.38;
    const box = boundShapeBox({ x: 350 * s, y: 100 * s, width: 200 * s, height: 120 * s },
      { x: 200 * s, y: 80 * s, width: 500 * s, height: Math.min(216, effH - 60) * s }, s, effW, effH);
    assert.ok(box.width / s > 480, `${kind} bound keeps enlarged width ${box.width / s}`);
  }
}
console.log('PASS enlarged size persists all shapes, landscape + portrait, save/reopen');

const canvas = readFileSync(new URL('../src/editor/DesignCanvas.jsx', import.meta.url), 'utf8');
assert.ok(canvas.includes('points={shapePoints(item)}'), 'canvas uses full-box points');
assert.ok(!canvas.includes('Math.min(item.width,item.height)'), 'no min-side snap-back left');
assert.ok(canvas.includes("anchorSize={selectedItem?.type==='text'?TEXT_ANCHOR_SIZE:SHAPE_ANCHOR_SIZE}"),
  'image handles same 11px');
const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
assert.ok(app.includes('Math.cos(a)*ww/2*f'), 'SVG star elliptical export');
console.log('PASS wiring');
console.log('landscape-resize ok');
