import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
const retouch = readFileSync(new URL('../src/editor/RetouchEditor.jsx', import.meta.url), 'utf8');

// Button square inside the blemish-removal UI, wired to the app restore.
assert.match(retouch, /onClick=\{restoreEnhanced\} disabled=\{busy\|\|!canRestoreEnhanced\}[^>]*>.*استعادة الصورة المحسّنة/,
  'retouch UI must carry the restore-enhanced button');
assert.match(retouch, /لا توجد صورة محسّنة محفوظة قبل إزالة عيب بعد/,
  'honest note when no enhanced image is saved');
assert.match(app, /canRestoreEnhanced=\{!!active\.upscaled\} preRetouchAvailable=\{!!active\.preRetouchAvailable\} onRestoreEnhanced=\{\(\)=>restorePreRetouchImage\(true\)\}/,
  'retouch restore must stay inside the retouch UI (0.2.39)');
assert.match(app, /onClick=\{\(\)=>restorePreRetouchImage\(false\)\}/,
  'preview restore still returns to the editor');
assert.match(retouch, /finally\{setBusy\(false\);\}\};/,
  'busy clears on restore success too, editing continues in place');
// Approval captures the enhanced image before the first removal, in memory
// immediately (no IndexedDB race) and durably as before.
assert.match(app, /if\(!target\.preRetouchAvailable\)preRetouchSrcRef\.current\[imageId\]=previousSrc;/,
  'approval must capture the pre-removal enhanced image synchronously');

// Execute the actual restore handler through the full path:
// enhanced -> blemish removed & approved (preRetouchAvailable) -> restore
// returns the enhanced image to the editor, same layer, retouch closed.
const start = app.indexOf('const restorePreRetouchImage=');
const end = app.indexOf('const applyRetouchResult=', start);
assert.ok(start >= 0 && end > start, 'restore handler not found');
const snippet = app.slice(start, end).trim().replace(/^const restorePreRetouchImage=/, 'return ');

async function run({ active, ref = {}, stored = {}, stayInRetouch = true }) {
  const events = { updates: [], notices: [], retouch: [], preview: [], selected: [], persisted: [] };
  const handler = new Function(
    'active', 'preRetouchSrcRef', 'getEnhancedAsset', 'storeEnhancedAsset',
    'update', 'setNotice', 'setRetouchOpen', 'setEnhancedPreviewOpen', 'setSelected', 'tr',
    snippet,
  )(
    active,
    { current: ref },
    async (id) => stored[id] || null,
    async (id, data) => { events.persisted.push([id, data]); },
    (id, patch) => events.updates.push([id, patch]),
    (m) => events.notices.push(m),
    (v) => events.retouch.push(v),
    (v) => events.preview.push(v),
    (v) => events.selected.push(v),
    (s) => s,
  );
  const result = await handler(stayInRetouch);
  return { result, events, ref };
}

const ENHANCED = 'data:image/jpeg;base64,ENHANCED_BEFORE_REMOVAL';
const REMOVED = 'data:image/jpeg;base64,AFTER_REMOVAL';

// 1) After approval, in-memory capture restores exactly the enhanced image.
{
  const { result, events } = await run({
    active: { id: 'img1', type: 'image', upscaled: true, src: REMOVED, preRetouchAvailable: true },
    ref: { img1: ENHANCED },
  });
  assert.equal(result, true);
  assert.deepEqual(events.updates, [['img1', { src: ENHANCED, srcDropped: false, preRetouchAvailable: false }]],
    'editor layer must get the enhanced pre-removal image back in place');
  assert.deepEqual(events.retouch, [], 'retouch UI stays open on restore (0.2.39)');
  assert.deepEqual(events.preview, [], 'nothing closes on restore from retouch UI');
  assert.deepEqual(events.selected, ['img1']);
  assert.match(events.notices[0], /استعادة الصورة المحسّنة قبل إزالة العيب، ويمكنك متابعة التعديل/);
  assert.deepEqual(events.persisted, [['img1', ENHANCED]]);
}

// 2) After an app restart the durable copy restores the same image.
{
  const { result, events } = await run({
    active: { id: 'img1', type: 'image', upscaled: true, src: REMOVED, preRetouchAvailable: true },
    stored: { 'img1-pre-retouch': ENHANCED },
  });
  assert.equal(result, true);
  assert.equal(events.updates[0][1].src, ENHANCED);
}

