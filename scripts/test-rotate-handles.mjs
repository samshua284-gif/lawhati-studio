// 0.2.35 handles stay glued to the photo after the top flip handle.
// Hilal 2026-12-20 11:55, screenshot: «نجح التوسيع داخل الاطار لكن
// بعد تحريك مقبض الانعكاس العلوي تخرج المقابض من الصوره في الافقي
// والعمودي» — the small flipped photo sat above its handles box,
// separated by its full height. Diagnosis: the photo node rotated
// about its top-left corner (Konva default origin) while the
// Transformer rotates its box about the box centre
// (rotateAroundCenter in Konva's Transformer), and the axis-aligned
// proxy insets also shifted the proxy centre off the photo centre.
// Fix: photo and proxy both centre-origin, proxy shrinks
// symmetrically (centre = visible centre exactly, rotated corners
// kept inside the gold frame), and boundTransformBox converts the
// rotated Konva box through the centre both ways so resizing after
// a flip cannot displace the handles either. This test drags the
// rotater in intermediate steps through the real boundBoxFunc,
// checks corner-to-corner glue and frame containment at phone
// scale in both orientations, expands after a flip, and renders
// the real DesignCanvas (react-konva stubbed) flipped.
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'esbuild';
import {
  boundTransformBox, proxyBoxForVisible, fitRotatedBody, virtualFromBody,
  rotatedRectCorners, boxForRotatedRect, rectForRotatedBox, bodyInsideFrame,
  ANCHOR_SIZE, FRAME_INSET, PHOTO_INSET, autoAlignGeometry, clampImageItem,
} from '../src/editor/canvasPan.js';

const canvas = readFileSync(new URL('../src/editor/DesignCanvas.jsx', import.meta.url), 'utf8');
assert.match(canvas, /x=\{pos\.x\+pos\.width\/2\} y=\{pos\.y\+pos\.height\/2\} offsetX=\{pos\.width\/2\} offsetY=\{pos\.height\/2\}/,
  'photo node centre-origin: flip rotates about its centre');
assert.match(canvas, /x=\{selectedProxy\.x\+selectedProxy\.width\/2\} y=\{selectedProxy\.y\+selectedProxy\.height\/2\} offsetX=\{selectedProxy\.width\/2\} offsetY=\{selectedProxy\.height\/2\}/,
  'proxy node centre-origin, same centre as photo');
assert.match(canvas, /node\.x\(v\.x\+v\.width\/2\);node\.y\(v\.y\+v\.height\/2\)/,
  'body drag keeps centre origin');
assert.match(canvas, /node\.x\(body\.x\+body\.width\/2\);node\.y\(body\.y\+body\.height\/2\)/,
  'live expansion keeps centre origin');

const centre = (r) => ({ x: r.x + r.width / 2, y: r.y + r.height / 2 });

function assertGlued(geom, boardH, scale, rotation, label) {
  // 0.2.37: geom is the body; at an angle the body is the
  // rotation-fitted body, corners wholly inside the frame.
  const visible = fitRotatedBody(geom, rotation, boardH, PHOTO_INSET);
  assert.ok(bodyInsideFrame(visible, rotation, boardH),
    `${label}: body corners inside frame at ${rotation}deg`);
  const proxy = proxyBoxForVisible(visible, scale, boardH, rotation);
  const vc = centre(visible), pc = centre(proxy);
  assert.ok(Math.abs(vc.x - pc.x) < 1e-9 && Math.abs(vc.y - pc.y) < 1e-9,
    `${label}: proxy centre = photo centre (${pc.x},${pc.y} vs ${vc.x},${vc.y})`);
  const photoCorners = rotatedRectCorners(visible, rotation);
  const proxyCorners = rotatedRectCorners(proxy, rotation);
  const insetDist = Math.hypot(proxy.insets.left, proxy.insets.top);
  for (let i = 0; i < 4; i++) {
    const d = Math.hypot(photoCorners[i].x - proxyCorners[i].x, photoCorners[i].y - proxyCorners[i].y);
    assert.ok(Math.abs(d - insetDist) < 1e-6,
      `${label}: handle corner ${i} glued to photo corner, inset ${d.toFixed(2)} logical`);
    // Anchors (10px centred on proxy corners) inside the gold frame.
    const half = (ANCHOR_SIZE / 2 + 1) / scale;
    assert.ok(proxyCorners[i].x - half >= FRAME_INSET - 1e-6
      && proxyCorners[i].y - half >= FRAME_INSET - 1e-6
      && proxyCorners[i].x + half <= 900 - FRAME_INSET + 1e-6
      && proxyCorners[i].y + half <= boardH - FRAME_INSET + 1e-6,
      `${label}: anchor ${i} inside gold frame at ${rotation}deg`);
  }
  return { visible, proxy };
}

