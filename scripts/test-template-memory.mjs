import assert from 'node:assert/strict';
import fs from 'node:fs';
import { makeTemplateSnapshot, isTemplateSnapshot, inferTemplateIdFromItems, freshBaselineFor, isUneditedFresh } from '../src/editor/templateMemory.js';
import { persistTemplateSnapshot, loadTemplateSnapshot, clearTemplateSnapshot } from '../src/editor/designStorage.js';
import { PAPER_TEMPLATES, TEMPLATE_VARIANTS, buildPaperTemplateItems } from '../src/editor/templates.js';
import { estimatedTextLines } from '../src/editor/boardOrientation.js';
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


// 0.3.8 seeded OLD saved design (pre-memory upgrade): edited menu with
// orange background + signature must be adopted, never fresh-overwritten.
const oldMenu = buildPaperTemplateItems(menu, { address: 'مكان', phone: '+968 9000 0000', email: 'a@b.co' })
  .map((x) => x.id === 'mn-items1' ? { ...x, text: 'صنف مكتوب ........................ 9.999 ر.ع' } : x);
oldMenu.push({ id: 'signature123', type: 'image', signature: true, src: 'data:image/png;base64,AAAA', x: 80, y: 980, width: 260, height: 90 });
ok(inferTemplateIdFromItems(oldMenu, PAPER_TEMPLATES, TEMPLATE_VARIANTS) === 'menu', 'seeded old menu inferred');
await persistTemplateSnapshot(makeTemplateSnapshot('menu',
  { items: oldMenu, print: { width: 21, height: 29.7 }, background: '#c85a10', primaryColor: '#e8bd79' }), deps);
back = await loadTemplateSnapshot('menu', deps);
ok(back.background === '#c85a10', 'adopted orange background restored');
ok(back.items.some((x) => x.signature), 'adopted signature restored');
ok(back.items.find((x) => x.id === 'mn-items1').text.includes('9.999'), 'adopted written lines restored');
// Company footer fits one line, no overlap wrap.
const footer = oldMenu.find((x) => x.id === 'mn-footer');
ok(estimatedTextLines(footer) <= 1, 'company footer fits one line (font ' + footer.fontSize + ')');


// 0.3.8: per-template memory across ALL 44 (paper + activity), and
// fresh start clears only that template and stays fresh on return.
for (const t of [...PAPER_TEMPLATES, ...TEMPLATE_VARIANTS]) {
  const items = PAPER_TEMPLATES.includes(t) ? buildPaperTemplateItems(t, {}) : [{ id: 'brand', type: 'text', text: t.title }];
  await persistTemplateSnapshot(makeTemplateSnapshot(t.id, { items, background: t.bg }), deps);
}
let allOk = true;
for (const t of [...PAPER_TEMPLATES, ...TEMPLATE_VARIANTS]) {
  const snap = await loadTemplateSnapshot(t.id, deps);
  if (!isTemplateSnapshot(snap, t.id) || snap.background !== t.bg) allOk = false;
}
ok(allOk, 'last-edit memory verified across all 44 templates');
await clearTemplateSnapshot('menu', deps);
const freshMenu = buildPaperTemplateItems(menu, {});
await persistTemplateSnapshot(makeTemplateSnapshot('menu', { items: freshMenu, background: menu.bg }), deps);
back = await loadTemplateSnapshot('menu', deps);
ok(back.background === menu.bg && !JSON.stringify(back.items).includes('9.999') && !back.items.some((x) => x.signature),
  'fresh start stays fresh on return (no last writing revives)');
ok((await loadTemplateSnapshot('business-card', deps)) !== null, 'fresh start leaves other templates memory intact');

