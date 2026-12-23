// 0.7.43, Hilal «يوجد اكثر من شريط الوان في القالب» (classic
// banner at 175% covered by two orange bands): structural
// pieces escaped cleanup under variant/copy ids, foreign
// same-style templates left their own pieces, and duplicated
// pieces kept template fingerprints under copy<timestamp> ids.
// One canonical structural set per template, all fields,
// templates and orientations; the user's own shapes stay.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FIELD_TEMPLATES, buildFieldTemplateItems, fieldTemplateCanvasHeight,
  fitFieldTemplatePanels, structuralPartOf, contrastRatio } from '../src/editor/fieldTemplates.js';

assert.equal(JSON.parse(readFileSync('package.json', 'utf8')).version, '0.7.55');
assert.equal(structuralPartOf('field-banner-modern-gradient-panel'), 'panel');
assert.equal(structuralPartOf('copy123-panel'), 'panel');
assert.equal(structuralPartOf('field-banner-classic-frame-title'), null);
assert.equal(structuralPartOf('field-banner-classic-frame-frame-outer-top'), 'frame-outer-top');
assert.equal(structuralPartOf('shape123456'), null);

let cells = 0;
for (const t of FIELD_TEMPLATES) {
  const H = fieldTemplateCanvasHeight(t);
  const base = buildFieldTemplateItems(t, {});
  const otherSame = FIELD_TEMPLATES.find((x) => x.field === t.field && x.style === t.style && x.id !== t.id);
  const otherDiff = FIELD_TEMPLATES.find((x) => x.field === t.field && x.style !== t.style);
  const cover = (id, extra = {}) => ({ id, type: 'shape', shapeKind: 'rectangle',
    x: 0, y: 0, width: 900, height: H, fill: '#d97706', opacity: 1, ...extra });
  const junk = [
    cover(`${t.id}-panel-copy`),
    cover(`${otherDiff.id}-panel-2`),
    cover('copy123-panel'),
    cover('copy1700000000000', { bandMaxHeight: H, userMovedPanel: true,
      userSizedPanel: true, gradientPreset: 'custom',
      gradientStops: [0, '#b45309', 1, '#f59e0b'],
      effectDefaults: { fill: '#d97706', geometry: { x: 0, y: 0, width: 900, height: H } } }),
    { id: 'copy1700000000001', type: 'shape', shapeKind: 'rectangle', x: 350, y: 60,
      width: 200, height: 8, fill: '#d97706',
      effectDefaults: { fill: '#d97706', geometry: { x: 350, y: 60, width: 200, height: 8 } } },
    cover('shape1700000000002', { gradientPreset: 'amber',
      gradientStops: [0, '#b45309', 1, '#f59e0b'] }),
    cover(`${otherSame.id}-panel`),
    { id: `${otherSame.id}-frame-outer-top`, type: 'shape', shapeKind: 'rectangle',
      x: 22, y: 22, width: 856, height: 5, fill: '#92400e' },
    { id: `${otherSame.id}-star-tl`, type: 'shape', shapeKind: 'star',
      x: 5, y: 5, width: 34, height: 34, fill: '#92400e' },
    { id: `${otherSame.id}-rule-top`, type: 'shape', shapeKind: 'line',
      x: 300, y: 60, width: 300, height: 1, fill: '#92400e' },
    { id: `${t.id}-dot-copy`, type: 'shape', shapeKind: 'ellipse',
      x: 790, y: 24, width: 64, height: 64, fill: '#d97706' },
    { id: `${t.id}-pill-2`, type: 'shape', shapeKind: 'rectangle',
      x: 350, y: 200, width: 200, height: 44, fill: '#d97706' },
  ];
  const mine = [
    { id: 'shape-user-plain', type: 'shape', shapeKind: 'rectangle',
      x: 40, y: 40, width: 80, height: 80, fill: '#123456' },
    cover('shape-user-cover', { userShape: true, gradientPreset: 'amber',
      gradientStops: [0, '#b45309', 1, '#f59e0b'] }),
    { id: 'copy1700000000003', type: 'shape', shapeKind: 'rectangle',
      x: 60, y: 60, width: 90, height: 90, fill: '#123456' },
  ];
  for (const [W, CH] of [[900, H], [1575, Math.round(H * 1.75)], [900, H * 3], [1800, 600]]) {
    cells++;
    const fixed = fitFieldTemplatePanels([...base, ...junk, ...mine], W, CH);
    for (const j of junk)
      assert.ok(!fixed.some((x) => x.id === j.id),
        `${t.id} ${W}x${CH}: leftover ${j.id} removed`);
    for (const m of mine)
      assert.ok(fixed.some((x) => x.id === m.id),
        `${t.id} ${W}x${CH}: user shape ${m.id} preserved`);
    const parts = fixed.filter((x) => x.type === 'shape')
      .map((x) => structuralPartOf(x.id)).filter(Boolean);
    if (t.style === 'modern') {
      for (const part of ['panel', 'pill'])
        assert.equal(parts.filter((p) => p === part).length, 1,
          `${t.id} ${W}x${CH}: exactly one ${part}`);
      assert.ok(!parts.some((p) => /^(frame-(outer|inner)|star-|rule-(top|bottom))/.test(p) || ['bar','dot'].includes(p)),
        `${t.id} ${W}x${CH}: no side bands/sticks in modern (0.7.48)`);
      assert.equal(parts.filter((p) => p === 'frame-square').length, 1,
        `${t.id} ${W}x${CH}: one fixed square frame (0.7.49)`);
      assert.equal(parts.filter((p) => p === 'title-rule').length, 1,
        `${t.id} ${W}x${CH}: one anchored title line (0.7.52)`);
    } else {
      assert.equal(parts.filter((p) => /^frame-(outer|inner)/.test(p)).length, 0,
        `${t.id} ${W}x${CH}: no frame side bands (0.7.48)`);
      assert.equal(parts.filter((p) => p === 'frame-square').length, 1,
        `${t.id} ${W}x${CH}: one fixed square frame (0.7.49)`);
      assert.equal(parts.filter((p) => p === 'title-rule').length, 1,
        `${t.id} ${W}x${CH}: one anchored title line (0.7.52)`);
      assert.equal(parts.filter((p) => p.startsWith('star-')).length, 0,
        `${t.id} ${W}x${CH}: no side stars (0.7.47)`);
      assert.equal(parts.filter((p) => p === 'panel').length, 1,
        `${t.id} ${W}x${CH}: exactly one top band (0.7.47)`);
      assert.equal(parts.filter((p) => /^rule-(top|bottom)$/.test(p)).length, 0,
        `${t.id} ${W}x${CH}: no rule sticks (0.7.48)`);
      assert.ok(!parts.some((p) => ['bar', 'dot', 'pill'].includes(p)),
        `${t.id} ${W}x${CH}: no modern bar/dot/pill in classic`);
      const title = fixed.find((x) => x.id === `${t.id}-title`);
      assert.ok(contrastRatio(title.fill, t.bg) >= 4.5,
        `${t.id} ${W}x${CH}: title visible`);
    }
  }
}
assert.equal(cells, 80, '0.7.43 multiple-bands matrix cells');

// Source prevention: structural pieces cannot be duplicated,
// and a shape the user adds is stamped as his own.
const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
assert.match(app, /structuralPartOf\(active\.id\)/, 'duplicate guard for template pieces');
assert.match(app, /userShape:true/, 'user shape stamp');
const cache = readFileSync(new URL('../src/editor/printStripCache.js', import.meta.url), 'utf8');
assert.match(cache, /v: 55,/, 'strip cache key v55');

console.log('PASS multiple bands: one canonical structural set in all 20 templates x 4 sizes/orientations, variant/copy/foreign/fingerprinted bands removed, user shapes preserved');
