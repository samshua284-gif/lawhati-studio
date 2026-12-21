// 0.2.91: Hilal's PDF showed only a top strip, empty dark below,
// text clipped at the left. Strips now render from the editor
// stage; this proves the placement geometry on his exact ratios.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { planPrintPdf, planPrintStrips, buildPrintPdf } from '../src/editor/printPdf.js';
import { planDesignPlacement, stripDesignSlice } from '../src/editor/printRender.js';

const near = (a, b, tol = 1) => Math.abs(a - b) <= tol;

// His case: canvas 2475x825 (275% grown), trim 100x33.33, bleed 3mm.
const plan = planPrintPdf({ widthCm: 100, heightCm: 33.33, bleedMm: 3 });
assert.equal(plan.pixelWidth, 7698, `pixel width ${plan.pixelWidth}`);
assert.equal(plan.pixelHeight, 2598, `pixel height ${plan.pixelHeight}`);
assert.equal(plan.effectiveDpi, 194);
const place = planDesignPlacement({ canvasWidth: 2475, canvasHeight: 825, plan });
// Destination is the trim exactly: no empty band, no clipping.
assert.ok(near(place.destX, place.bleedPxX, 1), `destX ${place.destX} vs bleed ${place.bleedPxX}`);
assert.ok(near(place.destY, place.bleedPxY, 1), `destY ${place.destY} vs bleed ${place.bleedPxY}`);
assert.ok(near(place.destWidth, place.trimWidthPx, 5), `destW ${place.destWidth} vs trim ${place.trimWidthPx}`);
assert.ok(near(place.destHeight, place.trimHeightPx, 5), `destH ${place.destHeight} vs trim ${place.trimHeightPx}`);
assert.ok(near(place.destWidth / place.destHeight, 2475 / 825, 0.001), 'ratio preserved');

// Every strip carries design content; slices tile the canvas
// exactly once, top to bottom, with no gap and no overlap.
const strips = planPrintStrips(plan);
let covered = 0, expectSrcY = 0, contentStrips = 0;
for (const strip of strips) {
  const slice = stripDesignSlice(place, strip);
  if (!slice) continue;
  contentStrips++;
  assert.ok(near(slice.srcY, expectSrcY, 0.01), `slice srcY ${slice.srcY} expected ${expectSrcY}`);
  assert.ok(slice.destY >= 0 && slice.destY + slice.destHeight <= strip.height + 0.01);
  expectSrcY += slice.srcHeight;
  covered += slice.destHeight;
}
assert.ok(contentStrips >= strips.length - 1, `content strips ${contentStrips}/${strips.length}`);
assert.ok(near(expectSrcY, 825, 0.5), `canvas covered to ${expectSrcY}/825`);
assert.ok(near(covered, place.destHeight, 1), 'dest height fully covered');

// Ratio mismatch contains whole frame centred, never clips.
const tall = planDesignPlacement({ canvasWidth: 900, canvasHeight: 2700, plan });
assert.ok(tall.destWidth <= tall.trimWidthPx + 0.01 && tall.destHeight <= tall.trimHeightPx + 0.01);
assert.ok(near(tall.destHeight, tall.trimHeightPx, 1));
assert.ok(tall.destX > tall.bleedPxX, 'centred with side bands, not clipped');

// Invalid geometry refused.
assert.equal(planDesignPlacement({ canvasWidth: 0, canvasHeight: 10, plan }), null);
assert.equal(stripDesignSlice(place, { y: 0, height: 1 }), null, 'pure bleed strip has no slice');

// A real PDF from these strips: page size exact, all strips present.
const fakeJpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 0xff, 0xd9]);
const pdf = buildPrintPdf({ strips: strips.map(s => ({ jpegBytes: fakeJpeg, y: s.y, height: s.height })), plan, title: 'السلام عليكم' });
const text = Buffer.from(pdf).toString('latin1');
assert.equal((text.match(/\/Subtype \/Image/g) || []).length, strips.length);

// Wiring: PDF renders from stage, no nested-SVG strip route,
// outside-frame warning in the success notice, SVG clipped+wrapped.
const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
assert.ok(app.includes('planDesignPlacement({canvasWidth,canvasHeight,plan})'), 'placement planned');
assert.ok(app.includes('stage.toCanvas({x:0,y:slice.srcY*stageScale'), 'strips drawn from editor stage');
assert.ok(!app.includes('nestedSvg'), 'nested SVG strip route removed');
assert.ok(app.includes('outsideCount'), 'outside-frame count computed');
assert.ok(app.includes('عنصر خارج حدود لوحة التصميم وقد يظهر مقصوصاً'), 'outside warning shown');
assert.ok(app.includes('lawhatiFrameClip'), 'SVG clipped to frame');
assert.ok(app.includes('measureText'), 'SVG text wrapped by measured width');

console.log(`print render ok: Hilal 100x33.33+3mm ${plan.pixelWidth}x${plan.pixelHeight}@${plan.effectiveDpi}dpi, dest=trim ${Math.round(place.destWidth)}x${Math.round(place.destHeight)}, ${contentStrips}/${strips.length} strips carry design, canvas covered ${Math.round(expectSrcY)}/825`);
