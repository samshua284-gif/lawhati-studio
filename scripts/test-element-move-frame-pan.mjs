// 0.2.49, Hilal's two screenshots in «تحريك العنصر»:
// vertical 150% — photo at the top, empty frame bottom below
// the screen, «لا استطيع تحريك الاطار للأعلى ليتضح الاطار
// السفلي الفارغ في العمودي لكي امرر التمديد»; horizontal
// 200% — «في الافقي لليسار لااستطيع التمرير لتمديد الا بعد
// وضع تحريك العرض». Scrolling the frame must work in
// element-move without switching mode: a drag starting on
// the empty frame pans it (page scroll vertically, since the
// vertical frame is taller than the screen; wrap scroll
// horizontally), while photo/handle drags stay as they were
// and a tap on the empty frame still deselects.
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'esbuild';

const root = new URL('..', import.meta.url).pathname;
const dir = mkdtempSync(join(tmpdir(), 'lawhati-framepan-'));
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
  scrollY: 300, scrollTo(x, y){ this.scrollY = y; },
  addEventListener: (t, f) => { (listeners[t] ||= []).push(f); },
  removeEventListener: (t, f) => { listeners[t] = (listeners[t] || []).filter(x => x !== f); } };
globalThis.document = { createElement: () => ({ width: 0, height: 0,
  getContext: () => ({ drawImage(){}, getImageData: (x, y, w, h) =>
    ({ data: new Uint8ClampedArray(w * h * 4).fill(120) }) }) }) };
globalThis.getComputedStyle = () => ({ direction: 'ltr' });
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
const T = (x, y) => ({ clientX: x, clientY: y, identifier: 0 });

