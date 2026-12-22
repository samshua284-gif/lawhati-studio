// 0.7.41, Hilal «هذا العنصر يتحرك كشريط ثم يعود كعصا»
// (classic banner at 150%): the thin horizontal rule had a
// corrupted tall box and rendered as a diagonal stick
// corner-to-corner, preserved by every fit. The rule is a
// band: corrupted sticks repair to the canonical thin rule
// scaled with the board, a sane deliberate move keeps its
// proportional place, handle bounds/commit never inflate
// its height, and rotation is off for rules — every classic
// template, both orientations, editor geometry = PDF input.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FIELD_TEMPLATES, buildFieldTemplateItems,
  fitFieldTemplatePanels, fieldTemplateCanvasHeight }
  from '../src/editor/fieldTemplates.js';
import { boundShapeBox, commitShapeTransform }
  from '../src/editor/shapeTransform.js';
import { dragShapePosition } from '../src/editor/shapeDrag.js';

let checks = 0;
const classic = FIELD_TEMPLATES.filter((t) => t.style === 'classic');
assert.equal(classic.length, 10, 'ten classic templates'); checks++;

for (const t of classic) {
  const H = fieldTemplateCanvasHeight(t);
  for (const [W, CH] of [[900, H], [1350, Math.round(H * 1.5)],
    [1800, H * 2], [600, Math.round(H * 2)], [450, Math.round(H / 2)]]) {
    const sx = W / 900, sy = CH / H;
    let items = fitFieldTemplatePanels(buildFieldTemplateItems(t, {}), W, CH);
    // Corrupt both rules exactly as his screenshot: tall box,
    // diagonal stick, userMoved flags set.
    items = items.map((i) => /-rule-(top|bottom)$/.test(i.id)
      ? { ...i, x: 182 * sx, y: 0, width: 891 * sx, height: 333 * sy,
          rotation: 18, userMovedElement: true, userMovedShape: true }
      : i);
    items = fitFieldTemplatePanels(items, W, CH);
    const canon = buildFieldTemplateItems(t, {});
    for (const part of ['rule-top', 'rule-bottom']) {
      const rule = items.find((i) => i.id === `${t.id}-${part}`);
      const c = canon.find((i) => i.id === `${t.id}-${part}`);
      assert.ok(rule, `${t.id} ${W}x${CH} ${part} exists`); checks++;
      assert.equal(rule.shapeKind, 'line', `${t.id} ${part} line`); checks++;
      assert.ok(rule.height <= Math.max(1, Math.round(sy)) + 0,
        `${t.id} ${W}x${CH} ${part} thin band height ${rule.height}`); checks++;
      assert.equal(rule.rotation || 0, 0, `${t.id} ${part} horizontal`); checks++;
      assert.equal(rule.x, Math.round(c.x * sx), `${t.id} ${part} canonical x`); checks++;
      assert.equal(rule.width, Math.round(c.width * sx),
        `${t.id} ${part} canonical width`); checks++;
      assert.equal(rule.y, Math.round(c.y * sy), `${t.id} ${part} canonical y`); checks++;
      assert.equal(rule.effectDefaults?.geometry?.height, rule.height,
        `${t.id} ${part} reset stamp thin`); checks++;
      // Dragging the band body moves it and it stays a band
      // after the commit fit, at the same board.
      const moved = dragShapePosition({ x: 0, y: 0 }, { x: 30, y: 20 },
        { x: rule.x, y: rule.y }, rule, W, CH, 1);
      const after = fitFieldTemplatePanels(items.map((i) => i.id === rule.id
        ? { ...i, ...moved, userMovedElement: true, userMovedShape: true } : i), W, CH)
        .find((i) => i.id === rule.id);
      assert.ok(after.height <= Math.max(1, Math.round(sy)),
        `${t.id} ${W}x${CH} ${part} stays band after drag`); checks++;
      assert.equal(after.rotation || 0, 0, `${t.id} ${part} horizontal after drag`); checks++;
    }
    // Idempotent: fitting again changes nothing for the rules.
    const again = fitFieldTemplatePanels(items, W, CH);
    for (const part of ['rule-top', 'rule-bottom']) {
      const a = items.find((i) => i.id === `${t.id}-${part}`);
      const b = again.find((i) => i.id === `${t.id}-${part}`);
      assert.deepEqual([b.x, b.y, b.width, b.height], [a.x, a.y, a.width, a.height],
        `${t.id} ${W}x${CH} ${part} stable`); checks++;
    }
  }
}

