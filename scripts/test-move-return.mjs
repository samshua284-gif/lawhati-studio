// 0.7.53, Hilal «في هذا القالب العناصر تتحرك وترجع مكانها
// ويوجد خلل في تحريك العناصر والخط تحت دعوه كالشريط
// الملون» (paper classic invitation, after 0.7.52).
// All solutions at once, all five fields, all 20 field
// templates, both orientations: a deliberately moved
// element stays exactly where he put it through refit
// (no soft re-stack, spacing push, glyph shrink, pill
// recentring or line-height clearance returns it); a
// clustered/inverted saved stack repairs once into
// canonical order, then moves stay; the title line is
// thin, editable, anchored, and sits under the title
// ink with a clear gap — never detached like a band.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  FIELD_TEMPLATES, buildFieldTemplateItems,
  fitFieldTemplatePanels, fieldTemplateCanvasHeight,
  titleInkBottom,
} from '../src/editor/fieldTemplates.js';

assert.equal(JSON.parse(readFileSync('package.json', 'utf8')).version, '0.7.56');

let cells = 0;
for (const t of FIELD_TEMPLATES) {
  const H = fieldTemplateCanvasHeight(t);
  for (const [W, CH] of [[900, H], [900, H * 2], [1800, H * 2],
      [900, Math.max(300, Math.round(810000 / H))]]) {
    const fit = fitFieldTemplatePanels(
      buildFieldTemplateItems(t, { phone: '123' }), W, CH);
    // Exactly one thin editable title line, under the ink.
    const rules = fit.filter((x) => x.id === `${t.id}-title-rule`);
    assert.equal(rules.length, 1, `${t.id} ${W}x${CH}: one title line`);
    const rule = rules[0], title = fit.find((x) => x.id === `${t.id}-title`);
    assert.ok(rule.height <= 2 && rule.width <= W * 0.55,
      `${t.id} ${W}x${CH}: line thin, not a band`);
    assert.ok(!rule.fixed && !rule.locked,
      `${t.id} ${W}x${CH}: line editable`);
    assert.ok(rule.y > titleInkBottom(title) + 7,
      `${t.id} ${W}x${CH}: line separated below title ink`);
    assert.ok(rule.y < titleInkBottom(title)
        + Math.max(90, title.fontSize * 0.75),
      `${t.id} ${W}x${CH}: line not detached like a band`);
    for (const part of ['title', 'sub', 'offer', 'contact', 'detail', 'title-rule']) {
      const b = fit.find((x) => x.id === `${t.id}-${part}`);
      if (!b) continue;
      cells++;
      const dx = b.x + b.width + 35 <= Math.max(W, 900) && b.x + 35 >= 0
        ? 35 : (b.x >= 35 ? -35 : 0);
      const moved = fit.map((x) => x.id === b.id
        ? { ...x, x: x.x + dx, y: x.y + 55,
            userMovedElement: true, userMovedShape: true } : x);
      const a = fitFieldTemplatePanels(moved, W, CH)
        .find((x) => x.id === b.id);
      assert.equal(a.x, b.x + dx,
        `${t.id} ${W}x${CH} ${part}: moved x stays`);
      assert.equal(a.y, b.y + 55,
        `${t.id} ${W}x${CH} ${part}: moved y stays`);
      // Refit again: still stays (no second-commit return).
      const again = fitFieldTemplatePanels(
        fitFieldTemplatePanels(moved, W, CH), W, CH)
        .find((x) => x.id === b.id);
      assert.equal(again.x, b.x + dx, `${t.id} ${part}: x stays on refit`);
      assert.equal(again.y, b.y + 55, `${t.id} ${part}: y stays on refit`);
    }
  }
}
assert.equal(cells, 400, '0.7.53 move-return matrix cells');

