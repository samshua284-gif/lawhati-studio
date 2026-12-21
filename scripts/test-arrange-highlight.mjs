// 0.5.1 (Hilal: «ايضا ترتيب ومحاذاه العنصر لايتغير لون المربع
// المختار»): chosen arrange/alignment button turns gold
// (aria-pressed, same style as gradient/effects), actions work
// for every element type/mode, lock state clear.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ALIGN_EDGES, alignPatch, activeAlignments, isAligned, elementVisualBox } from '../src/editor/arrange.js';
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
    assert.ok(app.includes(`aria-pressed={isAligned(active,'${edge}',canvasWidth,canvasHeight)}`), edge + ' gold');
    assert.ok(app.includes(`alignTo('${edge}')`), edge + ' action');
  }
  assert.ok(app.includes("aria-pressed={lastArrange?.id===active.id&&lastArrange?.action==='duplicate'}"), 'duplicate gold after press');
  assert.ok(app.includes('aria-pressed={!!active.locked}'), 'lock gold when locked');
  assert.ok(app.includes('aria-pressed={!!active.frozen}'), 'freeze gold when frozen');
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
console.log(`arrange-highlight: ${n} PASS`);
