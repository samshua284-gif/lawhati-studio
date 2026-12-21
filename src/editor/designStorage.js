import {tr} from '../i18n.js';
// Honest design persistence (0.2.50).
//
// Before this, the design lived in localStorage with every image over
// ~300KB silently dropped (src=''), so a large or enhanced photo could
// vanish after leaving the app with no warning at all. Now the full
// design — images included, however large — is stored in IndexedDB,
// localStorage keeps only a slim backup, and any save that cannot hold
// the whole design reports an Arabic warning instead of claiming success.

export const DESIGN_SAVE_WARNING =
  tr("تنبيه: تعذر حفظ التصميم كاملًا داخل التطبيق (قد تكون مساحة الهاتف ممتلئة). ") +
  tr("صدّر التصميم أو احفظ صوره في الاستوديو قبل إغلاق التطبيق حتى لا يضيع عملك.");

export const DESIGN_IMAGE_MISSING_WARNING =
  tr("تنبيه: صورة في تصميمك المحفوظ لم تكن محفوظة كاملة من قبل فلم تعد موجودة. ") +
  tr("أعد إضافة الصورة، وسيُحفظ التصميم كاملًا من الآن.");

const DB_NAME = 'lawhati-enhanced-assets';
const DB_VERSION = 2; // v1 had only 'images'; v2 adds the full 'design'
const DESIGN_KEY = 'current';

const defaultIdb = () =>
  typeof indexedDB !== 'undefined' ? indexedDB : null;
const defaultLocal = () =>
  typeof localStorage !== 'undefined' ? localStorage : null;
const defaultStorage = () =>
  typeof navigator !== 'undefined' ? navigator.storage : null;

export function openLawhatiDb(idb = defaultIdb()) {
  return new Promise((resolve, reject) => {
    if (!idb) {
      reject(new Error('Persistent storage is unavailable'));
      return;
    }
    const request = idb.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('images')) db.createObjectStore('images');
      if (!db.objectStoreNames.contains('design')) db.createObjectStore('design');
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error || new Error('Could not open storage'));
    request.onblocked = () =>
      reject(new Error('Storage upgrade blocked by another open copy'));
  });
}

const txDone = (db, store, mode, run) =>
  new Promise((resolve, reject) => {
    let result;
    const tx = db.transaction(store, mode);
    const request = run(tx.objectStore(store));
    if (request) request.onsuccess = () => { result = request.result; };
    tx.oncomplete = () => resolve(result);
    tx.onerror = () => reject(tx.error || new Error('Storage transaction failed'));
    tx.onabort = () => reject(tx.error || new Error('Storage transaction aborted'));
  });

const withDb = async (deps, fn) => {
  const db = await openLawhatiDb(deps?.idb ?? defaultIdb());
  try {
    return await fn(db);
  } finally {
    db.close();
  }
};

export const storeEnhancedAsset = (id, data, deps) =>
  withDb(deps, (db) => txDone(db, 'images', 'readwrite', (s) => s.put(data, id)));

export const getEnhancedAsset = async (id, deps) => {
  const value = await withDb(deps, (db) =>
    txDone(db, 'images', 'readonly', (s) => s.get(id)));
  return value || null;
};

export const restoreEnhancedAssets = (deps) =>
  withDb(deps, (db) =>
    new Promise((resolve, reject) => {
      const tx = db.transaction('images', 'readonly');
      const store = tx.objectStore('images');
      const keys = store.getAllKeys();
      const values = store.getAll();
      tx.oncomplete = () =>
        resolve(keys.result.map((key, i) => [key, values.result[i]]));
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error('Storage read aborted'));
    }));

// Ask the browser/WebView not to evict our storage under pressure.
// Best effort only: a refusal is not a save failure by itself.
export async function requestPersistentStorage(storage = defaultStorage()) {
  try {
    if (storage?.persist) return await storage.persist();
  } catch { /* best effort */ }
  return false;
}

