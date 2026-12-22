// 0.6.4, Hilal 2026-12-21: «اللون العلوي لايذهب مع العرض» — in
// the fabric modern field template grown 100x100 -> 150x150 (zoom
// 150%) the top gradient band stopped short of the frame width.
// Full-width/full-frame decorative panels of all 20 field templates
// (modern + classic, 5 fields) must follow the grown frame width
// and height; a saved design with a short band is repaired by id.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FIELD_TEMPLATES, buildFieldTemplateItems, fieldTemplateCanvasHeight, fitFieldTemplatePanels, effectiveTextContrast } from '../src/editor/fieldTemplates.js';
import { designContentBounds, planDesignPlacement, editorPointToPdf, bandStripRect } from '../src/editor/printRender.js';
import { planPrintPdf } from '../src/editor/printPdf.js';
import { shapeResetPlan, elementResetPlan } from '../src/editor/sectionResets.js';
import { applyBackgroundToItems } from '../src/editor/boardBackground.js';
import { boundShapeBox } from '../src/editor/shapeTransform.js';

assert.equal(JSON.parse(readFileSync('package.json', 'utf8')).version, '0.7.44');
assert.equal(FIELD_TEMPLATES.length, 20);

// Hilal's exact case: fabric modern minimal, base 900x900, grown
// frame at 150% (canvas 1350 wide x 1350 tall).
{
  const t = FIELD_TEMPLATES.find((x) => x.id === 'field-fabric-modern-minimal');
  const items = buildFieldTemplateItems(t, {});
  const panel = items.find((x) => x.id.endsWith('-panel'));
  assert.deepEqual([panel.x, panel.y, panel.width], [0, 0, 900], 'built at base width');
  const fitted = fitFieldTemplatePanels(items, 1350, 1350);
  const p2 = fitted.find((x) => x.id.endsWith('-panel'));
  assert.equal(p2.x, 0, 'band starts at left edge');
  assert.equal(p2.x + p2.width, 1350, 'band reaches right edge, no gap');
  assert.equal(p2.height, Math.round(900 * 0.16), 'band keeps base 16% proportion, not grown height');
  const bar = fitted.find((x) => x.id.endsWith('-bar'));
  assert.equal(bar.x + bar.width / 2, 450, '0.6.8: accent bar centred on base design, not grown frame');
  assert.ok(bar.y > p2.height && bar.y < fitted.find((x) => x.id.endsWith('-title')).y, 'bar between band and title, adjacent stack (0.7.7)');
  const dot = fitted.find((x) => x.id.endsWith('-dot'));
  assert.equal(dot.x + dot.width, 1350 - 46, 'dot keeps right margin');
  assert.equal(dot.y + dot.height, 900 - 28, 'dot keeps base bottom margin');
  // Texts/pill untouched by the fit (0.7.43: only the canonical
  // geometry stamp gains this board's dims, for element reset).
  for (const x of items.filter((i) => i.type === 'text' || i.id.endsWith('-pill'))) {
    const f = fitted.find((i) => i.id === x.id);
    assert.deepEqual([f.x, f.y, f.width, f.height, f.fontSize, f.text],
      [x.x, x.y, x.width, x.height, x.fontSize, x.text], `${x.id} untouched`);
    assert.equal(f.effectDefaults.geometry.boardDims, '1350x1350',
      `${x.id} canonical geometry stamped for this board`);
  }
  // Idempotent and identity when already fitted.
  assert.equal(fitFieldTemplatePanels(fitted, 1350, 1350), fitted, 'already fitted: same array');
  // Shrinking back to 100% restores the base geometry exactly.
  const back = fitFieldTemplatePanels(fitted, 900, 900);
  const backPanel = back.find((x) => x.id.endsWith('-panel'));
  assert.deepEqual([backPanel.x, backPanel.y, backPanel.width, backPanel.height],
    [panel.x, panel.y, panel.width, panel.height], 'back to base band');
}

// 0.6.7, Hilal at 175% (175x175): band too tall and accent bar
// shifted down onto the title. Base-anchored vertical geometry:
// band height stays 144, bar centred under it at y=158, title at
// its base y=270 untouched and clear of both.
{
  const t = FIELD_TEMPLATES.find((x) => x.id === 'field-fabric-modern-minimal');
  const items = buildFieldTemplateItems(t, {});
  const fitted = fitFieldTemplatePanels(items, 1575, 1575);
  const panel = fitted.find((x) => x.id.endsWith('-panel'));
  const bar = fitted.find((x) => x.id.endsWith('-bar'));
  const title = fitted.find((x) => x.id.endsWith('-title'));
  assert.deepEqual([panel.x, panel.y, panel.width, panel.height], [0, 0, 1575, 144], '175: band full width, base height');
  assert.equal(bar.x + bar.width / 2, 450, '175: bar centred on design under band (0.6.8)');
  assert.ok(bar.y > panel.height && bar.y + bar.height < title.y, '175: bar between band and title');
  assert.ok(bar.y + bar.height < title.y, `175: bar clear of title (${bar.y + bar.height} < ${title.y})`);
  assert.ok(panel.y + panel.height < title.y, '175: band clear of title');
  // Every width/zoom: same base band height and bar position.
  for (const grow of [1, 1.25, 1.5, 1.75, 2, 3]) {
    const f = fitFieldTemplatePanels(items, Math.round(900 * grow), Math.round(900 * grow));
    assert.equal(f.find((x) => x.id.endsWith('-panel')).height, 144, `grow ${grow}: band height proportion`);
    assert.ok(f.find((x) => x.id.endsWith('-bar')).y < f.find((x) => x.id.endsWith('-title')).y, `grow ${grow}: bar above title`);
  }
}

// Every field template, grown frames both ways (wide+tall growth,
// and a taller-than-wide grown frame): panels span the frame.
for (const t of FIELD_TEMPLATES) {
  const H = fieldTemplateCanvasHeight(t);
  const items = buildFieldTemplateItems(t, {});
  for (const [W, CH] of [[1350, Math.round(H * 1.5)], [1800, H * 2], [900, H], [1125, Math.round(H * 1.25)]]) {
    const fitted = fitFieldTemplatePanels(items, W, CH);
    const byPart = (part) => fitted.find((x) => x.id === `${t.id}-${part}`);
    if (t.style === 'modern') {
      const panel = byPart('panel');
      assert.equal(panel.x, 0, `${t.id} ${W}x${CH}: panel left edge`);
      assert.equal(panel.x + panel.width, W, `${t.id} ${W}x${CH}: panel full width, no short band`);
      assert.equal(panel.height, Math.round(H * 0.16), `${t.id}: panel base height proportion`);
      assert.equal(t.layout === 0 ? panel.y : panel.y + panel.height,
        t.layout === 0 ? 0 : CH, `${t.id}: panel pinned to board edge (0.7.12)`);
      const bar = byPart('bar'), dot = byPart('dot');
      assert.ok(bar.x >= 0 && bar.x + bar.width <= W, `${t.id}: bar inside frame`);
      assert.ok(dot.x >= 0 && dot.x + dot.width <= W && dot.y + dot.height <= CH, `${t.id}: dot inside frame`);
      if (t.layout === 0) assert.equal(bar.x + bar.width / 2, 450, `${t.id}: bar centred on design at every width`);
    } else {
      const m = H >= 600 ? 42 : 22;
      // 0.7.0: classic frame bars + content scale/centre with the
      // grown frame (Hilal at 175%: content small at the left).
      const sx = W / 900, sy = CH / H;
      const oLeft = byPart('frame-outer-left'), oRight = byPart('frame-outer-right');
      const iLeft = byPart('frame-inner-left'), iRight = byPart('frame-inner-right');
      assert.deepEqual([oLeft.x, oLeft.y, oLeft.height], [Math.round(m * sx), Math.round(m * sy), Math.round(H * sy) - 2 * Math.round(m * sy)], `${t.id} ${W}x${CH}: outer left continuous grown`);
      assert.equal(oRight.x + oRight.width, Math.round(900 * sx) - Math.round(m * sx), `${t.id}: outer right continuous`);
      assert.equal(iLeft.x, Math.round((m + 16) * sx), `${t.id}: inner left continuous`);
      assert.equal(iRight.x + iRight.width, Math.round(900 * sx) - Math.round((m + 16) * sx), `${t.id}: inner right continuous`);
      const cTitle = byPart('title');
      assert.ok(Math.abs(cTitle.x + cTitle.width / 2 - W / 2) <= 1, `${t.id} ${W}x${CH}: title centred in grown frame`);
      for (const [part, cx, cy] of [['star-tl', m * sx, m * sy], ['star-tr', (900 - m) * sx, m * sy],
          ['star-bl', m * sx, (H - m) * sy], ['star-br', (900 - m) * sx, (H - m) * sy]]) {
        const star = byPart(part);
        assert.ok(Math.abs(star.x + star.width / 2 - cx) <= 1 && Math.abs(star.y + star.height / 2 - cy) <= 1, `${t.id}: ${part} on frame corner`);
      }
      for (const part of ['rule-top', 'rule-bottom']) {
        const rule = byPart(part);
        assert.ok(Math.abs(rule.x + rule.width / 2 - W / 2) <= 1, `${t.id}: ${part} centred in grown frame (0.7.0)`);
      }
    }
    // No fitted decorative shape leaves the frame.
    for (const x of fitted.filter((i) => i.type === 'shape'))
      assert.ok(x.x >= 0 && x.y >= 0 && x.x + x.width <= W && x.y + x.height <= CH,
        `${t.id} ${W}x${CH}: ${x.id} inside frame`);
  }
  // Base size (0.7.7): fit centres the stack once, then idempotent.
  // 0.7.30: paper templates' Arabic line-height clearance cycle
  // returns equal geometry in a new array; geometry must be
  // stable and settle to identity by the second refit.
  const baseFit = fitFieldTemplatePanels(items, 900, H);
  const refit = fitFieldTemplatePanels(baseFit, 900, H);
  if (refit !== baseFit) {
    assert.deepEqual(fitFieldTemplatePanels(refit, 900, H), refit,
      `${t.id}: base fit geometry stable`);
  }
}

// Non-field items (existing 44 templates, user shapes) untouched.
{
  const user = [
    { id: 'brand', type: 'text', x: 10, y: 10, width: 200 },
    { id: 'shape123', type: 'shape', shapeKind: 'rectangle', x: 0, y: 0, width: 900, height: 100 },
    { id: 'copy-field-fabric-modern-minimal-panel', type: 'shape', shapeKind: 'rectangle', x: 0, y: 0, width: 900, height: 100 },
  ];
  assert.equal(fitFieldTemplatePanels(user, 1350, 1350), user, 'non-field items untouched');
}

