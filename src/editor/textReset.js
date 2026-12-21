// 0.2.96, Hilal: «اعادة الضبط لاتعمل» — the reset under the text
// box only cleared effects/spacing (already default), so pressing it
// changed nothing visible; a stray «نص جديد» element sat under the
// company name; the font-size slider showed 8 with its thumb at the
// far end. This reset restores the text's own original style
// (template/default font size, family, alignment, colour, spacing,
// effects) keeping its words and position, and removes stray
// placeholder elements left by cleared company fields.
import { PAPER_TEMPLATES, stampTextDefaults } from './templates.js';
import { clampTextSize } from './textSize.js';
import { estimatedTextLines } from './boardOrientation.js';
import { STRINGS } from '../i18n.js';

const STYLE_KEYS = ['fontSize', 'fontFamily', 'align', 'fill', 'bold', 'lineHeight'];
const BASE_KEYS = ['text', ...STYLE_KEYS, 'x', 'y', 'width'];
const GEOMETRY_KEYS = ['x', 'y', 'width'];

// 0.3.1, Hilal: «بعد اعادة ضبط الهاتف» — reset made the phone
// text giant (font 271 covering the card). A stamped baseline can
// carry a size scaled up by later board/orientation transforms, so
// reset now caps it: never above the template library's own size
// for a known element, and never larger than fits its box width
// (one line per written line) or half the board height.
// Existing huge text is repaired by the same reset.
export function fitResetFontSize(item, base, boardHeight) {
  let font = clampTextSize(base.fontSize);
  const rawWidth = Number(item?.width) || 340;
  const width = Math.max(40, rawWidth > 950 && Number(base.width) > 0 ? Number(base.width) : Math.min(rawWidth, 950));
  const written = Math.max(1, String(base.text ?? item?.text ?? '').split(/\r?\n/).length);
  let guard = 0;
  while (font > 8 && guard++ < 60
      && estimatedTextLines({ text: base.text ?? item?.text, width, fontSize: font }) > written)
    font = Math.max(8, Math.floor(font * 0.92));
  const bh = Number(boardHeight) > 0 ? Number(boardHeight) : 500;
  const heightCap = Math.max(8, Math.floor(bh / 2 / Math.max(1, written) / (Number(base.lineHeight) || 1.2)));
  return Math.min(font, heightCap);
}
function libraryFontCeiling(item) {
  for (const t of PAPER_TEMPLATES) {
    const f = t.items.find(x => x.id === item.id && x.type === 'text');
    if (f) return Number(f.fontSize) || null;
  }
  return { brand: 92, sub: 32, offer: 23 }[item.id] || null;
}
export function textBaselineOf(item, primaryColor, boardHeight) {
  const base = {
    fontSize: 42, fontFamily: 'Tahoma', align: 'center',
    fill: primaryColor || '#e9b94f', bold: true, lineHeight: 1.2,
  };
  if (!item || item.type !== 'text') return base;
  if (item.textDefaults && typeof item.textDefaults === 'object') {
    for (const k of BASE_KEYS)
      if (item.textDefaults[k] !== undefined) base[k] = item.textDefaults[k];
    // 0.3.6, Hilal chose reset semantics explicitly:
    // «ترجع كلمات القالب الأصلية وتمسح أسعاري» — known template
    // text ALWAYS resets to the library's original words, even
    // when his edit carries digits (prices/phone/date). This
    // overrides the earlier digit-preservation rule.
    // Company-derived texts keep their stamped baseline words
    // (company values + bidi isolates as applied); every other
    // template text takes the library words, which also repairs
    // a baseline polluted by the old digit-preservation reset.
    const COMPANY_TEXT_IDS = new Set(['pc-brand','pc-contact','pc-web',
      'lh-brand','lh-sub','inv-company','lb-brand','lb-footer','mn-footer']);
    for (const t of PAPER_TEMPLATES) {
      const f = t.items.find(x => x.id === item.id && x.type === 'text');
      if (f && !COMPANY_TEXT_IDS.has(item.id)) base.text = f.text;
      // 0.3.3: designs stamped before geometry joined the baseline
      // take the library box for a known template text.
      if (f) for (const k of GEOMETRY_KEYS)
        if (base[k] === undefined && f[k] !== undefined) base[k] = f[k];
    }
    const ceil = libraryFontCeiling(item);
    if (ceil) base.fontSize = Math.min(Number(base.fontSize) || ceil, ceil);
    return { ...base, fontSize: fitResetFontSize(item, base, boardHeight) };
  }
  // Existing designs (pre-0.2.96) carry no stamped baseline: derive
  // it from the template library by element id.
  for (const t of PAPER_TEMPLATES) {
    const found = t.items.find(x => x.id === item.id && x.type === 'text');
    if (found) {
      for (const k of BASE_KEYS)
        if (found[k] !== undefined) base[k] = found[k];
      if (found.fontFamily === undefined) base.fontFamily = 'Tahoma';
      if (found.bold === undefined) base.bold = false;
      if (found.lineHeight === undefined) base.lineHeight = 1.2;
      return { ...base, fontSize: fitResetFontSize(item, base, boardHeight) };
    }
  }
  const activity = {
    brand: { fontSize: 92, fill: primaryColor || '#e9b94f', x: 110, y: 65, width: 680 },
    sub: { fontSize: 32, fill: '#fff1d1', lineHeight: 1.25, x: 100, y: 175, width: 700 },
    offer: { fontSize: 23, fill: primaryColor || '#e9b94f', x: 270, y: 238, width: 360 },
  }[item.id];
  if (activity) { const b={...base,...activity}; return {...b, fontSize: fitResetFontSize(item,b,boardHeight)}; }
  return { ...base, fontSize: fitResetFontSize(item, base, boardHeight) };
}

