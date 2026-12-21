// 0.2.96, Hilal: «اعادة الضبط لاتعمل» — reset under the text box
// must visibly restore the text's original size/font/colour, remove
// the stray «نص جديد» under the company name, and the font-size
// slider must agree with the rendered size.
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { resetSelectedText, removeStrayPlaceholderTexts, isStrayPlaceholderText } from '../src/editor/textReset.js';
import { buildPaperTemplateItems, PAPER_TEMPLATES } from '../src/editor/templates.js';
import { clampTextSize } from '../src/editor/textSize.js';

// His case: letterhead date/number text shrunk to font size 8,
// wrong font/colour/alignment, effects on. Reset -> template
// original (23, Tahoma, right, #333333), words/position preserved.
const shrunk = { id: 'lh-date', type: 'text', text: 'التاريخ: 21/12/2026   الرقم: 0000',
  x: 70, y: 245, width: 760, fontSize: 8, fontFamily: 'Cairo', align: 'center',
  fill: '#ff0000', bold: true, lineHeight: 2.5, letterSpacing: 4,
  stroke: '#00f', strokeWidth: 3, shadowBlur: 20, rotation: -12, opacity: 0.6 };
const r = resetSelectedText(shrunk, { primaryColor: '#244b42', company: { address: '', website: '' } });
assert.equal(r.action, 'reset');
assert.equal(r.patch.fontSize, 23, 'font size restored from 8 to template 23');
assert.equal(r.patch.fontFamily, 'Tahoma');
assert.equal(r.patch.align, 'right');
assert.equal(r.patch.fill, '#333333');
assert.equal(r.patch.bold, false);
assert.equal(r.patch.lineHeight, 1.2);
assert.deepEqual([r.patch.letterSpacing, r.patch.stroke, r.patch.shadowBlur, r.patch.rotation, r.patch.opacity],
  [0, '', 0, 0, 1], 'spacing/effects cleared');
const after = { ...shrunk, ...r.patch };
assert.deepEqual([after.x, after.y, after.width],
  [70, 245, 760], 'position/width preserved');
assert.ok(after.text.includes('التاريخ'), 'template words restored (0.2.99)');
assert.equal(clampTextSize(after.fontSize), 23, 'slider value matches rendered size');

// Stamped baseline (new template application) wins over library.
const lh = PAPER_TEMPLATES.find(t => t.id === 'letterhead');
const built = buildPaperTemplateItems(lh, { name: 'مؤسسة النور', address: '', phone: '+968 9000 0000', email: '', website: '' });
const brand = built.find(i => i.id === 'lh-brand');
assert.ok(brand.textDefaults, 'template text stamped with baseline');
assert.equal(brand.textDefaults.fontSize, brand.fontSize, 'baseline = applied size');
const messed = { ...brand, fontSize: 8, fill: '#000000', align: 'left' };
const rb = resetSelectedText(messed, { primaryColor: '#244b42', company: {} });
assert.equal(rb.patch.fontSize, brand.fontSize, 'reset returns stamped size');
assert.equal(rb.patch.fill, brand.fill, 'reset returns stamped colour');
assert.equal(rb.patch.align, 'right');

// Generic new text resets to 42/Tahoma/centre/primary.
const generic = { id: 'txt123', type: 'text', text: 'عنوان المحل', x: 10, y: 10, width: 340,
  fontSize: 8, fontFamily: 'Cairo', fill: '#111111', align: 'left' };
const rg = resetSelectedText(generic, { primaryColor: '#e9b94f', company: { address: 'أدم', website: 'example.om' } });
assert.deepEqual([rg.patch.fontSize, rg.patch.fontFamily, rg.patch.align, rg.patch.fill],
  [42, 'Tahoma', 'center', '#e9b94f'], 'generic defaults restored');

// Stray «نص جديد» under company name: removed on load/reset when
// address/website cleared; kept when both fields present or edited.
const stray = { id: 'txt1700000000000', type: 'text', text: 'نص جديد', x: 280, y: 120, width: 340, fontSize: 42 };
const keep = { id: 'lh-brand', type: 'text', text: 'اسم الشركة', x: 70, y: 65, width: 760, fontSize: 54 };
assert.ok(isStrayPlaceholderText(stray, { address: '', website: '' }), 'stray detected, fields cleared');
assert.ok(!isStrayPlaceholderText(stray, { address: 'أدم', website: 'example.om' }), 'kept when fields present');
assert.ok(!isStrayPlaceholderText({ ...stray, text: 'عروض اليوم' }, { address: '', website: '' }), 'edited text kept');
const cleaned = removeStrayPlaceholderTexts([keep, stray], { address: '', website: '' });
assert.deepEqual(cleaned.items.map(i => i.id), ['lh-brand'], 'stray removed, design kept');
assert.equal(cleaned.removed, 1);
assert.equal(resetSelectedText(stray, { company: { address: '', website: '' } }).action, 'remove',
  'reset on stray removes it');

// Wiring: visible reset, cleanup on load/import/company-clear,
// slider LTR so thumb position matches value, notice confirms.
const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
assert.ok(app.includes('resetSelectedText(active,{primaryColor:gold,company})'), 'reset wired to visible restore');
assert.ok(app.includes('removeStrayPlaceholderTexts(result.items,company)'), 'cleanup on design load');
assert.ok(app.includes('removeStrayPlaceholderTexts(p.items,company)'), 'cleanup on project import');
assert.ok(app.includes('[company.address,company.website]'), 'cleanup when fields cleared');
assert.ok(app.includes('dir="ltr" data-lawhati-font-size'), 'font slider LTR, thumb matches value');
assert.ok(app.includes('value={clampTextSize(active.fontSize)}'), 'slider value = clamped rendered size');
assert.ok(app.includes('أُعيد ضبط هذا النص إلى كلماته وحجمه وخطه ولونه الأصلي'), 'notice confirms reset');
const i18n = readFileSync(new URL('../src/i18n.js', import.meta.url), 'utf8');
assert.ok(i18n.includes('reset to its original words'), 'English notice');
console.log('PASS text reset: 8->23 template size/font/colour/alignment restored, words/position kept; stray «نص جديد» removed; slider synced LTR');

// 0.2.99, Hilal: reset notice showed, text unchanged in editor AND
// box (business-card role edited to a job title). Reset restores
// template words+style; canvas and textarea both render item.text.
const card = PAPER_TEMPLATES.find(t => t.id === 'business-card');
const cardBuilt = buildPaperTemplateItems(card, {});
const role = cardBuilt.find(i => i.id === 'pc-role');
const edited = { ...role, text: 'الاسم الكامل · سائق سيارة', fontSize: 28, fontFamily: 'Tahoma' };
const rr = resetSelectedText(edited, { primaryColor: '#244b42', company: {} });
assert.equal(rr.action, 'reset');
assert.equal(rr.patch.text, role.text, 'template words restored');
assert.equal(rr.patch.fontSize, 28);
const synced = { ...edited, ...rr.patch };
assert.equal(synced.text, role.text, 'canvas text = textarea value (same item)');
// Already at baseline: honest 'already', no fake success.
const again = resetSelectedText(synced, { primaryColor: '#244b42', company: {} });
assert.equal(again.action, 'already', 'already original reported honestly');
assert.ok(app.includes('هذا النص على أصله كما هو'), 'already notice wired');
assert.ok(app.includes('value={active.text}'), 'textarea controlled by item text');
console.log('PASS text reset content: edited role words restored in canvas+box; already-original honest');
