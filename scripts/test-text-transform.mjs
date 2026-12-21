import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { textAnchorKind, startTextTransform, stepTextTransform, finishTextTransform } from '../src/editor/textTransform.js';
import { clampTextSize } from '../src/editor/textSize.js';

// Hilal's video case: «محل مجوهرات تجاري» width 340, fontSize 42.
// Small corner drags must scale font+width together gradually:
// monotonic, no jump larger than the drag step, ratio preserved
// (so lines never rewrap from a width/font mismatch).
const item = { id: 't', type: 'text', text: 'محل مجوهرات تجاري', x: 280, y: 120, width: 340, fontSize: 42, lineHeight: 1.2 };
let st = startTextTransform(item);
let prevFont = st.fontSize;
const ratio0 = st.width / st.fontSize;
for (let i = 0; i < 30; i++) {
  stepTextTransform(st, 'bottom-right', 1.02, 1.02);
  assert.ok(st.fontSize > prevFont, `step ${i} not monotonic`);
  assert.ok(st.fontSize - prevFont <= 2.5, `step ${i} jump ${st.fontSize - prevFont}`);
  assert.ok(Math.abs(st.width / st.fontSize - ratio0) < 0.01, `step ${i} ratio drift`);
  prevFont = st.fontSize;
}
assert.ok(st.fontSize > 42 * 1.7 && st.fontSize < 42 * 1.9, `grown font ${st.fontSize}`);
// Every intermediate level was reachable: tiny steps never stall.
st = startTextTransform(item);
for (let i = 0; i < 50; i++) stepTextTransform(st, 'top-left', 1.005, 1.005);
assert.ok(st.fontSize > 42 * 1.25, `tiny steps stalled at ${st.fontSize}`);
// Shrink gradually back down, clamping at the slider minimum.
for (let i = 0; i < 200; i++) stepTextTransform(st, 'bottom-left', 0.97, 0.97);
assert.equal(st.fontSize, 8);
assert.ok(st.width >= 50);
// Grow clamps at slider maximum, width follows the clamped font.
st = startTextTransform(item);
for (let i = 0; i < 200; i++) stepTextTransform(st, 'top-right', 1.05, 1.05);
assert.equal(st.fontSize, 300);
assert.ok(Math.abs(st.width / st.fontSize - ratio0) < 0.01);

// Side handles: width only, fontSize untouched (rewrap only).
st = startTextTransform(item);
for (let i = 0; i < 10; i++) stepTextTransform(st, 'middle-right', 0.95, 1);
assert.equal(st.fontSize, 42);
assert.ok(st.width < 340 * 0.65 && st.width > 340 * 0.55, `side width ${st.width}`);
for (let i = 0; i < 10; i++) stepTextTransform(st, 'middle-left', 1.05, 1);
assert.equal(st.fontSize, 42);

// Top/bottom handles: line spacing only, no glyph distortion.
st = startTextTransform(item);
for (let i = 0; i < 10; i++) stepTextTransform(st, 'bottom-center', 1, 1.05);
assert.equal(st.fontSize, 42);
assert.equal(st.width, 340);
assert.ok(st.lineHeight > 1.9 && st.lineHeight <= 2.5, `lineHeight ${st.lineHeight}`);

// Rotater: nothing but rotation changes.
st = startTextTransform(item);
stepTextTransform(st, 'rotater', 2, 2);
assert.deepEqual([st.width, st.fontSize, st.lineHeight], [340, 42, 1.2]);
assert.equal(textAnchorKind('rotater'), 'rotater');
assert.equal(textAnchorKind('bottom-right'), 'corner');
assert.equal(textAnchorKind('middle-left'), 'side-x');
assert.equal(textAnchorKind('top-center'), 'side-y');

// Finish: integer fontSize inside slider range (slider shows the
// same value, no snap), persistence round-trip exact.
st = startTextTransform(item);
for (let i = 0; i < 17; i++) stepTextTransform(st, 'bottom-right', 1.03, 1.03);
const patch = finishTextTransform(st, { x: 200, y: 90, rotation: -90 });
assert.equal(patch.fontSize, clampTextSize(patch.fontSize));
assert.ok(Math.abs(patch.fontSize - st.fontSize) <= 0.5, 'release jump');
assert.equal(patch.rotation, -90); // vertical text preserved
const saved = JSON.parse(JSON.stringify({ ...item, ...patch }));
assert.equal(saved.fontSize, patch.fontSize);
assert.equal(saved.width, patch.width);
assert.equal(saved.lineHeight, patch.lineHeight);

// Wiring: keepRatio for text only, live onTransform with the
// active anchor, old independent scaleX/scaleY formula gone.
const canvas = readFileSync(new URL('../src/editor/DesignCanvas.jsx', import.meta.url), 'utf8');
assert.ok(canvas.includes("keepRatio={selectedItem?.type==='text'}"));
assert.ok(canvas.includes('onTransform={e=>'));
assert.ok(canvas.includes('getActiveAnchor'));
assert.ok(canvas.includes('stepTextTransform(textTransformRef.current,anchor,n.scaleX(),n.scaleY())'));
assert.ok(!canvas.includes('n.fontSize()*n.scaleY()'), 'old independent font formula remains');
console.log(`PASS text-transform corner gradual font 42->${patch.fontSize} width 340->${patch.width} ratio preserved, side=width only, top/bottom=lineHeight only`);