for (const [label, boardH, scale] of [['horizontal', 300, 342 / 900], ['vertical', 2700, 147 / 900]]) {
  const small = boardH === 300
    ? { x: 330, y: 77.5, width: 240, height: 145 }
    : { x: 330, y: 700, width: 240, height: 145 }; // his screenshot shape
  const expanded = boardH === 300
    ? { x: 16, y: 16, width: 868, height: 268 }
    : { x: 16, y: 16, width: 868, height: 2668 };
  for (const [kind, geom] of [['small', small], ['expanded', expanded]]) {
    // Drag the long top handle in 12 intermediate steps to a full
    // flip, a quarter turn and a partial turn, through the real
    // boundBoxFunc the Transformer calls each step.
    for (const target of [180, -90, 45]) {
      const { visible, proxy } = assertGlued(geom, boardH, scale, 0, `${label} ${kind} start`);
      let box = boxForRotatedRect(proxy, 0, scale);
      let liveRotation = 0;
      const ctx = {
        startBody: geom, startGeom: geom, proxyInsets: proxy.insets,
        onRotate: (r, body) => { liveRotation = r;
          assert.ok(bodyInsideFrame(body, r, boardH), `${label} ${kind}: live body inside at ${r}deg`); },
        onExpand: () => { throw new Error('rotater must not expand'); },
      };
      for (let step = 1; step <= 12; step++) {
        const angle = target * step / 12;
        // Konva's Transformer box rotation is RADIANS (0.2.39:
        // feeding degrees here hid the field failure where the
        // photo turned ~2.6deg on a 180deg flip drag).
        const proposed = { ...boxForRotatedRect(proxy, angle, scale), rotation: angle * Math.PI / 180 };
        box = boundTransformBox(box, proposed, scale, boardH, geom.width / geom.height, ctx);
        assert.ok(Math.abs(liveRotation - angle) < 1e-9, `${label} ${kind} step ${step}: photo rotates by the drag`);
        assert.ok(Math.abs(box.rotation - angle * Math.PI / 180) < 1e-12, `${label} ${kind} step ${step}: handles box same angle (radians to Konva)`);
        assertGlued(geom, boardH, scale, angle, `${label} ${kind} rotater ${angle}deg`);
      }
      // Released at the target angle: still glued; centre kept
      // unless the frame forced a shift to keep corners inside.
      const after = assertGlued(geom, boardH, scale, target, `${label} ${kind} released ${target}deg`);
      if (target === 180) assert.deepEqual(centre(after.visible), centre(visible),
        `${label} ${kind}: flip keeps photo centre in place`);
    }
    // Resize/expand AFTER a flip: the rotated Konva box must come
    // back centred on the visible part, handles inside the frame,
    // expansion still filling the frame (0.2.31 success kept).
    for (const rotation of [180, 45, -90]) {
      const { visible: startBody, proxy } = assertGlued(geom, boardH, scale, rotation, `${label} ${kind} pre-resize ${rotation}deg`);
      const cropAspect = kind === 'expanded' ? 652 / 908 : geom.width / geom.height;
      let liveGeom = startBody;
      const ctx = {
        startBody, startGeom: virtualFromBody(startBody, { x: 0.25, y: 0.25 }, cropAspect),
        cropAspect, proxyInsets: proxy.insets,
        onExpand: (g) => { liveGeom = g; },
        onRotate: () => { throw new Error('resize must not rotate'); },
      };
      const bigProxy = {
        x: centre(proxy).x - 2000, y: centre(proxy).y - 2000, width: 4000, height: 4000,
      };
      const out = boundTransformBox(
        { ...boxForRotatedRect(proxy, rotation, scale), rotation: rotation * Math.PI / 180 },
        { ...boxForRotatedRect(bigProxy, rotation, scale), rotation: rotation * Math.PI / 180 },
        scale, boardH, cropAspect, ctx);
      assert.ok(Math.abs(out.rotation - rotation * Math.PI / 180) < 1e-12, `${label} ${kind} resize ${rotation}deg: angle kept`);
      const outRect = rectForRotatedBox({ ...out, rotation }, scale);
      const visible = liveGeom;
      assert.ok(bodyInsideFrame(visible, rotation, boardH),
        `${label} ${kind} expanded after ${rotation}deg flip: body inside frame`);
      assert.ok(Math.abs(centre(outRect).x - centre(visible).x) < 1e-6
        && Math.abs(centre(outRect).y - centre(visible).y) < 1e-6,
        `${label} ${kind} resize ${rotation}deg: returned handles centred on photo`);
      if (rotation === 180) assert.ok(Math.abs(visible.width - 868) < 1e-6
        && Math.abs(visible.height - (boardH - 2 * PHOTO_INSET)) < 1e-6,
        `${label} ${kind} resize ${rotation}deg: expansion still fills frame`);
    }
  }
}
console.log('rotate handles geometry passed: glued every step, both orientations');

