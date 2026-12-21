// Letter spacing must never disconnect Arabic letters (0.2.87).
// Konva/canvas letterSpacing inserts space between every character,
// which breaks Arabic joining/shaping: «السلام عليكم ورحمة الله»
// rendered as disconnected, reversed-looking letters when Hilal set
// spacing 2. Arabic is a joined script, so any text containing an
// Arabic-script letter renders with effective spacing 0 everywhere
// (editor canvas, PNG/PDF stage render, SVG export), whatever value
// an old saved design stored. Latin/English text keeps graduated
// spacing. Mixed text follows the same whole-text rule: the Arabic
// part is never broken.
const ARABIC_SCRIPT = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;

export function hasArabicScript(text) {
  return ARABIC_SCRIPT.test(String(text ?? ''));
}

export function effectiveLetterSpacing(item) {
  if (!item) return 0;
  if (hasArabicScript(item.text)) return 0;
  const v = Number(item.letterSpacing);
  return Number.isFinite(v) ? v : 0;
}
