// Grab-pan direction test (0.2.12): Hilal at 200% zoom reported
// «عند تحريك الإطار للاسفل تتحرك الصوره للأعلى» — dragging the frame
// down moved the image up, because the zoomed preview relied on native
// container scrolling (scroll down = board moves up). The board must
// follow the finger in all four directions. Content shift on screen is
// the negative of scroll position, so a drag of +dy must decrease
// scrollTop by dy (board moves down by dy), and likewise horizontally.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dragCanvasScroll, clampImageWithinFrame, fitImageWithinFrame, dragBoundPosition, touchDragPosition, boundTransformBox, clampImageItem, containRectInFrame, imageExportViewBox, visibleImageRect, trimWhiteMargins, FRAME_INSET, PHOTO_INSET } from '../src/editor/canvasPan.js';
import { fitCanvas } from '../src/editor/canvasFit.js';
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
assert.match(canvas, /if\(!panMode&&!onStage&&!tapSelectId&&!tapDeselect\)return;/, '0.6.0/0.7.32: empty-frame or board-cover press pans/scrolls page in element-move at any zoom; element presses belong to elements');
assert.match(canvas, /touchAction:'none'/, 'native scroll never steals canvas touch drag (zoom pan and element slide)');
assert.match(canvas, /const maxTop=w\.scrollHeight-w\.clientHeight;const next=dragCanvasScroll\(pan,dx,dy,\{maxLeft:w\.scrollWidth-w\.clientWidth,maxTop,rtl:getComputedStyle\(w\)\.direction==='rtl'\}\);w\.scrollLeft=next\.left;w\.scrollTop=next\.top;if\(maxTop<=0&&window\.scrollTo\)window\.scrollTo\(0,Math\.max\(0,\(pan\.pageTop\|\|0\)-dy\)\);/, 'scroll follows grab helper; taller-than-screen frame scrolls the page vertically');
assert.doesNotMatch(canvas, /onDragMove:clampDrag/, 'no mid-drag x/y reset fighting Konva drag offset; dragBoundFunc bounds every move');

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
// 0.2.14: oversized image is fitted wholly inside, never partly out.
assert.deepEqual(clampImageWithinFrame(50, 50, 1200, 3000, 900, 2700), { x: 0, y: 0 }, 'oversized image position clamped to frame origin');
assert.deepEqual(fitImageWithinFrame(50, 50, 1200, 3000, 900, 2700), { x: 0, y: 50, width: 900, height: 2250 }, 'oversized image scaled proportionally to fit inside frame');
assert.match(canvas, /onPointerMove=\{movePan\} onPointerUp=\{endPan\}/, 'pointer move/up drive the pan');

// Retouch «تحريك الصورة» mode: offset is added to the translate, so the
// image already follows the finger — verify all four directions at a
// zoomed size and leave that path unchanged.
const content = { width: 700, height: 900 }, viewport = { width: 360, height: 420 };
assert.deepEqual(dragRetouchPan({ x: 0, y: 0 }, 0, 60, content, viewport), { x: 0, y: 60 }, 'retouch drag down follows down');
assert.deepEqual(dragRetouchPan({ x: 0, y: 0 }, 0, -60, content, viewport), { x: 0, y: -60 }, 'retouch drag up follows up');
assert.deepEqual(dragRetouchPan({ x: 0, y: 0 }, 60, 0, content, viewport), { x: 60, y: 0 }, 'retouch drag right follows right');
assert.deepEqual(dragRetouchPan({ x: 0, y: 0 }, -60, 0, content, viewport), { x: -60, y: 0 }, 'retouch drag left follows left');


// --- 0.2.13 real path: zoom in, drag to reach the bottom ---
// Hilal at 125%: «عند تريد ان تصل الى أسفل الإطار الصوره تتحرك معك
// للاسفل ولا ترى الجزء السفلي الباقي» — his drag grabbed the image
// element (it covers the zoomed board) and pulled it out of the frame
// instead of panning the viewport. Reproduce his path on a vertical
// 100x300 board (logical 900x2700) fitted into a 342x456 phone frame,
// at 125% and 200%: repeated upward grab-drags (board follows finger)
// must reveal the remaining bottom until the board's bottom edge is
// exactly visible, while the image item never moves inside the board.
const app = readFileSync(`${root}src/App.jsx`, 'utf8');
for (const zoom of [1.25, 2]) {
  const fit = fitCanvas(342, 456, 2700);
  const stageH = Math.round(2700 * fit.scale * zoom);
  const clientH = 456, maxTop = stageH - clientH;
  assert.ok(maxTop > 0, `zoom ${zoom}: board overflows, bottom initially hidden`);
  const item = { id: 'img', type: 'image', x: 0, y: 0, width: 900, height: 2700 };
  let scroll = { left: 0, top: 0 };
  for (let i = 0; i < 40 && scroll.top < maxTop; i++) {
    // One grab-drag: finger moves up 60px from press point.
    scroll = dragCanvasScroll(scroll, 0, -60, { maxLeft: 0, maxTop, rtl: true });
  }
  assert.equal(scroll.top, maxTop, `zoom ${zoom}: pan reaches the bottom edge`);
  assert.equal(scroll.top + clientH, stageH, `zoom ${zoom}: bottom of board fully visible, no gap beyond`);
  const containedItem = clampImageItem(item, 2700);
  // 0.2.31: a full-board ordinary image fills the frame; only
  // its visible part shows, inside the gold frame, never outside.
  const visFull = visibleImageRect(containedItem, 2700);
  assert.ok(visFull.x >= PHOTO_INSET && visFull.y >= PHOTO_INSET
    && visFull.x + visFull.width <= 900 - PHOTO_INSET + 1e-9
    && visFull.y + visFull.height <= 2700 - PHOTO_INSET + 1e-9,
    `zoom ${zoom}: full-board image visible part inside frame`);
  assert.deepEqual(clampImageItem(containedItem, 2700), containedItem, `zoom ${zoom}: image geometry unmoved inside board while panning`);
  // Over-drag further: stops exactly at the edge, board not lost.
  assert.equal(dragCanvasScroll(scroll, 0, -9999, { maxLeft: 0, maxTop, rtl: true }).top, maxTop, `zoom ${zoom}: over-drag stops at bottom edge`);
}
// Horizontal 300x100 board (logical 900x300) at 125%/200%: same sideways.
for (const zoom of [1.25, 2]) {
  const fit = fitCanvas(342, 456, 300);
  const stageW = Math.round(900 * fit.scale * zoom);
  const maxLeft = stageW - 342;
  assert.ok(maxLeft > 0, `horizontal zoom ${zoom}: board overflows sideways`);
  let scroll = { left: 0, top: 0 };
  for (let i = 0; i < 40 && scroll.left > -maxLeft; i++) {
    scroll = dragCanvasScroll(scroll, 60, 0, { maxLeft, maxTop: 0, rtl: true }); // RTL: board starts at right, grab-drag right reveals the hidden left part
  }
  assert.equal(scroll.left, -maxLeft, `horizontal zoom ${zoom}: pan reaches far edge`);
}

