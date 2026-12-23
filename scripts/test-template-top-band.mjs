// 0.7.56, Hilal «لكن لايوجد شريط ملون في القوالب»: the 20
// field templates carried the one coloured band at the top,
// the 39 activity + 5 paper templates carried none. Matrix:
// every template (39+5+20), fresh + filled + saved-old, both
// orientations and grown frames, exactly one band at the top
// only, clear of logo/writing, hand deletion honoured, user
// shapes and his moved/sized band preserved, print bleed.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TEMPLATE_VARIANTS, PAPER_TEMPLATES, buildActivityTemplateItems,
  buildPaperTemplateItems, ensureTemplateTopBand, paperTemplateCanvasHeight }
  from '../src/editor/templates.js';
import { FIELD_TEMPLATES, buildFieldTemplateItems, fitFieldTemplatePanels,
  structuralPartOf } from '../src/editor/fieldTemplates.js';
import { bandStripRect } from '../src/editor/printRender.js';
import { switchBoardOrientation } from '../src/editor/boardOrientation.js';

assert.equal(JSON.parse(readFileSync('package.json', 'utf8')).version, '0.7.57');
assert.equal(TEMPLATE_VARIANTS.length, 39);
assert.equal(PAPER_TEMPLATES.length, 5);
assert.equal(FIELD_TEMPLATES.length, 20);
let checks = 0; let cells = 0;
const company = { name: 'شركة الاختبار للتجارة',
  address: 'مدينة الاختبار، الشارع الرئيسي', phone: '+968 9000 1111',
  email: 'test@example.om', website: 'www.example.om',
  logo: 'data:image/png;base64,iVBORw0KGgo=', logoWidth: 400, logoHeight: 300 };
const panelsOf = (items) => items.filter((x) => /-panel$/.test(x.id || ''));
const stripBand = (items) => items
  .filter((x) => !/-panel$/.test(x.id || ''))
  .map(({ topBandV, ...x }) => x);

function assertOneTopBand(t, items, label) {
  const panels = panelsOf(items);
  assert.equal(panels.length, 1, `${label}: exactly one band`); checks++;
  const band = panels[0];
  assert.equal(band.id, `${t.id}-panel`, `${label}: band id`); checks++;
  assert.equal(band.x, 0, `${label}: band from left edge`); checks++;
  assert.equal(band.y, 0, `${label}: band at the top only`); checks++;
  assert.equal(band.width, 900, `${label}: band full width`); checks++;
  assert.ok(band.height >= 16 && band.height <= 60,
    `${label}: band is a strip (${band.height})`); checks++;
  assert.ok(Array.isArray(band.gradientStops)
    && band.gradientStops.length >= 4, `${label}: band coloured gradient`); checks++;
  assert.notEqual(String(band.fill).toLowerCase(), String(t.bg).toLowerCase(),
    `${label}: band colour differs from board`); checks++;
  assert.equal(items[0].id, band.id, `${label}: band behind writing`); checks++;
  // Clear of logo and every writing line below it.
  for (const x of items) {
    if (x.id === band.id || x.type === 'shape') continue;
    assert.ok((Number(x.y) || 0) >= band.height,
      `${label}: ${x.id} clear below band`); checks++;
  }
  return band;
}

