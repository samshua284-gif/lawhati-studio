// 0.7.47, Hilal «اجعلي شريط واحد فقط في الأعلى الإصلاح في
// القالب لكل المجالات وايضا احذفي النجوم الجانبيه»: every field
// template (5 fields x modern/classic x both layouts) carries
// exactly ONE band and it sits at the top, and no side/corner
// stars — fresh builds and saved designs alike, both
// orientations and grown frames. A star/band shape the user
// added himself stays; deleting the template band after the
// migration stamp is honoured.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FIELD_TEMPLATES, buildFieldTemplateItems, fieldTemplateCanvasHeight,
  fitFieldTemplatePanels, structuralPartOf } from '../src/editor/fieldTemplates.js';

assert.equal(JSON.parse(readFileSync('package.json', 'utf8')).version, '0.7.56');
assert.equal(FIELD_TEMPLATES.length, 20, '20 field templates');
assert.equal(new Set(FIELD_TEMPLATES.map((t) => t.field)).size, 5, '5 fields');

let cells = 0;
for (const t of FIELD_TEMPLATES) {
  const H = fieldTemplateCanvasHeight(t);
  const fresh = buildFieldTemplateItems(t, {});
  const panels = fresh.filter((x) => structuralPartOf(x.id) === 'panel');
  assert.equal(panels.length, 1, `${t.id}: exactly one band fresh`);
  assert.equal(panels[0].y, 0, `${t.id}: band at the top fresh`);
  assert.equal(panels[0].x, 0, `${t.id}: band from left edge fresh`);
  assert.equal(panels[0].width, 900, `${t.id}: band full width fresh`);
  assert.ok(!fresh.some((x) => structuralPartOf(x.id)?.startsWith('star-')),
    `${t.id}: no side stars fresh`);
  assert.ok(!fresh.some((x) => x.shapeKind === 'star'),
    `${t.id}: no star shapes fresh`);

  for (const [W, CH] of [[900, H], [1575, Math.round(H * 1.75)], [900, H * 3], [1800, 600], [900, 2700]]) {
    cells++;
    // Saved pre-0.7.47 design: bottom band (modern layout 1),
    // no band (classic), four corner stars, no stamp.
    const old = fresh
      .filter((x) => structuralPartOf(x.id) !== 'panel')
      .map(({ topBandV, ...x }) => x);
    if (t.style === 'modern')
      old.unshift({ id: `${t.id}-panel`, type: 'shape', shapeKind: 'rectangle',
        x: 0, y: H * 0.84, width: 900, height: H * 0.16,
        fill: t.accent, stroke: t.accent, gradientStops: [0, t.accent, 1, t.gold],
        gradientPreset: 'custom', gradientDirection: 'horizontal', bandMaxHeight: H });
    for (const part of ['star-tl', 'star-tr', 'star-bl', 'star-br'])
      old.push({ id: `${t.id}-${part}`, type: 'shape', shapeKind: 'star',
        x: 5, y: 5, width: 34, height: 34, fill: t.accent, stroke: t.accent });
    const mine = [
      { id: 'shape-user-star', type: 'shape', shapeKind: 'star', userShape: true,
        x: 60, y: 60, width: 50, height: 50, fill: '#123456' },
      { id: 'shape-user-band', type: 'shape', shapeKind: 'rectangle', userShape: true,
        x: 40, y: CH - 60, width: 300, height: 30, fill: '#123456' },
    ];
    const fixed = fitFieldTemplatePanels([...old, ...mine], W, CH);
    const fp = fixed.filter((x) => structuralPartOf(x.id) === 'panel');
    assert.equal(fp.length, 1, `${t.id} ${W}x${CH}: exactly one band saved`);
    assert.equal(fp[0].y, 0, `${t.id} ${W}x${CH}: band at the top saved`);
    assert.equal(fp[0].x, 0, `${t.id} ${W}x${CH}: band left edge saved`);
    assert.equal(fp[0].width, W, `${t.id} ${W}x${CH}: band full width saved`);
    assert.ok(!fixed.some((x) => structuralPartOf(x.id)?.startsWith('star-')),
      `${t.id} ${W}x${CH}: side stars deleted saved`);
    for (const m of mine)
      assert.ok(fixed.some((x) => x.id === m.id),
        `${t.id} ${W}x${CH}: user shape ${m.id} preserved`);
    // Idempotent: fitting the fitted design changes no band/star state.
    const again = fitFieldTemplatePanels(fixed, W, CH);
    assert.equal(again.filter((x) => structuralPartOf(x.id) === 'panel').length, 1,
      `${t.id} ${W}x${CH}: one band after refit`);
    assert.equal(again.find((x) => structuralPartOf(x.id) === 'panel').y, 0,
      `${t.id} ${W}x${CH}: band stays top after refit`);
    // Deliberate deletion after the stamp is honoured.
    const deleted = fitFieldTemplatePanels(
      fixed.filter((x) => structuralPartOf(x.id) !== 'panel'), W, CH);
    assert.equal(deleted.filter((x) => structuralPartOf(x.id) === 'panel').length, 0,
      `${t.id} ${W}x${CH}: deleted band not resurrected`);
  }
}
assert.equal(cells, 100, '0.7.47 top-band matrix cells');

const cache = readFileSync(new URL('../src/editor/printStripCache.js', import.meta.url), 'utf8');
assert.match(cache, /v: 56,/, 'strip cache key v56');

console.log('PASS top band: one top band only and no side stars in all 20 field templates x 5 sizes/orientations, fresh + saved, user shapes preserved, deletion honoured');
