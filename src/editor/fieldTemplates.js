// Field-specific templates (0.6.3, Hilal 2026-12-21: «لكن اريد
// أحدث موضات وايضا اضافة اشياء قديمه كلاسيكيه»). Until now the
// print fields only changed print settings; the same 44 templates
// showed for every field. Now each of the five print fields carries
// its own templates: two latest-fashion modern designs (bold
// minimal, dark/gold, gradient, neon accent, large typography) and
// two classic old/vintage designs (ornate double frames, heritage
// colours, traditional Naskh typography feel). Offline only:
// bundled fonts (Alexandria/Cairo modern, Noto Naskh Arabic
// classic), shapes and gradients already in the editor, no assets.
import { tr } from '../i18n.js';
import { stampTextDefaults } from './templates.js';
import { estimatedTextLines } from './boardOrientation.js';
import { companyLine } from './companyLine.js';

export const FIELD_TEMPLATES = [
  // لافتات ولوحات — shop signage, large landscape.
  { id: 'field-sign-modern-neon', field: 'sign', style: 'modern', layout: 0, w: 300, h: 100,
    name: tr('لافتة نيون عصرية'), tag: tr('أحدث موضة · داكن ونيون'), bg: '#0b1020', gold: '#22d3ee', accent: '#f472b6',
    title: tr('اسم المحل'), sub: tr('اكتب نشاطك التجاري هنا'), offer: tr('عروض مميزة') },
  { id: 'field-sign-modern-gold', field: 'sign', style: 'modern', layout: 1, w: 300, h: 100,
    name: tr('لافتة ذهبية داكنة'), tag: tr('أحدث موضة · أسود وذهبي'), bg: '#111111', gold: '#e7c66d', accent: '#b45309',
    title: tr('اسم المحل'), sub: tr('اكتب نشاطك التجاري هنا'), offer: tr('تشكيلات جديدة') },
  { id: 'field-sign-classic-heritage', field: 'sign', style: 'classic', layout: 0, w: 300, h: 100,
    name: tr('لافتة تراثية مزخرفة'), tag: tr('كلاسيكي قديم · إطار مزدوج'), bg: '#2b1d12', gold: '#d6b477', accent: '#8b5e34',
    title: tr('اسم المحل'), sub: tr('اكتب نشاطك التجاري هنا'), offer: tr('أهلاً وسهلاً') },
  { id: 'field-sign-classic-light', field: 'sign', style: 'classic', layout: 1, w: 300, h: 100,
    name: tr('لافتة كلاسيكية فاتحة'), tag: tr('كلاسيكي قديم · عاجي وبني'), bg: '#f2eadb', gold: '#79552d', accent: '#a16207',
    title: tr('اسم المحل'), sub: tr('اكتب نشاطك التجاري هنا'), offer: tr('تواصل معنا') },
  // بنرات وإعلانات — banners, large landscape.
  { id: 'field-banner-modern-gradient', field: 'banner', style: 'modern', layout: 0, w: 300, h: 100,
    name: tr('بنر تدرج جريء'), tag: tr('أحدث موضة · تدرج لوني'), bg: '#1e1b4b', gold: '#f0abfc', accent: '#22d3ee',
    title: tr('عنوان الإعلان'), sub: tr('اكتب تفاصيل العرض هنا'), offer: tr('عروض مميزة') },
  { id: 'field-banner-modern-minimal', field: 'banner', style: 'modern', layout: 1, w: 300, h: 100,
    name: tr('بنر بسيط كبير'), tag: tr('أحدث موضة · خط كبير بسيط'), bg: '#f8fafc', gold: '#0f172a', accent: '#f59e0b',
    title: tr('عنوان الإعلان'), sub: tr('اكتب تفاصيل العرض هنا'), offer: tr('تشكيلات جديدة') },
  { id: 'field-banner-classic-festive', field: 'banner', style: 'classic', layout: 0, w: 300, h: 100,
    name: tr('بنر احتفالي قديم'), tag: tr('كلاسيكي قديم · ألوان تراثية'), bg: '#450a0a', gold: '#fbbf24', accent: '#b45309',
    title: tr('عنوان الإعلان'), sub: tr('اكتب تفاصيل العرض هنا'), offer: tr('أهلاً وسهلاً') },
  { id: 'field-banner-classic-frame', field: 'banner', style: 'classic', layout: 1, w: 300, h: 100,
    name: tr('بنر تراثي بإطار'), tag: tr('كلاسيكي قديم · إطار مزخرف'), bg: '#fef3c7', gold: '#92400e', accent: '#b45309',
    title: tr('عنوان الإعلان'), sub: tr('اكتب تفاصيل العرض هنا'), offer: tr('تواصل معنا') },
  // أقمشة وملابس — fabric, square-ish.
  { id: 'field-fabric-modern-minimal', field: 'fabric', style: 'modern', layout: 0, w: 100, h: 100,
    name: tr('قماش عصري بسيط'), tag: tr('أحدث موضة · بسيط وجريء'), bg: '#111827', gold: '#f9fafb', accent: '#38bdf8',
    title: tr('اسم العلامة'), sub: tr('اكتب وصف التصميم هنا'), offer: tr('تشكيلات جديدة') },
  { id: 'field-fabric-modern-gradient', field: 'fabric', style: 'modern', layout: 1, w: 100, h: 100,
    name: tr('قماش تدرج حديث'), tag: tr('أحدث موضة · تدرج ونيون'), bg: '#312e81', gold: '#e0e7ff', accent: '#f472b6',
    title: tr('اسم العلامة'), sub: tr('اكتب وصف التصميم هنا'), offer: tr('عروض مميزة') },
  { id: 'field-fabric-classic-embroidered', field: 'fabric', style: 'classic', layout: 0, w: 100, h: 100,
    name: tr('قماش مطرز تراثي'), tag: tr('كلاسيكي قديم · زخرفة تراثية'), bg: '#3f2d20', gold: '#e7c66d', accent: '#b45309',
    title: tr('اسم العلامة'), sub: tr('اكتب وصف التصميم هنا'), offer: tr('أهلاً وسهلاً') },
  { id: 'field-fabric-classic-ornate', field: 'fabric', style: 'classic', layout: 1, w: 100, h: 100,
    name: tr('قماش كلاسيكي مزخرف'), tag: tr('كلاسيكي قديم · إطار مزدوج'), bg: '#f5efe0', gold: '#7c4a21', accent: '#a16207',
    title: tr('اسم العلامة'), sub: tr('اكتب وصف التصميم هنا'), offer: tr('تواصل معنا') },
  // استيكر وملصقات — stickers, small square.
  { id: 'field-sticker-modern-neon', field: 'sticker', style: 'modern', layout: 0, w: 10, h: 10,
    name: tr('ملصق نيون عصري'), tag: tr('أحدث موضة · داكن ونيون'), bg: '#0f172a', gold: '#22d3ee', accent: '#f472b6',
    title: tr('اسم المنتج'), sub: tr('وصف مختصر ومميز للمنتج'), offer: tr('عروض مميزة') },
  { id: 'field-sticker-modern-gradient', field: 'sticker', style: 'modern', layout: 1, w: 10, h: 10,
    name: tr('ملصق تدرج عصري'), tag: tr('أحدث موضة · تدرج جريء'), bg: '#581c87', gold: '#fae8ff', accent: '#fb923c',
    title: tr('اسم المنتج'), sub: tr('وصف مختصر ومميز للمنتج'), offer: tr('تشكيلات جديدة') },
  { id: 'field-sticker-classic-stamp', field: 'sticker', style: 'classic', layout: 0, w: 10, h: 10,
    name: tr('ملصق ختم قديم'), tag: tr('كلاسيكي قديم · ختم تراثي'), bg: '#f4ead7', gold: '#8b4d32', accent: '#b45309',
    title: tr('اسم المنتج'), sub: tr('وصف مختصر ومميز للمنتج'), offer: tr('أهلاً وسهلاً') },
  { id: 'field-sticker-classic-frame', field: 'sticker', style: 'classic', layout: 1, w: 10, h: 10,
    name: tr('ملصق تراثي بإطار'), tag: tr('كلاسيكي قديم · إطار مزدوج'), bg: '#292018', gold: '#d6b477', accent: '#8b5e34',
    title: tr('اسم المنتج'), sub: tr('وصف مختصر ومميز للمنتج'), offer: tr('تواصل معنا') },
  // مطبوعات ورقية — paper, A4.
  { id: 'field-paper-modern-flyer', field: 'paper', style: 'modern', layout: 0, w: 21, h: 29.7,
    name: tr('منشور عصري جريء'), tag: tr('أحدث موضة · A4 عمودي'), bg: '#0f172a', gold: '#facc15', accent: '#38bdf8',
    title: tr('عنوان الإعلان'), sub: tr('اكتب تفاصيل العرض هنا'), offer: tr('عروض مميزة') },
  { id: 'field-paper-modern-ad', field: 'paper', style: 'modern', layout: 1, w: 21, h: 29.7,
    name: tr('إعلان ورقي حديث'), tag: tr('أحدث موضة · بسيط وفاتح'), bg: '#f8fafc', gold: '#111827', accent: '#f59e0b',
    title: tr('عنوان الإعلان'), sub: tr('اكتب تفاصيل العرض هنا'), offer: tr('تشكيلات جديدة') },
  { id: 'field-paper-classic-certificate', field: 'paper', style: 'classic', layout: 0, w: 29.7, h: 21,
    name: tr('شهادة كلاسيكية'), tag: tr('كلاسيكي قديم · A4 أفقي'), bg: '#fdf8ec', gold: '#8a6d3b', accent: '#b45309',
    title: tr('شهادة تقدير'), sub: tr('تُمنح هذه الشهادة إلى'), offer: tr('الاسم والتوقيع') },
  { id: 'field-paper-classic-invite', field: 'paper', style: 'classic', layout: 1, w: 21, h: 29.7,
    name: tr('دعوة تراثية قديمة'), tag: tr('كلاسيكي قديم · إطار مزخرف'), bg: '#f7efe0', gold: '#7c4a21', accent: '#a16207',
    title: tr('دعوة كريمة'), sub: tr('يسرّنا دعوتكم لحضور'), offer: tr('أهلاً وسهلاً') },
];

