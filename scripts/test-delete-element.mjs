import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { deleteSelectedItem } from '../src/editor/deleteItem.js';

const root = new URL('..', import.meta.url).pathname;
const app = readFileSync(`${root}src/App.jsx`, 'utf8');

// Two overlapping images: deleting either one keeps the other, plus
// unrelated text/shape elements, exactly as they were.
const big = { id: 'big', type: 'image', x: 0, y: 0, width: 800, height: 600, src: 'data:image/png;base64,BIG' };
const small = { id: 'small', type: 'image', x: 300, y: 200, width: 120, height: 90, src: 'data:image/png;base64,SMALL' };
const text = { id: 'title', type: 'text', x: 10, y: 10, width: 200, text: 'عنوان' };
const shape = { id: 'box', type: 'shape', shapeKind: 'rectangle', x: 5, y: 5, width: 50, height: 50 };
const items = [big, small, text, shape];

assert.deepEqual(deleteSelectedItem(items, 'small'), [big, text, shape],
  'deleting the small overlapping image must keep the big one');
assert.deepEqual(deleteSelectedItem(items, 'big'), [small, text, shape],
  'deleting the big overlapping image must keep the small one');
assert.deepEqual(deleteSelectedItem(items, 'title'), [big, small, shape],
  'deleting a selected text must keep both images');
assert.equal(items.length, 4, 'deletion must not mutate the original list');

// A clear touch button in the editor heading, shown whenever an
// element is selected, wired to the same handler as the Delete key;
// commit() pushes history first, so the existing undo restores it.
assert.match(
  app,
  /\{active&&<button type="button" className="delete-element-btn" onClick=\{deleteActive\}><Trash2 size=\{15\}\/> حذف العنصر<\/button>\}/,
  'visible «حذف العنصر» touch button must show for the selected element',
);
assert.match(
  app,
  /const deleteActive=\(\)=>\{if\(!active\)return;if\(active\.locked\)\{[^}]*return;\}commit\(deleteSelectedItem\(items,active\.id\)\);setSelected\(null\);/,
  'delete handler must remove only the selected element via commit (undoable)',
);
assert.match(
  app,
  /if\(e\.key==='Delete'\|\|e\.key==='Backspace'\)\{e\.preventDefault\(\);deleteActive\(\);return;\}/,
  'Delete key must share the same handler',
);
// Selecting the covered big image from Layers remains possible, then
// the heading delete button removes it.
assert.match(
  app,
  /<button onClick=\{\(\)=>\{setSelected\(x\.id\);setTool\(x\.type==='text'\?'text':'images'\)\}\}>/,
  'layers rows must still select any element, including a covered big image',
);

console.log('delete element tests passed');
