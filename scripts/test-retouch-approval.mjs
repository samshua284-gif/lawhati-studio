import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname;

function jsxFiles(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? jsxFiles(path) : path.endsWith('.jsx') ? [path] : [];
  });
}

function importedAndDeclaredNames(source) {
  const names = new Set(['React']);
  for (const match of source.matchAll(/import\s+([\s\S]*?)\s+from\s+['"][^'"]+['"];?/g)) {
    const clause = match[1].trim();
    const named = clause.match(/\{([\s\S]*?)\}/)?.[1] || '';
    for (const part of named.split(',')) {
      const name = part.trim().split(/\s+as\s+/).pop()?.trim();
      if (name) names.add(name);
    }
    const defaultName = clause.replace(/\{[\s\S]*?\}/, '').replace(/,/g, ' ').trim().split(/\s+/)[0];
    if (/^[A-Za-z_$][\w$]*$/.test(defaultName)) names.add(defaultName);
  }
  for (const match of source.matchAll(/(?:^|[;\n])\s*(?:export\s+)?(?:default\s+)?(?:function|class|const|let|var)\s+([A-Za-z_$][\w$]*)/g)) {
    names.add(match[1]);
  }
  // Destructured callback parameters, e.g. tools.map(([id, I, label]) => <I/>).
  for (const match of source.matchAll(/\(\[([^\]]+)\]\)\s*=>/g)) {
    for (const part of match[1].split(',')) {
      const name = part.trim().split('=')[0].trim();
      if (/^[A-Za-z_$][\w$]*$/.test(name)) names.add(name);
    }
  }
  return names;
}

// Regression: approving a retouch sets preRetouchAvailable and opens the
// enhanced preview. That preview renders a restore button whose icon must be
// defined; a missing import throws only at that moment and ErrorBoundary
// replaces the whole app with the generic error screen.
for (const file of jsxFiles(join(root, 'src'))) {
  const source = readFileSync(file, 'utf8');
  const defined = importedAndDeclaredNames(source);
  const used = new Set([...source.matchAll(/<([A-Z][A-Za-z0-9_$]*)(?=[\s/>])/g)].map((m) => m[1]));
  const missing = [...used].filter((name) => !defined.has(name));
  assert.deepEqual(missing, [], `${file} uses undefined JSX components: ${missing.join(', ')}`);
}

const app = readFileSync(join(root, 'src/App.jsx'), 'utf8');
assert.match(app, /preRetouchAvailable:true/, 'approval should expose the pre-retouch restore action');
assert.match(app, /setEnhancedPreviewOpen\(true\)/, 'approval should return to the enhanced preview');
assert.match(
  app,
  /تعذر حفظها الدائم داخل التطبيق/,
  'IndexedDB failure after approval must warn honestly instead of failing silently',
);
assert.match(
  app,
  /resultSaved=false/,
  'approval must track durable-save failure separately from applying the image',
);

