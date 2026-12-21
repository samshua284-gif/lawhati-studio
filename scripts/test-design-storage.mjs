// 0.2.50 honest saving: a design with a >300KB photo and an enhanced
// photo must come back complete after leaving/reopening, the design
// already saved by 0.2.49 must migrate without loss, and a forced save
// failure must produce an Arabic warning, never silence.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  persistDesignHonest, loadInitialDesign, clearSavedDesign,
  storeEnhancedAsset, slimDesignForLocalBackup,
  DESIGN_SAVE_WARNING,
} from '../src/editor/designStorage.js';

// Minimal IndexedDB fake with real upgrade/transaction ordering.
function makeFakeIdb() {
  const databases = new Map();
  const api = { failPuts: false };
  api.open = (name, version) => {
    const request = {};
    queueMicrotask(() => {
      let record = databases.get(name);
      const isNew = !record;
      if (isNew) {
        record = { version: 0, stores: new Map() };
        databases.set(name, record);
      }
      const db = {
        objectStoreNames: { contains: (s) => record.stores.has(s) },
        createObjectStore: (s) => { record.stores.set(s, new Map()); },
        close: () => {},
        transaction: (storeName) => {
          const store = record.stores.get(storeName);
          if (!store) throw new Error('no store ' + storeName);
          const tx = {};
          const op = (fn) => {
            const req = {};
            queueMicrotask(() => {
              try {
                req.result = fn();
                req.onsuccess?.();
                queueMicrotask(() => tx.oncomplete?.());
              } catch (error) {
                tx.error = error;
                queueMicrotask(() => tx.onerror?.());
              }
            });
            return req;
          };
          tx.objectStore = () => ({
            put: (value, key) => op(() => {
              if (api.failPuts) {
                const e = new Error('quota'); e.name = 'QuotaExceededError'; throw e;
              }
              store.set(key, structuredClone(value));
            }),
            get: (key) => op(() => structuredClone(store.get(key))),
            delete: (key) => op(() => { store.delete(key); }),
            getAllKeys: () => op(() => [...store.keys()]),
            getAll: () => op(() => [...store.values()].map((v) => structuredClone(v))),
          });
          return tx;
        },
      };
      request.result = db;
      if (isNew || version > record.version) {
        record.version = version;
        request.onupgradeneeded?.();
      }
      request.onsuccess?.();
    });
    return request;
  };
  return api;
}

