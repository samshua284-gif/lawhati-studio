// 0.6.8, Hilal: «لم يظهر مربع النص لتغيير كلمه» — tapping the
// offer pill/word selected handles but no text-edit box appeared.
// Tapping any text, or the pill under the offer word, must open
// the text editor (text tool + focused textarea with the current
// word); editing updates the design via the existing update path.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolveTextEditTarget } from '../src/editor/textTapEdit.js';
import { FIELD_TEMPLATES, buildFieldTemplateItems } from '../src/editor/fieldTemplates.js';

assert.equal(JSON.parse(readFileSync('package.json', 'utf8')).version, '0.7.4');

// Every modern field template: pill tap resolves to its offer
// text with the current word; every text resolves to itself.
for (const t of FIELD_TEMPLATES) {
  const items = buildFieldTemplateItems(t, {});
  for (const x of items.filter((i) => i.type === 'text'))
    assert.equal(resolveTextEditTarget(items, x.id), x, `${t.id}: text tap opens its editor`);
  const pill = items.find((i) => i.id.endsWith('-pill'));
  if (pill) {
    const target = resolveTextEditTarget(items, pill.id);
    assert.ok(target && target.type === 'text' && target.id.endsWith('-offer'),
      `${t.id}: pill tap opens offer word editor`);
    assert.ok(String(target.text).length > 0, `${t.id}: editor shows current word`);
  }
  for (const x of items.filter((i) => i.type === 'shape' && !i.id.endsWith('-pill')))
    assert.equal(resolveTextEditTarget(items, x.id), null, `${t.id}: plain shape opens no text editor`);
}
assert.equal(resolveTextEditTarget([], 'nope'), null, 'unknown id opens nothing');
assert.equal(resolveTextEditTarget(null, 'x'), null, 'null items safe');

// Wiring: canvas tap paths call onTapItem; App opens text tool,
// focuses the textarea; textarea edits update the design.
const canvas = readFileSync(new URL('../src/editor/DesignCanvas.jsx', import.meta.url), 'utf8');
for (const needle of [
  "if(done.kind==='pending'){setSelected(shape.id);if(selected!==shape.id)onTapItem?.(shape.id);}",
  "if(done.kind==='pending'){setSelected(item.id);if(selected!==item.id)onTapItem?.(item.id);}",
  'setSelected(it.id);if(selected!==it.id)onTapItem?.(it.id);',
]) assert.ok(canvas.includes(needle), `canvas wiring: ${needle}`);
const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
for (const needle of [
  'resolveTextEditTarget(items,id)',
  "setSelected(target.id);setTool('text')",
  "document.querySelector('[data-lawhati-text-content]')",
  'box.focus();box.select?.()',
  'onTapItem={openTextEditor}',
  'data-lawhati-text-content rows="3" value={active.text} onChange={e=>update(active.id,{text:e.target.value})}',
]) assert.ok(app.includes(needle), `app wiring: ${needle}`);

console.log('PASS text tap edit: any text + offer pill tap opens text editor with current word, plain shapes do not, canvas/App wiring, edit updates design');
