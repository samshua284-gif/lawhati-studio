// Board preview fit test (0.2.11): Hilal reported the vertical board
// «طويل جدا مقارنه بالافقي» — scaled to screen width it stretched far
// beyond the screen. A 300x100 cm board (logical 900x300) and its
// vertical swap (900x2700) must both fit a phone preview frame.
import { fitCanvas } from '../src/editor/canvasFit.js';
import { canvasHeightFor } from '../src/editor/boardOrientation.js';

let failed = 0;
const check = (name, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}: ${detail}`); if (!ok) failed++; };

// Phone: ~420x800 screen. Hilal: «كبري الافقي وصغري العمودي قليلا» +
// «أصغر لكنها أكبر عن الافقي» — horizontal wider than before (frame
// 342 = 420-78 after reclaiming margins), vertical calmer than full
// height (440 = 55% of 800) yet still larger than the horizontal.
const horiz = fitCanvas(342, 440, canvasHeightFor(300, 100));
check('horizontal 300x100 fits width', horiz.width <= 342 && horiz.height <= 440 && horiz.width >= 335,
  `${horiz.width}x${horiz.height} scale=${horiz.scale.toFixed(3)}`);
const vert = fitCanvas(342, 440, canvasHeightFor(100, 300));
check('vertical 100x300 fits height', vert.height <= 440 && vert.width < 342 && vert.height >= 430,
  `${vert.width}x${vert.height} scale=${vert.scale.toFixed(3)}`);
check('vertical smaller than before, larger than horizontal', vert.height <= 440 && horiz.height < vert.height && vert.width*vert.height > horiz.width*horiz.height,
  `horizH=${horiz.height} vertH=${vert.height}`);
// Desktop frame.
const deskV = fitCanvas(900, 720, canvasHeightFor(100, 300));
check('desktop vertical fits', deskV.height <= 720 && deskV.width === 240, `${deskV.width}x${deskV.height}`);
const deskH = fitCanvas(900, 720, canvasHeightFor(300, 100));
check('desktop horizontal full width', deskH.width === 900 && deskH.height === 300, `${deskH.width}x${deskH.height}`);
// Aspect preserved.
check('aspect preserved', Math.abs(vert.width / vert.height - 900 / 2700) < 0.01,
  `${(vert.width / vert.height).toFixed(3)} vs ${(900 / 2700).toFixed(3)}`);

if (failed) { console.error(`test-canvas-fit: ${failed} failing case(s)`); process.exit(1); }
console.log('test-canvas-fit: all cases pass');
