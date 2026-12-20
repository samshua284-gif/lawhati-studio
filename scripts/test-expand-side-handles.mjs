// 0.2.42, Hilal 2026-12-20 12:47, video (horizontal 300x100,
// zoom 200%, element-move): «عندما تريد تمديد الصوره افقيا تخرج
// من الأعلى والاسفل». The body already stayed inside, but the
// handle squares were bounded only to the CENTRE of the gold
// frame stroke (FRAME_INSET), so at 200% zoom they sat across
// the gold line and read as outside the frame at the top and
// bottom while he stretched the photo sideways. This test drags
// the real Konva side/corner anchors by touch at the video's
// geometry and zoom, and the vertical counterpart (stretching
// up/down must not exit left/right), asserting at every
// intermediate step that the body and every handle square lie
// wholly inside the INNER edge of the gold stroke, with a pixel
// raster of body+handles counting zero pixels outside it, and
// that expansion still fills the frame by cropping inside.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import {
  boundTransformBox, proxyBoxForVisible, rotateAnchorOffsetForBody,
  virtualFromBody, bodyInsideFrame, FRAME_INNER_INSET, PHOTO_INSET,
} from '../src/editor/canvasPan.js';

const FRAME_INNER = FRAME_INNER_INSET; // gold strokeWidth 5, inner edge

const listeners = {};
function makeCtx(canvas) {
  const base = {
    canvas, measureText: () => ({ width: 10 }),
    getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }),
    createLinearGradient: () => ({ addColorStop() {} }),
    createRadialGradient: () => ({ addColorStop() {} }),
    createPattern: () => ({}),
  };
  return new Proxy(base, {
    get(t, p) { if (p in t) return t[p]; return () => {}; },
    set(t, p, v) { t[p] = v; return true; },
  });
}
function makeEl(tag) {
  return {
    tagName: String(tag).toUpperCase(), style: {}, children: [], childNodes: [],
    width: 0, height: 0, clientWidth: 360, clientHeight: 500, _ls: {},
    appendChild(c) { this.children.push(c); c.parentNode = this; return c; },
    removeChild(c) { this.children = this.children.filter(x => x !== c); return c; },
    insertBefore(c) { this.children.push(c); return c; },
    setAttribute() {}, getAttribute() { return null; }, removeAttribute() {},
    addEventListener(t, f) { (this._ls[t] ||= []).push(f); },
    removeEventListener(t, f) { this._ls[t] = (this._ls[t] || []).filter(x => x !== f); },
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 360, height: 500, right: 360, bottom: 500 }),
    getContext() { return makeCtx(this); },
    toDataURL: () => 'data:,',
  };
}
globalThis.window = globalThis;
globalThis.document = {
  createElement: makeEl, documentElement: makeEl('html'), body: makeEl('body'),
  addEventListener() {}, removeEventListener() {},
};
globalThis.addEventListener = (t, f) => { (listeners[t] ||= []).push(f); };
globalThis.removeEventListener = (t, f) => { listeners[t] = (listeners[t] || []).filter(x => x !== f); };
globalThis.devicePixelRatio = 1;
globalThis.requestAnimationFrame = cb => setTimeout(cb, 0);

const require = createRequire(new URL('../package.json', import.meta.url).pathname);
const Konva = require(new URL('../node_modules/konva/lib/index.js', import.meta.url).pathname);

const T = (x, y) => ({ clientX: x, clientY: y, identifier: 0 });
const touch = (type, x, y) => ({
  type, touches: type === 'touchend' ? [] : [T(x, y)],
  changedTouches: [T(x, y)], preventDefault() {},
});
const fireWindow = (type, x, y) => {
  for (const f of [...(listeners[type] || [])]) f(touch(type, x, y));
};