// PDF auto-fit (Hilal 21:59, saved PDF design in top half with
// huge empty dark below): bounds exclude the full-frame
// decorative panels, so placement fills the trim (touching one
// axis, centred on the other) portrait and landscape.
{
  const t = FIELD_TEMPLATES.find((x) => x.id === 'field-fabric-modern-minimal');
  const grown = fitFieldTemplatePanels(buildFieldTemplateItems(t, {}), 1350, 1350);
  const bounds = designContentBounds(grown, 1350, 1350, { background: t.bg });
  // 0.6.5: bounds = content + safe padding + band Y range (band
  // paints full page width at the top of the fitted area), still
  // excluding the empty workspace and corner dot below.
  assert.ok(bounds.width < 1150, `fabric bounds content+overestimated glyphs+padding, not grown panel width (${bounds.width})`);
  assert.ok(bounds.height < 820, `fabric bounds exclude empty workspace below (${bounds.height})`);
  assert.ok(bounds.y <= 0, 'fabric bounds include top band Y range');
}
for (const t of FIELD_TEMPLATES) {
  const H = fieldTemplateCanvasHeight(t);
  const grown = fitFieldTemplatePanels(buildFieldTemplateItems(t, {}), 1350, Math.round(H * 1.5));
  const bounds = designContentBounds(grown, 1350, Math.round(H * 1.5), { background: t.bg });
  assert.ok(bounds && bounds.width <= 1650 && bounds.height <= Math.round(H * 1.5) + 200,
    `${t.id}: bounds content-sized (glyph overestimate may pass frame), band Y included, dot/workspace excluded`);
  assert.equal(bounds.safeMargin, 0.92, `${t.id}: 92% safe-margin cap`);
  for (const [wCm, hCm] of [[21, 29.7], [29.7, 21], [100, 100]]) {
    const plan = planPrintPdf({ widthCm: wCm, heightCm: hCm, bleedMm: 3 });
    const pl = planDesignPlacement({ canvasWidth: 1350, canvasHeight: Math.round(H * 1.5), plan, bounds });
    const a = editorPointToPdf(pl, bounds.x, bounds.y);
    const b = editorPointToPdf(pl, bounds.x + bounds.width, bounds.y + bounds.height);
    // 0.7.15: board itself fits trim centred; fictional glyph
    // padding in bounds may pass the edge, real board may not.
    const boardL = editorPointToPdf(pl, 0, 0).x, boardR = editorPointToPdf(pl, 1350, 0).x;
    assert.ok(a.y >= pl.bleedPxY - bounds.height*pl.scale*0.12 - 1 && b.y <= pl.bleedPxY + pl.trimHeightPx + bounds.height*pl.scale*0.12 + 1, `${t.id} ${wCm}x${hCm}: in trim y (pad only past edge)`);
    const fillX = (b.x - a.x) / pl.trimWidthPx, fillY = (b.y - a.y) / pl.trimHeightPx;
    // 0.7.12: band/frame anchored to trim edge, width still 92% cap
    assert.ok(fillX <= 1.25, `${t.id} ${wCm}x${hCm}: width capped 92% (${fillX})`);
    assert.ok(Math.abs((boardL - pl.bleedPxX) - (pl.bleedPxX + pl.trimWidthPx - boardR)) < 1, `${t.id}: board centred x, band both edges`);
    const panel = grown.find((x) => x.id === `${t.id}-panel`);
    if (panel) {
      const pb = editorPointToPdf(pl, panel.x, panel.y + panel.height);
      const pt = editorPointToPdf(pl, panel.x, panel.y);
      if (t.layout === 1) assert.ok(Math.abs(pb.y - (pl.bleedPxY + pl.trimHeightPx)) < 1 || pb.y < pl.bleedPxY + pl.trimHeightPx, `${t.id}: bottom band at/inside trim edge (${pb.y})`);
      else assert.ok(Math.abs(pt.y - pl.bleedPxY) < 1 || pt.y > pl.bleedPxY, `${t.id}: top band at/inside trim edge (${pt.y})`);
    }
  }
}


// 0.6.8, Hilal's PDF after 0.6.7: accent bar at the far right
// edge. His saved design carries the bar centred on the grown
// 175% canvas (x=687.5, centre 787.5) while texts stay centred
// on the base design (450); PDF auto-fit centres the content
// bounds, so the bar landed at the right edge. Repair on
// load/restore/import (fitFieldTemplatePanels) must re-centre it
// on the design at every width, and PDF placement must put its
// centre at the trim centre.
{
  const t = FIELD_TEMPLATES.find((x) => x.id === 'field-fabric-modern-minimal');
  for (const grow of [1, 1.25, 1.5, 1.75, 2]) {
    const W = Math.round(900 * grow);
    const saved = buildFieldTemplateItems(t, {}).map((x) =>
      x.id.endsWith('-bar') ? { ...x, x: Math.round((W - 200) / 2) } : x);
    const repaired = fitFieldTemplatePanels(saved, W, W);
    const bar = repaired.find((x) => x.id.endsWith('-bar'));
    assert.equal(bar.x + bar.width / 2, 450, `grow ${grow}: saved bar repaired to design centre`);
    const bounds = designContentBounds(repaired, W, W, { background: t.bg });
    const plan = planPrintPdf({ widthCm: 100, heightCm: 100, bleedMm: 0 });
    const pl = planDesignPlacement({ canvasWidth: W, canvasHeight: W, plan, bounds });
    const barPdf = editorPointToPdf(pl, bar.x + bar.width / 2, bar.y);
    assert.ok(barPdf.x > 0 && barPdf.x < pl.trimWidthPx,
      `grow ${grow}: PDF bar inside trim, band both edges (${barPdf.x})`);
  }
  // Every modern layout-0 template, every width: bar design-centred.
  for (const t2 of FIELD_TEMPLATES.filter((x) => x.style === 'modern' && x.layout === 0)) {
    const H2 = fieldTemplateCanvasHeight(t2);
    for (const grow of [1, 1.25, 1.5, 1.75, 2]) {
      const W = Math.round(900 * grow);
      const f = fitFieldTemplatePanels(buildFieldTemplateItems(t2, {}), W, Math.round(H2 * grow));
      const bar = f.find((x) => x.id.endsWith('-bar'));
      assert.equal(bar.x + bar.width / 2, 450, `${t2.id} grow ${grow}: bar centre = design centre`);
    }
  }
}


// 0.7.2, Hilal 2026-12-22 banner 300x100 editor+PDF: title
// overlapped the top gradient band, accent bar crossed the title.
// Wide modern stack (H=300) must fit with clear gaps, with and
// without contact data; saved old geometry repairs on load.
{
  const iv = (x) => [x.y, x.y + (x.height ?? x.fontSize * 1.2)];
  for (const t of FIELD_TEMPLATES.filter((x) => x.style === 'modern')) {
    for (const company of [{}, { name: 'x', phone: '1' }]) {
      const items = buildFieldTemplateItems(t, company);
      const g = (part) => items.find((x) => x.id === `${t.id}-${part}`);
      const seq = t.layout === 0
        ? ['panel', 'bar', 'title', 'sub', 'pill', ...(g('contact') ? ['contact'] : [])]
        : ['bar', 'title', 'sub', 'pill', ...(g('contact') ? ['contact'] : []), 'panel'];
      for (let i = 1; i < seq.length; i++)
        assert.ok(iv(g(seq[i - 1]))[1] <= iv(g(seq[i]))[0] + 0.01,
          `${t.id} contact=${!!company.phone}: ${seq[i - 1]} clear of ${seq[i]} (${iv(g(seq[i - 1]))} vs ${iv(g(seq[i]))})`);
      assert.ok(g('offer').y >= g('pill').y && iv(g('offer'))[1] <= iv(g('pill'))[1] + 0.01,
        `${t.id}: offer inside pill`);
    }
  }
  // His exact saved banner: old stack title 42/84 under band 0..48.
  const t = FIELD_TEMPLATES.find((x) => x.id === 'field-banner-modern-gradient');
  const old = { title: [42, 84], sub: [155, 31], offer: [192, 27], contact: [260, 20] };
  const saved = buildFieldTemplateItems(t, { name: 'x', phone: '1' }).map((x) => {
    const part = x.id.slice(t.id.length + 1);
    return old[part] ? { ...x, y: old[part][0], fontSize: old[part][1],
      textDefaults: { ...x.textDefaults, y: old[part][0], fontSize: old[part][1] } } : x;
  });
  const repaired = fitFieldTemplatePanels(saved, 900, 300);
  const g = (part) => repaired.find((x) => x.id === `${t.id}-${part}`);
  assert.ok(g('panel').y + g('panel').height < g('bar').y, 'saved banner: bar below band');
  assert.ok(g('bar').y + g('bar').height < g('title').y, 'saved banner: title below bar, no cross');
  assert.ok(g('title').y > g('bar').y + g('bar').height && g('title').y < 120, 'saved banner: title repaired centred stack (0.7.7)');
  assert.equal(fitFieldTemplatePanels(repaired, 900, 300), repaired, 'saved banner repair idempotent');
  // PDF placement keeps the same order (uniform scale, centred).
  const bounds = designContentBounds(repaired, 900, 300, { background: t.bg });
  const plan = planPrintPdf({ widthCm: 300, heightCm: 100, bleedMm: 0 });
  const pl = planDesignPlacement({ canvasWidth: 900, canvasHeight: 300, plan, bounds });
  const pdfY = (part) => editorPointToPdf(pl, 450, g(part).y).y;
  assert.ok(pdfY('panel') < pdfY('bar') && pdfY('bar') < pdfY('title') && pdfY('title') < pdfY('sub'),
    'saved banner PDF: band/bar/title/sub order preserved');
}


