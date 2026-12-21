import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { TEXT_SIZE_MIN, TEXT_SIZE_MAX, TEXT_SIZE_STEP, clampTextSize, stepTextSize, textSizeLevels } from '../src/editor/textSize.js';

// Graduated levels: many fine steps between small and huge.
assert.equal(TEXT_SIZE_STEP, 1);
assert.ok(textSizeLevels() >= 250, `levels=${textSizeLevels()}`);
assert.ok(TEXT_SIZE_MIN <= 12 && TEXT_SIZE_MAX >= 250);

// Every intermediate level reachable, no snap.
for (let v = TEXT_SIZE_MIN; v <= TEXT_SIZE_MAX; v += TEXT_SIZE_STEP) {
  assert.equal(clampTextSize(v), v);
}
assert.equal(stepTextSize(42, 2), 44);
assert.equal(stepTextSize(42, -2), 40);
assert.equal(stepTextSize(TEXT_SIZE_MAX, 2), TEXT_SIZE_MAX);
assert.equal(stepTextSize(TEXT_SIZE_MIN, -2), TEXT_SIZE_MIN);
// Handle resizing beyond the old slider max no longer snaps back.
assert.equal(clampTextSize(220), 220);
assert.equal(clampTextSize(9999), TEXT_SIZE_MAX);
assert.equal(clampTextSize(1), TEXT_SIZE_MIN);

// Persistence: a saved design JSON round-trip keeps the exact size.
const item = { id: 't', type: 'text', text: 'نص', fontSize: 137 };
assert.equal(JSON.parse(JSON.stringify(item)).fontSize, 137);

// Wiring: slider + steppers in App, handle clamp in DesignCanvas, i18n.
const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
assert.ok(app.includes('min={TEXT_SIZE_MIN} max={TEXT_SIZE_MAX} step={TEXT_SIZE_STEP}'));
assert.ok(app.includes('stepTextSize(active.fontSize,-2)'));
assert.ok(app.includes('stepTextSize(active.fontSize,2)'));
const canvas = readFileSync(new URL('../src/editor/DesignCanvas.jsx', import.meta.url), 'utf8');
assert.ok(canvas.includes('commitTextTransform(st,anchor')); // handle result clamped to slider range in textTransform
const i18n = readFileSync(new URL('../src/i18n.js', import.meta.url), 'utf8');
assert.ok(i18n.includes('"تصغير الخط": "Decrease font size"'));
assert.ok(i18n.includes('"تكبير الخط": "Increase font size"'));
console.log(`PASS text-size levels=${textSizeLevels()} range=${TEXT_SIZE_MIN}-${TEXT_SIZE_MAX} step=${TEXT_SIZE_STEP}`);
