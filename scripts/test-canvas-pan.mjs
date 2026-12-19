// Grab-pan direction test (0.2.12): Hilal at 200% zoom reported
// «عند تحريك الإطار للاسفل تتحرك الصوره للأعلى» — dragging the frame
// down moved the image up, because the zoomed preview relied on native
// container scrolling (scroll down = board moves up). The board must
// follow the finger in all four directions. Content shift on screen is
// the negative of scroll position, so a drag of +dy must decrease
// scrollTop by dy (board moves down by dy), and likewise horizontally.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dragCanvasScroll, clampImageWithinFrame, fitImageWithinFrame, dragBoundPosition, boundTransformBox, clampImageItem, coverCrop, coverCropInRegion, coverViewBox, trimWhiteMargins, isFrameFillingImage, frameFillLayout, coverCropFraction, edgeBackgroundColor, coverExportLayout, COVER_MAX_CROP_FRACTION } from '../src/editor/canvasPan.js';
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
assert.match(canvas, /if\(!panMode\)\{if\(onStage\)setSelected\(null\);return;\}/, 'outside pan mode a stage press only deselects');
assert.match(canvas, /touchAction:zoom>1\?'none':'auto'/, 'native scroll off while zoomed');
assert.match(canvas, /const next=dragCanvasScroll\(pan,dx,dy,\{maxLeft:w\.scrollWidth-w\.clientWidth,maxTop:w\.scrollHeight-w\.clientHeight,rtl:getComputedStyle\(w\)\.direction==='rtl'\}\);w\.scrollLeft=next\.left;w\.scrollTop=next\.top;/, 'scroll follows grab helper with frame-edge bounds');
assert.match(canvas, /onDragMove:clampDrag/, 'image drag is clamped at frame edges while moving');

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
  assert.deepEqual(clampImageItem(item, 2700), { ...item, coverFrame: true }, `zoom ${zoom}: full-frame image geometry unmoved inside board while panning (0.2.15 cover flag only)`);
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
  const down = dragBoundPosition({ x: 0, y: 99999 }, scale, 900, 1200, 300);
  assert.equal(down.y, 0, `zoom ${zoom}: drag down hard, image top stays at frame top (no white strip)`);
  const up = dragBoundPosition({ x: 0, y: -99999 }, scale, 900, 1200, 300);
  assert.equal(Math.round(up.y / scale), 0, `zoom ${zoom}: fitted image cannot be dragged out at top`);
  assert.equal(down.x, 0, `zoom ${zoom}: full-width image cannot slide sideways`);
  const small = dragBoundPosition({ x: 99999, y: 99999 }, scale, 280, 180, 300);
  assert.deepEqual({ x: Math.round(small.x / scale), y: Math.round(small.y / scale) }, { x: 620, y: 120 }, `zoom ${zoom}: small image stops at right/bottom edges`);
  const smallNeg = dragBoundPosition({ x: -99999, y: -99999 }, scale, 280, 180, 300);
  assert.deepEqual(smallNeg, { x: 0, y: 0 }, `zoom ${zoom}: small image stops at left/top edges`);
}
// Transformer resize cannot push the box out or leave a gap either.
{
  const scale = fitCanvas(342, 456, 300).scale * 1.25;
  const box = boundTransformBox({}, { x: 0, y: 99999, width: 900 * scale, height: 1200 * scale, rotation: 0 }, scale, 300);
  assert.equal(box.y, 0, 'transform: oversized box fitted inside (225x300), y clamped to frame');
  assert.equal(box.height, 300 * scale, 'transform: box height capped at frame height');
  assert.ok(box.x + box.width <= 900 * scale + 1e-9, 'transform: box never crosses right edge');
  const box2 = boundTransformBox({}, { x: 99999, y: 99999, width: 280 * scale, height: 180 * scale, rotation: 0 }, scale, 300);
  assert.deepEqual({ x: Math.round(box2.x / scale), y: Math.round(box2.y / scale) }, { x: 620, y: 120 }, 'transform: box stops at right/bottom edges');
}
// A design saved by 0.2.12 with the image below the frame is clamped
// back inside on every commit path.
assert.deepEqual(clampImageItem({ type: 'image', x: 0, y: 300, width: 900, height: 1200 }, 300), { type: 'image', x: 0, y: 0, width: 225, height: 300 }, 'saved outside image fitted back wholly inside');
assert.deepEqual(clampImageItem({ type: 'text', x: 0, y: 9999 }, 300).y, 9999, 'text items untouched by image clamp');

