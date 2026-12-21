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
import { STRINGS } from '../i18n.js';

const STYLE_KEYS = ['fontSize', 'fontFamily', 'align', 'fill', 'bold', 'lineHeight'];
const BASE_KEYS = ['text', ...STYLE_KEYS];

export function textBaselineOf(item, primaryColor) {
  const base = {
    fontSize: 42, fontFamily: 'Tahoma', align: 'center',
    fill: primaryColor || '#e9b94f', bold: true, lineHeight: 1.2,
  };
  if (!item || item.type !== 'text') return base;
  if (item.textDefaults && typeof item.textDefaults === 'object') {
    for (const k of BASE_KEYS)
      if (item.textDefaults[k] !== undefined) base[k] = item.textDefaults[k];
    return { ...base, fontSize: clampTextSize(base.fontSize) };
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
      return { ...base, fontSize: clampTextSize(base.fontSize) };
    }
  }
  const activity = {
    brand: { fontSize: 92, fill: primaryColor || '#e9b94f' },
    sub: { fontSize: 32, fill: '#fff1d1', lineHeight: 1.25 },
    offer: { fontSize: 23, fill: primaryColor || '#e9b94f' },
  }[item.id];
  if (activity) return { ...base, ...activity };
  return base;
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
export function resetSelectedText(item, { primaryColor, company } = {}) {
  if (!item || item.type !== 'text') return { action: 'none' };
  if (isStrayPlaceholderText(item, company)) return { action: 'remove', id: item.id };
  const base = textBaselineOf(item, primaryColor);
  const patch = {
    ...base,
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
    && JSON.stringify(item[k] ?? (k === 'letterSpacing' || k === 'strokeWidth' || k === 'shadowBlur' || k === 'rotation' ? 0 : k === 'opacity' ? 1 : k === 'stroke' ? '' : undefined)) !== JSON.stringify(patch[k]));
  return { action: changed ? 'reset' : 'already', patch, changed };
}
