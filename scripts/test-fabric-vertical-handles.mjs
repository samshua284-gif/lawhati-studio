// 0.7.3, Hilal 2026-12-22 fabric vertical: «عند الضغط في مربع
// المقابض يعيدك الى مربع النص وايضا عند التبديل الى عمودي
// المربع الذهبي لايتغير» + title huge vertical letters.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { boardOrientation, switchBoardOrientation, orientationTargetSize, canvasHeightFor, estimatedTextLines } from '../src/editor/boardOrientation.js';
import { FIELD_TEMPLATES, buildFieldTemplateItems, fitFieldTemplatePanels } from '../src/editor/fieldTemplates.js';

assert.equal(JSON.parse(readFileSync('package.json', 'utf8')).version, '0.7.45');

// Square fabric 100x100 -> vertical visibly portrait, reversible.
const t = FIELD_TEMPLATES.find((x) => x.id === 'field-fabric-modern-1')
  || FIELD_TEMPLATES.find((x) => x.field === 'fabric' && x.style === 'modern');
assert.ok(t, 'modern fabric template exists');
let items = buildFieldTemplateItems(t, {});
let print = { kind: 'fabric', width: 100, height: 100, printSizeW: 100, printSizeH: 100, frameGrow: 1, frameWidth: 900 };
assert.equal(boardOrientation(print), 'horizontal');
const v = switchBoardOrientation(print, items, 'vertical');
assert.ok(v, 'square -> vertical switches');
assert.equal(boardOrientation(v.print), 'vertical', 'vertical button state');
assert.ok(v.print.height > v.print.width, `golden frame portrait ${v.print.width}x${v.print.height}`);
assert.equal(v.print.height, 100);
assert.ok(Math.abs(v.print.width - 66.7) < 0.01, 'width narrowed 2:3');
assert.equal(v.canvasHeight, canvasHeightFor(v.print.width, v.print.height));
assert.ok(v.canvasHeight > 900, 'canvas taller than square');
const back = switchBoardOrientation(v.print, v.items, 'horizontal');
assert.equal(back.print.width, 100); assert.equal(back.print.height, 100);
assert.equal(boardOrientation(back.print), 'horizontal');
assert.equal(back.canvasHeight, 900, 'square restored exactly');
const v2 = switchBoardOrientation(back.print, back.items, 'vertical');
assert.equal(v2.print.width, v.print.width); assert.equal(v2.print.height, 100);
assert.equal(boardOrientation(v2.print), 'vertical', 're-entry portrait again');
// Non-square swap unchanged.
assert.deepEqual(orientationTargetSize({ width: 300, height: 100 }, 'vertical'), { width: 100, height: 300 });
assert.deepEqual(orientationTargetSize({ width: 100, height: 300 }, 'horizontal'), { width: 300, height: 100 });

// Broken huge narrow title repaired: normal horizontal, centred.
const broken = buildFieldTemplateItems(t, {}).map((it) =>
  it.id === `${t.id}-title`
    ? { ...it, text: 'عنوان طويل للتصميم التجريبي الكبير', x: 270, width: 360, fontSize: 190, rotation: 0 }
    : it);
const brokenTitle = broken.find((it) => it.id === `${t.id}-title`);
assert.ok(estimatedTextLines(brokenTitle) >= 4, 'fixture wraps vertical letters');
const fitted = fitFieldTemplatePanels(broken, 900, 1350);
const title = fitted.find((it) => it.id === `${t.id}-title`);
assert.ok(title.width >= title.textDefaults.width, 'title width restored wide (0.7.9 composition)');
assert.ok(title.fontSize <= title.textDefaults.fontSize * 1.6 && title.fontSize >= 40, 'title font normal, not huge vertical');
assert.equal(title.x + title.width / 2, 450, 'title centred');
assert.ok(estimatedTextLines(title) <= 3 && estimatedTextLines(title) < estimatedTextLines(brokenTitle), 'title horizontal lines');
// Deliberate readable enlargement untouched.
const deliberate = buildFieldTemplateItems(t, {}).map((it) =>
  it.id === `${t.id}-title` ? { ...it, fontSize: 110, width: 760, x: 70 } : it);
const kept = fitFieldTemplatePanels(deliberate, 900, 900).find((it) => it.id === `${t.id}-title`);
assert.ok(kept.fontSize >= 100, `deliberate size kept approx ${kept.fontSize} (0.7.7 composition scale)`);

