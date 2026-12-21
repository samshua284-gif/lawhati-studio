// «حفظ المشروع» must land in Downloads: a Blob anchor download inside the
// WebView produces no file in the file manager. Native saves go through
// the PublicDownload plugin (MediaStore.Downloads); PNG/SVG share the path.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { blobToBase64, saveBlobToDownloads } from '../src/editor/downloadSave.js';

// Project JSON round-trips byte-for-byte through the native plugin call,
// and the saved file re-imports as the same design.
const project = {
  format: 'lawhati-project', version: 1,
  items: [{ id: 'img1', type: 'image', x: 10, y: 20, width: 300, height: 200, src: 'data:image/png;base64,AAAA' },
          { id: 'txt1', type: 'text', x: 5, y: 5, width: 200, height: 40, text: 'اسم المحل' }],
  print: { width: 300, height: 100, dpi: 300 },
  background: '#111111', primaryColor: '#c9a227',
};
const json = JSON.stringify(project, null, 2);
let pluginCall = null;
const plugin = {
  saveFile: async (opts) => {
    pluginCall = opts;
    return { uri: 'content://media/external/downloads/42', fileName: opts.fileName, relativePath: 'Download' };
  },
};
const saved = await saveBlobToDownloads({
  blob: new Blob([json], { type: 'application/json' }),
  name: 'lawhati-project.json', isNative: true, plugin,
  fallbackDownload: () => { throw new Error('fallback must not run on native'); },
});
assert.equal(saved.fileName, 'lawhati-project.json');
assert.equal(saved.relativePath, 'Download');
assert.equal(pluginCall.mimeType, 'application/json');
assert.equal(Buffer.from(pluginCall.base64, 'base64').toString('utf8'), json);
assert.deepEqual(JSON.parse(Buffer.from(pluginCall.base64, 'base64').toString('utf8')), project);

// Large payload (photo-sized) survives chunked base64 intact.
const big = new Uint8Array(900 * 1024).map((_, i) => i % 251);
const bigB64 = await blobToBase64(new Blob([big], { type: 'image/png' }));
assert.deepEqual(new Uint8Array(Buffer.from(bigB64, 'base64')), big);

// PNG and SVG go through the same native path with their mime types.
for (const [name, type, body] of [
  ['lawhati-standard.png', 'image/png', 'PNGDATA'],
  ['lawhati-print-300x100cm.svg', 'image/svg+xml', '<svg></svg>'],
]) {
  const r = await saveBlobToDownloads({
    blob: new Blob([body], { type }), name, isNative: true, plugin,
    fallbackDownload: () => { throw new Error('fallback must not run on native'); },
  });
  assert.equal(r.fileName, name);
  assert.equal(pluginCall.mimeType, type);
  assert.equal(Buffer.from(pluginCall.base64, 'base64').toString('utf8'), body);
}

// A native failure propagates (honest notice), never a silent fallback.
await assert.rejects(
  saveBlobToDownloads({
    blob: new Blob([json], { type: 'application/json' }),
    name: 'lawhati-project.json', isNative: true,
    plugin: { saveFile: async () => { throw new Error('تعذر إنشاء ملف في التنزيلات.'); } },
    fallbackDownload: () => {},
  }),
  /تعذر إنشاء ملف في التنزيلات/,
);
// A plugin reply without a uri is a failure, not a success.
await assert.rejects(
  saveBlobToDownloads({
    blob: new Blob([json], { type: 'application/json' }),
    name: 'lawhati-project.json', isNative: true,
    plugin: { saveFile: async () => ({}) },
    fallbackDownload: () => {},
  }),
);

// Web keeps the ordinary anchor download.
let fallbackName = null;
const web = await saveBlobToDownloads({
  blob: new Blob([json], { type: 'application/json' }),
  name: 'lawhati-project.json', isNative: false, plugin,
  fallbackDownload: (blob, name) => { fallbackName = name; },
});
assert.equal(fallbackName, 'lawhati-project.json');
assert.equal(web.fileName, 'lawhati-project.json');

// The native plugin really writes MediaStore.Downloads under the exact name,
// and App.jsx routes project/PNG/SVG through it with a Downloads notice.
const java = readFileSync(new URL('../native/android/PublicDownloadPlugin.java', import.meta.url), 'utf8');
assert.match(java, /MediaStore\.Downloads\.getContentUri/);
assert.match(java, /DIRECTORY_DOWNLOADS/);
assert.match(java, /@CapacitorPlugin\(name = "PublicDownload"\)/);
const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
assert.match(app, /registerPlugin\('PublicDownload'\)/);
assert.match(app, /saveToDownloads\(new Blob\(\[JSON\.stringify\(project,null,2\)\],\{type:'application\/json'\}\),projectFileName\(name,orientation\)\)/);
assert.match(app, /حُفظ ملف المشروع في التنزيلات باسم/);
assert.match(app, /saveToDownloads\(blob,'lawhati-'\+quality\+'\.png'\)/);
assert.match(app, /حُفظ PNG في التنزيلات باسم/);
assert.match(app, /حُفظ SVG في التنزيلات باسم/);
assert.doesNotMatch(app, /download\(new Blob\(\[JSON\.stringify\(project/);

console.log('project download: native Downloads save, PNG/SVG path, honest failure, web fallback — ok');

// 0.2.90: BOTH «حفظ المشروع» buttons (top of editor and under-editor
// quick-bar) open the same name dialog -> same native Downloads save.
// Hilal reported the under-editor button claimed success but no file
// appeared; the native side now verifies the stored file and returns
// the ACTUAL display name (Android renames duplicates to "name (1)").
assert.equal((app.match(/onClick=\{openSaveProject\}/g) || []).length >= 2, true,
  'top and under-editor save buttons share openSaveProject');
assert.match(app, /className="quick-bar"><button onClick=\{openSaveProject\}/,
  'under-editor quick-bar save uses openSaveProject');
assert.match(java, /MediaStore\.Downloads\.DISPLAY_NAME, MediaStore\.Downloads\.SIZE/,
  'native reads back actual name and size');
assert.match(java, /actualSize != bytes\.length/,
  'native rejects when stored size does not match written bytes');
assert.match(java, /result\.put\("fileName", actualName\)/,
  'native returns actual stored file name, not requested name');
// No export path claims Downloads success via a Blob anchor on native:
// every save/export goes through saveToDownloads and awaits it first.
for (const fn of ['exportProject', 'exportPng', 'exportSvg', 'exportPdf']) {
  assert.ok(app.includes(fn), fn + ' exists');
}
assert.ok(!/download\(new Blob/.test(app), 'no direct Blob anchor export remains');
console.log('project download 0.2.90: both save buttons same native path, actual-name verify — ok');