export function stampTextBaseline(item, primaryColor) {
  const stamped = stampTextDefaults(item);
  if (stamped && stamped.textDefaults && !stamped.textDefaults.fill && primaryColor)
    stamped.textDefaults = { ...stamped.textDefaults, fill: primaryColor };
  return stamped;
}

const PLACEHOLDER_TEXTS = new Set([
  Object.keys(STRINGS).find(k => STRINGS[k] === 'New text'),
  'New text',
]);
export function isStrayPlaceholderText(item, company = {}) {
  if (!item || item.type !== 'text') return false;
  if (!PLACEHOLDER_TEXTS.has(String(item.text || '').trim())) return false;
  const address = String(company.address || '').trim();
  const website = String(company.website || '').trim();
  if (address && website) return false;
  // The untouched add-text element (default geometry) or a txt*
  // element in the header zone under the company name.
  const untouched = Number(item.x) === 280 && Number(item.y) === 120
    && Number(item.width) === 340 && Number(item.fontSize) === 42;
  const headerZone = /^txt\d+$/.test(String(item.id || ''))
    && Number(item.y) < 260;
  return untouched || headerZone;
}
export function removeStrayPlaceholderTexts(items, company = {}) {
  const next = (items || []).filter(x => !isStrayPlaceholderText(x, company));
  return { items: next, removed: (items || []).length - next.length };
}

// Visible reset for the selected text. Returns {action:'remove'}
// for a stray placeholder, else {action:'reset', patch} restoring
// the original style; words, position and box width are preserved.
export function resetSelectedText(item, { primaryColor, company, boardHeight, boardWidth } = {}) {
  if (!item || item.type !== 'text') return { action: 'none' };
  if (isStrayPlaceholderText(item, company)) return { action: 'remove', id: item.id };
  const base = textBaselineOf(item, primaryColor, boardHeight);
  // 0.3.3, Hilal: «ايضا اعادة الضبط لاتعمل» — controls showed
  // font 25 yet the editor writing stayed giant. A handle drag
  // scales the Konva node (scaleX/scaleY) and the box width with
  // the font; resetting fontSize alone left that scale in place,
  // so rendered size = 25 x scale. Reset now also clears the
  // scale to 1 and repairs insane box geometry, while a sane
  // chosen position/width is preserved.
  const bw = Number(boardWidth) > 0 ? Number(boardWidth) : 900;
  const bh = Number(boardHeight) > 0 ? Number(boardHeight) : 500;
  const written = Math.max(1, String(base.text ?? item.text ?? '').split(/\r?\n/).length);
  const textH = written * (Number(base.fontSize) || 25) * (Number(base.lineHeight) || 1.2);
  const curW = Number(item.width) || 0;
  const curX = Number(item.x), curY = Number(item.y);
  const scaleOff = Math.abs((Number(item.scaleX) || 1) - 1) > 0.001
    || Math.abs((Number(item.scaleY) || 1) - 1) > 0.001;
  const geometryInsane = !(curW >= 40) || curW > bw * 1.05
    || !Number.isFinite(curX) || !Number.isFinite(curY)
    || curX < -50 || curX > bw - 40 || curY < -20 || curY > bh - 20
    || (scaleOff && curW > bw * 0.98);
  // 0.3.5, Hilal: «اعادة الضبط لاتعمل» with font already 25 — a
  // moved text kept its moved place, so reset looked like a no-op.
  // Reset now visibly restores the baseline position/box too.
  if (GEOMETRY_KEYS.every(k => Number.isFinite(Number(base[k])))) {
    base.width = Math.max(40, Math.min(Number(base.width), bw));
    base.x = Math.max(0, Math.min(bw - base.width, Number(base.x)));
    base.y = Math.max(0, Math.min(Math.max(0, bh - textH), Number(base.y)));
  } else {
    base.width = Math.max(40, Math.min(curW || Number(base.width) || 340, bw));
    base.x = Math.max(0, Math.min(bw - base.width, Number.isFinite(curX) ? curX : 0));
    base.y = Math.max(0, Math.min(Math.max(0, bh - textH), Number.isFinite(curY) ? curY : 0));
  }
  // 0.3.6: no digit preservation — base.text is already the
  // template library words (known template) or the stamped
  // creation words (user-added text), so his edited prices /
  // phone digits are erased by reset, as he chose.
  const patch = {
    ...base,
    scaleX: 1, scaleY: 1,
    letterSpacing: 0,
    stroke: '', strokeWidth: 0, shadowBlur: 0, shadowColor: '#000000',
    opacity: 1, rotation: 0,
    textDefaults: base,
  };
  // 0.2.99, Hilal: reset notice showed but text in editor and box
  // unchanged. Baseline now includes the template words, so reset
  // visibly restores content+style in canvas AND textarea (both
  // render from the same item). If nothing differs, say so honestly
  // instead of a success notice for a no-op.
  const changed = Object.keys(patch).some(k => k !== 'textDefaults'
    && JSON.stringify(item[k] ?? (k === 'letterSpacing' || k === 'strokeWidth' || k === 'shadowBlur' || k === 'rotation' ? 0 : k === 'opacity' || k === 'scaleX' || k === 'scaleY' ? 1 : k === 'stroke' ? '' : undefined)) !== JSON.stringify(patch[k]));
  return { action: changed ? 'reset' : 'already', patch, changed };
}
