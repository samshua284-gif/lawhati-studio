// 0.2.48, Hilal: «تعديل العمودي لا يثبت بعد التعديل الافقي
// ويعود الى الحجم الطبيعي ١٠٠٪» + «لابد من إصلاح هذا الأمر
// وفصل الطرفين وايضا لايتحرك إطار المحرر بعد ضبط تحريك
// العنصر الى يمين او اليسار مع تحريك الصوره يبقى في المنتصف»
// + «حتى عند الخروج من التطبيق تبقى تعديلات العمودي
// والافقي بدون تغير» + corrected: «إطار المحرر لا يبقى في
// المنتصف عليه ان يتحرك يمينًا ويسارًا مع تحريك الصورة»,
// «الان الاطار يتحرك مع الصوره في تحريك العرض فقط» — it must
// also move with her in element-move. From 0.2.47 only
// (0.2.48/0.2.49 of the first attempt deleted by his order):
// each orientation keeps its frame growth and element
// size/place, restored on return and after leaving/reopening
// the app (print + design JSON round-trip), first entry
// exactly as 0.2.47, and in element-move the editor frame
// travels right/left with the photo dragged by touch.
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'esbuild';
import { switchBoardOrientation, setBoardOrientation } from '../src/editor/boardOrientation.js';
import { boundTransformBox, virtualFromBody } from '../src/editor/canvasPan.js';

const root = new URL('..', import.meta.url).pathname;

// --- Separation sequence (geometry edited as his drags commit) ---
// Vertical board 100x300, frame grown 150%, photo placed in the
// side workspace exactly as 0.2.47 leaves it.
let print = { width: 100, height: 300, frameGrow: 1.5, frameWidth: 1951 };
let items = [{ id: 'photo', type: 'image', x: 970, y: 120, width: 280, height: 180,
  rotation: 0, sourceWidth: 600, sourceHeight: 800 },
  { id: 'brand', type: 'text', text: 'اسم المحل', x: 110, y: 65, width: 680, fontSize: 92 }];

// First entry to horizontal = 0.2.47 behaviour byte for byte.
const firstH = switchBoardOrientation(print, items, 'horizontal');
const legacyH = setBoardOrientation(print, items, 'horizontal');
assert.deepEqual(firstH.items, legacyH.items, 'first horizontal entry items = 0.2.47');
assert.equal(firstH.print.frameGrow, 1, 'first horizontal entry frame 100% as 0.2.47');
assert.equal(firstH.print.frameWidth, 900);
print = firstH.print; items = firstH.items;

// Edit horizontal: grow frame 200%, move/resize the photo there.
print = { ...print, frameGrow: 2, frameWidth: 1800 };
items = items.map(it => it.id === 'photo' ? { ...it, x: 137, y: 16, width: 884, height: 568 } : it);

// Back to vertical: his vertical edit must be exactly as left,
// NOT reset to 100%.
const backV = switchBoardOrientation(print, items, 'vertical');
assert.equal(backV.print.frameGrow, 1.5, 'vertical frame growth restored, not 100%');
assert.equal(backV.print.frameWidth, 1951, 'vertical frame width restored');
const vPhoto = backV.items.find(i => i.id === 'photo');
assert.deepEqual({ x: vPhoto.x, y: vPhoto.y, w: vPhoto.width, h: vPhoto.height },
  { x: 970, y: 120, w: 280, h: 180 }, 'vertical photo size/place restored exactly');
print = backV.print; items = backV.items;

// And horizontal again: its own edit restored, vertical edit
// did not leak into it.
const backH = switchBoardOrientation(print, items, 'horizontal');
assert.equal(backH.print.frameGrow, 2, 'horizontal frame growth restored');
const hPhoto = backH.items.find(i => i.id === 'photo');
assert.deepEqual({ x: hPhoto.x, y: hPhoto.y, w: hPhoto.width, h: hPhoto.height },
  { x: 137, y: 16, w: 884, h: 568 }, 'horizontal photo size/place restored exactly');
print = backH.print; items = backH.items;

