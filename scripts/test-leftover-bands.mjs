// 0.7.47, Hilal «والكثير من الاشرطه الملونه باقي هذه ثلاثه
// صورتها لك عند اختيار قالب جديد في المحرر»: classic banner
// with one thin top band plus three tall orange rectangles
// (~122-243 wide x full board height). They escaped because
// coversBoard demanded >=55% of both axes, copy/shape ids
// without effectDefaults carried no fingerprint, a userShape
// stamp exempted a shape whole, and an inflated frame bar was
// preserved as a user resize. Fix in the templates themselves:
// one band only at the top, no side stars, every field /
// template / orientation; the user's own shapes stay.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FIELD_TEMPLATES, buildFieldTemplateItems, fieldTemplateCanvasHeight,
  fitFieldTemplatePanels, structuralPartOf } from '../src/editor/fieldTemplates.js';

assert.equal(JSON.parse(readFileSync('package.json', 'utf8')).version, '0.7.50');

let cells = 0;
for (const t of FIELD_TEMPLATES) {
  const H = fieldTemplateCanvasHeight(t);
  const base = buildFieldTemplateItems(t, {});
  for (const [W, CH] of [[900, H], [1575, Math.round(H * 1.75)], [900, H * 3], [1800, 600]]) {
    cells++;
    const tall = (id, x, w, extra = {}) => ({ id, type: 'shape', shapeKind: 'rectangle',
      x, y: 0, width: w, height: CH, fill: t.accent, stroke: t.accent,
      strokeWidth: 0, opacity: 1, ...extra });
    const junk = [
      tall('copy1700000000001', 0, Math.round(W * 0.27)),
      tall('shape1700000000002', Math.round(W * 0.72), Math.round(W * 0.135),
        { gradientStops: [0, t.accent, 1, t.gold], gradientPreset: 'custom' }),
      tall('shape1700000000003', Math.round(W * 0.12), Math.round(W * 0.26),
        { userShape: true }),
      { id: 'shape1700000000004', type: 'shape', shapeKind: 'rectangle',
        x: 0, y: Math.round(CH * 0.6), width: W, height: Math.round(CH * 0.3),
        fill: t.gold, stroke: t.gold, strokeWidth: 0 },
      { id: 'shape1700000000005', type: 'shape', shapeKind: 'star',
        x: 5, y: 5, width: 34, height: 34, fill: t.accent, stroke: t.accent,
        strokeWidth: 0 },
      tall(`${t.id}-panel2`, 0, Math.round(W * 0.2)),
    ];
    // Inflated canonical frame bars / rules return thin.
    const inflated = base.map((x) => {
      const part = structuralPartOf(x.id);
      if (part && part.startsWith('frame-'))
        return { ...x, x: 0, y: 0, width: Math.round(W * 0.27), height: CH,
          userMovedShape: true, userMovedElement: true };
      return x;
    });
    const mine = [
      { id: 'shape1700000000010', type: 'shape', shapeKind: 'rectangle',
        userShape: true, x: 350, y: 90, width: 200, height: 120,
        fill: t.gold, stroke: '#f5dfaa', strokeWidth: 2, opacity: 1 },
      { id: 'shape1700000000011', type: 'shape', shapeKind: 'rectangle',
        userShape: true, x: 40, y: 0, width: 160, height: CH,
        fill: '#123456', stroke: '#123456', strokeWidth: 0 },
      { id: 'shape1700000000012', type: 'shape', shapeKind: 'star',
        userShape: true, x: 60, y: 60, width: 50, height: 50, fill: '#123456' },
      { id: 'shape1700000000013', type: 'shape', shapeKind: 'rectangle',
        x: 40, y: 40, width: 80, height: 80, fill: '#123456' },
    ];
    const fixed = fitFieldTemplatePanels([...inflated, ...junk, ...mine], W, CH);
    for (const j of junk)
      assert.ok(!fixed.some((x) => x.id === j.id),
        `${t.id} ${W}x${CH}: leftover band ${j.id} removed`);
    for (const m of mine)
      assert.ok(fixed.some((x) => x.id === m.id),
        `${t.id} ${W}x${CH}: user shape ${m.id} preserved`);
    const panels = fixed.filter((x) => structuralPartOf(x.id) === 'panel');
    assert.equal(panels.length, 1, `${t.id} ${W}x${CH}: exactly one band`);
    assert.equal(panels[0].y, 0, `${t.id} ${W}x${CH}: band at the top`);
    assert.equal(panels[0].x, 0, `${t.id} ${W}x${CH}: band from left edge`);
    assert.equal(panels[0].width, W, `${t.id} ${W}x${CH}: band full width`);
    assert.ok(!fixed.some((x) => structuralPartOf(x.id)?.startsWith('star-')),
      `${t.id} ${W}x${CH}: no side stars`);
    // 0.7.49: one fixed square frame line + one editable title
    // line; no frame side bars.
    assert.equal(fixed.filter((x) => structuralPartOf(x.id) === 'frame-square').length, 1,
      `${t.id} ${W}x${CH}: one fixed square frame`);
    assert.equal(fixed.filter((x) => structuralPartOf(x.id) === 'title-rule').length, 1,
      `${t.id} ${W}x${CH}: one editable title line`);
    assert.ok(!fixed.some((x) => /^frame-(outer|inner)/.test(structuralPartOf(x.id) || '')),
      `${t.id} ${W}x${CH}: no frame side bars`);
    // No other template-coloured band-like rectangle remains.
    const extra = fixed.filter((x) => x.type === 'shape'
      && x.shapeKind === 'rectangle' && !structuralPartOf(x.id)
      && !mine.some((m) => m.id === x.id)
      && ((x.height >= CH * 0.55 && x.width >= W * 0.08)
        || (x.width >= W * 0.55 && x.height >= CH * 0.08)));
    assert.equal(extra.length, 0,
      `${t.id} ${W}x${CH}: no extra coloured bands (${extra.map((x) => x.id)})`);
    // Idempotent.
    const again = fitFieldTemplatePanels(fixed, W, CH);
    assert.equal(again.filter((x) => structuralPartOf(x.id) === 'panel').length, 1,
      `${t.id} ${W}x${CH}: one band after refit`);
  }
}
assert.equal(cells, 80, '0.7.47 leftover-bands matrix cells');

const cache = readFileSync(new URL('../src/editor/printStripCache.js', import.meta.url), 'utf8');
assert.match(cache, /v: 50,/, 'strip cache key v50');

console.log('PASS leftover bands: one top band only, no side stars, tall/wide template-coloured leftovers and inflated frame bars removed in all 20 templates x 4 sizes/orientations, user shapes preserved');
