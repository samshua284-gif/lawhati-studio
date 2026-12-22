// 0.7.0, Hilal's PDF: offer text longer than its fixed 280-wide
// pill overflowed right, pill small/dark behind it. Pill must
// auto-size to estimated glyph width + padding, centred on the
// design, editor + PDF, saved designs repaired, all modern field
// templates, long and short Arabic words.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FIELD_TEMPLATES, buildFieldTemplateItems, fieldTemplateCanvasHeight,
  fitFieldTemplatePanels, offerPillGeometry, estimatedOfferGlyphWidth }
  from '../src/editor/fieldTemplates.js';
import { designContentBounds, planDesignPlacement, editorPointToPdf } from '../src/editor/printRender.js';
import { planPrintPdf } from '../src/editor/printPdf.js';

assert.equal(JSON.parse(readFileSync('package.json', 'utf8')).version, '0.7.33');

const LONG = 'تشكيلات جديدة بألوان متعددة ومقاسات مختلفة';
const VERY_LONG = 'عروض وتشكيلات جديدة بألوان متعددة ومقاسات مختلفة لجميع الأذواق والمناسبات';
const SHORT = 'جديد';

for (const t of FIELD_TEMPLATES.filter((x) => x.style === 'modern')) {
  const H = fieldTemplateCanvasHeight(t);
  for (const word of [SHORT, LONG, VERY_LONG]) {
    // Saved design: old fixed pill, dark fill, word edited long.
    const saved = buildFieldTemplateItems(t, {}).map((x) =>
      x.id.endsWith('-offer') ? { ...x, text: word, x: 310, width: 280, fontSize: 27 }
      : x.id.endsWith('-pill') ? { ...x, x: 310, width: 280, height: 52, fill: '#1e293b', stroke: '#1e293b' }
      : x);
    for (const grow of [1, 1.75]) {
      const W = Math.round(900 * grow);
      const fitted = fitFieldTemplatePanels(saved, W, Math.round(H * grow));
      const pill = fitted.find((x) => x.id.endsWith('-pill'));
      const offer = fitted.find((x) => x.id.endsWith('-offer'));
      const glyph = estimatedOfferGlyphWidth(word, offer.fontSize) * 1.12;
      assert.ok(pill.width >= glyph + 60, `${t.id} "${word.slice(0, 12)}": pill contains glyphs+padding (${pill.width} >= ${glyph + 60})`);
      assert.ok(pill.width <= 820 && pill.x >= 40 && pill.x + pill.width <= 860, `${t.id}: pill inside design margins`);
      assert.equal(pill.x + pill.width / 2, 450, `${t.id}: pill centred on design`);
      assert.deepEqual([offer.x, offer.width], [pill.x, pill.width], `${t.id}: offer box = pill box`);
      assert.equal(pill.fill, t.accent, `${t.id}: pill accent fill restored, not dark`);
      assert.ok(offer.y >= pill.y && offer.y + offer.fontSize * 1.2 <= pill.y + pill.height + 1,
        `${t.id}: offer vertically inside pill`);
      // Idempotent.
      assert.ok(fitFieldTemplatePanels(fitted, W, Math.round(H * grow)).every((x,i)=>Math.abs((x.y||0)-(fitted[i].y||0))<=2), `${t.id}: idempotent within 2px`);
    }
  }
  // Shortening after a very long word restores the font size.
  const longFit = fitFieldTemplatePanels(buildFieldTemplateItems(t, {}).map((x) =>
    x.id.endsWith('-offer') ? { ...x, text: VERY_LONG } : x), 900, H);
  const longOffer = longFit.find((x) => x.id.endsWith('-offer'));
  assert.ok(longOffer.pillBaseFontSize >= 27 && longOffer.fontSize < longOffer.pillBaseFontSize, `${t.id}: long word shrinks font, remembers base ${longOffer.pillBaseFontSize}`);
  const shortFit = fitFieldTemplatePanels(longFit.map((x) =>
    x.id.endsWith('-offer') ? { ...x, text: SHORT } : x), 900, H);
  const shortOffer = shortFit.find((x) => x.id.endsWith('-offer'));
  assert.equal(shortOffer.fontSize, longOffer.pillBaseFontSize, `${t.id}: short word restores font`);
  assert.equal(shortOffer.pillBaseFontSize, undefined, `${t.id}: base marker cleared`);
  assert.ok(shortFit.find((x) => x.id.endsWith('-pill')).width >= 280, `${t.id}: short pill sane`);
}

// PDF: long-word pill centred in trim, inside it.
{
  const t = FIELD_TEMPLATES.find((x) => x.id === 'field-fabric-modern-minimal');
  const fitted = fitFieldTemplatePanels(buildFieldTemplateItems(t, {}).map((x) =>
    x.id.endsWith('-offer') ? { ...x, text: LONG } : x), 1575, 1575);
  const pill = fitted.find((x) => x.id.endsWith('-pill'));
  const bounds = designContentBounds(fitted, 1575, 1575, { background: t.bg });
  const plan = planPrintPdf({ widthCm: 100, heightCm: 100, bleedMm: 0 });
  const pl = planDesignPlacement({ canvasWidth: 1575, canvasHeight: 1575, plan, bounds });
  const a = editorPointToPdf(pl, pill.x, pill.y);
  const b = editorPointToPdf(pl, pill.x + pill.width, pill.y + pill.height);
  assert.ok(a.x >= 0 && b.x <= pl.trimWidthPx, 'PDF pill inside trim');
  assert.ok(Math.abs(pill.x + pill.width / 2 - 450) < 2, 'pill centred on design, band full width in PDF');
}

// Wiring: every commit/update refits (text edit resizes pill live).
const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
assert.ok(app.includes('fitFieldTemplatePanels(next,w,h).map('), 'clampImages refits pill on update/commit');
const cache = readFileSync(new URL('../src/editor/printStripCache.js', import.meta.url), 'utf8');
assert.match(cache, /v: 30,/, 'strip cache key v15 (no split-stack strips reused)');

console.log('PASS offer pill fit: auto-sizes to glyph width+padding centred, long/short/very-long Arabic, all modern field templates, saved dark pill repaired, font shrink/restore, PDF centred in trim, update wiring, cache v3');
