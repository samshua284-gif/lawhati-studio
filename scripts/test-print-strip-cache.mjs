// 0.6.7 (Hilal's idea): rendered PDF strips cached in memory per
// size so a repeat save of the same unchanged design is fast.
// Proves hit/miss, invalidation on any design/settings change,
// bounded memory with oldest-first eviction, and that cached
// strips produce identical PDF geometry/output.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  createPrintStripCache, printStripCacheKey,
  PRINT_STRIP_CACHE_MAX_ENTRIES, PRINT_STRIP_CACHE_MAX_BYTES,
} from '../src/editor/printStripCache.js';
import { planPrintPdf, planPrintStrips, buildPrintPdf } from '../src/editor/printPdf.js';
import { planDesignPlacement, designContentBounds } from '../src/editor/printRender.js';

assert.equal(JSON.parse(readFileSync('package.json', 'utf8')).version, '0.7.38');

// His fabric case geometry: square 100x100, field template title.
const items = [
  { id: 'ft-fabric-modern-panel', type: 'shape', shapeKind: 'rectangle', x: 0, y: 0, width: 900, height: 144, fill: '#38bdf8' },
  { id: 't1', type: 'text', text: 'عنوان عريض', x: 90, y: 200, width: 720, height: 90, fontSize: 64, bold: true, align: 'center' },
  { id: 't2', type: 'text', text: 'سطر ثانٍ', x: 250, y: 330, width: 400, height: 50, fontSize: 32, align: 'center' },
];
const print = {
  kind: 'fabric', width: 100, height: 100, printSizeW: 100, printSizeH: 100,
  dpi: 150, bleed: false, bleedMm: 0, material: 'قماش', finish: 'عادي',
  fieldSettings: { fabric: { material: 'قماش', finish: 'عادي', dpi: 150, bleedMm: 0 } },
};
const plan = planPrintPdf({ widthCm: 100, heightCm: 100, bleedMm: 0 });
const boundsItems = items.map((x) => x.type === 'text' ? { ...x, measuredTextWidth: x.width * 1.1 } : x);
const placement = planDesignPlacement({
  canvasWidth: 900, canvasHeight: 900, plan,
  bounds: designContentBounds(boundsItems, 900, 900, { background: '#101827' }),
});
const baseArgs = {
  items, canvasWidth: 900, canvasHeight: 900, background: '#101827',
  primaryColor: '#e9b94f', print, orientation: 'vertical', plan, placement,
};
const key = printStripCacheKey(baseArgs);

// 0.7.0: key version bumped (v:4) so strips rendered with the
// overflowing offer pill are never reused.
assert.match(readFileSync(new URL('../src/editor/printStripCache.js', import.meta.url), 'utf8'),
  /v: 38,/, 'strip cache key version 38');

// Same design + same size/settings: identical key (cache hit).
assert.equal(printStripCacheKey(structuredClone(baseArgs)), key, 'unchanged design+size hits');
// Object key order never changes the fingerprint.
const reordered = { ...baseArgs, print: Object.fromEntries(Object.entries(print).reverse()) };
assert.equal(printStripCacheKey(reordered), key, 'key order irrelevant');

// Any design change invalidates: text edit, move, layer order, image bytes.
const changedText = structuredClone(baseArgs);
changedText.items[1].text = 'عنوان آخر';
assert.notEqual(printStripCacheKey(changedText), key, 'text change redraws');
const moved = structuredClone(baseArgs);
moved.items[1].x += 1;
assert.notEqual(printStripCacheKey(moved), key, 'move redraws');
const reorderedLayers = structuredClone(baseArgs);
reorderedLayers.items = [items[1], items[0], items[2]];
assert.notEqual(printStripCacheKey(reorderedLayers), key, 'layer order redraws');
const imageArgs = structuredClone(baseArgs);
imageArgs.items = [...items, { id: 'im', type: 'image', x: 0, y: 500, width: 200, height: 200, src: 'data:image/png;base64,AAAA' }];
const imageChanged = structuredClone(imageArgs);
imageChanged.items[3].src = 'data:image/png;base64,AAAB';
assert.notEqual(printStripCacheKey(imageChanged), printStripCacheKey(imageArgs), 'image change redraws');