// --- Leaving and reopening the app: print + design JSON ---
// (App persists lawhati-print and lawhati-design; reopening
// parses them back. Simulate that round-trip in horizontal,
// then switch: vertical edit must survive unchanged.)
print = JSON.parse(JSON.stringify(print));
items = JSON.parse(JSON.stringify(items));
assert.equal(print.frameGrow, 2, 'reopened in horizontal at its 200%');
const reopenedV = switchBoardOrientation(print, items, 'vertical');
assert.equal(reopenedV.print.frameGrow, 1.5, 'after reopen, vertical still 150%');
const rvPhoto = reopenedV.items.find(i => i.id === 'photo');
assert.deepEqual({ x: rvPhoto.x, y: rvPhoto.y, w: rvPhoto.width, h: rvPhoto.height },
  { x: 970, y: 120, w: 280, h: 180 }, 'after reopen, vertical photo unchanged');
// Exit while in vertical, reopen, switch: horizontal unchanged.
const exitPrint = JSON.parse(JSON.stringify(reopenedV.print));
const exitItems = JSON.parse(JSON.stringify(reopenedV.items));
const reopenedH = switchBoardOrientation(exitPrint, exitItems, 'horizontal');
assert.equal(reopenedH.print.frameGrow, 2, 'after second reopen, horizontal still 200%');
assert.equal(reopenedH.items.find(i => i.id === 'photo').x, 137,
  'after second reopen, horizontal photo unchanged');
// Added element stays in both; deleted stays deleted.
const withNew = [...reopenedV.items,
  { id: 'second', type: 'image', x: 300, y: 60, width: 280, height: 180 }];
const hWithNew = switchBoardOrientation(reopenedV.print, withNew, 'horizontal');
assert.ok(hWithNew.items.some(i => i.id === 'second'), 'added photo present in other orientation');
assert.equal(hWithNew.items.find(i => i.id === 'photo').x, 137,
  'known photo still gets its horizontal place beside the new one');

// --- Frame moves right/left with the photo in element-move ---
const dir = mkdtempSync(join(tmpdir(), 'lawhati-orient-'));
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