// 3) No removal approved yet: enhanced image is already in the editor;
//    pressing the button just returns there without touching the design.
{
  const { result, events } = await run({
    active: { id: 'img1', type: 'image', upscaled: true, src: ENHANCED, preRetouchAvailable: false },
  });
  assert.equal(result, false, 'no restore happened, so no success');
  assert.deepEqual(events.updates, [], 'design untouched when nothing was removed');
  assert.deepEqual(events.retouch, [], 'stays in retouch UI when nothing was removed');
  assert.match(events.notices[0], /لم تُعتمد إزالة عيب بعد، فلا شيء لاستعادته/);
}

// 4) Saved copy missing: honest failure, design untouched, stays in retouch.
{
  const { result, events } = await run({
    active: { id: 'img1', type: 'image', upscaled: true, src: REMOVED, preRetouchAvailable: true },
  });
  assert.equal(result, false);
  assert.deepEqual(events.updates, []);
  assert.deepEqual(events.retouch, []);
  assert.match(events.notices[0], /تعذر العثور على الصورة المحسّنة المحفوظة/);
}

// 5) Not enhanced: button path refuses.
{
  const { result, events } = await run({
    active: { id: 'img1', type: 'image', upscaled: false, src: REMOVED },
  });
  assert.equal(result, false);
  assert.deepEqual(events.updates, []);
}

console.log('restore-enhanced: button in retouch UI, enhanced image returns to editor after removal approval, honest missing/no-removal cases');

// 6) From the enhanced preview (stayInRetouch=false) restore still
//    returns to the editor, closing preview and retouch.
{
  const { result, events } = await run({
    active: { id: 'img1', type: 'image', upscaled: true, src: REMOVED, preRetouchAvailable: true },
    ref: { img1: ENHANCED },
    stayInRetouch: false,
  });
  assert.equal(result, true);
  assert.equal(events.updates[0][1].src, ENHANCED);
  assert.deepEqual(events.retouch, [false]);
  assert.deepEqual(events.preview, [false]);
}

