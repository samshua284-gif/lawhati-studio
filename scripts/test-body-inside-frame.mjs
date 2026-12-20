// 0.2.37 body itself inside the editor frame, every state.
// Hilal 2026-12-20 12:04, vertical screenshot at 150% zoom,
// view-pan, auto-align visible, photo at the top with black
// below: «تبقى مشكلتنا المتعبه لم تحل خروج جسم الصوره من
// إطار المحرر». Root cause: since 0.2.31 the STORED geometry
// was the real rect past the frame and only drawing was
// clipped, so the body lived outside however strict the clip.
// Now stored/drawn geometry is the body wholly inside the
// frame; expansion fills by cropping inside the photo. This
// test rasterises body + every anchor (incl. the long top
// handle) at phone scale and zoomed, WITHOUT applying any
// layer clip, and counts painted pixels outside the gold
// frame: must be zero in every intermediate step of expansion,
// body drag, flip/rotation, auto-align, and on opening a
// saved design whose body was outside. Both orientations.
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'esbuild';
import {
  boundTransformBox, clampImageItem, containRectInFrame, dragImageBody,
  proxyBoxForVisible, rotateAnchorOffsetForBody, rotatedRectCorners,
  virtualFromBody, fitRotatedBody, autoAlignGeometry, bodyInsideFrame,
  ANCHOR_SIZE, FRAME_INSET, PHOTO_INSET,
} from '../src/editor/canvasPan.js';

const aspect = 652 / 908;

// Rasterise a rotated rect (logical units) at scale, no clip,
// count pixel centres painted outside the gold frame.
function outsidePixelsRotated(rects, boardH, scale) {
  const W = Math.round(900 * scale), H = Math.round(boardH * scale);
  let outside = 0;
  for (const { rect, rotation } of rects) {
    const corners = rotatedRectCorners(rect, rotation);
    const xs = corners.map(c => c.x), ys = corners.map(c => c.y);
    const x0 = Math.max(0, Math.floor(Math.min(...xs) * scale));
    const x1 = Math.min(W, Math.ceil(Math.max(...xs) * scale));
    const y0 = Math.max(0, Math.floor(Math.min(...ys) * scale));
    const y1 = Math.min(H, Math.ceil(Math.max(...ys) * scale));
    const rad = -rotation * Math.PI / 180;
    const cx = rect.x + rect.width / 2, cy = rect.y + rect.height / 2;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const px = (x + 0.5) / scale - cx, py = (y + 0.5) / scale - cy;
      const lx = px * Math.cos(rad) - py * Math.sin(rad);
      const ly = px * Math.sin(rad) + py * Math.cos(rad);
      if (Math.abs(lx) > rect.width / 2 || Math.abs(ly) > rect.height / 2) continue;
      const gx = (x + 0.5) / scale, gy = (y + 0.5) / scale;
      if (gx < FRAME_INSET || gx > 900 - FRAME_INSET
        || gy < FRAME_INSET || gy > boardH - FRAME_INSET) outside++;
    }
  }
  return outside;
}

function assertBodyClean(body, rotation, boardH, scale, label) {
  assert.ok(bodyInsideFrame(body, rotation, boardH),
    `${label}: body corners inside frame (${JSON.stringify(body)} @${rotation})`);
  const proxy = proxyBoxForVisible(body, scale, boardH, rotation);
  const half = (ANCHOR_SIZE / 2) / scale;
  const rects = [{ rect: body, rotation }];
  // 8 anchors on proxy edges/corners, rotated with the box.
  const pc = rotatedRectCorners(proxy, rotation);
  const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  const centres = [...pc, mid(pc[0], pc[1]), mid(pc[1], pc[2]), mid(pc[2], pc[3]), mid(pc[3], pc[0])];
  for (const c of centres) {
    rects.push({ rect: { x: c.x - half, y: c.y - half, width: 2 * half, height: 2 * half }, rotation });
  }
  // Long top (flip) handle anchor.
  const offset = rotateAnchorOffsetForBody(body, proxy, scale, boardH, rotation);
  const rad = rotation * Math.PI / 180;
  const dist = proxy.height / 2 + offset / scale;
  const rc = {
    x: body.x + body.width / 2 + Math.sin(rad) * dist,
    y: body.y + body.height / 2 - Math.cos(rad) * dist,
  };
  rects.push({ rect: { x: rc.x - half, y: rc.y - half, width: 2 * half, height: 2 * half }, rotation });
  const outside = outsidePixelsRotated(rects, boardH, scale);
  assert.equal(outside, 0, `${label}: 0 body/anchor pixels outside gold frame, no clip (got ${outside})`);
  return proxy;
}