// 39 activity templates: fresh, filled, saved-old, orientations.
for (const t of TEMPLATE_VARIANTS) {
  cells++;
  assertOneTopBand(t, buildActivityTemplateItems(t, {}), `${t.id} fresh`);
  const filled = buildActivityTemplateItems(t, company);
  assertOneTopBand(t, filled, `${t.id} filled`);
  assert.ok(filled.some((x) => x.id === 'company-contact'),
    `${t.id} company block still present`); checks++;
  assert.ok(filled.some((x) => x.id === 'company-logo'),
    `${t.id} logo still present`); checks++;
  // Saved pre-0.7.56 design gains the band once, edit kept.
  const old = stripBand(filled)
    .map((x) => x.id === 'sub' ? { ...x, text: 'تعديل محفوظ' } : x);
  const restored = ensureTemplateTopBand(t, old);
  assertOneTopBand(t, restored, `${t.id} saved gains band`);
  assert.ok(restored.some((x) => x.text === 'تعديل محفوظ'),
    `${t.id} saved edit kept`); checks++;
  assert.equal(ensureTemplateTopBand(t, restored), restored,
    `${t.id} ensure idempotent`); checks++;
  // Hand deletion after the stamp is honoured.
  const deleted = filled.filter((x) => !/-panel$/.test(x.id));
  assert.equal(panelsOf(ensureTemplateTopBand(t, deleted)).length, 0,
    `${t.id} deleted band stays deleted`); checks++;
  // Duplicate copy of the band drops; his own shape stays.
  const dup = [...filled,
    { ...filled[0], id: 'copy1700000000000', x: 40, y: 120 },
    { id: 'shape-mine', type: 'shape', shapeKind: 'rectangle', userShape: true,
      x: 60, y: 200, width: 300, height: 30, fill: '#123456' }];
  const deduped = ensureTemplateTopBand(t, dup);
  assert.equal(panelsOf(deduped).length, 1, `${t.id} copy band dropped`); checks++;
  assert.ok(deduped.some((x) => x.id === 'shape-mine'),
    `${t.id} user shape preserved`); checks++;
  // Both orientations + grown frame: band edge to edge at top.
  for (const [W, CH] of [[900, 300], [900, 900], [1575, 525], [1800, 600]]) {
    const fitted = fitFieldTemplatePanels(filled, W, CH);
    const band = panelsOf(fitted)[0];
    assert.equal(panelsOf(fitted).length, 1, `${t.id} ${W}x${CH} one band`); checks++;
    assert.deepEqual([band.x, band.y, band.width], [0, 0, W],
      `${t.id} ${W}x${CH} band top edge to edge`); checks++;
  }
  const turned = switchBoardOrientation(
    { width: 300, height: 100, orientation: 'horizontal' }, filled, 'vertical');
  assert.equal(panelsOf(turned.items).length, 1,
    `${t.id} vertical one band`); checks++;
  assert.equal(panelsOf(turned.items)[0].y, 0,
    `${t.id} vertical band at top`); checks++;
  // His moved/sized band keeps his measurement in the fit.
  const moved = filled.map((x) => /-panel$/.test(x.id)
    ? { ...x, y: 90, height: 44, userMovedPanel: true, userSizedPanel: true } : x);
  const movedFit = panelsOf(fitFieldTemplatePanels(moved, 1575, 525))[0];
  assert.deepEqual([movedFit.y, movedFit.height, movedFit.width], [90, 44, 1575],
    `${t.id} moved/sized band preserved, full width`); checks++;
}

// 0.7.57, Hilal «هذا القالب ليس به شريط ملون»: saved
// designs stamped 56 WITHOUT the panel, with a hidden/
// faded/tiny panel, or with the panel covered by a
// board-covering background shape regain a visible band
// in the template's own colour — every activity template.
for (const t of TEMPLATE_VARIANTS) {
  const filled = buildActivityTemplateItems(t, company);
  const stampedNoPanel = filled.filter((x) => !/-panel$/.test(x.id))
    .map((x) => ({ ...x, topBandV: 56 }));
  assertOneTopBand(t, ensureTemplateTopBand(t, stampedNoPanel),
    `${t.id} stamped-56 missing band regained`);
  const hidden = filled.map((x) => /-panel$/.test(x.id)
    ? { ...x, topBandV: 56, hidden: true, opacity: 0, height: 2 } : x);
  const unhidden = ensureTemplateTopBand(t, hidden)
    .find((x) => /-panel$/.test(x.id));
  assert.ok(unhidden && !unhidden.hidden && unhidden.opacity === 1
    && unhidden.height >= 16, `${t.id} hidden band visible again`);
  checks++;
  const covered = [filled[0],
    { id: 'bg-cover', type: 'shape', shapeKind: 'rectangle',
      x: 0, y: 0, width: 900, height: 900, fill: t.bg },
    ...filled.slice(1)];
  const fitted = fitFieldTemplatePanels(covered, 900, 900);
  const panelAt = fitted.findIndex((x) => /-panel$/.test(x.id));
  const coverAt = fitted.findIndex((x) => x.id === 'bg-cover');
  assert.ok(panelAt > coverAt, `${t.id} band above covering background`);
  checks++;
  assert.ok(fitted.slice(0, panelAt).every((x) => x.type !== 'text'),
    `${t.id} band below writing`);
  checks++;
}

