// 0.7.34, Hilal «استيكرات بعد الحفظ لون شريط الخلفية متدرج»:
// gradient band covered the whole sticker board in the editor,
// but the saved PDF showed solid template-background strips at
// the top/bottom page edges (bleed painted background, band
// extension stopped at the trim). A band touching a board edge
// extends its gradient to that page edge incl. bleed; a band
// dragged to the middle keeps his exact height/place. Matrix:
// all 5 fields, modern+classic templates, portrait/landscape/
// square/grown boards, whole/top/bottom/middle bands, strips.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FIELD_TEMPLATES, buildFieldTemplateItems, fitFieldTemplatePanels } from '../src/editor/fieldTemplates.js';
import { planPrintPdf } from '../src/editor/printPdf.js';
import { designContentBounds, planDesignPlacement, bandStripRect } from '../src/editor/printRender.js';

assert.equal(JSON.parse(readFileSync('package.json', 'utf8')).version, '0.7.40');
const near = (a, b, tol = 1.5) => Math.abs(a - b) <= tol;
let modern = 0, classic = 0;

for (const t of FIELD_TEMPLATES) {
  for (const [W, CH] of [[900, 300], [900, 900], [900, 1350], [900, 2700], [1575, 525], [1575, 2363]]) {
    const base = fitFieldTemplatePanels(buildFieldTemplateItems(t, {}), W, CH);
    const p0 = base.find((x) => x.id === `${t.id}-panel`);
    if (t.style !== 'modern') {
      classic++;
      assert.ok(!p0, `${t.id}: classic has no gradient panel (bg fills bleed)`);
      continue;
    }
    modern++;
    assert.ok(p0, `${t.id}: modern panel present`);
    const cases = [
      ['whole', 0, CH],
      ['top', 0, Math.round(CH * 0.4)],
      ['bottom', CH - Math.round(CH * 0.4), Math.round(CH * 0.4)],
      ['middle', Math.round(CH * 0.3), Math.round(CH * 0.35)],
    ];
    for (const [name, y, h] of cases) {
      const items = base.map((x) => x.id === p0.id
        ? { ...x, x: 0, width: W, y, height: h, userMovedPanel: true, userSizedPanel: true } : x);
      const panel = items.find((x) => x.id === p0.id);
      const bounds = designContentBounds(items, W, CH, { background: t.bg });
      const plan = planPrintPdf({ widthCm: t.w, heightCm: t.w * CH / W, bleedMm: 3 });
      const pl = planDesignPlacement({ canvasWidth: W, canvasHeight: CH, plan, bounds });
      const br = bandStripRect(pl, panel, { y: 0, height: pl.pageHeightPx });
      assert.ok(br, `${t.id} ${W}x${CH} ${name}: band rect`);
      assert.equal(br.x, 0, `${t.id} ${name}: left page edge`);
      assert.ok(near(br.width, pl.pageWidthPx), `${t.id} ${name}: right page edge`);
      assert.deepEqual(br.gradientStops, panel.gradientStops, `${t.id} ${name}: gradient kept`);
      // Gradient itself stays mapped to his panel, never stretched.
      assert.ok(near(br.gradientY1 - br.gradientY0, Math.min(h * pl.scale, pl.destHeight)),
        `${t.id} ${W}x${CH} ${name}: gradient height = his band height`);
      assert.ok(near(br.gradientX0, pl.destX) && near(br.gradientX1, pl.destX + pl.destWidth),
        `${t.id} ${name}: gradient mapped to board, no seam`);
      const mappedTop = pl.destY + y * pl.scale;
      const mappedBottom = mappedTop + h * pl.scale;
      if (name === 'whole') {
        assert.ok(near(br.y, 0) && near(br.y + br.height, pl.pageHeightPx),
          `${t.id} ${W}x${CH} whole: gradient paints full page incl bleed, no bg strips`);
      } else if (name === 'top') {
        assert.ok(near(br.y, 0), `${t.id} ${W}x${CH} top: extends into top bleed`);
        assert.ok(near(br.y + br.height, mappedBottom), `${t.id} top: bottom at his height`);
      } else if (name === 'bottom') {
        assert.ok(near(br.y, mappedTop), `${t.id} ${W}x${CH} bottom: top at his place`);
        assert.ok(near(br.y + br.height, pl.pageHeightPx), `${t.id} bottom: extends into bottom bleed`);
      } else {
        assert.ok(near(br.y, mappedTop) && near(br.y + br.height, mappedBottom),
          `${t.id} ${W}x${CH} middle: his exact place/height, no bleed extension`);
      }
      // Strip slicing: first and last page strips carry the bleed
      // extension for a whole-board band; middle band absent there.
      const stripH = Math.ceil(pl.pageHeightPx / 4);
      const first = bandStripRect(pl, panel, { y: 0, height: stripH });
      const last = bandStripRect(pl, panel, { y: pl.pageHeightPx - stripH, height: stripH });
      if (name === 'whole') {
        assert.ok(first && near(first.y, 0), `${t.id} ${W}x${CH}: first strip starts at page top`);
        assert.ok(last && near(last.y + last.height, stripH), `${t.id} ${W}x${CH}: last strip ends at page bottom`);
      }
      // Texts stay above the band layer in the design.
      const title = items.find((x) => x.type === 'text' && /-title$/.test(x.id));
      assert.ok(title && items.indexOf(title) > items.indexOf(panel), `${t.id}: title above band`);
    }
  }
}
assert.ok(modern >= 50 && classic >= 50, `matrix covered modern=${modern} classic=${classic}`);

// Hilal's exact case: sticker modern gradient, portrait board
// grown 175%, band extended over the whole board, 3mm bleed.
{
  const t = FIELD_TEMPLATES.find((x) => x.id === 'field-sticker-modern-gradient');
  assert.ok(t, 'sticker modern gradient template exists');
  const W = 1575, CH = 2363;
  const base = fitFieldTemplatePanels(buildFieldTemplateItems(t, {}), W, CH);
  const p0 = base.find((x) => x.id === `${t.id}-panel`);
  const items = base.map((x) => x.id === p0.id
    ? { ...x, x: 0, width: W, y: 0, height: CH, userMovedPanel: true, userSizedPanel: true } : x);
  const panel = items.find((x) => x.id === p0.id);
  const bounds = designContentBounds(items, W, CH, { background: t.bg });
  const plan = planPrintPdf({ widthCm: 6.7, heightCm: 10, bleedMm: 3 });
  const pl = planDesignPlacement({ canvasWidth: W, canvasHeight: CH, plan, bounds });
  const br = bandStripRect(pl, panel, { y: 0, height: pl.pageHeightPx });
  assert.ok(br && near(br.y, 0) && near(br.y + br.height, pl.pageHeightPx)
    && near(br.width, pl.pageWidthPx),
    'sticker 175% whole-board band: gradient to all page edges, no purple strips');
}

// App paints band before design slice; strip cache invalidated.
{
  const app = readFileSync('src/App.jsx', 'utf8');
  assert.ok(app.indexOf('bandStripRect(placement,panel,strip)')
    < app.indexOf('ctx.drawImage(sliceCanvas'), 'band before slice, texts above');
  assert.ok(readFileSync('src/editor/printStripCache.js', 'utf8').includes('v: 40'),
    'strip cache v36, old bleed strips never reused');
}
console.log(`PASS 0.7.34 band gradient extends into bleed (whole/top/bottom), middle band at his size, all fields/templates/orientations modern=${modern} classic=${classic}`);
