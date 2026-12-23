// 0.7.48, Hilal «كل الأطراف عباره عن اشرطه ملونه وبعضها
// كأنها عصا»: the classic frame bars on every side and the
// rule sticks were still in the templates themselves. One
// top band only now — fresh builds carry no frame/rule/bar/
// dot/star structural strip, and saved designs drop every
// such remnant (canonical, foreign, renamed thin stick),
// all five fields, 20 templates, both orientations. A shape
// the user added himself stays.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FIELD_TEMPLATES, buildFieldTemplateItems, fieldTemplateCanvasHeight,
  fitFieldTemplatePanels, structuralPartOf } from '../src/editor/fieldTemplates.js';

assert.equal(JSON.parse(readFileSync('package.json', 'utf8')).version, '0.7.56');
const banned = (x) => {
  const part = structuralPartOf(x.id);
  return part && !['panel', 'pill', 'frame-square', 'title-rule'].includes(part);
};
let cells = 0;
for (const t of FIELD_TEMPLATES) {
  const H = fieldTemplateCanvasHeight(t);
  const fresh = buildFieldTemplateItems(t, {});
  assert.ok(!fresh.some(banned), `${t.id}: fresh template has no side bands/sticks`);
  assert.equal(fresh.filter((x) => x.id === `${t.id}-panel` && x.y === 0).length, 1,
    `${t.id}: exactly one top band fresh`);
  const junk = [
    ...['frame-outer-top', 'frame-outer-bottom', 'frame-outer-left', 'frame-outer-right',
      'frame-inner-top', 'frame-inner-bottom', 'frame-inner-left', 'frame-inner-right',
      'frame-outer', 'frame-inner', 'rule-top', 'rule-bottom', 'bar', 'dot',
      'star-tl', 'star-tr', 'star-bl', 'star-br'].map((part, i) => ({
      id: `${t.id}-${part}`, type: 'shape',
      shapeKind: part.startsWith('rule') ? 'line' : part.startsWith('star') ? 'star'
        : part === 'dot' ? 'ellipse' : 'rectangle',
      x: 20 + i, y: 20, width: part.endsWith('left') || part.endsWith('right') ? 5 : 300,
      height: part.endsWith('left') || part.endsWith('right') ? H : 5,
      fill: t.accent, stroke: t.accent, strokeWidth: 0 })),
    // Renamed thin sticks, template-coloured, no structural id.
    { id: 'shape1700000000010', type: 'shape', shapeKind: 'rectangle', x: 120, y: 0,
      width: 4, height: H, fill: t.accent, stroke: t.accent, strokeWidth: 0 },
    { id: 'copy1700000000011', type: 'shape', shapeKind: 'line', x: 0, y: H - 8,
      width: 700, height: 2, fill: t.gold, stroke: t.gold, strokeWidth: 0 },
  ];
  const mine = { id: 'shape-user-own', type: 'shape', shapeKind: 'rectangle',
    x: 40, y: 60, width: 80, height: 80, fill: '#123456', userShape: true };
  for (const [W, CH] of [[900, H], [1575, Math.round(H * 1.75)], [900, H * 3], [600, 900]]) {
    cells++;
    const fixed = fitFieldTemplatePanels([...fresh, ...junk, mine], W, CH);
    for (const j of junk)
      assert.ok(!fixed.some((x) => x.id === j.id),
        `${t.id} ${W}x${CH}: side band/stick ${j.id} removed`);
    assert.ok(!fixed.some(banned), `${t.id} ${W}x${CH}: no banned structural strip`);
    assert.equal(fixed.filter((x) => x.id === `${t.id}-panel`).length, 1,
      `${t.id} ${W}x${CH}: exactly one top band`);
    assert.equal(fixed.find((x) => x.id === `${t.id}-panel`).y, 0,
      `${t.id} ${W}x${CH}: band at top`);
    assert.ok(fixed.some((x) => x.id === mine.id), `${t.id} ${W}x${CH}: user shape preserved`);
    const again = fitFieldTemplatePanels(fixed, W, CH);
    assert.ok(!again.some(banned), `${t.id} ${W}x${CH}: refit stays clean`);
  }
}
assert.equal(cells, 80, '0.7.48 side-bands matrix cells');
const cache = readFileSync(new URL('../src/editor/printStripCache.js', import.meta.url), 'utf8');
assert.match(cache, /v: 56,/, 'strip cache key v56');
console.log('PASS side bands: one top band only, no frame bars/rules/bar/dot/stars in fresh or saved designs, all 20 templates x 4 sizes/orientations, user shapes preserved');
