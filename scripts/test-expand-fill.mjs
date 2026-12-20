// 0.2.31 expansion fills the frame, clipped at its edges.
// Hilal's video 2026-12-20 11:30: «جدتي بقت مشكلة توسيع الصوره
// افقيا وعموديا» — horizontal 300x100 his portrait photo already
// fills the frame height so it could not expand in width, and
// vertical 100x300 expansion stopped at the frame width. Rule:
// dragging a handle expands at the photo's aspect, no stretch,
// until it fills the frame horizontally AND vertically; the part
// past the frame edges is clipped visually and never shows
// outside; handles stay at the visible part's edges; sliding
// chooses the visible part with no gap; shrinking by the handle
// brings it wholly back inside. Steps below drive the actual
// boundTransformBox the Transformer calls, with the requested
// box Konva reports (anchor at the finger, even past the frame),
// on the video geometry, checking every intermediate step.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  boundTransformBox, clampImageItem, containRectInFrame,
  touchDragPosition, visibleImageRect, imageExportViewBox,
  imageVisibleRect, proxyBoxForVisible, FRAME_INSET, PHOTO_INSET,
} from '../src/editor/canvasPan.js';

const root = new URL('..', import.meta.url).pathname;
const canvas = readFileSync(`${root}src/editor/DesignCanvas.jsx`, 'utf8');
const app = readFileSync(`${root}src/App.jsx`, 'utf8');
const aspect = 652 / 908; // his trimmed portrait photo

const insideFrame = (v, boardH) =>
  v.x >= PHOTO_INSET - 1e-9 && v.y >= PHOTO_INSET - 1e-9
  && v.x + v.width <= 900 - PHOTO_INSET + 1e-9
  && v.y + v.height <= boardH - PHOTO_INSET + 1e-9;

// Simulate one handle drag in 12 finger steps through the real
// boundBoxFunc path. propose(k) is the requested VISIBLE box in
// logical units at finger fraction k (may pass the frame).
function dragHandle(startGeom, boardH, scale, propose, label, shrinking = false) {
  const startVis = visibleImageRect(startGeom, boardH);
  // 0.2.33: the Transformer rides the proxy box (visible part
  // shrunk so anchors lie inside the gold frame); propose()
  // still states the VISIBLE box the finger asks for.
  const startProxy = proxyBoxForVisible(startVis, scale, boardH);
  let box = {
    x: startProxy.x * scale, y: startProxy.y * scale,
    width: startProxy.width * scale, height: startProxy.height * scale, rotation: 0,
  };
  const ctx = { startGeom, proxyInsets: startProxy.insets, onExpand: null };
  let lastGeom = startGeom;
  let prevVisW = startVis.width;
  for (let step = 1; step <= 12; step++) {
    const req = propose(step / 12);
    const i = ctx.proxyInsets;
    ctx.onExpand = (geom, visible) => {
      lastGeom = geom;
      assert.ok(insideFrame(visible, boardH),
        `${label} step ${step}: visible part inside gold frame, nothing outside`);
      assert.ok(Math.abs(geom.width / geom.height - aspect) < 1e-9,
        `${label} step ${step}: aspect locked, no stretch`);
    };
    box = boundTransformBox(box, {
      x: (req.x + i.left) * scale, y: (req.y + i.top) * scale,
      width: (req.width - i.left - i.right) * scale,
      height: (req.height - i.top - i.bottom) * scale, rotation: 0,
    }, scale, boardH, aspect, ctx);
    // Anchors (10px, centred on proxy edges) wholly inside gold frame.
    assert.ok(box.x - 5 >= FRAME_INSET * scale - 1e-9
      && box.y - 5 >= FRAME_INSET * scale - 1e-9
      && box.x + box.width + 5 <= (900 - FRAME_INSET) * scale + 1e-9
      && box.y + box.height + 5 <= (boardH - FRAME_INSET) * scale + 1e-9,
      `${label} step ${step}: every anchor inside gold frame`);
    const visW = visibleImageRect(lastGeom, boardH).width;
    assert.ok(shrinking ? visW <= prevVisW + 1e-9 : visW >= prevVisW - 1e-9,
      `${label} step ${step}: ${shrinking ? 'shrink' : 'expansion'} never reverses`);
    prevVisW = visW;
  }
  return { geom: lastGeom, vis: visibleImageRect(lastGeom, boardH) };
}

