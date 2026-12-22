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
import { designContentBounds, planDesignPlacement, gradientDitherRects, gradientDitherSpecs } from '../src/editor/printRender.js';
import { ditherPixels, ditherNoiseAt, coarseNoiseAt, designHasGradient, parseGradientStops, gradientFloatColor, densifyGradientStops, rgbToOklab, GRADIENT_DITHER_AMP, GRADIENT_DITHER_BLOCK, GRADIENT_COARSE_BLOCK } from '../src/editor/gradientDither.js';
import { buildPrintPdfParts, PRINT_LOSSLESS_MAX_PIXELS } from '../src/editor/printPdf.js';
import { createPrintStripCache } from '../src/editor/printStripCache.js';
import { deflateSync, inflateSync } from 'node:zlib';

assert.equal(JSON.parse(readFileSync('package.json', 'utf8')).version, '0.7.44');
let modern = 0, classic = 0, cells = 0;

for (const t of FIELD_TEMPLATES) {
  for (const [W, CH] of [[900, 300], [900, 900], [900, 1350], [1575, 525], [1575, 2363]]) {
    const items = fitFieldTemplatePanels(buildFieldTemplateItems(t, {}), W, CH);
    const bounds = designContentBounds(items, W, CH, { background: t.bg });
    const plan = planPrintPdf({ widthCm: t.w, heightCm: t.w * CH / W, bleedMm: 3 });
    const pl = planDesignPlacement({ canvasWidth: W, canvasHeight: CH, plan, bounds });
    const rects = gradientDitherRects(items, pl, { y: 0, height: pl.pageHeightPx });
    const specs = gradientDitherSpecs(items, pl, { y: 0, height: pl.pageHeightPx });
    cells++;
    if (t.style === 'modern') {
      assert.ok(specs.length >= 1, `${t.id} ${W}x${CH}: analytic spec for the band`);
      assert.ok(parseGradientStops(specs[0].stops), `${t.id}: spec stops parse`);
      assert.ok(specs[0].rect.width >= pl.pageWidthPx - 1, `${t.id}: spec spans page width`);
    } else {
      assert.equal(specs.length, 0, `${t.id} ${W}x${CH}: classic has no specs`);
    }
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
// Grain actually present at the measured strength: green
// residual std after removing the ramp trend. Through real
// JPEG q97 + viewer downscale (measured 2026-12-22 on indigo
// and turquoise ramps) this per-channel 4x4 noise cut column
// step peaks to ~0.4-0.8 levels vs ~1.5-2 for 0.7.35.
const grainStd = (d) => {
  let mean = 0; const n = W * H;
  for (let i = 1; i < d.length; i += 4) mean += d[i];
  mean /= n;
  let v = 0;
  for (let x = 0; x < W; x++) {
    let col = 0;
    for (let y = 0; y < H; y++) col += d[(y * W + x) * 4 + 1];
    col /= H;
    for (let y = 0; y < H; y++) { const r = d[(y * W + x) * 4 + 1] - col; v += r * r; }
  }
  return Math.sqrt(v / n);
};
const before = ramp();
assert.ok(grainStd(before) < 0.01, 'ramp smooth before dither');
const after = ramp();
ditherPixels(after, W, H, { rects: [{ x: 0, y: 0, width: W, height: H }] });
assert.ok(grainStd(after) > 0.8 && grainStd(after) < 1.8,
  `dither grain at measured strength (std ${grainStd(after).toFixed(2)})`);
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
// 0.7.36: per-channel 4x4 block noise survives JPEG + viewer
// downscale (measured step peaks ~0.4-0.8 vs ~1.5-2 before).
assert.equal(GRADIENT_DITHER_BLOCK, 4);
assert.ok(GRADIENT_DITHER_AMP >= 2.4 && GRADIENT_DITHER_AMP <= 3, 'amp strong enough, no visible grain');
assert.equal(ditherNoiseAt(8, 8, 0), ditherNoiseAt(11, 11, 0), 'noise constant inside 4x4 block');
assert.notEqual(ditherNoiseAt(8, 8, 0), ditherNoiseAt(12, 8, 0), 'noise changes across blocks');
{
  let differ = 0;
  for (let x = 0; x < 200; x += 4) if (ditherNoiseAt(x, 0, 0) !== ditherNoiseAt(x, 0, 1)) differ++;
  assert.ok(differ >= 45, `channels independent (${differ}/50)`);
}
// Strip continuity at a non-block-multiple offset too.
{
  const whole = ramp(); ditherPixels(whole, W, H, {});
  const cut = 101;
  const top = ramp().slice(0, W * cut * 4); ditherPixels(top, W, cut, { offsetY: 0 });
  const bot = ramp().slice(W * cut * 4); ditherPixels(bot, W, H - cut, { offsetY: cut });
  assert.deepEqual(bot, whole.slice(W * cut * 4), 'odd-offset strip matches whole (no seam)');
}

// 0.7.38 all solutions at once: analytic float re-render.
// Quantized indigo ramp (his sticker) + white text block on it;
// after spec dither the column-mean profile tracks the ideal
// float ramp (wobble << 0.7.36 noise-on-quantized), and the
// white text stays exact.
{
  const stopsRaw = [0, '#0a0c26', 0.35, '#26208c', 0.62, '#2650dc', 0.85, '#14a0dc', 1, '#1ed7cd'];
  const parsed = parseGradientStops(stopsRaw);
  const fc = [0, 0, 0];
  const mk = () => {
    const d = new Uint8ClampedArray(W * H * 4);
    for (let x = 0; x < W; x++) {
      gradientFloatColor(parsed, x / (W - 1), fc);
      for (let y = 0; y < H; y++) {
        const i = (y * W + x) * 4;
        d[i] = fc[0]; d[i + 1] = fc[1]; d[i + 2] = fc[2]; d[i + 3] = 255;
      }
    }
    // white text block
    for (let y = 100; y < 130; y++) for (let x = 500; x < 700; x++) {
      const i = (y * W + x) * 4; d[i] = d[i + 1] = d[i + 2] = 255;
    }
    return d;
  };
  const spec = { rect: { x: 0, y: 0, width: W, height: H }, stops: stopsRaw,
    direction: 'horizontal', opacity: 1, ax0: 0, ay0: 0, ax1: W - 1, ay1: 0 };
  const wobble = (d) => {
    let worst = 0;
    for (let c = 0; c < 3; c++) {
      let se = 0;
      for (let x = 0; x < W; x++) {
        let col = 0, n = 0;
        for (let y = 0; y < H; y++) { if (y >= 100 && y < 130 && x >= 500 && x < 700) continue; col += d[(y * W + x) * 4 + c]; n++; }
        gradientFloatColor(parsed, x / (W - 1), fc);
        se += (col / n - fc[c]) ** 2;
      }
      worst = Math.max(worst, Math.sqrt(se / W));
    }
    return worst;
  };
  const plain = mk(); ditherPixels(plain, W, H, { rects: [{ x: 0, y: 0, width: W, height: H }] });
  const analytic = mk(); ditherPixels(analytic, W, H, { specs: [spec] });
  assert.ok(wobble(analytic) < 0.35, `analytic column wobble ${wobble(analytic).toFixed(3)}`);
  assert.ok(wobble(analytic) < wobble(plain), 'analytic beats noise-on-quantized');
  const ti = (115 * W + 600) * 4;
  assert.deepEqual([...analytic.slice(ti, ti + 3)], [255, 255, 255], 'white text exact after analytic');
  // Strip continuity with specs at an odd offset.
  const whole = mk(); ditherPixels(whole, W, H, { specs: [spec] });
  const cut = 101;
  const bot = mk().slice(W * cut * 4);
  ditherPixels(bot, W, H - cut, { specs: [{ ...spec, rect: { x: 0, y: -cut, width: W, height: H }, ay0: -cut, ay1: -cut }], offsetY: cut });
  assert.deepEqual(bot, whole.slice(W * cut * 4), 'analytic strip matches whole (no seam)');
}
// Lossless flate strip in the PDF parts + cache round-trip.
{
  assert.ok(PRINT_LOSSLESS_MAX_PIXELS >= 20_000_000, 'lossless cap covers sticker/paper/banner');
  const plan = planPrintPdf({ widthCm: 10, heightCm: 10, bleedMm: 3 });
  const w = plan.pixelWidth, h = 4;
  const rows = new Uint8Array((1 + w * 3) * h);
  for (let y = 0; y < h; y++) { rows[y * (1 + w * 3)] = 1; rows.fill(7, y * (1 + w * 3) + 1, (y + 1) * (1 + w * 3)); }
  const flateBytes = new Uint8Array(deflateSync(rows));
  assert.deepEqual(new Uint8Array(inflateSync(flateBytes)), rows, 'flate round-trip');
  const parts = buildPrintPdfParts({ strips: [{ flateBytes, y: 0, height: h }], plan, title: 't' });
  const head = Buffer.concat(parts.map((p) => Buffer.from(p))).toString('latin1');
  assert.ok(head.includes('/Filter /FlateDecode'), 'PDF strip is FlateDecode');
  assert.ok(head.includes('/Predictor 15'), 'PDF strip predictor declared');
  const cache = createPrintStripCache();
  cache.set('k', [{ flateBytes, y: 0, height: h }]);
  assert.deepEqual(cache.get('k')[0].flateBytes, flateBytes, 'cache preserves flate strip');
}

// 0.7.38, Hilal «ما زال توجد ظلال لونيه»: OKLab monotone-spline
// path (uniform lightness steps, exact endpoints/mid stop),
// densified painter stops, coarse multi-scale dither.
{
  const raw = [0, '#12182b', 0.5, '#4238ca', 1, '#07b2d3'];
  const parsed = parseGradientStops(raw); const fc = [0, 0, 0]; const Ls = [];
  for (let i = 0; i <= 40; i++) { gradientFloatColor(parsed, i / 40, fc); Ls.push(rgbToOklab(fc)[0]); }
  const steps = Ls.slice(1).map((v, i) => v - Ls[i]);
  assert.ok(Math.min(...steps) > 0.011 && Math.max(...steps) < 0.0135,
    `uniform lightness steps ${Math.min(...steps).toFixed(4)}-${Math.max(...steps).toFixed(4)} (sRGB was 0.0075-0.0148)`);
  gradientFloatColor(parsed, 0, fc); assert.deepEqual(fc, [18, 24, 43], 'start stop exact');
  gradientFloatColor(parsed, 0.5, fc); assert.deepEqual(fc.map(Math.round), [66, 56, 202], 'mid stop exact');
  gradientFloatColor(parsed, 1, fc); assert.deepEqual(fc, [7, 178, 211], 'end stop exact');
  const dense = densifyGradientStops(raw);
  assert.equal(dense.length, 66, '33 densified painter stops');
  assert.equal(dense[1], '#12182b'); assert.equal(dense[65], '#07b2d3');
  assert.equal(GRADIENT_COARSE_BLOCK, 16);
  assert.equal(coarseNoiseAt(16, 16, 0), coarseNoiseAt(31, 31, 0), 'coarse noise constant in 16x16');
  assert.notEqual(coarseNoiseAt(16, 16, 0), coarseNoiseAt(32, 16, 0), 'coarse noise changes across blocks');
}
console.log(`PASS 0.7.38 gradient shades (OKLab spline + multi-scale dither + lossless 20MP/q99), all fields/templates/orientations cells=${cells} modern=${modern} classic=${classic}`);