for (const [label, boardH, baseScale] of [['horizontal', 300, 342 / 900], ['vertical', 2700, 147 / 900]]) {
  const contained = containRectInFrame(652, 908, 900, boardH, PHOTO_INSET);
  const small = boardH === 300 ? contained
    : { x: 330, y: 700, width: contained.width / 2, height: contained.height / 2 };
  for (const zoom of [1, 1.5, 2.5]) {
    const scale = baseScale * zoom;
    // Expansion by every handle, 12 intermediate steps.
    for (const [handle, propose] of [
      ['right', (k) => ({ x: small.x, y: small.y, width: small.width + k * 1600, height: small.height })],
      ['left', (k) => ({ x: small.x - k * 1600, y: small.y, width: small.width + k * 1600, height: small.height })],
      ['bottom', (k) => ({ x: small.x, y: small.y, width: small.width, height: small.height + k * 3200 })],
      ['top', (k) => ({ x: small.x, y: small.y - k * 3200, width: small.width, height: small.height + k * 3200 })],
      ['corner', (k) => ({ x: small.x, y: small.y, width: small.width + k * 1600, height: small.height + k * 1600 / aspect })],
    ]) {
      const startProxy = proxyBoxForVisible(small, scale, boardH);
      let box = { x: startProxy.x * scale, y: startProxy.y * scale, width: startProxy.width * scale, height: startProxy.height * scale, rotation: 0 };
      const ctx = { startBody: small, startGeom: virtualFromBody(small, undefined, aspect), cropAspect: aspect, proxyInsets: startProxy.insets, onExpand: null };
      let body = small;
      for (let step = 1; step <= 12; step++) {
        const req = propose(step / 12);
        const i = ctx.proxyInsets;
        ctx.onExpand = (b) => { body = b; };
        box = boundTransformBox(box, {
          x: (req.x + i.left) * scale, y: (req.y + i.top) * scale,
          width: (req.width - i.left - i.right) * scale,
          height: (req.height - i.top - i.bottom) * scale, rotation: 0,
        }, scale, boardH, aspect, ctx);
        assertBodyClean(body, 0, boardH, scale, `${label} expand ${handle} zoom${zoom} step${step}`);
      }
      // 0.2.43: single-axis stretch flush at that edge, other
      // axis kept; corner expansion fills the frame.
      const flush = {
        right: Math.abs(body.x + body.width - 884) < 1e-6 && Math.abs(body.height - small.height) < 1e-6,
        left: Math.abs(body.x - 16) < 1e-6 && Math.abs(body.height - small.height) < 1e-6,
        bottom: Math.abs(body.y + body.height - (boardH - 16)) < 1e-6 && Math.abs(body.width - small.width) < 1e-6,
        top: Math.abs(body.y - 16) < 1e-6 && Math.abs(body.width - small.width) < 1e-6,
        corner: Math.abs(body.width - 868) < 1e-6 && Math.abs(body.height - (boardH - 2 * PHOTO_INSET)) < 1e-6,
      }[handle];
      assert.ok(flush,
        `${label} expand ${handle} zoom${zoom}: stretch flush / corner fills, body inside frame`);
      // Body drag strong in every direction from expanded:
      // crop shifts, body stays filling inside.
      const item = clampImageItem({ type: 'image', ...body, cropOffset: { x: 0.2, y: 0.2 }, cropAspect: aspect, sourceWidth: 652, sourceHeight: 908 }, boardH);
      for (const [dx, dy] of [[9999, 0], [-9999, 0], [0, 9999], [0, -9999], [9999, 9999]]) {
        const p = dragImageBody({ x: 0, y: 0 }, { x: dx, y: dy }, item, item.cropOffset, aspect, boardH, scale);
        assertBodyClean(p.body, 0, boardH, scale, `${label} drag expanded zoom${zoom} ${dx},${dy}`);
      }
    }
    // Screenshot geometry: vertical, body width-full at top,
    // black below, 150% — drag body down/up/left/right hard.
    const shot = boardH === 2700
      ? { x: PHOTO_INSET, y: PHOTO_INSET, width: 868, height: 1208 }
      : { x: 200, y: PHOTO_INSET, width: 500, height: 268 };
    assertBodyClean(shot, 0, boardH, scale, `${label} screenshot geometry zoom${zoom}`);
    for (const [dx, dy] of [[0, 9999], [0, -9999], [9999, 0], [-9999, 0]]) {
      const p = dragImageBody({ x: 0, y: 0 }, { x: dx, y: dy }, shot, undefined, aspect, boardH, scale);
      assertBodyClean(p.body, 0, boardH, scale, `${label} screenshot drag zoom${zoom} ${dx},${dy}`);
    }
    // Flip/rotation by the long top handle, intermediate steps,
    // small and expanded bodies.
    const expanded = { x: PHOTO_INSET, y: PHOTO_INSET, width: 868, height: boardH - 2 * PHOTO_INSET };
    for (const [kind, geom] of [['small', small], ['expanded', expanded], ['screenshot', shot]]) {
      for (const target of [180, -90, 45, -180]) {
        const proxy0 = proxyBoxForVisible(geom, scale, boardH, 0);
        let box = { x: proxy0.x * scale, y: proxy0.y * scale, width: proxy0.width * scale, height: proxy0.height * scale, rotation: 0 };
        const ctx = { startBody: geom, startGeom: virtualFromBody(geom, { x: 0.2, y: 0.2 }, aspect), cropAspect: aspect, proxyInsets: proxy0.insets,
          onRotate: (r, body) => assertBodyClean(body, r, boardH, scale, `${label} flip ${kind} zoom${zoom} ${r}deg`),
          onExpand: () => { throw new Error('rotater must not expand'); } };
        for (let step = 1; step <= 12; step++) {
          const angle = target * step / 12;
          // Konva box rotation is radians; onRotate gets degrees.
          box = boundTransformBox(box, { ...box, rotation: angle * Math.PI / 180 }, scale, boardH, aspect, ctx);
          assert.ok(Math.abs(box.rotation - angle * Math.PI / 180) < 1e-12, `${label} flip ${kind}: angle by drag`);
        }
      }
      // Rotation slider path (clamp on commit) at hard angles.
      for (const rotation of [45, 90, -135, 180]) {
        const clamped = clampImageItem({ type: 'image', ...geom, rotation, cropOffset: { x: 0.2, y: 0.2 }, cropAspect: aspect, sourceWidth: 652, sourceHeight: 908 }, boardH);
        assertBodyClean(clamped, rotation, boardH, scale, `${label} slider ${kind} zoom${zoom} ${rotation}deg`);
      }
      // Auto-align from a corner, rotated and not.
      for (const rotation of [0, 45, 180]) {
        const item = { id: 'p', type: 'image', ...geom, x: PHOTO_INSET, y: PHOTO_INSET, rotation, cropOffset: { x: 0, y: 0 }, cropAspect: aspect, sourceWidth: 652, sourceHeight: 908 };
        const a = autoAlignGeometry(item, boardH);
        const aligned = clampImageItem({ ...item, ...a }, boardH);
        assert.equal(a.rotation, 0, `${label} auto-align ${kind}: tilt removed`);
        assert.equal(aligned.rotation, 0, `${label} auto-align ${kind}: stored straight`);
        assertBodyClean(aligned, 0, boardH, scale, `${label} auto-align ${kind} zoom${zoom} ${rotation}deg`);
      }
    }
    // Saved design with body outside (0.2.27-0.2.36) opens inside.
    for (const saved of [
      { type: 'image', x: -400, y: -800, width: 1600, height: 1600 / aspect, sourceWidth: 652, sourceHeight: 908 },
      { type: 'image', x: 800, y: boardH - 50, width: 600, height: 600 / aspect, rotation: 45, sourceWidth: 652, sourceHeight: 908 },
      { type: 'image', x: 0, y: 0, width: 900, height: boardH, sourceWidth: 652, sourceHeight: 908 },
      { type: 'image', x: -9999, y: -9999, width: 300, height: 200, sourceWidth: 652, sourceHeight: 908 },
    ]) {
      const opened = clampImageItem(saved, boardH);
      assertBodyClean(opened, opened.rotation || 0, boardH, scale, `${label} saved-outside zoom${zoom}`);
      assert.deepEqual(clampImageItem(JSON.parse(JSON.stringify(opened)), boardH), opened,
        `${label} saved-outside zoom${zoom}: stable on reopen`);
    }
  }
  console.log(`body-inside-frame pixel tests OK (${label}): 0 outside pixels, no clip, every step`);
}