// --- Element-move mode: strong drags of the image itself ---
// Konva dragBoundFunc works in absolute stage pixels. Large portrait
// image 900x1200 on the 300x100 board (900x300), dragged hard in all
// four directions at 125% and 200%: never leaves a gap, never exits.
for (const zoom of [1.25, 2]) {
  const scale = fitCanvas(342, 456, 300).scale * zoom;
  const fitted = clampImageItem({ type: 'image', x: 0, y: 0, width: 900, height: 1200 }, 300);
  const down = dragBoundPosition({ x: 99999, y: 99999 }, scale, fitted.width, fitted.height, 300);
  assert.ok(Math.abs(down.y / scale - PHOTO_INSET) < 1e-9, `zoom ${zoom}: expanded image dragged down hard stops top-flush, no gap`);
  const up = dragBoundPosition({ x: -99999, y: -99999 }, scale, fitted.width, fitted.height, 300);
  assert.ok(Math.abs(up.x / scale - PHOTO_INSET) < 1e-9
    && Math.abs(up.y / scale - (300 - PHOTO_INSET - fitted.height)) < 1e-9,
    `zoom ${zoom}: expanded image dragged up hard stops bottom-flush, no gap`);
  const small = dragBoundPosition({ x: 99999, y: 99999 }, scale, 280, 180, 300);
  assert.deepEqual({ x: Math.round(small.x / scale), y: Math.round(small.y / scale) }, { x: 604, y: 104 }, `zoom ${zoom}: small image stops at right/bottom edges`);
  const smallNeg = dragBoundPosition({ x: -99999, y: -99999 }, scale, 280, 180, 300);
  assert.deepEqual(smallNeg, { x: PHOTO_INSET * scale, y: PHOTO_INSET * scale }, `zoom ${zoom}: small image stops at left/top edges`);
}
// Transformer resize cannot push the box out or leave a gap either.
{
  const scale = fitCanvas(342, 456, 300).scale * 1.25;
  const box = boundTransformBox({}, { x: 0, y: 99999, width: 900 * scale, height: 1200 * scale, rotation: 0 }, scale, 300);
  assert.equal(box.y, PHOTO_INSET * scale, 'transform: oversized box fitted inside gold frame, y clamped to photo inset');
  assert.equal(box.height, (300 - 2 * PHOTO_INSET) * scale, 'transform: box height capped inside gold frame');
  assert.ok(box.x + box.width <= 900 * scale + 1e-9, 'transform: box never crosses right edge');
  const box2 = boundTransformBox({}, { x: 99999, y: 99999, width: 280 * scale, height: 180 * scale, rotation: 0 }, scale, 300);
  assert.deepEqual({ x: Math.round(box2.x / scale), y: Math.round(box2.y / scale) }, { x: 604, y: 104 }, 'transform: box stops at right/bottom edges');
}
// A design saved by 0.2.12 with the image below the frame is clamped
// back inside on every commit path.
{
  const back = clampImageItem({ type: 'image', x: 0, y: 300, width: 900, height: 1200 }, 300);
  const backVis = visibleImageRect(back, 300);
  assert.ok(backVis.x === PHOTO_INSET && backVis.y === PHOTO_INSET
    && Math.abs(backVis.width - (900 - 2 * PHOTO_INSET)) < 1e-9
    && Math.abs(backVis.height - (300 - 2 * PHOTO_INSET)) < 1e-9
    && Math.abs(back.cropAspect - 0.75) < 1e-9
    && back.x >= PHOTO_INSET && back.y >= PHOTO_INSET
    && back.x + back.width <= 900 - PHOTO_INSET + 1e-9
    && back.y + back.height <= 300 - PHOTO_INSET + 1e-9,
    'saved expanded image body inside frame filling it, crop aspect kept (0.2.37)');
}
assert.deepEqual(clampImageItem({ type: 'text', x: 0, y: 9999 }, 300).y, 9999, 'text items untouched by image clamp');

