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
  dragImageBody, visibleImageRect, imageExportViewBox, imageCropFractions,
  imageVisibleRect, proxyBoxForVisible, virtualFromBody, FRAME_INSET, PHOTO_INSET,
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
function dragHandle(startGeom, boardH, scale, propose, label, shrinking = false, startCrop = null) {
  const startVis = { x: startGeom.x, y: startGeom.y, width: startGeom.width, height: startGeom.height };
  // 0.2.33: the Transformer rides the proxy box (visible part
  // shrunk so anchors lie inside the gold frame); propose()
  // still states the VISIBLE box the finger asks for.
  const startProxy = proxyBoxForVisible(startVis, scale, boardH);
  let box = {
    x: startProxy.x * scale, y: startProxy.y * scale,
    width: startProxy.width * scale, height: startProxy.height * scale, rotation: 0,
  };
  const ctx = { startGeom: virtualFromBody(startVis, startCrop?.cropOffset, aspect), startBody: startVis, cropAspect: aspect, proxyInsets: startProxy.insets, onExpand: null };
  let lastGeom = startVis; let lastCrop = null;
  let prevVisW = startVis.width;
  for (let step = 1; step <= 12; step++) {
    const req = propose(step / 12);
    const i = ctx.proxyInsets;
    ctx.onExpand = (body, converted) => {
      lastGeom = body; lastCrop = converted;
      // 0.2.37: the BODY itself inside the frame every step.
      assert.ok(insideFrame(body, boardH),
        `${label} step ${step}: body itself inside gold frame, nothing outside`);
      // 0.2.43: single-axis handles stretch (no crop); corner
      // expansion keeps the crop aspect locked.
      assert.ok(converted.cropAspect === undefined
        || Math.abs(converted.cropAspect - aspect) < 1e-9,
        `${label} step ${step}: crop aspect locked on corner expansion`);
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
    const visW = lastGeom.width;
    assert.ok(shrinking ? visW <= prevVisW + 1e-9 : visW >= prevVisW - 1e-9,
      `${label} step ${step}: ${shrinking ? 'shrink' : 'expansion'} never reverses`);
    prevVisW = visW;
  }
  return { geom: lastGeom, crop: lastCrop, vis: lastGeom };
}

// --- Horizontal 300x100 (900x300): portrait fills height ---
{
  const boardH = 300;
  const scale = 342 / 900;
  const contained = containRectInFrame(652, 908, 900, boardH, PHOTO_INSET);
  assert.ok(Math.abs(contained.height - 268) < 1e-9, 'video geometry: photo fills frame height');
  // Middle-right handle dragged right, finger ending past the frame.
  const { geom, vis, crop } = dragHandle(contained, boardH, scale, (k) => ({
    x: contained.x, y: contained.y,
    width: contained.width + k * 900, height: contained.height,
  }), 'horizontal right handle');
  // 0.2.43 stretch: right handle stretches width to the right
  // frame edge only, height untouched, whole photo, no crop.
  assert.ok(Math.abs(vis.x + vis.width - 884) < 1e-6 && Math.abs(vis.height - 268) < 1e-6
    && insideFrame(geom, boardH),
    `horizontal: side stretch flush right, height kept (${vis.width.toFixed(0)}x${vis.height.toFixed(0)})`);
  assert.equal(crop.cropOffset, undefined, 'horizontal stretch: no crop');
  // Left, top, bottom and corner handles reach the same fill.
  let corner = null;
  for (const [label, propose, check] of [
    ['left handle', (k) => ({ x: contained.x - k * 900, y: contained.y, width: contained.width + k * 900, height: contained.height }),
      r => Math.abs(r.vis.x - 16) < 1e-6 && Math.abs(r.vis.height - 268) < 1e-6],
    ['bottom handle', (k) => ({ x: contained.x, y: contained.y, width: contained.width, height: contained.height + k * 1400 }),
      r => Math.abs(r.vis.width - contained.width) < 1e-6 && Math.abs(r.vis.height - 268) < 1e-6],
    ['top handle', (k) => ({ x: contained.x, y: contained.y - k * 1400, width: contained.width, height: contained.height + k * 1400 }),
      r => Math.abs(r.vis.width - contained.width) < 1e-6 && Math.abs(r.vis.height - 268) < 1e-6],
    ['corner handle', (k) => ({ x: contained.x, y: contained.y, width: contained.width + k * 900, height: contained.height + k * 900 * 268 / contained.width }),
      r => Math.abs(r.vis.width - 868) < 1e-6 && Math.abs(r.vis.height - 268) < 1e-6],
  ]) {
    const r = dragHandle(contained, boardH, scale, propose, `horizontal ${label}`);
    assert.ok(check(r), `horizontal ${label}: stretch axis only / corner fills frame`);
    if (label === 'corner handle') corner = r;
  }
  // Slide/shrink/export below use the corner-expanded crop fill.
  const geom2 = corner.geom, crop2 = corner.crop;
  // Slide the expanded photo: chooses the visible part, no gap.
  const item = { type: 'image', ...geom2, cropOffset: crop2.cropOffset, cropAspect: aspect, sourceWidth: 652, sourceHeight: 908 };
  for (const [dx, dy, wantFy0] of [[0, 9999, 0], [0, -9999, null]]) {
    const p = dragImageBody({ x: 0, y: 0 }, { x: dx, y: dy }, geom2, crop2.cropOffset, aspect, boardH, scale);
    assert.ok(Math.abs(p.body.x - PHOTO_INSET) < 1e-9 && Math.abs(p.body.y - PHOTO_INSET) < 1e-9
      && Math.abs(p.body.width - 868) < 1e-6 && Math.abs(p.body.height - 268) < 1e-6,
      'horizontal slide: body stays filling inside frame, crop shifts');
    const f = imageCropFractions({ ...p.body, cropOffset: p.cropOffset, cropAspect: aspect });
    if (wantFy0 !== null) assert.ok(Math.abs(f.fy0 - wantFy0) < 1e-9, 'horizontal slide stops flush top, no gap');
    else assert.ok(Math.abs(f.fy1 - 1) < 1e-9, 'horizontal slide stops flush bottom, no gap');
  }
  // Shrink by the right handle back inside, wholly.
  const shrunk = dragHandle(geom2, boardH, scale, (k) => ({
    x: PHOTO_INSET, y: PHOTO_INSET,
    width: 868 - k * 718, height: 268,
  }), 'horizontal shrink', true, crop2);
  assert.ok(shrunk.geom.width < 868 && insideFrame(shrunk.geom, boardH),
    'horizontal shrink: photo wholly back inside frame');
  assert.ok(Math.abs(shrunk.crop.fractions.fx0) < 1e-9 && Math.abs(shrunk.crop.fractions.fy0) < 1e-9
    && Math.abs(shrunk.crop.fractions.fx1 - 1) < 1e-9 && Math.abs(shrunk.crop.fractions.fy1 - 1) < 1e-9,
    'horizontal shrink: whole photo visible again, no crop');
  // Save/reopen/export keep the same visible part.
  const committed = clampImageItem(item, boardH);
  assert.deepEqual(clampImageItem(JSON.parse(JSON.stringify(committed)), boardH), committed,
    'horizontal: expanded geometry survives save/reopen');
  assert.deepEqual(imageVisibleRect(committed, boardH),
    { x: PHOTO_INSET, y: PHOTO_INSET, width: 868, height: 268 },
    'horizontal: export places the full visible frame');
  const [vx, vy, vw, vh] = imageExportViewBox(committed, boardH).split(' ').map(Number);
  const v = imageCropFractions(committed);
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
  // Bottom handle dragged down past the frame: 0.2.43 stretch
  // height only to the bottom edge, width untouched, no crop.
  const stretched = dragHandle(small, boardH, scale, (k) => ({
    x: small.x, y: small.y, width: small.width, height: small.height + k * 3000,
  }), 'vertical bottom handle');
  assert.ok(Math.abs(stretched.vis.width - small.width) < 1e-6
    && Math.abs(stretched.vis.y + stretched.vis.height - 2684) < 1e-6
    && insideFrame(stretched.geom, boardH),
    'vertical: bottom stretch flush bottom, width kept, inside frame');
  assert.equal(stretched.crop.cropOffset, undefined, 'vertical stretch: no crop');
  // Corner expansion still fills both axes by crop.
  const { geom, vis, crop } = dragHandle(small, boardH, scale, (k) => ({
    x: small.x, y: small.y, width: small.width + k * 3000,
    height: small.height + k * 3000 * small.height / small.width,
  }), 'vertical corner handle');
  assert.ok(Math.abs(vis.width - 868) < 1e-6 && Math.abs(vis.height - 2668) < 1e-6,
    `vertical corner: fills frame both axes (${vis.width.toFixed(0)}x${vis.height.toFixed(0)})`);
  // Right handle from contained (width already full) stretches
  // width against the frame edge: body stays filling width.
  const r2 = dragHandle(contained, boardH, scale, (k) => ({
    x: contained.x, y: contained.y, width: contained.width + k * 1200, height: contained.height,
  }), 'vertical right handle');
  assert.ok(Math.abs(r2.vis.width - 868) < 1e-6
    && Math.abs(r2.vis.height - contained.height) < 1e-6,
    'vertical right handle: stretch stops at frame width, height kept');
  // Slide sideways chooses the visible part, no gap.
  const p = dragImageBody({ x: 0, y: 0 }, { x: -9999, y: 0 }, geom, crop.cropOffset, aspect, boardH, scale);
  assert.ok(Math.abs(p.body.x - PHOTO_INSET) < 1e-9 && Math.abs(p.body.width - 868) < 1e-6,
    'vertical slide: body stays filling inside frame');
  const vf = imageCropFractions({ ...p.body, cropOffset: p.cropOffset, cropAspect: aspect });
  assert.ok(Math.abs(vf.fx1 - 1) < 1e-9, 'vertical slide crop stops flush right, no gap');
  // Shrink back wholly inside.
  const shrunk = dragHandle(geom, boardH, scale, (k) => ({
    x: PHOTO_INSET, y: PHOTO_INSET, width: 868, height: 2668 - k * 2000,
  }), 'vertical shrink', true, crop);
  assert.ok(insideFrame(shrunk.geom, boardH), 'vertical shrink: wholly back inside');
  const committed = clampImageItem({ type: 'image', ...geom, cropOffset: crop.cropOffset, cropAspect: aspect, sourceWidth: 652, sourceHeight: 908 }, boardH);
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
  let rotatedBody = null;
  const out = boundTransformBox(oldBox, { ...oldBox, rotation: Math.PI }, scale, 300, aspect, { // Konva box rotation is radians
    startBody: { x: 16, y: 16, width: 868, height: 268 },
    startGeom: { x: 16, y: -470, width: 868, height: 1208 },
    onRotate: (r, body) => { rotated = r; rotatedBody = body; },
    onExpand: () => { throw new Error('rotater must not expand'); },
  });
  assert.equal(rotated, 180, 'long top handle flips expanded photo by its drag');
  assert.equal(out.rotation, Math.PI, 'rotater step angle exact (radians back to Konva)');
  assert.ok(rotatedBody && insideFrame(rotatedBody, 300)
    && Math.abs(rotatedBody.width - 868) < 1e-6 && Math.abs(rotatedBody.height - 268) < 1e-6,
    'flip 180: body inside frame at exact size');
}

// Wiring: proxy box at the visible part, same Transformer anchors,
// body drag cover-clamped, export visible rect.
assert.match(canvas, /id=\{selectedItem\.id\+'-proxy'\}/, 'transformer rides visible-part proxy box');
assert.match(canvas, /imageCropFractions\(fitted\)/, 'editor draws body inside frame, crop inside photo');
assert.match(app, /imageVisibleRect\(x,canvasHeight,canvasWidth\)/, 'export places visible part only');

console.log('expand-to-fill body-inside-frame tests passed');
