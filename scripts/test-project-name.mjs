// Naming each project (0.2.52): the name is written at save time,
// the file lands in Downloads under that name, the name travels
// inside the file, and opening shows it again in the app so the
// next save suggests the same name. Unnamed stays lawhati-project.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  cleanProjectName, projectFileName, projectNameFromFile, buildProjectPayload,
  baseProjectName, orientationLabel,
} from '../src/editor/projectName.js';
import { saveBlobToDownloads } from '../src/editor/downloadSave.js';

// Arabic name passes through as written.
assert.equal(cleanProjectName('لافتة محل النور'), 'لافتة محل النور');
assert.equal(projectFileName('لافتة محل النور', 'vertical'), 'لافتة محل النور - عمودي.json');
assert.equal(projectFileName('لافتة محل النور', 'horizontal'), 'لافتة محل النور - أفقي.json');
assert.equal(orientationLabel('vertical'), 'عمودي');
assert.equal(orientationLabel('horizontal'), 'أفقي');
// Only forbidden file-name characters are cleaned.
assert.equal(projectFileName('محل/النور: فرع*1?', 'horizontal'), 'محل-النور- فرع-1- - أفقي.json');
assert.equal(cleanProjectName('  اسم   بمسافات  '), 'اسم بمسافات');
// A typed .json suffix is not doubled.
assert.equal(projectFileName('مشروعي.json', 'vertical'), 'مشروعي - عمودي.json');
// Unnamed (or only forbidden characters) keeps the old default.
assert.equal(projectFileName('', 'horizontal'), 'lawhati-project - أفقي.json');
assert.equal(projectFileName('   ', 'vertical'), 'lawhati-project - عمودي.json');
assert.equal(projectFileName('///', 'horizontal'), 'lawhati-project - أفقي.json');
// A name already carrying the suffix never stacks it, and saving in
// the other orientation swaps it.
assert.equal(baseProjectName('لافتة محل النور - عمودي'), 'لافتة محل النور');
assert.equal(projectFileName('لافتة محل النور - عمودي', 'vertical'), 'لافتة محل النور - عمودي.json');
assert.equal(projectFileName('لافتة محل النور - عمودي', 'horizontal'), 'لافتة محل النور - أفقي.json');
assert.equal(cleanProjectName(undefined), '');

// Save with an Arabic name through the native Downloads path, then
// open the saved bytes back: the inner name is restored.
const payload = buildProjectPayload({
  name: 'لافتة محل النور', orientation: 'vertical',
  items: [{ id: 'txt1', type: 'text', x: 5, y: 5, width: 200, height: 40, text: 'اسم المحل' }],
  print: { width: 300, height: 100, dpi: 300 },
  background: '#111111', primaryColor: '#c9a227',
});
assert.equal(payload.name, 'لافتة محل النور');
assert.equal(payload.orientation, 'vertical');
let pluginCall = null;
const plugin = {
  saveFile: async (opts) => {
    pluginCall = opts;
    return { uri: 'content://media/external/downloads/7', fileName: opts.fileName, relativePath: 'Download' };
  },
};
const saved = await saveBlobToDownloads({
  blob: new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }),
  name: projectFileName(payload.name, payload.orientation), isNative: true, plugin,
  fallbackDownload: () => { throw new Error('fallback must not run on native'); },
});
assert.equal(saved.fileName, 'لافتة محل النور - عمودي.json');
const reopened = JSON.parse(Buffer.from(pluginCall.base64, 'base64').toString('utf8'));
assert.equal(projectNameFromFile(reopened.name, saved.fileName), 'لافتة محل النور');
// Re-saving the reopened project suggests the same file name, and
// the orientation shows after opening (payload + restored print).
assert.equal(reopened.orientation, 'vertical');
assert.equal(projectFileName(projectNameFromFile(reopened.name, saved.fileName), reopened.orientation), 'لافتة محل النور - عمودي.json');

