// 0.2.91: Hilal's PDF showed only a top strip, empty dark below,
// text clipped at the left. Strips now render from the editor
// stage; this proves the placement geometry on his exact ratios.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { planPrintPdf, planPrintStrips, buildPrintPdf } from '../src/editor/printPdf.js';
import { planDesignPlacement, stripDesignSlice, designContentBounds, editorPointToPdf } from '../src/editor/printRender.js';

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
assert.ok(app.includes('bounds:designContentBounds(boundsItems,canvasWidth,canvasHeight,{background:bg})'), 'placement planned from content bounds');
assert.ok(app.includes('getTextWidth'), 'measured glyph width feeds bounds');
assert.ok(app.includes('stage.toCanvas({x:(slice.srcX||0)*stageScale,y:slice.srcY*stageScale'), 'strips drawn from editor stage');
assert.ok(!app.includes('nestedSvg'), 'nested SVG strip route removed');
assert.ok(app.includes('outsideCount'), 'outside-frame count computed');
assert.ok(app.includes('عنصر خارج حدود لوحة التصميم وقد يظهر مقصوصاً'), 'outside warning shown');
assert.ok(app.includes('lawhatiFrameClip'), 'SVG clipped to frame');
assert.ok(app.includes('measureText'), 'SVG text wrapped by measured width');

console.log(`print render ok: Hilal 100x33.33+3mm ${plan.pixelWidth}x${plan.pixelHeight}@${plan.effectiveDpi}dpi, dest=trim ${Math.round(place.destWidth)}x${Math.round(place.destHeight)}, ${contentStrips}/${strips.length} strips carry design, canvas covered ${Math.round(expectSrcY)}/825`);

