// 0.2.95, Hilal: «ابني خاصية رسم التوقيع بالإصبع» — draw with a
// finger, add as a transparent image over the name, move/resize/
// rotate/freeze like any image, persists in project, exports.
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { strokeBounds, renderSignaturePng, buildSignatureItem, signaturePlacement, signaturePdfStrokes, drawSignatureStrokes }
  from '../src/editor/signature.js';
import { buildPaperTemplateItems, PAPER_TEMPLATES } from '../src/editor/templates.js';
import { isFrozenImage, frozenActive, exportableItems, toggleFrozen }
  from '../src/editor/imageFreeze.js';
import { buildProjectPayload } from '../src/editor/projectName.js';
import { clampImageItem } from '../src/editor/canvasPan.js';

const strokes = [
  { color: '#1a2a6b', width: 5, points: [{ x: 200, y: 200 }, { x: 350, y: 120 }, { x: 500, y: 210 }] },
  { color: '#7a1f1f', width: 4, points: [{ x: 250, y: 260 }, { x: 600, y: 250 }] },
];
const bounds = strokeBounds(strokes);
assert.ok(bounds.x < 200 && bounds.width > 400 && bounds.height > 100, 'bounds trim to ink');
assert.equal(strokeBounds([]), null, 'empty signature has no bounds');
assert.equal(renderSignaturePng([], () => { throw new Error('no canvas'); }), null,
  'empty signature renders nothing');

// Fake canvas records drawing: transparent (clearRect, never a
// background fillRect), pen colours used, PNG data URL out.
const calls = [];
const fakeCanvas = () => ({
  width: 0, height: 0,
  getContext: () => ({
    clearRect: (...a) => calls.push(['clearRect', ...a]),
    fillRect: (...a) => calls.push(['fillRect', ...a]),
    beginPath: () => calls.push(['beginPath']),
    moveTo: (...a) => calls.push(['moveTo', ...a]),
    lineTo: (...a) => calls.push(['lineTo', ...a]),
    stroke: function () { calls.push(['stroke', this.strokeStyle, this.lineWidth]); },
  }),
  toDataURL: (type) => `data:${type};base64,FAKEPNG`,
});
const rendered = renderSignaturePng(strokes, fakeCanvas);
assert.ok(rendered.src.startsWith('data:image/png'), 'transparent PNG data URL');
assert.ok(calls.some(c => c[0] === 'clearRect'), 'canvas cleared (transparent)');
assert.ok(!calls.some(c => c[0] === 'fillRect'), 'no background fill — transparent');
assert.deepEqual(calls.filter(c => c[0] === 'stroke').map(c => c[1]),
  ['#1a2a6b', '#7a1f1f'], 'pen colours per stroke');
assert.ok(rendered.sourceWidth > bounds.width, 'rendered scaled up for print');

// Placed over the name/signature line of the letterhead.
const lh = PAPER_TEMPLATES.find(t => t.id === 'letterhead');
const items = buildPaperTemplateItems(lh, {});
const sign = items.find(i => i.id === 'lh-sign');
const item = buildSignatureItem(strokes, rendered, items, 900, 1273, 'signature1');
assert.equal(item.type, 'image', 'signature is an image element (handles/freeze/export)');
assert.equal(item.signature, true);
assert.ok(item.y < sign.y && item.y + item.height > sign.y - 20,
  `signature over the name line (y=${Math.round(item.y)} h=${Math.round(item.height)} name y=${sign.y})`);
assert.ok(item.x >= 0 && item.x + item.width <= 900
  && item.y >= 0 && item.y + item.height <= 1273, 'inside frame');
// No name line: centred lower half, inside frame.
const place = signaturePlacement([], 900, 636, 0.35);
assert.ok(place.x > 0 && place.y > 300 && place.y + place.height <= 636, 'fallback placement');

// Persistence: strokes + PNG survive project JSON round-trip.
const payload = buildProjectPayload({ name: 'x', orientation: 'vertical',
  items: [...items, item], print: { width: 21, height: 29.7 },
  background: '#ffffff', primaryColor: '#244b42' });
