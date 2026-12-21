// 0.5.1 (Hilal: «ايضا ترتيب ومحاذاه العنصر لايتغير لون المربع
// المختار»): chosen arrange/alignment button turns gold
// (aria-pressed, same style as gradient/effects), actions work
// for every element type/mode, lock state clear.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ALIGN_EDGES, alignPatch, activeAlignments, isAligned, arrangePressed, elementVisualBox } from '../src/editor/arrange.js';
let n = 0; const check = (name, fn) => { fn(); n++; console.log('PASS', name); };

const boards = [[900, 540], [540, 900]]; // landscape + portrait
const elements = [
  { id: 't', type: 'text', text: 'عنوان', x: 300, y: 200, width: 300, fontSize: 40, lineHeight: 1.2 },
  { id: 'tv', type: 'text', text: 'عمودي', x: 450, y: 500, width: 300, fontSize: 40, lineHeight: 1.2, rotation: -90, textOrientation: 'vertical' },
  { id: 's', type: 'shape', shapeKind: 'rectangle', x: 300, y: 200, width: 200, height: 120 },
  { id: 'i', type: 'image', x: 300, y: 200, width: 280, height: 180 },
  { id: 'l', type: 'image', x: 300, y: 200, width: 150, height: 150, frozen: true },
];

check('press alignment -> gold, every element/board/edge', () => {
  for (const [W, H] of boards) for (const base of elements) {
    for (const edge of ALIGN_EDGES) {
      const item = { ...base, ...alignPatch(base, edge, W, H) };
      assert.ok(isAligned(item, edge, W, H), `${base.id}/${edge}/${W}x${H} gold after press`);
      // persists reopen
      assert.ok(isAligned(JSON.parse(JSON.stringify(item)), edge, W, H), `${base.id}/${edge} gold after reopen`);
      // only the aligned axis moved
      if (['left', 'center', 'right'].includes(edge)) assert.equal(item.y, base.y, 'y untouched');
      else assert.equal(item.x, base.x, 'x untouched');
      assert.equal(item.width, base.width, 'size untouched');
    }
    // centred both ways: both centre buttons gold together
    const centred = { ...base, ...alignPatch(base, 'center', W, H) };
    const both = { ...centred, ...alignPatch(centred, 'middle', W, H) };
    assert.deepEqual(activeAlignments(both, W, H).sort(), ['center', 'middle'], `${base.id} both centres gold`);
    // dragging away clears the gold honestly
    const moved = { ...both, x: both.x + 37, y: both.y + 29 };
    assert.deepEqual(activeAlignments(moved, W, H), [], `${base.id} gold clears after drag away`);
  }
});

check('board-cover element: no false triple gold', () => {
  const frame = { id: 'f', type: 'shape', shapeKind: 'rectangle', x: 0, y: 0, width: 900, height: 540 };
  assert.deepEqual(activeAlignments(frame, 900, 540), []);
  const wide = { ...frame, height: 120, y: 0 };
  assert.deepEqual(activeAlignments(wide, 900, 540), ['top']);
});

