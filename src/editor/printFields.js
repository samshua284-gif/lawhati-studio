// 0.2.81, Hilal: «جدتي اجعلي التغيير يشمل مجالات الطباعه» — the
// graduated sizing of 0.2.80 (text 8-300 step 1) must also cover the
// print fields. Before this, each field was one fixed preset
// (sign/banner 300x100, fabric 100x100, sticker 100x50, paper
// 21x29.7) and switching field snapped the print size to that preset
// and rescaled every item and font size by the board ratio in one
// jump — the same two-level behaviour he had just reported for text.
//
// Now every field carries its own graduated width range and step, a
// recommended starting size, and a recommended text-size range that
// is shown as guidance only. Switching field changes material,
// finish and the DPI recommendation; it never moves the current
// size, items or font sizes. The width slider/steppers then adjust
// gradually inside the field range, and the effective range always
// includes the current width so a size outside the field range can
// be walked back gradually instead of snapping to the bound.
// 0.2.83, Hilal: «ضبط مجالات الطباعه لكل مجال ما يناسبه من
// متغيرات في الاعدادات مع وضع خانه اخيرة بعد أفقي وعمودي وهي
// إعادة الضبط الافتراضي لكل مجال». Each field now carries suitable
// default variables (material, finish, DPI at its recommended size,
// bleed on/off + mm, notes) and the user's changes are remembered
// per field in print.fieldSettings. Switching field applies that
// field's saved settings; size/items/fonts still never snap. The
// reset box after أفقي/عمودي restores only the current field.
import { tr } from '../i18n.js';

export const PRINT_FIELDS = [
  { id: 'sign', material: 'Flex', finish: 'Satin', dpi: 150, bleed: true, bleedMm: 10, w: 300, h: 100, minW: 50, maxW: 600, stepW: 5, textMin: 42, textMax: 160 },
  { id: 'banner', material: 'Flex', finish: 'Matte', dpi: 150, bleed: true, bleedMm: 10, w: 300, h: 100, minW: 50, maxW: 600, stepW: 5, textMin: 36, textMax: 160 },
  { id: 'fabric', material: 'Polyester', finish: tr('حسب الخامة'), dpi: 200, bleed: false, bleedMm: 0, w: 100, h: 100, minW: 10, maxW: 200, stepW: 2, textMin: 24, textMax: 96 },
  { id: 'sticker', material: 'Vinyl', finish: 'Glossy', dpi: 200, bleed: true, bleedMm: 3, w: 100, h: 50, minW: 5, maxW: 200, stepW: 1, textMin: 14, textMax: 64 },
  { id: 'paper', material: 'Paper', finish: 'Matte', dpi: 300, bleed: true, bleedMm: 3, w: 21, h: 29.7, minW: 5, maxW: 60, stepW: 0.5, textMin: 12, textMax: 48 },
];

export function fieldDefaults(field) {
  return {
    material: field.material,
    finish: field.finish,
    dpi: field.dpi,
    dpiManual: false,
    bleed: field.bleed,
    bleedMm: field.bleedMm,
    notes: '',
  };
}

const SETTING_KEYS = ['material', 'finish', 'dpi', 'dpiManual', 'bleed', 'bleedMm', 'notes'];

export function extractFieldSettings(print) {
  const out = {};
  for (const k of SETTING_KEYS) if (print && print[k] !== undefined) out[k] = print[k];
  return out;
}

function cleanSettings(field, raw) {
  const d = fieldDefaults(field);
  if (!raw || typeof raw !== 'object') return d;
  const out = { ...d };
  if (typeof raw.material === 'string' && raw.material) out.material = raw.material;
  if (typeof raw.finish === 'string' && raw.finish) out.finish = raw.finish;
  if (Number.isFinite(Number(raw.dpi)) && Number(raw.dpi) > 0) out.dpi = Number(raw.dpi);
  if (typeof raw.dpiManual === 'boolean') out.dpiManual = raw.dpiManual;
  if (typeof raw.bleed === 'boolean') out.bleed = raw.bleed;
  if (Number.isFinite(Number(raw.bleedMm)) && Number(raw.bleedMm) >= 0) out.bleedMm = Number(raw.bleedMm);
  if (typeof raw.notes === 'string') out.notes = raw.notes;
  return out;
}

