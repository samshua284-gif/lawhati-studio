// Arabic letter spacing (0.2.87): Hilal set spacing 2 on
// «السلام عليكم ورحمة الله» and the letters rendered disconnected.
// Arabic is joined, so effective spacing is 0 for any text with an
// Arabic-script letter — editor canvas, PNG/PDF stage render and
// SVG export — including old saved designs storing spacing 2.
// English keeps graduated spacing; mixed text never breaks Arabic.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { hasArabicScript, effectiveLetterSpacing } from '../src/editor/letterSpacing.js';
import { textStyleDefaults } from '../src/editor/sectionResets.js';

// His exact case: stored spacing 2 renders joined (effective 0).
const his = { type: 'text', text: 'السلام عليكم ورحمة الله', letterSpacing: 2, fontSize: 72 };
assert.equal(hasArabicScript(his.text), true);
assert.equal(effectiveLetterSpacing(his), 0, 'Arabic spacing forced to 0');
// Any stored value, negative or large, same rule.
assert.equal(effectiveLetterSpacing({ text: 'محل مجوهرات تجاري', letterSpacing: 20 }), 0);
assert.equal(effectiveLetterSpacing({ text: 'محل', letterSpacing: -2 }), 0);
// Arabic presentation forms / extended ranges also protected.
assert.equal(hasArabicScript('\uFE8D'), true);
assert.equal(hasArabicScript(''), false);
assert.equal(hasArabicScript('123 !@#'), false);

// English keeps graduated spacing exactly as stored.
assert.equal(effectiveLetterSpacing({ text: 'JEWELLERY SHOP', letterSpacing: 2 }), 2);
assert.equal(effectiveLetterSpacing({ text: 'Sale 50%', letterSpacing: 7 }), 7);
assert.equal(effectiveLetterSpacing({ text: 'Sale', letterSpacing: -1 }), -1);
assert.equal(effectiveLetterSpacing({ text: 'Sale' }), 0);

// Mixed Arabic + Latin: whole-text rule, Arabic never broken.
assert.equal(effectiveLetterSpacing({ text: 'محل ABC', letterSpacing: 5 }), 0);
assert.equal(effectiveLetterSpacing({ text: 'ABC محل', letterSpacing: 5 }), 0);

// Persistence: stored value round-trips untouched, render stays 0.
const saved = JSON.parse(JSON.stringify(his));
assert.equal(saved.letterSpacing, 2, 'stored value preserved');
assert.equal(effectiveLetterSpacing(saved), 0, 'reopened design renders joined');

// Text-section reset defaults spacing 0.
assert.equal(textStyleDefaults('#e9b94f').letterSpacing, 0);

// Wiring: canvas (editor + PNG/PDF stage render) and SVG export
// both use the effective value, never the raw stored one; slider
// disabled for Arabic with the explanation through tr().
const canvas = readFileSync('src/editor/DesignCanvas.jsx', 'utf8');
assert.ok(canvas.includes('letterSpacing={effectiveLetterSpacing(it)}'), 'canvas uses effective spacing');
assert.ok(!canvas.includes('letterSpacing={it.letterSpacing'), 'canvas never raw spacing');
const app = readFileSync('src/App.jsx', 'utf8');
assert.ok(app.includes("letter-spacing=\"'+effectiveLetterSpacing(x)+'\""), 'SVG export uses effective spacing');
assert.ok(!app.includes("letter-spacing=\"'+(x.letterSpacing"), 'SVG never raw spacing');
assert.ok(app.includes('disabled={hasArabicScript(active.text)}'), 'slider disabled for Arabic');
assert.ok(app.includes('تباعد الحروف لا يناسب العربية لأنه يقطع اتصال الحروف'), 'explanation shown');
const i18n = readFileSync('src/i18n.js', 'utf8');
assert.ok(i18n.includes('Letter spacing does not suit Arabic'), 'explanation translated');

console.log('PASS test-letter-spacing: Arabic joined at stored spacing 2, English graduated, mixed safe, wiring canvas+SVG+slider');
