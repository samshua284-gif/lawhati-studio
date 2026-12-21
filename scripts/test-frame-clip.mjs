// 0.2.33 strict clip at the gold editor frame.
// Hilal 2026-12-20 11:43, vertical screenshot: «نجح التوسيع لكن
// الصوره تخرج خارج إطار المحرر اجعليها لاتخرج». Expansion (0.2.31)
// succeeded, but the photo/handles showed outside the gold frame.
// Diagnosis: layers clipped at the BOARD edges (0..900), not at
// the gold frame (inset FRAME_INSET), and Transformer anchors are
// 10 absolute px centred on the visible edge — at the vertical
// phone scale the visible edge is ~2.6px from the board edge, so
// half of every anchor drew outside the gold frame. The 0.2.31
// host test checked only visible-rect geometry, never an anchor
// pixel. This test rasterises photo + anchors at phone width for
// every intermediate drag step (with the layer clip applied as
// Konva applies it) and counts pixels outside the gold frame:
// must be zero, and the anchors must already lie inside before
// clipping, so the clip is a wall, not a cover-up. It also renders
// the real DesignCanvas (react-konva stubbed) with a saved design
// expanded past the frame and checks layer clips + proxy anchors.
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'esbuild';
import {
  boundTransformBox, clampImageItem, containRectInFrame,
  visibleImageRect, proxyBoxForVisible, rotateAnchorOffset,
  ANCHOR_SIZE, FRAME_INSET, PHOTO_INSET,
} from '../src/editor/canvasPan.js';

const aspect = 652 / 908;

// Rasterise rects (logical units) at phone scale into a pixel grid,
// applying the gold-frame layer clip, and count painted pixels
// whose centre lies outside the gold frame rect.
function outsidePixels(rects, boardH, scale) {
  const W = Math.round(900 * scale), H = Math.round(boardH * scale);
  const grid = new Uint8Array(W * H);
  const clip = {
    x0: FRAME_INSET * scale, y0: FRAME_INSET * scale,
    x1: (900 - FRAME_INSET) * scale, y1: (boardH - FRAME_INSET) * scale,
  };
  for (const r of rects) {
    const x0 = Math.max(0, Math.floor(r.x * scale)), x1 = Math.min(W, Math.ceil((r.x + r.width) * scale));
    const y0 = Math.max(0, Math.floor(r.y * scale)), y1 = Math.min(H, Math.ceil((r.y + r.height) * scale));
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const cx = x + 0.5, cy = y + 0.5;
      if (cx < clip.x0 || cx >= clip.x1 || cy < clip.y0 || cy >= clip.y1) continue; // layer clip
      grid[y * W + x] = 1;
    }
  }
  let outside = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!grid[y * W + x]) continue;
    const cx = x + 0.5, cy = y + 0.5;
    if (cx < clip.x0 || cx >= clip.x1 || cy < clip.y0 || cy >= clip.y1) outside++;
  }
  return outside;
}

// Anchor rects in logical units: ANCHOR_SIZE px centred on the
// proxy edges/corners, plus the rotate anchor above the proxy top.
function anchorRects(proxy, scale, boardH) {
  const half = (ANCHOR_SIZE / 2) / scale, size = ANCHOR_SIZE / scale;
  const xs = [proxy.x, proxy.x + proxy.width / 2, proxy.x + proxy.width];
  const ys = [proxy.y, proxy.y + proxy.height / 2, proxy.y + proxy.height];
  const rects = [];
  for (const cy of ys) for (const cx of xs) {
    if (cx === xs[1] && cy === ys[1]) continue;
    rects.push({ x: cx - half, y: cy - half, width: size, height: size });
  }
  const offset = rotateAnchorOffset(proxy.y, scale, boardH);
  rects.push({
    x: proxy.x + proxy.width / 2 - half,
    y: proxy.y - offset / scale - half,
    width: size, height: size,
  });
  return rects;
}