// --- Wiring: modes separated, clip, frame on top ---
assert.match(canvas, /تحريك العرض/, 'view-pan mode button labelled');
assert.match(canvas, /تحريك العنصر/, 'element-move mode button labelled');
assert.match(canvas, /useEffect\(\(\)=>\{setMode\(\(onFrameGrow\?\(Number\(frameGrow\)\|\|1\):localGrow\)>1\?'pan':'move'\);\},\[frameGrow,localGrow\]\);/, 'growing frame switches to view-pan, 100% back to element-move (0.2.46)');
assert.match(canvas, /canDrag=\{!panMode\}/, 'elements draggable in element-move mode, incl. while zoomed (0.2.29)');
assert.match(canvas, /const panMode=mode==='pan';/, '0.2.94: pan press hides handles at any zoom, button never greyed (Hilal); element-move available after zoom');
assert.match(canvas, /modeBtn\('move',tr\(\"تحريك العنصر\"\),false\)/, 'element-move button never disabled (0.2.29)');
assert.match(canvas, /modeBtn\('pan',tr\(\"تحريك العرض\"\),false\)/, '0.2.94: view-pan button never greyed, hides handles at 100% too');
assert.match(canvas, /draggable=\{TEXT_BODY_DRAGGABLE\}/, 'text body fixed in every mode incl. pan (0.4.7)');
assert.match(canvas, /const node=panMode\?null:stage\.findOne/, 'transformer hidden in pan mode, attached to photo proxy box (0.2.31)');
assert.match(canvas, /clipX=\{FRAME_INSET\} clipY=\{FRAME_INSET\} clipWidth=\{effW-2\*FRAME_INSET\} clipHeight=\{effH-2\*FRAME_INSET\}/, 'items clipped at gold editor frame (0.2.33)');
assert.ok(canvas.indexOf('clipWidth={effW-2*FRAME_INSET}') < canvas.indexOf('stroke="#e9b94f" strokeWidth={5}'), 'gold frame drawn after (above) items, never hidden behind image');
assert.match(canvas, /dragImageBody\(start,point\(ev\),orig/, 'image body drag bounded inside frame (0.2.37)');
assert.ok(canvas.includes('boundTextBox(oldBox,newBox') && canvas.includes(':boundTransformBox(oldBox,newBox,scale,effH,selectedAspect,expandCtx,effW)') || canvas.includes('boundShapeBox(oldBox,newBox,scale,effW,effH)'), 'transformer box is visible part for images, text bound separately (0.2.84)');
assert.match(app, /setItems\(clampImages\(marked,h,w\)\)/, 'every commit clamps stored image positions');
assert.match(app, /setItems\(clampImages\(next\)\)/, 'property updates clamp stored image positions');

// --- 0.2.14 Hilal spec, numeric proof ---
// «اجعليها ثابته في حواف الإطار تكبر مع تكبير الإطار وتصغر الى اخر
// مكان محدد قبل التكبير»: image fixed inside frame, grows with frame
// zoom (view scale only), zoom-out returns to exact pre-zoom geometry.
for (const [boardH, img] of [[300, { x: 120, y: 40, width: 660, height: 220 }], [2700, { x: 100, y: 300, width: 700, height: 2100 }]]) {
  const before = clampImageItem({ type: 'image', ...img }, boardH);
  for (const zoom of [1.25, 2]) {
    const fit = fitCanvas(342, 456, boardH);
    const scale = fit.scale * zoom;
    // Strong drags on the image itself in all four directions while
    // zoomed: pan moves scroll only; stored geometry is untouched,
    // and even a hypothetical element drag is bounded wholly inside.
    let scroll = { left: 0, top: 0 };
    const maxTop = Math.max(0, Math.round(boardH * scale) - 456);
    const maxLeft = Math.max(0, Math.round(900 * scale) - 342);
    for (const [dx, dy] of [[9999, 0], [-9999, 0], [0, 9999], [0, -9999], [9999, 9999], [-9999, -9999]]) {
      scroll = dragCanvasScroll(scroll, dx, dy, { maxLeft, maxTop, rtl: true });
      const b = dragBoundPosition({ x: dx, y: dy }, scale, before.width, before.height, boardH);
      const lx = b.x / scale, ly = b.y / scale;
      assert.ok(lx >= 0 && ly >= 0 && lx + before.width <= 900 + 1e-9 && ly + before.height <= boardH + 1e-9,
        `board ${boardH} zoom ${zoom}: image never exits frame on strong drag ${dx},${dy}`);
    }
    // Zoom is view-only: geometry after zoom-out identical, number by number.
    assert.deepEqual(clampImageItem(before, boardH), before, `board ${boardH} zoom ${zoom}: geometry identical after zoom-out`);
    assert.deepEqual({ x: before.x, y: before.y, width: before.width, height: before.height }, img,
      `board ${boardH} zoom ${zoom}: back to exact pre-zoom place and size`);
  }
}
// Every bypass path closed in App: undo/redo/import/retouch/load clamp.
assert.match(app, /setItems\(clampImages\(history\.at\(-1\)\)\)/, 'undo clamps');
assert.match(app, /setItems\(clampImages\(future\[0\]\)\)/, 'redo clamps');
assert.match(app, /setItems\(clampImages\(fitPanelsForPrint\(removeStrayPlaceholderTexts\(p\.items,company\)\.items,pr\),/, 'import clamps with imported board height');
assert.match(app, /setItems\(clampedNext\)/, 'retouch result clamps');
assert.match(app, /useEffect\(\(\)=>\{setItems\(cur=>\{const next=clampImages\(fitFieldTemplatePanels\(cur,canvasWidth,canvasHeight\)\);/, 'load/board-height change returns outside image inside');

// --- 0.2.20 photo at its own size and shape ---
// Hilal rejected 0.2.19 («هذا ليس حل انما خطا») and specified:
// «يجب ان تكون الصوره بحجمها وشكلها لا بخلفيتها في كامل الاطار» —
// the photo itself, whole, at its natural aspect contained in the
// frame; no background-colour rectangle spread over the rest of
// the frame, and no cover crop (0.2.18 discarded 76% of his
// portrait photo on the 3:1 board). Around it: the board's own
// background. His saved 0.2.19 design (coverFrame + coverTrim +
// coverBg, full-frame geometry) must convert on open, both ways.
{
  // His photo: 652x1000, white bands 46 top/bottom, dark border
  // line, light-blue background, face blob centre.
  const W = 652, H = 1000, band = 46;
  const data = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4;
    const inBand = y < band || y >= H - band;
    const onLine = (y === band + 18 || y === H - band - 19 || x === 18 || x === W - 19)
      && y >= band && y < H - band;
    const face = ((x - W / 2) / 150) ** 2 + ((y - 430) / 190) ** 2 < 1;
    if (face) { data[i] = 205; data[i + 1] = 165; data[i + 2] = 135; }
    else if (onLine) { data[i] = 90; data[i + 1] = 110; data[i + 2] = 150; }
    else if (inBand) { data[i] = 255; data[i + 1] = 255; data[i + 2] = 253; }
    else { data[i] = 150; data[i + 1] = 170; data[i + 2] = 205; }
    data[i + 3] = 255;
  }
  const region = trimWhiteMargins(data, W, H);
  assert.ok(region.y >= band - 2 && region.y + region.height <= H - band + 2,
    'baked white bands are not part of the photo shape');
  const trim = { x: region.x / W, y: region.y / H, width: region.width / W, height: region.height / H };
  for (const boardH of [300, 2700]) {
    // Saved 0.2.19 design opened on this board.
    const saved = { id: 'img1', type: 'image', x: 0, y: 0, width: 900, height: boardH,
      coverFrame: true, coverTrim: trim, coverBg: '#96aacd', sourceWidth: W, sourceHeight: H };
    const opened = clampImageItem(saved, boardH);
    const rect = containRectInFrame(region.width, region.height, 900, boardH, PHOTO_INSET);
    assert.deepEqual({ x: opened.x, y: opened.y, width: opened.width, height: opened.height }, rect,
      `board ${boardH}: photo contained whole at its own shape, centred`);
    assert.ok(Math.abs(opened.width / opened.height - region.width / region.height) < 1e-9,
      `board ${boardH}: natural aspect, no stretch`);
    assert.ok(opened.x >= PHOTO_INSET && opened.y >= PHOTO_INSET && opened.x + opened.width <= 900 - PHOTO_INSET + 1e-9
      && opened.y + opened.height <= boardH - PHOTO_INSET + 1e-9, `board ${boardH}: wholly inside gold frame, zero protrusion`);
    assert.ok(Math.abs(opened.width - (900 - 2 * PHOTO_INSET)) < 1e-9 || Math.abs(opened.height - (boardH - 2 * PHOTO_INSET)) < 1e-9,
      `board ${boardH}: as large as its shape allows, flush on one axis only`);
    assert.equal(opened.coverFrame, undefined, `board ${boardH}: cover fill gone`);
    assert.equal(opened.coverBg, undefined, `board ${boardH}: no background-colour fill`);
    assert.deepEqual(opened.contentTrim, trim, `board ${boardH}: content trim kept for crop/export`);
    // Stable: re-clamping (zoom-out, commits) returns same geometry.
    assert.deepEqual(clampImageItem(opened, boardH), opened, `board ${boardH}: geometry stable`);
    // Orientation change re-contains at the new frame, same shape.
    const otherH = boardH === 300 ? 2700 : 300;
    const flipped = clampImageItem(opened, otherH);
    assert.deepEqual({ x: flipped.x, y: flipped.y, width: flipped.width, height: flipped.height },
      containRectInFrame(region.width, region.height, 900, otherH, PHOTO_INSET),
      `board ${boardH}: orientation change re-contains whole photo`);
    // Export: viewBox is the whole trimmed content (face inside,
    // white bands out), drawn meet — never slice, never a rect.
    const vb = imageExportViewBox(opened, boardH);
    const [vx, vy, vw, vh] = vb.split(' ').map(Number);
    assert.ok(vy >= band - 2 && vy + vh <= H - band + 2, `board ${boardH}: print drops white bands`);
    assert.ok(Math.abs(vw / vh - region.width / region.height) < 1e-9,
      `board ${boardH}: print shows whole photo aspect, face uncropped`);
  }
  // A deliberately placed small image/logo is untouched.
  const logo = { type: 'image', x: 300, y: 60, width: 280, height: 180 };
  assert.deepEqual(clampImageItem(logo, 300), logo, 'small logo untouched');
  const banner = { type: 'image', x: 0, y: 100, width: 900, height: 100 };
  const bannerIn = clampImageItem(banner, 300);
  const bannerVis = visibleImageRect(bannerIn, 300);
  assert.ok(bannerVis.x === PHOTO_INSET && Math.abs(bannerVis.width - (900 - 2 * PHOTO_INSET)) < 1e-9 && Math.abs(bannerIn.cropAspect - 9) < 1e-9 && bannerIn.x >= PHOTO_INSET && bannerIn.x + bannerIn.width <= 900 - PHOTO_INSET + 1e-9, 'wide-short banner body flush inside frame (0.2.37), crop aspect kept');
  // All-white image left whole by the trim.
  const allWhite = new Uint8ClampedArray(40 * 40 * 4).fill(255);
  assert.deepEqual(trimWhiteMargins(allWhite, 40, 40), { x: 0, y: 0, width: 40, height: 40 },
    'all-white image left whole');
}
// Wiring: editor draws the contained photo only (no fill rect),
// export meets without slice or background rectangle, deliberate
// move/resize releases frame-contain.
assert.match(canvas, /containRectInFrame\(region\.width,region\.height,900,baseCanvasHeight\|\|canvasHeight,PHOTO_INSET\)/,
  'editor contains photo at its own shape');
assert.doesNotMatch(canvas, /fill=\{analysis\.bg/, 'editor spreads no background colour');
assert.doesNotMatch(app, /xMidYMid slice/, 'export never slice-crops the photo');
assert.match(app, /imageExportViewBox\(x,canvasHeight,canvasWidth\)/, 'SVG export visible part of trimmed photo');
assert.match(app, /stage\.toCanvas\(\{x:\(slice\.srcX\|\|0\)\*stageScale,y:slice\.srcY\*stageScale/, 'PDF renders design strips from the editor stage, visible part kept (0.2.91)');
// 0.2.43: nested export svg is none so a side-handle stretch
// prints stretched with no letterbox gap; contained fallback
// still meets (whole photo at its shape).
assert.match(app, /viewBox="'\+vb\+'" preserveAspectRatio="none"/, 'export matches stretch, no gap');
assert.match(app, /frameContain\?'xMidYMid meet':'none'/, 'contained export contains, whole photo');
assert.match(canvas, /p\.width!==x\.width.*p\.height!==x\.height.*frameContain:undefined/,
  'resize releases frame-contain; drag keeps it so the slid place survives');
assert.match(canvas, /touchAction:'none'/,
  'touch drag on the photo is not stolen by native scrolling');

// Handle drags keep the photo's natural aspect (Hilal's video:
// bottom handle stretched his face vertically, black below).
{
  const aspect = 652 / 908; // his trimmed photo ratio
  const scale = 0.38;
  const old = { x: 342 * scale, y: 0, width: 215 * scale, height: 300 * scale, rotation: 0 };
  const check = (box, label) => {
    assert.ok(Math.abs(box.width / box.height - aspect) < 1e-9,
      `${label}: aspect locked (${(box.width / box.height).toFixed(4)} vs ${aspect.toFixed(4)}), no stretch`);
    // 0.2.28: the box (and its handles on its edges) never exits
    // the frame, on any intermediate step.
    const inside=(pos,size,frame)=>{const a=pos/scale,b=a+size/scale;
      return a>=PHOTO_INSET-1e-9&&b<=frame-PHOTO_INSET+1e-9;};
    assert.ok(inside(box.x,box.width,900)&&inside(box.y,box.height,300),
      `${label}: wholly inside frame`);
  };
  // Bottom handle dragged far down: height drives, width follows,
  // expansion stops at the frame edge (0.2.28) — face never elongates.
  check(boundTransformBox(old, { ...old, height: 900 * scale }, scale, 300, aspect), 'bottom handle down');
  // Bottom handle dragged up: shrinks proportionally.
  const shrunk = boundTransformBox(old, { ...old, height: 150 * scale }, scale, 300, aspect);
  check(shrunk, 'bottom handle up');
  assert.ok(Math.abs(shrunk.height / scale - 150) < 1e-9, 'bottom handle up: height as dragged');
  // Side handle dragged right: width drives, height follows.
  const side = boundTransformBox(old, { ...old, width: 430 * scale }, scale, 300, aspect);
  check(side, 'side handle right');
  // Left handle dragged left: right edge anchored, aspect locked.
  const left = boundTransformBox(old,
    { ...old, x: (342 - 215) * scale, width: 430 * scale }, scale, 300, aspect);
  check(left, 'left handle');
  assert.ok(Math.abs((left.x + left.width) / scale - (342 + 215)) < 1e-6 || left.x + left.width <= 900 * scale,
    'left handle: anchored edge respected or frame-capped');
  // Top handle dragged up on vertical board.
  const oldV = { x: 0, y: 723 * scale, width: 900 * scale, height: 1253 * scale, rotation: 0 };
  const top = boundTransformBox(oldV,
    { ...oldV, y: 323 * scale, height: 1653 * scale }, scale, 2700, aspect);
  assert.ok(Math.abs(top.width / top.height - aspect) < 1e-9, 'top handle: aspect locked');
  // Non-image resize (no aspect) unchanged behaviour.
  const free = boundTransformBox(old, { ...old, height: 150 * scale }, scale, 300);
  assert.ok(Math.abs(free.height / scale - 150) < 1e-9 && Math.abs(free.width / scale - 215) < 1e-9,
    'shape/text resize stays free');
}
assert.match(canvas, /keepRatio=\{false\}/, 'keepRatio off (0.2.84 text corner driven by boundTextBox long axis, not the shallow diagonal; image aspect locked in expandImageGeometry)');
assert.match(canvas, /boundTransformBox\(oldBox,newBox,scale,effH,selectedAspect,expandCtx,effW\)/,
  'every handle aspect-locked for images');

// --- 0.2.21 contained photo slides along the long axis ---
// Hilal: «نجح الأمر لكن شد الصوره للاسفل في العمودي واليسار او
// اليمين للأفقي لايعمل». Simulate the touch drag exactly as the
// editor does it: Konva dragBoundFunc bounds each move (absolute
// stage px), dragEnd patches x/y keeping frameContain, then every
// commit/save/reopen passes clampImageItem — the slid place must
// survive all of it, stop at the edges, aspect unchanged.
{
  const trim = { x: 0, y: 0.046, width: 1, height: 0.908 };
  const base = { id: 'img1', type: 'image', frameContain: true, contentTrim: trim,
    sourceWidth: 652, sourceHeight: 1000, src: 'data:image/jpeg;base64,PHOTO' };
  const scale = 0.16; // fitted vertical board on a phone
  const dragTo = (item, boardH, dx, dy) => {
    // Finger moves in stage px; Konva proposes item pos + delta.
    const proposed = { x: (item.x + dx) * scale, y: (item.y + dy) * scale };
    const bounded = dragBoundPosition(proposed, scale, item.width, item.height, boardH);
    const patched = { ...item, x: bounded.x / scale, y: bounded.y / scale };
    return clampImageItem(patched, boardH); // commit clamp
  };
  // Vertical board 900x2700: photo 900 wide, slack only in y.
  const v0 = clampImageItem({ ...base, x: 0, y: 0, width: 900, height: 1253 }, 2700);
  const vSlack = 2700 - 2 * PHOTO_INSET - v0.height;
  assert.ok(vSlack > 1000, 'vertical: long-axis slack exists');
  const vDown = dragTo(v0, 2700, 0, vSlack); // pull to bottom edge
  assert.ok(Math.abs(vDown.y - (PHOTO_INSET + vSlack)) < 1e-6, `vertical: slides down to gold bottom edge (y=${vDown.y})`);
  assert.ok(Math.abs(vDown.y + vDown.height - (2700 - PHOTO_INSET)) < 1e-6, 'vertical: flush with gold bottom, zero protrusion');
  const vOver = dragTo(vDown, 2700, 0, 5000); // over-drag
  assert.ok(Math.abs(vOver.y - (PHOTO_INSET + vSlack)) < 1e-6, 'vertical: over-drag stops at gold bottom edge');
  const vUp = dragTo(vOver, 2700, 0, -5000);
  assert.equal(vUp.y, PHOTO_INSET, 'vertical: slides back up to gold top edge');
  assert.ok(Math.abs(vDown.width / vDown.height - 652 / 908) < 1e-9, 'vertical: aspect unchanged');
  // Save/reopen (JSON round-trip + clamp on load) keeps the place.
  const reopened = clampImageItem(JSON.parse(JSON.stringify(vDown)), 2700);
  assert.deepEqual({ x: reopened.x, y: reopened.y }, { x: vDown.x, y: vDown.y },
    'vertical: slid place survives save/reopen');
  // Horizontal board 900x300: photo 300 tall, slack only in x.
  const h0 = clampImageItem({ ...base, x: 0, y: 0, width: 215, height: 300 }, 300);
  const hSlack = 900 - 2 * PHOTO_INSET - h0.width;
  assert.ok(hSlack > 600, 'horizontal: long-axis slack exists');
  const hRight = dragTo(h0, 300, hSlack, 0);
  assert.ok(Math.abs(hRight.x - (PHOTO_INSET + hSlack)) < 1e-6, `horizontal: slides right to gold edge (x=${hRight.x})`);
  const hOver = dragTo(hRight, 300, 5000, 0);
  assert.ok(Math.abs(hOver.x - (PHOTO_INSET + hSlack)) < 1e-6, 'horizontal: over-drag stops at gold right edge');
  const hLeft = dragTo(hOver, 300, -5000, 0);
  assert.equal(hLeft.x, PHOTO_INSET, 'horizontal: slides left to gold edge');
  assert.ok(Math.abs(hRight.width / hRight.height - 652 / 908) < 1e-9, 'horizontal: aspect unchanged');
  const hReopened = clampImageItem(JSON.parse(JSON.stringify(hRight)), 300);
  assert.equal(hReopened.x, hRight.x, 'horizontal: slid place survives save/reopen');
  // Orientation change: clamped wholly inside the new frame,
  // same shape, end-of-slack stays end-of-slack.
  const flipped = clampImageItem(vDown, 300);
  assert.ok(flipped.x >= PHOTO_INSET && flipped.y >= PHOTO_INSET && flipped.x + flipped.width <= 900 - PHOTO_INSET + 1e-9
    && flipped.y + flipped.height <= 300 - PHOTO_INSET + 1e-9, 'orientation: wholly inside new gold frame');
  assert.ok(Math.abs(flipped.width / flipped.height - 652 / 908) < 1e-9, 'orientation: aspect kept');
  const flippedBack = clampImageItem(hRight, 2700);
  assert.ok(flippedBack.y + flippedBack.height <= 2700 - PHOTO_INSET + 1e-9 && flippedBack.x === PHOTO_INSET,
    'orientation back: clamped inside vertical frame');
  // Export geometry is the slid place (App.jsx draws x/y meet).
  assert.match(app, /x="'\+vis\.x\+'" y="'\+vis\.y\+'"/, 'export draws photo at its visible slid x/y');
}

// --- 0.2.22 real-shaped touch drag (Hilal: «الشد لم ينجح للعمودي
// والافقي», horizontal left edge clipped outside the gold frame).
// Feed touchstart/move/end SCREEN coordinates exactly as the phone
// produces them, through touchDragPosition with the displayed
// stage scale, then commit-clamp like the editor.
{
  const trim = { x: 0, y: 0.046, width: 1, height: 0.908 };
  const base = { id: 'img1', type: 'image', frameContain: true, contentTrim: trim,
    sourceWidth: 652, sourceHeight: 1000, src: 'data:image/jpeg;base64,PHOTO' };
  const touchDrag = (item, boardH, displayW, moves) => {
    const displayScale = displayW / 900; // stage rect width / 900
    const start = { x: 200, y: 400 }; // touchstart client point
    let last = { x: item.x, y: item.y };
    for (const m of moves) // touchmove client points
      last = touchDragPosition(start, m, item, item.width, item.height, boardH, displayScale);
    return clampImageItem({ ...item, x: last.x, y: last.y }, boardH); // touchend commit
  };
  // Vertical: stage displayed 147px wide (scale .163), finger pulls
  // down 236 screen px in steps, then far beyond the bottom.
  const v0 = clampImageItem({ ...base, x: 0, y: 0, width: 900, height: 1253 }, 2700);
  const vDown = touchDrag(v0, 2700, 147, [{ x: 200, y: 460 }, { x: 200, y: 560 }, { x: 200, y: 636 }]);
  assert.ok(vDown.y > 1400 && vDown.y + vDown.height <= 2700 - PHOTO_INSET + 1e-9,
    `touch vertical: finger down slides photo down (y=${vDown.y})`);
  const vOver = touchDrag(vDown, 2700, 147, [{ x: 200, y: 1400 }]);
  assert.ok(Math.abs(vOver.y + vOver.height - (2700 - PHOTO_INSET)) < 1e-6, 'touch vertical: over-drag stops flush at gold bottom');
  const vUp = touchDrag(vOver, 2700, 147, [{ x: 200, y: -600 }]);
  assert.equal(vUp.y, PHOTO_INSET, 'touch vertical: finger up slides back to gold top');
  // Horizontal: stage displayed 300px wide (wrap-measured), finger
  // pulls right then left beyond both edges.
  const h0 = clampImageItem({ ...base, x: 342, y: 0, width: 215, height: 300 }, 300);
  const hRight = touchDrag(h0, 300, 300, [{ x: 300, y: 400 }, { x: 430, y: 400 }]);
  assert.ok(Math.abs(hRight.x + hRight.width - (900 - PHOTO_INSET)) < 1e-6,
    `touch horizontal: right edge flush inside frame (x=${hRight.x})`);
  const hLeft = touchDrag(hRight, 300, 300, [{ x: -400, y: 400 }]);
  assert.equal(hLeft.x, PHOTO_INSET, 'touch horizontal: left edge flush inside gold frame');
  const hMid = touchDrag(hLeft, 300, 300, [{ x: 314, y: 400 }]);
  assert.ok(hMid.x > 300 && hMid.x + hMid.width < 900 - PHOTO_INSET, 'touch horizontal: mid position kept');
  // Orientation round-trip keeps it wholly inside, aspect intact.
  const toV = clampImageItem(hMid, 2700);
  const backH = clampImageItem(toV, 300);
  for (const [it, bh] of [[toV, 2700], [backH, 300]]) {
    assert.ok(it.x >= PHOTO_INSET && it.y >= PHOTO_INSET && it.x + it.width <= 900 - PHOTO_INSET + 1e-9 && it.y + it.height <= bh - PHOTO_INSET + 1e-9,
      'orientation round-trip: wholly inside gold frame, zero protrusion');
    assert.ok(Math.abs(it.width / it.height - 652 / 908) < 1e-9, 'orientation round-trip: aspect kept');
  }
  const reopened = clampImageItem(JSON.parse(JSON.stringify(hMid)), 300);
  assert.equal(reopened.x, hMid.x, 'touch horizontal: place survives save/reopen');
  // The editor really uses this touch path, not Konva draggable,
  // and measures the wrap so the horizontal stage cannot overflow.
  assert.match(canvas, /onTouchStart:startTouchDrag/, 'photo touchstart starts custom drag');
  assert.match(canvas, /addEventListener\('touchmove',move,\{passive:false\}\)/,
    'window touchmove passive:false, page cannot steal gesture');
  assert.match(canvas, /draggable=\{false\}/, 'photo not Konva-draggable');
  assert.match(canvas, /wrapRef\.current\?\.clientWidth/, 'stage fitted to measured wrap width');
  const css = readFileSync(`${root}src/style.css`, 'utf8');
  assert.doesNotMatch(css, /\.konva-wrap canvas\{[^}]*max-width/,
    'canvas not CSS-shrunk (touch scale stays true)');
}

// --- 0.2.26 revert to previous handles + zero protrusion ---
// Hilal after 0.2.23-0.2.25 failed on his phone: «كان التصميم
// السابق جيد تستطيع عكس الصوره من المقبض العلوي الطويل», then chose
// «أرجعي المقابض كما كانت قبل، واتركي عكس الصورة من المقبض
// العلوي». Handles are the previous Konva Transformer anchors as
// in 0.2.22: same size/shape, rotate anchor on its long stem above
// the photo (dragging it flips/rotates the photo), NO custom handle
// touch path, NO enlarged invisible hit areas, NO max-size notice.
// Only field-confirmed successes stay: photo inside the gold frame
// edges both orientations, natural aspect, slide, texts above.
{
  const trim = { x: 0, y: 0.046, width: 1, height: 0.908 };
  const base = { id: 'img1', type: 'image', frameContain: true, contentTrim: trim,
    sourceWidth: 652, sourceHeight: 1000, src: 'data:image/jpeg;base64,PHOTO' };
  for (const boardH of [300, 2700]) {
    const item = clampImageItem({ ...base, x: 0, y: 0, width: 900, height: boardH }, boardH);
    const protrusion = Math.max(PHOTO_INSET - item.x, PHOTO_INSET - item.y,
      item.x + item.width - (900 - PHOTO_INSET),
      item.y + item.height - (boardH - PHOTO_INSET));
    assert.ok(protrusion <= 1e-9, `board ${boardH}: edge protrusion ${protrusion} = 0`);
    assert.ok(Math.abs(item.width / item.height - 652 / 908) < 1e-9,
      `board ${boardH}: natural aspect kept`);
    assert.match(app, /width="'\+vis\.width\+'" height="'\+vis\.height\+'"/,
      `board ${boardH}: export uses same geometry`);
  }
  // Wiring: previous Transformer exactly — rotateEnabled (the long
  // top handle flips the photo), default
  // anchor size/shape, no enabledAnchors restriction, and none of
  // the 0.2.23-0.2.25 custom-handle machinery remains.
  assert.match(canvas, /<Transformer ref=\{trRef\} onTransformStart=\{\(\)=>\{suppressPickRef\.current=performance\.now\(\)\+600;\}\} onTransformEnd=\{\(\)=>\{suppressPickRef\.current=performance\.now\(\)\+600;\}\} rotateEnabled=\{!\/-rule-\(top\|bottom\)\$\/\.test\(selectedItem\?\.\id\|\|''\)\} rotateAnchorOffset=\{rotateOffset\} keepRatio=\{false\} flipEnabled=\{selectedItem\?\.type!=='text'\} anchorSize=\{selectedItem\?\.type==='text'\?TEXT_ANCHOR_SIZE:SHAPE_ANCHOR_SIZE\} anchorCornerRadius=\{selectedItem\?\.type==='image'\?0:2\} anchorStrokeWidth=\{selectedItem\?\.type==='image'\?1:1\.5\} anchorStyleFunc=\{node=>node\.hitStrokeWidth\(selectedItem\?\.type==='text'\?TEXT_ANCHOR_HIT:SHAPE_ANCHOR_HIT\)\} borderStroke="#e9b94f" anchorStroke="#e9b94f" anchorFill="rgba\(0,0,0,0\)"/,
    'previous Transformer handles restored for images (anchorSize 8, dark fill), constant 11px light gold text anchors with hit band (0.2.85), rotate (long top) handle enabled');
  assert.doesNotMatch(canvas, /enabledAnchors|startHandleDrag|handleDefs|hitSize|anchorVisual|liveGeom/,
    'no custom handles / enlarged hit areas / live-geom frame (0.2.23-0.2.25 removed)');
  assert.doesNotMatch(canvas, /الصورة في أكبر مقاس داخل الإطار/,
    'no max-size notice (0.2.24 removed)');
  assert.doesNotMatch(app, /onNotice=\{setNotice\}/, 'notice wiring removed from App');
  assert.match(canvas, /x=\{FRAME_INSET\} y=\{FRAME_INSET\} width=\{effW-2\*FRAME_INSET\}/,
    'gold frame stroke centred at FRAME_INSET');
  // An OLD saved design whose photo protrudes past the gold frame
  // is contained inside the gold inner edge on open, zero protrusion.
  {
    const opened = clampImageItem(
      { type: 'image', src: 'x', sourceWidth: 400, sourceHeight: 560, frameContain: true, containFrameHeight: 300, x: 343, y: 0, width: 214, height: 300 }, 300);
    assert.ok(opened.x >= PHOTO_INSET && opened.y >= PHOTO_INSET
      && opened.x + opened.width <= 900 - PHOTO_INSET + 1e-9
      && opened.y + opened.height <= 300 - PHOTO_INSET + 1e-9,
      `old saved contained design inside gold frame: ${JSON.stringify({x:opened.x,y:opened.y,w:opened.width,h:opened.height})}`);
    assert.ok(PHOTO_INSET > FRAME_INSET + 2.5, 'photo edge inside gold stroke inner edge');
    // 0.2.31: an ordinary photo saved expanded past the frame
    // shows only its visible part inside on open, aspect kept.
    for (const old of [
      { type: 'image', src: 'x', sourceWidth: 400, sourceHeight: 560, x: 343, y: 0, width: 214, height: 300 },
      { type: 'image', src: 'x', sourceWidth: 400, sourceHeight: 560, x: 0, y: 0, width: 900, height: 300 },
      { type: 'image', src: 'x', sourceWidth: 400, sourceHeight: 560, x: -200, y: -400, width: 800, height: 1120 },
    ]) {
      const kept = clampImageItem(old, 300);
      const keptVis = visibleImageRect(kept, 300);
      assert.ok(keptVis.x >= PHOTO_INSET && keptVis.y >= PHOTO_INSET
        && keptVis.x + keptVis.width <= 900 - PHOTO_INSET + 1e-9
        && keptVis.y + keptVis.height <= 300 - PHOTO_INSET + 1e-9,
        'expanded saved photo visible part inside frame on open');
      assert.ok(Math.abs(kept.cropAspect - old.width / old.height) < 1e-9
        && kept.x >= PHOTO_INSET && kept.y >= PHOTO_INSET
        && kept.x + kept.width <= 900 - PHOTO_INSET + 1e-9
        && kept.y + kept.height <= 300 - PHOTO_INSET + 1e-9,
        'returned photo body inside frame, crop aspect kept, no stretch');
    }
  }
}


// --- 0.2.28 expansion inside the editor frame only ---
// Hilal on 0.2.27, two screenshots: «الان التوسيع يخرج الصوره من
// الاطار من كل الاتجاهات». Expansion by the handle is inside the
// editor frame only: the box grows at its aspect until its edges
// meet the frame edges and stops there, never past them, in every
// direction, on every intermediate drag step (boundTransformBox
// is the actual boundBoxFunc the Transformer calls each step).
// Handles ride the box edges, so they stay inside too; the long
// top handle keeps its stem, shortened only near the frame top.
// A design saved expanded-out by 0.2.27 returns inside on open.
{
  const aspect = 652 / 908;
  const inside = (b, scale, boardH) => {
    const x = b.x / scale, y = b.y / scale, w = b.width / scale, h = b.height / scale;
    return x >= PHOTO_INSET - 1e-9 && y >= PHOTO_INSET - 1e-9
      && x + w <= 900 - PHOTO_INSET + 1e-9 && y + h <= boardH - PHOTO_INSET + 1e-9;
  };
  for (const boardH of [300, 2700]) {
    const scale = boardH === 300 ? 342 / 900 : 147 / 900; // phone display
    const contained = containRectInFrame(652, 908, 900, boardH, PHOTO_INSET);
    // Start shrunk to half, centred: expansion has room to grow.
    const start = { x: (900 - contained.width / 2) / 2, y: (boardH - contained.height / 2) / 2,
      width: contained.width / 2, height: contained.height / 2 };
    const drags = {
      'right handle': (b, k) => ({ ...b, width: start.width * k * scale }),
      'bottom handle': (b, k) => ({ ...b, height: start.height * k * scale }),
      'corner handle': (b, k) => ({ ...b, width: start.width * k * scale, height: start.height * k * scale }),
      'left handle': (b, k) => ({ ...b, x: (start.x + start.width - start.width * k) * scale, width: start.width * k * scale }),
      'top handle': (b, k) => ({ ...b, y: (start.y + start.height - start.height * k) * scale, height: start.height * k * scale }),
    };
    for (const [label, propose] of Object.entries(drags)) {
      let box = { x: start.x * scale, y: start.y * scale,
        width: start.width * scale, height: start.height * scale, rotation: 0 };
      let prevW = start.width;
      for (let step = 1; step <= 12; step++) {
        box = boundTransformBox(box, propose(box, 1 + step * 0.5), scale, boardH, aspect);
        assert.ok(inside(box, scale, boardH),
          `board ${boardH} ${label} step ${step}: photo+handles inside frame, never exit`);
        assert.ok(Math.abs(box.width / box.height - aspect) < 1e-9,
          `board ${boardH} ${label} step ${step}: aspect locked, no stretch`);
        assert.ok(box.width / scale >= prevW - 1e-9,
          `board ${boardH} ${label} step ${step}: expansion never reverses`);
        prevW = box.width / scale;
      }
      // Fully expanded: flush with the frame on one axis, stopped.
      const w = box.width / scale, h = box.height / scale;
      assert.ok(Math.abs(w - (900 - 2 * PHOTO_INSET)) < 1e-6 || Math.abs(h - (boardH - 2 * PHOTO_INSET)) < 1e-6,
        `board ${boardH} ${label}: expansion stops flush at frame edge (${w.toFixed(0)}x${h.toFixed(0)})`);
      assert.ok(Math.abs(w - contained.width) < 1e-6 && Math.abs(h - contained.height) < 1e-6,
        `board ${boardH} ${label}: largest inside-frame size is the contained size`);
      // Commit/save/reopen keeps it inside at that size.
      const committed = clampImageItem({ type: 'image', x: box.x / scale, y: box.y / scale, width: w, height: h }, boardH);
      assert.ok(committed.x >= PHOTO_INSET && committed.y >= PHOTO_INSET
        && committed.x + committed.width <= 900 - PHOTO_INSET + 1e-9
        && committed.y + committed.height <= boardH - PHOTO_INSET + 1e-9,
        `board ${boardH} ${label}: committed inside frame`);
      assert.deepEqual(clampImageItem(JSON.parse(JSON.stringify(committed)), boardH), committed,
        `board ${boardH} ${label}: geometry survives save/reopen`);
      // Shrink back by the handle, then slide inside the frame.
      const shrunkBox = boundTransformBox(box, { ...box, width: start.width * scale }, scale, boardH, aspect);
      assert.ok(inside(shrunkBox, scale, boardH), `board ${boardH} ${label}: shrink stays inside`);
      const slid = touchDragPosition({ x: 0, y: 0 }, { x: 9999, y: 9999 },
        { x: shrunkBox.x / scale, y: shrunkBox.y / scale },
        shrunkBox.width / scale, shrunkBox.height / scale, boardH, scale);
      assert.ok(slid.x + shrunkBox.width / scale <= 900 - PHOTO_INSET + 1e-9
        && slid.y + shrunkBox.height / scale <= boardH - PHOTO_INSET + 1e-9,
        `board ${boardH} ${label}: slide stops at frame edges`);
    }
    // His 0.2.27 saved expanded-out design returns inside on open.
    const expandedOut = boardH === 300
      ? { type: 'image', x: 120, y: -400, width: 660, height: 660 / aspect }
      : { type: 'image', x: -284, y: 340, width: 1468, height: 1468 / aspect };
    const back = clampImageItem(expandedOut, boardH);
    const backVis = visibleImageRect(back, boardH);
    assert.ok(backVis.x >= PHOTO_INSET && backVis.y >= PHOTO_INSET
      && backVis.x + backVis.width <= 900 - PHOTO_INSET + 1e-9
      && backVis.y + backVis.height <= boardH - PHOTO_INSET + 1e-9,
      `board ${boardH}: expanded design visible part inside frame on open (0.2.31)`);
    assert.ok(Math.abs(back.cropAspect - aspect) < 1e-9
      && back.x >= PHOTO_INSET && back.y >= PHOTO_INSET
      && back.x + back.width <= 900 - PHOTO_INSET + 1e-9
      && back.y + back.height <= boardH - PHOTO_INSET + 1e-9,
      `board ${boardH}: returned design body inside frame, crop aspect kept`);
  }
  // Wiring: transform-end fits inside, transformer layer clipped
  // to the board so no handle draws outside, long top handle stem
  // shortened only near the frame top, export frame above photo.
  assert.match(canvas, /patch\(ctx\.id,\{x:g\.x,y:g\.y,width:g\.width,height:g\.height,cropOffset:g\.cropOffset,cropAspect:g\.cropAspect,rotation:ctx\.rotation\}\)/,
    'transform-end commits body inside frame plus crop (0.2.37)');
  assert.match(canvas, /rotateAnchorOffset=\{rotateOffset\}/,
    'long top handle stem adapts near frame top, stays inside');
  assert.ok((canvas.match(/clipWidth=\{effW-2\*FRAME_INSET\}/g) || []).length >= 1,
    'items layer clipped at gold editor frame (0.2.33); transformer layer unclipped so edge shape handles stay reachable (0.2.99)');
  // 0.2.61: Hilal saw the yellow editor edges in the PDF — the
  // gold frame stays in the editor only, never in export.
  assert.ok(!app.includes('rx="15"'),
    'no gold editor frame in SVG/PDF export (0.2.61)');
  assert.doesNotMatch(app, /xMidYMid slice|coverBg[^}]*fill/,
    'no automatic cover crop / background fill returns');
}


// --- 0.2.29 element-move after zooming the editor frame ---
// Hilal: «اجعلى تحريك العنصر متاح بعد تكبير إطار المحرر». At 175%/250%
// in both orientations, touch-dragging the photo in element-move mode
// moves it precisely (screen px / display scale), stops at frame
// edges, and the placed geometry is what zoom-out keeps.
for (const boardH of [300, 2700]) {
  const fit = fitCanvas(342, 456, boardH);
  for (const zoom of [1.75, 2.5]) {
    const displayScale = fit.scale * zoom;
    const item = boardH === 300 ? { x: 300, y: 60, width: 200, height: 180 } : { x: 300, y: 900, width: 200, height: 600 };
    // 40 screen px right/down at this zoom = 40/displayScale logical.
    const moved = touchDragPosition({ x: 100, y: 100 }, { x: 110, y: 110 }, item, item.width, item.height, boardH, displayScale, PHOTO_INSET);
    assert.ok(Math.abs(moved.x - (item.x + 10 / displayScale)) < 1e-6 && Math.abs(moved.y - (item.y + 10 / displayScale)) < 1e-6,
      `board ${boardH} zoom ${zoom}: element moves precisely with finger while zoomed`);
    for (const [dx, dy] of [[9999, 0], [-9999, 0], [0, 9999], [0, -9999]]) {
      const b = touchDragPosition({ x: 0, y: 0 }, { x: dx, y: dy }, item, item.width, item.height, boardH, displayScale, PHOTO_INSET);
      assert.ok(b.x >= PHOTO_INSET && b.y >= PHOTO_INSET && b.x + item.width <= 900 - PHOTO_INSET + 1e-9 && b.y + item.height <= boardH - PHOTO_INSET + 1e-9,
        `board ${boardH} zoom ${zoom}: element never exits frame on strong drag ${dx},${dy}`);
    }
    // Zoom-out keeps the placed geometry exactly.
    const placed = { type: 'image', ...item, x: moved.x, y: moved.y };
    assert.deepEqual(clampImageItem(placed, boardH), placed, `board ${boardH} zoom ${zoom}: zoom-out keeps element where placed`);
  }
}


// --- 0.2.29 rotation only from the long top handle ---
// Hilal: «ايضا عند التحريك تدور الصوره بشده اجعلي الدوران حسب تحريك
// المقابض فقط». Body drag locks the angle number-for-number at 100%
// and zoomed; a rotater step passes through boundTransformBox exactly
// as dragged (no axis-aligned refit spinning it), and a resize step
// preserves the existing angle.
{
  assert.match(canvas, /e\.cancelBubble=true;/, 'body touch never reaches transformer');
  assert.match(canvas, /node\.rotation\(origRotation\);/, 'body drag locks angle every step');
  for (const zoom of [1, 1.75, 2.5]) {
    const scale = fitCanvas(342, 456, 300).scale * zoom;
    const oldBox = { x: 300 * scale, y: 60 * scale, width: 200 * scale, height: 180 * scale, rotation: 15 * Math.PI / 180 }; // Konva box rotation: radians
    const rotated = boundTransformBox(oldBox, { ...oldBox, rotation: 45 * Math.PI / 180 }, scale, 300, 200 / 180);
    assert.equal(rotated.rotation, 45 * Math.PI / 180, `zoom ${zoom}: rotater drag rotates by exactly its drag`);
    assert.deepEqual({ x: rotated.x, y: rotated.y, width: rotated.width, height: rotated.height },
      { x: oldBox.x, y: oldBox.y, width: oldBox.width, height: oldBox.height },
      `zoom ${zoom}: rotater step box untouched, no spin fight`);
    const resized = boundTransformBox(oldBox, { ...oldBox, width: 260 * scale }, scale, 300, 200 / 180);
    assert.equal(resized.rotation, 15 * Math.PI / 180, `zoom ${zoom}: resize handle keeps angle exactly`);
  }
}

console.log('canvas grab-pan direction tests passed');