// Migration: old saved print (no fieldSettings) keeps its current
// top-level settings as the current field's saved settings; every
// other field starts from its suitable defaults. Nothing snaps:
// size and current settings are preserved exactly.
export function normalizePrintFieldSettings(print) {
  const base = print && typeof print === 'object' ? print : {};
  const current = printFieldById(base.kind);
  const saved = base.fieldSettings && typeof base.fieldSettings === 'object' ? base.fieldSettings : {};
  const fieldSettings = {};
  for (const f of PRINT_FIELDS) fieldSettings[f.id] = cleanSettings(f, saved[f.id]);
  // Top-level is the live copy of the current field: it wins, so a
  // pre-0.2.83 save (or any door that edited top-level) is honoured.
  fieldSettings[current.id] = cleanSettings(current, { ...fieldSettings[current.id], ...extractFieldSettings(base) });
  return { ...base, kind: current.id, ...fieldSettings[current.id], fieldSettings };
}

// Keep the current field's saved copy in step with live edits made
// through any door (material/finish/DPI/bleed/notes inputs).
export function syncCurrentFieldSettings(print) {
  const normalized = normalizePrintFieldSettings(print);
  const live = extractFieldSettings(normalized);
  const stored = print && print.fieldSettings ? print.fieldSettings[normalized.kind] : null;
  if (stored && SETTING_KEYS.every((k) => stored[k] === live[k])) return print;
  return normalized;
}

export function printFieldById(id) {
  return PRINT_FIELDS.find((f) => f.id === id) || PRINT_FIELDS[0];
}

const round2 = (n) => Math.round(n * 100) / 100;

// The slider range for a field at the current width: the field range
// widened to include the current width, so switching field can never
// snap an out-of-range size to a bound.
export function graduatedWidthRange(field, currentWidthCm) {
  const cur = Number(currentWidthCm);
  const min = Number.isFinite(cur) ? Math.min(field.minW, cur) : field.minW;
  const max = Number.isFinite(cur) ? Math.max(field.maxW, cur) : field.maxW;
  return { min: round2(min), max: round2(max), step: field.stepW };
}

export function widthLevels(field) {
  return Math.floor((field.maxW - field.minW) / field.stepW) + 1;
}

// One stepper tap: exactly one field step, clamped only at the
// effective bounds (which include the current width).
export function stepPrintWidth(field, currentWidthCm, direction) {
  const cur = Number(currentWidthCm);
  if (!Number.isFinite(cur) || cur <= 0) return field.w;
  const { min, max } = graduatedWidthRange(field, cur);
  const next = cur + (direction < 0 ? -field.stepW : field.stepW);
  return round2(Math.min(max, Math.max(min, next)));
}

export function clampPrintWidth(field, widthCm, currentWidthCm) {
  const n = Number(widthCm);
  if (!Number.isFinite(n) || n <= 0) return round2(Number(currentWidthCm) || field.w);
  const { min, max } = graduatedWidthRange(field, currentWidthCm);
  return round2(Math.min(max, Math.max(min, n)));
}

// Switching field: the target field's saved settings (or its
// suitable defaults first time) apply; size and design do not move.
// width/height/printSize/frame/items/fonts are deliberately absent
// so nothing snaps, and the field we leave keeps its own settings.
export function switchPrintField(print, field) {
  const normalized = normalizePrintFieldSettings(print);
  const target = printFieldById(field && field.id);
  const settings = normalized.fieldSettings[target.id];
  return { ...normalized, kind: target.id, ...settings };
}

// Reset only the current field to its suitable defaults. DPI returns
// to automatic recommendation (dpiOverride from the caller, which
// owns recommendedDpi). 0.2.84, Hilal: «عند تغيير عرض الطباعه
// إعادة الضبط لا تعيده» — reset must also restore the field's
// recommended print size: graduated width back to the field
// default, height by the board ratio (sizeOverride fitted by the
// caller). Design content/texts and other fields' saved settings
// are untouched.
export function resetFieldDefaults(print, dpiOverride, sizeOverride) {
  const normalized = normalizePrintFieldSettings(print);
  const field = printFieldById(normalized.kind);
  const defaults = fieldDefaults(field);
  if (Number.isFinite(Number(dpiOverride)) && Number(dpiOverride) > 0) defaults.dpi = Number(dpiOverride);
  const size = {};
  const w = Number(sizeOverride?.widthCm);
  const h = Number(sizeOverride?.heightCm);
  if (Number.isFinite(w) && w > 0 && Number.isFinite(h) && h > 0) {
    size.width = round2(w);
    size.height = round2(h);
    size.printSizeW = round2(w);
    size.printSizeH = round2(h);
  }
  return {
    ...normalized,
    ...defaults,
    ...size,
    fieldSettings: { ...normalized.fieldSettings, [field.id]: defaults },
  };
}
