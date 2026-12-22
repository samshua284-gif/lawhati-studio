// 0.7.35, Hilal «ما زالت خطوط في اللون»: gradient banding lines
// in the saved sticker PDF. Dithering inside gradient areas
// breaks the coherent 8-bit step edges before JPEG encoding.
// Matrix: all 5 fields, modern+classic templates, portrait/
// landscape/square/grown boards — every modern panel yields a
// dither rect covering the band incl. bleed; classic/solid
// designs yield none. Pixel proof: a turquoise ramp like his
// sticker loses its flat bands after dithering, white/black
// stay exact, alpha untouched, strips join seamlessly.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FIELD_TEMPLATES, buildFieldTemplateItems, fitFieldTemplatePanels } from '../src/editor/fieldTemplates.js';
import { planPrintPdf } from '../src/editor/printPdf.js';
import { designContentBounds, planDesignPlacement, gradientDitherRects } from '../src/editor/printRender.js';
import { ditherPixels, ditherNoiseAt, designHasGradient } from '../src/editor/gradientDither.js';

assert.equal(JSON.parse(readFileSync('package.json', 'utf8')).version, '0.7.35');
let modern = 0, classic = 0, cells = 0;

for (const t of FIELD_TEMPLATES) {
  for (const [W, CH] of [[900, 300], [900, 900], [900, 1350], [1575, 525], [1575, 2363]]) {
    const items = fitFieldTemplatePanels(buildFieldTemplateItems(t, {}), W, CH);
    const bounds = designContentBounds(items, W, CH, { background: t.bg });
    const plan = planPrintPdf({ widthCm: t.w, heightCm: t.w * CH / W, bleedMm: 3 });
    const pl = planDesignPlacement({ canvasWidth: W, canvasHeight: CH, plan, bounds });
    const rects = gradientDitherRects(items, pl, { y: 0, height: pl.pageHeightPx });
    cells++;
    if (t.style === 'modern') {
      modern++;
      assert.ok(designHasGradient(items), `${t.id}: gradient design`);
      assert.ok(rects.length >= 1, `${t.id} ${W}x${CH}: dither rect for the band`);
      const r = rects[0];
      assert.ok(r.x <= 0 && r.x + r.width >= pl.pageWidthPx - 1,
        `${t.id} ${W}x${CH}: dither spans full page width incl bleed`);
    } else {
      classic++;
      assert.equal(rects.length, 0, `${t.id} ${W}x${CH}: classic has no gradient rects`);
    }
  }
}
// A user gradient shape (not a panel) in any field dithers too,
// rotated included; a solid shape does not.
{
  const items = [
    { id: 's1', type: 'shape', shapeKind: 'rectangle', x: 100, y: 100, width: 400, height: 200, rotation: 30, gradientStops: [0, '#083547', 1, '#2cd2be'] },
    { id: 's2', type: 'shape', shapeKind: 'rectangle', x: 0, y: 0, width: 900, height: 900, fill: '#123456' },
  ];
  const plan = planPrintPdf({ widthCm: 10, heightCm: 10, bleedMm: 3 });
  const pl = planDesignPlacement({ canvasWidth: 900, canvasHeight: 900, plan, bounds: { x: 0, y: 0, width: 900, height: 900 } });
  const rects = gradientDitherRects(items, pl, { y: 0, height: pl.pageHeightPx });
  assert.equal(rects.length, 1, 'only the gradient shape dithers');
  assert.ok(rects[0].width > 400 * pl.scale, 'rotated bbox expanded');
  assert.equal(gradientDitherRects([items[1]], pl, { y: 0, height: 10 }).length, 0, 'solid design: no rects');
  assert.equal(designHasGradient([items[1]]), false, 'solid design: no gradient');
}

// Pixel proof on his turquoise ramp (sticker width at print res).
const W = 1181, H = 300;
const stops = [[0, [8, 53, 71]], [0.5, [8, 145, 178]], [1, [44, 210, 190]]];
const ramp = () => {
  const d = new Uint8ClampedArray(W * H * 4);
  for (let x = 0; x < W; x++) {
    const t = x / (W - 1);
    const [a, b] = t <= 0.5 ? [stops[0], stops[1]] : [stops[1], stops[2]];
    const f = (t - a[0]) / (b[0] - a[0]);
    for (let y = 0; y < H; y++) {
      const i = (y * W + x) * 4;
      for (let c = 0; c < 3; c++) d[i + c] = a[1][c] + (b[1][c] - a[1][c]) * f;
      d[i + 3] = 255;
    }
  }
  return d;
};
const flatFraction = (d) => {
  // Share of adjacent columns whose green column-mean is
  // identical — the visible flat bands.
  let flat = 0;
  let prev = null;
  for (let x = 0; x < W; x++) {
    let sum = 0;
    for (let y = 0; y < H; y++) sum += d[(y * W + x) * 4 + 1];
    const mean = sum / H;
    if (prev !== null && Math.abs(mean - prev) < 0.01) flat++;
    prev = mean;
  }
  return flat / (W - 1);
};
const before = ramp();
assert.ok(flatFraction(before) > 0.7, `ramp bands before dither (${flatFraction(before).toFixed(2)})`);
const after = ramp();
ditherPixels(after, W, H, { rects: [{ x: 0, y: 0, width: W, height: H }] });
assert.ok(flatFraction(after) < 0.1, `bands broken after dither (${flatFraction(after).toFixed(3)})`);
// Mean colour preserved (dither averages out).
{
  let sb = 0, sa = 0;
  for (let i = 1; i < before.length; i += 4) { sb += before[i]; sa += after[i]; }
  assert.ok(Math.abs(sa - sb) / (W * H) < 0.1, 'mean colour unchanged');
}
// White and black stay exact; alpha untouched; empty rects = no-op.
{
  const d = new Uint8ClampedArray([255, 255, 255, 255, 0, 0, 0, 255, 100, 150, 200, 0]);
  ditherPixels(d, 3, 1, {});
  assert.deepEqual([...d.slice(0, 8)], [255, 255, 255, 255, 0, 0, 0, 255], 'white/black exact');
  assert.equal(d[11], 0, 'alpha untouched');
  const e = ramp(); const copy = new Uint8ClampedArray(e);
  assert.equal(ditherPixels(e, W, H, { rects: [] }), 0, 'empty rects touch nothing');
  assert.deepEqual(e, copy, 'empty rects leave pixels identical');
}
// Strip continuity: dithering in two strips with offsetY equals
// dithering the whole image at once.
{
  const whole = ramp(); ditherPixels(whole, W, H, {});
  const top = ramp().slice(0, W * 100 * 4); ditherPixels(top, W, 100, { offsetY: 0 });
  const bot = ramp().slice(W * 100 * 4); ditherPixels(bot, W, H - 100, { offsetY: 100 });
  assert.deepEqual(top, whole.slice(0, W * 100 * 4), 'top strip matches whole');
  assert.deepEqual(bot, whole.slice(W * 100 * 4), 'bottom strip matches whole (no seam)');
}
assert.ok(Math.abs(ditherNoiseAt(5, 5)) < 1 && ditherNoiseAt(5, 5) === ditherNoiseAt(5, 5), 'noise deterministic');

console.log(`PASS 0.7.35 gradient dither breaks banding lines, all fields/templates/orientations cells=${cells} modern=${modern} classic=${classic}`);