const makeLocal = () => {
  const map = new Map();
  return {
    map,
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
};

const bigPhoto = 'data:image/jpeg;base64,' + 'A'.repeat(400000); // >300KB
const enhanced = 'data:image/jpeg;base64,' + 'B'.repeat(900000);
const design = [
  { id: 'brand', type: 'text', text: 'اسم المحل', x: 180, y: 70, width: 540, height: 120 },
  { id: 'img1', type: 'image', src: bigPhoto, x: 10, y: 20, width: 280, height: 180 },
  {
    id: 'img2', type: 'image', src: enhanced, enhancedOriginalSrc: bigPhoto,
    upscaled: true, preRetouchAvailable: true, x: 300, y: 20, width: 280, height: 180,
  },
];

// 1) Save whole, leave, reopen: complete, byte for byte.
{
  const idb = makeFakeIdb();
  const local = makeLocal();
  let persistAsked = false;
  const storage = { persist: async () => { persistAsked = true; return true; } };
  const saved = await persistDesignHonest(design, { idb, local, storage });
  assert.equal(saved.ok, true, 'full save reports ok');
  assert.equal(persistAsked, true, 'storage.persist() requested');
  assert.equal(saved.backupDropped, true, 'local backup honestly reports dropped payloads');
  const slimLocal = JSON.parse(local.getItem('lawhati-design'));
  assert.equal(slimLocal[1].src, '', 'local backup is slim (as before)');
  // Reopen: first paint is the slim local copy, then the full design loads.
  const reopened = await loadInitialDesign(slimLocal, { idb, local, storage });
  assert.equal(reopened.source, 'indexeddb');
  assert.equal(reopened.items[1].src, bigPhoto, '>300KB photo survives exit/reopen');
  assert.equal(reopened.items[2].src, enhanced, 'enhanced photo survives exit/reopen');
  assert.equal(reopened.items[2].enhancedOriginalSrc, bigPhoto);
  assert.equal(reopened.warning, '');
  console.log('large+enhanced design survives exit/reopen complete');
}

// 2) Upgrade from 0.2.49: slim local design + enhanced asset in the old
//    store migrates whole; nothing Hilal already has is lost.
{
  const idb = makeFakeIdb();
  const local = makeLocal();
  await storeEnhancedAsset('img2', enhanced, { idb });
  await storeEnhancedAsset('img2-original', bigPhoto, { idb });
  const legacy = slimDesignForLocalBackup(design).json;
  local.setItem('lawhati-design', legacy);
  const migrated = await loadInitialDesign(JSON.parse(legacy), { idb, local });
  assert.equal(migrated.source, 'local-migrated');
  assert.equal(migrated.items[2].src, enhanced, 'enhanced photo restored on upgrade');
  assert.equal(migrated.items[1].src, '', 'photo already dropped by 0.2.49 cannot be invented');
  // 0.5.7, Hilal: delete that notice entirely — it showed on
  // every open. Missing old image now opens silently.
  assert.equal(migrated.warning, '', 'missing-image notice deleted: opens silently');
  // And from now on the migrated design is stored whole.
  const again = await loadInitialDesign(JSON.parse(legacy), { idb, local });
  assert.equal(again.source, 'indexeddb');
  assert.equal(again.items[2].src, enhanced);
  assert.equal(again.warning, '', 'no missing-image notice on reopen either');
  console.log('0.2.49 design migrates without further loss');
}

// 3) Forced save failure with a large photo: Arabic warning, no fake ok.
{
  const idb = makeFakeIdb();
  idb.failPuts = true;
  const local = makeLocal();
  const result = await persistDesignHonest(design, { idb, local });
  assert.equal(result.ok, false, 'failed full save is not claimed as success');
  assert.equal(result.warning, DESIGN_SAVE_WARNING);
  assert.match(result.warning, /تعذر حفظ التصميم كاملًا/);
  // A small design that fits the local backup completely still saves.
  const small = [{ id: 'brand', type: 'text', text: 'اسم المحل', x: 1, y: 2, width: 3, height: 4 }];
  const smallResult = await persistDesignHonest(small, { idb, local });
  assert.equal(smallResult.ok, true, 'complete local backup counts when nothing dropped');
  console.log('forced save failure warns in Arabic');
}

// 3b) Last full save failed, then exit: newer local edits survive the
//     reopen and dropped photos refill from the older complete design.
{
  const idb = makeFakeIdb();
  const local = makeLocal();
  await persistDesignHonest(design, { idb, local });
  idb.failPuts = true;
  const edited = design.map((x) => x.id === 'brand' ? { ...x, text: 'اسم جديد' } : x);
  const failed = await persistDesignHonest(edited, { idb, local });
  assert.equal(failed.ok, false);
  local.setItem('lawhati-design-saved-at', String(Date.now() + 5000));
  idb.failPuts = false;
  const reopened = await loadInitialDesign(JSON.parse(local.getItem('lawhati-design')), { idb, local });
  assert.equal(reopened.source, 'local-newer');
  assert.equal(reopened.items[0].text, 'اسم جديد', 'newer local edit kept');
  assert.equal(reopened.items[1].src, bigPhoto, 'photo refilled from complete design');
  assert.equal(reopened.items[2].src, enhanced);
  console.log('newer local edits survive a failed full save');
}

// 4) Clear (new design from the error screen) removes the saved design.
{
  const idb = makeFakeIdb();
  const local = makeLocal();
  await persistDesignHonest(design, { idb, local });
  await clearSavedDesign({ idb, local });
  assert.equal(local.getItem('lawhati-design'), null);
  const after = await loadInitialDesign([], { idb, local });
  assert.equal(after.source, 'local-migrated');
  assert.deepEqual(after.items, []);
  console.log('clear removes the saved design');
}

// 5) App wiring: guarded load, debounced save, persistent warning.
{
  const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
  assert.ok(!app.includes('persistDesign(items)'), 'old silent slim persist is gone');
  assert.ok(app.includes('designReadyRef'), 'no write before the saved design loads');
  assert.ok(app.includes('loadInitialDesign(initialItemsRef.current)'));
  assert.ok(app.includes('setNotice(result.warning||DESIGN_SAVE_WARNING,0)'), 'save warning stays until dismissed/fixed');
  assert.ok(app.includes("window.addEventListener('pagehide',flush)"), 'flush on exit');
  const main = readFileSync(new URL('../src/main.jsx', import.meta.url), 'utf8');
  assert.ok(main.includes('clearSavedDesign'), 'new-design clears IndexedDB too');
  console.log('app wiring checks pass');
}

console.log('test-design-storage: all pass');

// 0.5.7: the deleted notice string is absent from source + i18n.
{
  for (const f of ['../src/editor/designStorage.js', '../src/i18n.js', '../src/App.jsx']) {
    const src = readFileSync(new URL(f, import.meta.url), 'utf8');
    assert.ok(!src.includes('لم تكن محفوظة كاملة'), f + ': missing-image notice string absent');
    assert.ok(!src.includes('DESIGN_IMAGE_MISSING_WARNING'), f + ': warning constant gone');
  }
  console.log('missing-image notice deleted entirely (0.5.7)');
}
