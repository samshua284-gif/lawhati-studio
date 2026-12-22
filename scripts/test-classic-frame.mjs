// 0.7.0, Hilal 2026-12-22: «الكلاسيكي في الاقمشه مقاس ١٠٠» —
// classic fabric PDF at size 100: double frame broken with side
// gaps/offset segments mid-height, title pale lavender on cream.
// All 10 classic field templates: frame = filled bars continuous
// corner-to-corner anchored to the base design, stars on the bar
// corners, title contrast >=4.5:1, saved stroked-rectangle frames
// and pale titles repaired on load, PDF placement keeps the whole
// frame inside the trim at every size/orientation.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FIELD_TEMPLATES, buildFieldTemplateItems, fieldTemplateCanvasHeight,
  fitFieldTemplatePanels, classicFrameBars, contrastRatio } from '../src/editor/fieldTemplates.js';
import { designContentBounds, planDesignPlacement, editorPointToPdf } from '../src/editor/printRender.js';
import { planPrintPdf } from '../src/editor/printPdf.js';

assert.equal(JSON.parse(readFileSync('package.json', 'utf8')).version, '0.7.44');
const classics = FIELD_TEMPLATES.filter((t) => t.style === 'classic');
assert.equal(classics.length, 10, '10 classic field templates');

for (const t of classics) {
  const H = fieldTemplateCanvasHeight(t);
  const m = H >= 600 ? 42 : 22;
  const items = buildFieldTemplateItems(t, {});
  const bars = items.filter((x) => /-frame-(outer|inner)-(top|bottom|left|right)$/.test(x.id));
  assert.equal(bars.length, 8, `${t.id}: 8 filled frame bars`);
  assert.ok(!items.some((x) => /-frame-(outer|inner)$/.test(x.id)),
    `${t.id}: no stroked-rectangle frame remains`);
  // Continuity: each ring's side bars span the full ring height,
  // top/bottom span the full ring width, corners overlap (filled).
  for (const [ring, inset, thick] of [['outer', 0, 5], ['inner', 16, 2]]) {
    const g = (side) => bars.find((x) => x.id === `${t.id}-frame-${ring}-${side}`);
    const x = m + inset, y = m + inset, w = 900 - 2 * (m + inset), h = H - 2 * (m + inset);
    assert.deepEqual([g('top').x, g('top').y, g('top').width, g('top').height], [x, y, w, thick], `${t.id} ${ring} top`);
    assert.deepEqual([g('bottom').x, g('bottom').y, g('bottom').width, g('bottom').height], [x, y + h - thick, w, thick], `${t.id} ${ring} bottom`);
    assert.deepEqual([g('left').x, g('left').y, g('left').width, g('left').height], [x, y, thick, h], `${t.id} ${ring} left continuous`);
    assert.deepEqual([g('right').x, g('right').y, g('right').width, g('right').height], [x + w - thick, y, thick, h], `${t.id} ${ring} right continuous`);
    for (const side of ['top', 'bottom', 'left', 'right']) {
      assert.equal(g(side).fill, ring === 'outer' ? t.gold : t.accent, `${t.id} ${ring} ${side} filled`);
      assert.equal(g(side).strokeWidth, 0, `${t.id} ${ring} ${side} not stroked`);
    }
  }
  // Stars exactly on the outer bar corners.
  for (const [part, cx, cy] of [['star-tl', m, m], ['star-tr', 900 - m, m],
      ['star-bl', m, H - m], ['star-br', 900 - m, H - m]]) {
    const star = items.find((x) => x.id === `${t.id}-${part}`);
    assert.deepEqual([star.x + 17, star.y + 17], [cx, cy], `${t.id}: ${part} on frame corner`);
  }
  // Title contrast strong on the classic background.
  const title = items.find((x) => x.id === `${t.id}-title`);
  assert.ok(contrastRatio(title.fill, t.bg) >= 4.5,
    `${t.id}: title contrast ${contrastRatio(title.fill, t.bg)?.toFixed(2)} >= 4.5`);
  // Grown canvas (Hilal at 175%): frame AND content scale/centre
  // together; identity at base size; shrink back restores base.
  const baseFit = fitFieldTemplatePanels(items, 900, H);
  assert.equal(fitFieldTemplatePanels(baseFit, 900, H), baseFit, `${t.id}: base fit centred idempotent (0.7.7)`);
  for (const grow of [1.25, 1.5, 1.75, 2]) {
    const W = Math.round(900 * grow), CH = Math.round(H * grow);
    const f = fitFieldTemplatePanels(items, W, CH);
    for (const bar of classicFrameBars(t, W, CH)) {
      const got = f.find((x) => x.id === `${t.id}-${bar.part}`);
      assert.deepEqual([got.x, got.y, got.width, got.height],
        [bar.x, bar.y, bar.width, bar.height], `${t.id} grow ${grow}: ${bar.part} follows frame`);
    }
    const fTitle = f.find((x) => x.id === `${t.id}-title`);
    assert.ok(Math.abs(fTitle.x + fTitle.width / 2 - W / 2) <= 1,
      `${t.id} grow ${grow}: title centred in frame (${fTitle.x + fTitle.width / 2} vs ${W / 2})`);
    assert.ok(Math.abs(fTitle.fontSize - title.fontSize * grow) <= 1,
      `${t.id} grow ${grow}: title font scaled (${fTitle.fontSize})`);
    for (const part of ['sub', 'offer', 'rule-top', 'rule-bottom']) {
      const c = f.find((x) => x.id === `${t.id}-${part}`);
      assert.ok(Math.abs(c.x + c.width / 2 - W / 2) <= 1, `${t.id} grow ${grow}: ${part} centred`);
    }
    const star = f.find((x) => x.id === `${t.id}-star-tr`);
    assert.ok(Math.abs(star.x + star.width / 2 - (900 - m) * grow) <= 1, `${t.id} grow ${grow}: star on grown corner`);
    // Reversible: back to 100% restores base geometry/font.
    const back = fitFieldTemplatePanels(f, 900, H);
    const bTitle = back.find((x) => x.id === `${t.id}-title`);
    const baseTitle = baseFit.find((x) => x.id === `${t.id}-title`);
    assert.ok(Math.abs(bTitle.x - baseTitle.x) <= 12 && Math.abs(bTitle.width - baseTitle.width) <= 24
      && Math.abs(bTitle.fontSize - baseTitle.fontSize) <= 6,
      `${t.id} grow ${grow}: shrink restores centred base title (0.7.7)`);
    assert.ok(Math.abs(bTitle.y - baseTitle.y) <= 45, `${t.id} grow ${grow}: shrink title y near base`);
    // User edit at grown width is kept, not reverted by refit.
    const edited = f.map((x) => x.id === `${t.id}-title` ? { ...x, x: x.x + 40 } : x);
    const refit = fitFieldTemplatePanels(edited, W, CH);
    assert.equal(refit.find((x) => x.id === `${t.id}-title`).x, fTitle.x + 40,
      `${t.id} grow ${grow}: user title move kept`);
  }
  // Saved design repair: old stroked rings + pale title (Hilal's
  // exact screenshot state) become filled bars + gold title.
  const saved = items
    .filter((x) => !/-frame-(outer|inner)-/.test(x.id))
    .concat([
      { id: `${t.id}-frame-outer`, type: 'shape', shapeKind: 'rectangle', x: m, y: m,
        width: 700, height: H - 2 * m, fill: 'transparent', stroke: t.gold, strokeWidth: 5 },
      { id: `${t.id}-frame-inner`, type: 'shape', shapeKind: 'rectangle', x: m + 16, y: m + 16,
        width: 668, height: H - 2 * m - 32, fill: 'transparent', stroke: t.accent, strokeWidth: 2 },
    ])
    .map((x) => x.id === `${t.id}-title`
      ? { ...x, fill: '#c5cbe8', textDefaults: { ...(x.textDefaults || {}), fill: '#c5cbe8' } } : x);
  const repaired = fitFieldTemplatePanels(saved, 1575, Math.round(H * 1.75));
  assert.equal(repaired.filter((x) => /-frame-(outer|inner)-(top|bottom|left|right)$/.test(x.id)).length, 8,
    `${t.id}: saved rings expanded to 8 bars`);
  assert.ok(!repaired.some((x) => /-frame-(outer|inner)$/.test(x.id)), `${t.id}: no stroked ring left`);
  const rTitle = repaired.find((x) => x.id === `${t.id}-title`);
  if (contrastRatio('#c5cbe8', t.bg) < 3) {
    assert.equal(rTitle.fill, t.gold, `${t.id}: pale title repaired to gold`);
    assert.equal(rTitle.textDefaults.fill, t.gold, `${t.id}: reset baseline repaired too`);
  }
  assert.ok(contrastRatio(rTitle.fill, t.bg) >= 4.5, `${t.id}: repaired title contrast`);
  // A deliberate readable title colour is never overridden.
  const deliberate = items.map((x) => x.id === `${t.id}-title`
    ? { ...x, fill: contrastRatio('#7c2d12', t.bg) >= 4.5 ? '#7c2d12' : '#fef3c7' } : x);
  assert.equal(fitFieldTemplatePanels(deliberate, 900, H)
    .find((x) => x.id === `${t.id}-title`).fill,
    deliberate.find((x) => x.id === `${t.id}-title`).fill,
    `${t.id}: readable deliberate title colour untouched (0.7.7 centring may move it)`);
  // PDF: whole frame inside trim, centred, every size/orientation.
  const bounds = designContentBounds(items, 900, H, { background: t.bg });
  // Grown 175% PDF: content centre lands at trim centre.
  {
    const W = 1575, CH = Math.round(H * 1.75);
    const grown = fitFieldTemplatePanels(items, W, CH);
    const gb = designContentBounds(grown, W, CH, { background: t.bg });
    const plan = planPrintPdf({ widthCm: 100, heightCm: 100, bleedMm: 0 });
    const pl = planDesignPlacement({ canvasWidth: W, canvasHeight: CH, plan, bounds: gb });
    const gt = grown.find((x) => x.id === `${t.id}-title`);
    const centre = editorPointToPdf(pl, gt.x + gt.width / 2, gt.y);
    assert.ok(Math.abs(centre.x - pl.trimWidthPx / 2) < 2,
      `${t.id}: grown PDF title centred (${centre.x} vs ${pl.trimWidthPx / 2})`);
  }
  for (const [wCm, hCm] of [[100, 100], [300, 100], [100, 300], [21, 29.7], [29.7, 21], [10, 10]]) {
    const plan = planPrintPdf({ widthCm: wCm, heightCm: hCm, bleedMm: 0 });
    const pl = planDesignPlacement({ canvasWidth: 900, canvasHeight: H, plan, bounds });
    for (const bar of classicFrameBars(t)) {
      const a = editorPointToPdf(pl, bar.x, bar.y);
      const b = editorPointToPdf(pl, bar.x + bar.width, bar.y + bar.height);
      assert.ok(a.x >= -0.01 && b.x <= pl.trimWidthPx + 0.01 && a.y >= -0.01 && b.y <= pl.trimHeightPx + 0.01,
        `${t.id} ${wCm}x${hCm}: ${bar.part} inside trim`);
    }
  }
}

