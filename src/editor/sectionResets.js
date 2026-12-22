// Per-section default resets (Hilal 2026-12-21 04:34: «وايضا زاويه دوران
// والمؤثرات إعادة الضبط لاتعيدها الى اصلها» + «وغيرها من المواضع»).
// Every settings section that lets the user change variables has its own
// «إعادة الضبط الافتراضي» restoring ONLY that section's defaults. There is
// deliberately no global reset: no function here deletes an element, wipes
// the design, or touches another section's variables. Print-field reset
// lives in printFields.js (resetFieldDefaults, incl. recommended size).
import { PAPER_TEMPLATES } from './templates.js';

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
// 0.4.8 (Hilal: «اعتقد اعادة الضبط الافتراضي للعنصر لاتعمل في كل
// المواضع»): the border controls sit in this same section and the
// label promised «الظل والحدود كما كانت أصلاً», yet the border was
// never reset, a locked element silently refused while a success
// notice showed, and an already-default element looked dead. The
// border now returns to THIS element's own original: the template
// library's border for a known template element, the creation
// default for an added shape/text/image. An unknown legacy shape
// keeps its current border — a generic border would damage the
// design's identity (0.2.92 brown-rectangle lesson). Fill, font and
// size are never touched.
export function originalElementBorder(item) {
  if (!item) return { stroke: '', strokeWidth: 0 };
  const stamped = item.effectDefaults;
  if (stamped && typeof stamped === 'object'
      && (stamped.stroke !== undefined || stamped.strokeWidth !== undefined))
    return { stroke: stamped.stroke || '', strokeWidth: Number(stamped.strokeWidth) || 0 };
  for (const t of PAPER_TEMPLATES) {
    const f = t.items.find(x => x.id === item.id && x.type === item.type);
    if (f) return { stroke: f.stroke || '', strokeWidth: Number(f.strokeWidth) || 0 };
  }
  if (item.type === 'shape')
    return /^shape\d+$/.test(String(item.id || ''))
      ? { stroke: '#f5dfaa', strokeWidth: 2 }
      : { stroke: item.stroke || '', strokeWidth: Number(item.strokeWidth) || 0 };
  return { stroke: '', strokeWidth: 0 };
}
// 0.7.28, Hilal: enlarged white dot, element reset did not return
// it to its natural size. A field-template shape's stamped
// canonical geometry is part of its defaults: reset restores
// x/y/width/height/opacity and clears the user-moved flags, so
// the fit that runs on every update keeps it canonical in the
// editor, saved design and PDF. Non-shape / unstamped elements
// keep their position and size exactly as before.
export function originalShapeGeometry(item) {
  const g = item?.type === 'shape' ? item?.effectDefaults?.geometry : null;
  if (!g || typeof g !== 'object') return null;
  const out = {};
  for (const k of ['x', 'y', 'width', 'height'])
    if (Number.isFinite(Number(g[k]))) out[k] = Number(g[k]);
  if (Object.keys(out).length !== 4) return null;
  if (Number.isFinite(Number(g.opacity))) out.opacity = Number(g.opacity);
  out.userMovedElement = false;
  out.userMovedShape = false;
  if (/-panel$/.test(String(item.id || ''))) {
    out.userMovedPanel = false;
    out.userSizedPanel = false;
  }
  return out;
}
export function elementEffectDefaults(item) {
  const geometry = originalShapeGeometry(item);
  return {
    rotation: 0, opacity: 1, shadowBlur: 0, shadowColor: '#000000',
    ...originalElementBorder(item),
    ...(geometry || {}),
  };
}
export function resetElementEffects(item) {
  return { ...item, ...elementEffectDefaults(item) };
}
// Changed/already plan so the notice is honest in every position:
// pressing reset on an already-default element says so plainly
// instead of looking dead or claiming a change that never happened.
export function elementResetPlan(item) {
  const patch = elementEffectDefaults(item);
  const current = {
    rotation: Number(item?.rotation) || 0,
    opacity: item?.opacity ?? 1,
    shadowBlur: Number(item?.shadowBlur) || 0,
    shadowColor: item?.shadowColor || '#000000',
    stroke: item?.stroke || '',
    strokeWidth: Number(item?.strokeWidth) || 0,
    x: Number(item?.x) || 0, y: Number(item?.y) || 0,
    width: Number(item?.width) || 0, height: Number(item?.height) || 0,
    userMovedElement: !!item?.userMovedElement,
    userMovedShape: !!item?.userMovedShape,
    userMovedPanel: !!item?.userMovedPanel,
    userSizedPanel: !!item?.userSizedPanel,
  };
  const changed = Object.keys(patch).some(k => current[k] !== patch[k]);
  return { patch, changed };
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

// Shape properties (خصائص الشكل). 0.4.9 (Hilal: «اعادة الضبط
// الافتراضي لخصائص الشكل لاتعمل»): the reset only touched
// opacity/shadow, so on a gradient/fill/border-changed shape
// nothing visibly changed and the success notice still showed.
// It now restores the shape's own original properties: gradient
// cleared, fill back to its original (paper-template shape's own
// fill; an added shape's creation fill = primary colour; an
// unknown legacy/template frame keeps its fill so it can never
// become an opaque rectangle covering the design), border to its
// original, opacity full, shadow off. Position/size/rotation and
// other elements are never touched.
export function originalShapeFill(item, primaryColor) {
  const stamped = item?.effectDefaults;
  if (stamped && typeof stamped.fill === 'string') return stamped.fill;
  for (const t of PAPER_TEMPLATES) {
    const f = t.items.find(x => x.id === item?.id && x.type === 'shape');
    if (f) return f.fill;
  }
  if (/^shape\d+$/.test(String(item?.id || ''))) return primaryColor || '#e9b94f';
  return item?.fill;
}
export function shapeStyleDefaults(item, primaryColor) {
  const geometry = originalShapeGeometry(item);
  return {
    fill: originalShapeFill(item, primaryColor),
    // 0.7.15: restore the shape's OWN original gradient (field
    // panel band), not always clear it — clearing made reset
    // look dead / wrong on every field template.
    gradientStops: item?.effectDefaults?.gradientStops ?? null,
    gradientPreset: item?.effectDefaults?.gradientPreset ?? null,
    gradientDirection: item?.effectDefaults?.gradientDirection ?? null,
    gradientStart: null, gradientEnd: null,
    ...originalElementBorder(item),
    opacity: 1, shadowBlur: 0, shadowColor: '#000000',
    ...(geometry || {}),
  };
}
export function resetShapeStyle(item, primaryColor) {
  return { ...item, ...shapeStyleDefaults(item, primaryColor) };
}
// Changed/already plan for an honest notice in every mode.
export function shapeResetPlan(item, primaryColor) {
  const patch = shapeStyleDefaults(item, primaryColor);
  const current = {
    fill: item?.fill, gradientStops: item?.gradientStops ?? null,
    gradientPreset: item?.gradientPreset ?? null,
    gradientDirection: item?.gradientDirection ?? null,
    gradientStart: item?.gradientStart ?? null,
    gradientEnd: item?.gradientEnd ?? null,
    stroke: item?.stroke || '', strokeWidth: Number(item?.strokeWidth) || 0,
    opacity: item?.opacity ?? 1, shadowBlur: Number(item?.shadowBlur) || 0,
    shadowColor: item?.shadowColor || '#000000',
    x: Number(item?.x) || 0, y: Number(item?.y) || 0,
    width: Number(item?.width) || 0, height: Number(item?.height) || 0,
    userMovedElement: !!item?.userMovedElement,
    userMovedShape: !!item?.userMovedShape,
    userMovedPanel: !!item?.userMovedPanel,
    userSizedPanel: !!item?.userSizedPanel,
  };
  const changed = Object.keys(patch).some(k =>
    JSON.stringify(current[k]) !== JSON.stringify(patch[k]));
  return { patch, changed };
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
