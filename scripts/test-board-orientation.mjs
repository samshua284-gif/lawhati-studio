// Board orientation test (2026-12-19, 0.2.10): Hilal clarified
// «انا اقصد اتجاه اللوحه وتحديد العمودي لايلغي الافقي» — the board
// itself must switch horizontal/vertical, the chosen button must be
// visibly gold while the other dims, and font size must not show
// 36.798374886337726.
import { readFileSync } from 'fs';
import assert from 'node:assert/strict';
import { boardOrientation, setBoardOrientation } from '../src/editor/boardOrientation.js';

let failed = 0;
const check = (name, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}: ${detail}`); if (!ok) failed++; };

const print = { width: 100, height: 50, dpi: 300 };
const items = [
  { id: 't', type: 'text', text: 'اكتب نشاطك التجاري هنا', x: 180, y: 185, width: 540, fontSize: 35 },
  { id: 'i', type: 'image', x: 100, y: 300, width: 200, height: 120 },
];
check('starts horizontal', boardOrientation(print) === 'horizontal', boardOrientation(print));
check('same target no-op', setBoardOrientation(print, items, 'horizontal') === null, 'null');

const v = setBoardOrientation(print, items, 'vertical');
check('vertical swaps size', v.print.width === 50 && v.print.height === 100, `${v.print.width}x${v.print.height}`);
check('vertical canvas taller', v.canvasHeight === 1800, `canvasHeight=${v.canvasHeight}`);
check('items stay inside', v.items.every(it => it.y >= 0 && it.y < v.canvasHeight), v.items.map(i => Math.round(i.y)).join(','));
check('proportions kept', v.items[0].width === 540 && v.items[0].fontSize === 35 && v.items[1].height === 120, 'width/font/height unchanged');

const back = setBoardOrientation(v.print, v.items, 'horizontal');
check('back to horizontal size', back.print.width === 100 && back.print.height === 50, `${back.print.width}x${back.print.height}`);
check('positions restored', Math.abs(back.items[0].y - 185) < 1 && Math.abs(back.items[1].y - 300) < 1,
  `y=${back.items.map(i => Math.round(i.y)).join(',')}`);

const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');
check('board buttons wired', (app.match(/اتجاه اللوحة/g) || []).length === 1 && app.includes('changeBoardOrientation'), 'selector above editor only (0.7.6)');
check('selected button gold', css.includes('.shape-list button[aria-pressed="true"]') && css.includes('linear-gradient'), 'aria-pressed true gold');
check('other button dim', css.includes('.shape-list button[aria-pressed="false"]{opacity:.45}'), 'aria-pressed false dim');
check('text buttons use aria-pressed', app.includes("aria-pressed={!isVerticalText(active)}") && app.includes('aria-pressed={isVerticalText(active)}'), 'horizontal/vertical text');
check('font size graduated integer', app.includes('{tr("حجم الخط:")} {clampTextSize(active.fontSize)}'), 'integer level shown');


// 0.7.6, Hilal: portrait/landscape selector directly above the
// editor, removed from below (print settings + modal).
{
  const appSrc = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
  const sel = appSrc.indexOf('{boardOrientationSelector}<div className="canvas-stage">');
  assert.ok(sel > 0, 'selector directly above editor canvas');
  assert.equal((appSrc.match(/data-lawhati-board-orientation/g) || []).length, 1, 'one selector');
  assert.ok(!appSrc.includes('boardOrientationButtons'), 'old below-editor buttons gone');
  assert.equal((appSrc.match(/changeBoardOrientation\('vertical'\)/g) || []).length, 1, 'vertical once');
  assert.equal((appSrc.match(/changeBoardOrientation\('horizontal'\)/g) || []).length, 1, 'horizontal once');
  assert.ok(appSrc.includes('resetFieldButtons'), 'field reset stays below');
  console.log('PASS 0.7.6 selector above editor only');
}

// 0.7.9, Hilal: orientation boxes slightly smaller with a light
// white shadow on the box edges; selected state stays clear.
{
  const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');
  assert.ok(css.includes('.board-orientation-bar .shape-list button{min-width:72px;min-height:38px'), 'smaller boxes, usable touch height');
  assert.ok(css.includes('box-shadow:0 0 0 1px rgba(255,255,255,.28)'), 'light white edge shadow');
  assert.ok(css.includes('.board-orientation-bar .shape-list button[aria-pressed="true"]{background:linear-gradient(135deg,#f2cf78,#c58b2c)'), 'selected gold clear');
  console.log('PASS 0.7.9 smaller orientation boxes, white edge shadow');
}

if (failed) { console.error(`test-board-orientation: ${failed} failing case(s)`); process.exit(1); }
console.log('test-board-orientation: all cases pass');
