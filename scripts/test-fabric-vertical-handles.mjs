// 0.7.3, Hilal 2026-12-22 fabric vertical: «عند الضغط في مربع
// المقابض يعيدك الى مربع النص وايضا عند التبديل الى عمودي
// المربع الذهبي لايتغير» + title huge vertical letters.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { boardOrientation, switchBoardOrientation, orientationTargetSize, canvasHeightFor, estimatedTextLines } from '../src/editor/boardOrientation.js';
import { FIELD_TEMPLATES, buildFieldTemplateItems, fitFieldTemplatePanels } from '../src/editor/fieldTemplates.js';

assert.equal(JSON.parse(readFileSync('package.json', 'utf8')).version, '0.7.3');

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
assert.equal(title.width, title.textDefaults.width, 'title width restored');
assert.equal(title.fontSize, title.textDefaults.fontSize, 'title font normal');
assert.equal(title.x + title.width / 2, 450, 'title centred');
assert.ok(estimatedTextLines(title) <= 3 && estimatedTextLines(title) < estimatedTextLines(brokenTitle), 'title horizontal lines');
// Deliberate readable enlargement untouched.
const deliberate = buildFieldTemplateItems(t, {}).map((it) =>
  it.id === `${t.id}-title` ? { ...it, fontSize: 110, width: 760, x: 70 } : it);
const kept = fitFieldTemplatePanels(deliberate, 900, 900).find((it) => it.id === `${t.id}-title`);
assert.equal(kept.fontSize, 110, 'deliberate size kept');

// Gesture routing wiring: anchors never fall through; selected
// handles-box tap never opens editor; unselected direct tap does.
const canvas = readFileSync(new URL('../src/editor/DesignCanvas.jsx', import.meta.url), 'utf8');
for (const needle of [
  "if(isAnchor){suppressPickRef.current=performance.now()+600;return;}",
  "if(done.kind==='pending'){setSelected(item.id);if(selected!==item.id)onTapItem?.(item.id);}",
  "if(done.kind==='pending'){setSelected(shape.id);if(selected!==shape.id)onTapItem?.(shape.id);}",
  "if(selected!==it.id)onTapItem?.(it.id);",
  "onTransformStart={()=>{suppressPickRef.current=performance.now()+600;}}",
  "onTransformEnd={()=>{suppressPickRef.current=performance.now()+600;}}",
]) assert.ok(canvas.includes(needle), `canvas wiring: ${needle}`);
assert.ok(!canvas.includes("setSelected(item.id);onTapItem?.(item.id);}"),
  'no unconditional editor open from text gate');

console.log('PASS fabric vertical: square->portrait 66.7x100 reversible, broken title repaired centred, handles never open text editor, unselected tap still does');

// Banner portrait (Hilal «عمودي في البنزات قياسين»): spread
// stack compacted + centred, band on top edge, all sizes.
for (const bt of FIELD_TEMPLATES.filter((x) => x.field === 'banner')) {
  const spread = buildFieldTemplateItems(bt, { name: 'x', phone: '1' })
    .map((it) => ({ ...it, y: R9(it.y) }));
  function R9(y) { return Math.round((Number(y) || 0) * 9); }
  const fit = fitFieldTemplatePanels(spread, 900, 2700);
  const by = (part) => fit.find((x) => x.id === `${bt.id}-${part}`);
  const title = by('title'), sub = by('sub'), offer = by('offer');
  assert.ok(title && sub && offer, `${bt.id} stack present`);
  assert.ok(sub.y - title.y < 160, `${bt.id} title-sub compact ${sub.y - title.y}`);
  assert.ok(offer.y - sub.y < 160, `${bt.id} sub-offer compact ${offer.y - sub.y}`);
  const centre = (title.y + offer.y) / 2;
  assert.ok(Math.abs(centre - 1350) < 220, `${bt.id} stack centred ${centre}`);
  const panel = by('panel');
  if (panel && bt.layout === 0) assert.equal(panel.y, 0, `${bt.id} band top edge`);
  if (panel && bt.layout === 1) assert.equal(panel.y + panel.height, 2700, `${bt.id} band bottom edge`);
  // Idempotent + deliberate edit after fit stays.
  const again = fitFieldTemplatePanels(fit, 900, 2700);
  assert.equal(again.find((x) => x.id === title.id).y, title.y, `${bt.id} idempotent`);
  const moved = fit.map((x) => x.id === title.id ? { ...x, y: x.y + 300 } : x);
  assert.equal(fitFieldTemplatePanels(moved, 900, 2700)
    .find((x) => x.id === title.id).y, title.y + 300, `${bt.id} deliberate move stays`);
}
console.log('PASS banner portrait: compact centred stack, band on edge, idempotent, deliberate edits stay');
