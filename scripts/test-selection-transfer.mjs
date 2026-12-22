// 0.5.7, Hilal: «مربع المقابض احيانا يعلق على عنصر ولا يتحرر
// لباقي العناصر الا عند تحريك العرض» — tapping another element
// transfers selection/handles immediately, empty tap deselects,
// no view-move needed. Transformer back rect used to swallow
// presses on elements under the selected box.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pickElementAtPoint, resolveStagePress } from '../src/editor/selectionTransfer.js';

const W = 900, H = 540;
const items = [
  { id: 'frame', type: 'shape', shapeKind: 'rectangle', x: 0, y: 0, width: 900, height: 540 },
  { id: 'photo1', type: 'image', x: 60, y: 60, width: 300, height: 200 },
  { id: 'photo2', type: 'image', x: 300, y: 60, width: 300, height: 200 },
  { id: 'title', type: 'text', text: 'عنوان', x: 100, y: 400, width: 400, fontSize: 40, lineHeight: 1.2 },
  { id: 'frozenImg', type: 'image', x: 650, y: 350, width: 200, height: 150, frozen: true },
];
const isFrozen = it => !!it.frozen;
const press = (point, selectedId, extra = {}) => resolveStagePress({
  items, point, selectedId, canvasWidth: W, canvasHeight: H, isFrozen, ...extra });

// Press on photo2 while photo1 selected, hit through the
// Transformer back rect (overlap zone x 300..360): transfers.
assert.deepEqual(press({ x: 330, y: 150 }, 'photo1', { targetKind: 'back' }),
  { action: 'transfer', selectedId: 'photo2' }, 'back-rect press transfers to tapped element');
// Direct press on another element transfers too.
assert.deepEqual(press({ x: 500, y: 150 }, 'photo1', { targetKind: 'element' }),
  { action: 'transfer', selectedId: 'photo2' }, 'element press transfers');
// Press on the selected element itself keeps it (drag/handles).
assert.deepEqual(press({ x: 150, y: 150 }, 'photo1', { targetKind: 'back' }),
  { action: 'keep', selectedId: 'photo1' }, 'selected element press keeps');
// Handle anchor press never transfers (resize/rotate).
assert.deepEqual(press({ x: 500, y: 150 }, 'photo1', { targetKind: 'anchor' }),
  { action: 'keep', selectedId: 'photo1' }, 'anchor press keeps selection');
// Empty tap deselects (board-cover frame does not steal it... 
// point inside frame only: frame is the pick, so use truly empty
// board without the cover shape).
const noCover = items.filter(i => i.id !== 'frame');
assert.deepEqual(resolveStagePress({ items: noCover, point: { x: 850, y: 500 },
  selectedId: 'photo1', targetKind: 'empty', canvasWidth: W, canvasHeight: H, isFrozen }),
  { action: 'deselect', selectedId: null }, 'empty tap deselects');
// Board-cover frame never steals a press meant for an element in it.
assert.equal(pickElementAtPoint(items, { x: 150, y: 150 },
  { canvasWidth: W, canvasHeight: H, isFrozen }).id, 'photo1', 'cover frame yields to element');
// Frozen image is tap-through: press on it picks what is under/empty.
assert.equal(pickElementAtPoint(items, { x: 720, y: 420 },
  { canvasWidth: W, canvasHeight: H, isFrozen })?.id, 'frame', 'frozen tap-through');
// Text transfer, both orientations (point geometry only).
assert.deepEqual(press({ x: 200, y: 420 }, 'photo2', { targetKind: 'element' }),
  { action: 'transfer', selectedId: 'title' }, 'text press transfers');
// View-pan mode never transfers or deselects by press logic.
assert.deepEqual(press({ x: 500, y: 150 }, 'photo1', { panMode: true }),
  { action: 'pan', selectedId: 'photo1' }, 'pan mode untouched');
// Rotated element hit test.
const rot = [{ id: 'r', type: 'image', x: 400, y: 200, width: 300, height: 100, rotation: 90 }];
assert.equal(pickElementAtPoint(rot, { x: 550, y: 350 },
  { canvasWidth: W, canvasHeight: H })?.id, 'r', 'rotated element picked at rotated body');
assert.equal(pickElementAtPoint(rot, { x: 430, y: 230 },
  { canvasWidth: W, canvasHeight: H }), null, 'unrotated corner misses rotated element');

// Wiring: stage press resolves transfer before border/shape drags,
// empty tap deselects in every mode, anchors excluded.
const canvas = readFileSync(new URL('../src/editor/DesignCanvas.jsx', import.meta.url), 'utf8');
assert.ok(canvas.includes('const exact=exactPick(point,displayScale);'),
  '0.7.44: stage press exact-picks the element itself (transfer)');
assert.ok(canvas.includes("tname!=='back'"), 'anchors excluded, back rect handled');
assert.ok(canvas.includes('setSelected(exact.id)'), 'transfer selects tapped element');
assert.ok(canvas.includes('else if(!pan.moved&&(pan.onStage||pan.tapDeselect))setSelected(null);'),
  'empty tap deselects every mode (0.7.32: cover tap selects instead)');
assert.ok(!canvas.includes("pan.onStage&&mode!=='move'"), 'old move-mode deselect block gone');
console.log('PASS selection-transfer: tap other element transfers handles, empty tap deselects, anchor/pan/frozen/cover safe');
