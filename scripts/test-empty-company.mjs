// 0.2.95, Hilal: «عند حذف العنوان والموقع يظهر نص جديد» — cleared
// company fields must vanish cleanly, no placeholder/new-text
// element; «إعادة ضبط» button directly under the text-writing box.
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { PAPER_TEMPLATES, buildPaperTemplateItems } from '../src/editor/templates.js';
import { resetTextStyle } from '../src/editor/sectionResets.js';

// Name+phone kept, address/website/email cleared by the user.
for (const t of PAPER_TEMPLATES) {
  const items = buildPaperTemplateItems(t,
    { name: 'مؤسسة النور', address: '', phone: '+968 9000 0000', email: '', website: '' });
  const allText = items.filter(i => i.type === 'text').map(i => i.text).join('\n');
  assert.ok(!allText.includes('نص جديد'), `${t.id}: no «نص جديد» element`);
  assert.ok(!/العنوان:|الموقع:|البريد:/.test(allText),
    `${t.id}: cleared address/website/email segments omitted`);
  assert.ok(!allText.includes('العنوان ·') && !allText.includes('الموقع الإلكتروني'),
    `${t.id}: no placeholder values`);
}
// Everything cleared but logo present: still no placeholders.
{
  const lh = PAPER_TEMPLATES.find(t => t.id === 'letterhead');
  const items = buildPaperTemplateItems(lh,
    { name: '', address: '', phone: '', email: '', website: '', logo: 'data:,' });
  assert.equal(items.find(i => i.id === 'lh-brand').text, '', 'empty brand, no placeholder');
  assert.equal(items.find(i => i.id === 'lh-sub').text, '', 'empty contact line');
}
// No company data at all: fresh template keeps helpful placeholders.
{
  const lh = PAPER_TEMPLATES.find(t => t.id === 'letterhead');
  const items = buildPaperTemplateItems(lh, {});
  assert.ok(items.find(i => i.id === 'lh-brand').text.length > 0, 'fresh placeholder brand');
  assert.ok(items.find(i => i.id === 'lh-sub').text.includes('العنوان:'), 'fresh placeholder line');
}
// Reset under the text box: safe reset preserves content/geometry/
// colour/font size, clears only effects/spacing.
{
  const item = { id: 't', type: 'text', text: 'اسم الشركة', x: 70, y: 65, width: 620,
    fontSize: 54, fill: '#244b42', align: 'right', bold: true, lineHeight: 1.4,
    letterSpacing: 3, stroke: '#f00', strokeWidth: 2, shadowBlur: 12 };
  const after = resetTextStyle(item, '#e9b94f');
  for (const k of ['text', 'x', 'y', 'width', 'fontSize', 'fill', 'align', 'bold', 'lineHeight'])
    assert.equal(after[k], item[k], `reset preserves ${k}`);
  assert.equal(after.letterSpacing, 0); assert.equal(after.stroke, '');
  assert.equal(after.shadowBlur, 0);
}
const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
const boxAt = app.indexOf('<textarea key={active.id} data-lawhati-text-content');
const resetAt = app.indexOf('data-lawhati-text-reset');
assert.ok(boxAt > 0 && resetAt > boxAt && resetAt - boxAt < 400,
  '«إعادة ضبط» button directly under the text-writing box');
assert.ok(app.includes('onClick={resetText}>{tr("إعادة ضبط")}</button>'), 'reset wired');
const i18n = readFileSync(new URL('../src/i18n.js', import.meta.url), 'utf8');
assert.ok(i18n.includes('"إعادة ضبط": "Reset"'), 'English reset label');

console.log('PASS empty company: cleared fields omitted, no placeholder/«نص جديد»; reset under text box, safe');