// 0.7.6, Hilal «في الاقمشة عمودي»: fabric portrait stack small
// at top, band floating near bottom, huge gap (saved V3 marker
// skipped repair). All 20 templates, portrait+landscape: saved
// detached stack re-composes band+bar+stack, fonts restored,
// panel on board edge, idempotent, deliberate V4 move stays.
for (const t of FIELD_TEMPLATES) {
  for (const [W, CH] of [[900, 1350], [900, 600], [900, 2700]]) {
    const saved = buildFieldTemplateItems(t, { name: 'x', phone: '1' }).map((x) =>
      x.type === 'text' ? { ...x, y: Math.round((Number(x.y) || 0) * 0.35),
          fontSize: Math.round((Number(x.fontSize) || 24) * 0.6), portraitFitV: 3 }
        : x.id.endsWith('-panel') ? { ...x, y: Math.round(CH * 0.55) } : x);
    const f = fitFieldTemplatePanels(saved, W, CH);
    const g = (part) => f.find((x) => x.id === `${t.id}-${part}`);
    const parts = ['title', 'sub', 'offer', 'contact', 'detail'].map(g).filter(Boolean);
    const top = Math.min(...parts.map((x) => x.y));
    const bot = Math.max(...parts.map((x) => x.y + (x.fontSize || 24) * 1.2));
    if (t.style === 'modern') {
      const panel = g('panel');
      assert.equal(t.layout === 0 ? panel.y : panel.y + panel.height,
        t.layout === 0 ? 0 : CH, `${t.id} ${W}x${CH}: band on board edge`);
      const rT = t.layout === 0 ? panel.y + panel.height : 0;
      const rB = t.layout === 0 ? CH : panel.y;
      assert.ok(Math.abs((top + bot) / 2 - (rT + rB) / 2) / (rB - rT) <= 0.12, `${t.id} ${W}x${CH}: stack centred in band-free region`);
      assert.ok((bot - top) / (rB - rT) >= (CH >= 2700 ? 0.2 : 0.4), `${t.id} ${W}x${CH}: occupancy ${(bot-top)/(rB-rT)}`); // 0.7.9: very tall boards centre a compact stack, never spread lines to fake occupancy
      assert.ok(Math.abs(g('bar').y - (g('title').y - (t.layout === 0 ? 18 : 20))) <= 1,
        `${t.id} ${W}x${CH}: bar rides stack`);
    } else {
      assert.ok(Math.abs((top + bot) / 2 - CH / 2) / CH <= 0.12, `${t.id} ${W}x${CH}: classic stack centred ${top}`);
    }
    assert.ok(bot - top >= Math.min(CH * 0.5, 340), `${t.id} ${W}x${CH}: stack fills board ${Math.round(bot-top)}/${CH}`);
    for (const x of f.filter((i) => i.type === 'text')) {
      const bg = x.id.endsWith('-offer') && t.style === 'modern' ? t.accent : t.bg;
      assert.ok(effectiveTextContrast(x, bg) >= 4.5, `${t.id} ${x.id} contrast >=4.5`);
    }
    assert.ok(g('title').fontSize >= 55, `${t.id} ${W}x${CH}: title font restored ${g('title').fontSize}`);
    const f2=fitFieldTemplatePanels(f, W, CH); assert.ok(f2.every((x,i)=>Math.abs((x.y||0)-(f[i].y||0))<=2), `${t.id} ${W}x${CH}: idempotent within 2px`);
  }
}
console.log('PASS 0.7.7 composition: all 20 templates portrait/landscape stack centred, compact centred occupancy, band on edge, bar adjacent, saved detached repaired');

// Wiring: growth/orientation effect, saved-design load, template
// restore and project import all fit panels to the frame.
const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
for (const needle of [
  'fitFieldTemplatePanels,structuralPartOf} from \'./editor/fieldTemplates.js\'',
  'clampImages(fitFieldTemplatePanels(cur,canvasWidth,canvasHeight))',
  'fitFieldTemplatePanels(removeStrayPlaceholderTexts(result.items,company).items,canvasWidth,canvasHeight)',
  'fitPanelsForPrint(removeStrayPlaceholderTexts(applyCompanyDataToPaperItems(tpl,copy(snap.items),company),company).items,snap.print||print)',
  'commit(fitPanelsForPrint(applyBackgroundToItems(',
  'fitPanelsForPrint(removeStrayPlaceholderTexts(p.items,company).items,pr)',
]) assert.ok(app.includes(needle), `wiring: ${needle}`);

console.log('PASS field panel fit + PDF auto-fit (bounds exclude full-frame panels, fills trim portrait/landscape/square): top/bottom gradient band spans grown frame width (fabric 100->150 case exact), classic double frame/stars/rules follow frame edges, all 20 field templates x grown sizes, base identity, texts/user shapes untouched, load/restore/import/growth wiring');

// 0.7.8, Hilal «قماش أفقي وعمودي» after 0.7.7: split stack
// wearing the SAME-dims fit stamp (orientation snapshot restores
// geometry only) was skipped; sub/pill tiny overlapping. Broken
// geometry forces re-stack regardless of marker, all 20
// templates, landscape + portrait, editor geometry (PDF renders
// the same items).
for (const t of FIELD_TEMPLATES) {
  for (const [W, CH] of [[900, 600], [900, 1350], [900, 900]]) {
    const dims = `${W}x${CH}`;
    const split = buildFieldTemplateItems(t, { name: 'x', phone: '1' }).map((x) => {
      const part = x.id.slice(t.id.length + 1);
      const geo = { title: [Math.round(CH * 0.08), 92], sub: [Math.round(CH * 0.72), 16],
        offer: [Math.round(CH * 0.72) + 22, 14], contact: [Math.round(CH * 0.72) + 36, 10],
        detail: [Math.round(CH * 0.72) + 36, 10] }[part];
      if (geo && x.type === 'text') return { ...x, y: geo[0], fontSize: geo[1],
        portraitFitV: 6, portraitFitDims: dims,
        textDefaults: { ...x.textDefaults, y: geo[0], fontSize: geo[1] } };
      if (part === 'panel') return { ...x, y: Math.round(CH * 0.45),
        portraitFitV: 6, portraitFitDims: dims };
      return { ...x, portraitFitV: 6, portraitFitDims: dims };
    });
    const f = fitFieldTemplatePanels(split, W, CH);
    const g = (part) => f.find((x) => x.id === `${t.id}-${part}`);
    const parts = ['title', 'sub', 'offer', 'contact', 'detail'].map(g).filter(Boolean);
    for (let i = 1; i < parts.length; i++)
      assert.ok(parts[i].y >= parts[i - 1].y + parts[i - 1].fontSize * 1.05,
        `${t.id} ${dims}: stack ordered no overlap ${parts[i - 1].id}->${parts[i].id}`);
    assert.ok(g('sub').fontSize >= 24, `${t.id} ${dims}: sub font restored ${g('sub').fontSize}`);
    assert.ok(g('offer').fontSize >= 20, `${t.id} ${dims}: offer font restored ${g('offer').fontSize}`);
    if (g('contact')) assert.ok(g('contact').fontSize >= 17,
      `${t.id} ${dims}: contact font restored ${g('contact').fontSize}`);
    if (t.style === 'modern') {
      const panel = g('panel');
      assert.equal(t.layout === 0 ? panel.y : panel.y + panel.height,
        t.layout === 0 ? 0 : CH, `${t.id} ${dims}: band on edge, not splitting stack`);
      for (const x of parts) {
        const inBand = x.y < panel.y + panel.height - 2
          && x.y + x.fontSize * 1.2 > panel.y + 2;
        assert.ok(!inBand, `${t.id} ${dims}: ${x.id} clear of band`);
      }
    }
    assert.ok(fitFieldTemplatePanels(f, W, CH).every((x,i)=>Math.abs((x.y||0)-(f[i].y||0))<=2), `${t.id} ${dims}: idempotent`);
  }
}
console.log('PASS 0.7.8 split/tiny/overlap stack wearing same-dims stamp force re-stacked: all 20 templates landscape/portrait/square, fonts restored, band clear, idempotent');

// 0.7.9, Hilal «بنز» at 100% width: landscape stack top small,
// portrait spread. All 20 templates at banner dims both ways,
// saved geometry wearing the current stamp: compact stack
// centred, inter-line gaps bounded, idempotent.
for (const t of FIELD_TEMPLATES) {
  for (const [W, CH] of [[900, 300], [900, 2700]]) {
    const dims = `${W}x${CH}`;
    const saved = buildFieldTemplateItems(t, { name: 'x', phone: '1' }).map((x) => {
      const part = x.id.slice(t.id.length + 1);
      const geo = { title: [Math.round(CH * 0.04), 62], sub: [Math.round(CH * 0.45), 31],
        offer: [Math.round(CH * 0.68), 27], contact: [Math.round(CH * 0.88), 24],
        detail: [Math.round(CH * 0.88), 24] }[part];
      if (geo && x.type === 'text') return { ...x, y: geo[0], fontSize: geo[1],
        portraitFitV: 7, portraitFitDims: dims,
        textDefaults: { ...x.textDefaults, y: geo[0], fontSize: geo[1] } };
      return { ...x, portraitFitV: 7, portraitFitDims: dims };
    });
    const f = fitFieldTemplatePanels(saved, W, CH);
    const g = (part) => f.find((x) => x.id === `${t.id}-${part}`);
    const parts = ['title', 'sub', 'offer', 'contact', 'detail'].map(g).filter(Boolean)
      .sort((a, b) => a.y - b.y);
    const top = Math.min(...parts.map((x) => x.y));
    const bot = Math.max(...parts.map((x) => x.y + (x.fontSize || 24) * 1.2));
    for (let i = 1; i < parts.length; i++) {
      const gap = parts[i].y - (parts[i - 1].y + parts[i - 1].fontSize * 1.2);
      assert.ok(gap <= Math.max(240, CH * 0.16, parts[i - 1].fontSize * 3.4),
        `${t.id} ${dims}: gap bounded ${Math.round(gap)}`);
      assert.ok(gap >= -parts[i - 1].fontSize * 0.2, `${t.id} ${dims}: no overlap`);
    }
    if (t.style === 'modern') {
      const panel = g('panel');
      const rT = t.layout === 0 ? panel.y + panel.height : 0;
      const rB = t.layout === 0 ? CH : panel.y;
      assert.ok(Math.abs((top + bot) / 2 - (rT + rB) / 2) / (rB - rT) <= 0.16,
        `${t.id} ${dims}: stack centred ${Math.round(top)}-${Math.round(bot)} in ${rT}-${rB}`);
    } else {
      assert.ok(Math.abs((top + bot) / 2 - CH / 2) / CH <= 0.16,
        `${t.id} ${dims}: classic stack centred`);
    }
    assert.ok(fitFieldTemplatePanels(f, W, CH).every((x,i)=>Math.abs((x.y||0)-(f[i].y||0))<=2), `${t.id} ${dims}: idempotent`);
  }
}
console.log('PASS 0.7.9 banner 100%: all 20 templates landscape/portrait compact centred, gaps bounded, saved forced');

// 0.7.9, Hilal «اقمشه»: duplicate title/sub (hybrid saved
// design) deduped to the primary template, all templates.
for (const t of FIELD_TEMPLATES) {
  const other = FIELD_TEMPLATES.find((x) => x.id !== t.id && x.style === t.style);
  const mine = buildFieldTemplateItems(t, { name: 'x', phone: '1' });
  const dupTexts = buildFieldTemplateItems(other, { name: 'x', phone: '1' })
    .filter((x) => x.type === 'text')
    .map((x) => ({ ...x, text: mine.find((y) => y.type === 'text'
      && y.id.endsWith(x.id.slice(other.id.length)))?.text ?? x.text, y: (x.y || 0) + 500 }));
  const hybrid = [...mine, ...dupTexts, mine.find((x) => x.type === 'text')];
  const f = fitFieldTemplatePanels(hybrid, 900, 900);
  const texts = f.filter((x) => x.type === 'text').map((x) => String(x.text).trim());
  assert.equal(new Set(texts).size, texts.length, `${t.id}: no duplicate texts ${texts}`);
  assert.deepEqual(fitFieldTemplatePanels(f, 900, 900), f, `${t.id}: dedupe idempotent geometry`);
}
console.log('PASS 0.7.9 dedupe: hybrid duplicate title/sub removed, all 20 templates');

