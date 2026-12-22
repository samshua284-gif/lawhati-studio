// 0.2.99, Hilal: «بعد تكبير الاطار الشفاف لايمكن تكبيره او تصغير
// والتسميات خلفه تتحرك». Drags the REAL Konva Transformer anchors
// of an edge-filling frame shape (business-card geometry), wired as
// DesignCanvas wires shapes now: 11px anchors, 30px hit band,
// boundShapeBox inside the board, unclipped transformer layer.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { boundShapeBox, commitShapeTransform, SHAPE_ANCHOR_SIZE, SHAPE_ANCHOR_HIT, SHAPE_FRAME_INSET } from '../src/editor/shapeTransform.js';
import { frozenActive, thawForMode } from '../src/editor/imageFreeze.js';

const listeners = {};
function makeCtx(canvas) {
  const base = { canvas, measureText: t => ({ width: String(t).length * 10 }),
    getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }),
    createLinearGradient: () => ({ addColorStop() {} }),
    createRadialGradient: () => ({ addColorStop() {} }), createPattern: () => ({}) };
  return new Proxy(base, { get(t, p) { if (p in t) return t[p]; return () => {}; },
    set(t, p, v) { t[p] = v; return true; } });
}
function makeEl(tag) {
  return { tagName: String(tag).toUpperCase(), style: {}, children: [], childNodes: [],
    width: 0, height: 0, clientWidth: 360, clientHeight: 500, _ls: {},
    appendChild(c) { this.children.push(c); c.parentNode = this; return c; },
    removeChild(c) { this.children = this.children.filter(x => x !== c); return c; },
    insertBefore(c) { this.children.push(c); return c; },
    setAttribute() {}, getAttribute() { return null; }, removeAttribute() {},
    addEventListener(t, f) { (this._ls[t] ||= []).push(f); },
    removeEventListener(t, f) { this._ls[t] = (this._ls[t] || []).filter(x => x !== f); },
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 360, height: 500, right: 360, bottom: 500 }),
    getContext() { return makeCtx(this); }, toDataURL: () => 'data:,' };
}
globalThis.window = globalThis;
globalThis.document = { createElement: makeEl, documentElement: makeEl('html'),
  body: makeEl('body'), addEventListener() {}, removeEventListener() {} };
globalThis.addEventListener = (t, f) => { (listeners[t] ||= []).push(f); };
globalThis.removeEventListener = (t, f) => { listeners[t] = (listeners[t] || []).filter(x => x !== f); };
globalThis.devicePixelRatio = 1;
globalThis.requestAnimationFrame = cb => setTimeout(cb, 0);
globalThis.Image = class { constructor() { this.naturalWidth = 652; this.naturalHeight = 908; } };
const require = createRequire(new URL('../package.json', import.meta.url).pathname);
const Konva = require(new URL('../node_modules/konva/lib/index.js', import.meta.url).pathname);
const T = (x, y) => ({ clientX: x, clientY: y, identifier: 0 });
const touch = (type, x, y) => ({ type, touches: type === 'touchend' ? [] : [T(x, y)],
  changedTouches: [T(x, y)], preventDefault() {} });
const fireWindow = (type, x, y) => { for (const f of [...(listeners[type] || [])]) f(touch(type, x, y)); };

const SCALE = 0.38, EFF_W = 900, EFF_H = 500;
function scene(shapeGeom = { x: 70, y: 55, width: 760, height: 390 }) {
  const item = { id: 'frame', type: 'shape', shapeKind: 'rect', rotation: 0, ...shapeGeom };
  const stage = new Konva.Stage({ container: makeEl('div'), width: Math.round(EFF_W * SCALE),
    height: Math.round(EFF_H * SCALE), scaleX: SCALE, scaleY: SCALE });
  const layer = new Konva.Layer(); stage.add(layer);
  const shape = new Konva.Rect({ id: item.id, ...shapeGeom, fill: 'rgba(0,0,0,0)', stroke: '#999' });
  const label = new Konva.Text({ id: 'label', x: 300, y: 120, width: 300, text: 'label',
    fontSize: 42, fontFamily: 'Tahoma', align: 'center' });
  layer.add(shape); layer.add(label); // texts above the frame shape
  const tlayer = new Konva.Layer(); stage.add(tlayer);
  let patch = null;
  shape.on('transformend', () => {
    patch = commitShapeTransform(item, shape);
    shape.scaleX(1); shape.scaleY(1);
  });
  const tr = new Konva.Transformer({ rotateEnabled: true, rotateAnchorOffset: 50,
    keepRatio: false, flipEnabled: true, anchorSize: SHAPE_ANCHOR_SIZE,
    anchorCornerRadius: 2, anchorStrokeWidth: 1.5,
    anchorStroke: '#e9b94f', anchorFill: 'rgba(0,0,0,0)',
    anchorStyleFunc: node => node.hitStrokeWidth(SHAPE_ANCHOR_HIT),
    boundBoxFunc: (o, n) => boundShapeBox(o, n, SCALE, EFF_W, EFF_H) });
  tlayer.add(tr); tr.nodes([shape]); tr.update();
  return { stage, shape, label, tr, item, get patch() { return patch; } };
}
function drag(sc, anchorName, dx, dy, steps = 20) {
  const anchor = sc.tr.findOne('.' + anchorName);
  const start = anchor.getAbsolutePosition();
  sc.stage.setPointersPositions(touch('touchstart', start.x, start.y));
  anchor.fire('touchstart', { evt: touch('touchstart', start.x, start.y) });
  for (let i = 1; i <= steps; i++) {
    fireWindow('touchmove', start.x + dx * i, start.y + dy * i);
  }
  fireWindow('touchend', start.x + dx * steps, start.y + dy * steps);
  return anchor;
}

