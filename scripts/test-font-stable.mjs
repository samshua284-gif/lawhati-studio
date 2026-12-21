// 0.3.4, Hilal: «عند ارجاعها ٢٥ ترجع طبيعي ولكن حجم الخط يتغير
// تلقائيا» — reset to 25 looked natural, then the font size
// changed by itself and the second menu text stayed giant while
// controls said 25. Root: a leftover Konva node scale was folded
// into fontSize at the next transform commit, and an 'already'
// reset never applied its patch to clear the node.
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { PAPER_TEMPLATES, buildPaperTemplateItems, paperTemplateCanvasHeight } from '../src/editor/templates.js';
import { resetSelectedText } from '../src/editor/textReset.js';
import { startTextTransform, commitTextTransform } from '../src/editor/textTransform.js';
import { switchBoardOrientation } from '../src/editor/boardOrientation.js';

const menu = PAPER_TEMPLATES.find(t => t.id === 'menu');
const bh = paperTemplateCanvasHeight(menu);
let items = buildPaperTemplateItems(menu, {});
const items2 = items.find(i => i.id === 'mn-items2');
assert.equal(items2.fontSize, 25, 'menu second text baseline 25');

// Existing giant second menu text: font 25, leftover node scale.
const giant = { ...items2, scaleX: 11.92, scaleY: 11.92 };
const r = resetSelectedText(giant, { company: {}, boardHeight: bh, boardWidth: 900 });
assert.equal(r.action, 'reset');
let cur = { ...giant, ...r.patch };
assert.equal(cur.fontSize, 25); assert.equal(cur.scaleY, 1);
assert.equal(cur.fontSize * cur.scaleY, 25, 'rendered natural 25');

// Select/deselect/editor tap: a transform commit with NO finger
// movement but leftover node scale must not change the font.
for (const anchor of ['bottom-right', 'bottom-center', 'middle-right', 'rotater', null]) {
  const st = startTextTransform(cur, null, 0.4, { x: 11.92, y: 11.92 });
  st.anchor = anchor;
  const p = commitTextTransform(st, anchor, 11.92, 11.92, { x: cur.x, y: cur.y, rotation: 0 });
  assert.equal(p.fontSize, 25, 'no-move commit anchor=' + anchor + ' keeps 25');
  assert.equal(p.width, cur.width, 'width unchanged anchor=' + anchor);
  assert.deepEqual([p.scaleX, p.scaleY], [1, 1]);
}
// Deliberate handle drag still works: double from leftover scale.
{
  const st = startTextTransform(cur, null, 0.4, { x: 11.92, y: 11.92 });
  st.anchor = 'bottom-right';
  const p = commitTextTransform(st, 'bottom-right', 23.84, 23.84, { x: cur.x, y: cur.y, rotation: 0 });
  assert.equal(p.fontSize, 50, 'deliberate double drag 25->50');
}
// Save/reopen roundtrip stays 25.
cur = JSON.parse(JSON.stringify(cur));
assert.equal(cur.fontSize, 25); assert.equal(cur.scaleY, 1);
// Orientation: vertical -> horizontal -> vertical, font never
// inflates and returns to exactly 25.
items = items.map(i => i.id === 'mn-items2' ? cur : i);
let print = { width: menu.w, height: menu.h, frameGrow: 1, frameWidth: 900 };
const horiz = switchBoardOrientation(print, items, 'horizontal');
const hFont = horiz.items.find(i => i.id === 'mn-items2').fontSize;
assert.ok(hFont <= 25, 'horizontal never inflates: ' + hFont);
const back = switchBoardOrientation(horiz.print, horiz.items, 'vertical');
assert.equal(back.items.find(i => i.id === 'mn-items2').fontSize, 25,
  'back to vertical exactly 25');
// Wiring: constant node scale + render sync + reset always applies.
const canvas = readFileSync(new URL('../src/editor/DesignCanvas.jsx', import.meta.url), 'utf8');
assert.ok(canvas.includes('scaleX={1} scaleY={1}'), 'node scale constant 1');
assert.ok(canvas.includes('n.scaleX(1);n.scaleY(1);dirty=true'), 'render sync clears leftover node scale');
assert.ok(canvas.includes('{x:n.scaleX(),y:n.scaleY()}'), 'drag-start node scale captured');
const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
assert.ok(app.includes("r.action!=='reset'&&r.action!=='already'"), 'already reset still applies patch');
assert.ok(app.includes('scaleX:1,scaleY:1}:it'), 'stored text scale normalized on load/commit');
console.log('PASS font stable: reset25 stays 25 through select/no-move commit/save-reopen/orientation; deliberate drag still resizes');
