// 0.7.5, Hilal: «عند الضغط على عنصر يعيدك الى مربع تحرير
// النص» and «اللصلاح لكل المجالات» — canvas tap on ANY element
// only selects/drags, never opens/scrolls to the text editor
// (supersedes 0.6.8 tap-to-edit, all fields/templates). Editing
// opens only from the النصوص tab or the explicit edit button,
// which resolves a selected pill to its offer word. Also: a
// two-line title pushes sub/offer/contact down with no overlap
// in every field x modern/classic x orientation.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolveTextEditTarget } from '../src/editor/textTapEdit.js';
import { FIELD_TEMPLATES, buildFieldTemplateItems, fieldTemplateCanvasHeight,
  fitFieldTemplatePanels } from '../src/editor/fieldTemplates.js';
import { estimatedTextLines } from '../src/editor/boardOrientation.js';

assert.equal(JSON.parse(readFileSync('package.json', 'utf8')).version, '0.7.5');

// Every modern field template: pill tap resolves to its offer
// text with the current word; every text resolves to itself.
for (const t of FIELD_TEMPLATES) {
  const items = buildFieldTemplateItems(t, {});
  for (const x of items.filter((i) => i.type === 'text'))
    assert.equal(resolveTextEditTarget(items, x.id), x, `${t.id}: edit button resolves text`);
  const pill = items.find((i) => i.id.endsWith('-pill'));
  if (pill) {
    const target = resolveTextEditTarget(items, pill.id);
    assert.ok(target && target.type === 'text' && target.id.endsWith('-offer'),
      `${t.id}: edit button on pill resolves offer word`);
    assert.ok(String(target.text).length > 0, `${t.id}: editor shows current word`);
  }
  for (const x of items.filter((i) => i.type === 'shape' && !i.id.endsWith('-pill')))
    assert.equal(resolveTextEditTarget(items, x.id), null, `${t.id}: plain shape has no edit target`);
}
assert.equal(resolveTextEditTarget([], 'nope'), null, 'unknown id opens nothing');
assert.equal(resolveTextEditTarget(null, 'x'), null, 'null items safe');

// Wiring: canvas tap paths select only — App must NOT pass any
// tap-to-edit handler to the canvas; the explicit edit button
// (and النصوص tab) opens the text tool and focuses the textarea.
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
  'data-lawhati-edit-text onClick={()=>openTextEditor(active.id)}',
  'data-lawhati-text-content rows="3" value={active.text} onChange={e=>update(active.id,{text:e.target.value})}',
]) assert.ok(app.includes(needle), `app wiring: ${needle}`);

assert.ok(!app.includes('onTapItem={openTextEditor}'),
  'canvas tap never opens text editor');
assert.ok(!app.includes('onTapItem='), 'no tap handler passed to canvas at all');

// Spacing matrix: all 5 fields x modern/classic (20 templates)
// x base/portrait/landscape/grown — two-line title, no overlap,
// stable on refit, pill follows the offer word.
const fields = new Set(FIELD_TEMPLATES.map((t) => t.field));
assert.equal(fields.size, 5, 'five print fields covered');
for (const t of FIELD_TEMPLATES) {
  const H = fieldTemplateCanvasHeight(t);
  for (const [W, CH] of [[900, H], [900, Math.round(H * 1.5)],
      [900, Math.max(300, Math.round(H * 0.67))],
      [1350, Math.round(H * 1.5)], [1575, Math.round(H * 1.75)]]) {
    let items = buildFieldTemplateItems(t,
      { name: 'اسم طويل على سطرين هنا', phone: '123' });
    items = items.map((x) => x.id.endsWith('-title')
      ? { ...x, width: 360, x: 270 } : x);
    const f = fitFieldTemplatePanels(items, W, CH);
    const f2 = fitFieldTemplatePanels(f, W, CH);
    const parts = ['title', 'sub', 'offer', 'contact', 'detail']
      .map((part) => f.find((x) => x.id === `${t.id}-${part}`)).filter(Boolean);
    const parts2 = ['title', 'sub', 'offer', 'contact', 'detail']
      .map((part) => f2.find((x) => x.id === `${t.id}-${part}`)).filter(Boolean);
    for (let i = 1; i < parts.length; i++) {
      const prev = parts[i - 1];
      const h = estimatedTextLines({ ...prev, width: prev.width * 0.9 })
        * prev.fontSize * Math.max(1.2, prev.lineHeight || 1.2);
      assert.ok(parts[i].y >= prev.y + h + 2,
        `${t.id} ${W}x${CH}: ${parts[i].id} clear of ${prev.id}`);
    }
    parts.forEach((x, i) => {
      assert.ok(Math.abs(x.y - parts2[i].y) <= 1, `${t.id} ${W}x${CH}: refit stable y`);
      assert.equal(x.fontSize, parts2[i].fontSize, `${t.id} ${W}x${CH}: refit stable font`);
    });
    if (W === 900 && CH === Math.round(H * 1.5)) {
      // Portrait composition: no huge gap between band/frame
      // and stack, every field, modern and classic.
      const panel = f.find((x) => x.id === `${t.id}-panel`);
      const title = parts[0], last = parts[parts.length - 1];
      if (t.style === 'modern' && t.layout === 0)
        assert.ok(title.y - panel.height <= 100,
          `${t.id} portrait gap under band ${title.y - panel.height}`);
      if (t.style === 'modern' && t.layout === 1)
        assert.ok(panel.y - (last.y + last.fontSize * 1.25) <= 140,
          `${t.id} portrait gap above band`);
      if (t.style === 'classic')
        assert.ok(title.y <= 150, `${t.id} portrait stack under frame top ${title.y}`);
    }
    const pill = f.find((x) => x.id === `${t.id}-pill`);
    const offer = f.find((x) => x.id === `${t.id}-offer`);
    if (pill && offer)
      assert.ok(Math.abs((pill.y + pill.height / 2)
        - (offer.y + offer.fontSize * 0.6)) < pill.height,
        `${t.id} ${W}x${CH}: pill follows offer`);
  }
}
console.log('PASS 0.7.5 all fields: canvas tap selects only, explicit edit button/tab opens editor, two-line title pushes stack with no overlap in 20 templates x orientations');