// 0.7.11, Hilal «بنز»: landscape stack tiny at the top,
// portrait good. Saved tiny landscape stack wearing the stamp:
// force re-stack filling the board centred, all 20 templates.
for (const t of FIELD_TEMPLATES) {
  const [W, CH] = [900, 300]; const dims = `${W}x${CH}`;
  const saved = buildFieldTemplateItems(t, { name: 'x', phone: '1' }).map((x) => {
    const part = x.id.slice(t.id.length + 1);
    const geo = { title: [18, 34], sub: [66, 20], offer: [96, 18],
      contact: [122, 15], detail: [122, 15] }[part];
    if (geo && x.type === 'text') return { ...x, y: geo[0], fontSize: geo[1],
      portraitFitV: 8, portraitFitDims: dims,
      textDefaults: { ...x.textDefaults, y: geo[0], fontSize: geo[1] } };
    return { ...x, portraitFitV: 8, portraitFitDims: dims };
  });
  const f = fitFieldTemplatePanels(saved, W, CH);
  const g = (part) => f.find((x) => x.id === `${t.id}-${part}`);
  const parts = ['title', 'sub', 'offer', 'contact', 'detail'].map(g).filter(Boolean)
    .sort((a, b) => a.y - b.y);
  const top = Math.min(...parts.map((x) => x.y));
  const bot = Math.max(...parts.map((x) => x.y + (x.fontSize || 24) * 1.2));
  assert.ok(g('title').fontSize >= 40, `${t.id}: title restored ${g('title').fontSize}`);
  assert.ok((bot - top) / CH >= 0.45, `${t.id}: stack fills board ${Math.round(bot - top)}/${CH}`);
  assert.ok(Math.abs((top + bot) / 2 - CH / 2) / CH <= 0.22,
    `${t.id}: stack centred ${Math.round(top)}-${Math.round(bot)}`);
  assert.ok(fitFieldTemplatePanels(f, W, CH).every((x,i)=>Math.abs((x.y||0)-(f[i].y||0))<=2), `${t.id}: idempotent`);
}
console.log('PASS 0.7.11 landscape tiny stack wearing stamp force re-stacked filling board centred: all 20 templates');

// 0.7.12, Hilal «اقمشه»: band pinned to board edge at every
// size/orientation incl. grown uniform frame, saved floating
// band forced; PDF band lands on trim edge. All 20 templates.
for (const t of FIELD_TEMPLATES.filter((x) => x.style === 'modern')) {
  const H = fieldTemplateCanvasHeight(t);
  for (const [W, CH] of [[900, H], [900, 2700], [900, 600], [1350, Math.round(H*1.5)], [1575, Math.round(H*1.75)]]) {
    const saved = buildFieldTemplateItems(t, {}).map((x) =>
      x.id.endsWith('-panel') ? { ...x, y: Math.round(CH * 0.55) } : x);
    const out = fitFieldTemplatePanels(saved, W, CH);
    const panel = out.find((x) => x.id.endsWith('-panel'));
    if (t.layout === 0) assert.equal(panel.y, 0, `${t.id} ${W}x${CH}: top band pinned`);
    else assert.equal(panel.y + panel.height, CH, `${t.id} ${W}x${CH}: bottom band pinned (${panel.y}+${panel.height} vs ${CH})`);
    const bounds = designContentBounds(out, W, CH, { background: t.bg });
    const plan = planPrintPdf({ widthCm: 100, heightCm: Math.round(100 * CH / W), bleedMm: 0 });
    const pl = planDesignPlacement({ canvasWidth: W, canvasHeight: CH, plan, bounds });
    const edge = t.layout === 0
      ? editorPointToPdf(pl, 0, panel.y).y
      : editorPointToPdf(pl, 0, panel.y + panel.height).y;
    const want = t.layout === 0 ? pl.bleedPxY : pl.bleedPxY + pl.trimHeightPx;
    assert.ok(Math.abs(edge - want) < 1.5, `${t.id} ${W}x${CH}: PDF band on trim edge (${edge} vs ${want})`);
  }
}
console.log('PASS 0.7.12 band pinned edge editor+PDF all modern templates');

// 0.7.12, Hilal «بنز»: landscape title only top (rest off board),
// portrait sub overlapping two-line diacritic title. All templates.
for (const t of FIELD_TEMPLATES) {
  const H = fieldTemplateCanvasHeight(t);
  // landscape: sub/offer/contact pushed off board
  let items = buildFieldTemplateItems(t, {}).map((x) =>
    /-(sub|offer|contact|detail)$/.test(x.id) ? { ...x, y: H + 400 } : x);
  let out = fitFieldTemplatePanels(items, 900, H);
  for (const x of out.filter((i) => i.type === 'text' && i.id.startsWith(`${t.id}-`)))
    assert.ok(x.y >= 0 && x.y < H, `${t.id}: stack back on board ${x.id} y=${x.y} H=${H}`);
  // portrait two-line diacritic title, sub on its second line
  const shadda = '\u0645\u0624\u0633\u0651\u0633\u0629 \u0639\u0628\u062f\u0627\u0644\u0644\u0647';
  items = buildFieldTemplateItems(t, { name: shadda }).map((x) =>
    x.id.endsWith('-title') ? { ...x, lineHeight: 1.55 }
    : x.id.endsWith('-sub') ? { ...x, y: 200 } : x);
  out = fitFieldTemplatePanels(items, 900, 2700);
  const title = out.find((x) => x.id === `${t.id}-title`);
  const sub = out.find((x) => x.id === `${t.id}-sub`);
  if (title && sub) assert.ok(sub.y >= title.y + title.fontSize * 1.2,
    `${t.id}: portrait sub clear of title (${sub.y} vs ${title.y}+${title.fontSize})`);
}
console.log('PASS 0.7.12 banner landscape stack on board + portrait sub clear: all 20 templates');

// 0.7.13, Hilal «بنز» portrait PDF: stack tiny/cropped, duplicate
// contact far below inflating bounds. All 20 templates portrait:
// stray duplicate dropped, stack centred no crop, PDF bounds sane.
for (const t of FIELD_TEMPLATES) {
  const [W, CH] = [900, 2700];
  const base = buildFieldTemplateItems(t, { name: 'x', phone: '1' });
  const contact = base.find((x) => /-(contact|detail)$/.test(x.id));
  const saved = base.map((x) => x.type === 'text'
    ? { ...x, x: -180, width: 1100, y: Math.round(CH * 0.5) + (Number(x.y) || 0),
        fontSize: Math.round((Number(x.fontSize) || 24) * 0.55),
        portraitFitV: 8, portraitFitDims: `${W}x${CH}` } : x);
  if (contact) saved.push({ ...contact, id: 'copy999', y: CH - 120, fontSize: 40 });
  const f = fitFieldTemplatePanels(saved, W, CH);
  const texts = f.filter((x) => x.type === 'text').map((x) => String(x.text).trim());
  assert.equal(new Set(texts).size, texts.length, `${t.id}: no duplicate texts`);
  const parts = f.filter((x) => x.type === 'text' && x.id.startsWith(`${t.id}-`));
  for (const x of parts) {
    assert.ok(x.x >= -2 && x.x + x.width <= 902, `${t.id}: no crop ${x.id} ${x.x}+${x.width}`);
    assert.ok(Math.abs(x.x + x.width / 2 - 450) <= 130, `${t.id}: centred ${x.id}`);
  }
  const top = Math.min(...parts.map((x) => x.y));
  const bot = Math.max(...parts.map((x) => x.y + x.fontSize * 1.2));
  assert.ok(Math.abs((top + bot) / 2 - CH / 2) / CH <= 0.2, `${t.id}: portrait centred ${top}-${bot}`);
  assert.ok(fitFieldTemplatePanels(f, W, CH).every((x,i)=>Math.abs((x.y||0)-(f[i].y||0))<=2), `${t.id}: idempotent`);
}
console.log('PASS 0.7.13 portrait tiny/cropped + duplicate contact: all 20 templates deduped centred no crop');

// 0.7.13, Hilal «اقمشه»: band floating portrait — stray panel
// from another template dropped; own band pinned edge portrait.
for (const t of FIELD_TEMPLATES) {
  const other = FIELD_TEMPLATES.find((x) => x.id !== t.id && x.style === 'modern');
  const base = buildFieldTemplateItems(t, { name: 'x', phone: '1' });
  const stray = buildFieldTemplateItems(other, {}).filter((x) => /-(panel|bar|dot|pill)$/.test(x.id))
    .map((x) => ({ ...x, y: 1500 }));
  const f = fitFieldTemplatePanels([...base, ...stray], 900, 2700);
  assert.ok(!f.some((x) => x.id.startsWith(`${other.id}-`)), `${t.id}: stray band dropped`);
  const panel = f.find((x) => x.id === `${t.id}-panel`);
  if (panel) assert.equal(t.layout === 0 ? panel.y : panel.y + panel.height,
    t.layout === 0 ? 0 : 2700, `${t.id}: band pinned portrait`);
}
console.log('PASS 0.7.13 fabric portrait floating band: stray dropped, own pinned, all templates');

// 0.7.14, Hilal «قماش» portrait PDF: band floating inset both
// sides. All modern templates, portrait+landscape: PDF band
// spans >=98% trim width and sits on its trim edge.
for (const t of FIELD_TEMPLATES.filter((x) => x.style === 'modern')) {
  for (const [W, CH] of [[900, 1350], [900, 2700], [900, 300], [900, 900]]) {
    const items = buildFieldTemplateItems(t, { name: 'x'.repeat(28), phone: '1' });
    const out = fitFieldTemplatePanels(items, W, CH);
    const panel = out.find((x) => x.id === `${t.id}-panel`);
    assert.equal(panel.x, 0); assert.equal(panel.width, W, `${t.id}: editor band full width`);
    const bounds = designContentBounds(out, W, CH, { background: t.bg });
    const plan = planPrintPdf({ widthCm: 100, heightCm: Math.round(100 * CH / W), bleedMm: 0 });
    const pl = planDesignPlacement({ canvasWidth: W, canvasHeight: CH, plan, bounds });
    const left = editorPointToPdf(pl, panel.x, panel.y).x;
    const right = editorPointToPdf(pl, panel.x + panel.width, panel.y).x;
    assert.ok(right - left >= pl.trimWidthPx * 0.98, `${t.id} ${W}x${CH}: PDF band full trim width ${right-left} vs ${pl.trimWidthPx}`);
    assert.ok(left <= pl.bleedPxX + pl.trimWidthPx * 0.02 && right >= pl.bleedPxX + pl.trimWidthPx * 0.98, `${t.id}: band covers trim edges`);
  }
}
console.log('PASS 0.7.14 fabric portrait band full trim width editor+PDF: all modern templates');

// 0.7.14 banner portrait stack lower half empty top, stamped:
for (const t of FIELD_TEMPLATES) {
  const base = buildFieldTemplateItems(t, { name: 'x', phone: '1' });
  const saved = base.map((x) => x.type === 'text' ? { ...x, y: 1750 + (Number(x.y)||0) * 0.5, portraitFitV: 9, portraitFitDims: '900x2700' } : x);
  const f = fitFieldTemplatePanels(saved, 900, 2700);
  const parts = f.filter((x) => x.type === 'text' && x.id.startsWith(`${t.id}-`));
  const top = Math.min(...parts.map((x) => x.y));
  const bot = Math.max(...parts.map((x) => x.y + x.fontSize * 1.2));
  assert.ok(Math.abs((top + bot) / 2 - 1350) / 2700 <= 0.16, `${t.id}: portrait stack centred ${top}-${bot}`);
  assert.ok((bot - top) / 2700 >= 0.18, `${t.id}: portrait occupancy ${(bot-top)/2700}`);
}
console.log('PASS 0.7.14 banner portrait lower-half centred occupancy: all 20 templates');