// Anchors: reachable size + hit band at phone scale, centres inside board.
{
  const sc = scene();
  for (const name of ['top-left', 'top-center', 'top-right', 'middle-right',
    'bottom-right', 'bottom-center', 'bottom-left', 'middle-left']) {
    const a = sc.tr.findOne('.' + name);
    assert.equal(a.width(), SHAPE_ANCHOR_SIZE, `${name} anchor size`);
    assert.equal(a.hitStrokeWidth(), SHAPE_ANCHOR_HIT, `${name} hit band`);
    const p = a.getAbsolutePosition();
    assert.ok(p.x >= SHAPE_FRAME_INSET * SCALE - 1 && p.x <= (EFF_W - SHAPE_FRAME_INSET) * SCALE + 1,
      `${name} centre x ${p.x} inside board`);
    assert.ok(p.y >= SHAPE_FRAME_INSET * SCALE - 1 && p.y <= (EFF_H - SHAPE_FRAME_INSET) * SCALE + 1,
      `${name} centre y ${p.y} inside board`);
  }
  console.log('PASS shape anchors 11px + 30px hit band, centres inside board');
}

// Shrink the enlarged frame by its corner: shape only, label untouched.
{
  const sc = scene();
  drag(sc, 'bottom-right', -3, -2);
  assert.ok(sc.patch, 'shrink committed');
  assert.ok(sc.patch.width < 760 - 100, `shrink width ${sc.patch.width}`);
  assert.ok(sc.patch.height < 390 - 60, `shrink height ${sc.patch.height}`);
  assert.equal(sc.label.x(), 300, 'label x untouched by shape resize');
  assert.equal(sc.label.y(), 120, 'label y untouched by shape resize');
  console.log(`PASS shrink enlarged frame 760x390 -> ${Math.round(sc.patch.width)}x${Math.round(sc.patch.height)}, label untouched`);
}

// Enlarge again toward the edges: grows, stops at the frame inset.
{
  const sc = scene({ x: 200, y: 120, width: 500, height: 260 });
  drag(sc, 'bottom-right', 6, 4);
  assert.ok(sc.patch.width > 700, `enlarge width ${sc.patch.width}`);
  assert.ok(sc.patch.x >= SHAPE_FRAME_INSET - 1, 'left inside');
  assert.ok(sc.patch.x + sc.patch.width <= EFF_W - SHAPE_FRAME_INSET + 1,
    `right edge ${sc.patch.x + sc.patch.width} inside board`);
  assert.ok(sc.patch.y + sc.patch.height <= EFF_H - SHAPE_FRAME_INSET + 1, 'bottom inside');
  console.log(`PASS enlarge frame -> ${Math.round(sc.patch.width)}x${Math.round(sc.patch.height)} stopped inside board`);
}

// Side handle: width only. Top handle: height only.
{
  const sc = scene();
  drag(sc, 'middle-right', -3, 0);
  assert.ok(sc.patch.width < 700, `side width ${sc.patch.width}`);
  assert.ok(Math.abs(sc.patch.height - 390) < 2, `side height kept ${sc.patch.height}`);
  const sc2 = scene();
  drag(sc2, 'top-center', 0, 2);
  assert.ok(sc2.patch.height < 340, `top height ${sc2.patch.height}`);
  assert.ok(Math.abs(sc2.patch.width - 760) < 2, `top width kept ${sc2.patch.width}`);
  console.log('PASS side = width only, top = height only');
}

// Freeze: frame shape freezes/thaws like an image; text never freezes.
{
  const frame = { id: 'f', type: 'shape', frozen: true };
  assert.ok(frozenActive(frame, new Set()), 'frozen shape active');
  assert.ok(!frozenActive(frame, thawForMode([frame], 'move')), 'move press thaws shape');
  assert.ok(frozenActive(frame, thawForMode([frame], 'pan')), 'pan press refreezes shape');
  assert.ok(!frozenActive({ id: 't', type: 'text', frozen: true }, new Set()), 'text never freezes');
  console.log('PASS frame freeze/thaw');
}

// Wiring in the real canvas/app.
const canvas = readFileSync(new URL('../src/editor/DesignCanvas.jsx', import.meta.url), 'utf8');
assert.ok(canvas.includes('SHAPE_ANCHOR_SIZE') && canvas.includes('SHAPE_ANCHOR_HIT'), 'shape anchors wired');
assert.ok(canvas.includes("boundShapeBox(oldBox,newBox,scale,effW,effH,{bandExtension:/-panel$/.test(selectedItem.id||''),bandMaxHeight:selectedItem.bandMaxHeight,minHeight:"), 'shape bound wired');
assert.ok(/frozen=\{frozenActive\(it,thawed\)\}/.test(canvas), 'shape frozen passed');
assert.ok(canvas.includes('listening:!frozen'), 'frozen shape tap pass-through');
const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
assert.ok(app.includes('تجميد الإطار'), 'freeze frame button in app');
console.log('PASS wiring');
console.log('shape-transform ok');