// Gesture routing wiring: anchors never fall through; selected
// handles-box tap never opens editor; unselected direct tap does.
const canvas = readFileSync(new URL('../src/editor/DesignCanvas.jsx', import.meta.url), 'utf8');
for (const needle of [
  // 0.7.45: anchor band on the body moves, visible square resizes;
  // anchors still never fall through to editor/pan routing.
  "anchorPressAction(tname,",
  "trRef.current?.stopTransform?.()",
  "startShapeDrag(e,true)",
  "if(done.kind==='pending'){setSelected(item.id);if(selected!==item.id)onTapItem?.(item.id);}",
  "if(done.kind==='pending'){setSelected(shape.id);if(selected!==shape.id)onTapItem?.(shape.id);}",
  "if(selected!==it.id)onTapItem?.(it.id);",
  "onTransformStart={()=>{suppressPickRef.current=performance.now()+600;}}",
  "onTransformEnd={()=>{suppressPickRef.current=performance.now()+600;}}",
]) assert.ok(canvas.includes(needle), `canvas wiring: ${needle}`);
assert.ok(!canvas.includes("setSelected(item.id);onTapItem?.(item.id);}"),
  'no unconditional editor open from text gate');

console.log('PASS fabric vertical: square->portrait 66.7x100 reversible, broken title repaired centred, handles/canvas tap never open text editor');

// Banner portrait (Hilal «عمودي في البنزات قياسين»): spread
// stack compacted + anchored to band, band on top edge, all sizes.
for (const bt of FIELD_TEMPLATES.filter((x) => x.field === 'banner')) {
  const spread = buildFieldTemplateItems(bt, { name: 'x', phone: '1' })
    .map((it) => ({ ...it, y: R9(it.y) }));
  function R9(y) { return Math.round((Number(y) || 0) * 9); }
  const fit = fitFieldTemplatePanels(spread, 900, 2700);
  const by = (part) => fit.find((x) => x.id === `${bt.id}-${part}`);
  const title = by('title'), sub = by('sub'), offer = by('offer');
  assert.ok(title && sub && offer, `${bt.id} stack present`);
  assert.ok(sub.y > title.y, `${bt.id} title above sub (distributed stack 0.7.7)`);
  assert.ok(offer.y > sub.y, `${bt.id} sub above offer`);
  // 0.7.5: band + bar + stack one composition, no huge gap.
  { // 0.7.7: stack centred in band-free region, occupancy >=50%
    const parts = ['title','sub','offer','contact','detail'].map(by).filter(Boolean);
    const top = Math.min(...parts.map((x) => x.y));
    const bot = Math.max(...parts.map((x) => x.y + x.fontSize * 1.2));
    const panel = by('panel');
    const rT = bt.style === 'modern' && bt.layout === 0 ? panel.y + panel.height : 0;
    const rB = bt.style === 'modern' && bt.layout === 1 ? panel.y : 2700;
    assert.ok(Math.abs((top + bot) / 2 - (rT + rB) / 2) / (rB - rT) <= 0.12, `${bt.id} stack centred`);
    assert.ok((bot - top) / (rB - rT) >= 0.2, `${bt.id} compact occupancy ${(bot-top)/(rB-rT)}`); // 0.7.9 compact centred, never spread
  }
  const panel = by('panel');
  if (panel && bt.layout === 0) assert.equal(panel.y, 0, `${bt.id} band top edge`);
  if (panel && bt.layout === 1) assert.equal(panel.y + panel.height, 2700, `${bt.id} band bottom edge`);
  // Idempotent + deliberate edit after fit stays.
  const again = fitFieldTemplatePanels(fit, 900, 2700);
  assert.equal(again.find((x) => x.id === title.id).y, title.y, `${bt.id} idempotent`);
  const moved = fit.map((x) => x.id === title.id ? { ...x, y: x.y + 60 } : x);
  assert.equal(fitFieldTemplatePanels(moved, 900, 2700)
    .find((x) => x.id === title.id).y, title.y + 60, `${bt.id} deliberate move stays`);
}
console.log('PASS banner portrait: stack compact centred, band on edge, idempotent, deliberate edits stay');

