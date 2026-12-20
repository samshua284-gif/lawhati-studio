import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gradeImageResolution, resolutionGuidance } from '../src/editor/printResolution.js';

const root = new URL('..', import.meta.url).pathname;
const app = readFileSync(`${root}src/App.jsx`, 'utf8');

// Small close-viewed print stays strict near the selected 300 DPI.
const a4 = resolutionGuidance({ widthCm: 21, heightCm: 29.7, selectedDpi: 300 });
assert.equal(a4.distanceM, 0.5);
assert.equal(a4.targetDpi, 300);
assert.equal(gradeImageResolution(300, a4).level, 'ok');
assert.equal(gradeImageResolution(46, a4).level, 'error', '46 DPI on A4 is a real risk');
assert.equal(gradeImageResolution(180, a4).level, 'warning');
assert.match(gradeImageResolution(180, a4).verdict, /مقبولة/);
assert.equal(gradeImageResolution(120, a4).level, 'warning');
assert.match(gradeImageResolution(120, a4).verdict, /منخفضة/);

// Hilal's screenshot: 300x100 cm sign, selected 300 DPI, images at
// 17-46 effective DPI must not be six identical red lines.
const sign = resolutionGuidance({ widthCm: 300, heightCm: 100, selectedDpi: 300 });
assert.equal(sign.distanceM, 3);
assert.equal(sign.targetDpi, 72);
assert.equal(sign.selectedDpi, 300, 'selected DPI is reported unchanged');
const at46 = gradeImageResolution(46, sign);
const at18 = gradeImageResolution(18, sign);
const at17 = gradeImageResolution(17, sign);
assert.equal(at46.level, 'warning', '46 DPI on a 3 m sign is acceptable from ~3 m');
assert.match(at46.verdict, /مقبولة من مسافة المشاهدة/);
assert.equal(at18.level, 'error', '18 DPI is a real clarity risk even from ~3 m');
assert.equal(at17.level, 'error');
assert.notEqual(at46.verdict, at17.verdict, 'verdicts must be differentiated');

// Excellent image and threshold boundaries.
assert.equal(gradeImageResolution(150, sign).level, 'ok');
assert.equal(gradeImageResolution(72, sign).level, 'ok', 'exactly at target is ok');
assert.equal(gradeImageResolution(72 * 0.6, sign).level, 'warning');
assert.match(gradeImageResolution(72 * 0.6, sign).verdict, /مقبولة/);
assert.equal(gradeImageResolution(72 * 0.35, sign).level, 'warning');
assert.match(gradeImageResolution(72 * 0.35, sign).verdict, /منخفضة لهذا المقاس/);
assert.equal(gradeImageResolution(72 * 0.35 - 0.1, sign).level, 'error');
assert.equal(gradeImageResolution(null, sign).level, 'warning');

// A lower user selection is never raised by the guidance.
const banner150 = resolutionGuidance({ widthCm: 100, heightCm: 50, selectedDpi: 150 });
assert.equal(banner150.targetDpi, 150);
const huge = resolutionGuidance({ widthCm: 600, heightCm: 200, selectedDpi: 300 });
assert.equal(huge.distanceM, 5);
assert.equal(huge.targetDpi, 50);

// UI wiring: graded level + honest explanation, selected DPI unchanged.
assert.match(app, /gradeImageResolution\(effectiveDpi,resolutionGuide\)/);
assert.match(app, /tr\("الحكم حسب مقاس الطباعة: مسافة مشاهدة مفترضة نحو"\)\} \{resolutionGuide\.distanceM\} \{tr\("م، والمطلوب التقريبي لهذا المقاس"\)\}/);
assert.match(app, /\{tr\("م، والمطلوب التقريبي لهذا المقاس"\)\} \{resolutionGuide\.targetDpi\} \{tr\("DPI\. الدقة المحددة \("\)\}/);
assert.match(app, /\{tr\("DPI\. الدقة المحددة \("\)\}\{print\.dpi\} \{tr\("DPI\) لم تتغير\."\)\}/);
assert.doesNotMatch(app, /x\.dpi<100\?'error'/, 'old blanket red threshold must be gone');

console.log('print resolution guidance tests passed');