function scene(canvasHeight, scale, geom, aspect, canvasWidth = 900) {
  const stage = new Konva.Stage({
    container: makeEl('div'), width: Math.round(canvasWidth * scale),
    height: Math.round(canvasHeight * scale), scaleX: scale, scaleY: scale,
  });
  const layer = new Konva.Layer(); stage.add(layer);
  const photo = new Konva.Rect({
    id: 'photo', x: geom.x + geom.width / 2, y: geom.y + geom.height / 2,
    offsetX: geom.width / 2, offsetY: geom.height / 2,
    width: geom.width, height: geom.height, fill: 'red',
  });
  layer.add(photo);
  const pg = proxyBoxForVisible(geom, scale, canvasHeight, 0, canvasWidth);
  const proxy = new Konva.Rect({
    id: 'photo-proxy', x: pg.x + pg.width / 2, y: pg.y + pg.height / 2,
    offsetX: pg.width / 2, offsetY: pg.height / 2,
    width: pg.width, height: pg.height, fill: 'rgba(0,0,0,0)', listening: false,
  });
  const tlayer = new Konva.Layer(); stage.add(tlayer); tlayer.add(proxy);
  let ctx = null, pending = null, tr = null;
  const expandCtx = {
    get proxyInsets() { return ctx?.proxyInsets || pg.insets; },
    set proxyInsets(v) { if (ctx) ctx.proxyInsets = v; },
    get startGeom() { return ctx?.startGeom || virtualFromBody(geom, undefined, aspect); },
    get startBody() { return ctx?.startBody || geom; },
    get cropAspect() { return aspect; },
    onExpand(body) {
      pending = body;
      photo.x(body.x + body.width / 2); photo.y(body.y + body.height / 2);
      photo.width(body.width); photo.height(body.height);
      photo.offsetX(body.width / 2); photo.offsetY(body.height / 2);
      // Mirror DesignCanvas 0.2.42: stem shortens live on resize.
      if (tr) tr.rotateAnchorOffset(rotateAnchorOffsetForBody(
        body, proxyBoxForVisible(body, scale, canvasHeight, 0, canvasWidth), scale, canvasHeight, 0, canvasWidth));
    },
    onRotate() {},
  };
  proxy.on('transformstart', () => {
    ctx = { startBody: { ...geom }, startGeom: virtualFromBody(geom, undefined, aspect),
      proxyInsets: pg.insets, rotation: 0 };
  });
  proxy.on('transformend', () => { proxy.scaleX(1); proxy.scaleY(1); });
  tr = new Konva.Transformer({
    rotateEnabled: true,
    rotateAnchorOffset: rotateAnchorOffsetForBody(geom, pg, scale, canvasHeight, 0, canvasWidth),
    keepRatio: false,
    boundBoxFunc: (o, n) => boundTransformBox(o, n, scale, canvasHeight, aspect, expandCtx, canvasWidth),
  });
  tlayer.add(tr); tr.nodes([proxy]); tr.update();
  return { stage, photo, proxy, tr, get pending() { return pending; } };
}

const ANCHORS = ['top-left', 'top-center', 'top-right', 'middle-left',
  'middle-right', 'bottom-left', 'bottom-center', 'bottom-right', 'rotater'];

function assertInside(sc, label, canvasHeight, scale, stepLabel, canvasWidth = 900) {
  const body = {
    x: sc.photo.x() - sc.photo.width() / 2, y: sc.photo.y() - sc.photo.height() / 2,
    width: sc.photo.width(), height: sc.photo.height(),
  };
  assert.ok(bodyInsideFrame(body, 0, canvasHeight, PHOTO_INSET, canvasWidth),
    `${label} ${stepLabel}: body inside frame (${body.x.toFixed(0)},${body.y.toFixed(0)} ${body.width.toFixed(0)}x${body.height.toFixed(0)})`);
  const x0 = FRAME_INNER * scale, y0 = FRAME_INNER * scale;
  const x1 = (canvasWidth - FRAME_INNER) * scale, y1 = (canvasHeight - FRAME_INNER) * scale;
  const rects = [{ x: body.x * scale, y: body.y * scale, width: body.width * scale, height: body.height * scale }];
  for (const name of ANCHORS) {
    const p = sc.tr.findOne('.' + name).getAbsolutePosition();
    // Anchor square 10px + stroke, centred on its position.
    const r = { x: p.x - 6, y: p.y - 6, width: 12, height: 12 };
    rects.push(r);
    assert.ok(r.x >= x0 - 1e-9 && r.y >= y0 - 1e-9 && r.x + r.width <= x1 + 1e-9 && r.y + r.height <= y1 + 1e-9,
      `${label} ${stepLabel}: handle ${name} wholly inside gold frame inner edge `
      + `(rect ${r.x.toFixed(1)},${r.y.toFixed(1)}..${(r.x + r.width).toFixed(1)},${(r.y + r.height).toFixed(1)} `
      + `frame ${x0.toFixed(1)},${y0.toFixed(1)}..${x1.toFixed(1)},${y1.toFixed(1)})`);
  }
  // Pixel raster of body + handles: zero pixels outside the
  // gold frame's inner edge.
  let outside = 0;
  for (const r of rects) {
    for (let y = Math.ceil(r.y - 0.5); y + 0.5 < r.y + r.height; y += 2) {
      for (let x = Math.ceil(r.x - 0.5); x + 0.5 < r.x + r.width; x += 2) {
        if (x + 0.5 < x0 || y + 0.5 < y0 || x + 0.5 >= x1 || y + 0.5 >= y1) outside++;
      }
    }
  }
  assert.equal(outside, 0, `${label} ${stepLabel}: zero body/handle pixels outside gold frame`);
  return body;
}

