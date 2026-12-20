// 0.2.43, Hilal's choice «مدّي الصورة لتملأ الإطار بلا قصّ»
// after «الان هذا الحجم الطبيعي في الاطار لا استطيع تعديله ليملا
// الفراغ». Real Konva touch on side/top/bottom handles: the
// photo stretches on that axis only (aspect changes by his
// hand), whole photo, no crop, until it fills the editor frame
// with zero gap pixels and no body/handle outside the gold
// frame, horizontal and vertical. Corner expansion by crop and
// export/print matching are asserted too.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import {
  boundTransformBox, proxyBoxForVisible, rotateAnchorOffsetForBody,
  virtualFromBody, bodyInsideFrame, clampImageItem,
  imageExportViewBox, imageVisibleRect, PHOTO_INSET, FRAME_INNER_INSET,
} from '../src/editor/canvasPan.js';

const listeners = {};
function makeCtx(canvas) {
  const base = { canvas, measureText: () => ({ width: 10 }),
    getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }),
    createLinearGradient: () => ({ addColorStop() {} }),
    createRadialGradient: () => ({ addColorStop() {} }),
    createPattern: () => ({}) };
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
const require = createRequire(new URL('../package.json', import.meta.url).pathname);
const Konva = require(new URL('../node_modules/konva/lib/index.js', import.meta.url).pathname);
const T = (x, y) => ({ clientX: x, clientY: y, identifier: 0 });
const touch = (type, x, y) => ({ type, touches: type === 'touchend' ? [] : [T(x, y)],
  changedTouches: [T(x, y)], preventDefault() {} });
const fireWindow = (type, x, y) => { for (const f of [...(listeners[type] || [])]) f(touch(type, x, y)); };

function scene(canvasHeight, scale, geom, aspect) {
  const stage = new Konva.Stage({ container: makeEl('div'),
    width: Math.round(900 * scale), height: Math.round(canvasHeight * scale),
    scaleX: scale, scaleY: scale });
  const layer = new Konva.Layer(); stage.add(layer);
  const photo = new Konva.Rect({ id: 'photo', x: geom.x + geom.width / 2,
    y: geom.y + geom.height / 2, offsetX: geom.width / 2, offsetY: geom.height / 2,
    width: geom.width, height: geom.height, fill: 'red' });
  layer.add(photo);
  const pg = proxyBoxForVisible(geom, scale, canvasHeight, 0);
  const proxy = new Konva.Rect({ id: 'photo-proxy', x: pg.x + pg.width / 2,
    y: pg.y + pg.height / 2, offsetX: pg.width / 2, offsetY: pg.height / 2,
    width: pg.width, height: pg.height, fill: 'rgba(0,0,0,0)', listening: false });
  const tlayer = new Konva.Layer(); stage.add(tlayer); tlayer.add(proxy);
  let ctx = null, pending = null, converted = null, tr = null;
  const expandCtx = {
    get proxyInsets() { return ctx?.proxyInsets || pg.insets; },
    set proxyInsets(v) { if (ctx) ctx.proxyInsets = v; },
    get startGeom() { return ctx?.startGeom || virtualFromBody(geom, undefined, aspect); },
    get startBody() { return ctx?.startBody || geom; },
    get cropAspect() { return aspect; },
    onExpand(body, conv) {
      pending = body; converted = conv;
      photo.x(body.x + body.width / 2); photo.y(body.y + body.height / 2);
      photo.width(body.width); photo.height(body.height);
      photo.offsetX(body.width / 2); photo.offsetY(body.height / 2);
      if (tr) tr.rotateAnchorOffset(rotateAnchorOffsetForBody(
        body, proxyBoxForVisible(body, scale, canvasHeight, 0), scale, canvasHeight, 0));
    },
    onRotate() {},
  };
  proxy.on('transformstart', () => {
    ctx = { startBody: { ...geom }, startGeom: virtualFromBody(geom, undefined, aspect),
      proxyInsets: pg.insets, rotation: 0 };
  });
  proxy.on('transformend', () => { proxy.scaleX(1); proxy.scaleY(1); });
  tr = new Konva.Transformer({ rotateEnabled: true,
    rotateAnchorOffset: rotateAnchorOffsetForBody(geom, pg, scale, canvasHeight, 0),
    keepRatio: false,
    boundBoxFunc: (o, n) => boundTransformBox(o, n, scale, canvasHeight, aspect, expandCtx) });
  tlayer.add(tr); tr.nodes([proxy]); tr.update();
  return { stage, photo, proxy, tr, get pending() { return pending; },
    get converted() { return converted; } };
}