// Slim copy for the localStorage backup only. Reports whether anything
// had to be dropped, so a backup-only save is never called complete.
export function slimDesignForLocalBackup(items) {
  let dropped = false;
  const slim = items.map((x) => {
    if (x.type !== 'image') return x;
    const y = { ...x };
    if (typeof y.src === 'string' && y.src.length > 300000) {
      y.src = ''; y.srcDropped = true; dropped = true;
    }
    if (typeof y.enhancedOriginalSrc === 'string' && y.enhancedOriginalSrc.length > 300000) {
      y.enhancedOriginalSrc = ''; y.enhancedOriginalSrcDropped = true; dropped = true;
    }
    if (typeof y.originalSrc === 'string' && y.originalSrc.length > 300000) {
      delete y.originalSrc; dropped = true;
    }
    return y;
  });
  let json = JSON.stringify(slim);
  if (json.length > 3500000) {
    dropped = true;
    json = JSON.stringify(slim.map((x) =>
      x.type === 'image' && typeof x.src === 'string' && x.src.length > 60000
        ? { ...x, src: '', srcDropped: true }
        : x));
  }
  return { json, dropped };
}

const writeLocalBackup = (items, deps) => {
  const local = deps?.local ?? defaultLocal();
  if (!local) return { ok: false, dropped: true };
  const { json, dropped } = slimDesignForLocalBackup(items);
  try {
    local.setItem('lawhati-design', json);
    try { local.setItem('lawhati-design-saved-at', String(Date.now())); } catch { /* stamp is a bonus */ }
    return { ok: true, dropped };
  } catch {
    return { ok: false, dropped: true };
  }
};

// Save the whole design. Resolves {ok:true} only when the complete
// design (every image, any size) is durably stored; otherwise
// {ok:false, warning} with an Arabic warning for the user.
export async function persistDesignHonest(items, deps = {}) {
  const backup = writeLocalBackup(items, deps);
  try {
    await requestPersistentStorage(deps.storage ?? defaultStorage());
    await withDb(deps, (db) =>
      txDone(db, 'design', 'readwrite', (s) =>
        s.put({ version: 1, savedAt: Date.now(), items }, DESIGN_KEY)));
    return { ok: true, backupDropped: backup.dropped };
  } catch (error) {
    // IndexedDB failed. The local backup counts as a complete save only
    // when nothing had to be dropped from it.
    if (backup.ok && !backup.dropped) return { ok: true, backupOnly: true };
    return { ok: false, warning: DESIGN_SAVE_WARNING, error };
  }
}

export async function loadSavedDesign(deps = {}) {
  const record = await withDb(deps, (db) =>
    txDone(db, 'design', 'readonly', (s) => s.get(DESIGN_KEY)));
  if (record && Array.isArray(record.items)) return record;
  return null;
}

export async function clearSavedDesign(deps = {}) {
  const local = deps.local ?? defaultLocal();
  try { local?.removeItem('lawhati-design'); local?.removeItem('lawhati-design-saved-at'); } catch { /* ignore */ }
  await withDb(deps, (db) =>
    txDone(db, 'design', 'readwrite', (s) => s.delete(DESIGN_KEY)));
}

// Fill any dropped image payloads from the enhanced-assets store
// (the pre-0.2.50 layout) and flag pre-retouch copies that exist.
export function mergeEnhancedAssets(items, entries) {
  const saved = new Map(entries || []);
  let changed = false;
  const merged = items.map((item) => {
    if (item.type !== 'image') return item;
    const data = saved.get(item.id);
    const original = saved.get(item.id + '-original');
    const preRetouch = saved.get(item.id + '-pre-retouch');
    let next = item;
    if (data && (!item.src || item.srcDropped)) {
      next = { ...next, src: data, srcDropped: false }; changed = true;
    }
    if (original && (!item.enhancedOriginalSrc || item.enhancedOriginalSrcDropped)) {
      next = { ...next, enhancedOriginalSrc: original, enhancedOriginalSrcDropped: false };
      changed = true;
    }
    if (preRetouch && preRetouch !== next.src && !next.preRetouchAvailable) {
      next = { ...next, preRetouchAvailable: true }; changed = true;
    }
    return next;
  });
  return { items: merged, changed };
}

const hasMissingImage = (items) =>
  items.some((x) => x.type === 'image' && (x.srcDropped || !x.src) && !x.locationQr);

