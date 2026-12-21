// 0.4.5: gradient presets were dead — Konva fillPriority defaults
// to 'color' (solid fill won) and points were arrays, not {x,y};
// SVG export ignored gradients entirely.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  GRADIENT_PRESETS, applyGradientPreset, setGradientDirection,
  clearGradient, hasGradient, konvaGradientProps, svgGradientDef,
  gradientPoints, gradientDirection,
} from '../src/editor/shapeGradient.js';

const kinds = ['rectangle', 'ellipse', 'triangle', 'star', 'line', 'arrow'];
let n = 0;
const check = (name, fn) => { fn(); n++; console.log('PASS', name); };

for (const kind of kinds) {
  for (const preset of Object.keys(GRADIENT_PRESETS)) {
    const base = { id: 's', type: 'shape', shapeKind: kind, x: 10, y: 20, width: 200, height: 120, fill: '#244b42', stroke: '#f5dfaa', strokeWidth: 2 };
    const item = { ...base, ...applyGradientPreset(base, preset) };
    check(`${kind}/${preset} konva gradient wins over solid fill`, () => {
      assert.equal(hasGradient(item), true);
      const props = konvaGradientProps(item);
      if (kind === 'line') {
        assert.deepEqual(props.strokeLinearGradientColorStops, GRADIENT_PRESETS[preset]);
        assert.equal(typeof props.strokeLinearGradientStartPoint.x, 'number');
        assert.equal(typeof props.strokeLinearGradientEndPoint.y, 'number');
      } else {
        assert.equal(props.fillPriority, 'linear-gradient');
        assert.deepEqual(props.fillLinearGradientColorStops, GRADIENT_PRESETS[preset]);
        assert.equal(typeof props.fillLinearGradientStartPoint.x, 'number');
        assert.equal(typeof props.fillLinearGradientEndPoint.y, 'number');
      }
      if (kind === 'arrow') assert.deepEqual(props.strokeLinearGradientColorStops, GRADIENT_PRESETS[preset]);
    });
    check(`${kind}/${preset} survives save/reopen JSON`, () => {
      const reopened = JSON.parse(JSON.stringify(item));
      assert.equal(hasGradient(reopened), true);
      assert.deepEqual(konvaGradientProps(reopened), konvaGradientProps(item));
    });
    check(`${kind}/${preset} svg def`, () => {
      const def = svgGradientDef(item, 'g1');
      assert.match(def, /<linearGradient id="g1"/);
      assert.ok(def.includes(GRADIENT_PRESETS[preset][1]));
      assert.ok(def.includes(GRADIENT_PRESETS[preset][3]));
    });
  }
}

check('directions move points (rect + centred star)', () => {
  for (const kind of ['rectangle', 'star']) {
    const base = { shapeKind: kind, width: 200, height: 120, ...applyGradientPreset({ shapeKind: kind, width: 200, height: 120 }, 'ocean') };
    const h = gradientPoints({ ...base, ...setGradientDirection(base, 'horizontal') });
    assert.equal(h.start.y, h.end.y); assert.ok(h.end.x > h.start.x);
    const v = gradientPoints({ ...base, ...setGradientDirection(base, 'vertical') });
    assert.equal(v.start.x, v.end.x); assert.ok(v.end.y > v.start.y);
    const d = gradientPoints({ ...base, ...setGradientDirection(base, 'diagonal') });
    assert.ok(d.end.x > d.start.x && d.end.y > d.start.y);
    // centred shapes span negative local coords
    if (kind === 'star') { assert.equal(d.start.x, -100); assert.equal(d.end.x, 100); }
    else { assert.equal(d.start.x, 0); assert.equal(d.end.x, 200); }
    // direction persists through JSON and changes SVG coords
    const item = JSON.parse(JSON.stringify({ ...base, ...setGradientDirection(base, 'vertical') }));
    assert.equal(gradientDirection(item), 'vertical');
    assert.match(svgGradientDef(item, 'g'), /x1="0\.5" y1="0" x2="0\.5" y2="1"/);
  }
});

check('legacy saved gradient (arrays only) still renders', () => {
  const legacy = { shapeKind: 'star', width: 200, height: 120, fill: '#244b42', gradientStops: [0, '#86efac', 1, '#166534'], gradientStart: [0, 60], gradientEnd: [200, 60] };
  assert.equal(gradientDirection(legacy), 'horizontal');
  const props = konvaGradientProps(legacy);
  assert.equal(props.fillPriority, 'linear-gradient');
  assert.deepEqual(props.fillLinearGradientStartPoint, { x: -100, y: 0 });
});

