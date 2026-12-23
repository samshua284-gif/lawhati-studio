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
    // 0.7.48: rule sticks are gone from the templates
    // themselves and from saved designs carrying them.
    const fresh = buildFieldTemplateItems(t, {});
    assert.ok(!fresh.some((i) => /-rule-(top|bottom)$/.test(i.id)),
      `${t.id}: no rule sticks fresh`); checks++;
    const saved = [...fresh,
      { id: `${t.id}-rule-top`, type: 'shape', shapeKind: 'line', x: 182, y: 0,
        width: 891, height: 333, rotation: 18, fill: t.accent, stroke: t.accent },
      { id: `${t.id}-rule-bottom`, type: 'shape', shapeKind: 'line', x: 300, y: 60,
        width: 300, height: 1, fill: t.accent, stroke: t.accent }];
    const items = fitFieldTemplatePanels(saved, W, CH);
    assert.ok(!items.some((i) => /-rule-(top|bottom)$/.test(i.id)),
      `${t.id} ${W}x${CH}: saved rule sticks removed`); checks++;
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