// Hilal's exact case: classic fabric ornate, 100x100.
{
  const t = FIELD_TEMPLATES.find((x) => x.id === 'field-fabric-classic-ornate');
  const items = buildFieldTemplateItems(t, {});
  const left = items.find((x) => x.id.endsWith('-frame-outer-left'));
  const right = items.find((x) => x.id.endsWith('-frame-outer-right'));
  assert.deepEqual([left.x, left.y, left.height], [42, 42, 816], 'fabric classic left side continuous 42..858');
  assert.deepEqual([right.x, right.y, right.height], [853, 42, 816], 'fabric classic right side continuous 42..858');
  assert.ok(contrastRatio(items.find((x) => x.id.endsWith('-title')).fill, t.bg) >= 6,
    'fabric classic title strong brown on cream');
}

// 0.7.2, Hilal's exact saved design: classic frame repaired but
// title still pale lavender in PDF — a hybrid design whose texts
// carry another template's ids/colours (modern-gradient title
// #e0e7ff, sans font). Repair must not depend on the title id or
// on a plain #rrggbb fill.
{
  const t = FIELD_TEMPLATES.find((x) => x.id === 'field-fabric-classic-ornate');
  const classic = buildFieldTemplateItems(t, {});
  const frameOnly = classic.filter((x) => x.type === 'shape');
  const hybridTitle = { id: 'field-fabric-modern-gradient-title', type: 'text',
    text: 'عنوان', x: 90, y: 270, width: 720, fontSize: 92,
    fontFamily: 'Alexandria', align: 'center', bold: true, fill: '#e0e7ff',
    textDefaults: { text: 'عنوان', fill: '#e0e7ff', fontSize: 92 } };
  const sub = { id: 'field-fabric-modern-gradient-sub', type: 'text', text: 'وصف',
    x: 110, y: 394, width: 680, fontSize: 36, fill: '#333333' };
  for (const variant of [
    {},
    { fill: 'rgb(224,231,255)' },
    { fill: 'rgba(124,74,33,0.25)' },
    { fill: '#7c4a21', opacity: 0.2 },
    { fill: '#7c4a21', gradientStops: [0, '#7c4a21', 1, '#e0e7ff'] },
    { fill: 'hsl(226,100%,94%)' },
    { fill: '#eef' },
    { fill: 'lavender' },
    { id: 'brand' },
    { id: 'txt123456' },
  ]) {
    const design = [...frameOnly, { ...hybridTitle, ...variant }, sub];
    const fixed = fitFieldTemplatePanels(design, 900, 900);
    const title = fixed.filter((x) => x.type === 'text').reduce((a,b)=>b.fontSize>a.fontSize?b:a);
    assert.equal(title.fill, t.gold, `hybrid pale title repaired (${JSON.stringify(variant)})`);
    assert.ok(contrastRatio(title.fill, t.bg) >= 4.5, 'hybrid title contrast >=4.5');
    assert.equal(title.opacity, 1, 'hybrid title opacity restored');
    assert.equal(title.gradientStops, undefined, 'hybrid title gradient cleared');
    assert.equal(title.textDefaults.fill, t.gold, 'hybrid reset baseline repaired');
    assert.equal(fixed.find((x) => x.id === sub.id).fill, '#333333', 'sub untouched');
  }
  // Deliberate readable hybrid title colour is never overridden.
  const deliberate = [...frameOnly, { ...hybridTitle, fill: '#7c2d12' }, sub];
  assert.equal(fitFieldTemplatePanels(deliberate, 900, 900)
    .find((x) => x.id === hybridTitle.id).fill, '#7c2d12',
    'deliberate readable hybrid title colour untouched (0.7.7 centring may move it)');
  // No classic frame: a pale modern title is left alone.
  const modern = FIELD_TEMPLATES.find((x) => x.id === 'field-fabric-modern-gradient');
  const modernItems = buildFieldTemplateItems(modern, {});
  assert.equal(fitFieldTemplatePanels(modernItems, 900, 900)
    .find((x) => x.id.endsWith('-title')).fill,
    modernItems.find((x) => x.id.endsWith('-title')).fill,
    'modern pale title without classic frame untouched');
}

