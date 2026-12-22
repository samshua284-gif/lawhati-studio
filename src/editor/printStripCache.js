// 0.6.7 (Hilal's idea): cache rendered PDF print strips per size
// in memory, so saving the same unchanged design at the same size
// again is fast instead of re-drawing every strip. The key is a
// fingerprint of the whole design plus every print setting that
// can change a pixel (size, DPI, orientation, bleed, field and its
// saved settings, placement geometry, background). Any change to
// the design or the settings produces a different key, so stale
// strips can never be reused. The cache is bounded for weak
// phones: few entries, capped total JPEG bytes, oldest evicted
// first. In-memory only, fully offline; nothing is persisted.

export const PRINT_STRIP_CACHE_MAX_ENTRIES = 3;
export const PRINT_STRIP_CACHE_MAX_BYTES = 16 * 1024 * 1024;

// Streaming hash over a JSON-like value without building one huge
// string (image data URLs can be megabytes). Object keys are
// visited in sorted order so key order never changes the result;
// array order matters (layer order changes the picture).
function hashValue(value, state) {
  const mix = (n) => {
    state.h1 = Math.imul(state.h1 ^ n, 2654435761);
    state.h2 = Math.imul(state.h2 ^ n, 1597334677);
    state.h1 = (state.h1 << 13) | (state.h1 >>> 19);
    state.h2 = (state.h2 << 11) | (state.h2 >>> 21);
  };
  const hashString = (s) => {
    mix(0x73); // 's' type tag
    mix(s.length);
    for (let i = 0; i < s.length; i++) mix(s.charCodeAt(i));
  };
  const walk = (v) => {
    if (v === null || v === undefined) { mix(0x6e); return; }
    if (typeof v === 'string') { hashString(v); return; }
    if (typeof v === 'number') { hashString('n' + (Object.is(v, -0) ? '0' : String(v))); return; }
    if (typeof v === 'boolean') { mix(v ? 0x74 : 0x66); return; }
    if (Array.isArray(v)) {
      mix(0x5b); mix(v.length);
      for (const entry of v) walk(entry);
      mix(0x5d);
      return;
    }
    if (typeof v === 'object') {
      const keys = Object.keys(v).sort();
      mix(0x7b); mix(keys.length);
      for (const key of keys) { hashString(key); walk(v[key]); }
      mix(0x7d);
      return;
    }
    hashString(String(v));
  };
  walk(value);
  return state;
}

// Fingerprint for one PDF save: design items (every field, layer
// order included), canvas geometry, background/primary colour,
// the full print settings object (field kind, size, DPI, bleed,
// material/finish and per-field saved settings), orientation and
// the exact placement/plan geometry the strips are drawn with.
// JPEG quality is fixed in the renderer but keyed anyway so a
// future quality change can never reuse old strips.
export function printStripCacheKey({
  items, canvasWidth, canvasHeight, background, primaryColor,
  print, orientation, plan, placement, jpegQuality = 0.97,
} = {}) {
  const state = { h1: 0xdeadbeef, h2: 0x41c6ce57 };
  hashValue({
    // 0.7.10: key version bumped so strips rendered with the
    // tight Arabic line spacing (shadda overlap) are never reused.
    v: 39, // 0.7.39: classic frame/content expand with the board even when saved userMoved flags froze them; old strips never reused
    items: items || [],
    canvasWidth, canvasHeight, background, primaryColor,
    print: print || null, orientation: orientation || null,
    plan: plan ? {
      pixelWidth: plan.pixelWidth, pixelHeight: plan.pixelHeight,
      trimWidthCm: plan.trimWidthCm, trimHeightCm: plan.trimHeightCm,
      pageWidthCm: plan.pageWidthCm, pageHeightCm: plan.pageHeightCm,
      bleedMm: plan.bleedMm, effectiveDpi: plan.effectiveDpi,
      capped: !!plan.capped,
    } : null,
    placement: placement ? {
      scale: placement.scale,
      destX: placement.destX, destY: placement.destY,
      destWidth: placement.destWidth, destHeight: placement.destHeight,
      bleedPxX: placement.bleedPxX, bleedPxY: placement.bleedPxY,
      trimWidthPx: placement.trimWidthPx, trimHeightPx: placement.trimHeightPx,
      bounds: placement.bounds || null,
    } : null,
    jpegQuality,
  }, state);
  const part = (n) => (n >>> 0).toString(16).padStart(8, '0');
  return 'strips-' + part(state.h1) + part(state.h2)
    + '-' + (plan ? plan.pixelWidth + 'x' + plan.pixelHeight : 'noplan');
}

const stripBytes = (strips) =>
  strips.reduce((sum, s) => sum + (s?.jpegBytes?.length || s?.flateBytes?.length || 0), 0);

// Bounded LRU of rendered strip sets. get() returns shallow copies
// of the strip records (JPEG bytes shared, never mutated by the
// PDF builder) so callers clearing their array cannot corrupt the
// cache. A set larger than the byte cap is not stored at all.
export function createPrintStripCache({
  maxEntries = PRINT_STRIP_CACHE_MAX_ENTRIES,
  maxBytes = PRINT_STRIP_CACHE_MAX_BYTES,
} = {}) {
  const entries = new Map(); // key -> {strips, bytes}; oldest first
  let totalBytes = 0;
  const evict = () => {
    while (entries.size > maxEntries || totalBytes > maxBytes) {
      const oldest = entries.keys().next().value;
      if (oldest === undefined) break;
      totalBytes -= entries.get(oldest).bytes;
      entries.delete(oldest);
    }
  };
  return {
    get(key) {
      const hit = entries.get(key);
      if (!hit) return null;
      entries.delete(key); // refresh recency
      entries.set(key, hit);
      return hit.strips.map((s) => ({ jpegBytes: s.jpegBytes, flateBytes: s.flateBytes, y: s.y, height: s.height }));
    },
    set(key, strips) {
      if (!key || !Array.isArray(strips) || !strips.length) return false;
      const bytes = stripBytes(strips);
      if (bytes > maxBytes) return false;
      const previous = entries.get(key);
      if (previous) { totalBytes -= previous.bytes; entries.delete(key); }
      entries.set(key, {
        strips: strips.map((s) => ({ jpegBytes: s.jpegBytes, flateBytes: s.flateBytes, y: s.y, height: s.height })),
        bytes,
      });
      totalBytes += bytes;
      evict();
      return entries.has(key);
    },
    has(key) { return entries.has(key); },
    clear() { entries.clear(); totalBytes = 0; },
    stats() { return { entries: entries.size, bytes: totalBytes, maxEntries, maxBytes }; },
  };
}
