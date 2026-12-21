// Per-section default resets (Hilal 2026-12-21 04:34: «وايضا زاويه دوران
// والمؤثرات إعادة الضبط لاتعيدها الى اصلها» + «وغيرها من المواضع»).
// Every settings section that lets the user change variables has its own
// «إعادة الضبط الافتراضي» restoring ONLY that section's defaults. There is
// deliberately no global reset: no function here deletes an element, wipes
// the design, or touches another section's variables. Print-field reset
// lives in printFields.js (resetFieldDefaults, incl. recommended size).

export const DESIGN_COLOR_DEFAULTS = { background: '#171411', primary: '#e9b94f' };
// Design-colours reset returns to the colours the design itself
// started with (the applied template's bg/gold, recorded as the
// baseline), never a generic dark/gold that would wash out a light
// template (food menu, label, invoice...). No baseline recorded
// (design predates baselines) falls back to the app defaults.
export function resetDesignColorValues(baseline) {
  if (baseline && typeof baseline.background === 'string' && baseline.background
      && typeof baseline.primary === 'string' && baseline.primary) {
    return { background: baseline.background, primary: baseline.primary };
  }
  return { ...DESIGN_COLOR_DEFAULTS };
}
export const EXPORT_QUALITY_DEFAULT = 'standard';
// 0.4.3 (Hilal: «الضبط الافتراضي للجوده لايعمل»): pressing reset
// while already at the default looked dead. The reset now reports
// whether it changed anything so the notice can say plainly that
// quality is already standard 2x, and the caller persists it at
// once instead of relying on the state effect alone.
export function resetExportQuality(current) {
  return { quality: EXPORT_QUALITY_DEFAULT, changed: current !== EXPORT_QUALITY_DEFAULT };
}
export const ENHANCE_DEFAULTS = { factor: '2', look: 'natural' };
export const COMPANY_DEFAULTS = { name: '', address: '', phone: '', email: '', website: '', logo: '', logoWidth: 0, logoHeight: 0, locationUrl: '', latitude: '', longitude: '' };

// Element effects (ترتيب ومحاذاة + المؤثرات والمظهر): rotation back to 0,
// opacity 100%, shadow off with default colour, border to the type's own
// default. Content, position and size are never touched.
export function elementEffectDefaults(item) {
  // Safe scope (0.2.92 field fault: pressing every reset turned the
  // template into a big brown rectangle and texts vanished): effects
  // only. Fill, border colour/width, font and size are the design's
  // own identity and are NEVER reset to a generic default.
  return { rotation: 0, opacity: 1, shadowBlur: 0, shadowColor: '#000000' };
}
export function resetElementEffects(item) {
  return { ...item, ...elementEffectDefaults(item) };
}

// Text style (تحرير النص المحدد): back to the new-text defaults, keeping
// the words themselves, position and box width.
export function textStyleDefaults(primaryColor) {
  // Spacing/alignment/effects only: font size, family and colour are
  // preserved, so a template title never shrinks or turns invisible.
  // Alignment, line height and bold are the template's own layout
  // (food-menu/invoice rows are right-aligned): preserved, or every
  // reset would re-centre the menu. Only spacing/effects reset.
  return {
    letterSpacing: 0,
    stroke: '', strokeWidth: 0, shadowBlur: 0, shadowColor: '#000000',
  };
}
export function resetTextStyle(item, primaryColor) {
  return { ...item, ...textStyleDefaults(primaryColor) };
}

// Shape properties (خصائص الشكل): solid default fill, no gradient.
export function shapeStyleDefaults(primaryColor) {
  // Opacity/shadow only: a template frame shape keeps its own fill
  // (often transparent/cream) and gradient, so it can never become an
  // opaque rectangle covering the design.
  return { opacity: 1, shadowBlur: 0, shadowColor: '#000000' };
}
export function resetShapeStyle(item, primaryColor) {
  return { ...item, ...shapeStyleDefaults(primaryColor) };
}

// Layers (الطبقات): every layer visible and unlocked; order unchanged.
export function resetLayers(items) {
  // Frozen images stay frozen: layers reset must not thaw a placed
  // background photo (freeze is cleared only explicitly / by move mode).
  return items.map(x => ({ ...x, hidden: false, locked: false }));
}

// Company data (بيانات الشركة): back to empty; design untouched.
export function resetCompany() {
  return { ...COMPANY_DEFAULTS };
}

// Location/QR inputs (الموقع والخرائط): only the location fields; company
// name/phone/email/website/logo stay. Address is shared with company data,
// so clearing it here clears it there too — same field, shown in both.
export function resetLocation(company) {
  return { ...company, address: '', locationUrl: '', latitude: '', longitude: '' };
}