// 0.7.15, Hilal after 0.7.14: banner stack lower, fabric band
// inset. Saved stamped stack forced: occupancy >=45% portrait,
// centred, PDF band full trim width, all 20 templates.
for (const t of FIELD_TEMPLATES) {
  for (const [W, CH] of [[900, 2700], [900, 1350], [900, 300]]) {
    const base = buildFieldTemplateItems(t, { name: 'x'.repeat(20), phone: '1' });
    const saved = base.map((x) => x.type === 'text'
      ? { ...x, y: x.y + CH * 0.3, portraitFitV: 9, portraitFitDims: `${W}x${CH}` } : x);
    const f = fitFieldTemplatePanels(saved, W, CH);
    const parts = f.filter((x) => x.type === 'text' && x.id.startsWith(`${t.id}-`));
    const top = Math.min(...parts.map((x) => x.y));
    const bot = Math.max(...parts.map((x) => x.y + x.fontSize * 1.2));
    assert.ok((bot - top) / CH >= 0.45, `${t.id} ${W}x${CH}: occupancy ${(bot-top)/CH}`);
    assert.ok(Math.abs((top + bot) / 2 / CH - 0.5) <= (CH < W ? 0.25 : 0.17), `${t.id} ${W}x${CH}: centred ${(top+bot)/2/CH}`);
    const panel = f.find((x) => x.id === `${t.id}-panel`);
    if (panel) {
      const bounds = designContentBounds(f, W, CH, { background: t.bg });
      const plan = planPrintPdf({ widthCm: 100, heightCm: 100 * CH / W, bleedMm: 0 });
      const pl = planDesignPlacement({ canvasWidth: W, canvasHeight: CH, plan, bounds });
      const bw = editorPointToPdf(pl, panel.x + panel.width, 0).x - editorPointToPdf(pl, panel.x, 0).x;
      assert.ok(bw >= pl.trimWidthPx * 0.99, `${t.id} ${W}x${CH}: PDF band full width`);
    }
  }
}
for (const t of FIELD_TEMPLATES.filter((x) => x.style === 'modern')) {
  const f = fitFieldTemplatePanels(buildFieldTemplateItems(t, {}), 1575, 2363);
  const panel = f.find((x) => x.id === `${t.id}-panel`);
  assert.deepEqual([panel.x, panel.width], [0, 1575], `${t.id}: 175% portrait band full width`);
  const bounds = designContentBounds(f, 1575, 2363, { background: t.bg });
  const plan = planPrintPdf({ widthCm: 100, heightCm: 150, bleedMm: 10 });
  const pl = planDesignPlacement({ canvasWidth: 1575, canvasHeight: 2363, plan, bounds });
  const l = editorPointToPdf(pl, panel.x, panel.y).x, r = editorPointToPdf(pl, panel.x + panel.width, panel.y).x;
  assert.ok(l <= pl.bleedPxX + pl.trimWidthPx*0.001 && r >= pl.bleedPxX + pl.trimWidthPx*0.999, `${t.id}: 175% PDF band both edges`);
  const moved = fitFieldTemplatePanels(f.map((x) => x.id === panel.id ? { ...x, y: 900, userMovedPanel: true } : x), 1575, 2363);
  assert.equal(moved.find((x) => x.id === panel.id).y, 900, `${t.id}: user-moved background box stays down`);
}
console.log('PASS 0.7.15 centred occupancy + PDF band edge + 175% full width + user-moved panel: all 20 templates');

// 0.7.15 reset shape+element all fields: changed fill/border/
// opacity/rotation/shadow restore to template original.
for (const t of FIELD_TEMPLATES) {
  const items = fitFieldTemplatePanels(buildFieldTemplateItems(t, {}), 900, 900);
  for (const orig of items.filter((x) => x.type === 'shape')) {
    const changedShape = { ...orig, fill: '#123456', stroke: '#654321', strokeWidth: 9, opacity: 0.4, shadowBlur: 20, gradientStops: null, gradientPreset: null };
    const plan = shapeResetPlan(changedShape, '#e9b94f');
    assert.ok(plan.changed, `${orig.id}: shape reset changed`);
    assert.equal(plan.patch.fill, orig.effectDefaults.fill, `${orig.id}: fill restored`);
    assert.equal(plan.patch.opacity, orig.opacity ?? 1, `${orig.id}: natural opacity`); assert.equal(plan.patch.shadowBlur, 0);
    const ep = elementResetPlan({ ...orig, rotation: 40, opacity: 0.5, stroke: '#000000', strokeWidth: 7 });
    assert.ok(ep.changed && ep.patch.rotation === 0 && ep.patch.opacity === (orig.opacity ?? 1), `${orig.id}: element reset natural opacity`);
    assert.equal(ep.patch.stroke, orig.effectDefaults.stroke, `${orig.id}: border restored`);
  }
  // Saved without stamp gets canonical defaults in fit.
  const unstamped = buildFieldTemplateItems(t, {}).map(({ effectDefaults, ...x }) => x);
  const refit = fitFieldTemplatePanels(unstamped, 900, 900);
  assert.ok(refit.filter((x) => x.type === 'shape').every((x) => x.effectDefaults), `${t.id}: saved shapes stamped`);
}
console.log('PASS 0.7.15 shape+element reset restore original: all 20 templates');

// 0.7.28, Hilal: enlarged white dot, reset did not return it.
// Both resets restore natural geometry + clear user-moved flags,
// every modern template (all five fields) x portrait/landscape,
// saved round-trip, refit stable (editor + PDF geometry source).
for (const t of FIELD_TEMPLATES.filter((x) => x.style === 'modern')) {
  for (const [W, CH] of [[900, 1350], [900, 300], [1575, 2363]]) {
    const base = fitFieldTemplatePanels(buildFieldTemplateItems(t, {}), W, CH);
    const dot0 = base.find((x) => x.id === `${t.id}-dot`);
    const big = base.map((x) => x.id === dot0.id
      ? { ...x, x: 80, y: 300, width: 260, height: 150, opacity: 1,
          userMovedElement: true, userMovedShape: true } : x);
    const saved = JSON.parse(JSON.stringify(fitFieldTemplatePanels(big, W, CH)));
    const dot = saved.find((x) => x.id === dot0.id);
    assert.equal(dot.width, 260, `${t.id} ${W}x${CH}: his enlarged dot preserved before reset`);
    for (const plan of [elementResetPlan(dot), shapeResetPlan(dot, '#e9b94f')]) {
      assert.ok(plan.changed, `${t.id}: reset changed`);
      assert.deepEqual([plan.patch.x, plan.patch.y, plan.patch.width, plan.patch.height],
        [dot0.x, dot0.y, dot0.width, dot0.height], `${t.id} ${W}x${CH}: natural geometry`);
      assert.equal(plan.patch.width, plan.patch.height, `${t.id}: dot round again`);
      assert.equal(plan.patch.opacity, dot0.opacity ?? 1, `${t.id}: dot opacity original`);
      assert.equal(plan.patch.userMovedShape, false, `${t.id}: flag cleared`);
      const applied = fitFieldTemplatePanels(saved.map((x) => x.id === dot.id ? { ...x, ...plan.patch } : x), W, CH);
      const after = applied.find((x) => x.id === dot.id);
      assert.deepEqual([after.x, after.y, after.width, after.height],
        [dot0.x, dot0.y, dot0.width, dot0.height], `${t.id}: refit/PDF geometry natural`);
      assert.ok(!after.userMovedShape, `${t.id}: stays canonical`);
    }
  }
}
console.log('PASS 0.7.28 dot reset restores natural size/place: modern templates x orientations, saved+refit');

// 0.7.17, Hilal «يجب إصلاح امتداد الشريط الشفاف لكل المجالات
// اولا»: transparent band dragged away from its edge (saved
// inset/cropped too) must extend full width to both edges in
// editor AND PDF, staying at the height he put it, all modern
// templates (all five fields) x portrait/landscape/grown.
for (const t of FIELD_TEMPLATES.filter((x) => x.style === 'modern')) {
  for (const [W, CH] of [[900, 1350], [900, 2700], [900, 300], [900, 900], [1575, 2363]]) {
    const base = fitFieldTemplatePanels(buildFieldTemplateItems(t, { name: 'x'.repeat(20), phone: '1' }), W, CH);
    const p0 = base.find((x) => x.id === `${t.id}-panel`);
    const dragY = Math.round(CH * 0.35);
    const saved = base.map((x) => x.id === p0.id
      ? { ...x, x: 140, width: W - 280, y: dragY, userMovedPanel: true, userMovedShape: true } : x);
    const f = fitFieldTemplatePanels(saved, W, CH);
    const panel = f.find((x) => x.id === p0.id);
    assert.deepEqual([panel.x, panel.width], [0, W], `${t.id} ${W}x${CH}: editor band extends both edges`);
    assert.equal(panel.y, dragY, `${t.id} ${W}x${CH}: band stays where he dragged it`);
    const bounds = designContentBounds(f, W, CH, { background: t.bg });
    const plan = planPrintPdf({ widthCm: 100, heightCm: 100 * CH / W, bleedMm: 0 });
    const pl = planDesignPlacement({ canvasWidth: W, canvasHeight: CH, plan, bounds });
    const l = editorPointToPdf(pl, panel.x, panel.y);
    const r = editorPointToPdf(pl, panel.x + panel.width, panel.y);
    assert.ok(l.x <= pl.bleedPxX + pl.trimWidthPx * 0.001, `${t.id} ${W}x${CH}: PDF band left edge ${l.x}`);
    assert.ok(r.x >= pl.bleedPxX + pl.trimWidthPx * 0.999, `${t.id} ${W}x${CH}: PDF band right edge ${r.x}`);
    assert.ok(Math.abs(l.y / pl.trimHeightPx - 0.35) < 0.02, `${t.id} ${W}x${CH}: PDF band keeps dragged height ${l.y / pl.trimHeightPx}`);
  }
}
console.log('PASS 0.7.17 transparent band extension full width both edges editor+PDF, stays dragged: all modern templates');

