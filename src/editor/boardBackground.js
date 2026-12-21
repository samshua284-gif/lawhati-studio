// Board background colour (0.3.5): one value for the design board
// only. It never recolours frames, shapes or texts; templates set it,
// reset restores the template value, and exports paint it first.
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