export function fieldTemplatesFor(fieldId) {
  return FIELD_TEMPLATES.filter((t) => t.field === fieldId);
}
export function fieldTemplateById(id) {
  return FIELD_TEMPLATES.find((t) => t.id === id) || null;
}
// Board height (logical units, width 900) the template applies on,
// same rule as the editor: max(300, 900*h/w).
export function fieldTemplateCanvasHeight(t) {
  return Math.max(300, Math.round(900 * t.h / t.w));
}

const R = (n) => Math.round(n);


// 0.6.9, Hilal's PDF: offer text longer than its pill overflowed
// to the right and the pill looked small/dark behind it. The pill
// was fixed 280 wide while the word is editable. Now the pill
// auto-sizes to the measured/estimated glyph width plus padding,
// centred on the design (450), in the editor and PDF; saved
// designs are repaired by fitFieldTemplatePanels. Glyph width is
// deliberately overestimated (bold Arabic renders wider than the
// plain advance), never underestimated, so text cannot overflow.
export function estimatedOfferGlyphWidth(text, fontSize) {
  let em = 0;
  for (const ch of String(text || '')) {
    if (/[\u064B-\u065F\u0670]/.test(ch)) continue; // diacritics: no advance
    else if (ch === ' ' || '·.,:;|/\\-()'.includes(ch)) em += 0.34;
    else if (/[\u0600-\u06FF]/.test(ch)) em += 0.58;
    else em += 0.58;
  }
  return em * (Number(fontSize) || 27);
}
export function offerPillGeometry(offer) {
  const desired = Number(offer?.pillBaseFontSize) || Number(offer?.fontSize) || 27;
  const widthAt = (font) => Math.ceil(
    estimatedOfferGlyphWidth(offer?.text, font) * 1.12 + Math.max(64, font * 2.4));
  let fontSize = desired;
  let width = Math.max(280, widthAt(fontSize));
  // Very long words: shrink the offer font (remembering the
  // desired size in pillBaseFontSize so shortening the word
  // restores it) until pill + padding fit the design width.
  while (width > 820 && fontSize > 14) { fontSize -= 1; width = Math.max(280, widthAt(fontSize)); }
  width = Math.min(820, width);
  if (width % 2) width += 1; // even width: exact design centre
  const height = Math.max(52, R(fontSize * 1.2 + 20));
  return { x: R(450 - width / 2), width, height, radius: R(height / 2),
    fontSize, pillBaseFontSize: fontSize < desired ? desired : undefined };
}