// First load after upgrade: prefer the full IndexedDB design; if there
// is none yet, migrate the current localStorage design (merged with the
// enhanced assets, exactly as 0.2.49 restored them) into IndexedDB so
// the design Hilal already has is never lost in the upgrade.
export async function loadInitialDesign(localItems, deps = {}) {
  let entries = [];
  try {
    entries = await restoreEnhancedAssets(deps);
  } catch { /* assets are a bonus; the design itself is below */ }
  let record = null;
  let loadError = null;
  try {
    record = await loadSavedDesign(deps);
  } catch (error) {
    loadError = error;
  }
  if (record) {
    // If the last full save failed (warning was shown) the slim local
    // backup can be newer than IndexedDB: keep its edits and refill
    // the dropped photos from the older complete design.
    const local = deps.local ?? defaultLocal();
    const localSavedAt = Number(local?.getItem?.('lawhati-design-saved-at')) || 0;
    if (localSavedAt > (record.savedAt || 0) + 1000) {
      const refill = record.items
        .filter((x) => x.type === 'image')
        .flatMap((x) => [[x.id, x.src], [x.id + '-original', x.enhancedOriginalSrc]]);
      const { items } = mergeEnhancedAssets(localItems, [...refill, ...entries]);
      const result = await persistDesignHonest(items, deps);
      return {
        items,
        source: 'local-newer',
        warning: !result.ok
          ? result.warning
          : hasMissingImage(items)
            ? DESIGN_IMAGE_MISSING_WARNING
            : '',
        error: result.error || null,
      };
    }
    const { items } = mergeEnhancedAssets(record.items, entries);
    return {
      items,
      source: 'indexeddb',
      warning: hasMissingImage(items) ? DESIGN_IMAGE_MISSING_WARNING : '',
    };
  }
  const { items } = mergeEnhancedAssets(localItems, entries);
  const result = await persistDesignHonest(items, deps);
  return {
    items,
    source: 'local-migrated',
    warning: !result.ok
      ? result.warning
      : hasMissingImage(items)
        ? DESIGN_IMAGE_MISSING_WARNING
        : '',
    error: loadError || result.error || null,
  };
}

// Per-template last-edit snapshots (0.3.7) live in the same IndexedDB
// 'design' store under template:<id> keys, so no DB migration and the
// full elements (images included) persist offline across restarts.
// A slim localStorage copy is a fallback only; IndexedDB is primary.
const templateKey = (id) => 'template:' + id;
const TEMPLATE_LOCAL_KEY = 'lawhati-template-memory';

const readLocalTemplateMap = (deps) => {
  try {
    const raw = (deps?.local ?? defaultLocal())?.getItem(TEMPLATE_LOCAL_KEY);
    const map = raw ? JSON.parse(raw) : {};
    return map && typeof map === 'object' ? map : {};
  } catch { return {}; }
};

export async function persistTemplateSnapshot(snapshot, deps = {}) {
  if (!snapshot?.templateId) return { ok: false };
  // Slim local fallback (large image payloads dropped, like the
  // design backup); failure here never blocks the IndexedDB save.
  try {
    const local = deps.local ?? defaultLocal();
    if (local) {
      const map = readLocalTemplateMap(deps);
      const slimItems = JSON.parse(slimDesignForLocalBackup(snapshot.items || []).json);
      map[snapshot.templateId] = { ...snapshot, items: slimItems };
      local.setItem(TEMPLATE_LOCAL_KEY, JSON.stringify(map));
    }
  } catch { /* fallback only */ }
  try {
    await requestPersistentStorage(deps.storage ?? defaultStorage());
    await withDb(deps, (db) =>
      txDone(db, 'design', 'readwrite', (s) => s.put(snapshot, templateKey(snapshot.templateId))));
    return { ok: true };
  } catch (error) {
    return { ok: false, error };
  }
}

export async function loadTemplateSnapshot(templateId, deps = {}) {
  try {
    const record = await withDb(deps, (db) =>
      txDone(db, 'design', 'readonly', (s) => s.get(templateKey(templateId))));
    if (record && Array.isArray(record.items)) return record;
  } catch { /* fall through to the slim local copy */ }
  const local = readLocalTemplateMap(deps)[templateId];
  return local && Array.isArray(local.items) ? local : null;
}

export async function clearTemplateSnapshot(templateId, deps = {}) {
  try {
    const local = deps.local ?? defaultLocal();
    if (local) {
      const map = readLocalTemplateMap(deps);
      delete map[templateId];
      local.setItem(TEMPLATE_LOCAL_KEY, JSON.stringify(map));
    }
  } catch { /* ignore */ }
  try {
    await withDb(deps, (db) =>
      txDone(db, 'design', 'readwrite', (s) => s.delete(templateKey(templateId))));
  } catch { /* already gone locally */ }
}
