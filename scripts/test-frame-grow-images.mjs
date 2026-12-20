// 0.2.46, Hilal: «أنا أريد إطار الصورة يكبر» + «لا أستطيع وضع
// صور في الإطار المتقطع» + «تحريك العرض هل سينتقل عمله إلى
// إطار الصور». The view percentage grows the GOLDEN photo frame
// itself; the extra area inside it is real workspace: a second
// image can be added there, dragged there with its handles,
// stays when back at 100%, and export/print include the grown
// frame. The first photo's size changes only by its handles,
// and the 0.2.43 stretch stays. Renders the real DesignCanvas
// at phone width, horizontal and vertical, taps + to 150%,
// adds/drags a second image in the extra area by touch, back
// to 100%, and checks export geometry + App wiring.
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'esbuild';
import { grownCanvasHeight, grownCanvasWidth } from '../src/editor/canvasFit.js';
import { clampImageItem, imageVisibleRect, stretchImageGeometry, dragImageBody } from '../src/editor/canvasPan.js';

const root = new URL('..', import.meta.url).pathname;
assert.equal(grownCanvasHeight(300, 1), 300);
assert.equal(grownCanvasHeight(300, 1.5), 450);
assert.equal(grownCanvasHeight(2700, 1.5), 4050);
assert.equal(grownCanvasHeight(300, 9), 1200, 'grow capped at 400%');
// 0.2.47 horizontal extension: vertical board (scale 440/2700)
// widens to container-24 display px at 150% (12px empty each
// side). 0.2.48, Hilal: «اجعلي تمدد إطار المحرر في الافقي أفقي
// وعمودي كالعمودي الان» — the horizontal frame extends
// horizontally and vertically like the vertical one now, at
// every percentage, with image geometry separate per
// orientation (test-board-orientation).
assert.equal(grownCanvasWidth(342, 440 / 2700, 1, 2700), 900);
assert.equal(Math.round(grownCanvasWidth(342, 440 / 2700, 1.5, 2700) * 440 / 2700), 318,
  'vertical frame fills width leaving 12px each side at 150%');
for (const g of [1, 1.25, 1.5, 2, 2.5, 3, 4])
  assert.equal(grownCanvasWidth(342, 342 / 900, g, 300), Math.round(900 * g),
    `horizontal frame extends horizontally at ${g * 100}%`);
// Horizontal drag/stretch at every percentage stays inside the
// grown frame (width and height both extended).
for (const g of [1, 1.25, 1.5, 2, 3, 4]) {
  const effW = Math.round(900 * g), effH = Math.round(300 * g);
  const body = { x: 137, y: 16, width: 884, height: Math.min(568, effH - 32) };
  const clamped = clampImageItem({ id: 'p', type: 'image', ...body,
    sourceWidth: 600, sourceHeight: 800 }, effH, effW);
  assert.ok(clamped.x >= 16 && clamped.x + clamped.width <= effW - 16
    && clamped.y >= 16 && clamped.y + clamped.height <= effH - 16,
    `horizontal ${g * 100}%: geometry inside grown frame`);
  const dragged = dragImageBody({ x: 0, y: 0 }, { x: 4000, y: 4000 },
    clamped, undefined, undefined, effH, 342 / 900, effW).body;
  assert.ok(dragged.x + dragged.width <= effW - 16 && dragged.y + dragged.height <= effH - 16,
    `horizontal ${g * 100}%: strong body drag stops at grown frame edges`);
  const stretched = stretchImageGeometry(clamped,
    { x: -500, y: -500, width: 9000, height: 9000 }, effH, 'x', effW);
  assert.ok(stretched.x >= 16 && stretched.x + stretched.width <= effW - 16,
    `horizontal ${g * 100}%: sideways stretch stops at grown frame edges`);
}