const reopened = JSON.parse(JSON.stringify(payload));
const sig2 = reopened.items.find(i => i.id === 'signature1');
assert.deepEqual(sig2.strokes, strokes, 'strokes persist in project');
assert.equal(sig2.src, item.src, 'transparent PNG persists');

// Freeze works; export includes it.
const frozen = { ...item, ...toggleFrozen(item) };
assert.ok(isFrozenImage(frozen) && frozenActive(frozen, new Set()), 'signature freezes');
assert.ok(exportableItems([frozen]).some(i => i.id === 'signature1'),
  'frozen signature still exports/prints');

// Wiring: pad with pointer drawing, undo/clear/colour, App tool,
// image export paths carry data-URL images (PNG/PDF stage, SVG href).
const pad = readFileSync(new URL('../src/editor/SignaturePad.jsx', import.meta.url), 'utf8');
for (const needle of ['onPointerDown', 'onPointerMove', 'touchAction',
  'تراجع عن خط', 'مسح التوقيع', 'لون القلم', 'إضافة التوقيع إلى التصميم',
  'data-lawhati-signature-pad'])
  assert.ok(pad.includes(needle), `pad wiring: ${needle}`);
const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
assert.ok(app.includes("['signature',PenLine"), 'signature tool in rail');
assert.ok(app.includes('buildSignatureItem(strokes,rendered,items,canvasWidth,canvasHeight,id)'),
  'add signature wired');
assert.ok(app.includes("tr(layerLabelKey(x))"), 'layers label via layerLabelKey (signature/frame/image)');
const i18n = readFileSync(new URL('../src/i18n.js', import.meta.url), 'utf8');
assert.ok(i18n.includes('"رسم التوقيع بالإصبع": "Draw Signature with Finger"'), 'English label');

console.log('PASS signature: finger strokes -> transparent PNG element over name, colours, undo/clear pad, persists in project, freeze + export include it');

// 0.3.6: signature ink only — no transparency checkerboard box
// behind it in the editor; export already hides checkers.
{
  const canvas = readFileSync(new URL('../src/editor/DesignCanvas.jsx', import.meta.url), 'utf8');
  assert.ok(canvas.includes('!item.signature&&/^data:image\\/png/i'),
    'checkerboard aid skipped for signature items');
  const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
  assert.ok(app.includes("stage.find('.lawhati-transparency-checker')"),
    'export hides any checkerboard');
  console.log('PASS signature ink only: no checkerboard in editor/export');
}

// 0.5.5: signature design coordinates fixed across view zoom.
// His case: placed near the bottom at 200% (board 1000 tall),
// zooming out to 125% (625) / 100% (500) must not pull it up,
// and zooming back in must find it exactly where he left it.
// Both orientations (landscape base 500, portrait base 1620).
{
  for (const baseH of [500, 1620]) {
    const sig = { id: 'sig', type: 'image', signature: true,
      x: 60, y: baseH * 2 - 150, width: 260, height: 90, rotation: 0 };
    for (const zoom of [2, 1.25, 1, 4, 1]) {
      const out = clampImageItem(sig, Math.round(baseH * zoom),
        zoom > 1 ? 1400 : 900);
      assert.equal(out, sig, `base ${baseH} zoom ${zoom}: signature object untouched`);
      assert.deepEqual([out.x, out.y, out.width, out.height],
        [60, baseH * 2 - 150, 260, 90],
        `base ${baseH} zoom ${zoom}: signature coords fixed`);
    }
  }
  console.log('PASS signature zoom: design coords unchanged 200%->125%->100%->400%, both orientations');
}