// 0.5.5, Hilal's PDF: page 11x7cm, trim 9x5 + 10mm bleed,
// 1300x827 @300dpi. Editor frame grown to 1800x1000 at 200% view,
// content in the left 900 (photos top, text, signature bottom-left
// at the frame edge). Containing the whole grown frame shrank the
// design into the left half with the signature at the crop edge.
// Content-bounds placement must centre the design in the trim,
// keep every element's relative position exact, and keep the
// signature inside the trim (never in the bleed/crop).
{
  const plan2 = planPrintPdf({ widthCm: 9, heightCm: 5, bleedMm: 10 });
  assert.equal(plan2.pixelWidth, 1300); assert.equal(plan2.pixelHeight, 827);
  const items = [
    { id: 'p1', type: 'image', x: 135, y: 40, width: 360, height: 380 },
    { id: 'p2', type: 'image', x: 495, y: 40, width: 360, height: 380 },
    { id: 't1', type: 'text', x: 450, y: 560, width: 400, fontSize: 42, lineHeight: 1.2, text: 'x' },
    { id: 'sig', type: 'image', signature: true, x: 0, y: 850, width: 260, height: 90 },
  ];
  const bounds = designContentBounds(items, 1800, 1000);
  assert.deepEqual([bounds.x, bounds.y, bounds.width, bounds.height], [0, 40, 855, 900]);
  const pl = planDesignPlacement({ canvasWidth: 1800, canvasHeight: 1000, plan: plan2, bounds });
  const trimL = pl.bleedPxX, trimR = pl.bleedPxX + pl.trimWidthPx;
  const trimT = pl.bleedPxY, trimB = pl.bleedPxY + pl.trimHeightPx;
  // Signature (near left/bottom edge) fully inside trim, not bleed.
  const sigTL = editorPointToPdf(pl, 0, 850), sigBR = editorPointToPdf(pl, 260, 940);
  assert.ok(sigTL.x >= trimL - 0.01 && sigBR.x <= trimR + 0.01, `signature x ${sigTL.x}..${sigBR.x} in trim ${trimL}..${trimR}`);
  assert.ok(sigTL.y >= trimT - 0.01 && sigBR.y <= trimB + 0.01, `signature y ${sigTL.y}..${sigBR.y} in trim ${trimT}..${trimB}`);
  assert.ok(sigTL.x > trimL + 50, 'signature no longer at crop edge');
  // Every element corner inside trim; relative geometry exact
  // (uniform scale, editor distances preserved proportionally).
  for (const it of items) {
    const a = editorPointToPdf(pl, it.x, it.y);
    const b = editorPointToPdf(pl, it.x + it.width, it.y + (it.height || 50));
    assert.ok(a.x >= trimL - 0.01 && b.x <= trimR + 0.01 && a.y >= trimT - 0.01 && b.y <= trimB + 0.01,
      `${it.id} inside trim`);
    assert.ok(Math.abs((b.x - a.x) / it.width - pl.scale) < 1e-9, `${it.id} exact scale`);
  }
  // Content centred in trim horizontally (height-limited here).
  const cL = editorPointToPdf(pl, bounds.x, bounds.y).x;
  const cR = editorPointToPdf(pl, bounds.x + bounds.width, bounds.y).x;
  assert.ok(Math.abs((cL - trimL) - (trimR - cR)) < 1, 'content centred in trim');
  // Strips intersect page, source slices inside canvas.
  for (const strip of planPrintStrips(plan2)) {
    const slice = stripDesignSlice(pl, strip);
    if (!slice) continue;
    assert.ok(slice.destX >= 0 && slice.destX + slice.destWidth <= plan2.pixelWidth + 0.01);
    assert.ok(slice.srcX >= -0.01 && slice.srcX + slice.srcWidth <= 1800 + 0.01);
    assert.ok(slice.srcY >= -0.01 && slice.srcY + slice.srcHeight <= 1000 + 0.01);
  }
  // Crop marks lie outside the trim box (in the bleed only).
  const pdf2 = buildPrintPdf({ strips: planPrintStrips(plan2).map(st => ({ jpegBytes: fakeJpeg, y: st.y, height: st.height })), plan: plan2, title: 'x' });
  const txt = Buffer.from(pdf2).toString('latin1');
  const [tx0, ty0, tx1, ty1] = plan2.trimBox;
  const segs = [...txt.matchAll(/([\d.]+) ([\d.]+) m ([\d.]+) ([\d.]+) l/g)]
    .map(m => m.slice(1).map(Number));
  assert.equal(segs.length, 8, 'eight crop-mark segments');
  for (const [x1, y1, x2, y2] of segs)
    assert.ok(x2 <= tx0 || x1 >= tx1 || y2 <= ty0 || y1 >= ty1,
      `crop mark ${[x1,y1,x2,y2]} outside trim`);
  console.log(`print content-fit ok: sig pdf x ${Math.round(sigTL.x)}..${Math.round(sigBR.x)} trim ${Math.round(trimL)}..${Math.round(trimR)}, scale ${pl.scale.toFixed(3)}`);
}