const ANCHORS = ['top-left', 'top-center', 'top-right', 'middle-left',
  'middle-right', 'bottom-left', 'bottom-center', 'bottom-right', 'rotater'];
function assertInside(sc, label, canvasHeight, scale) {
  const body = { x: sc.photo.x() - sc.photo.width() / 2,
    y: sc.photo.y() - sc.photo.height() / 2,
    width: sc.photo.width(), height: sc.photo.height() };
  assert.ok(bodyInsideFrame(body, 0, canvasHeight, PHOTO_INSET),
    `${label}: body inside frame ${JSON.stringify(body)}`);
  const x0 = FRAME_INNER_INSET * scale, y0 = FRAME_INNER_INSET * scale;
  const x1 = (900 - FRAME_INNER_INSET) * scale, y1 = (canvasHeight - FRAME_INNER_INSET) * scale;
  for (const name of ANCHORS) {
    const p = sc.tr.findOne('.' + name).getAbsolutePosition();
    assert.ok(p.x - 6 >= x0 - 1e-9 && p.y - 6 >= y0 - 1e-9
      && p.x + 6 <= x1 + 1e-9 && p.y + 6 <= y1 + 1e-9,
      `${label}: handle ${name} inside gold frame`);
  }
  return body;
}
function drag(sc, anchor, dx, dy, label, canvasHeight, scale) {
  const node = sc.tr.findOne('.' + anchor);
  const p0 = node.getAbsolutePosition();
  sc.stage.setPointersPositions(touch('touchstart', p0.x, p0.y));
  node.fire('touchstart', { evt: touch('touchstart', p0.x, p0.y) });
  for (let step = 1; step <= 12; step++) {
    fireWindow('touchmove', p0.x + dx * step / 12, p0.y + dy * step / 12);
    assertInside(sc, `${label} step${step}`, canvasHeight, scale);
  }
  fireWindow('touchend', p0.x + dx, p0.y + dy);
  return sc.pending;
}
// Zero gap pixels: every sampled pixel of the frame rect is
// covered by the stretched body.
function assertNoGap(body, canvasHeight, label) {
  let gap = 0;
  for (let y = PHOTO_INSET; y < canvasHeight - PHOTO_INSET; y += 7) {
    for (let x = PHOTO_INSET; x < 900 - PHOTO_INSET; x += 7) {
      if (x < body.x || y < body.y || x >= body.x + body.width
        || y >= body.y + body.height) gap++;
    }
  }
  assert.equal(gap, 0, `${label}: zero gap pixels inside frame`);
}

