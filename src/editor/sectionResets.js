// Per-section default resets (Hilal 2026-12-21 04:34: «وايضا زاويه دوران
// والمؤثرات إعادة الضبط لاتعيدها الى اصلها» + «وغيرها من المواضع»).
// Every settings section that lets the user change variables has its own
// «إعادة الضبط الافتراضي» restoring ONLY that section's defaults. There is
// deliberately no global reset: no function here deletes an element, wipes
// the design, or touches another section's variables. Print-field reset
// lives in printFields.js (resetFieldDefaults, incl. recommended size).
import { PAPER_TEMPLATES } from './templates.js';
import { FIELD_TEMPLATES, buildFieldTemplateItems,
  fitFieldTemplatePanels, fieldTemplateCanvasHeight } from './fieldTemplates.js';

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
// editor, saved design and PDF.
// 0.7.43, Hilal «الان اذا ازحت عنصر من المحرر كيف اعيده الى
// موضعه الاول» then «لايعمل»: that geometry restore covered
// stamped field shapes only, so a moved text, image, added
// shape, signature, QR or paper/activity element reported
// already-default and stayed where he had dragged it, although
// the label promised its natural position and size. Every
// element now carries / falls back to its first geometry:
// stamped canonical geometry for this board, the text baseline,
// the template library box, or the creation box for an element
// added before stamping existed. Content is never touched.
export function stampElementGeometry(item, boardDims) {
  if (!item || typeof item !== 'object') return item;
  const geometry = {};
  for (const k of ['x', 'y', 'width', 'height', 'fontSize'])
    if (item[k] !== undefined && Number.isFinite(Number(item[k])))
      geometry[k] = Number(item[k]);
  if (item.type === 'text') delete geometry.height;
  geometry.opacity = item.opacity ?? 1;
  if (boardDims) geometry.boardDims = String(boardDims);
  return { ...item, effectDefaults: { ...(item.effectDefaults || {}), geometry } };
}
function geometryPatch(item, g, source) {
  if (!g || typeof g !== 'object') return null;
  const out = {};
  for (const k of ['x', 'y', 'width', 'height', 'fontSize'])
    if (g[k] !== undefined && Number.isFinite(Number(g[k]))) out[k] = Number(g[k]);
  if (out.x === undefined || out.y === undefined || out.width === undefined)
    return null;
  if (item.type === 'text') delete out.height;
  if (Number.isFinite(Number(g.opacity))) out.opacity = Number(g.opacity);
  out.scaleX = 1;
  out.scaleY = 1;
  out.userMovedElement = false;
  out.userMovedShape = false;
  out.userMovedPanel = false;
  out.userSizedPanel = false;
  // A fallback (unstamped / other-board) geometry is the base
  // composition: clear the portrait-fit stamp so the fit that
  // runs on this very update re-stacks it canonically for the
  // current orientation instead of leaving it at base coords.
  if (source !== 'stamped' && source !== 'canonical'
      && item.portraitFitV !== undefined) {
    out.portraitFitV = undefined;
    out.portraitFitDims = undefined;
  }
  // Classic composition scales from classicBase: restore the
  // canonical base too, or the next board growth would scale
  // the moved place back in.
  if (item.classicBase || item.classicScale !== undefined) {
    const sx = Number(item.classicScale) || 1;
    const sy = Number(item.classicScaleY) || sx;
    const d = item.textDefaults || {};
    out.classicBase = {
      x: out.x / sx, y: out.y / sy, width: out.width / sx,
      ...(out.height !== undefined ? { height: out.height / sy } : {}),
      ...(out.fontSize !== undefined ? { fontSize: out.fontSize / sx } : {}),
      ...(item.classicBase?.strokeWidth !== undefined
        ? { strokeWidth: item.classicBase.strokeWidth } : {}),
      ...(item.textDefaults ? { defaults: {
        ...(d.x !== undefined ? { x: Number(d.x) / sx } : {}),
        ...(d.y !== undefined ? { y: Number(d.y) / sy } : {}),
        ...(d.width !== undefined ? { width: Number(d.width) / sx } : {}),
        ...(d.fontSize !== undefined ? { fontSize: Number(d.fontSize) / sx } : {}),
      } } : {}),
    };
  }
  return out;
}
// A design saved before geometry stamping, with the element
// already moved, has no stamp to return to. Rebuild its field
// template canonically for this board and take that element's
// composition geometry (cached; one reset press only).
const canonicalFieldCache = new Map();
function canonicalFieldGeometry(item, boardDims) {
  const t = FIELD_TEMPLATES.find(x =>
    String(item.id || '').startsWith(`${x.id}-`));
  if (!t) return null;
  const [W, CH] = boardDims ? String(boardDims).split('x').map(Number)
    : [900, fieldTemplateCanvasHeight(t)];
  if (!(W > 0) || !(CH > 0)) return null;
  const key = `${t.id}|${W}x${CH}`;
  if (!canonicalFieldCache.has(key)) {
    const fitted = fitFieldTemplatePanels(
      fitFieldTemplatePanels(buildFieldTemplateItems(t, {}), W, CH), W, CH);
    canonicalFieldCache.set(key, new Map(fitted.map(x => [x.id, x])));
  }
  const canon = canonicalFieldCache.get(key).get(item.id);
  if (!canon) return null;
  const patch = geometryPatch(item, canon, 'canonical');
  if (!patch) return null;
  // The fit running on this same update must not re-stack /
  // glyph-shrink the element just returned to canonical place
  // (a legacy moved title had already polluted its neighbours'
  // bases). Mark it preserved for this board, with the canonical
  // classic base/scale so board growth still scales it rightly.
  const sx = W / 900, sy = CH / fieldTemplateCanvasHeight(t);
  return { ...patch, userMovedElement: true,
    userMovedShape: item.type === 'shape',
    effectDefaults: { ...(item.effectDefaults || {}),
      geometry: { x: patch.x, y: patch.y, width: patch.width,
        ...(patch.height !== undefined ? { height: patch.height } : {}),
        ...(patch.fontSize !== undefined ? { fontSize: patch.fontSize } : {}),
        opacity: patch.opacity ?? 1, boardDims: `${W}x${CH}` } },
    portraitFitV: 9, portraitFitDims: `${W}x${CH}`,
    ...(t.style === 'classic' ? { classicScale: sx, classicScaleY: sy,
      classicBase: { x: patch.x / sx, y: patch.y / sy, width: patch.width / sx,
        ...(patch.height !== undefined ? { height: patch.height / sy } : {}),
        ...(patch.fontSize !== undefined ? { fontSize: patch.fontSize / sx } : {}),
        ...(canon.strokeWidth !== undefined
          ? { strokeWidth: Number(canon.strokeWidth) / sx } : {}) } } : {}) };
}
export function originalElementGeometry(item, boardDims) {
  if (!item || typeof item !== 'object') return null;
  const stamped = item.effectDefaults?.geometry;
  if (stamped && (!boardDims || !stamped.boardDims
      || String(stamped.boardDims) === String(boardDims))) {
    const patch = geometryPatch(item, stamped, 'stamped');
    if (patch) return patch;
  }
  const canonical = canonicalFieldGeometry(item, boardDims);
  if (canonical) return canonical;
  if (item.type === 'text' && item.textDefaults) {
    const patch = geometryPatch(item, item.textDefaults, 'baseline');
    if (patch) return patch;
  }
  if (stamped) {
    const patch = geometryPatch(item, stamped, 'fallback');
    if (patch) return patch;
  }
  for (const t of PAPER_TEMPLATES) {
    const f = t.items.find(x => x.id === item.id && x.type === item.type);
    if (f) return geometryPatch(item, f, 'library');
  }
  const activity = {
    brand: { x: 110, y: 65, width: 680, fontSize: 92 },
    sub: { x: 100, y: 175, width: 700, fontSize: 32 },
    offer: { x: 270, y: 238, width: 360, fontSize: 23 },
  }[item.id];
  if (activity && item.type === 'text')
    return geometryPatch(item, activity, 'library');
  const id = String(item.id || '');
  const creation = /^shape\d{10,}$/.test(id) ? { x: 350, y: 90, width: 200, height: 120 }
    : /^txt\d{10,}$/.test(id) ? { x: 280, y: 120, width: 340, fontSize: 42 }
    : /^img\d{10,}$/.test(id) ? { x: 300, y: 60, width: 280, height: 180 }
    : /^location-qr\d{10,}$/.test(id) ? { x: 350, y: 80, width: 180, height: 180 }
    : null;
  return creation ? geometryPatch(item, creation, 'creation') : null;
}
export function originalShapeGeometry(item, boardDims) {
  return originalElementGeometry(item, boardDims);
}
export function elementEffectDefaults(item, boardDims) {
  const geometry = originalElementGeometry(item, boardDims);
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
export function elementResetPlan(item, boardDims) {
  const patch = elementEffectDefaults(item, boardDims);
  const current = {
    rotation: Number(item?.rotation) || 0,
    opacity: item?.opacity ?? 1,
    shadowBlur: Number(item?.shadowBlur) || 0,
    shadowColor: item?.shadowColor || '#000000',
    stroke: item?.stroke || '',
    strokeWidth: Number(item?.strokeWidth) || 0,
    x: Number(item?.x) || 0, y: Number(item?.y) || 0,
    width: Number(item?.width) || 0, height: Number(item?.height) || 0,
    fontSize: Number(item?.fontSize) || 0,
    scaleX: item?.scaleX ?? 1, scaleY: item?.scaleY ?? 1,
    userMovedElement: !!item?.userMovedElement,
    userMovedShape: !!item?.userMovedShape,
    userMovedPanel: !!item?.userMovedPanel,
    userSizedPanel: !!item?.userSizedPanel,
    classicBase: item?.classicBase,
    portraitFitV: item?.portraitFitV,
    portraitFitDims: item?.portraitFitDims,
  };
  const changed = Object.keys(patch).some(k =>
    JSON.stringify(current[k]) !== JSON.stringify(patch[k]));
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
// original, opacity full, shadow off. 0.7.43: its first
// position/size return too, like element reset; other elements
// are never touched.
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
export function shapeStyleDefaults(item, primaryColor, boardDims) {
  const geometry = originalShapeGeometry(item, boardDims);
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
    rotation: 0, opacity: 1, shadowBlur: 0, shadowColor: '#000000',
    ...(geometry || {}),
  };
}
export function resetShapeStyle(item, primaryColor) {
  return { ...item, ...shapeStyleDefaults(item, primaryColor) };
}
// Changed/already plan for an honest notice in every mode.
export function shapeResetPlan(item, primaryColor, boardDims) {
  const patch = shapeStyleDefaults(item, primaryColor, boardDims);
  const current = {
    fill: item?.fill, gradientStops: item?.gradientStops ?? null,
    gradientPreset: item?.gradientPreset ?? null,
    gradientDirection: item?.gradientDirection ?? null,
    gradientStart: item?.gradientStart ?? null,
    gradientEnd: item?.gradientEnd ?? null,
    stroke: item?.stroke || '', strokeWidth: Number(item?.strokeWidth) || 0,
    rotation: Number(item?.rotation) || 0,
    opacity: item?.opacity ?? 1, shadowBlur: Number(item?.shadowBlur) || 0,
    shadowColor: item?.shadowColor || '#000000',
    x: Number(item?.x) || 0, y: Number(item?.y) || 0,
    width: Number(item?.width) || 0, height: Number(item?.height) || 0,
    scaleX: item?.scaleX ?? 1, scaleY: item?.scaleY ?? 1,
    userMovedElement: !!item?.userMovedElement,
    userMovedShape: !!item?.userMovedShape,
    userMovedPanel: !!item?.userMovedPanel,
    userSizedPanel: !!item?.userSizedPanel,
    classicBase: item?.classicBase,
    portraitFitV: item?.portraitFitV,
    portraitFitDims: item?.portraitFitDims,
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