// 5 paper templates: same matrix on their own board heights.
for (const t of PAPER_TEMPLATES) {
  cells++;
  const H = paperTemplateCanvasHeight(t);
  assertOneTopBand(t, buildPaperTemplateItems(t, {}), `${t.id} fresh`);
  const filled = buildPaperTemplateItems(t, company);
  assertOneTopBand(t, filled, `${t.id} filled`);
  const old = stripBand(filled);
  assertOneTopBand(t, ensureTemplateTopBand(t, old), `${t.id} saved gains band`);
  const deleted = filled.filter((x) => !/-panel$/.test(x.id));
  assert.equal(panelsOf(ensureTemplateTopBand(t, deleted)).length, 0,
    `${t.id} deleted band stays deleted`); checks++;
  const stampedNoPanel = deleted.map((x) => ({ ...x, topBandV: 56 }));
  assertOneTopBand(t, ensureTemplateTopBand(t, stampedNoPanel),
    `${t.id} stamped-56 missing band regained`);
  for (const [W, CH] of [[900, H], [900, Math.round(H / 3)], [1575, Math.round(H * 1.75)]]) {
    const band = panelsOf(fitFieldTemplatePanels(filled, W, CH))[0];
    assert.deepEqual([band.x, band.y, band.width], [0, 0, W],
      `${t.id} ${W}x${CH} band top edge to edge`); checks++;
  }
}

// 20 field templates unchanged: still exactly one top band.
for (const t of FIELD_TEMPLATES) {
  cells++;
  const fresh = buildFieldTemplateItems(t, {});
  const panels = fresh.filter((x) => structuralPartOf(x.id) === 'panel');
  assert.equal(panels.length, 1, `${t.id} field one band`); checks++;
  assert.equal(panels[0].y, 0, `${t.id} field band at top`); checks++;
}

// Print: the new band extends to the page top edge (bleed),
// full page width, like the field band.
{
  const t = TEMPLATE_VARIANTS[0];
  const band = panelsOf(buildActivityTemplateItems(t, company))[0];
  const placement = { destX: 40, destY: 30, destWidth: 900, destHeight: 300,
    scale: 1, canvasWidth: 900, canvasHeight: 300,
    pageWidthPx: 980, pageHeightPx: 360 };
  const rect = bandStripRect(placement, band, { y: 0, height: 360 });
  assert.ok(rect && rect.x === 0 && rect.y === 0 && rect.width === 980,
    'print band extends to page top/full width'); checks++;
  assert.ok(rect.gradientStops?.length >= 4, 'print band gradient'); checks++;
}

// Preview cards show the top band in all three template lists.
const app = readFileSync('src/App.jsx', 'utf8');
assert.equal((app.match(/template-top-band/g) || []).length, 3,
  'top band on field + paper + activity preview cards'); checks++;
assert.ok(app.includes('ensureTemplateTopBand(t,'),
  'return/restore/refill gains the band'); checks++;
const css = readFileSync('src/style.css', 'utf8');
assert.ok(css.includes('.template-top-band{position:absolute;top:0'),
  'preview band pinned to card top'); checks++;
const cache = readFileSync('src/editor/printStripCache.js', 'utf8');
assert.match(cache, /v: 57,/, 'strip cache key v57'); checks++;

console.log(`test-template-top-band: ${checks} checks, ${cells} template cells OK`);
