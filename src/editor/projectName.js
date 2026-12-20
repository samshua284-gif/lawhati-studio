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

// The stored project name never carries the suffix itself, so saving
// again in the other orientation swaps it instead of stacking it.
export function baseProjectName(name) {
  return cleanProjectName(name).replace(/\.json$/i, '').trim()
    .replace(/\s*-\s*(عمودي|أفقي)$/, '').trim().replace(/[. ]+$/, '');
}

export function projectFileName(name, orientation) {
  const base = baseProjectName(name) || DEFAULT_PROJECT_FILE_BASE;
  return base + ' - ' + orientationLabel(orientation) + '.json';
}

// The name travels inside the file; opening restores it so the app
// shows it and the next save suggests the same name. Older files
// without an inner name fall back to the file's own name (a renamed
// copy keeps its name), except the old default, which means unnamed.
export function projectNameFromFile(payloadName, fileName) {
  const inner = baseProjectName(payloadName);
  if (inner) return inner;
  if (typeof fileName !== 'string') return '';
  const base = fileName.replace(/\.json$/i, '').replace(/\s*\(\d+\)$/, '').trim();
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
