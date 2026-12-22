// 0.4.9 (Hilal: «لون الظل لايعمل ارجو تطبيقه وضبطه لكل
// الاوضاع»): the colour picker stored shadowColor while strength
// stayed 0, so nothing painted; SVG used one fixed black filter.
// Colour now applies visibly (strength rises from 0), strength
// keeps colour, Konva props + SVG filter carry colour/strength
// for every element type/mode/orientation, and element reset
// restores shadow to none/black.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  applyShadowColor, setShadowStrength, hasShadow, konvaShadowProps,
  shadowSignature, svgShadowFilter, svgShadowId, SHADOW_DEFAULT_STRENGTH,
} from '../src/editor/shadow.js';

let n = 0;
const check = (name, fn) => { fn(); n++; console.log('PASS', name); };

const kinds = [
  { type: 'text', text: 'عنوان', fontSize: 40, width: 300, height: 60 },
  { type: 'shape', shapeKind: 'rectangle', width: 340, height: 110 },
  { type: 'shape', shapeKind: 'ellipse', width: 200, height: 200 },
  { type: 'shape', shapeKind: 'star', width: 200, height: 200 },
  { type: 'shape', shapeKind: 'line', width: 300, height: 40 },
  { type: 'shape', shapeKind: 'arrow', width: 300, height: 60 },
  { type: 'image', width: 300, height: 200 },               // photo/logo/signature/QR
];

check('colour applies visibly from strength 0, all element types', () => {
  for (const base of kinds) {
    for (const [w, h] of [[340, 110], [110, 340]]) {          // both orientations
      const item = { ...base, width: w, height: h, shadowBlur: 0, shadowColor: '#000000' };
      const applied = { ...item, ...applyShadowColor(item, '#ff0000') };
      assert.equal(applied.shadowColor, '#ff0000');
      assert.equal(applied.shadowBlur, SHADOW_DEFAULT_STRENGTH, 'strength rises so colour is seen');
      assert.equal(hasShadow(applied), true);
      const props = konvaShadowProps(applied);
      assert.equal(props.shadowColor, '#ff0000');
      assert.equal(props.shadowEnabled, true);
      assert.ok(props.shadowBlur > 0 && props.shadowOffsetY > 0);
      // SVG export carries the chosen colour, not fixed black
      const f = svgShadowFilter(applied, svgShadowId(applied, 0));
      assert.ok(f.includes('flood-color="#ff0000"'), 'svg shadow colour');
      assert.ok(f.includes('feDropShadow'));
      // persists save/reopen
      const reopened = JSON.parse(JSON.stringify(applied));
      assert.deepEqual(konvaShadowProps(reopened), props);
      assert.equal(shadowSignature(reopened), shadowSignature(applied));
      assert.notEqual(shadowSignature(applied), shadowSignature(item), 'node remounts on shadow change');
    }
  }
});

check('existing strength kept on colour change; strength keeps colour', () => {
  const item = { type: 'shape', shapeKind: 'rectangle', width: 200, height: 100, shadowBlur: 28, shadowColor: '#00cfff' };
  const recolored = { ...item, ...applyShadowColor(item, '#d99b22') };
  assert.equal(recolored.shadowBlur, 28);
  assert.equal(recolored.shadowColor, '#d99b22');
  const stronger = { ...recolored, ...setShadowStrength(recolored, 40) };
  assert.equal(stronger.shadowBlur, 40);
  assert.equal(stronger.shadowColor, '#d99b22');
  assert.ok(svgShadowFilter(stronger, 's').includes('stdDeviation="20.0"'));
  const off = { ...stronger, ...setShadowStrength(stronger, 0) };
  assert.equal(hasShadow(off), false);
  assert.equal(konvaShadowProps(off).shadowEnabled, false);
  assert.equal(svgShadowFilter(off, 's'), '');
  // invalid colour falls back safely, strength clamped
  assert.equal(applyShadowColor(item, 'red').shadowColor, '#000000');
  assert.equal(setShadowStrength(item, 999).shadowBlur, 40);
});

check('element reset restores shadow (0.4.8 rule still wired)', () => {
  const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
  assert.ok(app.includes('applyShadowColor(active,e.target.value)'), 'colour picker applies');
  assert.ok(app.includes('setShadowStrength(active,+e.target.value)'), 'strength slider wired');
  assert.ok(app.includes('طُبّق لون الظل على العنصر المحدد.'), 'shadow notice');
  assert.ok(app.includes('svgShadowFilter(x,svgShadowId(x,i))'), 'svg per-element shadow');
  assert.ok(!app.includes('url(#lawhatiShadow)'), 'no fixed black svg shadow');
  const canvas = readFileSync(new URL('../src/editor/DesignCanvas.jsx', import.meta.url), 'utf8');
  assert.equal((canvas.match(/konvaShadowProps\(/g) || []).length, 3, 'text+shape+image shadow props');
  assert.equal((canvas.match(/shadowSignature\(it\)/g) || []).length, 4, 'all nodes remount on shadow change');
});

console.log(`shadow-color: ${n} PASS`);