check('solid (لون موحد) clears gradient', () => {
  const base = { shapeKind: 'star', width: 200, height: 120, fill: '#244b42' };
  const item = { ...base, ...applyGradientPreset(base, 'forest'), ...clearGradient() };
  assert.equal(hasGradient(item), false);
  assert.deepEqual(konvaGradientProps(item), { fillPriority: 'color' });
  assert.equal(svgGradientDef(item, 'g'), '');
});

check('wiring: buttons, canvas, svg use the helper', () => {
  const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
  const canvas = readFileSync(new URL('../src/editor/DesignCanvas.jsx', import.meta.url), 'utf8');
  for (const p of ['gold', 'sunset', 'ocean', 'forest']) assert.ok(app.includes(`applyGradientPreset(active,'${p}')`), p);
  for (const d of ['horizontal', 'vertical', 'diagonal']) assert.ok(app.includes(`setGradientDirection(active,'${d}')`), d);
  assert.ok(app.includes('clearGradient()'));
  assert.ok(app.includes('svgGradientDef(x,svgGradientId(x,i))'));
  assert.ok(app.includes("url(#'+gid+')"));
  assert.ok(canvas.includes('...konvaGradientProps(item)'));
  assert.ok(!canvas.includes('fillLinearGradientStartPoint:item.gradientStops'));
});

// 0.4.8 (Hilal: «اتجاه التدرج لايعمل»): direction pressed BEFORE any
// preset was disabled/dead. It now applies a gradient visibly in the
// chosen direction for every shape kind; buttons never disabled,
// selected direction highlighted, notice shown.
check('direction before preset applies gradient visibly, all kinds', () => {
  for (const kind of kinds) {
    for (const dir of ['horizontal', 'vertical', 'diagonal']) {
      const base = { id: 's', type: 'shape', shapeKind: kind, x: 10, y: 20, width: 200, height: 120, fill: '#244b42', stroke: '#f5dfaa', strokeWidth: 2 };
      const item = { ...base, ...setGradientDirection(base, dir) };
      assert.equal(hasGradient(item), true, `${kind}/${dir} gradient applied`);
      assert.equal(gradientDirection(item), dir, `${kind}/${dir} direction stored`);
      const pts = gradientPoints(item);
      if (dir === 'horizontal') { assert.equal(pts.start.y, pts.end.y); assert.ok(pts.end.x > pts.start.x); }
      if (dir === 'vertical') { assert.equal(pts.start.x, pts.end.x); assert.ok(pts.end.y > pts.start.y); }
      if (dir === 'diagonal') { assert.ok(pts.end.x > pts.start.x && pts.end.y > pts.start.y); }
      const props = konvaGradientProps(item);
      const start = kind === 'line' ? props.strokeLinearGradientStartPoint : props.fillLinearGradientStartPoint;
      assert.deepEqual(start, pts.start, `${kind}/${dir} konva start follows direction`);
      // Switching direction visibly moves the points.
      const other = dir === 'vertical' ? 'horizontal' : 'vertical';
      const moved = { ...item, ...setGradientDirection(item, other) };
      assert.notDeepEqual(gradientPoints(moved), pts, `${kind} ${dir}->${other} points move`);
      assert.equal(moved.gradientPreset, item.gradientPreset, `${kind} preset kept on direction change`);
    }
  }
  // Last preset remembered after لون موحد clears stops.
  const cleared = { shapeKind: 'rectangle', width: 200, height: 120, gradientPreset: 'ocean', gradientStops: null };
  const revived = { ...cleared, ...setGradientDirection(cleared, 'vertical') };
  assert.equal(revived.gradientPreset, 'ocean');
  assert.deepEqual(revived.gradientStops, GRADIENT_PRESETS.ocean);
  const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
  assert.ok(!app.includes('disabled={!hasGradient(active)}'), 'direction buttons never disabled');
  assert.ok(app.includes("gradientDirection(active)==='horizontal'"), 'selected direction highlighted');
  assert.ok(app.includes('تغيّر اتجاه التدرج على الشكل المحدد.'), 'direction notice wired');
});

console.log(`shape-gradient: ${n} PASS`);