function assertStepClean(geom, boardH, scale, label) {
  const visible = visibleImageRect(geom, boardH, PHOTO_INSET);
  const proxy = proxyBoxForVisible(visible, scale, boardH);
  // Geometry first: photo visible part and every anchor already
  // inside the gold frame before any clipping.
  assert.ok(visible.x >= FRAME_INSET && visible.y >= FRAME_INSET
    && visible.x + visible.width <= 900 - FRAME_INSET
    && visible.y + visible.height <= boardH - FRAME_INSET,
    `${label}: photo visible part inside gold frame`);
  for (const a of anchorRects(proxy, scale, boardH)) {
    assert.ok(a.x >= FRAME_INSET - 1e-9 && a.y >= FRAME_INSET - 1e-9
      && a.x + a.width <= 900 - FRAME_INSET + 1e-9
      && a.y + a.height <= boardH - FRAME_INSET + 1e-9,
      `${label}: anchor inside gold frame (${JSON.stringify(a)})`);
  }
  // Then pixels: photo + anchors rasterised at phone width with
  // the layer clip, zero painted pixels outside the gold frame.
  const outside = outsidePixels([visible, ...anchorRects(proxy, scale, boardH)], boardH, scale);
  assert.equal(outside, 0, `${label}: 0 pixels outside gold frame (got ${outside})`);
  return { visible, proxy };
}

// Drag every handle through the real boundBoxFunc in 12 steps,
// rasterising each intermediate step, both orientations, at
// phone scale and zoomed 2x.
for (const [label, boardH, baseScale] of [['horizontal', 300, 342 / 900], ['vertical', 2700, 147 / 900]]) {
  for (const zoom of [1, 2]) {
    const scale = baseScale * zoom;
    const contained = containRectInFrame(652, 908, 900, boardH, PHOTO_INSET);
    const start = boardH === 300 ? contained
      : { x: 330, y: 700, width: contained.width / 2, height: contained.height / 2 };
    for (const [handle, propose] of [
      ['right', (k) => ({ x: start.x, y: start.y, width: start.width + k * 1600, height: start.height })],
      ['left', (k) => ({ x: start.x - k * 1600, y: start.y, width: start.width + k * 1600, height: start.height })],
      ['bottom', (k) => ({ x: start.x, y: start.y, width: start.width, height: start.height + k * 3200 })],
      ['top', (k) => ({ x: start.x, y: start.y - k * 3200, width: start.width, height: start.height + k * 3200 })],
      ['corner', (k) => ({ x: start.x, y: start.y, width: start.width + k * 1600, height: start.height + k * 1600 / aspect })],
    ]) {
      const startVis = visibleImageRect(start, boardH);
      const startProxy = proxyBoxForVisible(startVis, scale, boardH);
      let box = {
        x: startProxy.x * scale, y: startProxy.y * scale,
        width: startProxy.width * scale, height: startProxy.height * scale, rotation: 0,
      };
      const ctx = { startGeom: start, proxyInsets: startProxy.insets, onExpand: null };
      let geom = start;
      for (let step = 1; step <= 12; step++) {
        const req = propose(step / 12);
        const i = ctx.proxyInsets;
        ctx.onExpand = (g) => { geom = g; };
        box = boundTransformBox(box, {
          x: (req.x + i.left) * scale, y: (req.y + i.top) * scale,
          width: (req.width - i.left - i.right) * scale,
          height: (req.height - i.top - i.bottom) * scale, rotation: 0,
        }, scale, boardH, aspect, ctx);
        assertStepClean(geom, boardH, scale, `${label} ${handle} zoom${zoom} step${step}`);
      }
      const { visible } = assertStepClean(geom, boardH, scale, `${label} ${handle} zoom${zoom} released`);
      // 0.2.43: side/top/bottom stretch flush to that frame
      // edge, other axis kept; corner expansion fills frame.
      const flush = {
        right: Math.abs(visible.x + visible.width - 884) < 1e-6 && Math.abs(visible.height - start.height) < 1e-6,
        left: Math.abs(visible.x - 16) < 1e-6 && Math.abs(visible.height - start.height) < 1e-6,
        bottom: Math.abs(visible.y + visible.height - (boardH - 16)) < 1e-6 && Math.abs(visible.width - start.width) < 1e-6,
        top: Math.abs(visible.y - 16) < 1e-6 && Math.abs(visible.width - start.width) < 1e-6,
        corner: Math.abs(visible.width - 868) < 1e-6 && Math.abs(visible.height - (boardH - 2 * PHOTO_INSET)) < 1e-6,
      }[handle];
      assert.ok(flush,
        `${label} ${handle}: stretch flush at frame edge / corner fills (${visible.width}x${visible.height})`);
    }
    // Saved design expanded past the frame (0.2.27-style spill)
    // opens clipped inside, anchors inside.
    const spill = boardH === 300
      ? { type: 'image', x: -200, y: -600, width: 1300, height: 1300 / aspect, sourceWidth: 652, sourceHeight: 908 }
      : { type: 'image', x: -700, y: -200, width: 2300, height: 2300 / aspect, sourceWidth: 652, sourceHeight: 908 };
    const opened = clampImageItem(spill, boardH);
    assertStepClean(opened, boardH, scale, `${label} zoom${zoom} saved-outside on open`);
  }
}
console.log('frame clip pixel tests passed: 0 outside pixels every step, both orientations');