// Handle bounds: a rule box dragged by a corner keeps its
// band height and y for the whole gesture; a thin user line
// is not inflated to the generic 8-unit floor.
{
  const s = 0.52;
  const oldBox = { x: 450 * s, y: 30 * s, width: 450 * s, height: 2 * s, rotation: 0 };
  const attempt = { x: 182 * s, y: 0, width: 891 * s, height: 333 * s, rotation: 0 };
  const bound = boundShapeBox(oldBox, attempt, s, 1350, 450,
    { minHeight: 2, fixedHeight: 2 });
  assert.equal(Math.round(bound.height / s), 2, 'rule bound height fixed'); checks++;
  assert.equal(Math.round(bound.y / s), 30, 'rule bound y anchored'); checks++;
  const thin = boundShapeBox(oldBox,
    { x: 450 * s, y: 30 * s, width: 600 * s, height: 1 * s, rotation: 0 },
    s, 1350, 450, { minHeight: 2 });
  assert.equal(Math.round(thin.height / s), 2, 'thin line not inflated to 8'); checks++;
  const plain = boundShapeBox(oldBox,
    { x: 450 * s, y: 30 * s, width: 600 * s, height: 1 * s, rotation: 0 },
    s, 1350, 450);
  assert.equal(Math.round(plain.height / s), 8, 'plain shape keeps 8 floor'); checks++;
}

// Commit: rule height/rotation/y survive any handle scale;
// thin user line commits thin; plain shape keeps its floor.
{
  const node = { x: () => 182, y: () => 0, width: () => 450,
    height: () => 2, scaleX: () => 2, scaleY: () => 160, rotation: () => 18 };
  const rule = commitShapeTransform(
    { id: 'field-banner-classic-frame-rule-top', shapeKind: 'line', y: 30, height: 2 }, node);
  assert.equal(rule.height, 2, 'rule commit band height'); checks++;
  assert.equal(rule.rotation, 0, 'rule commit horizontal'); checks++;
  assert.equal(rule.y, 30, 'rule commit y anchored'); checks++;
  const line = commitShapeTransform({ id: 'shape1', shapeKind: 'line', height: 2 },
    { ...node, scaleY: () => 1, rotation: () => 0 });
  assert.equal(line.height, 2, 'thin line commit thin'); checks++;
  const rect = commitShapeTransform({ id: 'shape2', shapeKind: 'rectangle', height: 120 },
    { ...node, height: () => 4, scaleY: () => 1, rotation: () => 0 });
  assert.equal(rect.height, 8, 'plain shape commit floor'); checks++;
}

// Wiring: editor commits through commitShapeTransform, bounds
// carry min/fixed height, and rules have no rotate handle.
{
  const canvas = readFileSync(new URL('../src/editor/DesignCanvas.jsx', import.meta.url), 'utf8');
  assert.ok(canvas.includes('onPatch(commitShapeTransform(item,n))'),
    'shape transform commit wired'); checks++;
  assert.ok(canvas.includes("fixedHeight:/-rule-(top|bottom)$/"),
    'rule fixed height bound wired'); checks++;
  assert.ok(canvas.includes("rotateEnabled={!/-rule-(top|bottom)$/"),
    'rule rotate handle off'); checks++;
}

console.log(`test-rule-band: ${checks} checks passed`);
