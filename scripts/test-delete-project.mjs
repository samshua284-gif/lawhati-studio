// 0.2.96, Hilal: «لماذا لايوجد خيار حذف المشروع دفعه واحده بدلا من
// حذف العنصر كل مره عنصر ،ولكن مع بقاء خيار حذف عنصر» — delete the
// whole current project at once with confirmation; single-element
// delete stays; Downloads files untouched.
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { deleteSelectedItem } from '../src/editor/deleteItem.js';

// Element delete still works, one at a time.
const items = [{ id: 'a', type: 'text' }, { id: 'b', type: 'image' }, { id: 'c', type: 'shape' }];
assert.deepEqual(deleteSelectedItem(items, 'b').map(x => x.id), ['a', 'c'], 'element delete removes only selected');
assert.equal(items.length, 3, 'original untouched');

const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
// Buttons near save/open, both bars, danger styling distinct.
assert.equal((app.match(/data-lawhati-delete-project onClick/g) || []).length, 2,
  'delete-project button in top bar and quick bar');
assert.ok(app.indexOf('data-lawhati-delete-project') > app.indexOf('فتح مشروع'),
  'placed near save/open project');
assert.ok(app.includes('className="delete-element-btn"') && app.includes('حذف العنصر'),
  'delete element button kept');
const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');
assert.ok(css.includes('.delete-project-btn{color:#fff'), 'danger styling distinct from element delete');
// Confirmation dialog: warning, cannot undo, Downloads safe, cancel.
assert.ok(app.includes('deleteProjectOpen&&'), 'confirmation dialog');
assert.ok(app.includes('ولا يمكن التراجع عن هذا الحذف'), 'warns cannot undo');
assert.ok(app.includes('ملفات المشاريع المحفوظة في التنزيلات لن تُحذف'), 'Downloads files safe');
assert.ok(app.includes('data-lawhati-delete-project-confirm onClick={deleteWholeProject}'), 'confirm wired');
assert.ok((app.match(/onClick=\{\(\)=>setDeleteProjectOpen\(false\)\}/g) || []).length >= 3,
  'cancel/backdrop/close only close dialog');
// Confirm: blank board, selection/history cleared, saved draft cleared.
assert.ok(app.includes('setItems([]);setSelected(null);setHistory([]);setFuture([])'),
  'blank board, no undo history');
assert.ok(app.includes('await clearSavedDesign()'), 'saved draft cleared');
assert.ok(app.includes('حُذف المشروع كاملًا وصارت اللوحة فارغة'), 'notice confirms');
// English labels.
const i18n = readFileSync(new URL('../src/i18n.js', import.meta.url), 'utf8');
for (const en of ['"Delete Project"', '"Delete the whole project?"', 'This cannot be undone',
  'Project files saved in Downloads will not be deleted'])
  assert.ok(i18n.includes(en), `English: ${en}`);
console.log('PASS delete project: confirm/cancel dialog, blank board + draft cleared, Downloads safe, element delete kept');