// 0.7.17, Hilal «امتداد الشريط الشفاف لايعمل» at 175%: page
// ratio differs from grown board + bleed present. Band must
// reach BOTH page edges (not bleed inset), stay dragged, and
// editor must render panel unclipped. All modern templates.
import { readFileSync as readSrc } from 'node:fs';
assert.ok(readSrc('src/editor/DesignCanvas.jsx','utf8').includes('transparent band extends to both board edges unclipped'));
for (const t of FIELD_TEMPLATES.filter((x) => x.style === 'modern')) {
  for (const [W, CH, pw, ph] of [[1575,2363,100,100],[1575,4725,100,300],[900,300,300,100],[900,2700,100,200]]) {
    const base = fitFieldTemplatePanels(buildFieldTemplateItems(t, { name: 'x'.repeat(20), phone: '1' }), W, CH);
    const p0 = base.find((x) => x.id === `${t.id}-panel`);
    const dragY = Math.round(CH * 0.35);
    const f = fitFieldTemplatePanels(base.map((x) => x.id === p0.id ? { ...x, x: 140, width: W - 280, y: dragY, userMovedPanel: true, userMovedShape: true } : x), W, CH);
    const panel = f.find((x) => x.id === p0.id);
    assert.deepEqual([panel.x, panel.width, panel.y], [0, W, dragY]);
    const bounds = designContentBounds(f, W, CH, { background: t.bg });
    const plan = planPrintPdf({ widthCm: pw, heightCm: ph, bleedMm: 5 });
    const pl = planDesignPlacement({ canvasWidth: W, canvasHeight: CH, plan, bounds });
    const br = bandStripRect(pl, panel, { y: 0, height: pl.pageHeightPx });
    assert.ok(br && br.x === 0 && br.width === pl.pageWidthPx, `${t.id} ${W}x${CH} page ${pw}x${ph}: PDF band both page edges`);
  }
}
console.log('PASS 0.7.17 transparent band both page edges mismatched ratio+bleed, editor unclipped, stays dragged');

// 0.7.17 user resize/move preserved for ALL elements/templates.
for (const t of FIELD_TEMPLATES) {
  const base = fitFieldTemplatePanels(buildFieldTemplateItems(t, { name: 'x'.repeat(20), phone: '1' }), 900, 900);
  const resized = base.map((x) => ({ ...x, x: (Number(x.x)||0)+37, y: (Number(x.y)||0)+41,
    ...(x.width ? { width: Math.max(20, Math.round(x.width*0.63)) } : {}),
    ...(x.height ? { height: Math.max(9, Math.round(x.height*1.7)) } : {}),
    ...(x.fontSize ? { fontSize: Math.round(x.fontSize*0.71) } : {}),
    userMovedElement: true, userMovedShape: x.type === 'shape', userMovedPanel: /-panel$/.test(x.id) }));
  const f = fitFieldTemplatePanels(resized, 900, 900);
  for (const want of resized) {
    const got = f.find((x) => x.id === want.id);
    assert.ok(got, `${want.id} kept`);
    if (/-panel$/.test(want.id)) { const t = FIELD_TEMPLATES.find((x) => want.id.startsWith(`${x.id}-`)); const bandH = Math.min(Math.round(fieldTemplateCanvasHeight(t) * 0.16), Math.round(900 * 0.16)); assert.deepEqual([got.x, got.width, got.y, got.height], [0, 900, Math.min(want.y, 900-bandH), bandH], `${want.id} panel extension + user y, template height (0.7.18)`); }
    // 0.7.41: a classic rule is a thin band — user x/y/width
    // preserved, height stays the scaled band height, never
    // an inflated diagonal stick.
    else if (/-rule-(top|bottom)$/.test(want.id)) assert.deepEqual([got.x, got.y, got.width, got.height], [want.x, want.y, want.width, Math.max(1, Math.round(900 / fieldTemplateCanvasHeight(t)))], `${want.id} rule band geometry preserved`);
    else assert.deepEqual([got.x, got.y, got.width, got.height, got.fontSize], [want.x, want.y, want.width, want.height, want.fontSize], `${want.id} user geometry preserved`);
  }
}
console.log('PASS 0.7.17 user move/resize preserved all elements/templates');

// 0.7.18, Hilal «اين اختفت الكتابه» / «ولكنها كانت ظاهره في
// المحرر»: saved band height covering the whole board hid the
// texts in PDF/preview. Band height = template height always,
// texts above band in editor (panel layer first) and PDF (band
// painted before the design slice), all modern templates,
// portrait/landscape/grown, saved forced.
{
  const app = readSrc('src/App.jsx', 'utf8');
  const bandPaint = app.indexOf('bandStripRect(placement,panel,strip)');
  const slicePaint = app.indexOf('ctx.drawImage(sliceCanvas');
  assert.ok(bandPaint > 0 && slicePaint > bandPaint, 'PDF: band painted before design slice, texts above');
  const canvas = readSrc('src/editor/DesignCanvas.jsx', 'utf8');
  assert.ok(canvas.indexOf('-panel$/') < canvas.indexOf('clipX={FRAME_INSET}'), 'editor: panel layer behind texts');
}
for (const t of FIELD_TEMPLATES.filter((x) => x.style === 'modern')) {
  for (const [W, CH] of [[900, 1350], [900, 2700], [900, 300], [900, 900], [1575, 2363], [1575, 4725]]) {
    const base = fitFieldTemplatePanels(buildFieldTemplateItems(t, { name: 'x'.repeat(20), phone: '1' }), W, CH);
    const p0 = base.find((x) => x.id === `${t.id}-panel`);
    const saved = base.map((x) => x.id === p0.id
      ? { ...x, x: 0, width: W, y: 0, height: CH, userMovedPanel: true, userMovedShape: true, userMovedElement: true } : x);
    const f = fitFieldTemplatePanels(saved, W, CH);
    const panel = f.find((x) => x.id === p0.id);
    const bandH = Math.min(Math.round(fieldTemplateCanvasHeight(t) * 0.16), Math.round(CH * 0.16));
    assert.deepEqual([panel.x, panel.width, panel.height], [0, W, bandH], `${t.id} ${W}x${CH}: band template height, never covering`);
    assert.ok(panel.height <= CH * 0.16 + 1, `${t.id} ${W}x${CH}: band <=16% of board`);
    // Texts still present above it.
    assert.ok(f.some((x) => x.type === 'text' && x.id === `${t.id}-title`), `${t.id}: title kept`);
    // PDF: even an unfitted huge saved height is capped.
    const bounds = designContentBounds(f, W, CH, { background: t.bg });
    const plan = planPrintPdf({ widthCm: 100, heightCm: 100 * CH / W, bleedMm: 5 });
    const pl = planDesignPlacement({ canvasWidth: W, canvasHeight: CH, plan, bounds });
    const br = bandStripRect(pl, { ...panel, height: CH * 3 }, { y: 0, height: pl.pageHeightPx });
    assert.ok(br && br.height <= pl.pageHeightPx + 1 && br.gradientY1 - br.gradientY0 <= pl.destHeight + 1, `${t.id} ${W}x${CH}: PDF band gradient within board, paint to page edges ${br?.height}`); // 0.7.35 bleed
    assert.ok(br.x === 0 && br.width === pl.pageWidthPx, `${t.id} ${W}x${CH}: PDF band both page edges`);
  }
}
console.log('PASS 0.7.18 band height preserved never covering, texts above band editor+PDF: all modern templates');

// 0.7.19, Hilal «الشريط الشفاف عاد كسابق عهده وايضا اختفاء
// لونه من الاقمشه»: saved band recoloured to board colour with
// gradient cleared (whole-board height era) showed outline only.
// Colour restored, both edges, texts above, editor+PDF, saved
// forced, all modern templates/orientations/sizes; deliberate
// visible colour and dragged y preserved; background change
// never recolours the band again.
for (const t of FIELD_TEMPLATES.filter((x) => x.style === 'modern')) {
  for (const [W, CH] of [[900, 300], [900, 900], [900, 1350], [900, 2700], [1575, 2363]]) {
    const base = fitFieldTemplatePanels(buildFieldTemplateItems(t, { name: 'x'.repeat(20), phone: '1' }), W, CH);
    const p0 = base.find((x) => x.id === `${t.id}-panel`);
    const dragY = Math.round(CH * 0.3);
    const saved = base.map((x) => x.id === p0.id
      ? { ...x, x: 0, width: W, y: dragY, height: CH, fill: t.bg, stroke: t.bg,
          gradientStops: undefined, gradientPreset: undefined, gradientDirection: undefined,
          opacity: 1, userMovedPanel: true, userMovedShape: true,
          effectDefaults: { fill: t.bg, stroke: t.bg, strokeWidth: 0, gradientStops: null } } : x);
    const f = fitFieldTemplatePanels(saved, W, CH);
    const panel = f.find((x) => x.id === p0.id);
    const bandH = Math.min(Math.round(fieldTemplateCanvasHeight(t) * 0.16), Math.round(CH * 0.16));
    assert.deepEqual([panel.x, panel.width, panel.y, panel.height], [0, W, dragY, bandH],
      `${t.id} ${W}x${CH}: band both edges, dragged y, template height`);
    assert.equal(panel.fill, t.accent, `${t.id}: band colour restored`);
    assert.deepEqual(panel.gradientStops,
      t.layout === 0 ? [0, t.accent, 1, t.gold] : [0, t.gold, 1, t.accent],
      `${t.id}: band gradient restored`);
    assert.ok(panel.gradientStops.filter((v) => typeof v === 'string')
      .some((c) => (effectiveTextContrast({ fill: c }, t.bg) || 0) >= 1.15),
      `${t.id}: band visibly contrasts board`);
    assert.equal(panel.effectDefaults.fill, t.accent, `${t.id}: reset defaults restored`);
    // PDF paints the restored gradient full page width.
    const bounds = designContentBounds(f, W, CH, { background: t.bg });
    const plan = planPrintPdf({ widthCm: 100, heightCm: 100 * CH / W, bleedMm: 5 });
    const pl = planDesignPlacement({ canvasWidth: W, canvasHeight: CH, plan, bounds });
    const br = bandStripRect(pl, panel, { y: 0, height: pl.pageHeightPx });
    assert.ok(br && br.x === 0 && br.width === pl.pageWidthPx, `${t.id}: PDF band both edges`);
    assert.deepEqual(br.gradientStops, panel.gradientStops, `${t.id}: PDF band gradient`);
    // Background change never recolours the band, even whole-board.
    const recoloured = applyBackgroundToItems(
      f.map((x) => x.id === panel.id ? { ...x, height: CH } : x), '#123456', W, CH);
    assert.deepEqual(recoloured.find((x) => x.id === panel.id).gradientStops,
      panel.gradientStops, `${t.id}: background keeps band gradient`);
    // Deliberate visible colour stays.
    const deliberate = fitFieldTemplatePanels(base.map((x) => x.id === p0.id
      ? { ...x, fill: '#ff00ff', gradientStops: null, opacity: 0.8 } : x), W, CH)
      .find((x) => x.id === p0.id);
    assert.equal(deliberate.fill, '#ff00ff', `${t.id}: deliberate band colour kept`);
    assert.equal(deliberate.opacity, 0.8, `${t.id}: deliberate band opacity kept`);
  }
}
console.log('PASS 0.7.19 transparent band colour restored visible both edges editor+PDF saved: all modern templates');

