// Board orientation test (2026-12-19, 0.2.10): Hilal clarified
// «انا اقصد اتجاه اللوحه وتحديد العمودي لايلغي الافقي» — the board
// itself must switch horizontal/vertical, the chosen button must be
// visibly gold while the other dims, and font size must not show
// 36.798374886337726.
import { readFileSync } from 'fs';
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

// 0.2.48, Hilal: «عندما تعمل حجم او وضع لصوره في العمودي ينطبق
// على الافقي ارجو الفصل بينهم» — each orientation keeps its own
// saved image size/position and grown frame; editing one never
// applies to the other, returning finds it exactly as left.
{
  const printH = { width: 300, height: 100, dpi: 300, frameGrow: 2, frameWidth: 1800 };
  const geomH = { x: 16, y: 16, width: 868, height: 568, rotation: 0 };
  const itemsH = [{ id: 'i', type: 'image', ...geomH, sourceWidth: 600, sourceHeight: 800 }];
  const toV = setBoardOrientation(printH, itemsH, 'vertical');
  check('vertical first entry frame reset', toV.print.frameGrow === 1 && toV.print.frameWidth === 900,
    `${toV.print.frameGrow}/${toV.print.frameWidth}`);
  // He edits in vertical: own size/position, grown frame 150%.
  const geomV = { x: 970, y: 120, width: 280, height: 180, rotation: 0 };
  const itemsV = toV.items.map(it => ({ ...it, ...geomV }));
  const printV = { ...toV.print, frameGrow: 1.5, frameWidth: 1951 };
  const toH = setBoardOrientation(printV, itemsV, 'horizontal');
  const imgH = toH.items[0];
  check('horizontal geometry restored, vertical edit did not apply',
    imgH.x === geomH.x && imgH.y === geomH.y && imgH.width === geomH.width && imgH.height === geomH.height,
    `${imgH.x},${imgH.y} ${imgH.width}x${imgH.height}`);
  check('horizontal frame restored as left, extended both axes',
    toH.print.frameGrow === 2 && toH.print.frameWidth === 1800 && toH.canvasWidth === 1800 && toH.canvasHeight === 600,
    `${toH.print.frameGrow}/${toH.print.frameWidth} canvas ${toH.canvasWidth}x${toH.canvasHeight}`);
  // He edits in horizontal differently.
  const geomH2 = { x: 100, y: 40, width: 400, height: 300, rotation: 0 };
  const itemsH2 = toH.items.map(it => ({ ...it, ...geomH2 }));
  const backV = setBoardOrientation(toH.print, itemsH2, 'vertical');
  const imgV = backV.items[0];
  check('vertical geometry restored as left, horizontal edit did not apply',
    imgV.x === geomV.x && imgV.y === geomV.y && imgV.width === geomV.width && imgV.height === geomV.height,
    `${imgV.x},${imgV.y} ${imgV.width}x${imgV.height}`);
  check('vertical grown frame restored as left',
    backV.print.frameGrow === 1.5 && backV.print.frameWidth === 1951
      && backV.canvasWidth === 1951 && backV.canvasHeight === 4050,
    `${backV.print.frameGrow}/${backV.print.frameWidth} canvas ${backV.canvasWidth}x${backV.canvasHeight}`);
  const backH = setBoardOrientation(backV.print, backV.items, 'horizontal');
  const imgH2 = backH.items[0];
  check('horizontal second edit restored as left',
    imgH2.x === geomH2.x && imgH2.y === geomH2.y && imgH2.width === geomH2.width && imgH2.height === geomH2.height,
    `${imgH2.x},${imgH2.y} ${imgH2.width}x${imgH2.height}`);
  // Saved geometry survives JSON persistence (undefined fields drop).
  const revived = JSON.parse(JSON.stringify(backH.items));
  const revivedPrint = JSON.parse(JSON.stringify(backH.print));
  const againV = setBoardOrientation(revivedPrint, revived, 'vertical');
  check('vertical geometry survives save/reopen',
    againV.items[0].x === geomV.x && againV.items[0].width === geomV.width,
    `${againV.items[0].x} w=${againV.items[0].width}`);
}

const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');
check('board buttons wired', (app.match(/اتجاه اللوحة/g) || []).length >= 2 && app.includes('changeBoardOrientation'), 'print modal + active print section');
check('selected button gold', css.includes('.shape-list button[aria-pressed="true"]') && css.includes('linear-gradient'), 'aria-pressed true gold');
check('other button dim', css.includes('.shape-list button[aria-pressed="false"]{opacity:.45}'), 'aria-pressed false dim');
check('text buttons use aria-pressed', app.includes("aria-pressed={!isVerticalText(active)}") && app.includes('aria-pressed={isVerticalText(active)}'), 'horizontal/vertical text');
check('font size rounded', app.includes('حجم الخط: {Math.round(active.fontSize*10)/10}'), 'one decimal max');

if (failed) { console.error(`test-board-orientation: ${failed} failing case(s)`); process.exit(1); }
console.log('test-board-orientation: all cases pass');