// 0.7.39, Hilal «كلاسيكي قديم للبنر المربع الداخلي لايتوسع»:
// banner classic at 200% (board 1800x600) — inner frame and
// writing stayed at base 900x300 geometry in the top of the
// grown board because saved userMoved flags (commit marks any
// geometry change, including auto-fit) froze frame bars, stars
// and classic texts. All 10 classic templates, both
// orientations, grown/portrait/compressed boards: a frozen-flag
// design now expands exactly like an unflagged one, flags are
// stripped from structural decoration, and a deliberate title
// move is preserved proportionally (same board same place,
// shrink back restores his relative place).
{
  let cells = 0;
  for (const t of classics) {
    const H = fieldTemplateCanvasHeight(t);
    const base = buildFieldTemplateItems(t, {});
    const frozen = base.map((x) => ({ ...x, userMovedElement: true,
      ...(x.type === 'shape' ? { userMovedShape: true } : {}) }));
    for (const [W, CH] of [[900, H], [1800, H * 2], [1575, Math.round(H * 1.75)],
        [900, H * 3], [900, Math.max(150, Math.round(H / 2))], [1350, H], [1800, 600]]) {
      cells++;
      const plain = fitFieldTemplatePanels(base, W, CH);
      const fixed = fitFieldTemplatePanels(frozen, W, CH);
      for (const bar of classicFrameBars(t, W, CH)) {
        const got = fixed.find((x) => x.id === `${t.id}-${bar.part}`);
        assert.deepEqual([got.x, got.y, got.width, got.height],
          [bar.x, bar.y, bar.width, bar.height],
          `${t.id} ${W}x${CH}: frozen ${bar.part} expands with board`);
        assert.equal(got.userMovedShape, undefined,
          `${t.id} ${W}x${CH}: ${bar.part} flag stripped`);
      }
      for (const x of plain) {
        const y = fixed.find((z) => z.id === x.id);
        for (const k of ['x', 'y', 'width', 'height', 'fontSize'])
          if (x[k] !== undefined)
            assert.ok(Math.abs((x[k] || 0) - (y[k] || 0)) <= 1,
              `${t.id} ${W}x${CH}: frozen ${x.id} ${k} ${y[k]} == plain ${x[k]}`);
      }
    }
  }
  assert.equal(cells, 70, '0.7.39 classic frozen-frame matrix cells');
  const t = FIELD_TEMPLATES.find((x) => x.id === 'field-banner-classic-frame');
  const grown = fitFieldTemplatePanels(buildFieldTemplateItems(t, {}), 1800, 600);
  const moved = grown.map((x) => x.id.endsWith('-title')
    ? { ...x, x: x.x + 40, userMovedElement: true } : x);
  assert.equal(fitFieldTemplatePanels(moved, 1800, 600)
    .find((x) => x.id.endsWith('-title')).x,
    grown.find((x) => x.id.endsWith('-title')).x + 40,
    'deliberate classic title move kept at same board');
  assert.ok(Math.abs(fitFieldTemplatePanels(moved, 900, 300)
    .find((x) => x.id.endsWith('-title')).x - 110) <= 2,
    'deliberate classic title move preserved proportionally on shrink');
}

