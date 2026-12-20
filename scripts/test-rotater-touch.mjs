// 0.2.39, Hilal 2026-12-20 12:16, screenshot (vertical, 100%,
// element-move, two overlapping photos, handles detached below the
// photo): «المقبض العلوي لايعمل عند تحريكه يخرج من إطار الصوره».
// Root cause, proven only with the REAL Konva Transformer: its
// boundBoxFunc box carries rotation in RADIANS, while every
// geometry helper and the stored item.rotation are in DEGREES.
// boundTransformBox fed the radian value to fitRotatedBody /
// onRotate (photo turned ~2.6deg on a full 180deg flip drag —
// «لا يعمل») and returned boxForRotatedRect's degree value as the
// box rotation, so Konva rotated the handles box away from the
// photo («يخرج من إطار الصوره»). Every earlier test fed degrees
// into boundTransformBox, so the lab passed while the phone
// failed. This test therefore drags the rotater ANCHOR ITSELF by
// touch events through the real Konva Transformer wired exactly
// as DesignCanvas wires it (centre-origin photo + proxy,
// boundBoxFunc, onRotate live body, rotateAnchorOffset), in both
// orientations, small and expanded, with a second overlapping
// photo behind as in his screenshot, and asserts at every
// intermediate step: photo rotation = drag angle, every handle
// corner glued to its photo corner, one shared centre, body and
// rotater inside the gold frame. It also resizes by touch on a
// corner anchor after a flip.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import {
  boundTransformBox, proxyBoxForVisible, rotateAnchorOffsetForBody,
  virtualFromBody, rotatedRectCorners, bodyInsideFrame,
  autoAlignGeometry, clampImageItem,
  FRAME_INSET, PHOTO_INSET,
} from '../src/editor/canvasPan.js';

// --- Minimal DOM/canvas stubs so the real Konva runs in Node ---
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
globalThis.Image = class { constructor() { this.naturalWidth = 652; this.naturalHeight = 908; } };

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