// --- Real DesignCanvas render: expanded + rotated body inside ---
const root = new URL('..', import.meta.url).pathname;
const dir = mkdtempSync(join(tmpdir(), 'lawhati-body-inside-'));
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
export async function render(canvasHeight, item) {
  const container = { type: 'root', children: [] };
  const rootNode = renderer.createContainer(container, 0, null, false, null, '', () => {}, null);
  renderer.updateContainer(React.createElement(DesignCanvas, {
    items: [item], selected: item.id, canvasHeight, background: '#171411',
    setSelected(){}, onCommit(){},
  }), rootNode, null, null);
  await flush(); await flush(); await flush();
  const pick = n => n && { x: n.props.x, y: n.props.y, width: n.props.width,
    height: n.props.height, rotation: n.props.rotation };
  const stage = findAll(container, n => n.type === 'konva-Stage')[0];
  const tr = findAll(container, n => n.type === 'konva-Transformer')[0];
  return { stageW: stage.props.width,
    photo: pick(findAll(container, n => n.type === 'konva-Image')[0]),
    proxy: pick(findAll(container, n => n.type === 'konva-Rect' && n.props.id === item.id + '-proxy')[0]),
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
const { render } = await import(outfile);

for (const [label, boardH, item] of [
  ['horizontal expanded rotated', 300, { id: 'photo', type: 'image', src: 'data:image/png;base64,x', x: 16, y: 16, width: 868, height: 268, rotation: 45, cropOffset: { x: 0, y: 0.39 }, cropAspect: aspect, sourceWidth: 652, sourceHeight: 908, contentTrim: { x: 0, y: 0, width: 1, height: 1 } }],
  ['vertical screenshot 150% shape', 2700, { id: 'photo', type: 'image', src: 'data:image/png;base64,x', x: 16, y: 16, width: 868, height: 1208, rotation: 0, sourceWidth: 652, sourceHeight: 908, contentTrim: { x: 0, y: 0, width: 1, height: 1 } }],
  ['vertical saved-outside rotated', 2700, { id: 'photo', type: 'image', src: 'data:image/png;base64,x', x: -508, y: 16, width: 1916, height: 2668, rotation: -90, sourceWidth: 652, sourceHeight: 908, contentTrim: { x: 0, y: 0, width: 1, height: 1 } }],
]) {
  const r = await render(boardH, item);
  assert.ok(r.photo && r.proxy, `${label}: photo and proxy rendered`);
  const body = { x: r.photo.x - r.photo.width / 2, y: r.photo.y - r.photo.height / 2, width: r.photo.width, height: r.photo.height };
  const scale = r.stageW / 900;
  assertBodyClean(body, r.photo.rotation || 0, boardH, scale, `${label} rendered`);
  assertBodyClean(body, r.photo.rotation || 0, boardH, scale * 1.5, `${label} rendered zoom150`);
  console.log(`body-inside render OK (${label}): body ${body.width.toFixed(0)}x${body.height.toFixed(0)} inside frame`);
}
console.log('test-body-inside-frame: body itself inside frame in every state');