// Horizontal board grown 200%: stage wider than the phone.
export async function frameMoveScenario() {
  let items = [{ id: 'photo', type: 'image', src: 'data:image/png;base64,x',
    x: 500, y: 16, width: 700, height: 400, rotation: 0,
    sourceWidth: 600, sourceHeight: 800 }];
  let selected = 'photo';
  const container = { type: 'root', children: [] };
  const rootNode = renderer.createContainer(container, 0, null, false, null, '', () => {}, null);
  const render = async () => {
    renderer.updateContainer(React.createElement(DesignCanvas, {
      items, selected, canvasHeight: 600, baseCanvasHeight: 300,
      canvasWidth: 1800, frameGrow: 2, onFrameGrow: () => {},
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
  // Real layout numbers: stage px wide, wrap = phone width.
  wrap.scrollWidth = stage.props.width; wrap.clientWidth = 342;
  const centre = Math.round((wrap.scrollWidth - wrap.clientWidth) / 2);
  wrap.scrollLeft = centre;
  button('تحريك العنصر').props.onClick(); await render();
  const startScroll = wrap.scrollLeft;
  // Drag the photo right then left by touch in element-move:
  // the editor frame must travel with her — scroll against
  // the finger travel, same direction on screen.
  const imgNode = findAll(container, n => n.type === 'konva-Image')[0];
  const scale = stage.props.scaleX;
  const node = { _x: 0, _y: 0,
    getStage: () => ({ container: () => ({ getBoundingClientRect: () =>
      ({ left: 0, top: 0, width: 1800 * scale, height: 0 }) }) }),
    x(v) { if (v !== undefined) this._x = v; return this._x; },
    y(v) { if (v !== undefined) this._y = v; return this._y; },
    width() {}, height() {}, offsetX() {}, offsetY() {}, rotation() {},
    cropX() {}, cropY() {}, cropWidth() {}, cropHeight() {},
    getLayer: () => ({ batchDraw() {} }) };
  const T = (x, y) => ({ clientX: x, clientY: y, identifier: 0 });
  imgNode.props.onTouchStart({ cancelBubble: false, target: node,
    evt: { touches: [T(100, 100)], cancelable: true, preventDefault() {} } });
  for (const f of [...(listeners.touchmove || [])])
    f({ touches: [T(100 + 60 * scale, 100)], cancelable: true, preventDefault() {} });
  const scrollAfterRight = wrap.scrollLeft;
  for (const f of [...(listeners.touchmove || [])])
    f({ touches: [T(100 - 40 * scale, 100)], cancelable: true, preventDefault() {} });
  const scrollAfterLeft = wrap.scrollLeft;
  for (const f of [...(listeners.touchend || [])])
    f({ changedTouches: [T(100 - 40 * scale, 100)] });
  await render();
  return { centre, startScroll, scrollAfterRight, scrollAfterLeft,
    travelRight: 60 * scale, travelLeft: 40 * scale,
    stageW: stage.props.width, photoX: items[0].x };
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
const { frameMoveScenario } = await import(outfile);
const c = await frameMoveScenario();
console.log(`orientation-separation: vertical 150% x=970 restored after horizontal 200% x=137 and after JSON reopen; frame scroll ${c.startScroll} -> ${Math.round(c.scrollAfterRight)} dragging right, -> ${Math.round(c.scrollAfterLeft)} dragging left (stage ${c.stageW}px/342), photo x=${Math.round(c.photoX)}`);
assert.ok(c.stageW > 342, 'grown horizontal stage wider than phone');
assert.ok(Math.abs(c.scrollAfterRight - (c.startScroll - c.travelRight)) < 1,
  'frame travels right with the photo in element-move');
assert.ok(Math.abs(c.scrollAfterLeft - (c.startScroll + c.travelLeft)) < 1,
  'frame travels left with the photo in element-move');
assert.ok(Math.abs(c.photoX - 460) < 2, `photo itself moved by touch (x=${c.photoX})`);

// --- Handle stability: noisy finger, steady handles ---
// Side-handle drag with +-1.5px finger noise and a hair of
// rotation wobble each step: body width must advance steadily
// (no mode flip, no jump larger than the finger step).
{
  const scale = 0.38, canvasHeight = 300;
  const startBody = { x: 300, y: 60, width: 280, height: 180 };
  let body = startBody;
  const ctx = { startBody, startGeom: virtualFromBody(startBody, undefined, 280 / 180),
    cropAspect: 280 / 180, proxyInsets: { left: 0, top: 0, right: 0, bottom: 0 },
    onExpand(b) { body = b; } };
  let box = { x: startBody.x * scale, y: startBody.y * scale,
    width: startBody.width * scale, height: startBody.height * scale, rotation: 0 };
  const widths = [];
  for (let step = 1; step <= 20; step++) {
    const noise = (step % 2 ? 1.5 : -1.5);
    const req = { ...box, width: (startBody.width + step * 6) * scale + noise,
      rotation: (step % 2 ? 0.001 : -0.001) };
    box = boundTransformBox(box, req, scale, canvasHeight, 280 / 180, ctx, 900);
    widths.push(body.width);
  }
  let maxJump = 0, reversals = 0;
  for (let i = 1; i < widths.length; i++) {
    maxJump = Math.max(maxJump, Math.abs(widths[i] - widths[i - 1]));
    if (widths[i] < widths[i - 1] - 0.5) reversals++;
  }
  console.log(`handle-stability: noisy side drag width ${widths[0].toFixed(0)} -> ${widths.at(-1).toFixed(0)}, max step jump ${maxJump.toFixed(1)}, reversals ${reversals}`);
  assert.equal(ctx.stretchAxis, 'x', 'stretch axis locked for the drag');
  assert.ok(!ctx.rotating, 'rotation wobble never flips into rotater');
  assert.ok(maxJump < 14, `no handle jump (max ${maxJump.toFixed(1)})`);
  assert.equal(reversals, 0, 'handles never reverse under finger noise');
  assert.ok(body.width > startBody.width + 90, 'drag still expands steadily');
}

// App wiring: switch uses separation, states persist with print.
const app = readFileSync(`${root}src/App.jsx`, 'utf8');
assert.match(app, /switchBoardOrientation\(print,items,target\)/, 'orientation switch separated');
assert.doesNotMatch(app, /setPrint\(\{\.\.\.r\.print,frameGrow:1/, 'no reset to 100% on switch');
assert.match(app, /safeSet\('lawhati-print',JSON\.stringify\(print\)\)/,
  'orientation states persist with print across app exit');
console.log('test-orientation-separation: both orientations keep their edits across switches and app reopen; frame moves with photo in element-move');