// 0.7.40, Hilal «القالب اكتشفت ان داخله شريط شفاف» (classic
// banner at 275%, board covered yellow, title invisible): a
// transparent band hiding inside a classic template. Classic
// templates carry no panel/bar/dot/pill and modern templates
// carry no classic frame/star/rule — own-id, foreign-id and
// copied *-panel leftovers all drop on fit (load/open/save/
// print), every field/template/orientation; user shapes stay.
{
  let cells = 0;
  for (const t of FIELD_TEMPLATES) {
    const H = fieldTemplateCanvasHeight(t);
    const base = buildFieldTemplateItems(t, {});
    const other = FIELD_TEMPLATES.find((x) => x.field === t.field && x.style !== t.style);
    const junk = t.style === 'classic'
      ? [
        { id: `${t.id}-panel`, type: 'shape', shapeKind: 'rectangle', x: 0, y: 0, width: 900, height: H, fill: '#f59e0b', opacity: 1, userMovedPanel: true, userSizedPanel: true },
        { id: `${other.id}-panel`, type: 'shape', shapeKind: 'rectangle', x: 0, y: 0, width: 900, height: H, fill: '#f59e0b', opacity: 1 },
        { id: `${other.id}-bar`, type: 'shape', shapeKind: 'rectangle', x: 350, y: 60, width: 200, height: 8, fill: '#f59e0b' },
        { id: `${other.id}-dot`, type: 'shape', shapeKind: 'ellipse', x: 790, y: 24, width: 64, height: 64, fill: '#f59e0b' },
        { id: `${other.id}-pill`, type: 'shape', shapeKind: 'rectangle', x: 350, y: 200, width: 200, height: 44, fill: '#f59e0b' },
        { id: 'copy123-panel', type: 'shape', shapeKind: 'rectangle', x: 0, y: 0, width: 900, height: H, fill: '#f59e0b', opacity: 1 },
      ]
      : [
        { id: `${other.id}-frame-outer-top`, type: 'shape', shapeKind: 'rectangle', x: 22, y: 22, width: 856, height: 5, fill: '#92400e' },
        { id: `${other.id}-star-tl`, type: 'shape', shapeKind: 'star', x: 5, y: 5, width: 34, height: 34, fill: '#92400e' },
        { id: `${other.id}-rule-top`, type: 'shape', shapeKind: 'line', x: 300, y: 60, width: 300, height: 1, fill: '#92400e' },
      ];
    const userShape = { id: 'shape-user-1', type: 'shape', shapeKind: 'rectangle', x: 40, y: 40, width: 80, height: 80, fill: '#123456' };
    for (const [W, CH] of [[900, H], [2475, Math.round(H * 2.75)], [900, H * 3], [1800, 600]]) {
      cells++;
      const fixed = fitFieldTemplatePanels([...base, ...junk, userShape], W, CH);
      if (t.style === 'classic') {
        assert.ok(!fixed.some((x) => x.type === 'shape' && /-(panel|bar|dot|pill)$/.test(x.id)),
          `${t.id} ${W}x${CH}: no transparent band/bar/dot/pill inside classic`);
        assert.equal(fixed.filter((x) => /-frame-(outer|inner)-(top|bottom|left|right)$/.test(x.id)).length, 8,
          `${t.id} ${W}x${CH}: classic frame intact`);
        const title = fixed.find((x) => x.id === `${t.id}-title`);
        assert.ok(contrastRatio(title.fill, t.bg) >= 4.5,
          `${t.id} ${W}x${CH}: title visible on classic background`);
      } else {
        assert.ok(!fixed.some((x) => /-(frame-|star-|rule-)/.test(x.id)),
          `${t.id} ${W}x${CH}: no classic frame/star/rule inside modern`);
        assert.ok(fixed.some((x) => x.id === `${t.id}-panel`),
          `${t.id} ${W}x${CH}: modern band kept`);
      }
      assert.ok(fixed.some((x) => x.id === 'shape-user-1'),
        `${t.id} ${W}x${CH}: user shape preserved`);
    }
  }
  assert.equal(cells, 80, '0.7.40 hidden-band matrix cells');
}

// Strip cache key bumped: broken-frame strips never reused.
const cache = readFileSync(new URL('../src/editor/printStripCache.js', import.meta.url), 'utf8');
assert.match(cache, /v: 42,/, 'strip cache key v42');

console.log('PASS classic frame: 10 classic templates, 8 filled continuous bars, content scales/centres with grown frame, stars on corners, title contrast >=4.5, saved stroked rings + pale title repaired, deliberate readable colour untouched, PDF frame inside trim all sizes/orientations, cache v5');