// --- Wiring: modes separated, clip, frame on top ---
assert.match(canvas, /تحريك العرض/, 'view-pan mode button labelled');
assert.match(canvas, /تحريك العنصر/, 'element-move mode button labelled');
assert.match(canvas, /useEffect\(\(\)=>\{setMode\(zoom>1\?'pan':'move'\);\},\[zoom\]\);/, 'zooming in switches to view-pan, 100% back to element-move');
assert.match(canvas, /canDrag=\{!panMode\}/, 'elements not draggable while zoomed (image cannot be pulled out)');
assert.match(canvas, /const panMode=zoom>1;/, '0.2.14: zoomed is always view-pan, no element-move while zoomed');
assert.match(canvas, /modeBtn\('move','تحريك العنصر',zoom>1\)/, 'element-move button disabled while zoomed');
assert.match(canvas, /draggable=\{!panMode&&!it\.locked\}/, 'text not draggable in pan mode');
assert.match(canvas, /const node=panMode\?null:stage\.findOne/, 'transformer hidden in pan mode');
assert.match(canvas, /clipX=\{0\} clipY=\{0\} clipWidth=\{900\} clipHeight=\{canvasHeight\}/, 'items clipped to board frame');
assert.ok(canvas.indexOf('clipWidth={900}') < canvas.indexOf('stroke="#e9b94f" strokeWidth={5}'), 'gold frame drawn after (above) items, never hidden behind image');
assert.match(canvas, /dragBoundFunc=\{bound\}/, 'image drag bounded by Konva dragBoundFunc');
assert.match(canvas, /boundBoxFunc=\{\(oldBox,newBox\)=>boundTransformBox\(oldBox,newBox,scale,canvasHeight\)\}/, 'transformer box bounded at frame edges');
assert.match(app, /setItems\(clampImages\(next,h\)\)/, 'every commit clamps stored image positions');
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
assert.match(app, /setItems\(clampImages\(p\.items,/, 'import clamps with imported board height');
assert.match(app, /setItems\(clampedNext\)/, 'retouch result clamps');
assert.match(app, /useEffect\(\(\)=>\{setItems\(cur=>\{const next=clampImages\(cur\);/, 'load/board-height change returns outside image inside');

// --- 0.2.15 cover fill: «املئي الإطار مع قصّ بسيط من الحواف» ---
// Hilal's photo aspect differs from the board, so fitting it wholly
// inside left thin white strips at the frame. A frame-filling image
// now covers the frame edge to edge: one scale on both axes (no
// stretch/distortion), excess cropped symmetrically from both sides.
for (const [boardH, stored, srcW, srcH] of [
  // Horizontal 300x100 board, near-full photo with white strips.
  [300, { x: 0, y: 12, width: 900, height: 276 }, 1200, 380],
  // Vertical 100x300 board, near-full portrait photo.
  [2700, { x: 0, y: 100, width: 900, height: 2500 }, 850, 2400],
]) {
  const covered = clampImageItem({ type: 'image', ...stored }, boardH);
  assert.deepEqual(
    { x: covered.x, y: covered.y, width: covered.width, height: covered.height, coverFrame: covered.coverFrame },
    { x: 0, y: 0, width: 900, height: boardH, coverFrame: true },
    `board ${boardH}: image fills frame edge to edge, no white strip`);
  const crop = coverCrop(srcW, srcH, 900, boardH);
  // No distortion: cropped region has exactly the frame aspect, and
  // both axes share one scale factor.
  assert.ok(Math.abs(crop.cropWidth / crop.cropHeight - 900 / boardH) < 1e-9, `board ${boardH}: crop aspect equals frame aspect`);
  assert.ok(Math.abs(900 / crop.cropWidth - boardH / crop.cropHeight) < 1e-9, `board ${boardH}: single scale, no stretch`);
  // Symmetric crop: equal amounts from both opposite sides.
  assert.ok(Math.abs(crop.cropX - (srcW - crop.cropWidth - crop.cropX)) < 1e-9, `board ${boardH}: horizontal crop symmetric`);
  assert.ok(Math.abs(crop.cropY - (srcH - crop.cropHeight - crop.cropY)) < 1e-9, `board ${boardH}: vertical crop symmetric`);
  assert.ok(crop.croppedFraction > 0 && crop.croppedFraction < 0.15, `board ${boardH}: only a small crop (${(crop.croppedFraction * 100).toFixed(1)}%)`);
  // Zoom stays view-only: geometry identical after zoom-out, and the
  // cover survives a board-orientation change at the new frame size.
  assert.deepEqual(clampImageItem(covered, boardH), covered, `board ${boardH}: cover geometry stable (zoom-out returns to same place)`);
  const otherH = boardH === 300 ? 2700 : 300;
  const flipped = clampImageItem(covered, otherH);
  assert.deepEqual({ x: flipped.x, y: flipped.y, width: flipped.width, height: flipped.height },
    { x: 0, y: 0, width: 900, height: otherH }, `board ${boardH}: cover refills frame after orientation change`);
}
// A deliberately placed small image/logo is never blown up to cover.
{
  const small = { type: 'image', x: 300, y: 60, width: 280, height: 180 };
  assert.equal(isFrameFillingImage(small, 300), false, 'small image is not frame-filling');
  assert.deepEqual(clampImageItem(small, 300), small, 'small image untouched by cover fill');
  const wideOnly = { type: 'image', x: 0, y: 100, width: 900, height: 100 };
  assert.equal(isFrameFillingImage(wideOnly, 300), false, 'wide-but-short image is not frame-filling');
  assert.deepEqual(clampImageItem(wideOnly, 300), wideOnly, 'wide-but-short image untouched');
}
// Wiring: Konva crop props in the canvas, slice in SVG/PDF export,
// explicit shrink releases cover.
assert.match(canvas, /cropX=\{crop\?crop\.cropX:undefined\}/, 'cover crop applied in Konva image');
assert.match(canvas, /frameFillLayout\(region,900,canvasHeight\)/, 'cover/contain layout inside white-margin-trimmed region');
assert.match(canvas, /coverFrame:false/, 'explicit shrink releases cover fill');
assert.match(app, /x\.coverFrame\?'xMidYMid slice':'none'/, 'SVG export cover-crops symmetrically');
assert.match(app, /item\.coverFrame\?'xMidYMid slice':'none'/, 'PDF bleed image cover-crops symmetrically');

// --- 0.2.17 white strips on the horizontal board only ---
// Hilal installed 0.2.16 and reported «ما زالت حواف الصوره ظاهره»,
// «في الافقي فقط». Screenshot measurement: blue photo content spans
// ~91% of the 300-high frame centred, pure-white bands above/below
// the gold frame, none at the sides — white margin baked into the
// photo itself, which a plain cover crop cannot remove on the
// horizontal board (it only trims the excess axis; on the vertical
// board it cuts top/bottom, so vertical was fine). Reproduce his
// case: saved design opened, horizontal 300x100 board, photo
// 1200x380 with 17px white bands top/bottom (~4.5% each).
{
  const W = 1200, H = 380, band = 17;
  const data = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4;
    const white = y < band || y >= H - band;
    data[i] = white ? 255 : 150; data[i + 1] = white ? 255 : 170;
    data[i + 2] = white ? 255 : 205; data[i + 3] = 255;
  }
  const region = trimWhiteMargins(data, W, H);
  assert.deepEqual(region, { x: 0, y: band, width: W, height: H - 2 * band },
    'baked white top/bottom bands trimmed, sides untouched');
  const crop = coverCropInRegion(region, 900, 300);
  assert.ok(crop.cropY >= band && crop.cropY + crop.cropHeight <= H - band,
    `cover crop lies wholly inside blue content (y ${crop.cropY.toFixed(1)}..${(crop.cropY + crop.cropHeight).toFixed(1)}), no white strip reaches the frame`);
  assert.ok(Math.abs(crop.cropWidth / crop.cropHeight - 3) < 1e-9, 'crop aspect equals horizontal frame, no stretch');
  // His saved geometry (full width, ~91% height) covers at load.
  for (const height of [276]) {
    const opened = clampImageItem({ type: 'image', x: 0, y: (300 - height) / 2, width: 900, height }, 300);
    assert.deepEqual(
      { x: opened.x, y: opened.y, width: opened.width, height: opened.height, coverFrame: opened.coverFrame },
      { x: 0, y: 0, width: 900, height: 300, coverFrame: true },
      `saved horizontal image height ${height} fills frame edge to edge at open`);
  }
  // Vertical board unchanged: same photo covers, crop inside content.
  const vCrop = coverCropInRegion(region, 900, 2700);
  assert.ok(vCrop.cropY >= band && vCrop.cropY + vCrop.cropHeight <= H - band, 'vertical crop also inside content');
  // Small logo with white margins is still never blown up.
  const logo = { type: 'image', x: 300, y: 60, width: 280, height: 180 };
  assert.deepEqual(clampImageItem(logo, 300), logo, 'small logo untouched by 0.2.17 fill');
  // All-white image is left whole; trim capped at 25% per side.
  const allWhite = new Uint8ClampedArray(40 * 40 * 4).fill(255);
  assert.deepEqual(trimWhiteMargins(allWhite, 40, 40), { x: 0, y: 0, width: 40, height: 40 }, 'all-white image left whole');
  // Export viewBox drops the same white bands.
  const vb = coverViewBox(
    { type: 'image', coverFrame: true, sourceWidth: W, sourceHeight: H,
      coverTrim: { x: 0, y: band / H, width: 1, height: (H - 2 * band) / H } }, 900, 300);
  const [vx, vy, vw, vh] = vb.split(' ').map(Number);
  assert.ok(vy >= band && vy + vh <= H - band && Math.abs(vw / vh - 3) < 1e-9,
    'SVG/PDF export viewBox inside blue content, frame aspect');
}
assert.match(canvas, /trimWhiteMargins\(data,w,h\)/, 'editor analyses photo white margins');
assert.match(app, /coverExportLayout\(x,900,canvasHeight\)/, 'SVG export uses trimmed cover/contain layout');
assert.match(app, /coverExportLayout\(item,900,canvasHeight\)/, 'PDF bleed uses trimmed cover/contain layout');

// --- 0.2.18 white strips still showed in BOTH orientations ---
// Hilal tried 0.2.17 and sent two screenshots, no text. Measured:
// horizontal board photo spans ~80.5% of frame width, ~99% of
// height (black sides, white strips top/bottom); vertical board
// 100% of width, ~51% of height (white strip above/below inside
// the gold frame). The 85%-on-both-axes gate never engaged cover
// or trim at all. His exact saved geometries must cover at open.
{
  for (const [boardH, stored] of [
    [300, { x: 87, y: 2, width: 725, height: 297 }],
    [2700, { x: 0, y: 0, width: 900, height: 1378 }],
  ]) {
    const opened = clampImageItem({ type: 'image', ...stored }, boardH);
    assert.deepEqual(
      { x: opened.x, y: opened.y, width: opened.width, height: opened.height, coverFrame: opened.coverFrame },
      { x: 0, y: 0, width: 900, height: boardH, coverFrame: true },
      `board ${boardH}: his measured geometry fills frame edge to edge at open`);
  }
  // Stored coverTrim (fill intent recorded while cover was active)
  // survives a resize/orientation drop below the gate.
  const intent = clampImageItem(
    { type: 'image', x: 100, y: 40, width: 700, height: 220, coverTrim: { x: 0, y: 0.045, width: 1, height: 0.91 } }, 300);
  assert.equal(intent.coverFrame, true, 'stored coverTrim keeps fill intent');
  assert.deepEqual({ x: intent.x, y: intent.y, width: intent.width, height: intent.height },
    { x: 0, y: 0, width: 900, height: 300 }, 'coverTrim intent refills frame');
  // Photo like his: white bands top/bottom, thin dark border line
  // inset inside blue content, JPEG-ish noise in the white.
  const W = 652, H = 1000, band = 46;
  const data = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4;
    const inBand = y < band || y >= H - band;
    const onLine = (y === band + 18 || y === H - band - 19 || x === 18 || x === W - 19)
      && y >= band && y < H - band;
    const noise = (x * 7 + y * 13) % 11 === 0 ? 18 : 0;
    if (onLine) { data[i] = 90; data[i + 1] = 110; data[i + 2] = 150; }
    else if (inBand) { data[i] = 255 - noise; data[i + 1] = 255 - noise; data[i + 2] = 253 - noise; }
    else { data[i] = 150; data[i + 1] = 170; data[i + 2] = 205; }
    data[i + 3] = 255;
  }
  const region = trimWhiteMargins(data, W, H);
  assert.ok(region.y >= band - 2 && region.y + region.height <= H - band + 2,
    `white bands trimmed despite dark line/noise (region y ${region.y}..${region.y + region.height}, bands 0..${band}/${H - band}..${H})`);
  for (const boardH of [300, 2700]) {
    const crop = coverCropInRegion(region, 900, boardH);
    assert.ok(crop.cropY >= band - 2 && crop.cropY + crop.cropHeight <= H - band + 2,
      `board ${boardH}: cover crop inside content, no white strip`);
    assert.ok(Math.abs(crop.cropWidth / crop.cropHeight - 900 / boardH) < 1e-9,
      `board ${boardH}: crop aspect equals frame, no stretch`);
    const vb = coverViewBox(
      { type: 'image', coverFrame: true, sourceWidth: W, sourceHeight: H,
        coverTrim: { x: region.x / W, y: region.y / H, width: region.width / W, height: region.height / H } },
      900, boardH);
    const [vx, vy, vw, vh] = vb.split(' ').map(Number);
    assert.ok(vy >= band - 2 && vy + vh <= H - band + 2,
      `board ${boardH}: export viewBox inside content, print drops white too`);
  }
  // Deliberate small logo / wide-short banner still never blown up.
  const logo = { type: 'image', x: 300, y: 60, width: 280, height: 180 };
  assert.deepEqual(clampImageItem(logo, 300), logo, 'small logo untouched by 0.2.18 fill');
  const banner = { type: 'image', x: 0, y: 100, width: 900, height: 100 };
  assert.deepEqual(clampImageItem(banner, 300), banner, 'wide-short banner untouched');
}
assert.match(canvas, /coverFrame:false,coverTrim:undefined/, 'explicit shrink clears fill intent too');

// --- 0.2.19 cover crop ate the face: crop cap + contain fill ---
// Hilal tried 0.2.18: «خطأ وكذلك في العمودي». The frame filled,
// but his photo's aspect (~0.65, portrait) is far from the 3:1
// board, so the symmetric cover crop discarded most of the photo
// and only the lower face showed. He chose a SMALL crop
// («قصّ بسيط»), so the crop is capped at 15%: beyond that the
// whole trimmed photo is contained in the frame and the rest is
// filled with the photo's own edge colour — face whole, no white
// strips, no black gap, both orientations, editor and print.
{
  // His photo geometry/ratio: 652x1000, white bands 46 top/bottom,
  // thin dark border line, light-blue background, face blob centre.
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
  assert.ok(region.y >= band - 2 && region.y + region.height <= H - band + 2, 'white bands trimmed');
  const bg = edgeBackgroundColor(data, W, H, region);
  assert.equal(bg, '#96aacd', `edge colour is the photo background, not white/black (${bg})`);
  for (const boardH of [300, 2700]) {
    const wouldCrop = coverCropFraction(region, 900, boardH);
    assert.ok(wouldCrop > 0.5,
      `board ${boardH}: cover would crop ${(wouldCrop * 100).toFixed(1)}% of his photo — far beyond a small crop`);
    const layout = frameFillLayout(region, 900, boardH);
    assert.equal(layout.mode, 'contain', `board ${boardH}: big crop refused, contain instead`);
    // Whole trimmed photo shown: crop is exactly the content box,
    // so the face (centre) is fully inside what is drawn.
    assert.deepEqual(
      { x: layout.crop.cropX, y: layout.crop.cropY, w: layout.crop.cropWidth, h: layout.crop.cropHeight },
      { x: region.x, y: region.y, w: region.width, h: region.height },
      `board ${boardH}: whole photo drawn, face uncropped`);
    // Contain rect inside frame, centred, one axis flush, aspect kept.
    const r = layout.rect;
    assert.ok(r.x >= 0 && r.y >= 0 && r.x + r.width <= 900 + 1e-9 && r.y + r.height <= boardH + 1e-9,
      `board ${boardH}: contain rect inside frame`);
    assert.ok(Math.abs(r.width / r.height - region.width / region.height) < 1e-9,
      `board ${boardH}: no stretch in contain`);
    assert.ok(Math.abs(r.width - 900) < 1e-9 || Math.abs(r.height - boardH) < 1e-9,
      `board ${boardH}: contain flush on one axis, remainder is edge-colour fill`);
    // Export makes the same decision: contain, viewBox = trimmed
    // region (no white bands), fill = stored edge colour.
    const cl = coverExportLayout(
      { type: 'image', coverFrame: true, sourceWidth: W, sourceHeight: H, coverBg: bg,
        coverTrim: { x: region.x / W, y: region.y / H, width: region.width / W, height: region.height / H } },
      900, boardH);
    assert.equal(cl.mode, 'contain', `board ${boardH}: print export contains too`);
    assert.equal(cl.bg, bg, `board ${boardH}: print fill is the photo edge colour`);
    const [vx, vy, vw, vh] = cl.viewBox.split(' ').map(Number);
    assert.ok(vy >= band - 2 && vy + vh <= H - band + 2, `board ${boardH}: print viewBox drops white bands`);
    assert.ok(Math.abs(vw / vh - region.width / region.height) < 1e-9, `board ${boardH}: print shows whole photo aspect`);
  }
  // A genuinely small crop still cover-fills exactly as he chose.
  const nearRegion = { x: 0, y: 17, width: 1200, height: 346 };
  const near = frameFillLayout(nearRegion, 900, 300);
  assert.ok(near.croppedFraction <= COVER_MAX_CROP_FRACTION, `small crop ${(near.croppedFraction * 100).toFixed(1)}% within cap`);
  assert.equal(near.mode, 'cover', 'small crop keeps cover fill');
  assert.ok(Math.abs(near.crop.cropWidth / near.crop.cropHeight - 3) < 1e-9, 'cover crop frame aspect, no stretch');
  // Cap boundary: just under covers, just over contains.
  const under = frameFillLayout({ x: 0, y: 0, width: 1000, height: 380 }, 900, 300);
  const over = frameFillLayout({ x: 0, y: 0, width: 1000, height: 420 }, 900, 300);
  assert.equal(under.mode, 'cover', `crop ${(under.croppedFraction * 100).toFixed(1)}% covers`);
  assert.equal(over.mode, 'contain', `crop ${(over.croppedFraction * 100).toFixed(1)}% contains`);
}
assert.match(canvas, /contain\.rect\.x/, 'editor draws contained photo centred');
assert.match(canvas, /analysis\.bg\|\|item\.coverBg/, 'editor fills remainder with photo edge colour');
assert.match(app, /cl\.mode==='contain'/, 'SVG export contains over edge colour');
assert.match(app, /xMidYMid meet/, 'export contain uses meet, whole photo');

console.log('canvas grab-pan direction tests passed');