const dir = mkdtempSync(join(tmpdir(), 'lawhati-frame-grow-'));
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
class FakeImage { constructor(){ this.naturalWidth = 600; this.naturalHeight = 800; }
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
    clientWidth: 342, clientHeight: 456, scrollWidth: 342, scrollHeight: 456,
    scrollLeft: 0, scrollTop: 0,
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
const flush = () => new Promise(r => setTimeout(r, 5));
const findAll = (node, pred, out = []) => {
  if (!node || typeof node !== 'object') return out;
  if (pred(node)) out.push(node);
  for (const c of node.children || []) findAll(c, pred, out);
  return out;
};
const textOf = node => (node.children || []).map(c =>
  c.type === '#text' ? c.text : textOf(c)).join('');

export async function scenario(baseH, contained, screenshot = false) {
  let items = [screenshot
    ? { id: 'photo', type: 'image', src: 'data:image/png;base64,x',
        x: 137, y: 16, width: 884, height: 568, rotation: 0,
        sourceWidth: 600, sourceHeight: 800 }
    : contained
    ? (() => { const r = Math.min(868 / 600, (baseH - 32) / 800);
        return { id: 'photo', type: 'image', src: 'data:image/png;base64,x',
          x: 16 + (868 - 600 * r) / 2, y: 16, width: 600 * r, height: 800 * r,
          rotation: 0, frameContain: true, containFrameHeight: baseH,
          sourceWidth: 600, sourceHeight: 800 }; })()
    : { id: 'photo', type: 'image', src: 'data:image/png;base64,x',
        x: 16, y: 16, width: 868, height: baseH - 32, rotation: 0,
        sourceWidth: 600, sourceHeight: 800 }];
  let grow = screenshot ? 2 : 1, growW = screenshot ? 1800 : 900, selected = 'photo';
  const commits = [];
  const container = { type: 'root', children: [] };
  const rootNode = renderer.createContainer(container, 0, null, false, null, '', () => {}, null);
  const render = async () => {
    renderer.updateContainer(React.createElement(DesignCanvas, {
      items, selected, canvasHeight: Math.round(baseH * grow),
      baseCanvasHeight: baseH, canvasWidth: growW, frameGrow: grow,
      onFrameGrow: (next, nextW) => { // mirrors App.onFrameGrow
        if (next > grow) items = items.map(it => {
          if (!(it.type === 'image' && it.frameContain)) return it;
          const r = Math.min((900 - 32) / it.sourceWidth, (baseH - 32) / it.sourceHeight);
          const w = it.sourceWidth * r, h = it.sourceHeight * r;
          return { ...it, x: 16 + (868 - w) / 2, y: 16 + (baseH - 32 - h) / 2,
            width: w, height: h, frameContain: undefined, containFrameHeight: undefined };
        });
        grow = next; growW = next > 1 ? nextW : 900;
      },
      background: '#171411', setSelected: id => { selected = id; },
      onCommit: next => { commits.push(next); items = next; },
    }), rootNode, null, null);
    await flush(); await flush();
  };
  const button = label => findAll(container, n =>
    n.type === 'button' && textOf(n).includes(label))[0];
  const snap = () => {
    const st = findAll(container, n => n.type === 'konva-Stage')[0];
    const gold = findAll(container, n => n.type === 'konva-Rect'
      && n.props.stroke === '#e9b94f' && n.props.strokeWidth === 5)[0];
    const imgs = findAll(container, n => n.type === 'konva-Image');
    const wrap = findAll(container, n => n.props?.className === 'konva-wrap')[0];
    const wrapScroll = wrap?.scrollLeft || 0;
    const proxyNode = findAll(container, n => n.props?.id === selected + '-proxy')[0];
    return { grow, growW, stageW: st.props.width, stageH: st.props.height, scale: st.props.scaleX,
      proxy: proxyNode ? { x: proxyNode.props.x - proxyNode.props.offsetX,
        y: proxyNode.props.y - proxyNode.props.offsetY,
        w: proxyNode.props.width, h: proxyNode.props.height } : null,
      goldW: gold.props.width, goldH: gold.props.height, wrapH: wrap.props.style.height, wrapScroll,
      dashed: JSON.stringify(wrap.props.style).includes('dashed'),
      photos: imgs.map(i => ({ id: i.props.id, x: i.props.x - i.props.offsetX,
        y: i.props.y - i.props.offsetY, w: i.props.width, h: i.props.height,
        screenW: Math.round(i.props.width * st.props.scaleX),
        screenH: Math.round(i.props.height * st.props.scaleY) })) };
  };
  await render();
  const at100 = snap();
  if (!screenshot) { button('+').props.onClick(); await render();
    button('+').props.onClick(); await render(); }
  const at150 = snap();
  if (screenshot) {
    button('تحريك العنصر').props.onClick(); await render();
    const shown = snap();
    const imgNode = findAll(container, n => n.type === 'konva-Image'
      && n.props.id === 'photo')[0];
    const node = { _x: 0, _y: 0,
      getStage: () => ({ container: () => ({ getBoundingClientRect: () =>
        ({ left: 0, top: 0, width: shown.stageW, height: 0 }) }) }),
      x(v) { if (v !== undefined) this._x = v; return this._x; },
      y(v) { if (v !== undefined) this._y = v; return this._y; },
      width() {}, height() {}, offsetX() {}, offsetY() {}, rotation() {},
      cropX() {}, cropY() {}, cropWidth() {}, cropHeight() {},
      getLayer: () => ({ batchDraw() {} }) };
    const T = (x, y) => ({ clientX: x, clientY: y, identifier: 0 });
    imgNode.props.onTouchStart({ cancelBubble: false, target: node,
      evt: { touches: [T(100, 100)], cancelable: true, preventDefault() {} } });
    for (const f of [...(listeners.touchmove || [])])
      f({ touches: [T(500, 500)], cancelable: true, preventDefault() {} });
    for (const f of [...(listeners.touchend || [])])
      f({ changedTouches: [T(500, 500)] });
    await render();
    return { shown, afterDrag: snap(), items, commits: commits.length };
  }
  // Add a second image into the extra area, as App.addImage does.
  const secondH = 180;
  items = [...items, { id: 'second', type: 'image', src: 'data:image/png;base64,y',
    x: 930, y: 60,
    width: 280, height: secondH, rotation: 0, sourceWidth: 600, sourceHeight: 800 }];
  selected = 'second';
  await render();
  const added = snap();
  // Element-move, then drag the second image by touch inside
  // the extra area (real Picture touch handler + window move).
  button('تحريك العنصر').props.onClick(); await render();
  const proxyNode = findAll(container, n => n.props?.id === 'second-proxy')[0];
  const proxy = proxyNode ? { props: { ...proxyNode.props } } : null;
  const imgNode = findAll(container, n => n.type === 'konva-Image'
    && n.props.id === 'second')[0];
  const scale = added.scale;
  const node = { _x: 0, _y: 0,
    getStage: () => ({ container: () => ({ getBoundingClientRect: () =>
      ({ left: 0, top: 0, width: added.stageW, height: 0 }) }) }),
    x(v) { if (v !== undefined) this._x = v; return this._x; },
    y(v) { if (v !== undefined) this._y = v; return this._y; },
    width() {}, height() {}, offsetX() {}, offsetY() {}, rotation() {},
    cropX() {}, cropY() {}, cropWidth() {}, cropHeight() {},
    getLayer: () => ({ batchDraw() {} }) };
  const T = (x, y) => ({ clientX: x, clientY: y, identifier: 0 });
  imgNode.props.onTouchStart({ cancelBubble: false, target: node,
    evt: { touches: [T(100, 100)], cancelable: true, preventDefault() {} } });
  for (const f of [...(listeners.touchmove || [])])
    f({ touches: [T(100 + 40 * scale, 100 - 20 * scale)], cancelable: true, preventDefault() {} });
  for (const f of [...(listeners.touchend || [])])
    f({ changedTouches: [T(100 + 40 * scale, 100 - 20 * scale)] });
  await render();
  const dragged = snap();
  const secondCommitted = items.find(i => i.id === 'second');
  button('−').props.onClick(); await render();
  button('−').props.onClick(); await render();
  const back100 = snap();
  return { at100, at150, added, dragged, back100, items, secondCommitted,
    proxyH: proxy?.props.height, proxyY: proxy ? proxy.props.y - proxy.props.offsetY : null,
    proxyX: proxy ? proxy.props.x - proxy.props.offsetX : null, proxyW: proxy?.props.width,
    commits: commits.length };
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
const { scenario } = await import(outfile);

for (const [label, baseH] of [['horizontal 300x100', 300], ['vertical 100x300', 2700]]) {
  for (const contained of [false, true]) {
    const r = await scenario(baseH, contained);
    const tag = `${label}${contained ? ' contained' : ' stretched'}`;
    console.log(`frame-grow-images ${tag}: gold ${r.at100.goldW}x${r.at100.goldH} -> ${r.at150.goldW}x${r.at150.goldH} at 150% (stage ${r.at150.stageW}px of 342 container),`,
      `photo ${r.at100.photos[0].screenW}x${r.at100.photos[0].screenH}px constant,`,
      `second x=${Math.round(r.secondCommitted.x)}, back100 photos=${r.back100.photos.length}`);
    assert.equal(r.at150.grow, 1.5, `${tag}: 150%`);
    assert.ok(Math.abs(r.at150.goldH - (Math.round(baseH * 1.5) - 20)) < 1,
      `${tag}: golden photo frame itself grew to 150%`);
    assert.ok(r.at150.stageH > r.at100.stageH, `${tag}: stage taller`);
    assert.equal(r.at150.dashed, false, `${tag}: no dashed container behind the frame`);
    assert.equal(r.at150.photos[0].screenW, r.at100.photos[0].screenW,
      `${tag}: first photo screen width unchanged by frame growth`);
    assert.equal(r.at150.photos[0].screenH, r.at100.photos[0].screenH,
      `${tag}: first photo screen height unchanged by frame growth`);
    assert.equal(r.added.photos.length, 2, `${tag}: second image placed in extra area`);
    assert.ok(r.at150.goldW > r.at100.goldW,
      `${tag}: golden frame extended horizontally and vertically`);
    if (baseH > 300) assert.equal(r.at150.stageW, 318,
      `${tag}: vertical frame fills width, 12px empty each side`);
    assert.ok(r.added.photos[1].x >= 900,
      `${tag}: second image lives in the side area`);
    assert.ok(r.proxyW > 0 && r.proxyX >= 900,
      `${tag}: second image handles ride it in the side area`);
    assert.ok(Math.abs(r.secondCommitted.x - 970) < 2,
      `${tag}: touch drag moved second image +40 logical units (x=${r.secondCommitted.x})`);
    assert.ok(r.secondCommitted.x >= 16
      && r.secondCommitted.x + r.secondCommitted.width <= r.at150.growW - 15
      && r.secondCommitted.y + r.secondCommitted.height <= Math.round(baseH * 1.5) - 15,
      `${tag}: dragged second image stays inside grown frame`);
    // Export at 150% places the second image exactly there.
    const vis = imageVisibleRect(r.secondCommitted, Math.round(baseH * 1.5), r.at150.growW);
    assert.deepEqual(
      { x: Math.round(vis.x), y: Math.round(vis.y), w: Math.round(vis.width), h: Math.round(vis.height) },
      { x: Math.round(r.secondCommitted.x), y: Math.round(r.secondCommitted.y),
        w: Math.round(r.secondCommitted.width), h: Math.round(r.secondCommitted.height) },
      `${tag}: export geometry matches extra-area placement`);
    assert.equal(r.back100.grow, 1, `${tag}: back to 100%`);
    assert.equal(r.back100.goldH, r.at100.goldH, `${tag}: frame back to base at 100%`);
    assert.equal(r.back100.photos.length, 2, `${tag}: second image remains at 100%`);
    assert.ok(r.back100.photos[1].x + r.back100.photos[1].w <= 900 - 15
      && r.back100.photos[1].y + r.back100.photos[1].h <= baseH - 15,
      `${tag}: second image clamped inside frame at 100%, not lost`);
    assert.equal(r.back100.photos[0].screenH, r.at100.photos[0].screenH,
      `${tag}: first photo unchanged after round trip`);
  }
  // 0.2.43 stretch untouched: stretched fill still fills base frame.
  const stretched = { id: 'p', type: 'image', x: 16, y: 16, width: 868,
    height: baseH - 32, sourceWidth: 600, sourceHeight: 800 };
  assert.deepEqual(clampImageItem(stretched, baseH), stretched,
    `${label}: 0.2.43 stretched fill untouched`);
}

// 0.2.48 screenshot geometry: horizontal 200%, element-move,
// photo at x=137 width=884 inside the frame grown to 1800x600
// (right edge 1021, right handles past the visible screen).
// Rendered through the real DesignCanvas: the frame extends
// horizontally and vertically like the vertical one, the photo
// and handles lie inside the grown frame, element-move
// auto-pans the view to bring the photo on screen, and a
// strong touch drag cannot push it out of the frame.
{
  const r = await scenario(300, false, true);
  console.log(`frame-grow-images horizontal 200% screenshot: stage ${r.shown.stageW}px of 342 container,`,
    `gold ${r.shown.goldW}x${r.shown.goldH}, photo x=${Math.round(r.shown.photos[0].x)} w=${Math.round(r.shown.photos[0].w)},`,
    `proxy right=${Math.round(r.shown.proxy.x + r.shown.proxy.w)}`);
  assert.equal(r.shown.grow, 2, 'screenshot at 200%');
  assert.equal(r.shown.goldW, 1780, 'horizontal frame extended horizontally at 200%');
  assert.equal(r.shown.goldH, 580, 'horizontal frame extended vertically at 200%');
  assert.ok(r.shown.photos[0].x >= 16
    && r.shown.photos[0].x + r.shown.photos[0].w <= 1784
    && r.shown.photos[0].y >= 16
    && r.shown.photos[0].y + r.shown.photos[0].h <= 584,
    'photo drawn wholly inside grown horizontal frame at 200%');
  assert.ok(r.shown.proxy && r.shown.proxy.x >= 12
    && r.shown.proxy.x + r.shown.proxy.w <= 1788,
    'handles proxy wholly inside grown horizontal frame at 200%');
  assert.ok(r.shown.wrapScroll > 30 && r.shown.wrapScroll < 70,
    `element-move auto-panned view to the photo (scrollLeft=${r.shown.wrapScroll})`);
  assert.ok(r.afterDrag.photos[0].x + r.afterDrag.photos[0].w <= 1784
    && r.afterDrag.photos[0].y + r.afterDrag.photos[0].h <= 584,
    'strong touch drag cannot push photo out of grown horizontal frame');
  const committed = clampImageItem(r.items[0], 600, 1800);
  assert.ok(committed.x + committed.width <= 1784 && committed.y + committed.height <= 584,
    'commit/save geometry inside grown horizontal frame');
}

// Hilal, same 0.2.47: «ارجو فصل التعديل العمودي عن التعديل
// الافقي بالنسبه لحجم الصور في الاطار» — resizing an image
// vertically is independent of horizontally inside the grown
// frame: a side handle changes width only (height untouched),
// a top/bottom handle changes height only (width untouched).
for (const [effW, effH] of [[1350, 450], [1951, 4050]]) {
  const start = { x: 930, y: 60, width: 280, height: 180 };
  const wide = stretchImageGeometry(start,
    { x: 930, y: 60, width: 380, height: 180 }, effH, 'x', effW);
  assert.equal(wide.width, 380, 'side handle widened inside grown frame');
  assert.equal(wide.height, start.height, 'horizontal resize left height untouched');
  assert.equal(wide.y, start.y, 'horizontal resize left y untouched');
  const tall = stretchImageGeometry(start,
    { x: 930, y: 60, width: 280, height: 320 }, effH, 'y', effW);
  assert.equal(tall.height, 320, 'top/bottom handle heightened inside grown frame');
  assert.equal(tall.width, start.width, 'vertical resize left width untouched');
  assert.equal(tall.x, start.x, 'vertical resize left x untouched');
}

// App wiring: grow persisted in print, extra-area placement,
// export/print use the grown height.
const app = readFileSync(`${root}src/App.jsx`, 'utf8');
assert.match(app, /frameGrow:1/, 'frameGrow persisted with print settings');
assert.match(app, /const canvasHeight=Math\.round\(baseCanvasHeight\*frameGrow\);/,
  'board height grows by frameGrow');
assert.match(app, /onFrameGrow=\{onFrameGrow\}/, 'view % drives frame growth');
assert.match(app, /x:frameGrow>1&&canvasWidth>980\?Math\.min\(canvasWidth-296,930\):300/,
  'new image lands in the side area while frame is grown');
assert.match(app, /canvasWidth=\{canvasWidth\}/, 'grown width reaches the editor');
assert.match(app, /const canvasWidth=frameGrow>1\?/,
  'frame extends horizontally in both orientations');
assert.match(app, /viewBox="0 0 '\+canvasWidth\+' '/, 'SVG export width includes grown frame');
assert.match(app, /svgHeight=physical\?esc\(effectiveHeightCm\)\+'cm'/,
  'SVG export height includes grown frame');
assert.match(app, /const w=effectiveWidthCm,h=effectiveHeightCm/,
  'PDF print height includes grown frame');
console.log('test-frame-grow-images: golden frame grows vertically and horizontally, second image added/dragged in side area, remains at 100%, export matches, both orientations');
