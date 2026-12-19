// Grab-pan direction test (0.2.12): Hilal at 200% zoom reported
// «عند تحريك الإطار للاسفل تتحرك الصوره للأعلى» — dragging the frame
// down moved the image up, because the zoomed preview relied on native
// container scrolling (scroll down = board moves up). The board must
// follow the finger in all four directions. Content shift on screen is
// the negative of scroll position, so a drag of +dy must decrease
// scrollTop by dy (board moves down by dy), and likewise horizontally.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dragCanvasScroll, clampImageWithinFrame } from '../src/editor/canvasPan.js';
import { dragRetouchPan } from '../src/editor/retouchPan.js';

const root = new URL('..', import.meta.url).pathname;
const canvas = readFileSync(`${root}src/editor/DesignCanvas.jsx`, 'utf8');

// Board at 200%: vertical 100x300 fitted 147x440, zoomed to 294x880 in a
// 342x456 frame — scrollable vertically; horizontal 300x100 fitted
// 342x114, zoomed 684x228 — scrollable horizontally. Start mid-scroll.
const start = { left: 170, top: 210 };
const drag = 60;
// Down: finger +60y -> board moves down 60 (scrollTop 210 -> 150).
assert.deepEqual(dragCanvasScroll(start, 0, drag), { left: 170, top: 150 }, 'drag down: board follows down');
// Up: finger -60y -> board moves up 60.
assert.deepEqual(dragCanvasScroll(start, 0, -drag), { left: 170, top: 270 }, 'drag up: board follows up');
// Right: finger +60x -> board moves right 60.
assert.deepEqual(dragCanvasScroll(start, drag, 0), { left: 110, top: 210 }, 'drag right: board follows right');
// Left: finger -60x -> board moves left 60.
assert.deepEqual(dragCanvasScroll(start, -drag, 0), { left: 230, top: 210 }, 'drag left: board follows left');
// Diagonal and zero.
assert.deepEqual(dragCanvasScroll(start, 30, 40), { left: 140, top: 170 }, 'diagonal follows both axes');
assert.deepEqual(dragCanvasScroll(start, 0, 0), start, 'no drag, no move');
// RTL scrollLeft runs negative (0 at right edge, -overflow at left):
// drag right must decrease it further so the board moves right.
assert.deepEqual(dragCanvasScroll({ left: -170, top: 210 }, drag, 0), { left: -230, top: 210 }, 'RTL drag right follows');
assert.deepEqual(dragCanvasScroll({ left: -170, top: 210 }, -drag, 0), { left: -110, top: 210 }, 'RTL drag left follows');

// Wiring: pan only from a press on the stage itself (elements still drag
// via Konva), native touch scrolling disabled while zoomed so it cannot
// fight/invert the grab, and the helper drives the scroll assignment.
assert.match(canvas, /if\(e\.target!==e\.target\.getStage\(\)\)return;/, 'pan starts only on board background/frame');
assert.match(canvas, /touchAction:zoom>1\?'none':'auto'/, 'native scroll off while zoomed');
assert.match(canvas, /const next=dragCanvasScroll\(pan,dx,dy,\{maxLeft:w\.scrollWidth-w\.clientWidth,maxTop:w\.scrollHeight-w\.clientHeight,rtl:getComputedStyle\(w\)\.direction==='rtl'\}\);w\.scrollLeft=next\.left;w\.scrollTop=next\.top;/, 'scroll follows grab helper with frame-edge bounds');
assert.match(canvas, /onDragMove=\{clampDrag\}/, 'image drag is clamped at frame edges while moving');