function scene(label, canvasHeight, scale, geom) {
  const stage = new Konva.Stage({
    container: makeEl('div'), width: Math.round(900 * scale),
    height: Math.round(canvasHeight * scale), scaleX: scale, scaleY: scale,
  });
  const layer = new Konva.Layer(); stage.add(layer);
  // Second overlapping photo behind, as in his screenshot.
  layer.add(new Konva.Rect({
    x: 450, y: geom.y + geom.height / 2, offsetX: 300, offsetY: 120,
    width: 600, height: 240, fill: 'blue', listening: false,
  }));
  const photo = new Konva.Rect({
    id: 'photo', x: geom.x + geom.width / 2, y: geom.y + geom.height / 2,
    offsetX: geom.width / 2, offsetY: geom.height / 2,
    width: geom.width, height: geom.height, fill: 'red',
  });
  layer.add(photo);
  const proxyGeom = proxyBoxForVisible(geom, scale, canvasHeight, 0);
  const proxy = new Konva.Rect({
    id: 'photo-proxy', x: proxyGeom.x + proxyGeom.width / 2,
    y: proxyGeom.y + proxyGeom.height / 2,
    offsetX: proxyGeom.width / 2, offsetY: proxyGeom.height / 2,
    width: proxyGeom.width, height: proxyGeom.height,
    fill: 'rgba(0,0,0,0)', listening: false,
  });
  const tlayer = new Konva.Layer(); stage.add(tlayer); tlayer.add(proxy);
  let ctx = null, pending = null, liveRot = 0;
  const aspect = geom.width / geom.height;
  const expandCtx = {
    get proxyInsets() { return ctx?.proxyInsets || proxyGeom.insets; },
    set proxyInsets(v) { if (ctx) ctx.proxyInsets = v; },
    get startGeom() { return ctx?.startGeom || virtualFromBody(geom, undefined, aspect); },
    get startBody() { return ctx?.startBody || geom; },
    get cropAspect() { return aspect; },
    get rotating() { return ctx?.rotating; },
    set rotating(v) { if (ctx) ctx.rotating = v; },
    get stretchAxis() { return ctx?.stretchAxis; },
    set stretchAxis(v) { if (ctx) ctx.stretchAxis = v; },
    get lastBody() { return ctx?.lastBody; },
    set lastBody(v) { if (ctx) ctx.lastBody = v; },
    onExpand(body) {
      pending = body;
      photo.x(body.x + body.width / 2); photo.y(body.y + body.height / 2);
      photo.width(body.width); photo.height(body.height);
      photo.offsetX(body.width / 2); photo.offsetY(body.height / 2);
    },
    onRotate(rotation, body) {
      liveRot = rotation;
      if (ctx) { ctx.rotation = rotation; if (body) pending = body; }
      if (body) {
        photo.x(body.x + body.width / 2); photo.y(body.y + body.height / 2);
        photo.width(body.width); photo.height(body.height);
        photo.offsetX(body.width / 2); photo.offsetY(body.height / 2);
      }
      photo.rotation(rotation);
    },
  };
  proxy.on('transformstart', () => {
    ctx = {
      startBody: { x: photo.x() - photo.width() / 2, y: photo.y() - photo.height() / 2, width: photo.width(), height: photo.height() },
      startGeom: virtualFromBody(geom, undefined, aspect),
      proxyInsets: proxyGeom.insets, rotation: photo.rotation(),
    };
    // Drag-start body for a resize after a flip is the live body.
    ctx.startGeom = virtualFromBody(ctx.startBody, undefined, aspect);
  });
  proxy.on('transformend', () => { proxy.scaleX(1); proxy.scaleY(1); });
  const tr = new Konva.Transformer({
    rotateEnabled: true,
    rotateAnchorOffset: rotateAnchorOffsetForBody(geom, proxyGeom, scale, canvasHeight, 0),
    keepRatio: false,
    boundBoxFunc: (o, n) => boundTransformBox(o, n, scale, canvasHeight, aspect, expandCtx),
  });
  tlayer.add(tr); tr.nodes([proxy]); tr.update();
  return { stage, photo, proxy, tr, get pending() { return pending; }, get liveRot() { return liveRot; } };
}

function assertGlued(sc, label, canvasHeight, scale, stepLabel, checkRotater = true) {
  const { photo, tr } = sc;
  const body = {
    x: photo.x() - photo.width() / 2, y: photo.y() - photo.height() / 2,
    width: photo.width(), height: photo.height(),
  };
  const rot = photo.rotation();
  assert.ok(bodyInsideFrame(body, rot, canvasHeight, PHOTO_INSET),
    `${label} ${stepLabel}: body corners inside frame at ${rot.toFixed(1)}deg`);
  const corners = rotatedRectCorners(body, rot)
    .map(p => ({ x: p.x * scale, y: p.y * scale }));
  const anchors = ['.top-left', '.top-right', '.bottom-right', '.bottom-left']
    .map(sel => tr.findOne(sel).getAbsolutePosition());
  const proxy = proxyBoxForVisible(body, scale, canvasHeight, rot);
  const maxInsetPx = Math.hypot(proxy.insets.left, proxy.insets.top) * scale + 2;
  for (let i = 0; i < 4; i++) {
    const d = Math.hypot(corners[i].x - anchors[i].x, corners[i].y - anchors[i].y);
    assert.ok(d <= maxInsetPx,
      `${label} ${stepLabel}: handle ${i} glued to photo corner (off by ${d.toFixed(1)}px, inset allowance ${maxInsetPx.toFixed(1)}px)`);
  }
  // One shared centre: anchor centroid = photo centre on screen.
  const ac = anchors.reduce((a, p) => ({ x: a.x + p.x / 4, y: a.y + p.y / 4 }), { x: 0, y: 0 });
  const pc = { x: photo.x() * scale, y: photo.y() * scale };
  assert.ok(Math.hypot(ac.x - pc.x, ac.y - pc.y) < 2,
    `${label} ${stepLabel}: handles centre = photo centre (${ac.x.toFixed(1)},${ac.y.toFixed(1)} vs ${pc.x.toFixed(1)},${pc.y.toFixed(1)})`);
  // Rotater itself inside the gold frame.
  const r = tr.findOne('.rotater').getAbsolutePosition();
  if (checkRotater) assert.ok(r.x >= FRAME_INSET * scale - 1 && r.y >= FRAME_INSET * scale - 1
    && r.x <= (900 - FRAME_INSET) * scale + 1
    && r.y <= (canvasHeight - FRAME_INSET) * scale + 1,
    `${label} ${stepLabel}: rotater inside gold frame (${r.x.toFixed(1)},${r.y.toFixed(1)})`);
  return body;
}

