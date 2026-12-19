// Box selection test (2026-12-19): Hilal asked for a resizable rectangle
// selection beside the brush. Geometry must be exact in image pixels at
// any zoom/pan, and the box must rasterise to the removal mask correctly.
import { readFileSync } from 'node:fs';
import { boxFromCorners, moveBox, resizeBox, hitHandle, insideBox, boxToMask, screenToImage } from '../src/editor/retouchBox.js';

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
  const ok = src.includes('تحديد مربع') && src.includes("mode==='box'") && src.includes('boxHandles(box)')
    && src.includes('effectiveMask()') && src.includes('setBox(null)');
  check('box mode wired', ok, 'button + overlay + mask merge + clear');
  // Hilal 0.2.8: handles smaller and translucent, touch target stays large.
  const small = src.includes('width:7,height:7') && src.includes("background:'rgba(255,255,255,0.45)'")
    && src.includes('Math.max(12,18/scale)');
  check('handles small translucent', small, '7px half-transparent handles, 18px touch tolerance');
}

if (failed) { console.error(`test-retouch-box: ${failed} failing case(s)`); process.exit(1); }
console.log('test-retouch-box: all cases pass');
