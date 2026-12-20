// Box selection test (2026-12-19): Hilal asked for a resizable rectangle
// selection beside the brush. Geometry must be exact in image pixels at
// any zoom/pan, and the box must rasterise to the removal mask correctly.
import { readFileSync } from 'node:fs';
import { boxFromCorners, moveBox, resizeBox, hitHandle, insideBox, boxToMask, screenToImage, hitRotateHandle, rotateHandlePoint, rotateBoxTo, pointerAngle, boxAngle, fromBoxLocal } from '../src/editor/retouchBox.js';

let failed = 0;
const check = (name, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}: ${detail}`); if (!ok) failed++; };
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// Draw in any direction, clamped to the image, minimum size enforced.
check('draw box', eq(boxFromCorners({ x: 50, y: 60 }, { x: 120, y: 160 }, 335, 597), { x: 50, y: 60, w: 70, h: 100 }), 'drag down-right');
check('draw box reversed', eq(boxFromCorners({ x: 120, y: 160 }, { x: 50, y: 60 }, 335, 597), { x: 50, y: 60, w: 70, h: 100 }), 'drag up-left same box');
check('box clamped', eq(boxFromCorners({ x: 300, y: 560 }, { x: 400, y: 700 }, 335, 597), { x: 300, y: 560, w: 35, h: 37 }), 'clamped to image edge');

// Move from inside, clamped at edges.
const box = { x: 50, y: 60, w: 70, h: 100 };
check('move box', eq(moveBox(box, 30, -20, 335, 597), { x: 80, y: 40, w: 70, h: 100 }), 'move keeps size');
check('move clamped', eq(moveBox(box, -200, 900, 335, 597), { x: 0, y: 497, w: 70, h: 100 }), 'cannot leave image');
check('inside hit', insideBox(box, { x: 80, y: 100 }) && !insideBox(box, { x: 200, y: 100 }), 'inside/outside');

// Resize from corner and edge handles, opposite side anchored, min size.
check('resize se', eq(resizeBox(box, 'se', { x: 170, y: 220 }, 335, 597), { x: 50, y: 60, w: 120, h: 160 }), 'se grows');
check('resize nw', eq(resizeBox(box, 'nw', { x: 20, y: 30 }, 335, 597), { x: 20, y: 30, w: 100, h: 130 }), 'nw anchored at se');
check('resize e only', eq(resizeBox(box, 'e', { x: 200, y: 999 }, 335, 597), { x: 50, y: 60, w: 150, h: 100 }), 'edge handle one axis');
check('resize min size', resizeBox(box, 'se', { x: 51, y: 61 }, 335, 597).w >= 8, 'minimum 8px');
check('handle hit', hitHandle(box, { x: 121, y: 159 }, 10) === 'se' && hitHandle(box, { x: 85, y: 61 }, 10) === 'n' && hitHandle(box, { x: 85, y: 110 }, 10) === null, 'corner/edge/none');
// Every edge and corner draggable directly (no drawn handles, 0.2.9).
check('all edges hit', hitHandle(box, { x: 51, y: 110 }, 10) === 'w' && hitHandle(box, { x: 119, y: 110 }, 10) === 'e'
  && hitHandle(box, { x: 85, y: 159 }, 10) === 's' && hitHandle(box, { x: 85, y: 61 }, 10) === 'n', 'w/e/s/n');
check('all corners hit', hitHandle(box, { x: 51, y: 61 }, 10) === 'nw' && hitHandle(box, { x: 119, y: 61 }, 10) === 'ne'
  && hitHandle(box, { x: 51, y: 159 }, 10) === 'sw' && hitHandle(box, { x: 119, y: 159 }, 10) === 'se', 'nw/ne/sw/se');
// Narrow box: both sides within tolerance — nearest edge to the finger wins,
// left and right never tangle (Hilal: «مربع التحديد يشتبك اليسار مع اليمين»).
{
  const narrow = { x: 100, y: 60, w: 24, h: 160 };
  const left = hitHandle(narrow, { x: 104, y: 140 }, 18);
  const right = hitHandle(narrow, { x: 120, y: 140 }, 18);
  const midLeft = hitHandle(narrow, { x: 111, y: 140 }, 18);
  const midRight = hitHandle(narrow, { x: 113, y: 140 }, 18);
  check('narrow box nearest edge', left === 'w' && right === 'e' && midLeft === 'w' && midRight === 'e',
    `left=${left} right=${right} midLeft=${midLeft} midRight=${midRight}`);
  // Resizing the chosen side of a narrow box moves only that side.
  check('narrow resize w', eq(resizeBox(narrow, 'w', { x: 88, y: 140 }, 335, 597), { x: 88, y: 60, w: 36, h: 160 }), 'right side anchored');
  check('narrow resize e', eq(resizeBox(narrow, 'e', { x: 140, y: 140 }, 335, 597), { x: 100, y: 60, w: 40, h: 160 }), 'left side anchored');
}

// Mask rasterisation exact, and merged over an existing brush mask.
{
  const mask = boxToMask({ x: 10, y: 20, w: 30, h: 40 }, 100, 100);
  let n = 0; for (const v of mask) if (v) n++;
  const ok = n === 1200 && mask[20 * 100 + 10] === 1 && mask[59 * 100 + 39] === 1 && mask[60 * 100 + 39] === 0 && mask[20 * 100 + 9] === 0;
  const brush = new Uint8Array(10000); brush[0] = 1;
  const merged = boxToMask({ x: 10, y: 20, w: 30, h: 40 }, 100, 100, brush.slice());
  check('box to mask', ok && merged[0] === 1 && merged[25 * 100 + 15] === 1, `pixels=${n}, brush preserved`);
}

// Zoom + pan: canvas rect already includes both; conversion must land on
// the same image pixel whatever the zoom/pan that produced the rect.
{
  // Image 670x1194, fit 0.4, zoom 1.75 => scale 0.7; pan shifts rect.
  const scale = 0.7, rect = { left: -120, top: 45 };
  const p = screenToImage(rect.left + 456 * scale, rect.top + 1000 * scale, rect, scale, 670, 1194);
  const scale2 = 0.4, rect2 = { left: 30, top: -80 };
  const q = screenToImage(rect2.left + 456 * scale2, rect2.top + 1000 * scale2, rect2, scale2, 670, 1194);
  check('zoom/pan coords', eq(p, { x: 456, y: 1000 }) && eq(q, p), `zoomed=${JSON.stringify(p)} unzoomed=${JSON.stringify(q)}`);
}

// Wiring: mode button, hint, overlay handles, clear clears the box.
{
  const src = readFileSync(new URL('../src/editor/RetouchEditor.jsx', import.meta.url), 'utf8');
  const ok = src.includes('تحديد مربع') && src.includes("mode==='box'")
    && src.includes('effectiveMask()') && src.includes('setBox(null)');
  check('box mode wired', ok, 'button + overlay + mask merge + clear');
  // Hilal 0.2.9: dashed frame, NO drawn handle squares anywhere, edges and
  // corners dragged directly with a comfortable invisible touch tolerance.
  const dashed = src.includes("border:'2.5px dashed") && !src.includes('boxHandles')
    && !src.includes('width:7,height:7') && src.includes('Math.max(12,18/scale)')
    && src.includes('اسحب حواف الإطار المتقطع');
  check('dashed frame no handles', dashed, 'dashed border, no handle squares, 18px edge tolerance');
}

// Tilted box (0.2.69, Hilal: «اجعلى مربع التحديد يقبل الميلان»): realistic
// touch sequence — draw around a tilted element, grab the round rotate
// handle above it, swing the finger to -12 degrees, then move and resize
// the tilted box; the mask is the tilted rectangle itself.
{
  const W = 1600, H = 2000, scale = 0.35, stem = 34 / scale, tol = Math.max(12, 18 / scale);
  let b = boxFromCorners({ x: 800, y: 440 }, { x: 1350, y: 760 }, W, H);
  const hp = rotateHandlePoint(b, stem);
  check('rotate handle above box', Math.abs(hp.x - 1075) < 1 && hp.y < b.y - stem + 1, `handle=${hp.x.toFixed(0)},${hp.y.toFixed(0)}`);
  check('rotate handle hit', hitRotateHandle(b, hp, Math.max(16, 20 / scale), stem)
    && !hitRotateHandle(b, { x: hp.x + 200, y: hp.y }, Math.max(16, 20 / scale), stem), 'hit/miss');
  // Finger swings around the centre by -12 degrees in small steps.
  const startAngle = pointerAngle(b, hp);
  const centre = { x: b.x + b.w / 2, y: b.y + b.h / 2 };
  const radius = Math.hypot(hp.x - centre.x, hp.y - centre.y);
  for (let deg = -2; deg >= -12; deg -= 2) {
    const a = (startAngle + deg) * Math.PI / 180;
    const finger = { x: centre.x + radius * Math.cos(a), y: centre.y + radius * Math.sin(a) };
    b = rotateBoxTo(b, finger, startAngle, 0);
  }
  check('tilt to -12', Math.abs(boxAngle(b) + 12) < 0.6, `angle=${boxAngle(b).toFixed(2)}`);
  check('snap straight', boxAngle(rotateBoxTo(b, { x: centre.x, y: centre.y - radius }, startAngle, 0)) === 0, 'within 2deg snaps to 0');
  // Move keeps tilt and size; inside test follows the tilt.
  const moved = moveBox(b, 40, 30, W, H);
  check('move tilted', boxAngle(moved) === boxAngle(b) && moved.w === b.w && moved.h === b.h, 'tilt+size kept');
  const cornerIn = fromBoxLocal(moved, { x: 6, y: 6 });
  check('inside tilted corner', insideBox(moved, cornerIn) && !insideBox(moved, { x: moved.x + 2, y: moved.y + 2 }),
    'tilted corner inside, straight corner outside');
  // Resize the tilted east edge outward along its own axis.
  const eastMid = fromBoxLocal(moved, { x: moved.w, y: moved.h / 2 });
  check('tilted edge hit', hitHandle(moved, eastMid, tol) === 'e', `hit=${hitHandle(moved, eastMid, tol)}`);
  const eastOut = fromBoxLocal(moved, { x: moved.w + 60, y: moved.h / 2 });
  const grown = resizeBox(moved, 'e', eastOut, W, H);
  check('resize tilted', Math.abs(grown.w - (moved.w + 60)) <= 1 && grown.h === moved.h && boxAngle(grown) === boxAngle(moved),
    `w ${moved.w}->${grown.w} h=${grown.h} angle=${boxAngle(grown).toFixed(1)}`);
  // Mask is the tilted rectangle: area ~w*h, bounding corners unselected.
  const mask = boxToMask(moved, W, H);
  let n = 0; for (const v of mask) if (v) n++;
  const area = moved.w * moved.h;
  check('tilted mask area', Math.abs(n - area) / area < 0.02, `mask=${n} rect=${area}`);
  check('tilted mask corners empty', mask[moved.y * W + moved.x] === 0
    && mask[Math.round(cornerIn.y) * W + Math.round(cornerIn.x)] === 1, 'straight corner empty, tilted corner filled');
  // Wiring: rotate handle drawn and dragged in the editor, both modes.
  const src = readFileSync(new URL('../src/editor/RetouchEditor.jsx', import.meta.url), 'utf8');
  check('rotate wired', src.includes('hitRotateHandle') && src.includes("type:'rotate'")
    && src.includes('rotate(${boxAngle(box)}deg)') && src.includes('المقبض الدائري'), 'handle + drag + overlay + hint');
}

if (failed) { console.error(`test-retouch-box: ${failed} failing case(s)`); process.exit(1); }
console.log('test-retouch-box: all cases pass');
