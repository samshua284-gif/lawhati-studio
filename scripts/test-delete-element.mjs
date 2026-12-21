import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { deleteSelectedItem } from '../src/editor/deleteItem.js';
import { clampImageItem, orderFrameFillBehind, visibleImageRect } from '../src/editor/canvasPan.js';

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
  /\{active&&<button type="button" className="delete-element-btn" onClick=\{deleteActive\}><Trash2 size=\{15\}\/> \{tr\("حذف العنصر"\)\}<\/button>\}/,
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
  /<button onClick=\{\(\)=>\{const sel=layerSelect\(x\);setSelected\(sel\.selectedId\);setTool\(sel\.tool\);/,
  'layers rows must still select any element, including a covered big image',
);

// 0.2.19 follow-up: «لماذا يتم حذف العنصر في اسم المحل ونشاطك
// التجاري». His frame-filling photo was added after the two default
// texts and covered them whole, so reaching «اسم المحل» meant the
// photo disappeared. The photo is now the board background (behind
// the texts), and selecting/editing either text deletes nothing.
{
  const brand = { id: 'brand', type: 'text', text: 'اسم المحل', x: 180, y: 70, width: 540, fontSize: 100 };
  const sub = { id: 'sub', type: 'text', text: 'اكتب نشاطك التجاري هنا', x: 180, y: 185, width: 540, fontSize: 35 };
  const photo = { id: 'img1', type: 'image', x: 87, y: 2, width: 725, height: 297, src: 'data:image/jpeg;base64,PHOTO' };
  const clampImages = (next, h = 300) => orderFrameFillBehind(next.map(it => clampImageItem(it, h)), h);
  // Photo added last still renders behind both texts.
  let design = clampImages([brand, sub, photo]);
  assert.deepEqual(design.map(x => x.id), ['img1', 'brand', 'sub'],
    'frame-filling photo goes behind shop-name/activity texts');
  // 0.2.31: expansion fills the frame clipped at its edges — a
  // photo saved expanded past the frame shows only its visible
  // part inside, never outside.
  const vis = visibleImageRect(design[0], 300);
  assert.ok(vis.x >= 16 && vis.y >= 16
    && vis.x + vis.width <= 884 + 1e-9
    && vis.y + vis.height <= 284 + 1e-9,
    'expanded photo visible part inside frame (0.2.31)');
  // Select + edit «اسم المحل» (the App update() map), then the
  // activity text: photo and the other text survive every edit.
  const edit = (list, id, p) => clampImages(list.map(x => x.id === id ? { ...x, ...p } : x));
  design = edit(design, 'brand', { text: 'محل النور' });
  assert.deepEqual(design.map(x => x.id), ['img1', 'brand', 'sub'], 'editing shop name deletes nothing');
  assert.equal(design.find(x => x.id === 'sub').text, 'اكتب نشاطك التجاري هنا', 'activity text untouched');
  design = edit(design, 'sub', { text: 'تجارة عامة' });
  assert.deepEqual(design.map(x => x.id), ['img1', 'brand', 'sub'], 'editing activity deletes nothing');
  assert.equal(design.find(x => x.id === 'brand').text, 'محل النور', 'shop name untouched');
  // Explicit delete removes only the selected one; undo snapshot
  // (shallow copy, as App commit pushes) restores it whole.
  const beforeDelete = design.map(x => ({ ...x }));
  const afterDelete = deleteSelectedItem(design, 'brand');
  assert.deepEqual(afterDelete.map(x => x.id), ['img1', 'sub'], 'deleting shop name keeps photo + activity');
  assert.deepEqual(clampImages(beforeDelete).map(x => x.id), ['img1', 'brand', 'sub'],
    'undo restores deleted text with photo and other text');
  const photoDeleted = deleteSelectedItem(design, 'img1');
  assert.deepEqual(photoDeleted.map(x => x.id), ['brand', 'sub'], 'deleting photo keeps both texts');
  assert.deepEqual(clampImages(beforeDelete).map(x => x.id), ['img1', 'brand', 'sub'],
    'undo restores deleted photo behind texts');
}
// Automatic cover bookkeeping is silent (no undo-history step), and
// Delete/Backspace cannot fire while typing in a text field.
assert.match(app, /if\(!opts\?\.silent\)\{setHistory/, 'silent commit pushes no undo history');
const canvas = readFileSync(`${root}src/editor/DesignCanvas.jsx`, 'utf8');
assert.match(canvas, /contentTrim:trim,frameContain:true/, 'contain migration recorded silently');
assert.match(app, /target\.closest\?\.\('input,textarea,select,\[contenteditable\]'\)/, 'delete key guarded while typing');
// Hilal clarified: «لان الصوره تظهر امام الكتابه» — texts always
// above images, not only above a frame-filling photo.
{
  const brand = { id: 'brand', type: 'text', text: 'اسم المحل', x: 180, y: 70, width: 540, fontSize: 100 };
  const sub = { id: 'sub', type: 'text', text: 'اكتب نشاطك التجاري هنا', x: 180, y: 185, width: 540, fontSize: 35 };
  const photo = { id: 'img1', type: 'image', x: 0, y: 0, width: 900, height: 300, coverFrame: true, src: 'data:image/jpeg;base64,PHOTO' };
  const logo = { id: 'logo', type: 'image', x: 350, y: 90, width: 200, height: 120, src: 'data:image/png;base64,LOGO' };
  const ordered = orderFrameFillBehind([brand, logo, sub, photo], 300);
  assert.deepEqual(ordered.map(x => x.id), ['logo', 'img1', 'brand', 'sub'],
    'images below, texts always on top');
  // Text fully over the frame photo: later in render order = drawn
  // after (above) it, in editor and export alike.
  assert.ok(ordered.indexOf(brand) > ordered.indexOf(photo), 'shop name drawn above photo');
  assert.ok(ordered.indexOf(sub) > ordered.indexOf(photo), 'activity text drawn above photo');
}
assert.match(canvas, /orderFrameFillBehind\(items,effH\)\.filter/, 'editor renders texts above images');
assert.match(app, /const body=orderFrameFillBehind\(items,canvasHeight\)/, 'export prints texts above images');

console.log('delete element tests passed');
