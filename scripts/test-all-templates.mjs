// 0.2.93, Hilal 2026-12-21 10:43: «قوالب الطعام وغيرها توجد طبقي
// التصحيح عليها جميعها» — the reset/freeze correction applied to
// EVERY built-in template, food included. Iterates the real library
// (39 activity designs + 5 paper templates): apply, check fully
// inside the frame, press ALL section resets, assert count, texts,
// geometry, fills/colours, font sizes, alignment and layer order
// preserved; freeze/thaw works on a template image; design-colours
// reset returns to the template's own colours.
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import {
  TEMPLATES, TEMPLATE_VARIANTS, PAPER_TEMPLATES,
  buildActivityTemplateItems, buildPaperTemplateItems, paperTemplateCanvasHeight,
} from '../src/editor/templates.js';
import {
  resetTextStyle, resetShapeStyle, resetElementEffects, resetLayers,
  resetCompany, resetLocation, resetDesignColorValues,
  EXPORT_QUALITY_DEFAULT, ENHANCE_DEFAULTS,
} from '../src/editor/sectionResets.js';
import { resetFieldDefaults, printFieldById } from '../src/editor/printFields.js';
import { isFrozenImage, frozenActive, canTouchImage, thawForMode, toggleFrozen, exportableItems } from '../src/editor/imageFreeze.js';

assert.equal(TEMPLATES.length, 13, '13 activities');
assert.equal(TEMPLATE_VARIANTS.length, 39, '39 activity designs (13x3 styles)');
assert.equal(PAPER_TEMPLATES.length, 5, '5 paper templates');
assert.ok(PAPER_TEMPLATES.some(t => t.id === 'menu'), 'food menu template present');
assert.ok(TEMPLATE_VARIANTS.some(t => t.id.startsWith('restaurant-')), 'restaurant/food designs present');
assert.ok(TEMPLATE_VARIANTS.some(t => t.id.startsWith('cafe-')), 'cafe designs present');

const textHeight = x => String(x.text || '').split(/\r?\n/).length * (Number(x.fontSize) || 24) * (Number(x.lineHeight) || 1.2);
function assertInsideFrame(items, canvasHeight, label) {
  for (const x of items) {
    const h = x.type === 'text' ? textHeight(x) : (Number(x.height) || 0);
    assert.ok(x.x >= 0 && x.y >= 0, `${label}: ${x.id} inside top/left`);
    assert.ok(x.x + (Number(x.width) || 0) <= 900, `${label}: ${x.id} inside right (${x.x}+${x.width})`);
    assert.ok(x.y + h <= canvasHeight, `${label}: ${x.id} inside bottom (${x.y}+${h} <= ${canvasHeight})`);
  }
}

// Every section reset, as Hilal pressed them all: text, shape,
// element effects, layers, company, location, enhance, export
// quality, template search, design colours, print field.
function applyAllResets(items, template) {
  let after = items.map(x => x.type === 'text' ? resetTextStyle(x, template.gold)
    : x.type === 'shape' ? resetShapeStyle(x, template.gold) : x);
  after = after.map(x => resetElementEffects(x));
  after = resetLayers(after);
  const company = resetLocation(resetCompany());
  assert.deepEqual(Object.values(company).filter(Boolean), [], 'company+location resets empty, design untouched');
  assert.equal(EXPORT_QUALITY_DEFAULT, 'standard');
  assert.deepEqual(ENHANCE_DEFAULTS, { factor: '2', look: 'natural' });
  const colours = resetDesignColorValues({ background: template.bg, primary: template.gold });
  assert.deepEqual(colours, { background: template.bg, primary: template.gold },
    'design-colours reset returns to template colours, not generic dark/gold');
  return after;
}

function assertPreserved(before, after, label) {
  assert.equal(after.length, before.length, `${label}: element count preserved`);
  assert.deepEqual(after.map(x => x.id), before.map(x => x.id), `${label}: layer order preserved`);
  assert.deepEqual(after.filter(x => x.type === 'text').map(x => x.text),
    before.filter(x => x.type === 'text').map(x => x.text), `${label}: texts preserved`);
  for (let i = 0; i < before.length; i++) {
    const b = before[i], a = after[i];
    assert.deepEqual([a.x, a.y, a.width, a.height], [b.x, b.y, b.width, b.height],
      `${label}: geometry ${b.id}`);
    assert.equal(a.fill, b.fill, `${label}: fill ${b.id}`);
    assert.equal(a.stroke || '', b.stroke || '', `${label}: stroke ${b.id}`);
    assert.equal(a.fontSize, b.fontSize, `${label}: fontSize ${b.id}`);
    assert.equal(a.align, b.align, `${label}: align ${b.id} (menu/invoice rows stay right)`);
    assert.equal(a.bold, b.bold, `${label}: bold ${b.id}`);
    assert.equal(a.lineHeight, b.lineHeight, `${label}: lineHeight ${b.id}`);
    assert.equal(a.hidden, false, `${label}: visible ${b.id}`);
    assert.equal(a.locked, false, `${label}: unlocked ${b.id}`);
  }
}

