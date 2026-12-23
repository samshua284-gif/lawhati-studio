// 0.6.3, Hilal 2026-12-21: «لكن اريد أحدث موضات وايضا اضافة
// اشياء قديمه كلاسيكيه» — each print field gets its own templates
// (2 latest-fashion modern + 2 classic old), applying one sets its
// field/size/settings, existing 44 templates and existing field
// settings behaviour are preserved unchanged.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FIELD_TEMPLATES, fieldTemplatesFor, buildFieldTemplateItems, fieldTemplateCanvasHeight } from '../src/editor/fieldTemplates.js';
import { TEMPLATES, TEMPLATE_VARIANTS, PAPER_TEMPLATES } from '../src/editor/templates.js';
import { PRINT_FIELDS, printFieldById, switchPrintField, normalizePrintFieldSettings, fieldDefaults } from '../src/editor/printFields.js';
import { recommendedDpi } from '../src/editor/printResolution.js';
import { inferTemplateIdFromItems, makeTemplateSnapshot, isTemplateSnapshot, freshBaselineFor, isUneditedFresh } from '../src/editor/templateMemory.js';
import { resolveTemplateDisplay } from '../src/editor/templateName.js';
import { planPrintPdf } from '../src/editor/printPdf.js';
import { designContentBounds, planDesignPlacement, editorPointToPdf } from '../src/editor/printRender.js';

assert.equal(JSON.parse(readFileSync('package.json', 'utf8')).version, '0.7.47');
// Existing library unchanged: 39 activity + 5 paper = 44.
assert.equal(TEMPLATES.length, 13);
assert.equal(TEMPLATE_VARIANTS.length, 39);
assert.equal(PAPER_TEMPLATES.length, 5);

// Per-field counts: every field 2 modern + 2 classic = 20 total.
assert.equal(FIELD_TEMPLATES.length, 20);
assert.equal(new Set(FIELD_TEMPLATES.map((t) => t.id)).size, 20, 'unique ids');
for (const f of PRINT_FIELDS) {
  const list = fieldTemplatesFor(f.id);
  assert.equal(list.length, 4, `${f.id}: 4 templates`);
  assert.equal(list.filter((t) => t.style === 'modern').length, 2, `${f.id}: 2 modern`);
  assert.equal(list.filter((t) => t.style === 'classic').length, 2, `${f.id}: 2 classic`);
  for (const t of list) {
    assert.ok(t.w >= f.minW && t.w <= f.maxW, `${t.id}: width ${t.w} in field range ${f.minW}-${f.maxW}`);
    assert.ok(t.h > 0 && t.name && t.tag && t.title, `${t.id}: named`);
  }
}

const textHeight = (x) => String(x.text || '').split(/\r?\n/).length *
  (Number(x.fontSize) || 24) * (Number(x.lineHeight) || 1.2);

for (const t of FIELD_TEMPLATES) {
  const H = fieldTemplateCanvasHeight(t);
  for (const company of [{}, { name: 'مؤسسة النور', phone: '+968 9000 0000', website: 'www.example.com' }]) {
    const items = buildFieldTemplateItems(t, company);
    assert.ok(items.some((x) => x.type === 'text'), `${t.id}: editable texts`);
    assert.ok(items.some((x) => x.type === 'shape'), `${t.id}: shapes`);
    assert.equal(new Set(items.map((x) => x.id)).size, items.length, `${t.id}: unique element ids`);
    for (const x of items) {
      const h = x.type === 'text' ? textHeight(x) : (Number(x.height) || 0);
      assert.ok(x.x >= 0 && x.y >= 0, `${t.id}: ${x.id} inside top/left (${x.x},${x.y})`);
      assert.ok(x.x + (Number(x.width) || 0) <= 900, `${t.id}: ${x.id} inside right`);
      assert.ok(x.y + h <= H + 0.5, `${t.id}: ${x.id} inside bottom (${x.y}+${h} <= ${H})`);
      if (x.type === 'text') {
        assert.ok(x.textDefaults && x.textDefaults.text === x.text, `${t.id}: ${x.id} reset baseline`);
        // Bundled offline fonts only.
        assert.ok(['Alexandria', 'Cairo', 'Noto Naskh Arabic'].includes(x.fontFamily),
          `${t.id}: ${x.id} bundled font ${x.fontFamily}`);
      }
    }
    // Style language: modern = gradient/neon + Alexandria;
    // classic = double frame + stars + Naskh.
    if (t.style === 'modern') {
      assert.ok(items.some((x) => Array.isArray(x.gradientStops)), `${t.id}: modern gradient`);
      assert.ok(items.some((x) => x.fontFamily === 'Alexandria'), `${t.id}: modern type`);
    } else {
      assert.equal(items.filter((x) => /-frame-outer-(top|bottom|left|right)$/.test(x.id)).length, 4, `${t.id}: classic outer frame bars`);
      assert.equal(items.filter((x) => /-frame-inner-(top|bottom|left|right)$/.test(x.id)).length, 4, `${t.id}: classic inner frame bars`);
      assert.equal(items.filter((x) => x.shapeKind === 'star').length, 0, `${t.id}: no side stars (0.7.47)`);
      assert.equal(items.filter((x) => x.id.endsWith('-panel') && x.y === 0).length, 1, `${t.id}: one top band (0.7.47)`);
      assert.ok(items.some((x) => x.fontFamily === 'Noto Naskh Arabic'), `${t.id}: classic Naskh`);
    }
  }
  // Library never mutated by building; re-apply identical.
  assert.deepEqual(buildFieldTemplateItems(t, {}), buildFieldTemplateItems(t, {}), `${t.id}: re-apply identical`);
  // Inference + display name + snapshot memory + fresh baseline.
  const items = buildFieldTemplateItems(t, {});
  assert.equal(inferTemplateIdFromItems(items, PAPER_TEMPLATES, TEMPLATE_VARIANTS, FIELD_TEMPLATES), t.id,
    `${t.id}: inferred from items`);
  assert.equal(resolveTemplateDisplay({ activeTemplateId: t.id, items, paperTemplates: PAPER_TEMPLATES,
    activityVariants: TEMPLATE_VARIANTS, fieldTemplates: FIELD_TEMPLATES,
    inferTemplateId: inferTemplateIdFromItems }).name, t.name, `${t.id}: display name`);
  const snap = makeTemplateSnapshot(t.id, { items, print: { kind: t.field, width: t.w, height: t.h } });
  assert.ok(isTemplateSnapshot(snap, t.id), `${t.id}: snapshot memory`);
  assert.ok(isUneditedFresh(freshBaselineFor(t.id, items), t.id, items), `${t.id}: fresh baseline`);
  assert.ok(!isUneditedFresh(freshBaselineFor(t.id, items), t.id,
    items.map((x) => x.type === 'text' ? { ...x, text: 'معدّل' } : x)), `${t.id}: edit breaks fresh baseline`);

  // Applying sets correct field/size while preserving the user's
  // saved per-field settings (existing behaviour unchanged): seed
  // a customised saved setting for this field, switch like App.
  const field = printFieldById(t.field);
  const seeded = normalizePrintFieldSettings({
    kind: 'sign', width: 300, height: 100,
    fieldSettings: { [t.field]: { ...fieldDefaults(field), finish: 'CustomFinish', bleedMm: 7 } },
  });
  const switched = switchPrintField(seeded, field);
  assert.equal(switched.kind, t.field, `${t.id}: field set`);
  assert.equal(switched.finish, 'CustomFinish', `${t.id}: saved field finish preserved`);
  assert.equal(switched.bleedMm, 7, `${t.id}: saved bleed preserved`);
  const applied = normalizePrintFieldSettings({ ...switched, width: t.w, height: t.h,
    printSizeW: t.w, printSizeH: t.h, frameGrow: 1, frameWidth: 900, orientationStates: undefined });
  assert.deepEqual([applied.kind, applied.width, applied.height], [t.field, t.w, t.h], `${t.id}: size set`);
  assert.ok(recommendedDpi({ widthCm: t.w, heightCm: t.h }).dpi > 0, `${t.id}: dpi recommendation`);
}

