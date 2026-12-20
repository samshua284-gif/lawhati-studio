import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { targetSize, blendWithNaturalBase } from '../src/editor/localEnhance.js';

const root = new URL('..', import.meta.url).pathname;
const app = readFileSync(`${root}src/App.jsx`, 'utf8');
const i18n = readFileSync(`${root}src/i18n.js`, 'utf8');
const core = readFileSync(`${root}src/editor/realEsrganCore.js`, 'utf8');

// Measured 2026-12-20: a large 4000x3000 photo hits the 4MP memory
// cap at both factors and comes out SMALLER than its original.
// The success notice must say the real size and the cap.
for (const factor of [2, 4]) {
  const t = targetSize(4000, 3000, factor);
  assert.equal(t.capped, true, `4000x3000 x${factor} capped`);
  assert.equal(t.width, 2309);
  assert.equal(t.height, 1732);
  assert.ok(t.width < 4000 && t.height < 3000, 'result smaller than original');
}
// A small image really does enlarge and is not capped.
const small = targetSize(1000, 750, 2);
assert.deepEqual([small.width, small.height, small.capped], [2000, 1500, false]);

// Transparent logo: model tiles write alpha 255, but the final blend
// restores the source alpha exactly and zeroes transparent RGB.
assert.match(core, /output\[di \+ 3\] = 255/, 'tiles write opaque alpha');
const W = 4, H = 2;
const enhanced = new Uint8ClampedArray(W * H * 4).fill(200);
const source = new Uint8ClampedArray(W * H * 4);
for (let i = 0; i < W * H; i++) {
  const o = i * 4;
  if (i % 2 === 0) { source[o] = 220; source[o + 1] = 30; source[o + 2] = 30; source[o + 3] = 255; }
}
for (const weight of [0.45, 1]) {
  const res = blendWithNaturalBase(new Uint8ClampedArray(enhanced), source, W, H, weight);
  for (let i = 0; i < W * H; i++) {
    const o = i * 4;
    assert.equal(res[o + 3], source[o + 3], `alpha exact at weight ${weight}`);
    if (source[o + 3] === 0) assert.deepEqual([...res.slice(o, o + 4)], [0, 0, 0, 0]);
  }
}

// Wiring: notice carries real dimensions, cap reason, and the
// smaller-than-original warning, in both languages.
assert.match(app, /المقاس الناتج/, 'notice states resulting size');
assert.match(app, /width<srcW\|\|height<srcH/, 'smaller-than-original check');
assert.match(app, /النتيجة أصغر من صورتك الأصلية/, 'honest smaller warning');
assert.match(i18n, /resulting size/, 'English resulting size');
assert.match(i18n, /smaller than your original/, 'English smaller warning');
console.log('test-enhance-notice: ok');
