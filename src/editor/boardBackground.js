// Board background colour (0.3.5; 0.4.0 Hilal: «لون الخلفيه لايعمل
// عند تغييره من قائمة الألوان فقط يعمل في قائمة الطعام اجعليه يعمل
// لكل القوالب»): one value for the design board. Most templates
// carry a full-board frame/background shape whose opaque fill sits
// ABOVE the board rect, so changing the board colour alone was
// invisible (his business card stayed tan, blue showing only as a
// thin border; the menu has no such shape, so it alone worked).
// Changing the background therefore also recolours any board-cover
// shape's fill — stroke/border and texts untouched — in the editor,
// per-template memory and every export alike.
export const BACKGROUND_SWATCHES = [
  '#171411', '#000000', '#ffffff', '#f7f1e3',
  '#1d3557', '#0f5132', '#7f1d1d', '#5b21b6',
  '#0e7490', '#b45309', '#be185d', '#374151',
];
export function normalizeBackground(value, fallback = '#171411') {
  return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)
    ? value.toLowerCase() : fallback;
}
export function isBackgroundSwatch(value) {
  return BACKGROUND_SWATCHES.includes(normalizeBackground(value, ''));
}

// A shape that covers (nearly) the whole board is acting as the
// template background, whatever its id: label frame 790/900, or a
// frame Hilal enlarged to fill his business card.
export function isBoardCoverShape(item, canvasWidth = 900, canvasHeight = 300) {
  if (!item || item.type !== 'shape' || item.hidden) return false;
  // 0.7.19, Hilal «اختفاء لونه من الاقمشه»: a field-template
  // transparent band whose saved height once covered the board
  // was recoloured to the board colour and lost its gradient.
  // The band is decoration, never the board background.
  if (typeof item.id === 'string' && /-panel$/.test(item.id)) return false;
  if (item.shapeKind && item.shapeKind !== 'rectangle') return false;
  if ((item.opacity ?? 1) < 0.9) return false;
  const w = Number(canvasWidth) || 900, h = Number(canvasHeight) || 300;
  const x = Number(item.x) || 0, y = Number(item.y) || 0;
  const iw = Number(item.width) || 0, ih = Number(item.height) || 0;
  return iw >= w * 0.8 && ih >= h * 0.8 &&
    x <= w * 0.1 && y <= h * 0.1 &&
    x + iw >= w * 0.9 && y + ih >= h * 0.9;
}
export function applyBackgroundToItems(items, background, canvasWidth = 900, canvasHeight = 300) {
  const bg = normalizeBackground(background);
  let changed = false;
  const next = (items || []).map(it => {
    if (!isBoardCoverShape(it, canvasWidth, canvasHeight)) return it;
    if (normalizeBackground(it.fill, '') === bg && !it.gradientStops) return it;
    changed = true;
    return { ...it, fill: bg, gradientStops: undefined, gradientStart: undefined, gradientEnd: undefined, gradientPreset: undefined, gradientDirection: undefined };
  });
  return changed ? next : items;
}
// The colour a viewer actually sees as the design background:
// the topmost board-cover shape fill, else the board colour.
export function visibleBackground(items, background, canvasWidth = 900, canvasHeight = 300) {
  const covers = (items || []).filter(it => isBoardCoverShape(it, canvasWidth, canvasHeight));
  return covers.length ? normalizeBackground(covers[covers.length - 1].fill, normalizeBackground(background))
    : normalizeBackground(background);
}
