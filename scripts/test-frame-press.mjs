// Frame-press regression (0.2.30): Hilal reported in 0.2.29
// «عند الضغط في الاطار يخرج هذا الخطأ» — pressing inside the editor
// frame threw to the ErrorBoundary («حدث خطأ غير متوقع»). Root cause:
// DesignCanvas called rotateAnchorOffset(...) (added in 0.2.29 to
// shorten the horizontal rotate stem) without importing it, so the
// first render with the photo selected — exactly what a press on the
// photo produces — died with a ReferenceError, while every geometry
// test passed. This test renders the real DesignCanvas component
// (react-konva stubbed as host nodes) and presses background, photo
// and text at 100% and zoomed, in pan and move modes, horizontal and
// vertical, on a saved-design-shaped item set. No press may throw.
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'esbuild';

const root = new URL('..', import.meta.url).pathname;
const dir = mkdtempSync(join(tmpdir(), 'lawhati-frame-press-'));

// react-konva stub: every Konva node becomes a host element named
// konva-<Name> carrying its props, so the test can fire the exact
// handlers a finger press fires.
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

// Browser globals the component touches in effects/handlers.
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

// Minimal host renderer: instances are plain objects with props and
// children; refs receive the instance (stage/transformer/wrap).
const host = {
  supportsMutation: true, supportsPersistence: false, supportsHydration: false,
  isPrimaryRenderer: true, supportsMicrotasks: true, scheduleMicrotask: queueMicrotask,
  scheduleTimeout: setTimeout, cancelTimeout: clearTimeout, noTimeout: -1,
  getRootHostContext: () => ({}), getChildHostContext: c => c,
  getPublicInstance: i => i, prepareForCommit: () => null, resetAfterCommit(){},
  preparePortalMount(){}, createInstance: (type, props) => ({ type, props, children: [],
    clientWidth: 360, scrollWidth: 720, scrollHeight: 900, scrollLeft: 0, scrollTop: 0,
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
const flush = () => new Promise(r => setTimeout(r, 0));
const findAll = (node, pred, out = []) => {
  if (!node || typeof node !== 'object') return out;
  if (pred(node)) out.push(node);
  for (const c of node.children || []) findAll(c, pred, out);
  return out;
};
const textOf = node => (node.children || []).map(c =>
  c.type === '#text' ? c.text : textOf(c)).join('');

export async function pressMatrix(canvasHeight) {
  // Hilal's saved-design shape: contained portrait photo + shop text.
  const items = [
    { id: 'photo', type: 'image', src: 'data:image/png;base64,x', x: 330, y: 16,
      width: 240, height: 320, rotation: 0, frameContain: true },
    { id: 'shop', type: 'text', text: 'اسم المحل', x: 250, y: 20, width: 400,
      fontSize: 48, fill: '#ffffff', rotation: 0 },
  ];
  let selected = null;
  const container = { type: 'root', children: [] };
  const rootNode = renderer.createContainer(container, 0, null, false, null, '', () => {}, null);
  const render = async () => {
    renderer.updateContainer(React.createElement(DesignCanvas, {
      items, selected, canvasHeight, background: '#171411',
      setSelected: id => { selected = id; },
      onCommit(){},
    }), rootNode, null, null);
    await flush(); await flush();
  };
  const press = async (label, fire) => {
    fire();
    await render(); // the re-render a press causes is where 0.2.29 died
    return selected;
  };
  const stage = () => findAll(container, n => n.type === 'konva-Stage')[0];
  const wrap = () => findAll(container, n => n.props?.className === 'konva-wrap')[0];
  const photo = () => findAll(container, n => n.type === 'konva-Image')[0];
  const text = () => findAll(container, n => n.type === 'konva-Text')[0];
  const button = label => findAll(container, n =>
    n.type === 'button' && textOf(n).includes(label))[0];
  const stageEvent = () => { const s = { getStage: () => s };
    return { target: s, evt: { touches: [{ clientX: 10, clientY: 10 }], cancelable: true, preventDefault(){} } }; };
  const photoEvent = () => { const node = { x(){}, y(){}, rotation(){},
      getStage: () => ({ container: () => ({ getBoundingClientRect: () => ({ width: 342 }) }) }),
      getLayer: () => ({ batchDraw(){} }) };
    return { target: node, evt: { touches: [{ clientX: 100, clientY: 100 }], cancelable: true, preventDefault(){} } }; };

  // 0.6.0: selection lands on tap release (vertical swipe scrolls
  // the page instead), so a photo press is touchstart + touchend.
  const tapPhoto = () => { photo().props.onTouchStart(photoEvent());
    for (const f of [...(listeners.touchend || [])]) f({ changedTouches: [{ clientX: 100, clientY: 100 }], cancelable: true, preventDefault(){} }); };
  const log = [];
  await render();
  log.push(['initial', selected]);
  // 100%, move mode: press photo, text, background.
  log.push(['100% photo', await press('photo', tapPhoto)]);
  log.push(['100% text', await press('text', () => text().props.onTap())]);
  log.push(['100% background', await press('bg', () => {
    stage().props.onTouchStart(stageEvent());
    wrap().props.onPointerUp({ clientX: 10, clientY: 10 });
  })]);
  // Zoom in (lands in pan mode): press photo, text, background.
  await press('zoom+', () => button('+').props.onClick());
  await press('zoom+', () => button('+').props.onClick());
  log.push(['zoomed pan photo', await press('photo', () => photo().props.onTap())]);
  log.push(['zoomed pan text', await press('text', () => text().props.onTap())]);
  log.push(['zoomed pan background', await press('bg', () => stage().props.onTouchStart(stageEvent()))]);
  // Switch to element-move while zoomed: press photo, text, background.
  await press('move mode', () => button('تحريك العنصر').props.onClick());
  log.push(['zoomed move photo', await press('photo', tapPhoto)]);
  log.push(['zoomed move text', await press('text', () => text().props.onTap())]);
  // 0.5.7 (Hilal: handles box sticks, only view-move releases):
  // empty-frame tap in element-move deselects on release; a moved
  // drag still scrolls the frame and keeps selection.
  log.push(['zoomed move background', await press('bg', () => {
    stage().props.onTouchStart(stageEvent());
    wrap().props.onPointerUp({ clientX: 10, clientY: 10 });
  })]);
  // Back to pan, zoom out to 100%, press photo once more.
  await press('pan mode', () => button('تحريك العرض').props.onClick());
  await press('zoom-', () => button('−').props.onClick());
  await press('zoom-', () => button('−').props.onClick());
  log.push(['back 100% photo', await press('photo', tapPhoto)]);
  const transformer = findAll(container, n => n.type === 'konva-Transformer')[0];
  return { log, rotateAnchorOffset: transformer.props.rotateAnchorOffset };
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
const { pressMatrix } = await import(outfile);

for (const [label, canvasHeight] of [['horizontal 300x100', 300], ['vertical 100x300', 2700]]) {
  const { log, rotateAnchorOffset } = await pressMatrix(canvasHeight);
  const got = Object.fromEntries(log);
  assert.equal(got['100% photo'], 'photo', `${label}: press photo selects it`);
  assert.equal(got['100% text'], 'shop', `${label}: press text selects it`);
  assert.equal(got['100% background'], null, `${label}: press background deselects`);
  assert.equal(got['zoomed pan photo'], 'photo', `${label}: zoomed pan press photo`);
  assert.equal(got['zoomed pan text'], 'shop', `${label}: zoomed pan press text`);
  assert.equal(got['zoomed move photo'], 'photo', `${label}: zoomed move press photo`);
  assert.equal(got['zoomed move text'], 'shop', `${label}: zoomed move press text`);
  assert.equal(got['zoomed move background'], null, `${label}: 0.5.7 zoomed move background tap deselects`);
  assert.equal(got['back 100% photo'], 'photo', `${label}: back at 100% press photo`);
  assert.ok(Number.isFinite(rotateAnchorOffset) && rotateAnchorOffset !== 0,
    `${label}: rotate stem offset computed (${rotateAnchorOffset})`);
  console.log(`frame press OK (${label}):`, log.map(([k, v]) => `${k}=${v}`).join(', '),
    `rotateAnchorOffset=${rotateAnchorOffset}`);
}
console.log('test-frame-press: all presses survived, no ErrorBoundary throw');