// Fresh editable items every application (deep-built, library never
// mutated). Company name/contact are inserted when present, like
// the paper templates; placeholders otherwise. Texts carry their
// stamped defaults so «إعادة ضبط» restores the template words.
export function buildFieldTemplateItems(t, company = {}) {
  const H = fieldTemplateCanvasHeight(t);
  const modern = t.style === 'modern';
  const font = modern ? 'Alexandria' : 'Noto Naskh Arabic';
  const subFont = modern ? 'Cairo' : 'Noto Naskh Arabic';
  const dark = !['#f2eadb', '#f8fafc', '#fef3c7', '#f5efe0', '#f4ead7', '#fdf8ec', '#f7efe0'].includes(t.bg);
  const body = dark ? '#fff7e6' : '#333333';
  const id = (part) => `${t.id}-${part}`;
  const items = [];
  const shape = (part, shapeKind, x, y, width, height, extra = {}) => {
    items.push({ id: id(part), type: 'shape', shapeKind, x: R(x), y: R(y),
      width: R(width), height: R(height), fill: t.gold, stroke: t.gold, strokeWidth: 0, ...extra });
  };
  const text = (part, value, x, y, width, fontSize, extra = {}) => {
    const item = { id: id(part), type: 'text', text: value, x: R(x), y: R(y), width: R(width),
      fontSize: R(fontSize), fontFamily: font, align: 'center', lineHeight: 1.2,
      letterSpacing: 0, fill: t.gold, bold: true, ...extra };
    let guard = 0;
    while (estimatedTextLines(item) > 1 && item.fontSize > 14 && guard++ < 80) item.fontSize -= 1;
    items.push(item);
    return item;
  };

  const tall = H >= 600;
  const hasContact = !!(String(company.phone || '').trim() || String(company.website || '').trim());
  const titleSize = tall ? 92 : 84;
  const titleY = tall ? H * 0.30 : hasContact ? 42 : modern && t.layout === 0 ? H * 0.25 : H * 0.18;
  const subY = titleY + titleSize * 1.35;
  const offerY = hasContact && !tall ? H - 108 : Math.min(H - 64, subY + (tall ? 120 : 58));

  if (modern) {
    // Latest fashion: gradient panel, neon accent bar/circle,
    // large bold typography, offer pill.
    if (t.layout === 0) {
      shape('panel', 'rectangle', 0, 0, 900, H * 0.16, {
        fill: t.accent, stroke: t.accent,
        gradientStops: [0, t.accent, 1, t.gold], gradientPreset: 'custom', gradientDirection: 'horizontal' });
      shape('bar', 'rectangle', 350, H * 0.16 + 14, 200, 8, { fill: t.accent, stroke: t.accent, radius: 4 });
      shape('dot', 'ellipse', 790, H - 92, 64, 64, { fill: t.accent, stroke: t.accent, opacity: 0.85 });
    } else {
      shape('panel', 'rectangle', 0, H * 0.84, 900, H * 0.16, {
        fill: t.accent, stroke: t.accent,
        gradientStops: [0, t.gold, 1, t.accent], gradientPreset: 'custom', gradientDirection: 'horizontal' });
      shape('bar', 'rectangle', 60, H * 0.12, 120, 10, { fill: t.accent, stroke: t.accent, radius: 5 });
      shape('dot', 'ellipse', 46, H * 0.12 + 34, 44, 44, { fill: t.gold, stroke: t.gold, opacity: 0.9 });
    }
  } else {
    // Classic old: ornate double frame, corner stars, rule lines,
    // heritage colours and Naskh typography.
    const m = tall ? 42 : 22;
    shape('frame-outer', 'rectangle', m, m, 900 - 2 * m, H - 2 * m,
      { fill: 'transparent', stroke: t.gold, strokeWidth: 5 });
    shape('frame-inner', 'rectangle', m + 16, m + 16, 900 - 2 * m - 32, H - 2 * m - 32,
      { fill: 'transparent', stroke: t.accent, strokeWidth: 2 });
    for (const [part, cx, cy] of [['star-tl', m, m], ['star-tr', 900 - m, m],
        ['star-bl', m, H - m], ['star-br', 900 - m, H - m]])
      shape(part, 'star', cx - 17, cy - 17, 34, 34, { fill: t.accent, stroke: t.accent });
    shape('rule-top', 'line', 300, titleY - 34, 300, 1, { fill: t.accent, stroke: t.accent, strokeWidth: 3 });
    shape('rule-bottom', 'line', 300, offerY - 26, 300, 1, { fill: t.accent, stroke: t.accent, strokeWidth: 3 });
  }

  const companyName = String(company.name || '').trim();
  const title = companyName && t.field !== 'paper' ? companyName : t.title;
  text('title', title, 90, titleY, 720, titleSize);
  text('sub', t.sub, 110, subY, 680, tall ? 36 : 31,
    { fontFamily: subFont, fill: body });
  if (modern) {
    const g = offerPillGeometry({ text: t.offer, fontSize: 27 });
    shape('pill', 'rectangle', g.x, offerY - R((g.height - g.fontSize * 1.2) / 2), g.width, g.height,
      { fill: t.accent, stroke: t.accent, radius: g.radius });
    text('offer', t.offer, g.x, offerY, g.width, g.fontSize, { fill: '#ffffff' });
  } else {
    text('offer', t.offer, 270, offerY, 360, 30, { fill: t.accent });
  }
  // Contact line from saved company data (all fields), else a
  // generic editable line on tall boards only.
  const contact = companyLine([
    { label: tr('الهاتف:'), value: String(company.phone || '').trim() },
    { label: tr('الموقع:'), value: String(company.website || '').trim() },
  ].filter((f) => f.value));
  if (contact) {
    text('contact', contact, 110, tall ? offerY + 110 : H - 40, 680, tall ? 24 : 20,
      { fontFamily: subFont, fill: body, bold: false });
  } else if (tall) {
    text('detail', tr('اكتب التفاصيل هنا'), 160, offerY + 110, 580, 28,
      { fontFamily: subFont, fill: body, bold: false });
  }
  return items.map(stampTextDefaults);
}

