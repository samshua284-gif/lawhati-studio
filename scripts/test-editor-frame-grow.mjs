// Editor frame grows, photo stays (0.2.45): Hilal rejected
// 0.2.44 on his phone («نفس السابق يزيد حجم الصورة مع زيادة
// تحريك العرض ولا تزيد مساحة إطار المحرر») and chose:
// «يكبر إطار المحرر على الشاشة والصورة بحجمها». Increasing
// the view (+/%) must grow the editor frame container itself
// on screen while the photo's screen pixels stay exactly as
// at 100%, changing only by the handles. This test renders
// the real DesignCanvas at phone width, taps + to
// 150/200/375% and back, horizontal and vertical, and
// measures container height vs photo screen size in pixels.
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'esbuild';
import { editorFrameHeight } from '../src/editor/canvasFit.js';
import { clampImageItem } from '../src/editor/canvasPan.js';

const root = new URL('..', import.meta.url).pathname;

assert.equal(editorFrameHeight(114, 1), 114, '100%: frame = fitted board height');
assert.equal(editorFrameHeight(114, 1.5), 171);
assert.equal(editorFrameHeight(114, 2), 228);
assert.equal(editorFrameHeight(114, 3.75), 428);
assert.equal(editorFrameHeight(440, 3.75), 1650);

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
  const stage = () => findAll(container, n => n.type === 'konva-Stage')[0];
  const button = label => findAll(container, n =>
    n.type === 'button' && textOf(n).includes(label))[0];
  const zoomLabel = () => findAll(container, n => n.type === 'b').map(textOf)[0];
  const log = [];
  const snap = () => {
    const img = findAll(container, n => n.type === 'konva-Image')[0];
    const st = stage();
    return { zoom: zoomLabel(),
      frameH: wrap().props.style.height,
      frameW: 342,
      stageW: st.props.width, stageH: st.props.height,
      photoScreenW: Math.round(img.props.width * st.props.scaleX),
      photoScreenH: Math.round(img.props.height * st.props.scaleY) };
  };
  await render();
  log.push(snap());
  for (const [target, steps] of [[150, 2], [200, 2], [375, 7]]) {
    for (let i = 0; i < steps; i++) { button('+').props.onClick(); await render(); }
    log.push({ target, ...snap() });
  }
  for (let i = 0; i < 11; i++) { button('−').props.onClick(); await render(); }
  log.push(snap());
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
  const [at100, ...rest] = log;
  const zoomed = rest.slice(0, 3), back100 = rest[3];
  console.log(`frame-grow ${label}: 100% frame ${at100.frameW}x${at100.frameH} photo ${at100.photoScreenW}x${at100.photoScreenH}px;`,
    zoomed.map(z => `${z.target}% frameH ${z.frameH} photo ${z.photoScreenW}x${z.photoScreenH}px`).join(', '));
  for (const z of zoomed) {
    assert.ok(z.frameH > at100.frameH, `${label} ${z.target}%: editor frame container taller on screen (${z.frameH} > ${at100.frameH})`);
    assert.equal(z.frameH, Math.round(at100.frameH * z.target / 100),
      `${label} ${z.target}%: frame height grows by the view percentage`);
    assert.equal(z.photoScreenW, at100.photoScreenW, `${label} ${z.target}%: photo screen width unchanged`);
    assert.equal(z.photoScreenH, at100.photoScreenH, `${label} ${z.target}%: photo screen height unchanged`);
    assert.equal(z.stageW, at100.stageW, `${label} ${z.target}%: stage width unchanged`);
    assert.equal(z.stageH, at100.stageH, `${label} ${z.target}%: stage height unchanged`);
  }
  assert.ok(zoomed[0].frameH < zoomed[1].frameH && zoomed[1].frameH < zoomed[2].frameH,
    `${label}: frame keeps growing 150<200<375%`);
  assert.equal(back100.zoom, '100٪', `${label}: back to 100%`);
  assert.deepEqual(
    { frameH: back100.frameH, stageW: back100.stageW, stageH: back100.stageH,
      photoScreenW: back100.photoScreenW, photoScreenH: back100.photoScreenH },
    { frameH: at100.frameH, stageW: at100.stageW, stageH: at100.stageH,
      photoScreenW: at100.photoScreenW, photoScreenH: at100.photoScreenH },
    `${label}: 100% exactly as before`);
  assert.equal(commits, 0, `${label}: view change never commits geometry`);
  assert.deepEqual(clampImageItem(items[0], canvasHeight), items[0],
    `${label}: stretched photo still fills frame (0.2.43 untouched)`);
}

// Wiring: percentage multiplies container height, never stage scale.
const canvas = readFileSync(`${root}src/editor/DesignCanvas.jsx`, 'utf8');
assert.match(canvas, /const scale=fit\.scale;/, 'stage scale fixed at 100% fit');
assert.doesNotMatch(canvas, /fit\.scale\*zoom/, 'view percentage never scales the stage/photo');
assert.match(canvas, /height:frameHeight/, 'container height is the grown frame height');
assert.match(canvas, /const frameHeight=editorFrameHeight\(fit\.height,zoom\);/,
  'frame height grows by view percentage');
console.log('test-editor-frame-grow: frame container grows at 150/200/375%, photo pixels constant, both orientations');