const cases = [
  // Video geometry: horizontal board, portrait photo filling the
  // frame height, zoom 200% (fit 342/900, doubled).
  ['horizontal', 300, 342 / 900 * 2,
    { x: 353.75, y: 16, width: 192.5, height: 268 }, 192.5 / 268,
    [['middle-left', -520, 0], ['middle-right', 520, 0],
     ['top-left', -520, -520], ['bottom-right', 520, 520]],
    (b,a) => a.includes('middle') ? Math.abs(b.height-268)<2 && (Math.abs(b.x-16)<2||Math.abs(b.x+b.width-884)<2) : Math.abs(b.width - 868) < 2],
  // 0.2.48 screenshot geometry: horizontal board at 200% view,
  // frame extended horizontally and vertically like the
  // vertical one (1800x600), photo at x=137 width=884 inside
  // it; dragging every handle far past the edges must keep
  // body and handles inside the grown frame.
  ['horizontal-200-screenshot', 600, 342 / 900,
    { x: 137, y: 16, width: 884, height: 568 }, 884 / 568,
    [['middle-right', 520, 0], ['middle-left', -520, 0],
     ['bottom-center', 0, 520], ['bottom-right', 520, 520],
     ['top-left', -520, -520]],
    (b, a) => a.includes('middle')
      ? (Math.abs(b.x - 16) < 2 || Math.abs(b.x + b.width - 1784) < 2)
      : a.includes('center') ? Math.abs(b.height - 568) < 2
      : Math.abs(b.width - 1768) < 2 && Math.abs(b.height - 568) < 2,
    1800],
  // Counterpart: vertical board, landscape photo filling the
  // frame width, zoom 200%; stretching up/down must not exit
  // left/right.
  ['vertical', 2700, 147 / 900 * 2,
    { x: 16, y: 1038.5, width: 868, height: 623 }, 868 / 623,
    [['top-center', 0, -950], ['bottom-center', 0, 950],
     ['top-left', -320, -950], ['bottom-right', 320, 950]],
    (b,a) => a.includes('center') ? Math.abs(b.width-868)<2 && (Math.abs(b.y-16)<2||Math.abs(b.y+b.height-2684)<2) : Math.abs(b.height - 2668) < 2],
];

for (const [label, canvasHeight, scale, geom, aspect, drags, fills, canvasWidth = 900] of cases) {
  for (const [anchor, dx, dy] of drags) {
    const sc = scene(canvasHeight, scale, geom, aspect, canvasWidth);
    const name = `${label} drag ${anchor}`;
    assertInside(sc, name, canvasHeight, scale, 'start', canvasWidth);
    const node = sc.tr.findOne('.' + anchor);
    const p0 = node.getAbsolutePosition();
    sc.stage.setPointersPositions(touch('touchstart', p0.x, p0.y));
    node.fire('touchstart', { evt: touch('touchstart', p0.x, p0.y) });
    for (let step = 1; step <= 12; step++) {
      fireWindow('touchmove', p0.x + dx * step / 12, p0.y + dy * step / 12);
      assertInside(sc, name, canvasHeight, scale, `step${step}`, canvasWidth);
    }
    fireWindow('touchend', p0.x + dx, p0.y + dy);
    const body = sc.pending;
    assert.ok(body && fills(body, anchor),
      `${name}: 0.2.43 stretch flush at frame edge / corner fills by crop (${body?.width.toFixed(0)}x${body?.height.toFixed(0)})`);
    // Commit re-render exactly as DesignCanvas: photo and proxy
    // redrawn from the committed body, stem re-capped.
    sc.photo.x(body.x + body.width / 2); sc.photo.y(body.y + body.height / 2);
    sc.photo.width(body.width); sc.photo.height(body.height);
    sc.photo.offsetX(body.width / 2); sc.photo.offsetY(body.height / 2);
    const pg = proxyBoxForVisible(body, scale, canvasHeight, 0, canvasWidth);
    sc.proxy.x(pg.x + pg.width / 2); sc.proxy.y(pg.y + pg.height / 2);
    sc.proxy.offsetX(pg.width / 2); sc.proxy.offsetY(pg.height / 2);
    sc.proxy.width(pg.width); sc.proxy.height(pg.height);
    sc.proxy.scaleX(1); sc.proxy.scaleY(1);
    sc.tr.rotateAnchorOffset(rotateAnchorOffsetForBody(body, pg, scale, canvasHeight, 0, canvasWidth));
    sc.tr.nodes([sc.proxy]); sc.tr.update();
    assertInside(sc, name, canvasHeight, scale, 'committed', canvasWidth);
    sc.stage.destroy();
    console.log(`expand side handles OK (${name}): body+handles inside gold frame every step, stretch/crop inside frame`);
  }
}
console.log('test-expand-side-handles: sideways stretch never exits top/bottom, vertical stretch never exits left/right');