// 0.6.4, Hilal 2026-12-21: «اللون العلوي لايذهب مع العرض» — the
// top gradient band of a modern field template stopped short when
// the frame grew (fabric 100x100 at 150%: canvas wider/taller than
// the base 900xH the template was built on, band still 900 wide).
// Full-width/full-frame decorative panels must follow the grown
// frame: modern top/bottom gradient panel spans the whole canvas
// width (height keeps its base 16% proportion, anchored to the
// template height so growth/zoom never sinks it onto the title),
// its accent bar/dot keep
// their centred/corner places, and the classic double frame, corner
// stars and centred rules follow the frame edges. Recognised by the
// template element ids, so a design already saved with a short band
// is repaired on load/growth without re-applying the template.
// Texts (except the offer word's pill fit) and user elements are
// untouched; returns the same
// array when nothing needs to move.
export function fitFieldTemplatePanels(items, canvasWidth, canvasHeight) {
  const W = Math.max(1, Number(canvasWidth) || 900);
  const CH = Math.max(1, Number(canvasHeight) || 300);
  // 0.6.9: pill/offer pair geometry from the offer word itself.
  const pillPatches = new Map();
  for (const it of items || []) {
    if (!it || it.type !== 'text' || typeof it.id !== 'string' || !it.id.endsWith('-offer')) continue;
    const t = FIELD_TEMPLATES.find((x) => it.id === `${x.id}-offer`);
    if (!t || t.style !== 'modern') continue;
    if (!(items || []).some((x) => x && x.id === `${t.id}-pill`)) continue;
    const g = offerPillGeometry(it);
    pillPatches.set(`${t.id}-pill`, { x: g.x, y: R((Number(it.y) || 0) - (g.height - g.fontSize * 1.2) / 2),
      width: g.width, height: g.height, radius: g.radius, fill: t.accent, stroke: t.accent });
    pillPatches.set(it.id, { x: g.x, width: g.width, fontSize: g.fontSize,
      pillBaseFontSize: g.pillBaseFontSize });
  }
  let changed = false;
  const next = (items || []).map((it) => {
    if (it && pillPatches.has(it.id)) {
      const patch = pillPatches.get(it.id);
      const same = Object.entries(patch).every(([k, v]) => v === undefined ? it[k] === undefined : it[k] === v);
      if (same) return it;
      changed = true;
      const out = { ...it, ...patch };
      if (patch.pillBaseFontSize === undefined) delete out.pillBaseFontSize;
      return out;
    }
    if (!it || it.type !== 'shape' || typeof it.id !== 'string') return it;
    const t = FIELD_TEMPLATES.find((x) => it.id.startsWith(`${x.id}-`));
    if (!t) return it;
    const part = it.id.slice(t.id.length + 1);
    const H = fieldTemplateCanvasHeight(t);
    const tall = H >= 600;
    const m = tall ? 42 : 22;
    let patch = null;
    if (part === 'panel' && t.style === 'modern') {
      // 0.6.7, Hilal at 175%: vertical geometry is anchored to the
      // template's base height H, never the grown canvas height.
      // Texts stay at base coordinates when the frame grows, so a
      // band sized 16% of the grown height grew too tall and its
      // accent bar sank onto the title. Width still spans the
      // whole grown frame; height/position keep base proportion.
      patch = t.layout === 0
        ? { x: 0, y: 0, width: W, height: R(H * 0.16) }
        : { x: 0, y: R(H * 0.84), width: W, height: R(H * 0.16) };
    } else if (part === 'bar' && t.style === 'modern') {
      // 0.6.8, Hilal's PDF: accent bar at the far right edge, not
      // centred under the band. Centring it on the GROWN canvas
      // width was wrong: texts/pill stay centred on the base
      // 900-wide design (centre 450) when the frame grows, and
      // PDF auto-fit centres those content bounds, so a bar at
      // the grown centre (787 at 175%) landed at the page's right
      // edge. The bar centres on the design itself (450) at every
      // width, in the editor and in PDF; saved designs carrying
      // the misplaced bar are repaired here on load/restore/import.
      patch = t.layout === 0
        ? { x: 350, y: R(H * 0.16) + 14, width: 200, height: 8 }
        : { x: 60, y: R(H * 0.12), width: 120, height: 10 };
    } else if (part === 'dot' && t.style === 'modern') {
      patch = t.layout === 0
        ? { x: W - 110, y: H - 92, width: 64, height: 64 }
        : { x: 46, y: R(H * 0.12) + 34, width: 44, height: 44 };
    } else if (part === 'frame-outer' && t.style === 'classic') {
      patch = { x: m, y: m, width: W - 2 * m, height: CH - 2 * m };
    } else if (part === 'frame-inner' && t.style === 'classic') {
      patch = { x: m + 16, y: m + 16, width: W - 2 * m - 32, height: CH - 2 * m - 32 };
    } else if (part.startsWith('star-') && t.style === 'classic') {
      const cx = part.endsWith('l') ? m : W - m;
      const cy = part.includes('-t') ? m : CH - m;
      patch = { x: cx - 17, y: cy - 17, width: 34, height: 34 };
    } else if ((part === 'rule-top' || part === 'rule-bottom') && t.style === 'classic') {
      // Same 0.6.8 centre rule as the modern bar: rules centre
      // on the base design (450), not the grown canvas.
      patch = { x: 300, width: 300 };
    }
    if (!patch) return it;
    if (Object.entries(patch).every(([k, v]) => Number(it[k]) === v)) return it;
    changed = true;
    return { ...it, ...patch };
  });
  return changed ? next : items;
}
