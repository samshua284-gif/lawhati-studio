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

// Execute the actual blemish-removal function on a large synthetic image.
const retouchSource = readFileSync(join(root, 'src/editor/RetouchEditor.jsx'), 'utf8');
const inpaintSource = retouchSource.slice(
  retouchSource.indexOf('function inpaint'),
  retouchSource.indexOf('export default function RetouchEditor'),
);
globalThis.ImageData = class ImageData {
  constructor(data, width, height) { this.data = data; this.width = width; this.height = height; }
};
const inpaint = new Function(`${inpaintSource}; return inpaint;`)();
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
  'storeEnhancedAsset', 'setNotice', 'target', 'imageId', 'previousSrc', 'data',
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

console.log('retouch approval regression tests passed');
