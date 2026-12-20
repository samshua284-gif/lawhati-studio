// English interface (0.2.54): every Arabic interface string goes
// through tr() and has an English translation with no Arabic left in
// it; the language choice persists; user design texts are variables
// and never pass through tr(), so they stay exactly as written.
// The file-name orientation suffix stays Arabic until Hilal decides.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const parser = require('@babel/parser');
const traverse = require('@babel/traverse').default;
const AR = /[\u0600-\u06FF]/;

// Persistence + translation behaviour with a fake localStorage.
const store = new Map();
globalThis.localStorage = {
  getItem: k => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
};
const { STRINGS, getLang, setLang, tr } = await import('../src/i18n.js');
assert.equal(getLang(), 'ar');
assert.equal(tr('حفظ المشروع'), 'حفظ المشروع');
setLang('en');
assert.equal(store.get('lawhati-lang'), 'en');
assert.equal(getLang(), 'en');
assert.equal(tr('حفظ المشروع'), 'Save Project');
assert.equal(tr('إزالة العيوب والشوائب'), STRINGS['إزالة العيوب والشوائب']);
assert.ok(!AR.test(tr('إزالة العيوب والشوائب')));
// A stored Arabic finish value displays in English, and back again.
assert.equal(tr('حسب الخامة'), 'By Material');
setLang('ar');
assert.equal(tr('By Material'), 'حسب الخامة');
// Unknown strings (user design text) pass through untouched.
setLang('en');
assert.equal(tr('اسم محلي الخاص 123'), 'اسم محلي الخاص 123');
setLang('ar');

// Dictionary completeness: no Arabic left in any English value.
assert.ok(Object.keys(STRINGS).length >= 550, 'dictionary size');
for (const [ar, en] of Object.entries(STRINGS)) {
  assert.ok(!AR.test(en), `Arabic left in translation of ${ar}: ${en}`);
  assert.ok(en.trim().length > 0, `empty translation of ${ar}`);
}

// Every Arabic literal in the interface source is inside tr() with a
// dictionary entry; no Arabic JSX text remains. Allowlisted raw
// Arabic: the language button naming Arabic itself, and the
// project file-name orientation suffix in projectName.js.
const ALLOW = new Set(['العربية']);
function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap(e =>
    e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]);
}
let checked = 0;
for (const file of walk('src').filter(f => /\.jsx?$/.test(f) && !f.endsWith('i18n.js'))) {
  const ast = parser.parse(readFileSync(file, 'utf8'), { sourceType: 'module', plugins: ['jsx'] });
  traverse(ast, {
    StringLiteral(p) {
      if (!AR.test(p.node.value) || ALLOW.has(p.node.value)) return;
      if (file.endsWith('projectName.js')) return; // file-name suffix, Hilal decides
      const inTr = p.parent.type === 'CallExpression' && p.parent.callee.name === 'tr';
      assert.ok(inTr, `${file}:${p.node.loc.start.line} Arabic literal outside tr(): ${p.node.value}`);
      assert.ok(p.node.value in STRINGS, `${file}:${p.node.loc.start.line} missing translation: ${p.node.value}`);
      checked++;
    },
    JSXText(p) {
      assert.ok(!AR.test(p.node.value), `${file}:${p.node.loc.start.line} Arabic JSX text: ${p.node.value.trim()}`);
    },
  });
}
assert.ok(checked >= 550, `checked ${checked} interface strings`);

// Language switch + direction wiring is present.
const app = readFileSync('src/App.jsx', 'utf8');
assert.ok(app.includes('lang-btn') && app.includes("setLang(getLang()==='en'?'ar':'en')"));
const main = readFileSync('src/main.jsx', 'utf8');
assert.ok(main.includes('applyDocumentLang()'));
const i18n = readFileSync('src/i18n.js', 'utf8');
assert.ok(i18n.includes("dir=en?'ltr':'rtl'") && i18n.includes("'lawhati-lang'"));

console.log(`i18n ok: ${checked} interface strings translated, choice persists, dir switches`);