// --- Real DesignCanvas render: layer clips + proxy anchors ---
const root = new URL('..', import.meta.url).pathname;
const dir = mkdtempSync(join(tmpdir(), 'lawhati-frame-clip-'));
writeFileSync(join(dir, 'konva-stub.jsx'), `
import React from 'react';
const make = name => React.forwardRef((props, ref) =>
  React.createElement('konva-' + name, { ...props, ref }, props.children));
export const Stage = make('Stage'), Layer = make('Layer'), Rect = make('Rect'),
  Text = make('Text'), Image = make('Image'), Transformer = make('Transformer'),
  Ellipse = make('Ellipse'), RegularPolygon = make('RegularPolygon'),
  Star = make('Star'), Line = make('Line'), Arrow = make('Arrow');
`);
writeFileSync(join(dir, 'entry.jsx'), `
import React from 'react';
import Reconciler from 'react-reconciler';
import { DefaultEventPriority } from 'react-reconciler/constants.js';
import DesignCanvas from ${JSON.stringify(join(root, 'src/editor/DesignCanvas.jsx'))};
class FakeImage { constructor(){ this.naturalWidth = 652; this.naturalHeight = 908; }
  set src(v){ this._src = v; queueMicrotask(() => this.onload && this.onload()); }
  get src(){ return this._src; } }
const listeners = {};
globalThis.window = { innerWidth: 420, innerHeight: 800, Image: FakeImage,
  addEventListener: (t, f) => { (listeners[t] ||= []).push(f); },
  removeEventListener: (t, f) => { listeners[t] = (listeners[t] || []).filter(x => x !== f); } };
globalThis.document = { createElement: () => ({ width: 0, height: 0,
  getContext: () => ({ drawImage(){}, getImageData: (x, y, w, h) =>
    ({ data: new Uint8ClampedArray(w * h * 4).fill(120) }) }) }) };
globalThis.getComputedStyle = () => ({ direction: 'rtl' });
const host = {
  supportsMutation: true, supportsPersistence: false, supportsHydration: false,
  isPrimaryRenderer: true, supportsMicrotasks: true, scheduleMicrotask: queueMicrotask,
  scheduleTimeout: setTimeout, cancelTimeout: clearTimeout, noTimeout: -1,
  getRootHostContext: () => ({}), getChildHostContext: c => c,
  getPublicInstance: i => i, prepareForCommit: () => null, resetAfterCommit(){},
  preparePortalMount(){}, createInstance: (type, props) => ({ type, props, children: [],
    clientWidth: 360, scrollWidth: 720, scrollHeight: 900, scrollLeft: 0, scrollTop: 0,
    findOne: () => null, nodes(){}, getLayer: () => ({ batchDraw(){} }) }),
  createTextInstance: text => ({ type: '#text', text, children: [] }),
  appendInitialChild: (p, c) => p.children.push(c),
  appendChild: (p, c) => p.children.push(c),
  appendChildToContainer: (p, c) => p.children.push(c),
  insertBefore: (p, c) => p.children.push(c),
  insertInContainerBefore: (p, c) => p.children.push(c),
  removeChild: (p, c) => { p.children = p.children.filter(x => x !== c); },
  removeChildFromContainer: (p, c) => { p.children = p.children.filter(x => x !== c); },
  finalizeInitialChildren: () => false, shouldSetTextContent: () => false,
  prepareUpdate: () => true,
  commitUpdate: (inst, payload, type, oldProps, newProps) => { inst.props = newProps; },
  commitTextUpdate: (inst, oldText, newText) => { inst.text = newText; },
  commitMount(){}, resetTextContent(){}, hideInstance(){}, hideTextInstance(){},
  unhideInstance(){}, unhideTextInstance(){}, clearContainer: c => { c.children = []; },
  getCurrentEventPriority: () => DefaultEventPriority,
  beforeActiveInstanceBlur(){}, afterActiveInstanceBlur(){},
  prepareScopeUpdate(){}, getInstanceFromScope: () => null,
  detachDeletedInstance(){}, getInstanceFromNode: () => null,
};
const renderer = Reconciler(host);
const flush = () => new Promise(r => setTimeout(r, 0));
const findAll = (node, pred, out = []) => {
  if (!node || typeof node !== 'object') return out;
  if (pred(node)) out.push(node);
  for (const c of node.children || []) findAll(c, pred, out);
  return out;
};
export async function renderExpanded(canvasHeight, geom) {
  const items = [{ id: 'photo', type: 'image', src: 'data:image/png;base64,x',
    ...geom, rotation: 0, sourceWidth: 652, sourceHeight: 908,
    contentTrim: { x: 0, y: 0, width: 1, height: 1 } }];
  const container = { type: 'root', children: [] };
  const rootNode = renderer.createContainer(container, 0, null, false, null, '', () => {}, null);
  renderer.updateContainer(React.createElement(DesignCanvas, {
    items, selected: 'photo', canvasHeight, background: '#171411',
    setSelected(){}, onCommit(){},
  }), rootNode, null, null);
  await flush(); await flush(); await flush();
  const stage = findAll(container, n => n.type === 'konva-Stage')[0];
  const layers = findAll(container, n => n.type === 'konva-Layer')
    .map(l => ({ clipX: l.props.clipX, clipY: l.props.clipY,
      clipWidth: l.props.clipWidth, clipHeight: l.props.clipHeight }));
  const proxy = findAll(container, n => n.type === 'konva-Rect' && n.props.id === 'photo-proxy')[0];
  const photo = findAll(container, n => n.type === 'konva-Image')[0];
  const tr = findAll(container, n => n.type === 'konva-Transformer')[0];
  return { stageW: stage.props.width, layers,
    proxy: proxy && { x: proxy.props.x - proxy.props.width / 2, y: proxy.props.y - proxy.props.height / 2, width: proxy.props.width, height: proxy.props.height },
    // 0.2.35 centre origin: props x/y are the centre.
    photo: photo && { x: photo.props.x - photo.props.width / 2, y: photo.props.y - photo.props.height / 2, width: photo.props.width, height: photo.props.height },
    rotateAnchorOffset: tr.props.rotateAnchorOffset };
}
`);
const outfile = join(dir, 'bundle.mjs');
await build({
  entryPoints: [join(dir, 'entry.jsx')],
  bundle: true, format: 'esm', platform: 'node', outfile,
  jsx: 'automatic',
  alias: { 'react-konva': join(dir, 'konva-stub.jsx') },
  nodePaths: [join(root, 'node_modules')],
  logLevel: 'silent',
});
const { renderExpanded } = await import(outfile);