// The invitation template itself: fresh, old canonical
// geometry with a detached band-like line, and the
// clustered screenshot stack (offer above sub, contact
// on sub) — repaired once, then every move stays.
const invite = FIELD_TEMPLATES.find((x) => x.id === 'field-paper-classic-invite');
{
  const fit = fitFieldTemplatePanels(
    buildFieldTemplateItems(invite, { phone: '123' }), 900, 1273);
  const title = fit.find((x) => x.id.endsWith('-title'));
  const rule = fit.find((x) => x.id.endsWith('-title-rule'));
  const sub = fit.find((x) => x.id.endsWith('-sub'));
  assert.ok(rule.y > titleInkBottom(title) + 7 && rule.y < sub.y,
    'invitation: line under دعوة, above sub');
  assert.ok(rule.height <= 2 && rule.width <= 400,
    'invitation: line thin, not a coloured band');
}
{
  // Old saved geometry: line detached at y866 wearing an
  // anchored stamp and auto userMoved flags.
  const pos = { title: [90, 382, 720, 92], sub: [110, 506, 680, 36],
    offer: [270, 626, 360, 30], contact: [110, 736, 680, 24],
    'title-rule': [270, 866, 360, 1] };
  const old = buildFieldTemplateItems(invite, { phone: '123' }).map((x) => {
    const p = pos[x.id.slice(invite.id.length + 1)];
    if (!p) return { ...x, topBandV: 52 };
    return { ...x, topBandV: 52, x: p[0], y: p[1], width: p[2],
      ...(x.type === 'text' ? { fontSize: p[3] } : { height: p[3] }),
      userMovedElement: true, userMovedShape: true,
      effectDefaults: { ...x.effectDefaults, geometry: {
        x: p[0], y: p[1], width: p[2],
        ...(x.type === 'text' ? { fontSize: p[3] } : { height: 1 }),
        opacity: 1, boardDims: '900x1273' } } };
  });
  const fit = fitFieldTemplatePanels(old, 900, 1273);
  const title = fit.find((x) => x.id.endsWith('-title'));
  const rule = fit.find((x) => x.id.endsWith('-title-rule'));
  assert.ok(rule.y < 600 && rule.y > titleInkBottom(title) + 7,
    `invitation old: detached line repaired under title (y=${rule.y})`);
  for (const part of ['title', 'sub', 'offer', 'contact', 'title-rule']) {
    const b = fit.find((x) => x.id === `${invite.id}-${part}`);
    const moved = fit.map((x) => x.id === b.id
      ? { ...x, x: x.x - 30, y: x.y + 45,
          userMovedElement: true, userMovedShape: true } : x);
    const a = fitFieldTemplatePanels(moved, 900, 1273)
      .find((x) => x.id === b.id);
    assert.equal(a.x, b.x - 30, `invitation old ${part}: x stays`);
    assert.equal(a.y, b.y + 45, `invitation old ${part}: y stays`);
  }
}
{
  const fit = fitFieldTemplatePanels(
    buildFieldTemplateItems(invite, { phone: '123' }), 900, 1273);
  const subY = fit.find((x) => x.id.endsWith('-sub')).y;
  const clustered = fit.map((x) => x.id.endsWith('-offer')
    ? { ...x, y: subY - 80, userMovedElement: true }
    : x.id.endsWith('-contact')
      ? { ...x, y: subY + 10, userMovedElement: true } : x);
  const repaired = fitFieldTemplatePanels(clustered, 900, 1273);
  const ys = ['title', 'sub', 'offer', 'contact']
    .map((p) => repaired.find((x) => x.id === `${invite.id}-${p}`).y);
  assert.ok(ys.every((y, i) => i === 0 || y > ys[i - 1]),
    `invitation cluster repaired in order (${ys})`);
  const b = repaired.find((x) => x.id.endsWith('-sub'));
  const moved = repaired.map((x) => x.id === b.id
    ? { ...x, x: x.x, y: x.y + 45,
        userMovedElement: true, userMovedShape: true } : x);
  const a = fitFieldTemplatePanels(moved, 900, 1273)
    .find((x) => x.id === b.id);
  assert.equal(a.y, b.y + 45, 'invitation: move after repair stays');
}

const cache = readFileSync('src/editor/printStripCache.js', 'utf8');
assert.match(cache, /v: 56,/, 'strip cache key v56');
console.log(`move-return: ${cells} cells + invitation fresh/old/cluster OK`);