// --- Real DesignCanvas render, flipped, both orientations ---
const root = new URL('..', import.meta.url).pathname;
const dir = mkdtempSync(join(tmpdir(), 'lawhati-rotate-handles-'));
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
export async function renderFlipped(canvasHeight, geom, rotation) {
  const items = [{ id: 'photo', type: 'image', src: 'data:image/png;base64,x',
    ...geom, rotation, sourceWidth: 652, sourceHeight: 908,
    contentTrim: { x: 0, y: 0, width: 1, height: 1 } }];
  const container = { type: 'root', children: [] };
  const rootNode = renderer.createContainer(container, 0, null, false, null, '', () => {}, null);
  renderer.updateContainer(React.createElement(DesignCanvas, {
    items, selected: 'photo', canvasHeight, background: '#171411',
    setSelected(){}, onCommit(){},
  }), rootNode, null, null);
  await flush(); await flush(); await flush();
  const pick = n => n && { x: n.props.x, y: n.props.y, width: n.props.width,
    height: n.props.height, offsetX: n.props.offsetX, offsetY: n.props.offsetY,
    rotation: n.props.rotation };
  return {
    photo: pick(findAll(container, n => n.type === 'konva-Image')[0]),
    proxy: pick(findAll(container, n => n.type === 'konva-Rect' && n.props.id === 'photo-proxy')[0]),
  };
}
export async function renderAlign(canvasHeight, items, selected) {
  let committed = null;
  const container = { type: 'root', children: [] };
  const rootNode = renderer.createContainer(container, 0, null, false, null, '', () => {}, null);
  renderer.updateContainer(React.createElement(DesignCanvas, {
    items, selected, canvasHeight, background: '#171411',
    setSelected(){}, onCommit: next => { committed = next; },
  }), rootNode, null, null);
  await flush(); await flush(); await flush();
  const btn = findAll(container, n => n.type === 'button'
    && (n.children || []).some(c => c.type === '#text' && c.text === 'محاذاة تلقائيًا'))[0];
  if (!btn) return { found: false, committed };
  const disabled = !!btn.props.disabled;
  if (!disabled) btn.props.onClick();
  await flush();
  return { found: true, disabled, committed };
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
const { renderFlipped, renderAlign } = await import(outfile);

for (const [label, boardH, geom] of [
  ['horizontal', 300, { x: 330, y: 77.5, width: 240, height: 145 }],
  ['vertical', 2700, { x: 330, y: 700, width: 240, height: 145 }],
  ['horizontal expanded', 300, { x: 16, y: 16, width: 868, height: 268, cropOffset: { x: 0, y: 0.39 }, cropAspect: 652 / 908 }],
  ['vertical expanded', 2700, { x: 16, y: 16, width: 868, height: 2668, cropOffset: { x: 0.39, y: 0 }, cropAspect: 652 / 908 }],
]) {
  for (const rotation of [180, 45, -90]) {
    const r = await renderFlipped(boardH, geom, rotation);
    assert.ok(r.photo && r.proxy, `${label} ${rotation}deg: photo and proxy rendered`);
    assert.equal(r.photo.rotation, rotation, `${label}: photo flipped by the handle`);
    assert.equal(r.proxy.rotation, rotation, `${label}: handles same angle`);
    assert.ok(Math.abs(r.photo.offsetX - r.photo.width / 2) < 1e-9
      && Math.abs(r.photo.offsetY - r.photo.height / 2) < 1e-9,
      `${label}: photo centre origin`);
    assert.ok(Math.abs(r.proxy.offsetX - r.proxy.width / 2) < 1e-9
      && Math.abs(r.proxy.offsetY - r.proxy.height / 2) < 1e-9,
      `${label}: proxy centre origin`);
    assert.ok(Math.abs(r.photo.x - r.proxy.x) < 1e-6 && Math.abs(r.photo.y - r.proxy.y) < 1e-6,
      `${label} ${rotation}deg: photo and handles share one centre `
      + `(${r.photo.x},${r.photo.y} vs ${r.proxy.x},${r.proxy.y})`);
    const photoRect = { x: r.photo.x - r.photo.width / 2, y: r.photo.y - r.photo.height / 2, width: r.photo.width, height: r.photo.height };
    const proxyRect = { x: r.proxy.x - r.proxy.width / 2, y: r.proxy.y - r.proxy.height / 2, width: r.proxy.width, height: r.proxy.height };
    const pc = rotatedRectCorners(photoRect, rotation);
    const hc = rotatedRectCorners(proxyRect, rotation);
    for (let i = 0; i < 4; i++) {
      const d = Math.hypot(pc[i].x - hc[i].x, pc[i].y - hc[i].y);
      assert.ok(d < 60, `${label} ${rotation}deg: rendered handle corner ${i} on photo edge (inset ${d.toFixed(1)})`);
      assert.ok(pc[i].x >= PHOTO_INSET - 1e-6 && pc[i].y >= PHOTO_INSET - 1e-6
        && pc[i].x <= 900 - PHOTO_INSET + 1e-6 && pc[i].y <= boardH - PHOTO_INSET + 1e-6,
        `${label} ${rotation}deg: rendered body corner ${i} inside frame`);
    }
  }
  console.log(`rotate handles render OK (${label}): flipped photo and handles share centre`);
}
console.log('test-rotate-handles: handles glued after flip, both orientations');

// --- 0.2.35 auto-align button above the frame, both orientations ---
for (const [label, boardH] of [['horizontal', 300], ['vertical', 2700]]) {
  // Small photo off-centre near a corner -> centred inside frame.
  const small = { id: 'photo', type: 'image', x: 30, y: 30, width: 240, height: 145,
    rotation: 180, sourceWidth: 652, sourceHeight: 908 };
  const a = autoAlignGeometry(small, boardH);
  assert.ok(Math.abs(a.x + 120 - 450) < 1e-9 && Math.abs(a.y + 72.5 - boardH / 2) < 1e-9,
    `${label}: auto-align centres photo in frame`);
  assert.equal(a.rotation, 0, `${label}: auto-align removes tilt`);
  assert.equal(a.width, 240, `${label}: auto-align keeps current width`);
  assert.equal(a.height, 145, `${label}: auto-align keeps current height`);
  assert.ok(a.x >= PHOTO_INSET && a.y >= PHOTO_INSET
    && a.x + 240 <= 900 - PHOTO_INSET && a.y + 145 <= boardH - PHOTO_INSET,
    `${label}: aligned photo inside frame, handles glued (centre kept)`);
  // Expanded photo -> visible part symmetric, still filling frame.
  const expanded = boardH === 300
    ? { id: 'photo', type: 'image', x: 16, y: -800, width: 868, height: 1208, sourceWidth: 652, sourceHeight: 908 }
    : { id: 'photo', type: 'image', x: -900, y: 16, width: 1916, height: 2668, sourceWidth: 652, sourceHeight: 908 };
  const ea = autoAlignGeometry(expanded, boardH);
  const aligned = clampImageItem({ ...expanded, ...ea }, boardH);
  const vis = aligned;
  assert.ok(Math.abs(vis.width - 868) < 1e-6 && Math.abs(vis.height - (boardH - 2 * PHOTO_INSET)) < 1e-6,
    `${label}: aligned expanded photo still fills frame`);
  assert.ok(Math.abs(aligned.x + aligned.width / 2 - 450) < 1e-6
    && Math.abs(aligned.y + aligned.height / 2 - boardH / 2) < 1e-6,
    `${label}: expanded photo centred, crop symmetric`);
  // 0.2.40: tilted by the top handle (his screenshot: slight
  // tilt, vertical, 150%) -> align centres at current size, no tilt.
  for (const rotation of [-7, 45, -90, 180]) {
    for (const base of [
      { id: 'photo', type: 'image', x: 330, y: boardH / 2, width: 240, height: 145,
        sourceWidth: 652, sourceHeight: 908 },
      { id: 'photo', type: 'image', x: 16, y: 16, width: 868, height: boardH - 32,
        cropOffset: { x: 0.2, y: 0.2 }, cropAspect: 652 / 908,
        sourceWidth: 652, sourceHeight: 908 },
    ]) {
      const item = { ...base, rotation };
      const before = clampImageItem(item, boardH);
      const a2 = autoAlignGeometry(item, boardH);
      const aligned2 = clampImageItem({ ...item, ...a2 }, boardH);
      assert.equal(aligned2.rotation, 0, `${label} ${rotation}deg: align straightens`);
      assert.ok(Math.abs(aligned2.x + aligned2.width / 2 - 450) < 1e-6
        && Math.abs(aligned2.y + aligned2.height / 2 - boardH / 2) < 1e-6,
        `${label} ${rotation}deg: align centres`);
      const kFit = Math.min(1, (900 - 2 * PHOTO_INSET) / before.width,
        (boardH - 2 * PHOTO_INSET) / before.height);
      assert.ok(Math.abs(aligned2.width - before.width * kFit) < 1e-6
        && Math.abs(aligned2.height - before.height * kFit) < 1e-6,
        `${label} ${rotation}deg: align keeps current size`);
      assert.ok(bodyInsideFrame(aligned2, 0, boardH),
        `${label} ${rotation}deg: aligned inside frame`);
      const proxy2 = proxyBoxForVisible(aligned2, boardH === 300 ? 342 / 900 : 147 / 900, boardH, 0);
      assert.ok(Math.abs(proxy2.x + proxy2.width / 2 - 450) < 1e-6
        && Math.abs(proxy2.y + proxy2.height / 2 - boardH / 2) < 1e-6,
        `${label} ${rotation}deg: handles centred on aligned photo`);
    }
  }
  // Text and shape centre inside the frame too; locked untouched.
  const t = autoAlignGeometry({ type: 'text', x: 0, y: 0, width: 300, fontSize: 40, lineHeight: 1.2 }, boardH);
  assert.ok(Math.abs(t.x + 150 - 450) < 1e-9 && t.y >= FRAME_INSET, `${label}: text centred`);
  const sh = autoAlignGeometry({ type: 'shape', x: 0, y: 0, width: 200, height: 100 }, boardH);
  assert.ok(Math.abs(sh.x + 100 - 450) < 1e-9 && Math.abs(sh.y + 50 - boardH / 2) < 1e-9,
    `${label}: shape centred`);
  assert.equal(autoAlignGeometry({ ...small, locked: true }, boardH), null,
    `${label}: locked element not aligned`);
  // Real button above the frame, pressed at phone width render.
  const items = [{ ...small, src: 'data:image/png;base64,x',
    contentTrim: { x: 0, y: 0, width: 1, height: 1 } }];
  const r = await renderAlign(boardH, items, 'photo');
  assert.ok(r.found && !r.disabled, `${label}: «محاذاة تلقائيًا» button above frame`);
  assert.ok(r.committed, `${label}: pressing align commits`);
  const placed = r.committed[0];
  assert.ok(Math.abs(placed.x + placed.width / 2 - 450) < 1e-6
    && Math.abs(placed.y + placed.height / 2 - boardH / 2) < 1e-6,
    `${label}: button press centres selected photo (${placed.x},${placed.y})`);
  assert.equal(placed.rotation, 0, `${label}: align straightens flip to no tilt, handles glued`);
  console.log(`auto-align OK (${label}): button centres selected element inside frame`);
}
console.log('test-rotate-handles: auto-align centres straight, no tilt, both orientations');
