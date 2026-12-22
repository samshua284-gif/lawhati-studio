// 0.4.5: gradient presets were dead — Konva fillPriority defaults
// to 'color' (solid fill won) and points were arrays, not {x,y};
// SVG export ignored gradients entirely.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  GRADIENT_PRESETS, applyGradientPreset, setGradientDirection,
  clearGradient, hasGradient, konvaGradientProps, svgGradientDef,
  gradientPoints, gradientDirection, gradientSignature, gradientColorAt,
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
        assert.equal(props.strokeLinearGradientColorStops.length, 66, 'densified OKLab stops'); assert.equal(props.strokeLinearGradientColorStops[1], GRADIENT_PRESETS[preset][1]); assert.equal(props.strokeLinearGradientColorStops[65], GRADIENT_PRESETS[preset][5]);
        assert.equal(typeof props.strokeLinearGradientStartPoint.x, 'number');
        assert.equal(typeof props.strokeLinearGradientEndPoint.y, 'number');
      } else {
        assert.equal(props.fillPriority, 'linear-gradient');
        assert.equal(props.fillLinearGradientColorStops.length, 66, 'densified OKLab stops'); assert.equal(props.fillLinearGradientColorStops[1], GRADIENT_PRESETS[preset][1]); assert.equal(props.fillLinearGradientColorStops[65], GRADIENT_PRESETS[preset][5]);
        assert.equal(typeof props.fillLinearGradientStartPoint.x, 'number');
        assert.equal(typeof props.fillLinearGradientEndPoint.y, 'number');
      }
      if (kind === 'arrow') { assert.equal(props.strokeLinearGradientColorStops.length, 66); assert.equal(props.strokeLinearGradientColorStops[65], GRADIENT_PRESETS[preset][5]); }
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
  assert.ok(app.includes('صار تدرج الشكل عموديًا'), 'direction notice wired');
});


// 0.4.9 (Hilal: «إذا جعلت تدرج المستطيل عمودي لايتغير»): pixel
// proof. Sample the painted colour at edges/corners for every
// kind x preset x direction x board orientation (wide/tall box):
// vertical must vary top-to-bottom and be uniform left-to-right,
// horizontal the reverse, diagonal corner-to-corner; switching
// direction must change sampled pixels and the node signature
// (canvas remounts the Konva node on signature change, so a stale
// mounted gradient cannot survive on the phone).
check('pixel direction proof, all kinds/presets/orientations', () => {
  const dist = (a, b) => Math.max(...a.map((v, i) => Math.abs(v - b[i])));
  for (const kind of kinds) {
    for (const preset of Object.keys(GRADIENT_PRESETS)) {
      for (const [w, h] of [[340, 110], [110, 340], [200, 200]]) {
        const base = { id: 's', type: 'shape', shapeKind: kind, width: w, height: h, fill: '#244b42' };
        const mk = dir => ({ ...base, ...applyGradientPreset(base, preset), ...setGradientDirection({ ...base, ...applyGradientPreset(base, preset) }, dir) });
        const V = mk('vertical'), H = mk('horizontal'), D = mk('diagonal');
        // vertical: top != bottom strongly, left == right at same y
        assert.ok(dist(gradientColorAt(V, .5, 0), gradientColorAt(V, .5, 1)) > 60, `${kind}/${preset}/${w}x${h} vertical top-bottom`);
        assert.deepEqual(gradientColorAt(V, 0, .5), gradientColorAt(V, 1, .5), `${kind}/${preset} vertical uniform across`);
        assert.deepEqual(gradientColorAt(V, 0, 0), gradientColorAt(V, 1, 0), `${kind}/${preset} vertical top edge uniform`);
        // horizontal: left != right strongly, top == bottom at same x
        assert.ok(dist(gradientColorAt(H, 0, .5), gradientColorAt(H, 1, .5)) > 60, `${kind}/${preset}/${w}x${h} horizontal left-right`);
        assert.deepEqual(gradientColorAt(H, .5, 0), gradientColorAt(H, .5, 1), `${kind}/${preset} horizontal uniform down`);
        // diagonal: opposite corners are the two preset ends
        assert.ok(dist(gradientColorAt(D, 0, 0), gradientColorAt(D, 1, 1)) > 60, `${kind}/${preset} diagonal corners`);
        // switching direction changes sampled pixels (the field fault)
        assert.ok(dist(gradientColorAt(V, 0, .5), gradientColorAt(H, 0, .5)) > 30, `${kind}/${preset} V->H pixels change`);
        const pts = [[0,0],[1,0],[0,1],[1,1],[.5,0],[0,.5]];
        assert.ok(Math.max(...pts.map(([x,y]) => dist(gradientColorAt(V, x, y), gradientColorAt(D, x, y)))) > 5, `${kind}/${preset} V->D pixels change`);
        // signature (node remount key) differs per direction/preset
        assert.notEqual(gradientSignature(V), gradientSignature(H));
        assert.notEqual(gradientSignature(V), gradientSignature(D));
        assert.equal(gradientSignature(JSON.parse(JSON.stringify(V))), gradientSignature(V), 'signature persists');
        // SVG coords per direction (export)
        assert.match(svgGradientDef(V, 'g'), /x1="0.5" y1="0" x2="0.5" y2="1"/);
        assert.match(svgGradientDef(H, 'g'), /x1="0" y1="0.5" x2="1" y2="0.5"/);
        assert.match(svgGradientDef(D, 'g'), /x1="0" y1="0" x2="1" y2="1"/);
        // direction survives save/reopen with same pixels
        const reopened = JSON.parse(JSON.stringify(V));
        assert.equal(gradientDirection(reopened), 'vertical');
        assert.deepEqual(gradientColorAt(reopened, .5, 0), gradientColorAt(V, .5, 0));
      }
    }
  }
  const canvas = readFileSync(new URL('../src/editor/DesignCanvas.jsx', import.meta.url), 'utf8');
  assert.ok(canvas.includes("gradientSignature(it)+'|'+shadowSignature(it)"), 'shape node remounts on gradient change');
  const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
  for (const m of ['صار تدرج الشكل أفقيًا', 'صار تدرج الشكل عموديًا', 'صار تدرج الشكل قطريًا'])
    assert.ok(app.includes(m), 'notice: ' + m);
});

check('ten optional gradient presets (0.7.23)', () => {
  assert.equal(Object.keys(GRADIENT_PRESETS).length, 10);
  const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
  for (const name of Object.keys(GRADIENT_PRESETS))
    assert.ok(app.includes(`applyGradientPreset(active,'${name}')`), `button ${name}`);
});
console.log(`shape-gradient: ${n} PASS`);
