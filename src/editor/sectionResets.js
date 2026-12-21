// Per-section default resets (Hilal 2026-12-21 04:34: «وايضا زاويه دوران
// والمؤثرات إعادة الضبط لاتعيدها الى اصلها» + «وغيرها من المواضع»).
// Every settings section that lets the user change variables has its own
// «إعادة الضبط الافتراضي» restoring ONLY that section's defaults. There is
// deliberately no global reset: no function here deletes an element, wipes
// the design, or touches another section's variables. Print-field reset
// lives in printFields.js (resetFieldDefaults, incl. recommended size).

export const DESIGN_COLOR_DEFAULTS = { background: '#171411', primary: '#e9b94f' };
export const EXPORT_QUALITY_DEFAULT = 'standard';
export const ENHANCE_DEFAULTS = { factor: '2', look: 'natural' };
export const COMPANY_DEFAULTS = { name: '', address: '', phone: '', email: '', website: '', logo: '', logoWidth: 0, logoHeight: 0, locationUrl: '', latitude: '', longitude: '' };

// Element effects (ترتيب ومحاذاة + المؤثرات والمظهر): rotation back to 0,
// opacity 100%, shadow off with default colour, border to the type's own
// default. Content, position and size are never touched.
export function elementEffectDefaults(item) {
  const base = { rotation: 0, opacity: 1, shadowBlur: 0, shadowColor: '#000000' };
  if (item?.type === 'shape') return { ...base, stroke: '#f5dfaa', strokeWidth: 2 };
  if (item?.type === 'text') return { ...base, stroke: '', strokeWidth: 0 };
  return { ...base, stroke: '', strokeWidth: 0 };
}
export function resetElementEffects(item) {
  return { ...item, ...elementEffectDefaults(item) };
}

// Text style (تحرير النص المحدد): back to the new-text defaults, keeping
// the words themselves, position and box width.
export function textStyleDefaults(primaryColor) {
  return {
    fontSize: 42, fontFamily: 'Tahoma', align: 'center', lineHeight: 1.2,
    letterSpacing: 0, fill: primaryColor || DESIGN_COLOR_DEFAULTS.primary,
    bold: true, stroke: '', strokeWidth: 0, shadowBlur: 0, shadowColor: '#000000',
    rotation: 0,
  };
}
export function resetTextStyle(item, primaryColor) {
  return { ...item, ...textStyleDefaults(primaryColor) };
}

// Shape properties (خصائص الشكل): solid default fill, no gradient.
export function shapeStyleDefaults(primaryColor) {
  return {
    fill: primaryColor || DESIGN_COLOR_DEFAULTS.primary,
    stroke: '#f5dfaa', strokeWidth: 2, opacity: 1,
    shadowBlur: 0, shadowColor: '#000000',
    gradientStops: null, gradientStart: null, gradientEnd: null,
  };
}
export function resetShapeStyle(item, primaryColor) {
  return { ...item, ...shapeStyleDefaults(primaryColor) };
}

// Layers (الطبقات): every layer visible and unlocked; order unchanged.
export function resetLayers(items) {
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
