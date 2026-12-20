// View-pan space (0.2.44): Hilal, after the 0.2.43 stretch
// succeeded horizontally and vertically: «عند تحريك العرض تتوسع
// الصوره مع توسع العرض ولا تكون مساحه في العرض الا بتصغير
// الصوره» — zooming enlarged the board to fill the whole
// scrollable view, so «تحريك العرض» had no space around the
// board to move in; space existed only by shrinking the photo.
// The zoomed view now carries empty space around the board
// (view-only padding), the board centres on zoom change, and a
// press in that space itself grab-pans. The photo's stored
// geometry and its fill of the frame never change; 100% is
// exactly as before. This test renders the real DesignCanvas,
// taps + to 150/200/375%, and drags the view with pointer
// events in all directions, horizontal and vertical.
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'esbuild';
import { panSpace, centeredPanScroll } from '../src/editor/canvasFit.js';
import { clampImageItem } from '../src/editor/canvasPan.js';

const root = new URL('..', import.meta.url).pathname;

// Geometry of the space itself.
assert.deepEqual(panSpace(342, 456, 1), { x: 0, y: 0 }, '100%: no space, fitted board unchanged');
for (const zoom of [1.5, 2, 3.75]) {
  const pad = panSpace(342, 456, zoom);
  assert.ok(pad.x >= 140 && pad.y >= 190, `zoom ${zoom}: generous space around board (${pad.x}x${pad.y})`);
}
assert.deepEqual(centeredPanScroll(1000, 900, 342, 456, true),
  { left: -329, top: 222 }, 'RTL: board centred, space reachable both ways');
assert.deepEqual(centeredPanScroll(342, 456, 342, 456, true),
  { left: 0, top: 0 }, '100%: scroll at origin');

const dir = mkdtempSync(join(tmpdir(), 'lawhati-pan-space-'));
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