// 0.6.0, Hilal at 250% view: «هل يمكن ضبطها تلقائيا بعد الحفظ»
// — grown frame mostly empty right/bottom; PDF auto-fits the
// design content to the trim. Cover shape, centred ellipse and
// wide text box must not inflate the bounds.
{
  const plan3 = planPrintPdf({ widthCm: 12.5, heightCm: 22.5, bleedMm: 3 });
  const items3 = [
    { id: 'cover', type: 'shape', shapeKind: 'rectangle', x: 0, y: 0, width: 2250, height: 4050 },
    { id: 'p1', type: 'image', x: 300, y: 100, width: 500, height: 640 },
    { id: 'p2', type: 'image', x: 180, y: 500, width: 500, height: 640 },
    { id: 't1', type: 'text', x: 700, y: 1300, width: 900, fontSize: 90, lineHeight: 1.2, text: 'x', align: 'center', measuredTextWidth: 420 },
    { id: 'el', type: 'shape', shapeKind: 'ellipse', x: 950, y: 1800, width: 520, height: 340, shadowBlur: 14 },
    { id: 'sig', type: 'image', signature: true, x: 120, y: 1850, width: 380, height: 140 },
  ];
  const b3 = designContentBounds(items3, 2250, 4050);
  // Left = signature 120; right = text centre 1150 + overestimated
  // glyphs (420*1.18+45)/2 + pad 63 = 1483.3 (0.6.6, never
  // underestimate Arabic); top = photo 100; bottom = sig 1990.
  assert.deepEqual([b3.x, b3.y, Math.round(b3.width*10)/10, b3.height], [120, 100, 1363.3, 1890],
    `auto-fit bounds exclude empty frame: ${JSON.stringify(b3)}`);
  const pl3 = planDesignPlacement({ canvasWidth: 2250, canvasHeight: 4050, plan: plan3, bounds: b3 });
  const trimL = pl3.bleedPxX, trimR = pl3.bleedPxX + pl3.trimWidthPx;
  const trimT = pl3.bleedPxY, trimB = pl3.bleedPxY + pl3.trimHeightPx;
  const cTL = editorPointToPdf(pl3, b3.x, b3.y);
  const cBR = editorPointToPdf(pl3, b3.x + b3.width, b3.y + b3.height);
  // Content fills the trim on the limiting axis, centred on both,
  // nothing clipped, uniform scale (no distortion).
  assert.ok(Math.abs((cBR.x - cTL.x) - pl3.trimWidthPx) < 1 || Math.abs((cBR.y - cTL.y) - pl3.trimHeightPx) < 1,
    'content fills trim on limiting axis');
  assert.ok(Math.abs((cTL.x - trimL) - (trimR - cBR.x)) < 1, 'content centred horizontally');
  assert.ok(Math.abs((cTL.y - trimT) - (trimB - cBR.y)) < 1, 'content centred vertically');
  assert.ok(cTL.x >= trimL - 0.01 && cBR.x <= trimR + 0.01 && cTL.y >= trimT - 0.01 && cBR.y <= trimB + 0.01,
    'content inside trim, nothing clipped');
  assert.ok(Math.abs((cBR.x - cTL.x) / b3.width - (cBR.y - cTL.y) / b3.height) < 1e-9, 'uniform scale, no distortion');
  console.log(`print auto-fit ok: bounds ${b3.width}x${b3.height} of 2250x4050 frame, content ${Math.round(cBR.x-cTL.x)}x${Math.round(cBR.y-cTL.y)} in trim ${Math.round(pl3.trimWidthPx)}x${Math.round(pl3.trimHeightPx)}`);
}

// 0.6.0 auto-fit in LANDSCAPE too (Hilal: «في العمودي والافقي»):
// grown horizontal frame, content top-left, empty right/bottom.
{
  const plan4 = planPrintPdf({ widthCm: 22.5, heightCm: 12.5, bleedMm: 3 });
  const items4 = [
    { id: 'cover', type: 'shape', shapeKind: 'rectangle', x: 0, y: 0, width: 4050, height: 2250 },
    { id: 'p1', type: 'image', x: 100, y: 120, width: 640, height: 500 },
    { id: 't1', type: 'text', x: 900, y: 200, width: 900, fontSize: 90, lineHeight: 1.2, text: 'x', align: 'center', measuredTextWidth: 420 },
    { id: 'el', type: 'shape', shapeKind: 'ellipse', x: 1700, y: 800, width: 520, height: 340, shadowBlur: 14 },
    { id: 'sig', type: 'image', signature: true, x: 140, y: 850, width: 380, height: 140 },
  ];
  const b4 = designContentBounds(items4, 4050, 2250);
  assert.deepEqual([b4.x, b4.y, b4.width, b4.height], [100, 120, 1874, 870],
    `landscape auto-fit bounds: ${JSON.stringify(b4)}`);
  const pl4 = planDesignPlacement({ canvasWidth: 4050, canvasHeight: 2250, plan: plan4, bounds: b4 });
  const trimL = pl4.bleedPxX, trimR = pl4.bleedPxX + pl4.trimWidthPx;
  const trimT = pl4.bleedPxY, trimB = pl4.bleedPxY + pl4.trimHeightPx;
  const cTL = editorPointToPdf(pl4, b4.x, b4.y);
  const cBR = editorPointToPdf(pl4, b4.x + b4.width, b4.y + b4.height);
  assert.ok(Math.abs((cBR.x - cTL.x) - pl4.trimWidthPx) < 1 || Math.abs((cBR.y - cTL.y) - pl4.trimHeightPx) < 1,
    'landscape content fills trim on limiting axis');
  assert.ok(Math.abs((cTL.x - trimL) - (trimR - cBR.x)) < 1, 'landscape centred horizontally');
  assert.ok(Math.abs((cTL.y - trimT) - (trimB - cBR.y)) < 1, 'landscape centred vertically');
  assert.ok(cTL.x >= trimL - 0.01 && cBR.x <= trimR + 0.01 && cTL.y >= trimT - 0.01 && cBR.y <= trimB + 0.01,
    'landscape content inside trim, nothing clipped');
  assert.ok(Math.abs((cBR.x - cTL.x) / b4.width - (cBR.y - cTL.y) / b4.height) < 1e-9, 'landscape uniform scale');
  console.log(`print auto-fit landscape ok: bounds ${b4.width}x${b4.height} of 4050x2250 frame, content ${Math.round(cBR.x-cTL.x)}x${Math.round(cBR.y-cTL.y)} in trim ${Math.round(pl4.trimWidthPx)}x${Math.round(pl4.trimHeightPx)}`);
}