// --- Frame-edge clamp: over-drag stops exactly at the edge ---
// Hilal: «ضبط الصوره على ان لاتتحرك من بعد حواف الاطار». At 200% the
// vertical board overflows vertically by 880-456=424, horizontal board
// overflows horizontally by 684-342=342 (RTL: scrollLeft 0..-342).
const vBounds = { maxLeft: 0, maxTop: 424, rtl: true };
assert.deepEqual(dragCanvasScroll({ left: 0, top: 210 }, 0, 9999, vBounds), { left: 0, top: 0 }, 'over-drag down stops at top edge, no gap');
assert.deepEqual(dragCanvasScroll({ left: 0, top: 210 }, 0, -9999, vBounds), { left: 0, top: 424 }, 'over-drag up stops at bottom edge');
assert.deepEqual(dragCanvasScroll({ left: 0, top: 210 }, 9999, 0, vBounds), { left: 0, top: 210 }, 'axis that fits cannot move sideways');
const hBounds = { maxLeft: 342, maxTop: 0, rtl: true };
assert.deepEqual(dragCanvasScroll({ left: -170, top: 0 }, 9999, 0, hBounds), { left: -342, top: 0 }, 'over-drag right stops at left edge (RTL)');
assert.deepEqual(dragCanvasScroll({ left: -170, top: 0 }, -9999, 0, hBounds), { left: 0, top: 0 }, 'over-drag left stops at right edge (RTL)');
assert.deepEqual(dragCanvasScroll({ left: 170, top: 0 }, -9999, 0, { maxLeft: 342, maxTop: 0, rtl: false }), { left: 342, top: 0 }, 'LTR over-drag left stops at edge');
assert.deepEqual(dragCanvasScroll({ left: 170, top: 0 }, 9999, 0, { maxLeft: 342, maxTop: 0, rtl: false }), { left: 0, top: 0 }, 'LTR over-drag right stops at edge');
// Within range the clamp does not interfere.
assert.deepEqual(dragCanvasScroll({ left: 0, top: 210 }, 0, 60, vBounds), { left: 0, top: 150 }, 'normal drag unaffected by clamp');

// --- Image inside the board stops at every frame edge ---
// Board 900x2700 (vertical), image 600x800.
assert.deepEqual(clampImageWithinFrame(-50, 100, 600, 800, 900, 2700), { x: 0, y: 100 }, 'image stops at left edge');
assert.deepEqual(clampImageWithinFrame(500, 100, 600, 800, 900, 2700), { x: 300, y: 100 }, 'image stops at right edge');
assert.deepEqual(clampImageWithinFrame(100, -80, 600, 800, 900, 2700), { x: 100, y: 0 }, 'image stops at top edge');
assert.deepEqual(clampImageWithinFrame(100, 2500, 600, 800, 900, 2700), { x: 100, y: 1900 }, 'image stops at bottom edge');
assert.deepEqual(clampImageWithinFrame(150, 900, 600, 800, 900, 2700), { x: 150, y: 900 }, 'inside position unchanged');
// Image larger than frame: slides only until far edge meets frame edge.
assert.deepEqual(clampImageWithinFrame(50, 50, 1200, 3000, 900, 2700), { x: 0, y: 0 }, 'oversized image cannot leave a gap at start');
assert.deepEqual(clampImageWithinFrame(-999, -999, 1200, 3000, 900, 2700), { x: -300, y: -300 }, 'oversized image stops at far edges');
assert.match(canvas, /onPointerMove=\{movePan\} onPointerUp=\{endPan\}/, 'pointer move/up drive the pan');

// Retouch «تحريك الصورة» mode: offset is added to the translate, so the
// image already follows the finger — verify all four directions at a
// zoomed size and leave that path unchanged.
const content = { width: 700, height: 900 }, viewport = { width: 360, height: 420 };
assert.deepEqual(dragRetouchPan({ x: 0, y: 0 }, 0, 60, content, viewport), { x: 0, y: 60 }, 'retouch drag down follows down');
assert.deepEqual(dragRetouchPan({ x: 0, y: 0 }, 0, -60, content, viewport), { x: 0, y: -60 }, 'retouch drag up follows up');
assert.deepEqual(dragRetouchPan({ x: 0, y: 0 }, 60, 0, content, viewport), { x: 60, y: 0 }, 'retouch drag right follows right');
assert.deepEqual(dragRetouchPan({ x: 0, y: 0 }, -60, 0, content, viewport), { x: -60, y: 0 }, 'retouch drag left follows left');

console.log('canvas grab-pan direction tests passed');