for (const [label, canvasHeight, scale, small, expanded] of [
  ['vertical', 2700, 147 / 900,
    { x: 330, y: 700, width: 240, height: 145 },
    { x: 16, y: 16, width: 868, height: 2668 }],
  ['horizontal', 300, 342 / 900,
    { x: 330, y: 77.5, width: 240, height: 145 },
    { x: 16, y: 16, width: 868, height: 268 }],
]) {
  for (const [kind, geom] of [['small', small], ['expanded', expanded]]) {
    for (const target of [180, -90, 45]) {
      const sc = scene(label, canvasHeight, scale, geom);
      const name = `${label} ${kind} flip${target}`;
      assertGlued(sc, name, canvasHeight, scale, 'start');
      const rotater = sc.tr.findOne('.rotater');
      const r0pos = rotater.getAbsolutePosition();
      const c = { x: sc.photo.x() * scale, y: sc.photo.y() * scale };
      const radius = Math.hypot(r0pos.x - c.x, r0pos.y - c.y);
      const a0 = Math.atan2(r0pos.y - c.y, r0pos.x - c.x);
      sc.stage.setPointersPositions(touch('touchstart', r0pos.x, r0pos.y));
      rotater.fire('touchstart', { evt: touch('touchstart', r0pos.x, r0pos.y) });
      for (let step = 1; step <= 12; step++) {
        const a = a0 + target * Math.PI / 180 * step / 12;
        fireWindow('touchmove', c.x + radius * Math.cos(a), c.y + radius * Math.sin(a));
        const want = target * step / 12;
        assert.ok(Math.abs(sc.photo.rotation() - want) < 1.5,
          `${name} step${step}: photo rotates by the drag (${sc.photo.rotation().toFixed(1)}deg, want ${want}deg)`);
        assertGlued(sc, name, canvasHeight, scale, `step${step}`);
      }
      const aEnd = a0 + target * Math.PI / 180;
      fireWindow('touchend', c.x + radius * Math.cos(aEnd), c.y + radius * Math.sin(aEnd));
      assert.ok(Math.abs(sc.photo.rotation() - target) < 1.5,
        `${name} released: rotation ${sc.photo.rotation().toFixed(1)}deg = drag ${target}deg`);
      // Commit + re-render exactly as DesignCanvas does on
      // transform end: photo and proxy redrawn from the committed
      // body at the committed angle, proxy scale reset.
      const committed = sc.pending || geom;
      sc.photo.x(committed.x + committed.width / 2);
      sc.photo.y(committed.y + committed.height / 2);
      sc.photo.width(committed.width); sc.photo.height(committed.height);
      sc.photo.offsetX(committed.width / 2); sc.photo.offsetY(committed.height / 2);
      sc.photo.rotation(target);
      const pg = proxyBoxForVisible(committed, scale, canvasHeight, target);
      sc.proxy.x(pg.x + pg.width / 2); sc.proxy.y(pg.y + pg.height / 2);
      sc.proxy.offsetX(pg.width / 2); sc.proxy.offsetY(pg.height / 2);
      sc.proxy.width(pg.width); sc.proxy.height(pg.height);
      sc.proxy.rotation(target); sc.proxy.scaleX(1); sc.proxy.scaleY(1);
      sc.tr.nodes([sc.proxy]); sc.tr.update();
      const body = assertGlued(sc, name, canvasHeight, scale, 'released');
      if (target === 180) {
        assert.ok(Math.abs(body.width - geom.width) < 1 && Math.abs(body.height - geom.height) < 1,
          `${name}: flip restores exact size ${body.width.toFixed(0)}x${body.height.toFixed(0)}`);
        assert.ok(Math.abs(sc.photo.x() - (geom.x + geom.width / 2)) < 1
          && Math.abs(sc.photo.y() - (geom.y + geom.height / 2)) < 1,
          `${name}: flip keeps photo centre`);
      }
      // 0.2.40, Hilal: tilted by the top handle, then one press of
      // «محاذاة تلقائيًا» centres it at its current size inside
      // the frame with NO tilt. Applied to the body the finger
      // drag actually produced above.
      const tilted = { id: 'photo', type: 'image', ...committed, rotation: target,
        cropOffset: kind === 'expanded' ? { x: 0.2, y: 0.2 } : undefined,
        cropAspect: kind === 'expanded' ? geom.width / geom.height : undefined,
        sourceWidth: 652, sourceHeight: 908 };
      const a = autoAlignGeometry(tilted, canvasHeight);
      const aligned = clampImageItem({ ...tilted, ...a }, canvasHeight);
      assert.equal(a.rotation, 0, `${name}: auto-align removes tilt`);
      assert.equal(aligned.rotation, 0, `${name}: stored straight after align`);
      assert.ok(Math.abs(aligned.x + aligned.width / 2 - 450) < 1e-6
        && Math.abs(aligned.y + aligned.height / 2 - canvasHeight / 2) < 1e-6,
        `${name}: auto-align centres in frame`);
      const kFit = Math.min(1, (900 - 2 * PHOTO_INSET) / committed.width,
        (canvasHeight - 2 * PHOTO_INSET) / committed.height);
      assert.ok(Math.abs(aligned.width - committed.width * kFit) < 1e-6
        && Math.abs(aligned.height - committed.height * kFit) < 1e-6,
        `${name}: auto-align keeps current size (${aligned.width.toFixed(0)}x${aligned.height.toFixed(0)})`);
      assert.ok(bodyInsideFrame(aligned, 0, canvasHeight, PHOTO_INSET),
        `${name}: aligned body inside frame, handles on its edges`);
      sc.stage.destroy();
    }
    // Resize by touch on the bottom-right anchor AFTER a 180 flip:
    // expansion still works, angle kept, handles glued.
    {
      const sc = scene(label, canvasHeight, scale, geom);
      const name = `${label} ${kind} resize-after-flip`;
      const rotater = sc.tr.findOne('.rotater');
      const r0pos = rotater.getAbsolutePosition();
      const c = { x: sc.photo.x() * scale, y: sc.photo.y() * scale };
      const radius = Math.hypot(r0pos.x - c.x, r0pos.y - c.y);
      const a0 = Math.atan2(r0pos.y - c.y, r0pos.x - c.x);
      sc.stage.setPointersPositions(touch('touchstart', r0pos.x, r0pos.y));
      rotater.fire('touchstart', { evt: touch('touchstart', r0pos.x, r0pos.y) });
      for (let step = 1; step <= 12; step++) {
        const a = a0 + Math.PI * step / 12;
        fireWindow('touchmove', c.x + radius * Math.cos(a), c.y + radius * Math.sin(a));
      }
      fireWindow('touchend', c.x - radius * Math.cos(a0), c.y - radius * Math.sin(a0));
      assert.ok(Math.abs(Math.abs(sc.photo.rotation()) - 180) < 1.5,
        `${name}: flipped first (${sc.photo.rotation().toFixed(1)}deg)`);
      // Commit like DesignCanvas onTransformEnd + React re-render:
      // proxy back to the committed body at the committed angle.
      const committed = sc.pending || geom;
      sc.photo.x(committed.x + committed.width / 2);
      sc.photo.y(committed.y + committed.height / 2);
      sc.photo.width(committed.width); sc.photo.height(committed.height);
      sc.photo.offsetX(committed.width / 2); sc.photo.offsetY(committed.height / 2);
      sc.photo.rotation(180);
      const pg = proxyBoxForVisible(committed, scale, canvasHeight, 180);
      sc.proxy.x(pg.x + pg.width / 2); sc.proxy.y(pg.y + pg.height / 2);
      sc.proxy.offsetX(pg.width / 2); sc.proxy.offsetY(pg.height / 2);
      sc.proxy.width(pg.width); sc.proxy.height(pg.height);
      sc.proxy.rotation(180); sc.proxy.scaleX(1); sc.proxy.scaleY(1);
      sc.tr.nodes([sc.proxy]); sc.tr.update();
      assertGlued(sc, name, canvasHeight, scale, 'flipped-committed');
      const br = sc.tr.findOne('.bottom-right');
      const brPos = br.getAbsolutePosition();
      sc.stage.setPointersPositions(touch('touchstart', brPos.x, brPos.y));
      br.fire('touchstart', { evt: touch('touchstart', brPos.x, brPos.y) });
      // Drag the corner far outward (past the frame) in steps.
      for (let step = 1; step <= 8; step++) {
        fireWindow('touchmove',
          brPos.x + (c.x - brPos.x) * -8 * step / 8,
          brPos.y + (c.y - brPos.y) * -8 * step / 8);
        assert.ok(Math.abs(Math.abs(sc.photo.rotation()) - 180) < 1.5,
          `${name} step${step}: resize keeps flip angle`);
        assertGlued(sc, name, canvasHeight, scale, `resize step${step}`, false); // stem re-capped on commit re-render
      }
      fireWindow('touchend', brPos.x - (c.x - brPos.x) * 8, brPos.y - (c.y - brPos.y) * 8);
      const body = sc.pending;
      // Commit re-render: photo/proxy redrawn from committed
      // geometry, stem capped inside the frame again.
      sc.photo.x(body.x + body.width / 2); sc.photo.y(body.y + body.height / 2);
      sc.photo.width(body.width); sc.photo.height(body.height);
      sc.photo.offsetX(body.width / 2); sc.photo.offsetY(body.height / 2);
      sc.photo.rotation(180);
      const pg2 = proxyBoxForVisible(body, scale, canvasHeight, 180);
      sc.proxy.x(pg2.x + pg2.width / 2); sc.proxy.y(pg2.y + pg2.height / 2);
      sc.proxy.offsetX(pg2.width / 2); sc.proxy.offsetY(pg2.height / 2);
      sc.proxy.width(pg2.width); sc.proxy.height(pg2.height);
      sc.proxy.rotation(180); sc.proxy.scaleX(1); sc.proxy.scaleY(1);
      sc.tr.rotateAnchorOffset(rotateAnchorOffsetForBody(body, pg2, scale, canvasHeight, 180));
      sc.tr.nodes([sc.proxy]); sc.tr.update();
      assertGlued(sc, name, canvasHeight, scale, 'resize-committed');
      assert.ok(body && bodyInsideFrame(body, 180, canvasHeight, PHOTO_INSET),
        `${name}: expanded body inside frame`);
      assert.ok(Math.abs(body.width - 868) < 2
        || Math.abs(body.height - (canvasHeight - 2 * PHOTO_INSET)) < 2,
        `${name}: expansion after flip fills frame axis (${body.width.toFixed(0)}x${body.height.toFixed(0)})`);
      sc.stage.destroy();
    }
    console.log(`rotater touch OK (${label} ${kind}): flip by finger, handles glued every step`);
  }
}
console.log('test-rotater-touch: long top handle works by touch, handles stay on the photo, both orientations');