// Any settings change invalidates: size, DPI, bleed, orientation,
// field, per-field saved settings, background, placement geometry.
for (const [label, mutate] of [
  ['size', (a) => { a.print = { ...print, width: 125, printSizeW: 125 }; }],
  ['dpi', (a) => { a.print = { ...print, dpi: 300 }; }],
  ['bleed', (a) => { a.print = { ...print, bleed: true, bleedMm: 3 }; }],
  ['orientation', (a) => { a.orientation = 'horizontal'; }],
  ['field', (a) => { a.print = { ...print, kind: 'banner' }; }],
  ['field settings', (a) => { a.print = structuredClone(print); a.print.fieldSettings.fabric.finish = 'لامع'; }],
  ['background', (a) => { a.background = '#000000'; }],
  ['canvas', (a) => { a.canvasWidth = 1350; }],
  ['placement', (a) => { a.placement = { ...placement, destX: placement.destX + 1 }; }],
  ['plan pixels', (a) => { a.plan = { ...plan, pixelWidth: plan.pixelWidth + 10 }; }],
]) {
  const args = structuredClone(baseArgs);
  mutate(args);
  assert.notEqual(printStripCacheKey(args), key, `${label} change redraws`);
}

// Cache hit returns the same strips; clearing the caller's array
// (as exportPdf does after building) cannot corrupt the cache.
const stripPlan = planPrintStrips(plan);
const fakeJpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 0xff, 0xd9]);
const rendered = stripPlan.map((s) => ({ jpegBytes: fakeJpeg, y: s.y, height: s.height }));
const cache = createPrintStripCache();
assert.equal(cache.get(key), null, 'first save is a miss');
assert.equal(cache.set(key, rendered), true, 'strips stored');
const hit = cache.get(key);
assert.deepEqual(hit.map((s) => [s.y, s.height]), rendered.map((s) => [s.y, s.height]), 'hit strips identical geometry');
assert.ok(hit.every((s, i) => s.jpegBytes === rendered[i].jpegBytes), 'hit reuses rendered bytes, no redraw');
hit.length = 0;
assert.equal(cache.get(key).length, rendered.length, 'caller clearing array keeps cache intact');

// Identical output: PDF built from cached strips equals PDF from
// freshly rendered strips byte for byte (same geometry/margins).
const pdfFresh = buildPrintPdf({ strips: rendered, plan, title: 'x' });
const pdfCached = buildPrintPdf({ strips: cache.get(key), plan, title: 'x' });
assert.deepEqual(Buffer.from(pdfCached), Buffer.from(pdfFresh), 'cached PDF identical to fresh PDF');

// Bounded memory: entry cap and byte cap evict oldest first;
// a single oversized set is never stored.
assert.ok(PRINT_STRIP_CACHE_MAX_ENTRIES <= 3, 'entry cap small for weak phones');
assert.ok(PRINT_STRIP_CACHE_MAX_BYTES <= 16 * 1024 * 1024, 'byte cap bounded');
const small = createPrintStripCache({ maxEntries: 2, maxBytes: 100 });
const mk = (n) => [{ jpegBytes: new Uint8Array(n), y: 0, height: 10 }];
small.set('a', mk(40)); small.set('b', mk(40));
assert.ok(small.get('a'), 'a present'); // refresh a; b is now oldest
small.set('c', mk(40));
assert.equal(small.get('b'), null, 'oldest evicted by entry cap');
assert.ok(small.get('a') && small.get('c'), 'recent entries kept');
small.set('d', mk(80)); // 40+40+80 > 100 bytes: evict until fits
assert.ok(small.stats().bytes <= 100, `bytes bounded ${small.stats().bytes}`);
assert.ok(small.get('d'), 'newest kept under byte cap');
assert.equal(small.set('huge', mk(101)), false, 'oversized set not stored');
assert.equal(small.get('huge'), null, 'oversized set absent');
small.clear();
assert.equal(small.stats().entries, 0, 'clear empties');

// Wiring: exportPdf consults the cache before drawing strips and
// stores only after a full successful render; geometry code and
// the 0.6.6 safe-margin placement are untouched.
const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
assert.ok(app.includes('const printStripCache=createPrintStripCache();'), 'cache created once');
assert.ok(app.includes('const cachedStrips=printStripCache.get(stripCacheKey);'), 'cache consulted before drawing');
assert.ok(app.includes('for(let i=0;!cachedStrips&&i<stripPlan.length;i++)'), 'hit skips strip drawing');
assert.ok(app.includes('if(!cachedStrips)printStripCache.set(stripCacheKey,strips);'), 'miss stores rendered strips');
assert.ok(app.indexOf('printStripCache.set') > app.indexOf('ترميز شريط'), 'store only after full render');
assert.ok(app.includes('bounds:designContentBounds(boundsItems,canvasWidth,canvasHeight,{background:bg})'), '0.6.6 placement unchanged');

console.log(`print strip cache ok: ${stripPlan.length} strips ${plan.pixelWidth}x${plan.pixelHeight}, hit reuses bytes, design/settings changes redraw, caps ${PRINT_STRIP_CACHE_MAX_ENTRIES} entries/${PRINT_STRIP_CACHE_MAX_BYTES / 1048576}MB, cached PDF identical`);