// One scenario per screenshot geometry. Empty-frame touch
// drag in element-move; returns scroll state + photo place.
export async function scenario(cfg) {
  window.scrollY = 300;
  let items = [{ id: 'photo', type: 'image', src: 'data:image/png;base64,x',
    ...cfg.photo, rotation: 0, sourceWidth: 600, sourceHeight: 800 }];
  let selected = cfg.startSelected === undefined ? 'photo' : cfg.startSelected;
  const container = { type: 'root', children: [] };
  const rootNode = renderer.createContainer(container, 0, null, false, null, '', () => {}, null);
  const render = async () => {
    renderer.updateContainer(React.createElement(DesignCanvas, {
      items, selected, canvasHeight: cfg.canvasHeight,
      baseCanvasHeight: cfg.baseCanvasHeight, canvasWidth: cfg.canvasWidth,
      frameGrow: cfg.frameGrow, onFrameGrow: () => {},
      background: '#171411', setSelected: id => { selected = id; },
      onCommit: next => { items = next; },
    }), rootNode, null, null);
    await flush(); await flush();
  };
  const button = label => findAll(container, n =>
    n.type === 'button' && textOf(n).includes(label))[0];
  await render();
  const wrap = findAll(container, n => n.props?.className === 'konva-wrap')[0];
  const stage = findAll(container, n => n.type === 'konva-Stage')[0];
  // Real layout numbers from the screenshot geometry.
  wrap.scrollWidth = stage.props.width; wrap.clientWidth = 342;
  wrap.scrollHeight = wrap.props.style.height; wrap.clientHeight = wrap.props.style.height;
  wrap.scrollLeft = cfg.startScrollLeft ?? 0; wrap.scrollTop = 0;
  button('تحريك العنصر').props.onClick(); await render();
  const selectedAfterModeClick = selected;
  const proxyPresent = findAll(container, n => n.props?.id === 'photo-proxy').length > 0;
  const modeAfterClick = button('تحريك العنصر').props['aria-pressed'];
  // Touch press on the EMPTY frame (stage background), drag,
  // release — all while staying in element-move.
  const stageTarget = { getStage: () => stageTarget };
  const wrapNow = () => findAll(container, n => n.props?.className === 'konva-wrap')[0];
  const stageNow = () => findAll(container, n => n.type === 'konva-Stage')[0];
  stageNow().props.onTouchStart({ target: stageTarget,
    evt: { touches: [T(cfg.from.x, cfg.from.y)], cancelable: true, preventDefault() {} } });
  for (const step of cfg.steps)
    wrapNow().props.onPointerMove({ clientX: step.x, clientY: step.y });
  const mid = { scrollLeft: wrap.scrollLeft, pageY: window.scrollY };
  wrapNow().props.onPointerUp({ clientX: cfg.steps.at(-1).x, clientY: cfg.steps.at(-1).y });
  await render();
  // A plain tap on the empty frame still deselects.
  stageNow().props.onTouchStart({ target: stageTarget,
    evt: { touches: [T(50, 50)], cancelable: true, preventDefault() {} } });
  wrapNow().props.onPointerUp({ clientX: 50, clientY: 50 });
  await render();
  return { stageW: stage.props.width, stageH: stage.props.height,
    wrapH: wrap.props.style.height, modeAfterClick,
    modeAfterDrag: button('تحريك العنصر').props['aria-pressed'],
    ...mid, photo: { x: items[0].x, y: items[0].y,
      width: items[0].width, height: items[0].height },
    selectedAfterTap: selected, selectedAfterModeClick, proxyPresent };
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

// Screenshot 1: vertical 150%, photo at top, empty bottom
// below the screen. Drag the empty frame UP 220px.
const v = await scenario({
  canvasHeight: 4050, baseCanvasHeight: 2700, canvasWidth: 1951, frameGrow: 1.5,
  photo: { x: 500, y: 16, width: 900, height: 1200 },
  from: { x: 170, y: 600 },
  steps: [{ x: 170, y: 500 }, { x: 170, y: 380 }],
});
console.log(`vertical 150%: stage ${v.stageW}x${v.stageH}, wrap height ${v.wrapH}, page scroll 300 -> ${v.pageY} dragging empty frame up, photo y=${v.photo.y}`);
assert.ok(v.wrapH > 440, 'vertical frame taller than the fitted screen height');
assert.equal(v.pageY, 520, 'dragging empty frame up scrolls page up-frame, revealing empty bottom');
assert.equal(v.photo.y, 16, 'photo itself did not move');
assert.equal(v.modeAfterClick, true, 'element-move chosen');
assert.equal(v.modeAfterDrag, true, 'still element-move after frame scroll, no mode switch');
assert.equal(v.selectedAfterTap, 'photo', 'handles stay: empty tap in element-move keeps selection');
assert.equal(v.proxyPresent, true, 'photo proxy (handles box) rendered in element-move');

// Screenshot 2: horizontal 200%, frame wider than the phone.
// Drag the empty frame RIGHT 140px to reach its left side,
// from a centred scroll position.
const h = await scenario({
  canvasHeight: 600, baseCanvasHeight: 300, canvasWidth: 1800, frameGrow: 2,
  photo: { x: 500, y: 16, width: 700, height: 400 }, startSelected: null,
  startScrollLeft: 171,
  from: { x: 100, y: 20 },
  steps: [{ x: 170, y: 20 }, { x: 240, y: 20 }],
});
console.log(`horizontal 200%: stage ${h.stageW}px/342, wrap scroll 171 -> ${h.scrollLeft} dragging empty frame right, photo x=${h.photo.x}`);
assert.ok(h.stageW > 342, 'grown horizontal stage wider than phone');
assert.equal(h.scrollLeft, 31, 'dragging empty frame right reveals the frame left side');
assert.equal(h.photo.x, 500, 'photo itself did not move');
assert.equal(h.modeAfterDrag, true, 'still element-move, no view-pan switch needed');
assert.equal(h.selectedAfterModeClick, 'photo', 'entering element-move with nothing selected selects the photo, handles appear');
assert.equal(h.proxyPresent, true, 'handles box rendered after entering element-move');
assert.equal(h.selectedAfterTap, 'photo', 'handles stay after empty tap in element-move');
console.log('test-element-move-frame-pan: frame scrolls in element-move (vertical page, horizontal wrap), photo and mode untouched');
