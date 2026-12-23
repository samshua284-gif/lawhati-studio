// 0.7.4, Hilal hypothesis: «اتوقع عند ضبط مجال يضيع المجال
// الاخر» — fixing one print field must not break another.
// Per-field/per-template isolation: settings and saved designs
// round-trip all 5 fields unchanged; repairing one field's
// design never mutates another field's items (frozen input).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PRINT_FIELDS, printFieldById, switchPrintField,
  normalizePrintFieldSettings, resetFieldDefaults } from '../src/editor/printFields.js';
import { FIELD_TEMPLATES, buildFieldTemplateItems, fitFieldTemplatePanels,
  fieldTemplateCanvasHeight } from '../src/editor/fieldTemplates.js';
import { makeTemplateSnapshot, isTemplateSnapshot } from '../src/editor/templateMemory.js';

assert.equal(JSON.parse(readFileSync('package.json', 'utf8')).version, '0.7.47');

// Settings: distinct values per field, round-trip twice.
let print = normalizePrintFieldSettings({ kind: 'sign', width: 300, height: 100 });
const distinct = {};
for (const [i, f] of PRINT_FIELDS.entries()) {
  print = switchPrintField(print, f);
  print = normalizePrintFieldSettings({ ...print,
    material: `Mat-${f.id}`, finish: `Fin-${f.id}`, dpi: 100 + i * 17,
    dpiManual: i % 2 === 0, bleed: i % 2 === 1, bleedMm: i * 2, notes: `note-${f.id}` });
  distinct[f.id] = { ...print.fieldSettings[f.id] };
}
for (let round = 0; round < 2; round++)
  for (const f of PRINT_FIELDS) {
    print = switchPrintField(print, f);
    assert.deepEqual(print.fieldSettings[f.id], distinct[f.id],
      `${f.id} settings round-trip round ${round}`);
    assert.equal(print.material, distinct[f.id].material, `${f.id} live material`);
    for (const g of PRINT_FIELDS)
      assert.deepEqual(print.fieldSettings[g.id], distinct[g.id],
        `switching to ${f.id} left ${g.id} untouched`);
  }
// Editing + resetting one field leaves the other four exact.
print = switchPrintField(print, printFieldById('fabric'));
print = normalizePrintFieldSettings({ ...print, material: 'Changed', dpi: 999 });
for (const g of PRINT_FIELDS.filter((x) => x.id !== 'fabric'))
  assert.deepEqual(print.fieldSettings[g.id], distinct[g.id], `edit fabric left ${g.id}`);
print = resetFieldDefaults(print, 200);
for (const g of PRINT_FIELDS.filter((x) => x.id !== 'fabric'))
  assert.deepEqual(print.fieldSettings[g.id], distinct[g.id], `reset fabric left ${g.id}`);

// Designs: one template per field, snapshot round-trip; repairing
// one field's broken design mutates no other field's items.
const deepFreeze = (v) => { if (v && typeof v === 'object') {
  Object.values(v).forEach(deepFreeze); Object.freeze(v); } return v; };
const designs = {};
for (const f of PRINT_FIELDS) {
  const t = FIELD_TEMPLATES.find((x) => x.field === f.id && x.style === 'modern');
  designs[f.id] = { t, items: buildFieldTemplateItems(t, { name: 'x', phone: '1' }) };
}
const before = Object.fromEntries(Object.entries(designs)
  .map(([k, v]) => [k, JSON.stringify(v.items)]));
for (const f of PRINT_FIELDS) {
  const { t, items } = designs[f.id];
  const H = fieldTemplateCanvasHeight(t);
  const broken = deepFreeze(items.map((it) => it.id.endsWith('-title')
    ? { ...it, x: 350, width: 200, fontSize: 320, y: Math.round(H * 0.45) } : { ...it }));
  const repaired = fitFieldTemplatePanels(broken, 900, H * 3);
  assert.ok(repaired.find((x) => x.id === `${t.id}-title`).fontSize <= 250,
    `${f.id} own design repaired`);
  const snap = makeTemplateSnapshot(t.id, { items: repaired, print });
  assert.ok(isTemplateSnapshot(snap, t.id), `${f.id} snapshot identity`);
  assert.ok(!isTemplateSnapshot(snap, designs.sign.t.id) || f.id === 'sign',
    `${f.id} snapshot not another template's`);
  for (const g of PRINT_FIELDS)
    assert.equal(JSON.stringify(designs[g.id].items), before[g.id],
      `repairing ${f.id} left ${g.id} design byte-identical`);
}
console.log('PASS field isolation: 5 fields settings+designs round-trip unchanged, repair/reset of one field mutates no other');