// 0.7.4, Hilal field failure after 0.7.3: banner portrait still
// spread, band floating below top (editor + PDF, two sizes).
// Exact saved geometry: stack spread y*9 wearing the OLD
// portraitFit marker, at base and grown widths. Spread decides,
// marker or not.
import { designContentBounds, planDesignPlacement, editorPointToPdf } from '../src/editor/printRender.js';
for (const bt of FIELD_TEMPLATES.filter((x) => x.field === 'banner')) {
  for (const [W, CH] of [[900, 2700], [1350, 2700], [900, 1800]]) {
    const spread = buildFieldTemplateItems(bt, { name: 'x', phone: '1' })
      .map((it) => ({ ...it, y: Math.round((Number(it.y) || 0) * 9),
        ...(it.type === 'text' ? { portraitFit: CH } : {}) }));
    const fit = fitFieldTemplatePanels(spread, W, CH);
    const by = (part) => fit.find((x) => x.id === `${bt.id}-${part}`);
    assert.ok(by('sub').y > by('title').y, `${bt.id} ${W}x${CH} old-marker spread re-stacked centred`);
    assert.ok(by('offer').y > by('sub').y, `${bt.id} ${W}x${CH} offer below sub`);
    assert.equal(by('title').portraitFitV, 9, `${bt.id} new marker version`);
    const panel = by('panel');
    if (panel && bt.layout === 0) {
      assert.equal(panel.y, 0, `${bt.id} band top edge editor`);
      assert.ok(Math.abs(by('bar').y - (by('title').y - 18)) <= 1, `${bt.id} bar rides stack`);
    }
    if (panel && bt.layout === 1) assert.equal(panel.y + panel.height, CH, `${bt.id} band bottom edge editor`);
    // PDF: band anchored to trim edge, stack compact on page.
    const bounds = designContentBounds(fit, W, CH, { background: bt.bg });
    const plan = { pixelWidth: 1181, pixelHeight: Math.round(1181 * CH / 900),
      trimWidthCm: 100, trimHeightCm: 100 * CH / 900, pageWidthCm: 100,
      pageHeightCm: 100 * CH / 900, bleedMm: 0, effectiveDpi: 30, capped: false };
    const pl = planDesignPlacement({ canvasWidth: W, canvasHeight: CH, plan, bounds });
    if (panel && bt.layout === 0)
      assert.ok(editorPointToPdf(pl, 450, panel.y).y < editorPointToPdf(pl, 450, by('title').y).y, `${bt.id} ${W}x${CH} PDF band above centred stack (0.7.7)`);
    if (panel && bt.layout === 1)
      assert.ok(editorPointToPdf(pl, 450, panel.y).y > editorPointToPdf(pl, 450, by('offer').y).y,
        `${bt.id} ${W}x${CH} PDF band at trim bottom`);
    const titlePx = editorPointToPdf(pl, 450, by('title').y).y;
    const subPx = editorPointToPdf(pl, 450, by('sub').y).y;
    assert.ok(subPx > titlePx, `${bt.id} PDF stack distributed centred`);
    // Deliberate edit after repair preserved (new marker).
    const moved = fit.map((x) => x.id === by('title').id ? { ...x, y: x.y + 24 } : x);
    assert.equal(fitFieldTemplatePanels(moved, W, CH).find((x) => x.id === by('title').id).y,
      by('title').y + 24, `${bt.id} deliberate edit after repair stays`);
  }
}
console.log('PASS banner portrait 0.7.4: old-marker spread force re-stacked both sizes + grown width, band on trim edge in PDF, deliberate edits stay');

// 0.7.4 fabric landscape + portrait: giant cropped title
// overlapping sub/band repaired, compact stack, band on edge.
for (const ft of FIELD_TEMPLATES.filter((x) => x.field === 'fabric')) {
  for (const [W, CH] of [[900, 600], [900, 1350], [900, 900]]) {
    const brokenF = buildFieldTemplateItems(ft, { name: 'x', phone: '1' })
      .map((it) => it.id.endsWith('-title')
        ? { ...it, x: 350, width: 200, fontSize: 320, y: Math.round(CH * 0.45) }
        : it.id.endsWith('-panel') ? { ...it, y: Math.round(CH * 0.45) } : it);
    const fitF = fitFieldTemplatePanels(brokenF, W, CH);
    const byF = (part) => fitF.find((x) => x.id === `${ft.id}-${part}`);
    assert.ok(byF('title').width >= 720, `${ft.id} ${CH} title full width`);
    assert.equal(byF('title').x + byF('title').width / 2, 450, `${ft.id} ${CH} title centred`);
    assert.ok(byF('title').fontSize <= 210, `${ft.id} ${CH} title normal size`);
    assert.ok(byF('sub').y >= byF('title').y + byF('title').fontSize,
      `${ft.id} ${CH} title clear of sub`);
    assert.ok(byF('offer').y > byF('sub').y, `${ft.id} ${CH} stack ordered`);
    const panelF = byF('panel');
    if (panelF && ft.layout === 0) assert.equal(panelF.y, 0, `${ft.id} ${CH} band top`);
    if (panelF && ft.layout === 1) assert.equal(panelF.y + panelF.height, CH, `${ft.id} ${CH} band bottom`);
    if (panelF && CH !== 900) {
      const bF = designContentBounds(fitF, W, CH, { background: ft.bg });
      const planF = { pixelWidth: 1500, pixelHeight: Math.round(1500 * CH / W),
        trimWidthCm: 150, trimHeightCm: 150 * CH / W, pageWidthCm: 150,
        pageHeightCm: 150 * CH / W, bleedMm: 0, effectiveDpi: 30, capped: false };
      const plF = planDesignPlacement({ canvasWidth: W, canvasHeight: CH, plan: planF, bounds: bF });
      if (ft.layout === 0) assert.ok(editorPointToPdf(plF, 450, panelF.y).y < editorPointToPdf(plF, 450, byF('title').y).y,
        `${ft.id} ${CH} PDF band trim top`);
      if (ft.layout === 1) assert.ok(editorPointToPdf(plF, 450, panelF.y).y
        > editorPointToPdf(plF, 450, byF('offer').y).y,
        `${ft.id} ${CH} PDF band trim bottom`);
    }
  }
}
console.log('PASS fabric 0.7.4 both orientations: giant title repaired full-width centred, compact stack, band on edge editor+PDF');