check('wiring: gold aria-pressed like gradient/effects, lock/freeze/duplicate clear', () => {
  const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
  for (const edge of ALIGN_EDGES) {
    assert.ok(app.includes(`aria-pressed={arrangePressed(active,'${edge}',lastArrange,canvasWidth,canvasHeight)}`), edge + ' gold');
    assert.ok(app.includes(`alignTo('${edge}')`), edge + ' action');
  }
  assert.ok(app.includes("aria-pressed={arrangePressed(active,'duplicate',lastArrange,canvasWidth,canvasHeight)}"), 'duplicate gold after press');
  assert.ok(app.includes("aria-pressed={arrangePressed(active,'lock',lastArrange,canvasWidth,canvasHeight)}"), 'lock gold wiring');
  assert.ok(app.includes("aria-pressed={arrangePressed(active,'freeze',lastArrange,canvasWidth,canvasHeight)}"), 'freeze gold wiring');
  assert.ok(app.includes("setLastArrange({id:active.id,action:'freeze'})"), 'freeze press recorded');
  assert.ok(app.includes('setLastArrange(null)'), 'canvas commit clears stale press gold');
  assert.ok(app.includes('قُفل العنصر؛ لا يتحرك'), 'lock notice');
  assert.ok(app.includes('أُلغي قفل العنصر؛ صار يتحرك'), 'unlock notice');
  assert.ok(app.includes('ألغِ قفل العنصر قبل محاذاته.'), 'locked align refused honestly');
  assert.ok(app.includes('ألغِ قفل العنصر قبل تكراره.'), 'locked duplicate refused honestly');
  const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');
  assert.ok(css.includes('.shape-list button[aria-pressed="true"]'), 'gold pressed style exists');
  const i18n = readFileSync(new URL('../src/i18n.js', import.meta.url), 'utf8');
  assert.ok(i18n.includes('Element locked;'), 'lock notice English');
  assert.ok(i18n.includes('Element unlocked;'), 'unlock notice English');
});

check('0.5.7 every arrange button gold on press, toggles clear on/off', () => {
  const W = 900, H = 540;
  // contained photo: align clamps 16px inside frame (PHOTO_INSET)
  const photo = { id: 'p', type: 'image', x: 300, y: 200, width: 400, height: 200 };
  const inset = { left: { x: 16 }, right: { x: W - 400 - 16 }, top: { y: 16 }, bottom: { y: H - 200 - 16 } };
  for (const [edge, patch] of Object.entries(inset)) {
    const item = { ...photo, ...patch };
    assert.ok(isAligned(item, edge, W, H), edge + ' gold at frame inset after clamp');
    assert.ok(arrangePressed(item, edge, null, W, H), edge + ' pressed gold at inset');
  }
  // board-cover element: geometry lights none, last press lights the pressed one
  const cover = { id: 'c', type: 'image', x: 0, y: 100, width: 900, height: 200 };
  for (const edge of ['left', 'center', 'right']) {
    assert.equal(arrangePressed(cover, edge, null, W, H), false, edge + ' no false gold');
    assert.equal(arrangePressed(cover, edge, { id: 'c', action: edge }, W, H), true, edge + ' gold on press');
    assert.equal(arrangePressed(cover, edge, { id: 'other', action: edge }, W, H), false, edge + ' other element no gold');
  }
  // every button: duplicate + 6 aligns gold as last press; only that one
  const el = { id: 'e', type: 'shape', x: 300, y: 200, width: 200, height: 120 };
  for (const action of ['duplicate', ...ALIGN_EDGES]) {
    assert.equal(arrangePressed(el, action, { id: 'e', action }, W, H), true, action + ' gold on press');
    for (const other of ['duplicate', ...ALIGN_EDGES].filter(a => a !== action))
      if (!isAligned(el, other, W, H))
        assert.equal(arrangePressed(el, other, { id: 'e', action }, W, H), false, other + ' not gold when ' + action + ' pressed');
  }
  // lock/freeze toggles: gold only while on, even right after pressing off
  assert.equal(arrangePressed({ ...el, locked: true }, 'lock', { id: 'e', action: 'lock' }, W, H), true, 'lock on gold');
  assert.equal(arrangePressed({ ...el, locked: false }, 'lock', { id: 'e', action: 'lock' }, W, H), false, 'lock off plain');
  assert.equal(arrangePressed({ ...el, frozen: true }, 'freeze', { id: 'e', action: 'freeze' }, W, H), true, 'freeze on gold');
  assert.equal(arrangePressed({ ...el, frozen: false }, 'freeze', { id: 'e', action: 'freeze' }, W, H), false, 'freeze off plain');
  assert.equal(arrangePressed(null, 'left', null, W, H), false, 'no element no gold');
});
console.log(`arrange-highlight: ${n} PASS`);