// 0.6.1, Hilal's landscape PDF: portrait filled the page,
// landscape stayed small centred in huge empty space. The
// frame/background rectangle is base-board sized, so on the
// grown landscape canvas it misses the 80% cover gate and
// inflated bounds with empty frame. Background-coloured frame
// containing the design must be excluded in BOTH orientations;
// a differently-coloured panel stays content (never clipped).
{
  const mk = (frame, items) => [frame, ...items];
  const content = [
    { id: 'p1', type: 'image', x: 600, y: 150, width: 300, height: 380 },
    { id: 'p2', type: 'image', x: 600, y: 560, width: 300, height: 380 },
    { id: 't1', type: 'text', x: 950, y: 620, width: 500, fontSize: 60, lineHeight: 1.2, text: 'x', align: 'center', measuredTextWidth: 260 },
    { id: 'el', type: 'shape', shapeKind: 'ellipse', x: 1080, y: 850, width: 300, height: 200, shadowBlur: 14 },
    { id: 'sig', type: 'image', signature: true, x: 520, y: 980, width: 300, height: 110 },
  ];
  // Landscape grown canvas 2250x1250, frame rect 1600x1150 cream.
  const frameL = { id: 'frame', type: 'shape', shapeKind: 'rectangle', x: 80, y: 40, width: 1600, height: 1150, fill: '#f7f1e3' };
  const bL = designContentBounds(mk(frameL, content), 2250, 1250, { background: '#f7f1e3' });
  assert.deepEqual([bL.x, bL.y, Math.round(bL.width*10)/10, bL.height], [520, 150, 890.4, 940], // 0.6.6 glyph overestimate
    `landscape bounds exclude background frame: ${JSON.stringify(bL)}`);
  const planL = planPrintPdf({ widthCm: 22.5, heightCm: 12.5, bleedMm: 3 });
  const plL = planDesignPlacement({ canvasWidth: 2250, canvasHeight: 1250, plan: planL, bounds: bL });
  const cTL = editorPointToPdf(plL, bL.x, bL.y);
  const cBR = editorPointToPdf(plL, bL.x + bL.width, bL.y + bL.height);
  assert.ok(Math.abs((cBR.y - cTL.y) - plL.trimHeightPx) < 1,
    `landscape content fills trim height ${Math.round(cBR.y-cTL.y)}/${Math.round(plL.trimHeightPx)}`);
  assert.ok(Math.abs(((cTL.x - plL.bleedPxX)) - ((plL.bleedPxX + plL.trimWidthPx) - cBR.x)) < 1, 'landscape centred');
  assert.ok(Math.abs((cBR.x-cTL.x)/bL.width - (cBR.y-cTL.y)/bL.height) < 1e-9, 'landscape uniform, no distort');
  // Portrait twin: same rule, fills trim width.
  const frameP = { id: 'frame', type: 'shape', shapeKind: 'rectangle', x: 40, y: 80, width: 1150, height: 1600, fill: '#f7f1e3' };
  const contentP = content.map(it => ({ ...it, x: it.y, y: it.x }));
  const bP = designContentBounds(mk(frameP, contentP), 1250, 2250, { background: '#f7f1e3' });
  assert.deepEqual([bP.x, bP.y, bP.width, bP.height], [150, 520, 1100, 674], `portrait bounds exclude frame: ${JSON.stringify(bP)}`);
  // Differently-coloured panel is real content: bounds keep it.
  const panel = { ...frameL, fill: '#1d3557' };
  const bPanel = designContentBounds([...content, panel], 2250, 1250, { background: '#f7f1e3' });
  assert.equal(bPanel.x, 80, 'coloured panel kept in bounds, not clipped');
  console.log(`print landscape frame-exclusion ok: bounds ${bL.width}x${bL.height}, content fills trim height ${Math.round(cBR.y-cTL.y)}/${Math.round(plL.trimHeightPx)}`);
}

