// Project naming (0.2.52): Hilal names each project at save time so
// it appears by its name in the file manager. Only characters a file
// name cannot carry are cleaned; Arabic names pass through as written.
export const DEFAULT_PROJECT_FILE_BASE = 'lawhati-project';
const FORBIDDEN = /[\/\\:*?"<>|\u0000-\u001f\u007f]/g;
const MAX_NAME_LENGTH = 80;

export function cleanProjectName(name) {
  if (typeof name !== 'string') return '';
  const cleaned = name.replace(FORBIDDEN, '-').replace(/\s+/g, ' ').trim()
    .replace(/[. ]+$/, '').slice(0, MAX_NAME_LENGTH).trim()
    .replace(/[. ]+$/, '');
  return /[^-. ]/.test(cleaned) ? cleaned : '';
}

// Hilal: «هل عمودي أو أفقي يحفظ تلقائيًا في التسمية؟» The file name
// carries the board orientation automatically: «اسم المشروع - عمودي.json».
export function orientationLabel(orientation) {
  return orientation === 'vertical' ? 'عمودي' : 'أفقي';
}

// 0.7.10, Hilal: «هل يمكن بعد حفظ الملف يظهر في التسميه اي مجال
// هو» — every saved file name carries its print field too:
// «اسم المشروع - بنرات - عمودي.pdf».
export const FIELD_LABELS = {
  sign: 'لافتات', banner: 'بنرات', fabric: 'أقمشة',
  sticker: 'استيكر', paper: 'مطبوعات ورقية',
};
export function fieldLabel(field) {
  return FIELD_LABELS[field] || '';
}
export function savedFileName(name, field, orientation, ext) {
  const base = baseProjectName(name) || DEFAULT_PROJECT_FILE_BASE;
  const parts = [base, fieldLabel(field), orientationLabel(orientation)].filter(Boolean);
  return parts.join(' - ') + '.' + ext;
}

// The stored project name never carries the suffix itself, so saving
// again in the other orientation swaps it instead of stacking it.
export function baseProjectName(name) {
  return cleanProjectName(name).replace(/\.json$/i, '').trim()
    .replace(/\s*-\s*(عمودي|أفقي)$/, '').replace(/\s*-\s*(لافتات|بنرات|أقمشة|استيكر|مطبوعات ورقية)$/, '').trim().replace(/[. ]+$/, '');
}

export function projectFileName(name, orientation, field) {
  return savedFileName(name, field, orientation, 'json');
}

// The name travels inside the file; opening restores it so the app
// shows it and the next save suggests the same name. Older files
// without an inner name fall back to the file's own name (a renamed
// copy keeps its name), except the old default, which means unnamed.
export function projectNameFromFile(payloadName, fileName) {
  const inner = baseProjectName(payloadName);
  if (inner) return inner;
  if (typeof fileName !== 'string') return '';
  const base = fileName.replace(/\.(json|pdf|png|svg)$/i, '').replace(/\s*\(\d+\)$/, '').trim();
  const cleaned = baseProjectName(base);
  if (!cleaned || cleaned === DEFAULT_PROJECT_FILE_BASE) return '';
  return cleaned;
}

export function buildProjectPayload({ name, orientation, items, print, background, primaryColor }) {
  return {
    format: 'lawhati-project', version: 1,
    name: baseProjectName(name),
    orientation: orientation === 'vertical' ? 'vertical' : 'horizontal',
    createdAt: new Date().toISOString(),
    items, print, background, primaryColor,
  };
}