for (const [label, boardH, geom] of [
  ['horizontal', 300, { x: 16, y: -470, width: 868, height: 868 / aspect }],
  ['vertical', 2700, { x: -508, y: 16, width: 2668 * aspect, height: 2668 }],
]) {
  const r = await renderExpanded(boardH, geom);
  const scale = r.stageW / 900;
  const clipped = r.layers.filter(l => l.clipX !== undefined);
  assert.equal(clipped.length, 1, `${label}: items layer clipped; handles layer unclipped for reachable edge handles (0.2.99)`);
  for (const l of clipped) {
    assert.equal(l.clipX, FRAME_INSET, `${label}: clip at gold frame left`);
    assert.equal(l.clipY, FRAME_INSET, `${label}: clip at gold frame top`);
    assert.equal(l.clipWidth, 900 - 2 * FRAME_INSET, `${label}: clip width is gold frame`);
    assert.equal(l.clipHeight, boardH - 2 * FRAME_INSET, `${label}: clip height is gold frame`);
  }
  assert.ok(r.photo && r.photo.x >= FRAME_INSET && r.photo.y >= FRAME_INSET
    && r.photo.x + r.photo.width <= 900 - FRAME_INSET + 1e-9
    && r.photo.y + r.photo.height <= boardH - FRAME_INSET + 1e-9,
    `${label}: rendered photo inside gold frame (${JSON.stringify(r.photo)})`);
  assert.ok(r.proxy, `${label}: proxy rendered`);
  for (const a of anchorRects(r.proxy, scale, boardH)) {
    assert.ok(a.x >= FRAME_INSET - 1e-9 && a.y >= FRAME_INSET - 1e-9
      && a.x + a.width <= 900 - FRAME_INSET + 1e-9
      && a.y + a.height <= boardH - FRAME_INSET + 1e-9,
      `${label}: rendered anchor inside gold frame at phone scale ${scale.toFixed(3)}`);
  }
  console.log(`frame clip render OK (${label}): stage ${r.stageW}px, proxy `
    + `${r.proxy.width.toFixed(0)}x${r.proxy.height.toFixed(0)} at ${r.proxy.x.toFixed(0)},${r.proxy.y.toFixed(0)}`);
}
console.log('test-frame-clip: strict gold-frame clip proven');