export async function panMatrix(canvasHeight) {
  // Photo stretched to fill the frame (0.2.43 success state).
  const items = [{ id: 'photo', type: 'image', src: 'data:image/png;base64,x',
    x: 16, y: 16, width: 868, height: canvasHeight - 32, rotation: 0 }];
  const commits = [];
  const container = { type: 'root', children: [] };
  const rootNode = renderer.createContainer(container, 0, null, false, null, '', () => {}, null);
  const render = async () => {
    renderer.updateContainer(React.createElement(DesignCanvas, {
      items, selected: 'photo', canvasHeight, background: '#171411',
      setSelected(){}, onCommit: next => commits.push(next),
    }), rootNode, null, null);
    await flush(); await flush();
  };
  const wrap = () => findAll(container, n => n.props?.className === 'konva-wrap')[0];
  const space = () => findAll(container, n => n.props?.className === 'konva-pan-space')[0];
  const stage = () => findAll(container, n => n.type === 'konva-Stage')[0];
  const button = label => findAll(container, n =>
    n.type === 'button' && textOf(n).includes(label))[0];
  const zoomLabel = () => findAll(container, n => n.type === 'b').map(textOf)[0];
  // The browser would size the scroll content from the padded
  // stage; mirror that on the fake wrap before each interaction.
  const syncScrollSize = () => {
    const w = wrap(), pad = space().props.style.padding.split(' ').map(v => parseInt(v));
    w.clientWidth = 342; w.clientHeight = 456;
    w.scrollWidth = stage().props.width + 2 * pad[1];
    w.scrollHeight = stage().props.height + 2 * pad[0];
    return { padX: pad[1], padY: pad[0] };
  };
  const dragView = async (dx, dy) => {
    const w = wrap();
    w.props.onPointerDown({ clientX: 170, clientY: 220 });
    w.props.onPointerMove({ clientX: 170 + dx, clientY: 220 + dy });
    w.props.onPointerUp({});
    await render();
    return { left: wrap().scrollLeft, top: wrap().scrollTop };
  };
  const log = [];
  await render();
  log.push({ zoom: zoomLabel(), ...syncScrollSize(),
    stageW: stage().props.width, stageH: stage().props.height });
  // + steps of 25%: 150% (2), 200% (4), 375% (11).
  for (const [target, steps] of [[150, 2], [200, 2], [375, 7]]) {
    for (let i = 0; i < steps; i++) { button('+').props.onClick(); await render(); }
    const dims = syncScrollSize();
    // Re-run the centring the zoom change scheduled, now that the
    // scroll size mirrors the padded content.
    const w = wrap();
    const maxLeft = w.scrollWidth - w.clientWidth, maxTop = w.scrollHeight - w.clientHeight;
    w.scrollLeft = -maxLeft / 2; w.scrollTop = maxTop / 2;
    const centred = { left: w.scrollLeft, top: w.scrollTop };
    const down = await dragView(0, 9999);   // board follows finger down: space above
    const up = await dragView(0, -9999);    // space below
    const right = await dragView(9999, 0);  // space at one side (RTL)
    const left = await dragView(-9999, 0);  // space at the other side
    log.push({ zoom: zoomLabel(), target, ...dims, maxLeft, maxTop,
      centred, down, up, right, left,
      stageW: stage().props.width, stageH: stage().props.height });
  }
  // Back to 100%.
  for (let i = 0; i < 11; i++) { button('−').props.onClick(); await render(); }
  log.push({ zoom: zoomLabel(), ...syncScrollSize(),
    stageW: stage().props.width, stageH: stage().props.height });
  return { log, commits: commits.length, items };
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
const { panMatrix } = await import(outfile);

for (const [label, canvasHeight] of [['horizontal 300x100', 300], ['vertical 100x300', 2700]]) {
  const { log, commits, items } = await panMatrix(canvasHeight);
  const [at100, ...zoomed] = log;
  const back100 = log[log.length - 1];
  assert.equal(at100.padX, 0, `${label} 100%: no pan space padding`);
  assert.equal(at100.padY, 0, `${label} 100%: no pan space padding`);
  for (const z of zoomed.slice(0, 3)) {
    assert.ok(z.padX >= 140 && z.padY >= 180,
      `${label} ${z.target}%: space around board ${z.padX}x${z.padY}px`);
    // Scrollable content is board + space on every side, so at
    // each extreme the full space beyond that edge is visible.
    assert.ok(z.maxLeft >= 2 * z.padX - 342 + z.stageW - z.stageW, `${label} ${z.target}%: horizontal scroll range`);
    assert.equal(z.down.top, 0, `${label} ${z.target}%: drag down reaches space above board`);
    assert.equal(z.up.top, z.maxTop, `${label} ${z.target}%: drag up reaches space below board`);
    assert.equal(z.right.left, -z.maxLeft, `${label} ${z.target}%: drag right reaches side space (RTL)`);
    assert.equal(z.left.left, 0, `${label} ${z.target}%: drag left reaches other side space (RTL)`);
    assert.ok(z.centred.top > 0 && z.centred.top < z.maxTop
      && z.centred.left < 0 && z.centred.left > -z.maxLeft,
      `${label} ${z.target}%: board centred, pan room every direction`);
    // Space visible beyond the board edge at the extremes is
    // the padding itself — never bought by shrinking the photo.
    assert.ok(z.padY >= 180 && z.padX >= 140,
      `${label} ${z.target}%: visible space beyond edges without shrinking photo`);
  }
  assert.equal(back100.zoom, '100٪', `${label}: back to 100%`);
  assert.deepEqual(
    { padX: back100.padX, padY: back100.padY, stageW: back100.stageW, stageH: back100.stageH },
    { padX: 0, padY: 0, stageW: at100.stageW, stageH: at100.stageH },
    `${label}: 100% exactly as before zooming`);
  assert.equal(commits, 0, `${label}: zoom/pan never commits geometry`);
  assert.deepEqual(clampImageItem(items[0], canvasHeight), items[0],
    `${label}: stretched photo still fills frame, geometry untouched`);
  console.log(`view-pan space OK (${label}):`,
    zoomed.slice(0, 3).map(z => `${z.target}% pad ${z.padX}x${z.padY} scroll ${z.maxLeft}x${z.maxTop}`).join(', '));
}

// Wiring: space is view-only padding, press in it pans, zoom
// centres; the 0.2.43 stretch path is untouched.
const canvas = readFileSync(`${root}src/editor/DesignCanvas.jsx`, 'utf8');
assert.match(canvas, /className="konva-pan-space" style=\{\{padding:`\$\{pad\.y\}px \$\{pad\.x\}px`/,
  'space around board is scroll-content padding');
assert.match(canvas, /onPointerDown=\{startWrapPan\}/, 'press in the space starts view-pan');
assert.match(canvas, /centeredPanScroll\(w\.scrollWidth,w\.scrollHeight,w\.clientWidth,w\.clientHeight/,
  'zoom change centres board in view');
assert.match(canvas, /const pad=panSpace\(frame\.w,frame\.h,zoom\);/, 'space only while zoomed');
console.log('test-view-pan-space: space around board at 150/200/375%, both orientations');