// 7) Real RetouchEditor component, Hilal's exact path (0.2.41):
//    remove a blemish inside the menu (no approval yet), then press
//    «استعادة الصورة المحسّنة» — the enhanced baseline must return
//    inside the menu. And: approved removal, reopen, restore must
//    delegate to the app and show the enhanced image. And: no
//    removal at all must say so honestly, never success.
{
  const { mkdtempSync, writeFileSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { build } = await import('esbuild');
  const root = new URL('..', import.meta.url).pathname;
  const dir = mkdtempSync(join(tmpdir(), 'lawhati-restore-'));
  writeFileSync(join(dir, 'entry.jsx'), `
import React from 'react';
import Reconciler from 'react-reconciler';
import { DefaultEventPriority } from 'react-reconciler/constants.js';
import RetouchEditor from ${JSON.stringify(join(root, 'src/editor/RetouchEditor.jsx'))};
class FakeImage { constructor(){ this.naturalWidth = 40; this.naturalHeight = 40; }
  set src(v){ this._src = v; queueMicrotask(() => this.onload && this.onload()); }
  get src(){ return this._src; } }
globalThis.Image = FakeImage;
globalThis.FileReader = class { readAsDataURL(){ this.result = 'data:image/jpeg;base64,REMOVED_IN_MENU';
  queueMicrotask(() => this.onload && this.onload()); } };
const listeners = {};
globalThis.window = { innerWidth: 420, innerHeight: 800,
  addEventListener: (t, f) => { (listeners[t] ||= []).push(f); },
  removeEventListener: () => {} };
function makeCanvas(owner) {
  const pixels = new Uint8ClampedArray(40 * 40 * 4);
  for (let i = 0; i < pixels.length; i += 4) { pixels[i]=200; pixels[i+1]=160; pixels[i+2]=130; pixels[i+3]=255; }
  return { width: 0, height: 0,
    getContext: () => ({
      drawImage(img){ if (owner) owner.drawnSrc = img && img.src; },
      getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(pixels), width: w, height: h }),
      putImageData(){}, clearRect(){}, createImageData: (w, h) => ({ data: new Uint8ClampedArray(w*h*4) }),
      beginPath(){}, arc(){}, fill(){}, fillStyle: '' }),
    toBlob(cb){ cb({}); },
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 40, height: 40 }),
    setPointerCapture(){}, hasPointerCapture: () => true };
}
globalThis.document = { createElement: () => makeCanvas(null) };
const host = {
  supportsMutation: true, supportsPersistence: false, supportsHydration: false,
  isPrimaryRenderer: true, supportsMicrotasks: true, scheduleMicrotask: queueMicrotask,
  scheduleTimeout: setTimeout, cancelTimeout: clearTimeout, noTimeout: -1,
  getRootHostContext: () => ({}), getChildHostContext: c => c,
  getPublicInstance: i => i, prepareForCommit: () => null, resetAfterCommit(){},
  preparePortalMount(){},
  createInstance: (type, props) => Object.assign(
    { type, props, children: [], clientWidth: 360,
      getBoundingClientRect: () => ({ left:0, top:0, width:360, height:300 }) },
    type === 'canvas' ? makeCanvas(null) : {}),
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
// canvas drawImage must record on the instance itself
const origCreate = host.createInstance;
host.createInstance = (type, props) => { const inst = origCreate(type, props);
  if (type === 'canvas') { const c = makeCanvas(inst); Object.assign(inst, c); }
  return inst; };
const renderer = Reconciler(host);
const flush = async (n=6) => { for (let i=0;i<n;i++) await new Promise(r => setTimeout(r, 0)); };
const findAll = (node, pred, out = []) => { if (!node || typeof node !== 'object') return out;
  if (pred(node)) out.push(node); for (const c of node.children || []) findAll(c, pred, out); return out; };
const textOf = node => (node.children || []).map(c => c.type === '#text' ? c.text : textOf(c)).join('');

export async function scenario({ src, preRetouchAvailable, removeFirst, appRestoreSrc }) {
  const container = { type: 'root', children: [] };
  const rootNode = renderer.createContainer(container, 0, null, false, null, '', () => {}, null);
  let currentSrc = src, delegated = 0;
  const render = async () => { renderer.updateContainer(React.createElement(RetouchEditor, {
      src: currentSrc, originalSrc: src, imageId: 'img1', canRestoreEnhanced: true,
      preRetouchAvailable, onApply: async () => true, onClose(){},
      onRestoreEnhanced: async () => { delegated++; if (appRestoreSrc) currentSrc = appRestoreSrc; return true; },
    }), rootNode, null, null); await flush(); };
  const button = label => findAll(container, n => n.type === 'button' && textOf(n).includes(label))[0];
  const allText = () => textOf(container);
  await render(); await flush();
  if (removeFirst) {
    const mask = findAll(container, n => n.type === 'canvas')[1];
    mask.props.onPointerDown({ pointerId: 1, clientX: 20, clientY: 20,
      preventDefault(){}, currentTarget: mask });
    await flush();
    await button('إزالة العيب المحدد').props.onClick();
    await flush(10);
  }
  await button('استعادة الصورة المحسّنة').props.onClick();
  await flush(10); await render(); await flush();
  const imageCanvas = findAll(container, n => n.type === 'canvas')[0];
  return { delegated, drawnSrc: imageCanvas.drawnSrc, text: allText() };
}
`);
  const outfile = join(dir, 'bundle.mjs');
  await build({ entryPoints: [join(dir, 'entry.jsx')], bundle: true, format: 'esm',
    platform: 'node', outfile, jsx: 'automatic',
    nodePaths: [join(root, 'node_modules')], logLevel: 'silent' });
  const { scenario } = await import(outfile);

  // In-menu removal, no approval: restore returns the enhanced baseline.
  const a = await scenario({ src: ENHANCED, preRetouchAvailable: false, removeFirst: true });
  assert.equal(a.delegated, 0, 'in-menu removal restore must not ask the app (it knows nothing)');
  assert.equal(a.drawnSrc, ENHANCED, 'enhanced baseline redrawn inside the menu');
  assert.match(a.text, /تمت استعادة الصورة المحسّنة قبل إزالة العيب/);

  // Approved removal, reopened: restore delegates and enhanced returns.
  const b = await scenario({ src: REMOVED, preRetouchAvailable: true, removeFirst: false, appRestoreSrc: ENHANCED });
  assert.equal(b.delegated, 1);
  assert.equal(b.drawnSrc, ENHANCED, 'enhanced image shown after approved-removal restore');

  // Nothing removed: honest, no delegation, no success claim.
  const c = await scenario({ src: ENHANCED, preRetouchAvailable: false, removeFirst: false });
  assert.equal(c.delegated, 0);
  assert.match(c.text, /لم تُزل عيبًا بعد، فلا شيء لاستعادته/);
  assert.doesNotMatch(c.text, /تمت استعادة/);
  console.log('restore-enhanced component: in-menu removal undone to enhanced baseline, approved reopen delegates, no-removal honest');
}