// Old files without an inner name: a renamed copy keeps its name,
// the old default (and its duplicates) means unnamed.
assert.equal(projectNameFromFile(undefined, 'لافتة السوق.json'), 'لافتة السوق');
assert.equal(projectNameFromFile('', 'lawhati-project.json'), '');
assert.equal(projectNameFromFile(undefined, 'lawhati-project (1).json'), '');
assert.equal(projectNameFromFile(undefined, 'لافتة السوق - أفقي.json'), 'لافتة السوق');
assert.equal(projectNameFromFile(undefined, 'lawhati-project - عمودي.json'), '');
assert.equal(projectNameFromFile('اسم داخلي', 'اسم آخر.json'), 'اسم داخلي');

// The app wires it: save opens the Arabic name dialog prefilled with
// the current name, the heading shows the project name, and import
// restores it from the file.
const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
assert.match(app, /اسم المشروع/);
assert.match(app, /setSaveNameDraft\(projectName\);setSaveNameOpen\(true\)/);
assert.match(app, /const name=baseProjectName\(saveNameDraft\);const orientation=boardOrientation\(print\);const project=buildProjectPayload\(\{name,orientation,/);
assert.match(app, /setProjectName\(projectNameFromFile\(p\.name,f\.name\)\)/);
assert.match(app, /\{tr\(\"المشروع:\"\)\} \{projectName\|\|'lawhati-project'\} - \{tr\(orientationLabel\(boardOrientation\(print\)\)\)\}/);

// The native Downloads plugin must not strip Arabic (0.2.53): its
// sanitizer replaces only forbidden file-name characters, so the
// Arabic name Hilal typed reaches MediaStore literally instead of
// turning into underscores in the file manager.
const pluginJava = readFileSync(new URL('../native/android/PublicDownloadPlugin.java', import.meta.url), 'utf8');
assert.ok(!pluginJava.includes('[^A-Za-z0-9._-]'), 'plugin must not strip non-English letters');
const sanitizer = /replaceAll\("((?:[^"\\]|\\.)*)", "_"\)/.exec(pluginJava);
assert.ok(sanitizer, 'plugin sanitizer pattern found');
const jsPattern = new RegExp(sanitizer[1].replace('\\\\p{Cntrl}', '\\u0000-\\u001f\\u007f'), 'g');
assert.equal('لافتة محل النور - عمودي.json'.replace(jsPattern, '_'), 'لافتة محل النور - عمودي.json');
assert.equal('لافتة محل النور - أفقي.json'.replace(jsPattern, '_'), 'لافتة محل النور - أفقي.json');
assert.equal('محل/النور: فرع*1?.json'.replace(jsPattern, '_'), 'محل_النور_ فرع_1_.json');
assert.equal(pluginCall.fileName, 'لافتة محل النور - عمودي.json');

console.log('project name ok');

assert.equal(projectFileName('تصميم','vertical','banner'),'تصميم - بنرات - عمودي.json');
assert.equal(projectFileName('تصميم - بنرات - عمودي','horizontal','sign'),'تصميم - لافتات - أفقي.json');
console.log('PASS field in saved file name');

// 0.7.31, Hilal: «كلمة عمودي وافقي لم يتم ترجمتها» — the heading
// and save dialog show the orientation through tr() (Landscape /
// Vertical in English) in every field/template/orientation, while
// the saved file-name suffix stays Arabic as before.
assert.ok(app.includes('{tr(orientationLabel(boardOrientation(print)))}'), 'orientation shown translated');
assert.ok(!app.includes('- {orientationLabel(boardOrientation(print))}'), 'no raw Arabic orientation in heading');
assert.equal(projectFileName('تصميم','vertical','fabric'),'تصميم - أقمشة - عمودي.json');
assert.equal(projectFileName('تصميم','horizontal','fabric'),'تصميم - أقمشة - أفقي.json');
console.log('PASS 0.7.31 orientation word translated in UI, file suffix unchanged');