// PDF auto-fit still passes both orientations on field templates:
// content bounds placed centred inside trim, nothing clipped.
for (const t of [FIELD_TEMPLATES.find((x) => x.id === 'field-paper-modern-flyer'),
                 FIELD_TEMPLATES.find((x) => x.id === 'field-paper-classic-certificate'),
                 FIELD_TEMPLATES.find((x) => x.id === 'field-sign-modern-neon')]) {
  const H = fieldTemplateCanvasHeight(t);
  const items = buildFieldTemplateItems(t, {});
  const bounds = designContentBounds(items, 900, H, { background: t.bg });
  assert.ok(bounds && bounds.width > 0 && bounds.height > 0, `${t.id}: content bounds`);
  const plan = planPrintPdf({ widthCm: t.w, heightCm: t.h, bleedMm: 3 });
  const pl = planDesignPlacement({ canvasWidth: 900, canvasHeight: H, plan, bounds });
  const a = editorPointToPdf(pl, bounds.x, bounds.y);
  const b = editorPointToPdf(pl, bounds.x + bounds.width, bounds.y + bounds.height);
  const boardL=editorPointToPdf(pl,0,0).x, boardR=editorPointToPdf(pl,900,0).x; assert.ok(boardL >= pl.bleedPxX - 0.01 && boardR <= pl.bleedPxX + pl.trimWidthPx + 0.01, `${t.id}: PDF board x in trim (0.7.15)`);
  assert.ok(a.y >= pl.bleedPxY - bounds.height*pl.scale*0.12 - 1 && b.y <= pl.bleedPxY + pl.trimHeightPx + bounds.height*pl.scale*0.12 + 1, `${t.id}: PDF fit y in trim (0.7.12 band anchored, pad only past)`);
  assert.ok(Math.abs((b.x - a.x) / bounds.width - (b.y - a.y) / bounds.height) < 1e-9, `${t.id}: PDF uniform scale`);
}

// Wiring: field tabs, apply/restart/display/inference integration,
// fresh button per card, existing 44 sections untouched.
const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
for (const needle of [
  "from './editor/fieldTemplates.js'",
  'data-lawhati-field-template-tabs',
  'fieldTemplatesFor(fieldTemplateField)',
  'applyFieldTemplate(t)',
  'buildFieldTemplateItems(t,company)',
  'buildFieldTemplateItems(t,{})',
  'switchPrintField(print,printFieldById(t.field))',
  'FIELD_TEMPLATES.some(x=>x.id===t.id)',
  'fieldTemplates:FIELD_TEMPLATES',
  'قوالب المطبوعات · 5 قوالب',
  'مكتبة القوالب · 39 تصميماً',
]) assert.ok(app.includes(needle), `wiring: ${needle}`);
assert.ok((app.match(/data-lawhati-template-fresh/g) || []).length >= 3,
  'فتح من جديد on field + paper + activity cards');

console.log('PASS field templates: 5 fields x (2 modern latest-fashion + 2 classic old) = 20; sizes in field ranges, inside frame, bundled fonts, gradient/frame style language, company insertion, inference/display/snapshot/fresh, saved field settings preserved, PDF auto-fit portrait+landscape, existing 44 unchanged');
