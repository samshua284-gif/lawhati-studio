import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
const retouch = readFileSync(new URL('../src/editor/RetouchEditor.jsx', import.meta.url), 'utf8');

// Button square inside the blemish-removal UI, wired to the app restore.
assert.match(retouch, /onClick=\{restoreEnhanced\} disabled=\{busy\|\|!canRestoreEnhanced\}[^>]*>.*استعادة الصورة المحسّنة/,
  'retouch UI must carry the restore-enhanced button');
assert.match(retouch, /لا توجد صورة محسّنة محفوظة قبل إزالة عيب بعد/,
  'honest note when no enhanced image is saved');
assert.match(app, /canRestoreEnhanced=\{!!active\.upscaled\} onRestoreEnhanced=\{\(\)=>restorePreRetouchImage\(true\)\}/,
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
    'update', 'setNotice', 'setRetouchOpen', 'setEnhancedPreviewOpen', 'setSelected',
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
  assert.equal(result, true);
  assert.deepEqual(events.updates, [], 'design untouched when nothing was removed');
  assert.deepEqual(events.retouch, [], 'stays in retouch UI when nothing was removed');
  assert.match(events.notices[0], /لم تُعتمد إزالة عيب بعد/);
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