// 0.5.7: signature sharp in PDF — strokes drawn at strip page
// resolution, not resampled from the PNG. His geometry: trim
// 9x5cm + 10mm bleed at 300dpi, page 1300x827px.
{
  const { planDesignPlacement, designContentBounds, editorPointToPdf } =
    await import('../src/editor/printRender.js');
  const plan = { pixelWidth: 1300, pixelHeight: 827, bleedMm: 10,
    pageWidthCm: 11, pageHeightCm: 7 };
  const sig = { id: 'sig', type: 'image', signature: true, strokes,
    x: 60, y: 850, width: 260, height: 90, rotation: 0, opacity: 1 };
  const items2 = [sig, { id: 'ph', type: 'image', x: 300, y: 100, width: 600, height: 400 }];
  const bounds2 = designContentBounds(items2, 1800, 1000);
  const pl = planDesignPlacement({ canvasWidth: 1800, canvasHeight: 1000, plan, bounds: bounds2 });
  const pdfStrokes = signaturePdfStrokes(sig, pl);
  assert.equal(pdfStrokes.length, strokes.length, 'every stroke drawn in PDF');
  // Ink lands exactly where the element box lands in the PDF.
  const tl = editorPointToPdf(pl, sig.x, sig.y);
  const br = editorPointToPdf(pl, sig.x + sig.width, sig.y + sig.height);
  for (const st of pdfStrokes) for (const pt of st.points) {
    assert.ok(pt.x >= tl.x - 1 && pt.x <= br.x + 1 && pt.y >= tl.y - 1 && pt.y <= br.y + 1,
      'stroke point inside signature box in PDF page px');
  }
  // Resolution proof: ink width in page px follows placement
  // scale (300dpi strip), and doubling scale doubles ink width —
  // vector strokes rasterised at strip resolution, no PNG resample.
  const b = strokeBounds(strokes);
  const expected = strokes[0].width * (sig.width / b.width) * pl.scale;
  assert.ok(Math.abs(pdfStrokes[0].widthPx - Math.max(1, expected)) < 1e-9,
    'ink width = stroke x element scale x placement scale');
  const pl2 = { ...pl, scale: pl.scale * 2 };
  assert.ok(Math.abs(signaturePdfStrokes(sig, pl2)[0].widthPx
    - Math.max(1, expected * 2)) < 1e-9, 'ink width scales with print resolution');
  assert.ok(rendered.sourceWidth >= Math.min(2400, b.width * 6) - 1,
    'signature PNG itself rendered up to 2400px wide');
  // Draw path: strip offset applied, colours/widths passed through.
  const drawn = [];
  const ctx = { save(){}, restore(){}, beginPath(){},
    moveTo(x, y){ drawn.push(['m', x, y]); }, lineTo(x, y){ drawn.push(['l', x, y]); },
    stroke(){ drawn.push(['s', this.strokeStyle, this.lineWidth]); } };
  assert.equal(drawSignatureStrokes(ctx, sig, pl, 400), strokes.length, 'strokes drawn on strip');
  assert.ok(drawn.some(d => d[0] === 's' && d[1] === '#1a2a6b'), 'ink colour drawn');
  assert.ok(drawn.filter(d => d[0] === 'm').every(d => Math.abs(d[2] - (pdfStrokes[0].points[0].y - 400)) < 1e-9
    || d[2] < br.y - 400), 'strip Y offset applied');
  // Rotation keeps ink inside the rotated box centre distance.
  const rot = signaturePdfStrokes({ ...sig, rotation: 90 }, pl);
  assert.ok(rot[0].points.length === strokes[0].points.length, 'rotated signature strokes drawn');
  // Wiring: PNG node hidden during PDF capture, strokes drawn per
  // strip, JPEG quality raised for thin ink.
  const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
  assert.ok(app.includes('signatureNodes.forEach(n=>n.hide())'), 'signature PNG hidden in PDF capture');
  assert.ok(app.includes('drawSignatureStrokes(ctx,x,placement,strip.y)'), 'strokes drawn per strip');
  assert.ok(app.includes('signatureNodes.forEach(n=>n.show())'), 'signature restored after PDF');
  // 0.7.38: gradient designs JPEG q99 (or lossless strips),
  // solid designs keep q97 for sharp ink.
  assert.ok(app.includes("'image/jpeg',hasGrad?0.99:0.97"), 'PDF JPEG q99 gradient / q97 solid');
  console.log('PASS signature PDF: vector strokes at strip 300dpi geometry, ink width scales with placement, PNG up to 2400px');
}
