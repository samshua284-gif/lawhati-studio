import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { recommendedDpi } from '../src/editor/printResolution.js';

const root = new URL('..', import.meta.url).pathname;
const app = readFileSync(`${root}src/App.jsx`, 'utf8');
const i18n = readFileSync(`${root}src/i18n.js`, 'utf8');

// Hilal's sign, A4, and a medium poster.
assert.equal(recommendedDpi({ widthCm: 100, heightCm: 300 }).dpi, 150, '100x300 sign -> 150');
assert.equal(recommendedDpi({ widthCm: 300, heightCm: 100 }).dpi, 150, '300x100 sign -> 150');
assert.equal(recommendedDpi({ widthCm: 21, heightCm: 29.7 }).dpi, 300, 'A4 -> 300');
assert.equal(recommendedDpi({ widthCm: 8.5, heightCm: 5.5 }).dpi, 300, 'business card -> 300');
assert.equal(recommendedDpi({ widthCm: 70, heightCm: 100 }).dpi, 200, 'medium poster -> 200');
assert.equal(recommendedDpi({ widthCm: 100, heightCm: 100 }).dpi, 200, '100x100 -> 200');

// Declared boundaries by longest side: <=50 -> 300, <=150 -> 200, else 150.
assert.equal(recommendedDpi({ widthCm: 50, heightCm: 30 }).dpi, 300);
assert.equal(recommendedDpi({ widthCm: 50.1, heightCm: 30 }).dpi, 200);
assert.equal(recommendedDpi({ widthCm: 150, heightCm: 50 }).dpi, 200);
assert.equal(recommendedDpi({ widthCm: 150.1, heightCm: 50 }).dpi, 150);
assert.equal(recommendedDpi({ widthCm: 100, heightCm: 300 }).tier, 'large');
assert.equal(recommendedDpi({ widthCm: 21, heightCm: 29.7 }).tier, 'small');
assert.equal(recommendedDpi({ widthCm: 70, heightCm: 100 }).tier, 'medium');

// Wiring: recommendation applies on modal open and size edits and
// category choice, manual selection is kept for the session, and
// the reason text sits beside the DPI field in both languages.
assert.match(app, /dpiManual/, 'manual-session flag exists');
assert.match(app, /setDpiManual\(true\)/, 'manual select marks the choice manual');
assert.match(app, /withRecommendedDpi/, 'auto recommendation helper wired');
assert.ok((app.match(/withRecommendedDpi\(/g) || []).length >= 3, 'open + width + height edits apply it');
assert.match(app, /الموصى بها لهذا المقاس/, 'recommendation text beside the field');
assert.match(i18n, /Recommended for this size/, 'English recommendation text');
assert.match(i18n, /viewed from afar/, 'English large-sign reason');

console.log('dpi recommendation ok');