function assertFreezeThaw(items, label) {
  // Freeze the template's image if it has one, else a placed photo
  // (activity templates start text-only; user adds their photo).
  const withImage = items.some(x => x.type === 'image')
    ? items
    : [...items, { id: 'photo', type: 'image', x: 300, y: 60, width: 300, height: 180, src: 'data:,' }];
  const img = withImage.find(x => x.type === 'image');
  const frozenItems = withImage.map(x => x.id === img.id ? { ...x, ...toggleFrozen(x) } : x);
  const frozen = frozenItems.find(x => x.id === img.id);
  assert.ok(isFrozenImage(frozen) && frozenActive(frozen, new Set()) && !canTouchImage(frozen, new Set()),
    `${label}: frozen image untouchable`);
  // All resets must not thaw it.
  const afterResets = applyAllResets(frozenItems, { bg: '#000', gold: '#fff' });
  assert.equal(afterResets.find(x => x.id === img.id).frozen, true,
    `${label}: all resets keep image frozen`);
  const thawed = thawForMode(frozenItems, 'move');
  assert.ok(thawed.has(img.id) && canTouchImage(frozen, thawed),
    `${label}: «تحريك العنصر» thaws`);
  assert.equal(thawForMode(frozenItems, 'pan').size, 0, `${label}: «تحريك العرض» refreezes`);
  assert.ok(exportableItems(frozenItems).some(x => x.id === img.id),
    `${label}: frozen image still exports/prints`);
}

let checked = 0;
// Activity designs: applied on the current board; check the boards
// Hilal actually uses (sign 300x100 -> 900x300, label 10x10 -> 900,
// business card 9x5 -> 500, vertical sign -> 2700).
for (const t of TEMPLATE_VARIANTS) {
  const items = buildActivityTemplateItems(t);
  for (const h of [300, 500, 900, 2700]) assertInsideFrame(items, h, `${t.id}@${h}`);
  assertPreserved(items, applyAllResets(items, t), t.id);
  assertFreezeThaw(items, t.id);
  // Library template itself never mutated by apply+resets.
  assert.deepEqual(buildActivityTemplateItems(t), items, `${t.id}: re-apply identical`);
  checked++;
}
// Paper templates on their own physical ratio, with and without a
// company logo (logo is the template image freeze applies to).
const company = { name: 'مؤسسة النور', address: 'المدينة', phone: '+968 9000 0000', email: 'a@b.om', website: 'www.example.com', logo: 'data:,', logoWidth: 400, logoHeight: 400 };
for (const t of PAPER_TEMPLATES) {
  const h = paperTemplateCanvasHeight(t);
  for (const co of [{}, company]) {
    const items = buildPaperTemplateItems(t, co);
    assertInsideFrame(items, h, `${t.id}${co.logo ? '+logo' : ''}`);
    assertPreserved(items, applyAllResets(items, t), t.id);
    assertFreezeThaw(items, t.id);
  }
  assert.deepEqual(buildPaperTemplateItems(t, {}), buildPaperTemplateItems(t, {}),
    `${t.id}: re-apply identical (library unmutated)`);
  // Print-field reset on the template's field keeps board ratio:
  // fitted size is the template size, items untouched by construction.
  const field = printFieldById('paper');
  const reset = resetFieldDefaults(
    { kind: 'paper', material: 'X', width: t.w, height: t.h },
    300, { widthCm: t.w, heightCm: t.h });
  assert.deepEqual([reset.width, reset.height], [t.w, t.h], `${t.id}: field reset size`);
  assert.equal(reset.material, field.material, `${t.id}: field reset material`);
  checked++;
}
assert.equal(checked, 44, 'all 44 templates checked');

// Wiring: App applies templates through the builders and records
// the colour baseline; no template data left duplicated in App.jsx.
const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
assert.ok(app.includes('buildActivityTemplateItems(t,company)'), 'activity apply wired');
assert.ok(app.includes('buildPaperTemplateItems(t,company)'), 'paper apply wired');
assert.ok(app.includes('setColorBaseline({background:t.bg,primary:t.gold})'), 'colour baseline recorded on apply');
assert.ok(!app.includes('const PAPER_TEMPLATES='), 'templates not duplicated in App.jsx');

console.log('PASS all templates: 39 activity (incl restaurant/cafe food) + 5 paper (incl food menu) = 44; inside frame, all resets preserve count/texts/geometry/fills/fontSizes/align/order, freeze/thaw + resets keep frozen, colours return to template');