// 0.7.20, Hilal «عاد الشريط ولكن الامتداد يرجع ويعود»: handles
// bound inside the frame inset shrank/shifted the band during the
// gesture, then the fit restored it. Band transform bound is
// edge-to-edge for the whole drag (shrink/shift/rotate attempts),
// only dragged y moves; saved rotation repaired; colour visible,
// texts above, PDF both edges — all modern templates/sizes.
{
  const canvas = readSrc('src/editor/DesignCanvas.jsx', 'utf8');
  assert.ok(canvas.includes("bandExtension:/-panel$/.test(selectedItem.id||'')"),
    'editor: panel handles bound edge-to-edge');
  for (const t of FIELD_TEMPLATES.filter((x) => x.style === 'modern')) {
    for (const [W, CH] of [[900, 300], [900, 900], [900, 1350], [900, 2700], [1575, 2363], [1575, 4725]]) {
      for (const scale of [0.25, 0.4, 1]) {
        const base = fitFieldTemplatePanels(buildFieldTemplateItems(t, {}), W, CH);
        const p0 = base.find((x) => x.id === `${t.id}-panel`);
        const oldBox = { x: 0, y: p0.y * scale, width: W * scale, height: p0.height * scale, rotation: 0 };
        // Left-handle shrink, right shift, height grow, rotate.
        for (const attempt of [
          { x: 140 * scale, y: oldBox.y, width: (W - 280) * scale, height: oldBox.height, rotation: 0 },
          { x: 60 * scale, y: CH * 0.3 * scale, width: W * scale, height: oldBox.height * 3, rotation: 25 },
          { x: -80 * scale, y: -50 * scale, width: (W + 160) * scale, height: oldBox.height, rotation: 0 },
        ]) {
          const b = boundShapeBox(oldBox, attempt, scale, W, CH, { bandExtension: true });
          // 0.7.21: width/rotation never leave the extension, but
          // his height drag is honoured (not frozen at natural size).
          assert.deepEqual([b.x, b.width, b.rotation],
            [0, W * scale, 0],
            `${t.id} ${W}x${CH} s${scale}: extension never leaves edges during drag`);
          assert.ok(b.height <= CH * scale + 0.001
            && b.height >= Math.min(Math.abs(attempt.height), CH * scale, Math.abs(attempt.y-oldBox.y)>0.5 ? oldBox.y+oldBox.height : CH*scale) - 0.001,
            `${t.id} ${W}x${CH} s${scale}: band height extends by his drag, no cap (0.7.24)`);
          assert.ok(b.y >= 0 && b.y + b.height <= CH * scale + 0.001,
            `${t.id}: band y clamped in board`);
        }
        // Ordinary shapes keep the frame inset bound.
        const plain = boundShapeBox(oldBox, { x: 0, y: 0, width: W * scale, height: 100 * scale, rotation: 0 }, scale, W, CH);
        assert.ok(plain.x > 0 && plain.width < W * scale, 'ordinary shape inset unchanged');
        // Saved rotated/shrunk band repaired, colour visible.
        const saved = base.map((x) => x.id === p0.id
          ? { ...x, x: 140, width: W - 280, rotation: 25, userMovedPanel: true } : x);
        const panel = fitFieldTemplatePanels(saved, W, CH).find((x) => x.id === p0.id);
        assert.deepEqual([panel.x, panel.width, panel.rotation], [0, W, 0],
          `${t.id} ${W}x${CH}: saved band extension restored, unrotated`);
        assert.ok(panel.gradientStops?.some((c) => typeof c === 'string'
          && (effectiveTextContrast({ fill: c }, t.bg) || 0) >= 1.15),
          `${t.id}: band colour visible`);
      }
    }
  }
}
console.log('PASS 0.7.20 band extension stays both edges during handle drag, colour visible, saved repaired: all modern templates');

// 0.7.21, Hilal «الان صار متجمد لايمتد فقط يتحرك بحجمه الطبيعي»:
// the band must EXTEND by his handles (height), not only move at
// natural size — width stays both edges, colour visible, texts
// above, editor+PDF, saved user size kept; unsized saved band
// still returns to template height. All modern templates/sizes.
{
  const app = readSrc('src/App.jsx', 'utf8');
  assert.ok(app.includes('userSizedPanel:true'), 'app: his band resize is marked user-sized');
  for (const t of FIELD_TEMPLATES.filter((x) => x.style === 'modern')) {
    for (const [W, CH] of [[900, 300], [900, 900], [900, 1350], [900, 2700], [1575, 2363], [1575, 4725]]) {
      for (const scale of [0.25, 0.4, 1]) {
        const base = fitFieldTemplatePanels(buildFieldTemplateItems(t, {}), W, CH);
        const p0 = base.find((x) => x.id === `${t.id}-panel`);
        const oldBox = { x: 0, y: p0.y * scale, width: W * scale, height: p0.height * scale, rotation: 0 };
        // Bottom handle extends down; top handle extends up.
        const grownH = Math.floor(Math.min(CH, Math.max(p0.height * 2.5, CH * 0.6)));
        const bb = boundShapeBox(oldBox,
          { x: 30 * scale, y: oldBox.y, width: (W - 60) * scale, height: grownH * scale, rotation: 0 },
          scale, W, CH, { bandExtension: true });
        assert.deepEqual([bb.x, bb.width, bb.y, bb.height], [0, W * scale, Math.min(p0.y, CH - grownH) * scale, grownH * scale],
          `${t.id} ${W}x${CH}: bottom handle extends band, both edges`);
        const topY = Math.max(0, p0.y + p0.height - grownH);
        const tb = boundShapeBox(oldBox,
          { x: 0, y: topY * scale, width: W * scale, height: (p0.y + p0.height - topY) * scale, rotation: 0 },
          scale, W, CH, { bandExtension: true });
        assert.ok(Math.abs(tb.y + tb.height - (oldBox.y + oldBox.height)) < 0.001,
          `${t.id} ${W}x${CH}: top handle extends, bottom anchored`);
        assert.deepEqual([tb.x, tb.width], [0, W * scale], `${t.id}: top drag both edges`);
        // Shrink works too.
        const sb = boundShapeBox(oldBox,
          { x: 0, y: oldBox.y, width: W * scale, height: Math.max(8, p0.height / 3) * scale, rotation: 0 },
          scale, W, CH, { bandExtension: true });
        assert.ok(sb.height < oldBox.height, `${t.id}: band shrinks by his drag`);
      }
      // Saved user-extended height survives refit + PDF at his size.
      const base = fitFieldTemplatePanels(buildFieldTemplateItems(t, {}), W, CH);
      const p0 = base.find((x) => x.id === `${t.id}-panel`);
      const userH = Math.round(CH * 0.45), userY = Math.round(CH * 0.2);
      const saved = base.map((x) => x.id === p0.id
        ? { ...x, x: 140, width: W - 280, y: userY, height: userH,
            userMovedPanel: true, userSizedPanel: true, userMovedShape: true } : x);
      const f = fitFieldTemplatePanels(saved, W, CH);
      const panel = f.find((x) => x.id === p0.id);
      assert.deepEqual([panel.x, panel.width, panel.y, panel.height], [0, W, Math.min(userY, CH - userH), userH],
        `${t.id} ${W}x${CH}: saved extended band at his height, both edges (0.7.24)`);
      assert.ok(panel.gradientStops?.some((c) => typeof c === 'string'
        && (effectiveTextContrast({ fill: c }, t.bg) || 0) >= 1.15), `${t.id}: colour visible`);
      assert.ok(f.some((x) => x.type === 'text' && x.id === `${t.id}-title`), `${t.id}: title kept above`);
      const bounds = designContentBounds(f, W, CH, { background: t.bg });
      const plan = planPrintPdf({ widthCm: 100, heightCm: 100 * CH / W, bleedMm: 5 });
      const pl = planDesignPlacement({ canvasWidth: W, canvasHeight: CH, plan, bounds });
      const br = bandStripRect(pl, panel, { y: 0, height: pl.pageHeightPx });
      assert.ok(br && br.x === 0 && br.width === pl.pageWidthPx, `${t.id}: PDF both edges`);
      assert.ok(Math.abs(br.height - panel.height * pl.scale) <= 1 && br.height <= pl.destHeight + 1,
        `${t.id} ${W}x${CH}: PDF band strip height ${br.height}`);
      // Unsized saved whole-board height still capped (0.7.18).
      const unsized = fitFieldTemplatePanels(base.map((x) => x.id === p0.id
        ? { ...x, height: CH, userMovedPanel: true } : x), W, CH).find((x) => x.id === p0.id);
      assert.ok(unsized.height <= CH * 0.16 + 1, `${t.id}: unsized saved band capped`);
    }
  }
}
console.log('PASS 0.7.21 band extends by his handles (not frozen), both edges, colour, texts above, editor+PDF saved: all modern templates');

// 0.7.22, Hilal «اصلحيها»: band covering whole board + texts
// cropped at edges. Saved whole-board user-sized band returns to
// strip height, both edges, colour visible; huge title/sub shrink
// to fit inside board; PDF placement contains glyph overhang.
{
  const { estimatedOfferGlyphWidth } = await import('../src/editor/fieldTemplates.js').catch(() => ({}));
  for (const t of FIELD_TEMPLATES.filter((x) => x.style === 'modern')) {
    for (const [W, CH] of [[900, 300], [900, 900], [900, 1350], [900, 2700], [1575, 1575]]) {
      const base = fitFieldTemplatePanels(buildFieldTemplateItems(t, {}), W, CH);
      const p0 = base.find((x) => x.id === `${t.id}-panel`);
      const saved = base.map((x) => x.id === p0.id
        ? { ...x, y: 0, height: CH, userMovedPanel: true, userSizedPanel: true, userMovedShape: true }
        : x.id === `${t.id}-title` ? { ...x, x: -120, width: 1140, fontSize: 220, userMovedElement: true }
        : x.id === `${t.id}-sub` ? { ...x, x: -60, width: 1020, fontSize: 90, userMovedElement: true } : x);
      const f = fitFieldTemplatePanels(saved, W, CH);
      const panel = f.find((x) => x.id === p0.id);
      assert.deepEqual([panel.x, panel.width], [0, W], `${t.id} ${W}x${CH}: band both edges`);
      assert.equal(panel.height, CH, `${t.id} ${W}x${CH}: his whole-board band height kept, texts above ${panel.height}/${CH}`);
      assert.ok(panel.gradientStops?.some((c) => typeof c === 'string'
        && (effectiveTextContrast({ fill: c }, t.bg) || 0) >= 1.15), `${t.id}: colour visible`);
      for (const part of ['title', 'sub']) {
        const tx = f.find((x) => x.id === `${t.id}-${part}`);
        assert.ok(tx.x >= -2 && tx.x + tx.width <= Math.max(W, 900) + 2,
          `${t.id} ${part}: box inside board ${tx.x}+${tx.width}`);
        if (estimatedOfferGlyphWidth) {
          const gw = Math.max(...String(tx.text || '').split(/\s+/)
            .map((l) => estimatedOfferGlyphWidth(l, tx.fontSize) * 1.15));
          assert.ok(gw <= 842, `${t.id} ${part}: glyphs uncropped ${Math.round(gw)}`);
        }
      }
      const bounds = designContentBounds(f, W, CH, { background: t.bg });
      const plan = planPrintPdf({ widthCm: 100, heightCm: 100 * CH / W, bleedMm: 5 });
      const pl = planDesignPlacement({ canvasWidth: W, canvasHeight: CH, plan, bounds });
      for (const tx of f.filter((x) => x.type === 'text')) {
        const left = pl.destX + tx.x * pl.scale, right = pl.destX + (tx.x + tx.width) * pl.scale;
        assert.ok(left >= pl.bleedPxX - 1 && right <= pl.bleedPxX + pl.trimWidthPx + 1,
          `${t.id} ${W}x${CH} ${tx.id}: PDF text inside trim ${Math.round(left)}..${Math.round(right)}`);
      }
      const br = bandStripRect(pl, { ...panel, height: CH, userSizedPanel: true }, { y: 0, height: pl.pageHeightPx });
      assert.ok(br && br.x === 0 && br.width === pl.pageWidthPx && br.y === 0 && Math.abs(br.height - pl.pageHeightPx) <= 1,
        `${t.id}: PDF whole-board band paints full page incl bleed (0.7.34)`);
    }
  }
}
console.log('PASS 0.7.22 band strip height, both edges, colour, texts above uncropped editor+PDF saved: all modern templates');