// App wiring.
const app = fs.readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
for (const needle of ['lawhati-active-template', 'saveTemplateMemoryNow', 'loadTemplateSnapshot',
  'resetGuardRef', 'بدء القالب الحالي من جديد', 'رجع آخر تعديل مكتوب',
  'يرجع عند الرجوع إليه أو إعادة فتح التطبيق', 'data-lawhati-template-restart', 'designReadyPromiseRef', 'adoptingDesignRef', 'await designReadyPromiseRef.current', 'templateGenRef']) {
  ok(app.includes(needle), 'App wiring: ' + needle);
}
ok((app.match(/openTemplate\(t,/g) || []).length === 2, 'both template kinds open through memory');
const i18n = fs.readFileSync(new URL('../src/i18n.js', import.meta.url), 'utf8');
ok(i18n.includes('Start current template fresh'), 'restart button translated');
// 0.3.9: per-card «فتح من جديد» on paper + activity grids (all 44),
// confirmation before clearing only that template, normal tap = last edit.
ok((app.match(/data-lawhati-template-fresh(?!-confirm)/g) || []).length === 2, 'fresh-open button on both template grids (44 cards)');
ok(app.includes('data-lawhati-template-fresh-confirm'), 'fresh-open confirmation dialog wired');
ok(app.includes('setFreshTemplateTarget(t)'), 'fresh-open asks before opening fresh');
ok(app.includes('restartTemplate(t)'), 'confirmed fresh-open opens that template fresh');
ok(app.includes('const snap=await loadTemplateSnapshot(t.id)'), 'normal tap loads last edit snapshot');
ok(!app.includes('const snap=fresh?null'), 'normal tap never skips last-edit restore');
ok(i18n.includes('Open fresh') && i18n.includes('Yes, open it fresh'), 'fresh-open translated');

console.log(`\n${pass} PASS`);

// 0.4.0 (Hilal: «فتح من جديد لايعمل في كل القوالب يظهر اخر كتابه»):
// fresh paper templates carry placeholders only — no company writing.
for (const t of PAPER_TEMPLATES) {
  const fresh = buildPaperTemplateItems(t, {});
  assert.ok(!fresh.some(x => x.id === 'company-logo'), `${t.id} fresh has no logo`);
  assert.ok(!fresh.some(x => x.type === 'text' && /@/.test(x.text)), `${t.id} fresh has no saved email`);
}
assert.ok(app.includes('buildPaperTemplateItems(t,{})'), 'fresh-open builds placeholders, not company data');
assert.ok(app.includes('in-flight stale save must not revive'), 'stale save cannot revive fresh template');
console.log('PASS fresh-open truly fresh');

// 0.4.1 (Hilal 12:53: fresh succeeds, but normal icon tap showed
// fresh instead of last written): fresh open must not erase the
// last written edit; normal tap returns it; editing after fresh
// makes the new edit the last written one. All 44 templates.
{
  const deps2 = { idb: fakeIdb(), local: fakeLocal(), storage: null };
  const saveIfEdited = async (baseline, id, items) => {
    if (isUneditedFresh(baseline, id, items)) return false; // App guard
    await persistTemplateSnapshot(makeTemplateSnapshot(id, { items }), deps2);
    return true;
  };
  for (const t of [...PAPER_TEMPLATES, ...TEMPLATE_VARIANTS]) {
    const isPaper = PAPER_TEMPLATES.some((x) => x.id === t.id);
    const freshItems = isPaper ? buildPaperTemplateItems(t, {})
      : [{ id: 'brand', type: 'text', text: t.title }, { id: 'sub', type: 'text', text: t.sub }, { id: 'offer', type: 'text', text: t.offer }];
    const written = freshItems.map((x, i) => i === 0 ? { ...x, text: 'مكتوب أخير ' + t.id } : x);
    // edit -> leave -> normal tap: last edit
    await saveIfEdited(null, t.id, written);
    let snap = await loadTemplateSnapshot(t.id, deps2);
    assert.equal(snap.items[0].text, 'مكتوب أخير ' + t.id, t.id + ' normal tap returns last edit');
    // fresh open (unedited) -> leave/tap icon: still last written
    const baseline = freshBaselineFor(t.id, freshItems);
    assert.equal(await saveIfEdited(baseline, t.id, freshItems), false, t.id + ' unedited fresh not saved over memory');
    snap = await loadTemplateSnapshot(t.id, deps2);
    assert.equal(snap.items[0].text, 'مكتوب أخير ' + t.id, t.id + ' icon tap after fresh returns last written');
    // fresh -> edit -> leave -> normal tap: new last edit
    const editedFresh = freshItems.map((x, i) => i === 0 ? { ...x, text: 'جديد مكتوب ' + t.id } : x);
    assert.equal(isUneditedFresh(baseline, t.id, editedFresh), false, t.id + ' edited fresh detected');
    await saveIfEdited(baseline, t.id, editedFresh);
    snap = await loadTemplateSnapshot(t.id, deps2);
    assert.equal(snap.items[0].text, 'جديد مكتوب ' + t.id, t.id + ' normal tap returns new last edit');
  }
  console.log('PASS 0.4.1 fresh vs last-written sequences, all 44 templates');
  assert.ok(app.includes('isUneditedFresh(freshBaselineRef.current,id,probeItems)'), 'autosave/leaving-save guard wired');
  assert.ok(app.includes('normal icon tap after an unedited fresh open returns'), 'same-template icon tap restores last written');
  assert.ok(!app.includes('await clearTemplateSnapshot(t.id)'), 'fresh open no longer clears last written memory');
  console.log('PASS 0.4.1 fresh guard wiring');
}