// --- Horizontal 300x100 (900x300): portrait fills height ---
{
  const boardH = 300;
  const scale = 342 / 900;
  const contained = containRectInFrame(652, 908, 900, boardH, PHOTO_INSET);
  assert.ok(Math.abs(contained.height - 268) < 1e-9, 'video geometry: photo fills frame height');
  // Middle-right handle dragged right, finger ending past the frame.
  const { geom, vis } = dragHandle(contained, boardH, scale, (k) => ({
    x: contained.x, y: contained.y,
    width: contained.width + k * 900, height: contained.height,
  }), 'horizontal right handle');
  assert.ok(Math.abs(vis.width - 868) < 1e-6 && Math.abs(vis.height - 268) < 1e-6,
    `horizontal: fills frame both axes (${vis.width.toFixed(0)}x${vis.height.toFixed(0)})`);
  assert.ok(Math.abs(geom.width - 868) < 1e-6 && geom.height > 268,
    'horizontal: real rect past frame vertically, clipped');
  assert.ok(Math.abs(vis.fy0 - (1 - vis.fy1)) < 1e-9, 'horizontal: top/bottom crop symmetric');
  // Left, top, bottom and corner handles reach the same fill.
  for (const [label, propose] of [
    ['left handle', (k) => ({ x: contained.x - k * 900, y: contained.y, width: contained.width + k * 900, height: contained.height })],
    ['bottom handle', (k) => ({ x: contained.x, y: contained.y, width: contained.width, height: contained.height + k * 1400 })],
    ['top handle', (k) => ({ x: contained.x, y: contained.y - k * 1400, width: contained.width, height: contained.height + k * 1400 })],
    ['corner handle', (k) => ({ x: contained.x, y: contained.y, width: contained.width + k * 900, height: contained.height + k * 900 * 268 / contained.width })],
  ]) {
    const r = dragHandle(contained, boardH, scale, propose, `horizontal ${label}`);
    assert.ok(Math.abs(r.vis.width - 868) < 1e-6 && Math.abs(r.vis.height - 268) < 1e-6,
      `horizontal ${label}: fills frame both axes`);
  }
  // Slide the expanded photo: chooses the visible part, no gap.
  const item = { type: 'image', ...geom, sourceWidth: 652, sourceHeight: 908 };
  for (const [dx, dy, wantY] of [[0, 9999, PHOTO_INSET], [0, -9999, 300 - PHOTO_INSET - geom.height]]) {
    const p = touchDragPosition({ x: 0, y: 0 }, { x: dx, y: dy }, geom, geom.width, geom.height, boardH, scale);
    assert.ok(Math.abs(p.y - wantY) < 1e-9 && Math.abs(p.x - PHOTO_INSET) < 1e-9,
      'horizontal slide stops flush, no gap, width locked filling');
    const v = visibleImageRect({ ...geom, ...p }, boardH);
    assert.ok(Math.abs(v.width - 868) < 1e-6 && Math.abs(v.height - 268) < 1e-6,
      'horizontal slide: frame stays filled');
  }
  // Shrink by the right handle back inside, wholly.
  const shrunk = dragHandle(geom, boardH, scale, (k) => ({
    x: PHOTO_INSET, y: PHOTO_INSET,
    width: 868 - k * 718, height: 268,
  }), 'horizontal shrink', true);
  assert.ok(shrunk.geom.width < 868 && insideFrame(shrunk.geom, boardH),
    'horizontal shrink: photo wholly back inside frame');
  assert.ok(Math.abs(shrunk.vis.fx0) < 1e-9 && Math.abs(shrunk.vis.fy0) < 1e-9
    && Math.abs(shrunk.vis.fx1 - 1) < 1e-9 && Math.abs(shrunk.vis.fy1 - 1) < 1e-9,
    'horizontal shrink: whole photo visible again, no crop');
  // Save/reopen/export keep the same visible part.
  const committed = clampImageItem(item, boardH);
  assert.deepEqual(clampImageItem(JSON.parse(JSON.stringify(committed)), boardH), committed,
    'horizontal: expanded geometry survives save/reopen');
  assert.deepEqual(imageVisibleRect(committed, boardH),
    { x: PHOTO_INSET, y: PHOTO_INSET, width: 868, height: 268 },
    'horizontal: export places the full visible frame');
  const [vx, vy, vw, vh] = imageExportViewBox(committed, boardH).split(' ').map(Number);
  const v = visibleImageRect(committed, boardH);
  assert.ok(Math.abs(vx - v.fx0 * 652) < 1e-6 && Math.abs(vy - v.fy0 * 908) < 1e-6
    && Math.abs(vw - (v.fx1 - v.fx0) * 652) < 1e-6 && Math.abs(vh - (v.fy1 - v.fy0) * 908) < 1e-6,
    'horizontal: export viewBox is exactly the visible crop');
}