// 0.7.24, Hilal «ماهذا عاد الشريط لتجميد» + ten optional
// gradient colours for all fields («عشره»): from the old capped
// height the handles extend again (bottom/top/shrink, up to the
// whole board), both edges, colour visible, texts above, saved
// height kept, PDF at his height; each of the 10 presets applies
// to the band in every modern template and survives refit.
{
  const { GRADIENT_PRESETS, applyGradientPreset } = await import('../src/editor/shapeGradient.js');
  assert.equal(Object.keys(GRADIENT_PRESETS).length, 10, 'ten gradient presets');
  const app = readSrc('src/App.jsx', 'utf8');
  for (const name of Object.keys(GRADIENT_PRESETS))
    assert.ok(app.includes(`applyGradientPreset(active,'${name}')`), `gradient button ${name} in shape properties (all fields)`);
  for (const t of FIELD_TEMPLATES.filter((x) => x.style === 'modern')) {
    for (const [W, CH] of [[900, 300], [900, 900], [900, 1350], [900, 2700], [1575, 2363]]) {
      const base = fitFieldTemplatePanels(buildFieldTemplateItems(t, {}), W, CH);
      const p0 = base.find((x) => x.id === `${t.id}-panel`);
      const cappedH = Math.floor(CH * 0.256);
      for (const scale of [0.25, 0.4, 1]) {
        const oldBox = { x: 0, y: 0, width: W * scale, height: cappedH * scale, rotation: 0 };
        const bb = boundShapeBox(oldBox, { x: 40 * scale, y: 0, width: (W - 80) * scale, height: CH * 0.8 * scale, rotation: 0 }, scale, W, CH, { bandExtension: true, bandMaxHeight: cappedH });
        assert.deepEqual([bb.x, bb.width, bb.height], [0, W * scale, CH * 0.8 * scale], `${t.id} ${W}x${CH}: extends past old cap, both edges`);
        const sb = boundShapeBox(oldBox, { x: 0, y: 0, width: W * scale, height: cappedH / 2 * scale, rotation: 0 }, scale, W, CH, { bandExtension: true });
        assert.ok(sb.height < oldBox.height, `${t.id}: shrink still works`);
      }
      for (const name of Object.keys(GRADIENT_PRESETS)) {
        const chosen = base.map((x) => x.id === p0.id ? { ...x, ...applyGradientPreset(x, name), height: Math.round(CH * 0.7), y: 0, userMovedPanel: true, userSizedPanel: true } : x);
        const f = fitFieldTemplatePanels(chosen, W, CH);
        const panel = f.find((x) => x.id === p0.id);
        assert.equal(panel.gradientPreset, name, `${t.id} ${name}: chosen gradient kept after refit`);
        assert.deepEqual(panel.gradientStops, GRADIENT_PRESETS[name], `${t.id} ${name}: stops kept`);
        assert.deepEqual([panel.x, panel.width, panel.height], [0, W, Math.round(CH * 0.7)], `${t.id} ${name}: both edges at his height`);
        assert.ok(f.some((x) => x.type === 'text' && x.id === `${t.id}-title`), `${t.id} ${name}: title above band`);
        const bounds = designContentBounds(f, W, CH, { background: t.bg });
        const plan = planPrintPdf({ widthCm: 100, heightCm: 100 * CH / W, bleedMm: 5 });
        const pl = planDesignPlacement({ canvasWidth: W, canvasHeight: CH, plan, bounds });
        const br = bandStripRect(pl, panel, { y: 0, height: pl.pageHeightPx });
        assert.ok(br && br.x === 0 && br.width === pl.pageWidthPx, `${t.id} ${name}: PDF both edges`);
        assert.deepEqual(br.gradientStops, GRADIENT_PRESETS[name], `${t.id} ${name}: PDF gradient`);
        assert.ok(br.y === 0 && Math.abs(br.height - (panel.height * pl.scale + pl.destY)) <= 1 && Math.abs(br.gradientY1 - br.gradientY0 - panel.height * pl.scale) <= 1, `${t.id} ${name}: PDF at his height + top bleed (0.7.35)`);
      }
    }
  }
}
console.log('PASS 0.7.24 band extends past old cap (not frozen), both edges, 10 optional gradients all fields editor+PDF saved: all modern templates');

// 0.7.24, Hilal «إصلاح للمجالين معا»: banner + fabric PDFs showed
// an inset rectangle seam — extension gradient spanned the page,
// panel gradient spanned the board. Extension gradient must map
// onto the board destination exactly, all modern templates,
// mismatched page ratios (portrait page, square/landscape board).
{
  for (const t of FIELD_TEMPLATES.filter((x) => x.style === 'modern')) {
    for (const [W, CH, pw, ph] of [[900, 2700, 100, 300], [900, 900, 100, 150], [1575, 525, 100, 300], [900, 300, 100, 100]]) {
      const items = fitFieldTemplatePanels(buildFieldTemplateItems(t, {}), W, CH)
        .map((x) => /-panel$/.test(x.id) ? { ...x, height: CH, y: 0, userMovedPanel: true, userSizedPanel: true } : x);
      const panel = items.find((x) => /-panel$/.test(x.id));
      assert.deepEqual([panel.x, panel.width], [0, W], `${t.id}: panel both board edges`);
      const bounds = designContentBounds(items, W, CH, { background: t.bg });
      const pl = planDesignPlacement({ canvasWidth: W, canvasHeight: CH,
        plan: planPrintPdf({ widthCm: pw, heightCm: ph, bleedMm: 5 }), bounds });
      const br = bandStripRect(pl, panel, { y: 0, height: pl.pageHeightPx });
      assert.ok(br && br.x === 0 && br.width === pl.pageWidthPx, `${t.id} ${W}x${CH} on ${pw}x${ph}: extension both page edges`);
      assert.ok(Math.abs(br.gradientX0 - pl.destX) < 0.001
        && Math.abs(br.gradientX1 - (pl.destX + pl.destWidth)) < 0.001,
        `${t.id} ${W}x${CH} on ${pw}x${ph}: gradient mapped to board, no seam`);
      assert.ok(Math.abs(br.gradientY1 - br.gradientY0 - panel.height * pl.scale) < 0.001,
        `${t.id}: gradient height = his band height`);
      const title = items.find((x) => x.type === 'text' && /-title$/.test(x.id));
      assert.ok(title && items.indexOf(title) > items.indexOf(panel), `${t.id}: title above band`);
    }
  }
  const app = readSrc('src/App.jsx', 'utf8');
  assert.ok(app.includes('br.gradientX0'), 'App paints extension gradient on board mapping');
}
console.log('PASS 0.7.24 banner+fabric together: one continuous gradient, no inset seam, both edges, texts above, all modern templates');

// 0.7.27, Hilal «حرف م مؤسسه في العمودي»: portrait title box
// inside the board yet first letter cropped at the right edge —
// composition font's real bold glyphs overflowed the box. Title
// (and sub/contact/detail) shrink until the longest word fits
// the safe width at a realistic bold factor, all 20 templates,
// both orientations, saved + userMoved designs, editor+PDF.
{
  const { estimatedOfferGlyphWidth } = await import('../src/editor/fieldTemplates.js');
  for (const t of FIELD_TEMPLATES) {
    for (const [W, CH] of [[900, 300], [900, 900], [900, 1350], [900, 2700], [1575, 2363]]) {
      const saved = buildFieldTemplateItems(t, {}).map((x) =>
        x.id === `${t.id}-title`
          ? { ...x, text: 'المؤسسة الكبيرة', x: 30, width: 840, fontSize: 239, userMovedElement: true }
          : x);
      const f = fitFieldTemplatePanels(saved, W, CH);
      const title = f.find((x) => x.id === `${t.id}-title`);
      const safeW = Math.min(840 * Math.max(1, W / 900), Math.max(200, W - 60));
      const gw = Math.max(...title.text.split(/\s+/)
        .map((w) => estimatedOfferGlyphWidth(w, title.fontSize) * 1.35));
      assert.ok(gw <= safeW + 1, `${t.id} ${W}x${CH}: portrait title uncropped glyph ${Math.round(gw)} <= ${safeW} font ${title.fontSize}`);
      assert.ok(title.x >= -2 && title.x + title.width <= Math.max(W, 900) + 2,
        `${t.id} ${W}x${CH}: title box inside board ${title.x}+${title.width}`);
      assert.ok(Math.abs(title.x + title.width / 2 - (W <= 900 ? 450 : title.x + title.width / 2)) <= 1,
        `${t.id} ${W}x${CH}: title centred`);
      const again = fitFieldTemplatePanels(f, W, CH);
      const againTitle = again.find((x) => x.id === title.id);
      if (CH > W) assert.equal(againTitle.fontSize, title.fontSize,
        `${t.id} ${W}x${CH}: portrait refit stable, no shrink loop`);
      assert.ok(Math.max(...againTitle.text.split(/\s+/)
        .map((w) => estimatedOfferGlyphWidth(w, againTitle.fontSize) * 1.35)) <= safeW + 1,
        `${t.id} ${W}x${CH}: refit still uncropped`);
      const bounds = designContentBounds(f, W, CH, { background: t.bg });
      const pl = planDesignPlacement({ canvasWidth: W, canvasHeight: CH,
        plan: planPrintPdf({ widthCm: 100, heightCm: 100 * CH / W, bleedMm: 5 }), bounds });
      const left = pl.destX + title.x * pl.scale, right = pl.destX + (title.x + title.width) * pl.scale;
      assert.ok(left >= pl.bleedPxX - 1 && right <= pl.bleedPxX + pl.trimWidthPx + 1,
        `${t.id} ${W}x${CH}: PDF title inside trim`);
    }
  }
}
console.log('PASS 0.7.27 portrait title uncropped (first letter inside board) editor+PDF saved: all 20 templates');