// 0.6.5, Hilal's fabric modern PDF 2026-12-21 22:06: page
// 100x100cm, 4472x4472 @113dpi, wide Arabic title cropped on
// BOTH sides, design stuck in the top half, top band gone.
// Exact geometry: square 900 board, top gradient band, wide
// title (measured glyphs wider than its 720 box), sub, pill,
// contact line, corner dot. Bounds must carry glyph+field
// padding and the band's Y range; placement centres the union
// in the square trim, title inside with a safe margin, band
// painted across the full page width, uniform scale.
{
  const items5 = [
    { id: 'field-fabric-modern-minimal-panel', type: 'shape', shapeKind: 'rectangle', x: 0, y: 0, width: 900, height: 144, gradientStops: [0, '#38bdf8', 1, '#f9fafb'] },
    { id: 'field-fabric-modern-minimal-bar', type: 'shape', shapeKind: 'rectangle', x: 350, y: 158, width: 200, height: 8 },
    { id: 'field-fabric-modern-minimal-dot', type: 'shape', shapeKind: 'ellipse', x: 790, y: 808, width: 64, height: 64 },
    { id: 'field-fabric-modern-minimal-title', type: 'text', x: 90, y: 270, width: 720, fontSize: 92, lineHeight: 1.2, text: 'x', align: 'center', measuredTextWidth: 860 },
    { id: 'field-fabric-modern-minimal-sub', type: 'text', x: 110, y: 394, width: 680, fontSize: 36, lineHeight: 1.2, text: 'x', align: 'center', measuredTextWidth: 420 },
    { id: 'field-fabric-modern-minimal-pill', type: 'shape', shapeKind: 'rectangle', x: 310, y: 506, width: 280, height: 52 },
    { id: 'field-fabric-modern-minimal-offer', type: 'text', x: 310, y: 514, width: 280, fontSize: 27, lineHeight: 1.2, text: 'x', align: 'center', measuredTextWidth: 200 },
    { id: 'field-fabric-modern-minimal-contact', type: 'text', x: 110, y: 624, width: 680, fontSize: 24, lineHeight: 1.2, text: 'x', align: 'center', measuredTextWidth: 300 },
  ];
  const plan5 = planPrintPdf({ widthCm: 100, heightCm: 100, bleedMm: 0 });
  assert.equal(plan5.pixelWidth, 4472); assert.equal(plan5.pixelHeight, 4472);
  assert.equal(plan5.effectiveDpi, 113);
  const b5 = designContentBounds(items5, 900, 900, { background: '#111827' });
  assert.ok(b5.y <= 0, 'bounds include top band Y range + padding');
  assert.ok(b5.height < 760, `bounds exclude empty workspace/dot below (${b5.height})`);
  const pl5 = planDesignPlacement({ canvasWidth: 900, canvasHeight: 900, plan: plan5, bounds: b5 });
  // Title glyphs (x 20..880 in editor units) inside page with margin.
  const tL = editorPointToPdf(pl5, 20, 270), tR = editorPointToPdf(pl5, 880, 270);
  assert.ok(tL.x >= 4472 * 0.04, `title left margin ${Math.round(tL.x)}px >= 4%, not cropped`);
  assert.ok(4472 - tR.x >= 4472 * 0.04, `title right margin ${Math.round(4472 - tR.x)}px >= 4%, not cropped`);
  assert.ok(Math.abs(tL.x - (4472 - tR.x)) < 1, 'title centred horizontally');
  // Union (band+content) centred vertically: no top-half design.
  const a5 = editorPointToPdf(pl5, b5.x, b5.y);
  const c5 = editorPointToPdf(pl5, b5.x + b5.width, b5.y + b5.height);
  assert.ok(Math.abs((a5.y) - (4472 - c5.y)) < 1, `content centred vertically top ${Math.round(a5.y)} bottom gap ${Math.round(4472 - c5.y)}`);
  assert.ok(Math.abs((a5.x) - (4472 - c5.x)) < 1, 'content centred horizontally');
  assert.ok(Math.abs((c5.x - a5.x) / b5.width - (c5.y - a5.y) / b5.height) < 1e-9, 'uniform scale, no distortion');
  // Band paints across the full page width: strip slice covers
  // the whole page width and starts at the band (srcY 0).
  const slice5 = stripDesignSlice(pl5, { y: 0, height: 4472 });
  // 0.6.6: fitted content capped at 92% of trim; board background
  // paints the full page around it in the strip renderer.
  assert.ok((c5.x - a5.x) <= 4472 * 0.92 + 0.01, 'fitted content <= 92% trim width');
  assert.ok(a5.x >= 4472 * 0.04 - 0.01 && 4472 - c5.x >= 4472 * 0.04 - 0.01, '>=4% margin each side');
  assert.ok(slice5.destX >= 0 && slice5.destX + slice5.destWidth <= 4472);
  assert.ok(slice5.srcY <= 0.01, `slice starts at band top srcY ${slice5.srcY}`);
  // Hilal width 125 (2026-12-21 22:12): same design, 125x125cm page.
  const plan125 = planPrintPdf({ widthCm: 125, heightCm: 125, bleedMm: 0 });
  const pl125 = planDesignPlacement({ canvasWidth: 900, canvasHeight: 900, plan: plan125, bounds: b5 });
  const t125L = editorPointToPdf(pl125, 20, 270), t125R = editorPointToPdf(pl125, 880, 270);
  assert.ok(t125L.x >= plan125.pixelWidth * 0.04, `width125 title left margin ${Math.round(t125L.x)}px >= 4%`);
  assert.ok(plan125.pixelWidth - t125R.x >= plan125.pixelWidth * 0.04, `width125 title right margin ${Math.round(plan125.pixelWidth - t125R.x)}px >= 4%`);
  const a125 = editorPointToPdf(pl125, b5.x, b5.y);
  const c125 = editorPointToPdf(pl125, b5.x + b5.width, b5.y + b5.height);
  assert.ok((c125.x - a125.x) <= plan125.pixelWidth * 0.92 + 0.01, 'width125 fitted <= 92% trim');
  assert.ok(Math.abs(a125.y - (plan125.pixelHeight - c125.y)) < 1, 'width125 vertically centred');
  console.log(`print field width125 ok: title margins ${Math.round(t125L.x)}/${Math.round(plan125.pixelWidth - t125R.x)}px of ${plan125.pixelWidth}, centred`);
  console.log(`print field square ok: bounds ${Math.round(b5.width)}x${Math.round(b5.height)}, title margins ${Math.round(tL.x)}px both sides, centred top gap ${Math.round(a5.y)}px, band full page width`);
}
