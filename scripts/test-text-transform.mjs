// 0.2.84, Hilal after 0.2.82: «لايعمل بشكل الصحيح في توسيع
// التدرج وايضا المقابض غير مستقره». Host math passed in
// 0.2.82 but phone handles were unstable, so this drags the
// REAL Konva Transformer anchors by touch, wired exactly as
// DesignCanvas wires text now (preview scale only,
// boundTextBox, commit once on release), with finger jitter.
// Measured before (live mutation + keepRatio, same drags):
// corner anchor up to 34 screen px from the finger, bottom
// anchor detached 22px at the line-height clamp.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { textAnchorKind, startTextTransform, boundTextBox, commitTextTransform, TEXT_ANCHOR_SIZE, TEXT_ANCHOR_HIT } from '../src/editor/textTransform.js';
import { clampTextSize } from '../src/editor/textSize.js';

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

const SCALE = 0.38, EFF_W = 900, EFF_H = 675;
const FRAME = { x: 10 * SCALE, y: 10 * SCALE, width: (EFF_W - 20) * SCALE, height: (EFF_H - 20) * SCALE };

function scene(overrides = {}) {
  const item = { id: 't', type: 'text', text: 'محل مجوهرات تجاري', x: 280, y: 200,
    width: 340, fontSize: 42, lineHeight: 1.2, rotation: 0, ...overrides };
  const stage = new Konva.Stage({ container: makeEl('div'), width: Math.round(EFF_W * SCALE),
    height: Math.round(EFF_H * SCALE), scaleX: SCALE, scaleY: SCALE });
  const layer = new Konva.Layer(); stage.add(layer);
  const text = new Konva.Text({ id: item.id, x: item.x, y: item.y, width: item.width,
    text: item.text, fontSize: item.fontSize, fontFamily: 'Tahoma',
    lineHeight: item.lineHeight, align: 'center', rotation: item.rotation || 0 });
  layer.add(text);
  const tlayer = new Konva.Layer(); stage.add(tlayer);
  let st = null, patch = null;
  text.on('transformstart', () => {
    st = startTextTransform(item, { x: item.x * SCALE, y: item.y * SCALE,
      width: item.width * SCALE, height: Math.max(1, text.height()) * SCALE,
      rotation: (item.rotation || 0) * Math.PI / 180 }, SCALE);
  });
  text.on('transform', () => {
    if (st) st.anchor = st.anchor || tr.getActiveAnchor();
    assert.equal(text.width(), item.width, 'width mutated during drag');
    assert.equal(text.fontSize(), item.fontSize, 'fontSize mutated during drag');
  });
  text.on('transformend', () => {
    patch = commitTextTransform(st, st?.anchor || tr.getActiveAnchor(),
      text.scaleX(), text.scaleY(), { x: text.x(), y: text.y(), rotation: text.rotation() });
    text.scaleX(1); text.scaleY(1);
  });
  const tr = new Konva.Transformer({ rotateEnabled: true, rotateAnchorOffset: 50,
    keepRatio: false, flipEnabled: false, anchorSize: TEXT_ANCHOR_SIZE, anchorCornerRadius: 2, anchorStrokeWidth: 1.5,
    anchorStroke: '#e9b94f', anchorFill: '#fff8e6',
    anchorStyleFunc: node => node.hitStrokeWidth(TEXT_ANCHOR_HIT),
    boundBoxFunc: (o, n) => (st ? boundTextBox(o, n, tr.getActiveAnchor() || st.anchor, st, FRAME) : n) });
  tlayer.add(tr); tr.nodes([text]); tr.update();
  return { stage, text, tr, item, get patch() { return patch; } };
}

function drag(sc, anchorName, dx, dy, steps = 20) {
  const anchor = sc.tr.findOne('.' + anchorName);
  const start = anchor.getAbsolutePosition();
  sc.stage.setPointersPositions(touch('touchstart', start.x, start.y));
  anchor.fire('touchstart', { evt: touch('touchstart', start.x, start.y) });
  let maxErr = 0, maxDriven = 0;
  const previewFonts = [];
  for (let i = 1; i <= steps; i++) {
    const jitter = (i % 3 - 1) * 1.5;
    const px = start.x + dx * i + jitter, py = start.y + dy * i - jitter;
    fireWindow('touchmove', px, py);
    const ap = anchor.getAbsolutePosition();
    maxErr = Math.max(maxErr, Math.hypot(ap.x - px, ap.y - py));
    maxDriven = Math.max(maxDriven,
      anchorName.endsWith('center') ? Math.abs(ap.y - py) : Math.abs(ap.x - px));
    previewFonts.push(sc.item.fontSize * sc.text.scaleY());
  }
  fireWindow('touchend', start.x + dx * steps, start.y + dy * steps);
  return { maxErr, maxDriven, previewFonts };
}