// Horizontal board: portrait photo fills height, gaps at sides.
// Stretch right then left handle: width fills, height untouched.
{
  const H = 300, scale = 342 / 900 * 2;
  const geom = { x: 353.75, y: 16, width: 192.5, height: 268 };
  let sc = scene(H, scale, geom, geom.width / geom.height);
  let body = drag(sc, 'middle-right', 520, 0, 'h stretch right', H, scale);
  assert.ok(Math.abs(body.height - 268) < 1e-9, 'h stretch: height untouched');
  assert.ok(Math.abs(body.x + body.width - 884) < 2, 'h stretch: right edge flush');
  assert.equal(sc.converted.cropOffset, undefined, 'h stretch: no crop');
  assert.deepEqual(sc.converted.fractions, { fx0: 0, fy0: 0, fx1: 1, fy1: 1 },
    'h stretch: whole photo, no crop');
  sc.stage.destroy();
  sc = scene(H, scale, { ...geom, x: 16, width: 868 - 192.5 + 192.5 }, geom.width / geom.height);
  sc.stage.destroy();
  // Both sides from centred: right to flush, then a fresh scene
  // already right-flush stretched left to fill completely.
  const rightFlush = { x: 884 - 530, y: 16, width: 530, height: 268 };
  sc = scene(H, scale, rightFlush, geom.width / geom.height);
  body = drag(sc, 'middle-left', -520, 0, 'h stretch left', H, scale);
  assert.ok(Math.abs(body.x - 16) < 2 && Math.abs(body.width - 868) < 2,
    `h stretch: fills frame width (${body.x.toFixed(0)} ${body.width.toFixed(0)}x${body.height.toFixed(0)})`);
  assertNoGap(body, H, 'h stretch fill');
  sc.stage.destroy();
  console.log('stretch horizontal OK: side handles stretch width only, fills frame, zero gap, no crop');
}
// Vertical board: photo fills width, gaps top/bottom (his
// screenshot). Stretch bottom then top: height fills, width kept.
{
  const H = 2700, scale = 147 / 900 * 2;
  const geom = { x: 16, y: 1038.5, width: 868, height: 623 };
  let sc = scene(H, scale, geom, geom.width / geom.height);
  let body = drag(sc, 'bottom-center', 0, 950, 'v stretch bottom', H, scale);
  assert.ok(Math.abs(body.width - 868) < 1e-9, 'v stretch: width untouched');
  assert.ok(Math.abs(body.y + body.height - 2684) < 2, 'v stretch: bottom flush');
  assert.equal(sc.converted.cropOffset, undefined, 'v stretch: no crop');
  sc.stage.destroy();
  const bottomFlush = { x: 16, y: 2684 - 1645.5, width: 868, height: 1645.5 };
  sc = scene(H, scale, bottomFlush, geom.width / geom.height);
  body = drag(sc, 'top-center', 0, -950, 'v stretch top', H, scale);
  assert.ok(Math.abs(body.y - 16) < 2 && Math.abs(body.height - 2668) < 2,
    `v stretch: fills frame height (${body.y.toFixed(0)} ${body.width.toFixed(0)}x${body.height.toFixed(0)})`);
  assertNoGap(body, H, 'v stretch fill');
  sc.stage.destroy();
  console.log('stretch vertical OK: top/bottom handles stretch height only, fills frame, zero gap, no crop');
}
// Corner drag still expands at natural aspect with crop (0.2.31).
{
  const H = 300, scale = 342 / 900 * 2;
  const geom = { x: 353.75, y: 16, width: 192.5, height: 268 };
  const sc = scene(H, scale, geom, geom.width / geom.height);
  const body = drag(sc, 'bottom-right', 520, 520, 'corner expand', H, scale);
  assert.ok(Math.abs(body.width - 868) < 2 && Math.abs(body.height - 268) < 2,
    'corner: fills frame');
  assert.ok(sc.converted.cropOffset, 'corner: expansion still crops inside photo');
  sc.stage.destroy();
  console.log('corner expansion OK: natural aspect crop fill preserved');
}
// Export/print match: stretched item exports the WHOLE source
// into the frame rect (no crop, no letterbox gap).
{
  const item = { type: 'image', x: 16, y: 16, width: 868, height: 268,
    sourceWidth: 800, sourceHeight: 1000, rotation: 0 };
  assert.equal(imageExportViewBox(item, 300), '0 0 800 1000',
    'export viewBox is the whole photo');
  assert.deepEqual(imageVisibleRect(item, 300),
    { x: 16, y: 16, width: 868, height: 268 }, 'export rect fills frame');
  const clamped = clampImageItem(item, 300);
  assert.equal(clamped.width, 868, 'stretched body survives clamp/reopen');
  assert.equal(clamped.height, 268, 'stretched height survives clamp/reopen');
  const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
  assert.ok(!app.includes('viewBox="\'+vb+\'" preserveAspectRatio="xMidYMid meet"'),
    'export svg does not letterbox the stretched photo back');
  console.log('export OK: whole photo stretched into frame rect, print matches editor');
}
console.log('test-stretch-fill: side/top/bottom handles stretch to fill frame, no crop, zero gap');
