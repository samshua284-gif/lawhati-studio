// 0.5.0 (Hilal: «يجب ان يكون له اسم خارج إطار المحرر»): the current
// template/design name is shown clearly above the editor canvas, for
// every one of the 44 templates plus blank/custom designs, in Arabic
// and English, persists on reopen, and is never exported in the design.
import { readFileSync } from 'node:fs';
import { PAPER_TEMPLATES, TEMPLATE_VARIANTS, buildPaperTemplateItems, buildActivityTemplateItems } from '../src/editor/templates.js';
import { inferTemplateIdFromItems } from '../src/editor/templateMemory.js';
import { resolveTemplateDisplay } from '../src/editor/templateName.js';
import { STRINGS } from '../src/i18n.js';

let pass = 0, fail = 0;
const ok = (cond, msg) => { if (cond) pass++; else { fail++; console.log('FAIL', msg); } };
const resolve = (activeTemplateId, items = []) => resolveTemplateDisplay({
  activeTemplateId, items,
  paperTemplates: PAPER_TEMPLATES, activityVariants: TEMPLATE_VARIANTS,
  inferTemplateId: inferTemplateIdFromItems,
});

// All 44 templates resolve to a clear, distinct display name.
ok(PAPER_TEMPLATES.length === 5 && TEMPLATE_VARIANTS.length === 39, 'library is 5 paper + 39 activity = 44');
const names = new Set();
for (const t of [...PAPER_TEMPLATES, ...TEMPLATE_VARIANTS]) {
  const d = resolve(t.id, [{ id: 'x', type: 'text', text: 'x' }]);
  ok(d.id === t.id && typeof d.name === 'string' && d.name.length > 1, `${t.id} resolves to a name`);
  ok(d.name.includes(t.name), `${t.id} name carries the template name (${d.name})`);
  names.add(d.name);
}
ok(names.size === 44, `44 distinct display names (got ${names.size})`);

// Hilal's exact case: the letterhead says its name.
ok(resolve('letterhead').name === 'ورقة رسمية', 'letterhead name is ورقة رسمية');
ok(resolve('business-card').name === 'كرت أعمال', 'business card name');
ok(resolve('invoice').name === 'فاتورة', 'invoice name');
ok(resolve('label').name === 'ملصق منتج', 'product label name');
ok(resolve('menu').name === 'قائمة طعام', 'food menu name');
// Activity variants carry their style so classic/light/modern differ.
ok(resolve('restaurant-classic').name.includes('كلاسيكي'), 'classic style named');
ok(resolve('restaurant-light').name.includes('فاتح وأنيق'), 'light style named');
ok(resolve('restaurant-modern').name.includes('عصري وجريء'), 'modern style named');

// Switching templates updates the name at once.
ok(resolve('letterhead').name !== resolve('invoice').name, 'switching template changes the shown name');

// Blank board and free/custom design are named honestly.
ok(resolve(null, []).name === 'لوحة فارغة', 'blank board named');
ok(resolve(null, [{ id: 'mine', type: 'text', text: 'hello' }]).name === 'تصميم حر (بدون قالب)', 'custom design named');
ok(resolve('no-such-template', []).name === 'لوحة فارغة', 'unknown id falls back, never crashes');

// Older saved design without a stored id: inferred from its items.
for (const t of PAPER_TEMPLATES) {
  const items = buildPaperTemplateItems(t, {});
  ok(resolve(null, items).id === t.id, `${t.id} inferred from saved items`);
}
const act = TEMPLATE_VARIANTS[0];
ok(resolve(null, buildActivityTemplateItems(act)).id === act.id, 'activity template inferred from saved items');

// English labels exist for every new string.
for (const ar of ['القالب الحالي:', 'كلاسيكي', 'فاتح وأنيق', 'عصري وجريء', 'تصميم حر (بدون قالب)', 'لوحة فارغة']) {
  ok(typeof STRINGS[ar] === 'string' && STRINGS[ar].length > 0, `English label for ${ar}`);
}

// Wiring: name sits in the editor heading, above/outside the canvas
// frame, fed by the persisted active template id; the canvas/export
// path never sees it, so it cannot appear in PNG/PDF/SVG/print.
const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
const canvas = readFileSync(new URL('../src/editor/DesignCanvas.jsx', import.meta.url), 'utf8');
const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');
ok(app.includes('data-lawhati-template-name'), 'template name element present');
ok(app.includes('resolveTemplateDisplay({activeTemplateId,items'), 'name resolves from live template + items');
ok(app.indexOf('data-lawhati-template-name') < app.indexOf('canvas-stage'), 'name is above the editor canvas frame');
ok(app.indexOf('data-lawhati-template-name') > app.indexOf('editor-heading'), 'name is in the editor heading, outside the frame');
ok(app.includes("localStorage.getItem('lawhati-active-template')") && app.includes("localStorage.setItem('lawhati-active-template'"), 'active template id persists across reopen');
ok(!canvas.includes('template-name') && !canvas.includes('القالب الحالي'), 'canvas/export never renders the template name');
ok(css.includes('.template-name'), 'template name styled clearly');

console.log(`template-name: ${pass} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
