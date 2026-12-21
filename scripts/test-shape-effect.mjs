// 0.4.9 (Hilal: selected ready-effect button must turn gold like
// gradient preset/direction): aria-pressed derivation + apply.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SHAPE_EFFECTS, applyShapeEffect, activeShapeEffect } from '../src/editor/shapeEffect.js';
let n = 0; const check = (name, fn) => { fn(); n++; console.log('PASS', name); };
check('apply then highlight, all effects/kinds', () => {
  for (const kind of ['rectangle','ellipse','triangle','star','line','arrow']) {
    const base = { id:'shape1', type:'shape', shapeKind:kind, width:200, height:120, fill:'#e9b94f', stroke:'#f5dfaa', strokeWidth:2, shadowBlur:0, shadowColor:'#000000' };
    assert.equal(activeShapeEffect(base), 'normal', `${kind} starts عادي highlighted`);
    for (const effect of Object.keys(SHAPE_EFFECTS)) {
      const item = { ...base, ...applyShapeEffect(base, effect) };
      assert.equal(activeShapeEffect(item), effect, `${kind}/${effect} highlighted after apply`);
      assert.equal(activeShapeEffect(JSON.parse(JSON.stringify(item))), effect, `${kind}/${effect} highlight persists reopen`);
      if (effect !== 'normal' && effect !== 'frame') assert.ok(item.shadowBlur > 0, `${kind}/${effect} shadow visible`);
    }
    // custom shadow colour: no ready effect falsely highlighted
    assert.equal(activeShapeEffect({ ...base, shadowBlur:16, shadowColor:'#ff0000' }), null);
    // after shape reset values: عادي highlighted again
    assert.equal(activeShapeEffect({ ...base, shadowBlur:0, shadowColor:'#000000', stroke:'#f5dfaa', strokeWidth:2 }), 'normal');
  }
});
check('wiring: gold aria-pressed like gradient buttons', () => {
  const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
  for (const e of ['normal','neon','soft','goldGlow','frame']) {
    assert.ok(app.includes(`aria-pressed={activeShapeEffect(active)==='${e}'}`), e+' highlight');
    assert.ok(app.includes(`applyShapeEffect(active,'${e}')`), e+' apply');
  }
  const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');
  assert.ok(css.includes('.shape-list button[aria-pressed="true"]'), 'gold pressed style exists');
});
console.log(`shape-effect: ${n} PASS`);