// --- Vertical 100x300 (900x2700): small photo, expand to fill ---
{
  const boardH = 2700;
  const scale = 147 / 900;
  const contained = containRectInFrame(652, 908, 900, boardH, PHOTO_INSET);
  const small = {
    x: (900 - contained.width / 2) / 2, y: (boardH - contained.height / 2) / 2,
    width: contained.width / 2, height: contained.height / 2,
  };
  // Bottom handle dragged down past the frame (video case).
  const { geom, vis } = dragHandle(small, boardH, scale, (k) => ({
    x: small.x, y: small.y, width: small.width, height: small.height + k * 3000,
  }), 'vertical bottom handle');
  assert.ok(Math.abs(vis.width - 868) < 1e-6 && Math.abs(vis.height - 2668) < 1e-6,
    `vertical: fills frame both axes (${vis.width.toFixed(0)}x${vis.height.toFixed(0)})`);
  assert.ok(geom.width > 868, 'vertical: real rect past frame sideways, clipped');
  // Right handle from contained (width already full) also fills height.
  const r2 = dragHandle(contained, boardH, scale, (k) => ({
    x: contained.x, y: contained.y, width: contained.width + k * 1200, height: contained.height,
  }), 'vertical right handle');
  assert.ok(Math.abs(r2.vis.width - 868) < 1e-6 && Math.abs(r2.vis.height - 2668) < 1e-6,
    'vertical right handle: expansion no longer stops at frame width');
  // Slide sideways chooses the visible part, no gap.
  const p = touchDragPosition({ x: 0, y: 0 }, { x: -9999, y: 0 }, geom, geom.width, geom.height, boardH, scale);
  assert.ok(Math.abs(p.x - (900 - PHOTO_INSET - geom.width)) < 1e-9,
    'vertical slide stops flush right, no gap');
  const v = visibleImageRect({ ...geom, ...p }, boardH);
  assert.ok(Math.abs(v.width - 868) < 1e-6 && Math.abs(v.height - 2668) < 1e-6,
    'vertical slide: frame stays filled');
  // Shrink back wholly inside.
  const shrunk = dragHandle(geom, boardH, scale, (k) => ({
    x: PHOTO_INSET, y: PHOTO_INSET, width: 868, height: 2668 - k * 2000,
  }), 'vertical shrink', true);
  assert.ok(insideFrame(shrunk.geom, boardH), 'vertical shrink: wholly back inside');
  const committed = clampImageItem({ type: 'image', ...geom, sourceWidth: 652, sourceHeight: 908 }, boardH);
  assert.deepEqual(clampImageItem(JSON.parse(JSON.stringify(committed)), boardH), committed,
    'vertical: expanded geometry survives save/reopen');
  assert.deepEqual(imageVisibleRect(committed, boardH),
    { x: PHOTO_INSET, y: PHOTO_INSET, width: 868, height: 2668 },
    'vertical: export places the full visible frame');
}

// Rotation still only from the long top handle, by its drag.
{
  let rotated = null;
  const scale = 342 / 900;
  const oldBox = { x: 16 * scale, y: 16 * scale, width: 868 * scale, height: 268 * scale, rotation: 0 };
  const out = boundTransformBox(oldBox, { ...oldBox, rotation: 180 }, scale, 300, aspect, {
    startGeom: { x: 16, y: -470, width: 868, height: 1208 },
    onRotate: (r) => { rotated = r; },
    onExpand: () => { throw new Error('rotater must not expand'); },
  });
  assert.equal(rotated, 180, 'long top handle flips expanded photo by its drag');
  assert.equal(out.rotation, 180, 'rotater step passes through untouched');
}

// Wiring: proxy box at the visible part, same Transformer anchors,
// body drag cover-clamped, export visible rect.
assert.match(canvas, /id=\{selectedItem\.id\+'-proxy'\}/, 'transformer rides visible-part proxy box');
assert.match(canvas, /visibleImageRect\(geom,canvasHeight,PHOTO_INSET\)/, 'editor draws only visible part, cropped');
assert.match(app, /imageVisibleRect\(x,canvasHeight\)/, 'export places visible part only');

console.log('expand-to-fill clipped at frame tests passed');