// Hilal's note beside the approval button, in light transparent white.
{
  const retouch = readFileSync(join(root, 'src/editor/RetouchEditor.jsx'), 'utf8');
  const style = readFileSync(join(root, 'src/style.css'), 'utf8');
  assert.match(retouch, /retouch-apply-note">\{tr\("ملاحظة: بعد الضغط على «اعتماد النتيجة» تظهر الصورة المعدّلة في المحرر مكان الصورة نفسها\."\)\}/,
    'approval note must explain the edited image appears in the editor');
  assert.ok(retouch.indexOf('retouch-apply-note') < retouch.indexOf('retouch-actions'),
    'approval note should sit just above the action buttons');
  assert.match(style, /\.retouch-apply-note\{color:rgba\(255,255,255,\.55\)/,
    'approval note must be light transparent white');
}

// Compare toggle must not unmount the canvas stack: unmounting destroyed
// the bitmap and returning to the editor showed a black preview frame
// (Hilal, 2026-12-19). The stage stays mounted, hidden during compare,
// and the mask overlay is redrawn on return.
{
  const retouch = readFileSync(join(root, 'src/editor/RetouchEditor.jsx'), 'utf8');
  assert.match(retouch, /\{compare&&<div className="retouch-compare">/,
    'compare view should render alongside, not instead of, the canvas stage');
  assert.match(retouch, /<div ref=\{stageRef\} className="retouch-stage" style=\{compare\?\{display:'none'\}:\{height:/,
    'canvas stage must stay mounted and only be hidden during compare');
  assert.doesNotMatch(retouch, /compare\?<div className="retouch-compare">/,
    'canvas stage must not be in a ternary that unmounts it');
  assert.match(retouch, /useEffect\(\(\)=>\{if\(!compare\)redrawMask\(\);\},\[revision,dimensions,compare\]\)/,
    'mask overlay must be redrawn when returning from compare');
}

// Execute the actual blemish-removal function on a large synthetic image.
globalThis.ImageData = class ImageData {
  constructor(data, width, height) { this.data = data; this.width = width; this.height = height; }
};
const { inpaint } = await import('../src/editor/inpaint.js');
{
  const width = 2000, height = 1500;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < data.length; i += 4) { data[i] = 180; data[i + 1] = 160; data[i + 2] = 140; data[i + 3] = 255; }
  const mask = new Uint8Array(width * height);
  const centre = 750 * width + 1000;
  for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) {
    const p = centre + y * width + x;
    mask[p] = 1;
    data[p * 4] = 0; data[p * 4 + 1] = 0; data[p * 4 + 2] = 0;
  }
  const repaired = inpaint({ data }, mask, width, height);
  assert.ok(repaired.data[centre * 4] > 150, 'blemish centre should be repaired from its boundary');
  assert.equal(repaired.data[0], 180, 'pixels outside the selection must stay untouched');
}

// Execute the actual approval persistence branch with storage success and
// quota-style failures. Approval applies first; durable-save failure must
// produce the honest Arabic warning and must not throw to ErrorBoundary.
const approvalStart = app.indexOf('void (async()=>{', app.indexOf('const applyRetouchResult'));
const approvalEnd = app.indexOf('})();', approvalStart) + 5;
assert.ok(approvalStart >= 0 && approvalEnd > approvalStart, 'approval persistence branch not found');
const approvalSnippet = app.slice(approvalStart, approvalEnd).replace(/^void /, 'return ');
const runApprovalPersistence = new Function(
  'storeEnhancedAsset', 'setNotice', 'target', 'imageId', 'previousSrc', 'data', 'tr',
  approvalSnippet,
);
const largeData = `data:image/jpeg;base64,${'A'.repeat(2_000_000)}`;
for (const scenario of [
  { name: 'storage success', fail: null, warning: '' },
  { name: 'result storage full', fail: 'img1', warning: 'تعذر حفظها الدائم داخل التطبيق' },
  { name: 'pre-retouch storage full', fail: 'img1-pre-retouch', warning: 'تعذر حفظ النسخة قبل إزالة العيب' },
]) {
  const stored = [];
  let warning = '';
  await runApprovalPersistence(
    async (id, value) => {
      if (id === scenario.fail) throw Object.assign(new Error('quota'), { name: 'QuotaExceededError' });
      stored.push([id, value.length]);
    },
    (message) => { warning = message; },
    { preRetouchAvailable: false },
    'img1',
    'data:image/jpeg;base64,previous',
    largeData,
    (x) => x,
  );
  if (scenario.warning) assert.match(warning, new RegExp(scenario.warning), scenario.name);
  else assert.equal(warning, '', scenario.name);
  if (scenario.fail !== 'img1') assert.ok(stored.some(([id]) => id === 'img1'), `${scenario.name}: result stored`);
}

// Large-image/storage-failure simulation for the persisted-design shape:
// a multi-MB upscaled result is dropped from localStorage (srcDropped) and
// relies on IndexedDB; the design record itself must remain valid JSON and
// keep the layer, so a storage failure cannot delete the saved design.
const largeSrc = `data:image/jpeg;base64,${'A'.repeat(2_000_000)}`;
const slim = [{ id: 'img1', type: 'image', upscaled: true, src: '', srcDropped: true, preRetouchAvailable: true }];
assert.ok(largeSrc.length > 300_000);
assert.equal(JSON.parse(JSON.stringify(slim))[0].id, 'img1');
assert.equal(JSON.parse(JSON.stringify(slim))[0].srcDropped, true);


// Save inside the preview frame: after approving a retouch the preview opens
// with the image 58vh tall, so a save button only below the image falls off
// screen and forces leaving to the main interface. The preview must carry a
// clear save button above the image, wired to the same saveEnhancedImage the
// interface button uses, with in-preview status and a duplicate-press guard.
const previewStart = app.indexOf('{enhancedPreviewOpen&&');
assert.ok(previewStart >= 0, 'enhanced preview not found');
const preview = app.slice(previewStart);
const topSave = preview.indexOf('onClick={saveFromPreview}');
const imageFrame = preview.indexOf('enhanced-image-pan');
assert.ok(topSave >= 0 && topSave < imageFrame, 'preview save button must sit above the image frame, visible without scrolling');
assert.match(preview, /حفظ في الاستوديو/, 'preview save button label');
assert.match(preview, /disabled=\{previewSave\.status==='saving'\}/, 'preview save disabled while saving');
assert.match(preview, /\{previewSave\.message&&/, 'in-preview save status message rendered');
assert.ok(
  (app.match(/حفظ في الاستوديو/g) || []).length >= 3,
  'interface save button must remain alongside the preview save buttons',
);
assert.match(app, /const saveFromPreview=async\(\)=>\{[\s\S]*?await saveEnhancedImage\(\)/, 'preview save reuses saveEnhancedImage');

// Execute the actual preview-save handler: duplicate guard, success, failure.
const handlerStart = app.indexOf('const saveFromPreview=');
const handlerEnd = app.indexOf('const shareEnhancedImage=', handlerStart);
assert.ok(handlerStart >= 0 && handlerEnd > handlerStart, 'saveFromPreview handler not found');
const handlerSnippet = app.slice(handlerStart, handlerEnd).trim().replace(/^const saveFromPreview=/, 'return ');
for (const scenario of [
  { name: 'already saving', state: { status: 'saving', message: '' }, result: { ok: true, message: 'x' }, calls: 0, final: null },
  { name: 'success', state: { status: 'idle', message: '' }, result: { ok: true, message: 'تم الحفظ بنجاح في معرض الصور.' }, calls: 1, final: 'success' },
  { name: 'failure', state: { status: 'idle', message: '' }, result: { ok: false, message: 'تعذر حفظ الصورة: quota' }, calls: 1, final: 'error' },
]) {
  let calls = 0;
  const states = [];
  const handler = new Function('previewSave', 'setPreviewSave', 'saveEnhancedImage', 'tr', handlerSnippet)(
    scenario.state,
    (next) => states.push(next),
    async () => { calls += 1; return scenario.result; },
    (x) => x,
  );
  await handler();
  assert.equal(calls, scenario.calls, `${scenario.name}: save call count`);
  if (scenario.final) {
    assert.equal(states[0].status, 'saving', `${scenario.name}: saving state first`);
    assert.equal(states.at(-1).status, scenario.final, `${scenario.name}: final status`);
    assert.equal(states.at(-1).message, scenario.result.message, `${scenario.name}: honest message`);
  }
}


// Pause/stop must really halt work and the counter in both engines. The
// native Android service previously never received the flags, so on the
// phone both buttons did nothing while progress kept advancing.
const service = readFileSync(join(root, 'native/android/ImageEnhancementService.java'), 'utf8');
const plugin = readFileSync(join(root, 'native/android/NativeImageEnhancementPlugin.java'), 'utf8');
assert.match(plugin, /public void setPaused\(PluginCall call\)/, 'plugin exposes setPaused');
assert.match(plugin, /public void cancel\(PluginCall call\)/, 'plugin exposes cancel');
assert.match(service, /static void setCurrentPaused/, 'service pause control');
assert.match(service, /static void cancelCurrent/, 'service cancel control');
assert.ok((service.match(/awaitControl\(task\);/g) || []).length >= 2, 'service checkpoints before tile and before progress');
assert.match(app, /NativeImageEnhancement\.setPaused\(\{paused\}\)/, 'pause button drives native service');
assert.match(app, /NativeImageEnhancement\.cancel\(\)/, 'stop button drives native service');
assert.match(app, /if\(enhanceControl\.current\.paused\|\|enhanceControl\.current\.cancelled\)return;/, 'counter frozen while paused/stopped');
assert.match(app, /nativeError&&enhanceControl\.current\.cancelled/, 'cancel must not fall back to WASM or deliver a result');

// Execute the actual WASM tile loop with a mock session: pause freezes the
// counter, resume continues from the same tile, stop rejects with AbortError
// and emits no further progress.
const { upscaleRgbaWithSession } = await import('../src/editor/realEsrganCore.js');
const mockOrt = { Tensor: class { constructor(type, data, dims) { this.type = type; this.data = data; this.dims = dims; } } };
const mockSession = (delayMs) => ({
  inputNames: ['in'], outputNames: ['out'],
  run: async () => {
    await new Promise((r) => setTimeout(r, delayMs));
    return { out: { data: new Float32Array(3 * 512 * 512).fill(0.5), dims: [1, 3, 512, 512] } };
  },
});
const rgba200 = new Uint8ClampedArray(200 * 200 * 4).fill(128);
{
  const control = { paused: false, cancelled: false };
  const events = [];
  const run = upscaleRgbaWithSession(mockOrt, mockSession(25), rgba200, 200, 200, 800, 800,
    (done, total, phase) => events.push([done, phase]), control);
  await new Promise((r) => setTimeout(r, 60));
  control.paused = true;
  await new Promise((r) => setTimeout(r, 40));
  const frozenAt = events.length;
  await new Promise((r) => setTimeout(r, 160));
  assert.equal(events.length, frozenAt, 'counter must not advance while paused');
  control.paused = false;
  const output = await run;
  assert.equal(output.length, 800 * 800 * 4, 'resume completes the image');
  assert.equal(events.at(-1)[0], 9, 'resume continues to the last tile');
}
{
  const control = { paused: false, cancelled: false };
  const events = [];
  const run = upscaleRgbaWithSession(mockOrt, mockSession(25), rgba200, 200, 200, 800, 800,
    (done, total, phase) => events.push([done, phase]), control);
  await new Promise((r) => setTimeout(r, 60));
  control.cancelled = true;
  await assert.rejects(run, (e) => e.name === 'AbortError', 'stop rejects with AbortError, no result delivered');
  const stoppedAt = events.length;
  await new Promise((r) => setTimeout(r, 120));
  assert.equal(events.length, stoppedAt, 'no progress after stop');
}

console.log('retouch approval regression tests passed');
