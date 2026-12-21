import assert from 'node:assert/strict';
import fs from 'node:fs';
import { makeTemplateSnapshot, isTemplateSnapshot, inferTemplateIdFromItems } from '../src/editor/templateMemory.js';
import { persistTemplateSnapshot, loadTemplateSnapshot, clearTemplateSnapshot } from '../src/editor/designStorage.js';
import { PAPER_TEMPLATES, TEMPLATE_VARIANTS, buildPaperTemplateItems } from '../src/editor/templates.js';
import { resetSelectedText } from '../src/editor/textReset.js';

let pass = 0;
const ok = (c, m) => { assert.ok(c, m); pass++; console.log('PASS', m); };

// Minimal IndexedDB fake (same shape as test-design-storage).
function fakeIdb() {
  const stores = { images: new Map(), design: new Map() };
  return {
    stores,
    open() {
      const req = {};
      queueMicrotask(() => {
        req.result = {
          objectStoreNames: { contains: (n) => n in stores },
          createObjectStore: (n) => { stores[n] = new Map(); },
          transaction: (store) => {
            const tx = {};
            tx.objectStore = () => ({
              put: (v, k) => { const r = {}; queueMicrotask(() => { stores[store].set(k, v); r.result = k; r.onsuccess?.(); tx.oncomplete?.(); }); return r; },
              get: (k) => { const r = {}; queueMicrotask(() => { r.result = stores[store].get(k); r.onsuccess?.(); tx.oncomplete?.(); }); return r; },
              delete: (k) => { const r = {}; queueMicrotask(() => { stores[store].delete(k); r.onsuccess?.(); tx.oncomplete?.(); }); return r; },
              getAllKeys: () => { const r = {}; queueMicrotask(() => { r.result = [...stores[store].keys()]; r.onsuccess?.(); }); return r; },
              getAll: () => { const r = {}; queueMicrotask(() => { r.result = [...stores[store].values()]; r.onsuccess?.(); }); return r; },
            });
            return tx;
          },
          close() {},
        };
        req.onsuccess?.();
      });
      return req;
    },
  };
}
const fakeLocal = () => {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), map: m };
};

const menu = PAPER_TEMPLATES.find((t) => t.id === 'menu');
const card = PAPER_TEMPLATES.find((t) => t.id === 'business-card');
ok(PAPER_TEMPLATES.length + TEMPLATE_VARIANTS.length === 44, '44 templates total');

// Hilal writes his prices into the menu.
let menuItems = buildPaperTemplateItems(menu, {});
menuItems = menuItems.map((x) => x.id === 'mn-items2'
  ? { ...x, text: 'طبق مكتوب .......................... 7.777 ر.ع' } : x);
const idb = fakeIdb(); const local = fakeLocal();
const deps = { idb, local, storage: null };

// Leave menu -> memory saved; edit business card; return -> prices intact.
await persistTemplateSnapshot(makeTemplateSnapshot('menu',
  { items: menuItems, print: { width: 21, height: 29.7 }, background: '#123456', primaryColor: '#e8bd79', selected: 'mn-items2' }), deps);
let cardItems = buildPaperTemplateItems(card, {}).map((x) =>
  x.id === 'pc-brand' ? { ...x, text: 'شركة مكتوبة' } : x);
await persistTemplateSnapshot(makeTemplateSnapshot('business-card',
  { items: cardItems, print: { width: 9, height: 5 }, background: '#f5f0e6' }), deps);

let back = await loadTemplateSnapshot('menu', deps);
ok(isTemplateSnapshot(back, 'menu'), 'menu snapshot loads');
ok(back.items.find((x) => x.id === 'mn-items2').text.includes('7.777'), 'menu written prices intact after switch away/back');
ok(back.background === '#123456' && back.print.width === 21, 'menu background/print remembered');
back = await loadTemplateSnapshot('business-card', deps);
ok(back.items.find((x) => x.id === 'pc-brand').text === 'شركة مكتوبة', 'business card edit remembered separately');

// Restart: a fresh load from the same stores (app closure) returns it.
back = await loadTemplateSnapshot('menu', deps);
ok(back.items.find((x) => x.id === 'mn-items2').text.includes('7.777'), 'written prices survive app restart reload');

// Reset shows template words now, but memory keeps the written version.
const written = back.items.find((x) => x.id === 'mn-items2');
const r = resetSelectedText(written, { primaryColor: '#e8bd79', company: {}, boardHeight: 1273, boardWidth: 900 });
ok(r.action === 'reset' && !r.patch.text.includes('7.777'), 'reset shows template words now');
// Guarded save: snapshot items stay written, guard records the reset id.
const guarded = { ...makeTemplateSnapshot('menu',
  { items: back.items, print: back.print, background: back.background }), resetGuardIds: ['mn-items2'] };
await persistTemplateSnapshot(guarded, deps);
back = await loadTemplateSnapshot('menu', deps);
ok(back.items.find((x) => x.id === 'mn-items2').text.includes('7.777'), 'reset -> switch away/back: written prices return');
ok((back.resetGuardIds || []).includes('mn-items2'), 'reset guard persisted for app-closure restore');

// Fresh start clears only that template.
await clearTemplateSnapshot('menu', deps);
ok(await loadTemplateSnapshot('menu', deps) === null, 'fresh start clears menu memory');
ok((await loadTemplateSnapshot('business-card', deps)) !== null, 'other template memory untouched');

// Upgrade adoption: existing edited menu design is recognised.
ok(inferTemplateIdFromItems(menuItems, PAPER_TEMPLATES, TEMPLATE_VARIANTS) === 'menu', 'existing menu design inferred as menu');
ok(inferTemplateIdFromItems(cardItems, PAPER_TEMPLATES, TEMPLATE_VARIANTS) === 'business-card', 'existing card design inferred as business-card');
ok(inferTemplateIdFromItems([], PAPER_TEMPLATES, TEMPLATE_VARIANTS) === null, 'blank design infers nothing');

// App wiring.
const app = fs.readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
for (const needle of ['lawhati-active-template', 'saveTemplateMemoryNow', 'loadTemplateSnapshot',
  'resetGuardRef', 'بدء القالب الحالي من جديد', 'رجع آخر تعديل مكتوب',
  'يرجع عند الرجوع إليه أو إعادة فتح التطبيق', 'data-lawhati-template-restart']) {
  ok(app.includes(needle), 'App wiring: ' + needle);
}
ok((app.match(/openTemplate\(t,/g) || []).length === 2, 'both template kinds open through memory');
const i18n = fs.readFileSync(new URL('../src/i18n.js', import.meta.url), 'utf8');
ok(i18n.includes('Start current template fresh'), 'restart button translated');

console.log(`\n${pass} PASS`);
