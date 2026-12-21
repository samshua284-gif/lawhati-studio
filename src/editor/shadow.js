// Element shadow (0.4.9). Hilal: «لون الظل لايعمل ارجو تطبيقه
// وضبطه لكل الاوضاع». Root cause: the colour picker only stored
// shadowColor while shadow strength (shadowBlur) stayed 0, so no
// shadow painted at all; SVG export also used one fixed black
// filter ignoring the chosen colour and strength. Single source
// here for applying colour/strength, Konva props and SVG filter,
// for every element type (text/shape/image/logo/signature/QR),
// mode and orientation. Element default reset (0.4.8) already
// returns shadowBlur 0 / shadowColor black.

export const SHADOW_DEFAULT_STRENGTH = 16;
export const SHADOW_MAX_STRENGTH = 40;

export function shadowStrength(item) {
  const v = Number(item?.shadowBlur) || 0;
  return Math.max(0, Math.min(SHADOW_MAX_STRENGTH, v));
}

export function shadowColor(item) {
  const c = String(item?.shadowColor || '#000000');
  return /^#[0-9a-f]{6}$/i.test(c) ? c : '#000000';
}

// Choosing a colour applies it visibly at once: if strength is 0
// it rises to a clear default so the colour is seen immediately;
// an existing strength the user set is kept.
export function applyShadowColor(item, color) {
  const c = /^#[0-9a-f]{6}$/i.test(String(color || '')) ? String(color) : '#000000';
  const strength = shadowStrength(item);
  return { shadowColor: c, shadowBlur: strength > 0 ? strength : SHADOW_DEFAULT_STRENGTH };
}

export function setShadowStrength(item, value) {
  const v = Math.max(0, Math.min(SHADOW_MAX_STRENGTH, Number(value) || 0));
  return { shadowBlur: v, shadowColor: shadowColor(item) };
}

export function hasShadow(item) {
  return shadowStrength(item) > 0;
}

// Konva props, same for text/shape/image nodes.
export function konvaShadowProps(item) {
  const blur = shadowStrength(item);
  return {
    shadowColor: shadowColor(item),
    shadowBlur: blur,
    shadowOffsetX: 0,
    shadowOffsetY: Math.round(blur / 2),
    shadowEnabled: blur > 0,
  };
}

// Node remount signature (with gradientSignature on shapes): a
// shadow colour/strength change remounts the node so a stale
// mounted paint cannot survive on the phone.
export function shadowSignature(item) {
  return hasShadow(item) ? `shadow:${shadowColor(item)}:${shadowStrength(item)}` : 'noshadow';
}

// SVG: per-element filter in the chosen colour and strength.
export function svgShadowId(item, index) {
  return `lawhatiShadow${index}`;
}

export function svgShadowFilter(item, id) {
  if (!hasShadow(item)) return '';
  const blur = shadowStrength(item);
  return `<filter id="${id}" x="-50%" y="-50%" width="200%" height="200%">`
    + `<feDropShadow dx="0" dy="${Math.round(blur / 2)}" stdDeviation="${(blur / 2).toFixed(1)}" flood-color="${shadowColor(item)}" flood-opacity="0.85"/>`
    + `</filter>`;
}