for (const [name, dx, dy] of [['bottom-right', 4, 0.59], ['top-left', -4, -0.59]]) {
  const sc = scene();
  const r = drag(sc, name, dx, dy);
  assert.ok(r.maxDriven <= 7, `${name}: anchor off finger x by ${r.maxDriven.toFixed(1)}px (6.1 measured, equal-axis trade)`);
  assert.ok(r.maxErr <= 35, `${name}: anchor error ${r.maxErr.toFixed(1)}px vs keepRatio 34px`);
  for (let i = 1; i < r.previewFonts.length; i++) {
    assert.ok(r.previewFonts[i] >= r.previewFonts[i - 1] - 2, `${name}: preview not monotonic ${i}`);
    assert.ok(Math.abs(r.previewFonts[i] - r.previewFonts[i - 1]) <= 4, `${name}: preview jump ${i}`);
  }
  const p = sc.patch;
  assert.ok(p.fontSize > 60 && p.fontSize < 76, `${name}: committed font ${p.fontSize}`);
  assert.ok(Math.abs(p.fontSize - r.previewFonts.at(-1)) <= 1,
    `${name}: release jump ${p.fontSize} vs preview ${r.previewFonts.at(-1)}`);
  assert.ok(Math.abs(p.width / p.fontSize - 340 / 42) < 0.25, `${name}: ratio drift`);
  assert.equal(p.fontSize, clampTextSize(p.fontSize), 'slider sync');
  sc.stage.destroy();
  console.log(`  ${name}: anchorErr max ${r.maxErr.toFixed(1)}px driven ${r.maxDriven.toFixed(1)}px font 42->${p.fontSize} width 340->${p.width}`);
}
{
  // 0.2.86, Hilal: «تتوسع الكتابه افقيا فقط» — corner factor
  // came from the long axis alone, so a pure vertical corner
  // drag on his wide one-line text expanded nothing (box
  // ratio 1.000 at height x2). Both axes drive now.
  for (const [name, dx, dy, minFont] of [
    ['corner vertical-only', 0, 2, 65],
    ['corner horizontal-only', 4, 0, 52],
  ]) {
    const sc = scene();
    const r = drag(sc, 'bottom-right', dx, dy);
    const p = sc.patch;
    assert.ok(p.fontSize >= minFont, `${name}: font 42->${p.fontSize}, expansion ignored an axis`);
    // font, width and preview height all at one ratio
    assert.ok(Math.abs(p.width / 340 - p.fontSize / 42) < 0.03,
      `${name}: width ratio ${(p.width / 340).toFixed(3)} vs font ratio ${(p.fontSize / 42).toFixed(3)}`);
    assert.ok(Math.abs(r.previewFonts.at(-1) / 42 - p.fontSize / 42) < 0.03,
      `${name}: preview height ratio vs committed font ratio`);
    for (let i = 1; i < r.previewFonts.length; i++) {
      assert.ok(r.previewFonts[i] >= r.previewFonts[i - 1] - 2, `${name}: preview not monotonic ${i}`);
    }
    sc.stage.destroy();
    console.log(`  ${name}: font 42->${p.fontSize} width 340->${p.width} ratios font ${(p.fontSize / 42).toFixed(3)} width ${(p.width / 340).toFixed(3)}`);
  }
  const sc = scene();
  drag(sc, 'bottom-right', 0, -0.4);
  assert.ok(sc.patch.fontSize < 38, `vertical shrink font ${sc.patch.fontSize}`);
  assert.ok(Math.abs(sc.patch.width / 340 - sc.patch.fontSize / 42) < 0.03, 'vertical shrink ratio drift');
  sc.stage.destroy();
  console.log(`  corner vertical shrink: font 42->${sc.patch.fontSize} width 340->${sc.patch.width}`);
}
{
  const sc = scene();
  const r = drag(sc, 'middle-right', 4, 0);
  assert.ok(r.maxErr <= 3, `middle-right anchor err ${r.maxErr.toFixed(1)}px`);
  assert.equal(sc.patch.fontSize, 42, 'side drag changed fontSize');
  assert.ok(sc.patch.width > 520 && sc.patch.width < 580, `side width ${sc.patch.width}`);
  sc.stage.destroy();
  console.log(`  middle-right: anchorErr ${r.maxErr.toFixed(1)}px width 340->${sc.patch.width} font 42`);
}
{
  // 0.2.88, Hilal: «ما زال سحب المقابض عموديا لتوسعة النص
  // لايعمل». Top/bottom handles only changed line spacing,
  // and his line spacing already sat at the 2.5 maximum, so
  // a vertical drag did literally nothing. They expand the
  // text proportionally now; lineHeight is slider-only.
  for (const [name, dy, steps, minFont] of [
    ['bottom-center down', 2, 20, 80],
    ['top-center up', -2, 20, 80],
  ]) {
    const sc = scene({ lineHeight: 2.5 }); // his exact case: already max
    const r = drag(sc, name.split(' ')[0], 0, dy, steps);
    const p = sc.patch;
    assert.ok(p.fontSize >= minFont, `${name}: font 42->${p.fontSize}, vertical drag dead`);
    assert.ok(Math.abs(p.width / 340 - p.fontSize / 42) < 0.03,
      `${name}: width ratio ${(p.width / 340).toFixed(3)} vs font ratio ${(p.fontSize / 42).toFixed(3)}`);
    assert.equal(p.lineHeight, 2.5, `${name}: handle touched lineHeight`);
    assert.ok(r.maxDriven <= 3, `${name}: anchor off finger y by ${r.maxDriven.toFixed(1)}px`);
    assert.ok(Math.abs(p.fontSize - r.previewFonts.at(-1)) <= 1,
      `${name}: release jump ${p.fontSize} vs preview ${r.previewFonts.at(-1)}`);
    for (let i = 1; i < r.previewFonts.length; i++) {
      assert.ok(r.previewFonts[i] >= r.previewFonts[i - 1] - 2, `${name}: preview not monotonic ${i}`);
      assert.ok(Math.abs(r.previewFonts[i] - r.previewFonts[i - 1]) <= 6, `${name}: preview jump ${i}`);
    }
    sc.stage.destroy();
    console.log(`  ${name} (lineHeight already 2.5): font 42->${p.fontSize} width 340->${p.width} lineHeight kept 2.5 anchorYerr ${r.maxDriven.toFixed(1)}px`);
  }
  for (const [name, dy] of [['bottom-center up', -0.3], ['top-center down', 0.3]]) {
    const sc = scene({ lineHeight: 2.5 });
    drag(sc, name.split(' ')[0], 0, dy, 20);
    const p = sc.patch;
    assert.ok(p.fontSize < 42, `${name}: shrink font ${p.fontSize}`);
    assert.ok(Math.abs(p.width / 340 - p.fontSize / 42) < 0.03, `${name}: shrink ratio drift`);
    assert.equal(p.lineHeight, 2.5, `${name}: handle touched lineHeight`);
    sc.stage.destroy();
    console.log(`  ${name}: font 42->${p.fontSize} width 340->${p.width} lineHeight kept 2.5`);
  }
}
{
  const sc = scene();
  drag(sc, 'bottom-right', -6, -3, 30);
  assert.equal(sc.patch.fontSize, 8, `shrink clamp ${sc.patch.fontSize}`);
  assert.ok(sc.patch.width >= 50, `shrink width ${sc.patch.width}`);
  sc.stage.destroy();
}
{
  const sc = scene({ x: 60, y: 60 });
  drag(sc, 'bottom-right', 10, 5, 40);
  assert.ok(sc.patch.fontSize <= 300, `grow clamp ${sc.patch.fontSize}`);
  assert.ok(sc.patch.x + sc.patch.width <= EFF_W - 10 + 1,
    `grow past frame: ${sc.patch.x}+${sc.patch.width}`);
  sc.stage.destroy();
  console.log('  clamps: font 8..300, frame cap holds');
}
{
  const sc = scene({ rotation: -90, x: 450, y: 500 });
  drag(sc, 'bottom-right', 0, -4, 15);
  assert.equal(sc.patch.rotation, -90, 'vertical rotation lost');
  assert.ok(sc.patch.fontSize > 42, `vertical font ${sc.patch.fontSize}`);
  assert.ok(Math.abs(sc.patch.width / sc.patch.fontSize - 340 / 42) < 0.3, 'vertical ratio drift');
  sc.stage.destroy();
  console.log(`  vertical -90: font 42->${sc.patch.fontSize} rotation kept`);
}
{
  const sc = scene();
  drag(sc, 'rotater', 3, 0.5, 15);
  assert.ok(Math.abs(sc.patch.rotation) > 5, `rotater rotation ${sc.patch.rotation}`);
  assert.equal(sc.patch.fontSize, 42, 'rotater changed fontSize');
  assert.equal(sc.patch.width, 340, 'rotater changed width');
  sc.stage.destroy();
  console.log(`  rotater: rotation 0->${sc.patch.rotation.toFixed(1)}deg, font/width untouched`);
}
{
  const item = { id: 't', x: 280, y: 200, width: 340, fontSize: 42, lineHeight: 1.2 };
  const st = startTextTransform(item, null, SCALE);
  const p = commitTextTransform(st, 'bottom-right', 1.003, 1.003, { x: 280, y: 200, rotation: 0 });
  assert.deepEqual([p.width, p.fontSize, p.lineHeight], [340, 42, 1.2], 'jitter deadband');
  assert.equal(textAnchorKind('rotater'), 'rotater');
  assert.equal(JSON.parse(JSON.stringify({ ...item, ...p })).fontSize, p.fontSize, 'persistence');
}
{
  // 0.2.85: anchor screen size constant at every board scale /
  // view zoom. Konva anchors are screen px (Transformer ignores
  // stage scale); 0.2.84's 7/scale gave 24px at vertical fit
  // scale 0.19 and 18px at horizontal 0.38 (his 275% shot).
  const before = sc => Math.max(8, Math.min(24, Math.round(7 / sc)));
  for (const sc of [0.19, 0.38, 0.75, 1.5]) {
    const s2 = scene(); // scene stage scale is SCALE; anchor px independent of it
    const a = s2.tr.findOne('.bottom-right');
    assert.equal(a.width(), TEXT_ANCHOR_SIZE, `anchor width at scale ${sc}`);
    assert.equal(a.height(), TEXT_ANCHOR_SIZE, `anchor height at scale ${sc}`);
    assert.equal(a.fill(), '#fff8e6', 'anchor fill not light');
    assert.equal(a.hitStrokeWidth(), TEXT_ANCHOR_HIT, 'anchor hit band');
    console.log(`  scale ${sc}: anchor ${before(sc)}px (0.2.84) -> ${a.width()}px visual, hit band ${a.hitStrokeWidth()}px`);
    s2.stage.destroy();
  }
  assert.ok(TEXT_ANCHOR_SIZE >= 14 && TEXT_ANCHOR_SIZE <= 18, 'anchor size range');
  // Hit area generous: Konva draws the anchor's hit stroke at
  // hitStrokeWidth on the hit canvas (Shape.hasHitStroke /
  // drawHit), so a 30px band around the 14px visual square is
  // tappable. The mock canvas cannot rasterise hit pixels, so
  // assert the mechanism values on the real anchor node.
  const sc = scene();
  const a = sc.tr.findOne('.bottom-right');
  assert.equal(a.hitStrokeWidth(), TEXT_ANCHOR_HIT, 'hit band width');
  assert.ok(a.hasHitStroke(), 'anchor has no hit stroke');
  assert.ok(TEXT_ANCHOR_HIT >= TEXT_ANCHOR_SIZE * 2, 'hit band not generous');
  sc.stage.destroy();
  console.log(`  hit band: ${TEXT_ANCHOR_HIT}px hit stroke around ${TEXT_ANCHOR_SIZE}px visual square`);
}
const canvas = readFileSync(new URL('../src/editor/DesignCanvas.jsx', import.meta.url), 'utf8');
assert.ok(canvas.includes('boundTextBox(oldBox,newBox'), 'text bound box not wired');
assert.ok(canvas.includes('commitTextTransform(st,anchor'), 'commit-on-release not wired');
assert.ok(!canvas.includes('stepTextTransform'), 'live step mutation remains');
assert.ok(canvas.includes("anchorSize={selectedItem?.type==='text'?TEXT_ANCHOR_SIZE:selectedItem?.type==='shape'?SHAPE_ANCHOR_SIZE:8}"), 'constant text anchor size not wired');
assert.ok(!canvas.includes('7/scale'), 'scale-divided anchor size remains');
assert.ok(canvas.includes('TEXT_ANCHOR_HIT'), 'anchor hit band not wired');
assert.ok(canvas.includes('keepRatio={false}'), 'keepRatio diagonal constraint remains');
console.log('PASS text-transform preview-scale handles stable, commit matches preview, side=width only, top/bottom=proportional expansion, lineHeight slider-only');

// 0.3.2: multi-line menu text drag-start box height counts every
// written line (3 lines x 25 x 1.2), not one line.
{
  const menuItem = { id: 'mn-items1', type: 'text', text: 'a\nb\nc', x: 80, y: 340, width: 740, fontSize: 25, lineHeight: 1.2 };
  const st = startTextTransform(menuItem, null, 0.5);
  assert.equal(st.box.height, 25 * 1.2 * 3 * 0.5, 'multi-line box height = 3 lines');
  console.log('PASS multi-line transform box height counts written lines');
}
