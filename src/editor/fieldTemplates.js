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
import { companyLine, isolateValue } from './companyLine.js';

// 0.7.10, Hilal «اصلحيهم»: shadda + its stroke on the second
// title line rose into the first line at lineHeight 1.2.
// Arabic text (all templates, saved designs too) keeps enough
// line spacing for diacritics; stack spacing below then pushes
// following lines clear. Editor and PDF share these items.
export function arabicLineHeightFloor(item) {
  const text = String(item?.text || '');
  if (!/[\u0600-\u06FF]/.test(text)) return 0;
  // 0.7.29, Hilal banner portrait: the shadda stroke still
  // touched the word above. Measured cause: his title carries
  // NO diacritic codepoint and NO explicit newline — it wraps
  // by width, and the visible shadda is built into the الله
  // ligature glyph itself, so the old floor (diacritic or
  // explicit newline only) never applied and lines rendered at
  // 1.2, touching. Alexandria render proof: plain two-line
  // title at 1.2 reproduces his screenshot exactly; at 1.55
  // the shadda separates, at 1.95 it is clear.
  // 0.7.30, Hilal: at 1.95 a gap opened between the two
  // words — close the gap without the stroke touching.
  // Measured ink extents (Alexandria 800, worst bundled
  // face): zero gap at 1.60, a clear 0.10em gap at 1.70,
  // which closes 0.25em of the 1.95 gap.
  const diacritic = /[\u064B-\u065F\u0670]/.test(text)
    || /الله|ﷲ/.test(text);
  // Bold Arabic/Naskh glyphs render wider than the 0.52em
  // estimate, so a title estimated at 85% of its box can still
  // wrap on the phone; treat that as multiline for spacing.
  let em = 0;
  // Cairo body text renders narrower than Alexandria/Naskh
  // display faces; one factor for both floored single-line
  // sub lines and pushed the stack apart (0.7.29).
  const arabicEm = /Cairo/.test(String(item?.fontFamily || '')) ? 0.5 : 0.58;
  for (const ch of text) {
    if (/[\u064B-\u065F\u0670]/.test(ch)) continue;
    em += ch === ' ' ? 0.3 : /[\u0600-\u06FF]/.test(ch) ? arabicEm : 0.55;
  }
  const multiline = /\r?\n/.test(text) || estimatedTextLines(item) > 1
    || (Number(item?.width) > 0 && Number(item?.fontSize) > 0
      && em * Number(item.fontSize) > Number(item.width));
  // 0.7.12: floor 1.75 diacritic / 1.55 plain multiline.
  // 0.7.25: diacritic floor 1.95.
  // 0.7.29: wrapped Arabic multiline (no diacritic) floor 1.55;
  // a ligature/diacritic word that can wrap keeps the floor
  // even before the stack scales its font up into wrapping.
  // 0.7.30: diacritic floor 1.95 -> 1.7 (gap closed, stroke
  // still separated by a measured 0.10em).
  if (diacritic) return multiline || /\s/.test(text.trim()) ? 1.7 : 0;
  return multiline ? 1.55 : 0;
}
// 0.7.50, Hilal «الخط ملتصق بالاسم لا استطيع تحريره»:
// the title line sat at title.y + 1.18em whatever the line
// height, so with the Arabic 1.55/1.7 floor the glyphs render
// lower in their box and the line crossed the name itself,
// and it was fixed/locked so he could not edit it. The line
// now sits below the rendered ink (ink top offset grows with
// line height) with a clear gap, above the sub line's ink,
// in every field/template/orientation; and it is an ordinary
// editable element (see build/fit below).
export function titleInkBottom(title) {
  const font = Number(title?.fontSize) || 24;
  const lh = Math.max(1.2, Number(title?.lineHeight) || 1.2,
    arabicLineHeightFloor(title || {}));
  // 0.7.53, Hilal «الخط تحت دعوه كالشريط الملون»: the wrap
  // estimate counted a one-line invitation title as two
  // lines, so its line sat a whole line-height below the
  // glyphs, detached like a separate band near the sub
  // line. Judge wrapping at rendered glyph width; a title
  // that truly wraps still counts every line.
  const width = Math.max(40, Number(title?.width) || 40);
  const lines = String(title?.text || '').split(/\r?\n/).reduce((sum, line) => {
    let em = 0;
    for (const ch of line) em += /[\u064B-\u065F\u0670]/.test(ch) ? 0
      : ch === ' ' || '·.,:;|/\\-()'.includes(ch) ? 0.28
      : /[\u0600-\u06FF]/.test(ch) ? 0.46 : 0.5;
    return sum + Math.max(1, Math.ceil(em * font / width - 0.02));
  }, 0);
  return (Number(title?.y) || 0)
    + font * ((lh - 1) / 2 + (Math.max(1, lines) - 1) * lh + 0.98);
}
export function titleRuleY(title, sub) {
  const font = Number(title?.fontSize) || 24;
  let y = titleInkBottom(title) + Math.max(14, font * 0.24); // 0.7.53: clear gap, still the title's line not a detached band
  if (sub && Number(sub.y) > Number(title?.y)) {
    const subFont = Number(sub.fontSize) || 24;
    const subInkTop = (Number(sub.y) || 0) + subFont * 0.12;
    // Keep a clear gap above the sub line too; if the stack is
    // tight the line centres in the free gap instead of
    // touching either word.
    const maxY = subInkTop - Math.max(8, subFont * 0.28);
    if (y > maxY) y = Math.max(titleInkBottom(title) + 8,
      (titleInkBottom(title) + subInkTop) / 2);
  }
  return R(y);
}
// 0.7.53: deliberate geometry = userMoved flags AND a
// place deviating from its stamped/classic base (auto-fit
// commits stamp flags on canonical geometry too).
export function deliberateMovedItem(it, W = 900, CH = 0) {
  if (!it || !(it.userMovedElement || it.userMovedShape)) return false;
  if (it.classicBase?.userMoved || it.effectDefaults?.geometry?.userMoved)
    return true;
  const prev = Number(it.classicScale) || 1;
  const prevY = Number(it.classicScaleY) || prev;
  const dev = (b, sx, sy) => ['x', 'y', 'width', 'fontSize', 'height']
    .some((k) => Number.isFinite(b[k])
      && Math.abs((Number(it[k]) || 0) - b[k] * (k === 'y' || k === 'height' ? sy : sx)) > 1.5);
  const base = it.classicBase;
  if (base && [base.x, base.y, base.width].every(Number.isFinite))
    return dev(base, prev, prevY);
  const g = it.effectDefaults?.geometry;
  if (g && [g.x, g.y, g.width].every(Number.isFinite)
      && (!g.boardDims || !CH || g.boardDims === `${W}x${CH}`))
    return dev(g, 1, 1);
  return true;
}
export function repairArabicLineHeight(items, maxY = 0, W = 900) {
  let changed = false;
  const next = (items || []).map((it) => {
    if (!it || it.type !== 'text') return it;
    const cur = Number(it.lineHeight) || 0;
    // 0.7.30: a saved lineHeight of exactly 1.95 is the old
    // auto floor that opened the gap Hilal reported; bring it
    // down to the new floor (plain Arabic: the 1.55 multiline
    // floor). A larger value is his own measurement and stays.
    const lowerOld = cur === 1.95 && /[\u0600-\u06FF]/.test(String(it.text || ''));
    const floor = arabicLineHeightFloor(it) || (lowerOld ? 1.55 : 0);
    if (!floor || (cur >= floor && !lowerOld)) return it;
    changed = true;
    const td = Number(it.textDefaults?.lineHeight) || 0;
    return { ...it, lineHeight: floor,
      ...(it.textDefaults ? { textDefaults: { ...it.textDefaults,
        lineHeight: td === 1.95 ? floor : Math.max(floor, td) } } : {}) };
  });
  // No early return: the stack fit can reposition following
  // texts back against a floored title after the entry repair,
  // so the clearance push below must also run at final geometry
  // (0.7.29). It only pushes below Arabic floored texts.
  // Raising line spacing grows each text box downward; push any
  // following text that the growth now overlaps down by the same
  // amount (cascading), so no line sits on the next in any
  // template. Deliberate gaps larger than the growth stay.
  const out = next.map((it) => ({ ...it }));
  const isClassic = (it) => FIELD_TEMPLATES.some((t) => t.style === 'classic' && typeof it.id === 'string' && it.id.startsWith(`${t.id}-`));
  const texts = out.filter((it) => it.type === 'text' && !it.hidden)
    .sort((a, b) => (Number(a.y) || 0) - (Number(b.y) || 0));
  for (let i = 0; i < texts.length; i++) {
    const a = texts[i];
    const floored = !!arabicLineHeightFloor(a)
      || (/[\u0600-\u06FF]/.test(String(a.text || ''))
        && (Number(a.lineHeight) || 0) >= 1.55);
    if (!/[\u0600-\u06FF]/.test(String(a.text || ''))) continue;
    const lines = Math.max(1, estimatedTextLines(a)); // wrapped lines count, not only explicit breaks
    const aBottom = (Number(a.y) || 0) + lines * (Number(a.fontSize) || 24)
      * (Number(a.lineHeight) || 1.2);
    for (let j = i + 1; j < texts.length; j++) {
      const b = texts[j];
      const xOverlap = (Number(b.x) || 0) < (Number(a.x) || 0) + (Number(a.width) || 0)
        && (Number(a.x) || 0) < (Number(b.x) || 0) + (Number(b.width) || 0);
      const gap = floored ? Math.max(10, (Number(a.fontSize) || 24) * 0.3) : 3;
      // 0.7.53: clearance never pushes his deliberate place
      // (nor pushes a neighbour because he moved a line).
      const deliberateHere = (x) => deliberateMovedItem(x, W, maxY)
        && (x.classicBase?.userMoved
          || x.effectDefaults?.geometry?.boardDims === `${W}x${maxY}`);
      if (deliberateHere(a) || deliberateHere(b)) continue;
      if (xOverlap && (Number(b.y) || 0) < aBottom + gap - 2 && (Number(b.y) || 0) >= (Number(a.y) || 0)) {
        // Never push a following line off the board (classic
        // tall stacks): clearance yields to visibility there.
        const cap = maxY > 0 ? maxY - 10 : Infinity;
        const target = Math.min(Math.round(aBottom + gap), Math.floor(cap));
        if (target > (Number(b.y) || 0)) {
          const delta = target - (Number(b.y) || 0);
          b.y = target;
          changed = true;
          // The offer pill follows its word in the same fit, so
          // a second fit does not move the pill alone (0.7.29).
          if (typeof b.id === 'string' && b.id.endsWith('-offer')) {
            const pill = out.find((x) => x && x.id === b.id.replace(/-offer$/, '-pill'));
            if (pill) {
              pill.y = (Number(pill.y) || 0) + delta;
              if (pill.effectDefaults?.geometry)
                pill.effectDefaults = { ...pill.effectDefaults,
                  geometry: { ...pill.effectDefaults.geometry,
                    y: (Number(pill.effectDefaults.geometry.y) || 0) + delta } };
            }
          }
        }
      }
    }
  }
  return changed ? out : items;
}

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

// 0.7.0, Hilal 2026-12-22 classic fabric PDF at size 100: the
// double frame showed side gaps/offset segments mid-height and
// the title was pale lavender on cream (contrast ~1.4:1). Two
// repairs, all 10 classic field templates:
// (1) The frame is four FILLED bars per ring (not one stroked
// transparent rectangle) following the grown frame, and the
// classic content (title/sub/offer/contact/rules) scales and
// centres with it (Hilal at 175%: content sat small at the left
// inside a huge frame, editor and PDF), so every side is
// continuous from corner to corner at every width. Saved designs
// carrying the old stroked
// frame-outer/frame-inner rectangles are expanded into bars by
// fitFieldTemplatePanels on load/restore/import.
// (2) A classic title whose fill has <3:1 contrast on the
// template background is repaired to the template gold (every
// classic gold measures >=4.5:1 on its background); a deliberate
// readable colour is never touched.
// 0.7.1, Hilal 2026-12-22: frame repaired but title STILL pale
// lavender in PDF. His saved design is a hybrid — classic frame
// bars around texts carrying another template's ids/colours (the
// pale lavender is the modern-gradient title colour, in a sans
// font, not the classic Naskh title), so the 0.7.0 repair, keyed
// on the classic title id and a plain #rrggbb fill, never saw it.
// Decisive repair: any design containing a classic frame gets its
// title (title/brand part, else the largest text) forced to the
// classic gold/brown whenever its EFFECTIVE contrast on the
// classic background is <4.5:1 — every colour format (short/long
// hex, rgb/rgba, hsl/hsla, named), opacity blended over the
// background, and gradient stops (worst stop) included. A
// deliberate readable colour (>=4.5:1) is never touched.
const NAMED_COLOURS = { white: [255, 255, 255], black: [0, 0, 0],
  lavender: [230, 230, 250], gold: [255, 215, 0], brown: [165, 42, 42],
  beige: [245, 245, 220], ivory: [255, 255, 240], transparent: [0, 0, 0, 0] };
export function parseColour(value) {
  const s = String(value || '').trim().toLowerCase();
  if (NAMED_COLOURS[s]) { const c = NAMED_COLOURS[s]; return { r: c[0], g: c[1], b: c[2], a: c[3] ?? 1 }; }
  let m = /^#([0-9a-f]{3,8})$/.exec(s);
  if (m && [3, 4, 6, 8].includes(m[1].length)) {
    const h = m[1].length <= 4 ? [...m[1]].map((c) => c + c).join('') : m[1];
    return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16),
      b: parseInt(h.slice(4, 6), 16), a: h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1 };
  }
  m = /^rgba?\(([^)]+)\)$/.exec(s);
  if (m) {
    const p = m[1].split(/[,\s/]+/).filter(Boolean).map((v) =>
      v.endsWith('%') ? parseFloat(v) * 2.55 : parseFloat(v));
    if (p.length >= 3 && p.slice(0, 3).every(Number.isFinite))
      return { r: p[0], g: p[1], b: p[2], a: p.length > 3 && Number.isFinite(p[3]) ? (p[3] > 1 ? p[3] / 100 : p[3]) : 1 };
    return null;
  }
  m = /^hsla?\(([^)]+)\)$/.exec(s);
  if (m) {
    const p = m[1].split(/[,\s/]+/).filter(Boolean);
    const h = ((parseFloat(p[0]) % 360) + 360) % 360 / 360;
    const sat = parseFloat(p[1]) / 100, li = parseFloat(p[2]) / 100;
    if (![h, sat, li].every(Number.isFinite)) return null;
    const f = (n) => { const k = (n + h * 12) % 12;
      return li - sat * Math.min(li, 1 - li) * Math.max(-1, Math.min(k - 3, 9 - k, 1)); };
    const a = p.length > 3 ? parseFloat(p[3]) : 1;
    return { r: f(0) * 255, g: f(8) * 255, b: f(4) * 255, a: a > 1 ? a / 100 : a };
  }
  return null;
}
const luminance = ({ r, g, b }) => [r, g, b]
  .map((v) => { const c = Math.max(0, Math.min(255, v)) / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); })
  .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
export function contrastRatio(a, b) {
  const ca = parseColour(a), cb = parseColour(b);
  if (!ca || !cb) return null;
  const la = luminance(ca), lb = luminance(cb);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}
// Effective on-background contrast of a text item: gradient stops
// (worst), colour alpha and item opacity blended over background.
export function effectiveTextContrast(item, bg) {
  const base = parseColour(bg);
  if (!base) return null;
  const stops = Array.isArray(item?.gradientStops)
    ? item.gradientStops.filter((v) => typeof v === 'string') : [];
  const colours = stops.length ? stops : [item?.fill];
  let worst = Infinity;
  for (const value of colours) {
    const c = parseColour(value);
    if (!c) return null;
    const alpha = Math.max(0, Math.min(1, c.a * (Number(item?.opacity ?? 1) || 0)));
    const blended = { r: c.r * alpha + base.r * (1 - alpha),
      g: c.g * alpha + base.g * (1 - alpha), b: c.b * alpha + base.b * (1 - alpha) };
    const la = luminance(blended), lb = luminance(base);
    worst = Math.min(worst, (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05));
  }
  return worst === Infinity ? null : worst;
}
export function repairClassicTitleItems(items) {
  const list = items || [];
  // Classic context from frame/star/rule items (any id prefix
  // carrying a classic template), not from the title's own id.
  let t = null;
  for (const it of list) {
    if (!it || typeof it.id !== 'string') continue;
    const found = FIELD_TEMPLATES.find((x) => x.style === 'classic'
      && it.id.startsWith(`${x.id}-`)
      && /^(frame-|star-|rule-|panel$|title$)/.test(it.id.slice(x.id.length + 1)));
    if (found) { t = found; break; }
  }
  if (!t) return items;
  const partOf = (it) => {
    const owner = FIELD_TEMPLATES.find((x) => typeof it.id === 'string'
      && it.id.startsWith(`${x.id}-`));
    return owner ? it.id.slice(owner.id.length + 1) : String(it.id || '');
  };
  const texts = list.filter((it) => it && it.type === 'text' && !it.hidden);
  let candidates = texts.filter((it) => ['title', 'brand'].includes(partOf(it)));
  if (!candidates.length && texts.length) {
    const pool = texts.filter((it) => !['sub', 'offer', 'contact', 'detail'].includes(partOf(it)));
    const largest = (pool.length ? pool : texts)
      .reduce((a, b) => (Number(b.fontSize) || 0) > (Number(a.fontSize) || 0) ? b : a);
    candidates = [largest];
  }
  let changed = false;
  const next = list.map((it) => {
    if (!candidates.includes(it)) return it;
    const ratio = effectiveTextContrast(it, t.bg);
    if (ratio !== null && ratio >= 4.5) return it;
    changed = true;
    return { ...it, fill: t.gold, opacity: 1,
      gradientStops: undefined, gradientPreset: undefined, gradientDirection: undefined,
      ...(it.textDefaults ? { textDefaults: { ...it.textDefaults, fill: t.gold } } : {}) };
  });
  return changed ? next : items;
}
export function classicFrameBars(t, canvasWidth = 900, canvasHeight = null) {
  const H = fieldTemplateCanvasHeight(t);
  const W = Math.max(1, Number(canvasWidth) || 900);
  const CH = Math.max(1, Number(canvasHeight) || H);
  const sx = W / 900, sy = CH / H;
  const m = H >= 600 ? 42 : 22;
  const ring = (part, inset, thick, colour) => {
    const x = R((m + inset) * sx), y = R((m + inset) * sy);
    const w = R(900 * sx) - 2 * x, h = R(H * sy) - 2 * y;
    thick = Math.max(thick, R(thick * sx));
    return [
      { part: `${part}-top`, x, y, width: w, height: thick, colour },
      { part: `${part}-bottom`, x, y: y + h - thick, width: w, height: thick, colour },
      { part: `${part}-left`, x, y, width: thick, height: h, colour },
      { part: `${part}-right`, x: x + w - thick, y, width: thick, height: h, colour },
    ];
  };
  return [...ring('frame-outer', 0, 5, t.gold), ...ring('frame-inner', 16, 2, t.accent)];
}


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

// 0.7.2, Hilal 2026-12-22 banner 300x100 (editor + PDF): title
// overlapped the top gradient band and the accent bar crossed it.
// Cause: wide boards are only H=300 tall, yet the stack used the
// tall-board title size and, with contact data, titleY=42 — above
// the band bottom (48). Wide modern templates now use a compact
// stack that fits H=300 with clear gaps: band, bar, title, sub,
// pill, contact never overlap. Tall boards keep their geometry.
export function modernFieldLayout(t, hasContact) {
  const H = fieldTemplateCanvasHeight(t);
  const tall = H >= 600;
  if (tall) {
    // 0.7.53: template geometry itself carries clear gaps
    // (title ink + line + sub + offer + contact never
    // overlap), so opening a template needs no re-stack
    // that later returns his moved elements.
    const titleSize = 92, titleY = Math.round(H * 0.30);
    const subY = Math.round(titleY + titleSize * 1.95);
    const offerY = Math.min(H - 150, subY + 115);
    return { tall, titleSize, titleY, subY, subSize: 36, offerY,
      contactY: offerY + 105, contactSize: 24,
      barY: Math.round(H * 0.16) + 14 };
  }
  const titleSize = 62;
  // 0.7.46, Hilal «اجعلي شريط واحد فقط في الأعلى»: the one
  // band sits at the top in BOTH modern layouts, all fields.
  // band 0..48, bar 56..64, title 68.., sub, pill, contact,
  // each below the previous ink (0.7.53).
  const titleY = 68, subY = 164;
  return { tall, titleSize, titleY, subY, subSize: 26,
    offerY: hasContact ? 208 : 216, contactY: 256, contactSize: 19,
    barY: 56 };
}

// 0.7.54: the full company block for paper field templates —
// name on its own line, then العنوان · الهاتف, then
// البريد · الموقع (the standing company-line order), every
// value bidi-isolated. Empty fields drop out cleanly; a field
// the user cleared never returns as a placeholder.
export function paperCompanyText(company = {}) {
  const v = (k) => String(company[k] || '').trim();
  const lines = [
    v('name') ? isolateValue(v('name')) : '',
    companyLine([{ label: tr('العنوان:'), value: v('address') },
      { label: tr('الهاتف:'), value: v('phone') }].filter((f) => f.value)),
    companyLine([{ label: tr('البريد:'), value: v('email') },
      { label: tr('الموقع:'), value: v('website') }].filter((f) => f.value)),
  ].filter(Boolean);
  return lines.join('\n');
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
    const { fitLines, ...rest } = extra;
    const item = { id: id(part), type: 'text', text: value, x: R(x), y: R(y), width: R(width),
      fontSize: R(fontSize), fontFamily: font, align: 'center', lineHeight: 1.2,
      letterSpacing: 0, fill: t.gold, bold: true, ...rest };
    // fitLines: a deliberate multi-line block (paper company
    // data) shrinks only until each written line fits its box,
    // never to one line.
    let guard = 0;
    while (estimatedTextLines(item) > (fitLines || 1) && item.fontSize > 14 && guard++ < 80) item.fontSize -= 1;
    // 0.7.29: Arabic line spacing is part of the template from
    // build, so grown-frame fitting leaves texts untouched.
    item.lineHeight = Math.max(1.2, arabicLineHeightFloor(item));
    items.push(item);
    return item;
  };

  const tall = H >= 600;
  // 0.7.54, Hilal approved: paper field templates carry the
  // FULL company data + logo (name/address/phone/email/
  // website), like the paper templates — not phone only.
  const hasContact = t.field === 'paper'
    ? ['name','address','phone','email','website'].some((k) => String(company[k] || '').trim()) || !!company.logo
    : !!(String(company.phone || '').trim() || String(company.website || '').trim());
  const ml = modern ? modernFieldLayout(t, hasContact) : null;
  const titleSize = modern ? ml.titleSize : tall ? 92 : 72;
  const titleY = modern ? ml.titleY : tall ? H * 0.30 : 30;
  // 0.7.53: classic stack gaps clear the title ink and the
  // line under it in the template itself, tall and wide.
  const subY = modern ? ml.subY : titleY + titleSize * (tall ? 1.95 : 1.72);
  const offerY = modern ? ml.offerY : Math.min(H - (tall ? 150 : 72),
    subY + (tall ? 115 : 58));

  if (modern) {
    // Latest fashion: gradient panel, neon accent bar/circle,
    // large bold typography, offer pill.
    if (t.layout === 0) {
      shape('panel', 'rectangle', 0, 0, 900, H * 0.16, {
        fill: t.accent, stroke: t.accent,
        gradientStops: [0, t.accent, 1, t.gold], gradientPreset: 'custom', gradientDirection: 'horizontal', bandMaxHeight: R(H) });
    } else {
      shape('panel', 'rectangle', 0, 0, 900, H * 0.16, {
        fill: t.accent, stroke: t.accent,
        gradientStops: [0, t.gold, 1, t.accent], gradientPreset: 'custom', gradientDirection: 'horizontal', bandMaxHeight: R(H) });
    }
  } else {
    // Classic old: ONE band at the top only (0.7.48, Hilal
    // «كل الأطراف عباره عن اشرطه ملونه وبعضها كأنها عصا»):
    // no frame bars on any side, no rule sticks, no side
    // stars — heritage colours and Naskh typography alone.
    shape('panel', 'rectangle', 0, 0, 900, tall ? 48 : 18, {
      fill: t.accent, stroke: t.accent,
      gradientStops: [0, t.accent, 1, t.gold], gradientPreset: 'custom', gradientDirection: 'horizontal', bandMaxHeight: R(H) });
  }

  // 0.7.49, Hilal «اجعلي القالب يحمل خط المربع الثابت من
  // الأطراف مع شريط ملون في الاعلى» + «كان يوجد خط ثابت تحت
  // اسم مؤسسة عبدالله لكنه اختفى»: every field template
  // carries ONE fixed square frame line around its sides (a
  // single stroked square, never eight coloured bars) with
  // the coloured band at the top, and ONE line under the
  // title, separated from the name (0.7.50). The frame is
  // fixed. The title line is separated below the name and
  // anchored to its template place: moving the name away
  // never drags it after the name (0.7.52), and tapping the
  // line itself edits it (move/resize/colour/delete).
  const frameInset = tall ? 42 : 22;
  shape('frame-square', 'rectangle', frameInset, frameInset,
    900 - 2 * frameInset, H - 2 * frameInset,
    { fill: 'rgba(0,0,0,0)', stroke: t.gold,
      strokeWidth: tall ? 4 : 3, fixed: true, locked: true });
  const titleValue = String(company.name || '').trim() && t.field !== 'paper'
    ? String(company.name || '').trim() : t.title;
  shape('title-rule', 'line', 270,
    titleRuleY({ text: titleValue, y: titleY, width: 720,
      fontSize: titleSize, fontFamily: font,
      lineHeight: Math.max(1.2, arabicLineHeightFloor(
        { text: titleValue, width: 720, fontSize: titleSize,
          fontFamily: font })) },
      { y: subY, fontSize: modern ? ml.subSize : tall ? 36 : 31 }),
    360, 1,
    { fill: t.accent, stroke: t.accent, strokeWidth: 3 });

  if (t.field === 'paper' && company.logo) {
    const bandBottom = modern ? R(H * 0.16) : (tall ? 48 : 18);
    items.push({ id: 'company-logo', type: 'image', src: company.logo,
      x: 762, y: bandBottom + 14, width: 92, height: 92,
      sourceWidth: company.logoWidth || 1,
      sourceHeight: company.logoHeight || 1 });
  }
  const companyName = String(company.name || '').trim();
  const title = companyName && t.field !== 'paper' ? companyName : t.title;
  text('title', title, 90, titleY, 720, titleSize);
  text('sub', t.sub, 110, subY, 680, modern ? ml.subSize : tall ? 36 : 31,
    { fontFamily: subFont, fill: body });
  if (modern) {
    const g = offerPillGeometry({ text: t.offer, fontSize: 27 });
    shape('pill', 'rectangle', g.x, offerY - R((g.height - g.fontSize * 1.2) / 2), g.width, g.height,
      { fill: t.accent, stroke: t.accent, radius: g.radius });
    text('offer', t.offer, g.x, offerY, g.width, g.fontSize, { fill: (effectiveTextContrast({ fill: '#111827' }, t.accent) || 0) >= 4.5 ? '#111827' : '#ffffff' });
  } else {
    text('offer', t.offer, 270, offerY, 360, 30, { fill: t.gold });
  }
  // Contact line from saved company data (all fields), else a
  // generic editable line on tall boards only.
  const contact = t.field === 'paper' ? paperCompanyText(company)
    : companyLine([
      { label: tr('الهاتف:'), value: String(company.phone || '').trim() },
      { label: tr('الموقع:'), value: String(company.website || '').trim() },
    ].filter((f) => f.value));
  if (contact) {
    const paper = t.field === 'paper';
    let contactY = modern ? ml.contactY : tall ? offerY + 105 : H - 40;
    let contactSize = modern ? ml.contactSize : tall ? 24 : 20;
    if (paper) {
      // The three-line company block must sit inside the board
      // from build (certificate H=636: the old one-line slot at
      // offerY+105 overflowed the bottom). Move it up under
      // the offer and cap its size to the room left; the fit
      // composition then places it with the stack.
      const lines = contact.split('\n').length;
      const lh = lines > 1 ? 1.55 : 1.2;
      contactY = Math.min(contactY, Math.max(offerY + 64,
        H - 42 - Math.ceil(lines * contactSize * lh)));
      const room = H - 42 - contactY;
      if (lines * contactSize * lh > room)
        contactSize = Math.max(14, Math.floor(room / (lines * lh)));
    }
    text('contact', contact,
      paper ? 70 : 110, contactY,
      paper ? 760 : 680, contactSize,
      { fontFamily: subFont, fill: body, bold: paper,
        ...(paper ? { fitLines: contact.split('\n').length } : {}) });
  } else if (tall) {
    text('detail', tr('اكتب التفاصيل هنا'), 160, offerY + 105, 580, 28,
      { fontFamily: subFont, fill: body, bold: false });
  }
  // 0.7.54: stamps record that the company block / logo were
  // offered in this design, so deleting either by hand is
  // honoured on return (never revived); a design saved before
  // 0.7.54 carries no stamp and gains them once. Fresh-open
  // (no company data) carries no stamp either.
  const companyStamps = t.field === 'paper' ? {
    ...(contact ? { companyContactV: 54 } : {}),
    ...(company.logo ? { companyLogoV: 54 } : {}),
  } : {};
  return items.map(stampTextDefaults).map((it) => ({ ...it, topBandV: 53,
    ...companyStamps,
    effectDefaults: { fill: it.fill, stroke: it.stroke || '',
      strokeWidth: Number(it.strokeWidth) || 0,
      gradientStops: it.gradientStops ?? null,
      gradientPreset: it.gradientPreset ?? null,
      gradientDirection: it.gradientDirection ?? null,
      // 0.7.43: texts carry first geometry too, not shapes only.
      geometry: { x: it.x, y: it.y, width: it.width,
        ...(it.type === 'shape' || it.type === 'image' ? { height: it.height } : {}),
        ...(it.type === 'text' ? { fontSize: it.fontSize } : {}),
        opacity: it.opacity ?? 1 } } }));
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
// their centred/corner places, and the classic double frame (filled
// bars, 0.7.0), corner stars and centred rules stay anchored to the
// base design. Recognised by the
// template element ids, so a design already saved with a short band
// is repaired on load/growth without re-applying the template.
// Texts (except the offer word's pill fit) and user elements are
// untouched; returns the same
// array when nothing needs to move.

// 0.7.6, Hilal بنر بسيط كبير landscape: white texts invisible on
// white board. Rule for all templates: every field-template text
// keeps >=4.5:1 effective contrast on its background (offer word
// on its pill accent), editor + PDF, saved designs repaired.
export function repairFieldTextContrast(items) {
  // 0.7.48: classic context is the classic template whose
  // top band is present (structural), not the first classic
  // prefix a hybrid text leftover carries — that flipped
  // text colours between fits once frame bars were removed.
  const classicCtx = FIELD_TEMPLATES.find((x) => x.style === 'classic'
    && (items || []).some((it) => it && it.id === `${x.id}-panel`));
  let changed = false;
  const next = (items || []).map((it) => {
    if (!it || it.type !== 'text' || typeof it.id !== 'string') return it;
    const t = FIELD_TEMPLATES.find((x) => it.id.startsWith(`${x.id}-`));
    if (!t) return it;
    const part = it.id.slice(t.id.length + 1);
    if (!['title', 'sub', 'offer', 'contact', 'detail'].includes(part)) return it;
    const bg = part === 'offer' && t.style === 'modern' && !classicCtx ? t.accent : (classicCtx || t).bg;
    const ratio = effectiveTextContrast(it, bg);
    if (ratio !== null && ratio >= 4.5) return it;
    const dark = !['#f2eadb', '#f8fafc', '#fef3c7', '#f5efe0', '#f4ead7', '#fdf8ec', '#f7efe0'].includes((classicCtx || t).bg);
    const candidates = part === 'offer' && t.style === 'modern'
      ? ['#111827', '#ffffff']
      : part === 'title' || part === 'offer'
        ? [(classicCtx || t).gold, dark ? '#fff7e6' : '#111827']
        : [dark ? '#fff7e6' : '#333333', (classicCtx || t).gold];
    const fill = candidates.find((c) => (effectiveTextContrast({ fill: c }, bg) || 0) >= 4.5)
      || candidates[0];
    changed = true;
    return { ...it, fill, opacity: 1, gradientStops: undefined,
      gradientPreset: undefined, gradientDirection: undefined,
      ...(it.textDefaults ? { textDefaults: { ...it.textDefaults, fill } } : {}) };
  });
  return changed ? next : items;
}

// 0.7.42, Hilal «يوجد اكثر من شريط الوان في القالب» (classic
// banner at 175% covered by two orange bands): structural
// template pieces escaped the 0.7.40 cleanup whenever their id
// was not exactly *-panel/*-bar/*-dot/*-pill — a duplicated
// piece gets a copy<timestamp> id and keeps its template
// fingerprints (bandMaxHeight, userMovedPanel, effectDefaults),
// a copied piece can carry -copy/-2 suffixes, and a foreign
// template of the SAME style left its own frame/bands beside
// the primary's. One canonical structural set per template:
// modern = one panel, one bar, one dot, one pill; classic =
// eight frame bars, four stars, two rules. Every other
// structural piece, fingerprinted copy, or fingerprinted
// board-covering colour band drops whole on load/open/save/
// print, every field/template/orientation. A shape the user
// added himself (userShape stamp, or no template fingerprint)
// stays exactly as he made it.
export function structuralPartOf(id) {
  const tokens = String(id || '').split('-').filter(Boolean);
  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    if (/^(panel|bar|dot|pill)\d*$/.test(tok)) return tok.replace(/\d+$/, '');
    if (tok === 'frame' && tokens[i + 1] === 'square') return 'frame-square';
    if (tok === 'title' && tokens[i + 1] === 'rule') return 'title-rule';
    if (tok === 'frame' && (tokens[i + 1] === 'outer' || tokens[i + 1] === 'inner')) {
      const side = tokens[i + 2];
      return ['top', 'bottom', 'left', 'right'].includes(side)
        ? `frame-${tokens[i + 1]}-${side}` : `frame-${tokens[i + 1]}`;
    }
    if (tok === 'star' && ['tl', 'tr', 'bl', 'br'].includes(tokens[i + 1]))
      return `star-${tokens[i + 1]}`;
    if (tok === 'rule' && (tokens[i + 1] === 'top' || tokens[i + 1] === 'bottom'))
      return `rule-${tokens[i + 1]}`;
  }
  return null;
}
const MODERN_PARTS = ['panel', 'bar', 'dot', 'pill', 'frame-square', 'title-rule'];
const isClassicPart = (part) => !!part && !MODERN_PARTS.includes(part);

// 0.7.9, Hilal «اقمشه»: duplicate title/sub on the board — a
// saved hybrid carrying two templates' texts (or the same item
// twice). Keep the primary template (its texts weigh most, so
// leftover bands can never outvote the template they hide in)
// and drop exact-id duplicates plus other templates' texts
// duplicating a primary text, all templates.
export function dedupeFieldTemplateTexts(rawItems, canvasWidth = 900, canvasHeight = 300) {
  const items = rawItems || [];
  const W = Math.max(1, Number(canvasWidth) || 900);
  const CH = Math.max(1, Number(canvasHeight) || 300);
  const counts = new Map();
  for (const it of items) {
    if (!it || typeof it.id !== 'string') continue;
    const t = FIELD_TEMPLATES.find((x) => it.id.startsWith(`${x.id}-`));
    if (!t) continue;
    const w = it.type === 'text' ? 3 : 1;
    counts.set(t.id, (counts.get(t.id) || 0) + w);
  }
  if (!counts.size) return rawItems;
  const primaryId = [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0];
  const primary = FIELD_TEMPLATES.find((x) => x.id === primaryId);
  const primaryTexts = new Set(items
    .filter((it) => it && it.type === 'text' && typeof it.id === 'string'
      && it.id.startsWith(`${primaryId}-`))
    .map((it) => String(it.text || '').trim()).filter(Boolean));
  const seenIds = new Set();
  let changed = false;
  const next = items.filter((it) => {
    if (!it || typeof it.id !== 'string') return true;
    const t = FIELD_TEMPLATES.find((x) => it.id.startsWith(`${x.id}-`));
    // 0.7.13, Hilal «بنز» portrait PDF: stack tiny/cropped with
    // a duplicate contact far below — a stray copy (copy/paper
    // id) of a primary stack text inflated the PDF bounds and
    // shrank the whole design. Drop any non-primary text that
    // exactly duplicates a primary stack text, all templates.
    if (it.type === 'text' && !(t && t.id === primaryId)
        && primaryTexts.has(String(it.text || '').trim())) {
      changed = true; return false;
    }
    // 0.7.40 + 0.7.42: one canonical structural set (above).
    // Classic templates have no panel/bar/dot/pill at all and
    // modern templates have no classic frame/star/rule; a
    // second copy of any structural piece — variant id,
    // foreign template of either style, duplicated copy id
    // carrying template fingerprints, or a fingerprinted
    // board-covering colour band — is a leftover and drops
    // whole. The user's own shapes stay.
    // 0.7.47, Hilal «والكثير من الاشرطه الملونه باقي هذه ثلاثه
    // صورتها لك عند اختيار قالب جديد في المحرر» (classic
    // banner, one thin top band plus three tall orange
    // rectangles ~122-243 wide x full board height): the
    // leftovers escaped every earlier gate — coversBoard
    // demanded >=55% of BOTH axes (a tall band is ~27% wide),
    // a copy/shape id without effectDefaults carried no
    // fingerprint, and a userShape stamp exempted the shape
    // whole. Measured reproduction: tall accent rectangles
    // under copy/shape/userShape ids all survived the fit.
    // All solutions at once, in the templates themselves,
    // every field/template/orientation: a non-canonical
    // rectangle that is band-like on ONE axis (>=55% of the
    // board one way, >=8% the other) and coloured with a
    // template accent/gold (fill, stroke, or gradient stops)
    // is a leftover band and drops, whatever its id or stamp;
    // a template-coloured star drops likewise (no side
    // stars). A shape the user added himself stays: his
    // default shape carries a pale stroke at width 2 and his
    // own colours, so it never matches the template-colour +
    // fill-equals-stroke + no-stroke fingerprint required
    // when userShape is stamped.
    if (it.type === 'shape' && primary) {
      const spart = structuralPartOf(it.id);
      const canonical = spart && it.id === `${primaryId}-${spart}`;
      if (spart && !canonical) { changed = true; return false; }
      // 0.7.48: one top band only in the templates themselves.
      // Every other structural strip/stick — frame bars on
      // all sides, rules, modern bar/dot, stars — drops from
      // saved designs too; only panel (+ modern offer pill)
      // is canonical now, every field/template/orientation.
      if (spart && canonical
          && !['panel', 'pill', 'frame-square', 'title-rule'].includes(spart)) {
        changed = true; return false;
      }
      if (!spart) {
        const bandPrint = it.bandMaxHeight !== undefined
          || it.userMovedPanel || it.userSizedPanel;
        const copyPrint = /^copy\d/.test(it.id) && !!it.effectDefaults;
        const w = Number(it.width) || 0, h = Number(it.height) || 0;
        const baseH = fieldTemplateCanvasHeight(primary);
        const coversBoard = it.shapeKind === 'rectangle'
          && ((w >= W * 0.55 && h >= CH * 0.55)
            || (w >= 495 && h >= baseH * 0.55));
        const gradientPrint = !!(it.gradientPreset
          || (Array.isArray(it.gradientStops) && it.gradientStops.length));
        const norm = (v) => String(v || '').trim().toLowerCase();
        const templateColours = new Set(FIELD_TEMPLATES
          .flatMap((x) => [norm(x.accent), norm(x.gold)]));
        const stops = Array.isArray(it.gradientStops)
          ? it.gradientStops.filter((v) => typeof v === 'string').map(norm) : [];
        const templateColoured = templateColours.has(norm(it.fill))
          || templateColours.has(norm(it.stroke))
          || stops.some((c) => templateColours.has(c));
        const bandLike = it.shapeKind === 'rectangle'
          && ((h >= CH * 0.55 && w >= W * 0.08)
            || (h >= baseH * 0.55 && w >= 72)
            || (w >= W * 0.55 && h >= CH * 0.08)
            || (w >= 495 && h >= baseH * 0.08));
        const templatePrint = norm(it.fill) === norm(it.stroke)
          && !(Number(it.strokeWidth) > 0);
        // 0.7.48: thin sticks too — a renamed frame/rule
        // remnant is long on one axis and thin on the other,
        // so bandLike (>=8% thick) missed it.
        const stickLike = (it.shapeKind === 'rectangle' || it.shapeKind === 'line')
          && ((h >= CH * 0.35 && w <= W * 0.05)
            || (h >= baseH * 0.35 && w <= 45)
            || (w >= W * 0.35 && h <= CH * 0.05)
            || (w >= 315 && h <= baseH * 0.05));
        const leftoverBand = (bandLike || stickLike) && templateColoured
          && (!it.userShape || templatePrint);
        const leftoverStar = it.shapeKind === 'star' && templateColoured
          && (!it.userShape || templatePrint);
        if ((!it.userShape && (bandPrint || copyPrint
              || (coversBoard && gradientPrint)))
            || leftoverBand || leftoverStar) {
          changed = true; return false;
        }
      }
    }
    if (!t) return true;
    if (seenIds.has(it.id)) { changed = true; return false; }
    seenIds.add(it.id);
    const part = it.id.slice(t.id.length + 1);
    // 0.7.11, Hilal «اقمشه»: duplicate sub/pill landscape,
    // portrait band floating — hybrid leftovers from another
    // template (stack texts, pill, panel, bar, dot) drop whole
    // when the primary template is present, whatever their text.
    // 0.7.13, Hilal «اقمشه»: band floating portrait — a stray
    // panel/bar/dot/pill from another template (primary may be
    // classic with no panel at all) drops whole.
    if (t.id !== primaryId
        && (['pill', 'panel', 'bar', 'dot'].includes(part)
          || (['title', 'sub', 'offer', 'contact', 'detail'].includes(part)
            && items.some((x) => x && x.id === `${primaryId}-${part}`)))) {
      changed = true; return false;
    }
    return true;
  });
  return changed ? next : rawItems;
}

export function fitFieldTemplatePanels(rawItems, canvasWidth, canvasHeight) {
  const W = Math.max(1, Number(canvasWidth) || 900);
  const CH = Math.max(1, Number(canvasHeight) || 300);
  let items = repairArabicLineHeight(dedupeFieldTemplateTexts(repairClassicTitleItems(repairFieldTextContrast(rawItems)), W, CH), CH, W);
  // 0.7.56, Hilal «لكن لايوجد شريط ملون في القوالب»: the
  // activity (39) and paper (5) templates now carry the same
  // one coloured band at the top (topBandV 56, id *-panel).
  // It follows the grown frame edge to edge in editor and
  // print like the field band; a height/place he set himself
  // (userMovedPanel/userSizedPanel) stays his measurement,
  // and duplicate copies of the band drop whole. A shape he
  // added himself is never touched.
  {
    const isOwnPanel = (x) => !!x && x.type === 'shape'
      && typeof x.id === 'string' && /-panel$/.test(x.id)
      && Number(x.topBandV) >= 56
      && !FIELD_TEMPLATES.some((t) => x.id === `${t.id}-panel`);
    if ((items || []).some(isOwnPanel)) {
      let kept = false; let changed = false;
      const next = [];
      for (const x of items || []) {
        if (x && x.type === 'shape' && /^copy\d/.test(String(x.id || ''))
            && Number(x.topBandV) >= 56 && x.bandMaxHeight !== undefined
            && !x.userShape) { changed = true; continue; }
        if (isOwnPanel(x)) {
          if (kept) { changed = true; continue; }
          kept = true;
          const height = Math.max(8, Math.min(CH, Number(x.height) || 18));
          const y = x.userMovedPanel
            ? Math.max(0, Math.min(CH - height, Number(x.y) || 0)) : 0;
          const patch = { x: 0, y, width: W, height,
            ...(x.userMovedPanel ? {} : { rotation: 0 }),
            // 0.7.57: a panel saved hidden/faded before the
            // 57 stamp is the missing band — visible once.
            ...(Number(x.topBandV) < 57
              && (x.hidden || !(Number(x.opacity ?? 1) > 0.05))
              ? { hidden: false, opacity: 1 } : {}),
            bandMaxHeight: Math.max(8, CH) };
          if (Object.keys(patch).some((k) => x[k] !== patch[k])) {
            changed = true; next.push({ ...x, ...patch }); continue;
          }
        }
        next.push(x);
      }
      // 0.7.57: a board-covering background shape saved
      // above the band hid it whole (band present, board
      // plain). The band rides above covering shapes and
      // below the writing/logo, every orientation.
      const panelAt = next.findIndex(isOwnPanel);
      if (panelAt >= 0) {
        const covers = (x) => x && x.type === 'shape' && !isOwnPanel(x)
          && (Number(x.width) || 0) >= W * 0.55
          && (Number(x.height) || 0) >= CH * 0.55
          && (Number(x.y) || 0) <= (Number(next[panelAt].y) || 0);
        if (next.slice(panelAt + 1).some(covers)) {
          const [panel] = next.splice(panelAt, 1);
          const firstText = next.findIndex((x) => x && x.type === 'text');
          next.splice(firstText >= 0 ? firstText : next.length, 0, panel);
          changed = true;
        }
      }
      if (changed) items = next;
    }
  }
  // 0.7.46, Hilal «اجعلي شريط واحد فقط في الأعلى الإصلاح في
  // القالب لكل المجالات وايضا احذفي النجوم الجانبيه»: every
  // field template (all five fields, modern and classic, both
  // orientations) carries exactly ONE band, at the top, and no
  // side stars (dedupe above drops saved template stars; a star
  // the user added himself stays). A saved design from before
  // 0.7.46 gains its one top band here once and is stamped
  // topBandV; deleting the band after that is his choice and
  // is honoured (the stamp rides on the remaining pieces).
  {
    const counts = new Map();
    for (const it of items || []) {
      if (!it || typeof it.id !== 'string') continue;
      const t = FIELD_TEMPLATES.find((x) => it.id.startsWith(`${x.id}-`));
      if (t) counts.set(t.id, (counts.get(t.id) || 0) + (it.type === 'text' ? 3 : 1));
    }
    const primaryId = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
    const primary = FIELD_TEMPLATES.find((x) => x.id === primaryId);
    if (primary) {
      const mine = (items || []).filter((x) => x && typeof x.id === 'string'
        && x.id.startsWith(`${primaryId}-`));
      const stamped = mine.some((x) => Number(x.topBandV) >= 48);
      const hasPanel = mine.some((x) => x.id === `${primaryId}-panel`);
      if (!stamped || !hasPanel) {
        items = (items || []).map((x) => (x && typeof x.id === 'string'
          && x.id.startsWith(`${primaryId}-`) && !(Number(x.topBandV) >= 48))
          ? { ...x, topBandV: 48 } : x);
        if (!hasPanel && !stamped) {
          const canon = buildFieldTemplateItems(primary, {})
            .find((x) => x.id === `${primaryId}-panel`);
          if (canon) items = [canon, ...items];
        }
      }
    }
  }
  // 0.7.2: repair saved wide modern designs whose stack overlaps
  // the band/bar (old titleY=42 with contact, 75/54 without).
  // Only template texts still at their stamped default geometry
  // (or actually overlapping the band/bar) move to the new stack;
  // a user's deliberate readable placement is left alone.
  const textPatches = new Map();
  // 0.7.53, Hilal «في هذا القالب العناصر تتحرك وترجع
  // مكانها»: a deliberate move (geometry deviating from
  // its stamped/classic base, not an auto-fit flag on
  // canonical geometry) is his measurement. No soft
  // composition trigger, spacing push, glyph shrink or
  // pill recentring may return it; only objectively
  // invisible/cropped geometry is repaired, and then by
  // clamping into the board, never by re-stacking it.
  const deliberateMoved = (it) => deliberateMovedItem(it, W, CH);
  for (const t of FIELD_TEMPLATES) {
    if (t.style !== 'modern' || fieldTemplateCanvasHeight(t) >= 600) continue;
    const mine = (items || []).filter((x) => x && typeof x.id === 'string' && x.id.startsWith(`${t.id}-`));
    const title = mine.find((x) => x.id === `${t.id}-title`);
    if (!title) continue;
    if (title.portraitFitV === 9 && title.portraitFitDims === `${W}x${CH}`) continue;
    const hasContact = mine.some((x) => x.id === `${t.id}-contact`);
    const ml = modernFieldLayout(t, hasContact);
    const bandBottom = Math.round(fieldTemplateCanvasHeight(t) * 0.16);
    const overlaps = (Number(title.y) || 0) < Math.max(bandBottom, ml.barY + 8) + 6
      || (Number(title.y) || 0) < ml.titleY - 2;
    const atDefault = title.textDefaults && Number(title.textDefaults.y) === Number(title.y);
    if (!overlaps && !atDefault) continue;
    if (!overlaps && Number(title.y) === ml.titleY) continue;
    const want = { title: [ml.titleY, ml.titleSize], sub: [ml.subY, ml.subSize],
      offer: [ml.offerY, undefined], contact: [ml.contactY, ml.contactSize] };
    for (const [part, [y, fontSize]] of Object.entries(want)) {
      const it = mine.find((x) => x.id === `${t.id}-${part}`);
      if (!it || it.type !== 'text' || deliberateMoved(it)) continue;
      const patch = { y };
      if (fontSize !== undefined && part !== 'offer') patch.fontSize = fontSize;
      if (it.textDefaults) patch.textDefaults = { ...it.textDefaults, y,
        ...(patch.fontSize !== undefined ? { fontSize: patch.fontSize } : {}) };
      textPatches.set(it.id, patch);
    }
  }
  // 0.7.3/0.7.4, Hilal fabric vertical AND landscape: title
  // huge cropped letters overlapping sub/pill/contact/band.
  // Decisive repair, all field templates both orientations:
  // a title font far beyond the template title size, or wrapping
  // to 3+ lines at an oversized font, is broken geometry (saved
  // defaults may be ballooned too, so they are not trusted) —
  // restore template box/font, full width centred, keeping his
  // words and colour. Deliberate sizes up to 1.8x template stay.
  const brokenIds = new Set();
  for (const it of items || []) {
    if (!it || it.type !== 'text' || typeof it.id !== 'string') continue;
    const t = FIELD_TEMPLATES.find((x) => it.id.startsWith(`${x.id}-`));
    if (!t) continue;
    const part = it.id.slice(t.id.length + 1);
    if (!['title', 'sub', 'offer', 'contact', 'detail'].includes(part)) continue;
    const H = fieldTemplateCanvasHeight(t);
    const templateSize = (t.style === 'classic' ? Math.max(W / 900, Number(it.classicScale) || 1) : 1) * (part === 'title'
      ? (t.style === 'modern' ? modernFieldLayout(t, true).titleSize : H >= 600 ? 92 : 72)
      : part === 'sub' ? (H >= 600 ? 36 : 31) : part === 'offer' ? 30 : 24);
    const font = Number(it.fontSize) || 0;
    const lines = estimatedTextLines(it);
    const d = it.textDefaults;
    const defaultLines = d && Number(d.width) > 0 && Number(d.fontSize) > 0
      ? estimatedTextLines({ ...it, width: d.width, fontSize: d.fontSize }) : 1;
    // 0.7.7: composition-scaled offer/contact fonts are not
    // broken geometry when stamped for this exact board.
    if (it.portraitFitV === 9 && it.portraitFitDims === `${W}x${CH}`) continue;
    const broken = (font > templateSize * 1.8
        && (Number(it.width) || 0) <= 760 * (t.style === 'classic' ? Math.max(W / 900, Number(it.classicScale) || 1) : 1))
      || (lines >= 3 && font > templateSize * 1.3)
      || (lines >= 4 && lines > defaultLines + 1);
    if (!broken) continue;
    // 0.7.53: his deliberate size inside the board stays.
    if (deliberateMoved(it) && (Number(it.x) || 0) >= -2
        && (Number(it.x) || 0) + (Number(it.width) || 0) <= Math.max(W, 900) + 2
        && (Number(it.y) || 0) >= -2 && (Number(it.y) || 0) < CH) continue;
    let fontSize = templateSize;
    const width = part === 'title' || part === 'sub' || part === 'contact' ? 720 : 580;
    let guard = 0;
    while (estimatedTextLines({ ...it, width, fontSize }) > 1 && fontSize > 14 && guard++ < 80) fontSize -= 1;
    brokenIds.add(it.id);
    const ml = t.style === 'modern' ? modernFieldLayout(t, true) : null;
    const templateY = part === 'title' ? (ml ? ml.titleY : H >= 600 ? R(H * 0.3) : 54)
      : part === 'sub' ? (ml ? ml.subY : R(H * 0.3) + 124)
      : part === 'offer' ? (ml ? ml.offerY : H - 108)
      : (ml ? ml.contactY : H - 40);
    const prior = textPatches.get(it.id) || {};
    textPatches.set(it.id, { ...prior, x: (900 - width) / 2,
      width, fontSize, rotation: 0, textOrientation: 'horizontal',
      y: prior.y !== undefined ? prior.y : templateY });
  }
  // 0.7.3, Hilal «عمودي في البنزات قياسين»: a wide field
  // template switched to portrait (banner 300x100 -> 100x300,
  // canvas 900x2700) spread its stack by the height ratio —
  // band floating, title mid-board, sub near the bottom, huge
  // gaps, at every size. Portrait field templates now keep a
  // compact stack centred on the board, band on the top edge
  // (layout 0) or bottom edge (layout 1).
  // 0.7.4, Hilal field failure after 0.7.3: banner portrait
  // STILL spread, band floating below the top in PDF. Two
  // causes: (1) the old portraitFit marker skipped the repair
  // outright — his saved title already carried the marker while
  // its geometry was the spread snapshot (orientation snapshots
  // restore geometry, not the marker, so a spread stack can
  // wear a fit marker); (2) grown frames (W>900) were excluded
  // entirely. Now the ACTUAL spread decides, marker or not, at
  // every width: a stack spread far beyond its compact height
  // is force re-stacked centred with the band on the edge. The
  // repair stamps a new marker version (portraitFitV 2); a
  // compact stack carrying it is never re-centred, so deliberate
  // edits after the repair stay — only a renewed huge spread
  // (snapshot restore) is repaired again.
  const portraitStacks = new Map();
  const brokenTextIds = new Set();
  for (const t of FIELD_TEMPLATES) {
    const H = fieldTemplateCanvasHeight(t);
    const ratio = CH / H;
    // Grown frame (zoom) is not an orientation switch: only a
    // genuinely portrait/landscape board re-stacks.
    if (W > 900 && Math.abs(ratio - W / 900) < 0.01) continue; // uniform frame grow
    // 0.7.6, Hilal «في الاقمشة عمودي»: fabric portrait stack
    // small at the top, gradient band floating near the bottom,
    // huge gap — his saved stack wore the 0.7.5 marker (V3)
    // stamped without moving, so the band-gap repair skipped
    // it, and a 66.7x100 board (ratio 1.5) with layout 1 never
    // re-anchored. Composition now decides by actual geometry
    // on any board whose aspect differs from the template base
    // or is portrait, all 20 templates both orientations; the
    // repair stamps V4 and deliberate moves after it stay.
    const aspectDiff = Math.abs(CH / W - H / 900) / (H / 900);
    const mine = (items || []).filter((x) => x && typeof x.id === 'string' && x.id.startsWith(`${t.id}-`));
    const title = mine.find((x) => x.id === `${t.id}-title`);
    if (!title) continue;
    const parts = ['title', 'sub', 'offer', 'contact', 'detail']
      .map((part) => mine.find((x) => x.id === `${t.id}-${part}`))
      .filter((x) => x && x.type === 'text');
    if (!parts.length) continue;
    const baseY = (x) => {
      if (Number.isFinite(Number(x.classicBase?.y))) return Number(x.classicBase.y);
      const d = Number(x.textDefaults?.y);
      if (Number.isFinite(d)) return d > H ? d / ratio : d;
      return (Number(x.y) || 0) / ratio;
    };
    const titleBaseY = baseY(title);
    const stackBottom = Math.max(...parts.map((x) => baseY(x)
      + (Number(x.classicBase?.fontSize ?? x.textDefaults?.fontSize ?? x.fontSize) || 24) * 1.2));
    let stackH = Math.max(1, stackBottom - titleBaseY);
    // Classic content renders scaled from its stored base
    // (branch below); judge the geometry it will render at,
    // not the grown geometry it was saved at, or returning
    // to 100% force-restacks a stack that was already right.
    const judgeParts = t.style === 'classic' ? parts.map((x) => (
      Number(x.classicScaleY) > 0 || Number(x.classicScale) > 0 ? {
        ...x,
        y: (Number(x.y) || 0) / (Number(x.classicScaleY) || Number(x.classicScale) || 1) * (CH / H),
        fontSize: (Number(x.fontSize) || 24) * Math.min(1, (W / 900) / (Number(x.classicScale) || 1)),
      } : x)) : parts;
    const actualTop = Math.min(...judgeParts.map((x) => Number(x.y) || 0));
    const actualBottom = Math.max(...judgeParts.map((x) => (Number(x.y) || 0)
      + (Number(x.fontSize) || 24) * 1.2));
    const spread = actualBottom - actualTop;
    // Landscape-compressed (fabric 100x100 -> 150x100, CH<H):
    // legacy y-compression overlaps fonts / pushes stack off
    // board. Re-stack compact centred, scaled to fit CH.
    const compressed = ratio <= 0.85;
    // 0.7.12, Hilal «بنز» portrait: sub overlapping a two-line
    // diacritic title — overlap must judge the REAL wrapped
    // height (lines x font x lineHeight), not one line.
    const overlap = judgeParts.some((x, i) => i > 0
      && (Number(x.y) || 0) < (Number(judgeParts[i - 1].y) || 0)
        + estimatedTextLines(judgeParts[i - 1])
          * (Number(judgeParts[i - 1].fontSize) || 24)
          * Math.max(1.2, Number(judgeParts[i - 1].lineHeight) || 1.2) - 2);
    const bandH = Math.min(R(H * 0.16), R(CH * 0.16));
    // 0.7.7, Hilal «بنز أفقي وعمودي اتوقع المشكله في القالب او
    // المحرر»: measured on the host matrix, the 0.7.5/0.7.6
    // band-glued composition left the stack occupying only
    // 14-34% of a portrait board, glued to the top (layout 0 /
    // classic) or bottom (layout 1) with the empty majority on
    // the other side. Composition rule for ALL 20 templates,
    // both layouts, both orientations (his rule «الإصلاح للكل
    // مره واحده»): the stack is centred vertically in the region
    // the band leaves free (band stays on its board edge, bar
    // adjacent above the title), scaled up and, when width caps
    // the font, gap-distributed until it occupies ~62% of that
    // region — never glued to an edge, never a tiny stack on a
    // mostly-empty board. The repair stamps V5 + board dims; a
    // deliberate move at the same dims stays, switching board
    // dims re-centres once.
    const portrait = ratio >= 1.4 || CH > W * 1.05;
    const regionTop = t.style === 'modern' ? bandH + 26 : 0;
    const regionBottom = CH;
    const regionH = Math.max(1, regionBottom - regionTop);
    const centreOff = Math.abs((actualTop + actualBottom) / 2
      - (regionTop + regionBottom) / 2) / regionH;
    const occupancy = spread / regionH;
    const wantTitleFont = t.style === 'modern' ? modernFieldLayout(t, true).titleSize : H >= 600 ? 92 : 72;
    const shrunkStack = (Number(title.fontSize) || 0) < wantTitleFont * 0.7;
    const dims = `${W}x${CH}`;
    const stampedSame = title.portraitFitV === 9 && title.portraitFitDims === dims;
    // 0.7.8, Hilal «قماش أفقي وعمودي» after 0.7.7: stack still
    // split by the band, sub/pill tiny overlapping (landscape),
    // spread with band at bottom (portrait). Diagnosis measured
    // on his exact geometry: the split stack wore the V5 stamp
    // for the SAME board dims (orientation snapshots restore
    // geometry only, the stamp rides along), so stampedSame
    // skipped the repair outright; tiny sub/offer/contact fonts
    // were never checked (only the title), and the overlap flag
    // was computed but unused. Objectively broken geometry —
    // band splitting the stack, texts overlapping, any stack
    // font tiny vs its template size, or a huge inter-line gap —
    // now forces a re-stack regardless of marker/version, all
    // 20 templates, both orientations. A merely off-centre or
    // deliberate placement still keeps the stamp exemption.
    const wantFontOf = (x) => {
      const part = x.id.slice(t.id.length + 1);
      return part === 'title' ? wantTitleFont
        : part === 'sub' ? (t.style === 'modern' ? modernFieldLayout(t, true).subSize : H >= 600 ? 36 : 31)
        : part === 'offer' ? 27 : 24;
    };
    // Title excluded: a two-line title legitimately shrinks
    // below template size to fit its box (spacing pass), and
    // forcing it back up pushes the stack off a wide board.
    const tinyStack = judgeParts.some((x) => !x.id.endsWith('-title')
      && !(x.id.endsWith('-offer') && Number(x.pillBaseFontSize) > 0)
      && (Number(x.fontSize) || 0) < wantFontOf(x) * 0.65);
    const sortedParts = [...judgeParts].sort((a, b) => (Number(a.y) || 0) - (Number(b.y) || 0));
    const hugeGap = sortedParts.some((x, i) => i > 0
      && (Number(x.y) || 0) - ((Number(sortedParts[i - 1].y) || 0)
        + (Number(sortedParts[i - 1].fontSize) || 24) * 1.2)
        > Math.max(220, regionH * 0.30));
    const panelItem = mine.find((x) => x.id === `${t.id}-panel`);
    // Judge against the band's intended edge position, not its
    // saved y: a saved panel from another board height moves to
    // the edge in this same fit, and texts under that edge are
    // split by it even if the old panel y cleared them.
    const bandY = 0;
    const bandSplit = t.style === 'modern' && !!panelItem && parts.some((x) => {
      const y = Number(x.y) || 0, b = y + (Number(x.fontSize) || 24) * 1.2;
      return Math.min(b, bandY + bandH) - Math.max(y, bandY) > (Number(x.fontSize) || 24) * 0.5;
    });
    // Note: raw spread vs the default stack height is NOT a
    // force trigger — a composition-scaled stack legitimately
    // spreads wider than its defaults, and forcing on it would
    // re-scale fonts on every commit. Split snapshots show up
    // as huge gaps / tiny fonts / overlap instead.
    // 0.7.9, Hilal «بنز» at 100% width: landscape stack small
    // at the top, portrait stack spread by gap-stretching.
    // Excessive inter-line gaps or a badly off-centre stack
    // force a re-stack regardless of stamp, all templates.
    const excessiveGap = sortedParts.some((x, i) => {
      if (i === 0) return false;
      const prev = sortedParts[i - 1];
      // A long offer word shrunk into its pill: judge the gap
      // from the height it occupied at its base font, or every
      // refit would re-stack a stack it just placed.
      const prevH = Math.max((Number(prev.fontSize) || 24) * 1.2,
        Number(prev.pillBaseFontSize) > 0
          ? estimatedTextLines({ ...prev, fontSize: Number(prev.pillBaseFontSize) })
            * Number(prev.pillBaseFontSize) * 1.2 : 0);
      return (Number(x.y) || 0) - ((Number(prev.y) || 0) + prevH)
        > Math.max(230, regionH * 0.18, (Number(prev.fontSize) || 24) * 3.2); // 0.7.15: own distributed gaps cap at 16% region; threshold above that or deliberate moves snap back
    });
    // Classic content scales y by ratio but font by width: on a
    // compressed board that alone overlaps the lines.
    const classicCompressedOverlap = t.style === 'classic' && ratio < 0.85
      && sortedParts.some((x, i) => i > 0
        && (Number(x.y) || 0) * ratio < (Number(sortedParts[i - 1].y) || 0) * ratio
          + (Number(sortedParts[i - 1].fontSize) || 24) * 1.05);
    // 0.7.11, Hilal «بنز» landscape stack tiny at the top,
    // portrait good: a landscape stack occupying under 55% of
    // its region, or a one-line title far below template size,
    // forces a re-stack regardless of stamp, all templates.
    const landscapeTiny = CH <= W * 0.6 && (occupancy < 0.55
      || (estimatedTextLines(title) <= 1 && (Number(title.width) || 0) >= 600
        && (Number(title.fontSize) || 0) < wantTitleFont * 0.85));
    // 0.7.12, Hilal «بنز» landscape: title only at the top, rest
    // of stack off the board — any part outside the band-free
    // region forces a re-stack regardless of stamp.
    const stackOutside = actualTop < regionTop - 4 || actualBottom > regionBottom + 4;
    // 0.7.13: portrait stack tiny/cropped (x off-board or box
    // past the 900 design width, centre far from 450, or stack
    // occupying a sliver of a portrait board) forces re-stack.
    const croppedX = W <= 900 && !(t.style === 'classic' && parts.some((x) => Number(x.classicScale) > 1)) && parts.some((x) => (Number(x.x) || 0) < -2
      || (Number(x.x) || 0) + (Number(x.width) || 0) > 902
      || Math.abs((Number(x.x) || 0) + (Number(x.width) || 0) / 2 - 450) > 130);
    const portraitTiny = portrait && occupancy < 0.42; // 0.7.15: 20-28% occupancy left the empty majority Hilal saw; force regardless of stamp
    // 0.7.25, Hilal «العمودي لاتظهر الكتابه» + banner shadda:
    // sub above the title (inverted stack order, shadda touching
    // the line above), a hidden part, or a near-invisible part
    // is broken geometry and forces a re-stack in canonical
    // order, whatever stamp or userMoved flag it carries.
    const invertedOrder = judgeParts.some((x, i) => i > 0
      && (Number(x.y) || 0) <= (Number(judgeParts[i - 1].y) || 0));
    const invisiblePart = parts.some((x) => x.hidden
      || (Number(x.opacity ?? 1) || 0) < 0.05
      || !String(x.text || '').trim());
    // 0.7.53: soft composition triggers (gaps, centring,
    // occupancy) never re-stack a stack he deliberately
    // moved — that was elements returning to their place.
    // Hard breakage (inverted, invisible, split by the
    // band, off-board, overlapping auto geometry) still
    // repairs once, then his moves stay.
    const anyDeliberate = parts.some((x) => deliberateMoved(x));
    // An inversion he made by moving one line past another
    // is his arrangement; only auto inverted stacks repair.
    const invertedAuto = judgeParts.some((x, i) => i > 0
      && (Number(x.y) || 0) <= (Number(judgeParts[i - 1].y) || 0)
      && !deliberateMoved(x) && !deliberateMoved(judgeParts[i - 1]));
    const trulyOutside = actualTop < -24 || actualBottom > CH + 24;
    // A clustered stack (offer above sub, contact on sub —
    // Hilal's invitation screenshot) is a broken snapshot,
    // not one deliberate inversion: two or more inversions,
    // or an inversion with two overlaps, repairs once in
    // canonical order even wearing userMoved flags; after
    // that his moves stay (matrix-proven).
    const pairCount = (f) => judgeParts.filter((x, i) => i > 0 && f(x, judgeParts[i - 1])).length;
    const invertedPairs = pairCount((x, p) => (Number(x.y) || 0) <= (Number(p.y) || 0));
    const overlapPairs = pairCount((x, p) => (Number(x.y) || 0) < (Number(p.y) || 0)
      + estimatedTextLines(p) * (Number(p.fontSize) || 24)
        * Math.max(1.2, Number(p.lineHeight) || 1.2) - 2);
    const clusterBroken = invertedPairs >= 2
      || (invertedPairs >= 1 && (overlapPairs >= 2 || invisiblePart));
    const offBoard = judgeParts.filter((x) => ((Number(x.y) || 0) >= CH
      || (Number(x.y) || 0) + (Number(x.fontSize) || 24) * 1.2 <= 0)
      && !(Number(x.classicScaleY) > 1.5 && !deliberateMoved(x))).length >= 2;
    const hardForce = clusterBroken || invertedAuto || offBoard
      || (invisiblePart && !parts.some((x) => x.hidden
        && (x.userMovedElement || x.userMovedShape)))
      || parts.some((x) => brokenIds.has(x.id))
      || (!anyDeliberate && (tinyStack || overlap || hugeGap
        || classicCompressedOverlap || bandSplit || stackOutside))
      || (trulyOutside && !anyDeliberate);
    const brokenForce = hardForce
      || (!anyDeliberate && (croppedX || portraitTiny
        || excessiveGap || centreOff > 0.10 || landscapeTiny));
    // 0.7.26, Hilal «لاتوجد كتابه في الافقي»: landscape parts
    // staggered below the board (stackOutside) wore userMoved
    // flags, so userMoved preservation below deleted the
    // re-stack patches and the writing stayed off-board while
    // portrait (inverted/hidden) was repaired. Objectively
    // invisible geometry — outside the board, cropped in x,
    // inverted, hidden — wins over userMoved in BOTH
    // orientations; a merely off-centre deliberate stack
    // (centreOff alone) still keeps his measurements.
    // Two or more parts off the board is the broken-snapshot
    // signature (Hilal landscape: sub+offer+contact gone);
    // one part nudged past an edge is his own measurement.
    if (clusterBroken || invertedAuto || (invisiblePart && !anyDeliberate)
        || offBoard)
      for (const x of parts) brokenTextIds.add(x.id);
    const needsRepair = brokenForce || (!anyDeliberate && !stampedSame && (shrunkStack
      || centreOff > 0.08 || occupancy < 0.5 || occupancy > 0.92
      || actualTop < regionTop - 4 || actualBottom > regionBottom + 4));
    // 0.7.27: cap the composition scale by the title's longest
    // WORD at realistic bold width, so seq heights/gaps are
    // computed at the font that will actually render uncropped
    // (shrinking after distribution left a huge gap under it).
    const glyphScaleCap = (840 * (t.style === 'classic' ? Math.max(1, W / 900) : 1)) / Math.max(1,
      Math.max(...String(title.text || '').split(/\s+/)
        .map((w) => estimatedOfferGlyphWidth(w, wantTitleFont) * 1.35), 1));
    if (brokenForce) {
      const canonParts = parts.map((x) => {
        const part = x.id.slice(t.id.length + 1);
        const ml = t.style === 'modern' ? modernFieldLayout(t, true) : null;
        const ty = H >= 600 ? R(H * 0.3) : 54;
        const cy = ml ? (part === 'title' ? ml.titleY : part === 'sub' ? ml.subY
          : part === 'offer' ? ml.offerY : ml.contactY)
          : part === 'title' ? ty : part === 'sub' ? ty + (H >= 600 ? 124 : 110)
          : part === 'offer' ? ty + 244 : ty + 354;
        return cy + wantFontOf(x) * 1.2;
      });
      const canonTop = Math.min(...parts.map((x) => {
        const part = x.id.slice(t.id.length + 1);
        const ml = t.style === 'modern' ? modernFieldLayout(t, true) : null;
        const ty = H >= 600 ? R(H * 0.3) : 54;
        return ml ? (part === 'title' ? ml.titleY : part === 'sub' ? ml.subY
          : part === 'offer' ? ml.offerY : ml.contactY)
          : part === 'title' ? ty : part === 'sub' ? ty + (H >= 600 ? 124 : 110)
          : part === 'offer' ? ty + 244 : ty + 354;
      }));
      stackH = Math.max(1, Math.max(...canonParts) - canonTop);
    }
    const targetH = regionH * (compressed ? 0.82 : 0.62);
    const scaleFit = compressed ? Math.min(1, targetH / stackH)
      : stackH > regionH * 0.92 ? Math.min(1, (regionH * 0.88) / stackH)
      : Math.max(1, Math.min(2.6, targetH / stackH, Math.max(1, glyphScaleCap))); // title may wrap to two lines, never cropped letters
    // Width caps the font on tall boards: distribute the gaps so
    // the composition still occupies the target height.
    // 0.7.9: gaps stretch at most 1.45x — occupancy comes from
    // larger fonts, never from spreading lines across a tall
    // board; the compact stack centres with workspace around it.
    const gapStretch = Math.max(1, Math.min(1.45, targetH / Math.max(1, stackH * scaleFit)));
    const stackSpan = stackH * scaleFit * gapStretch;
    const targetTop = regionTop + (regionH - stackSpan) / 2;
    const canonY = (x) => {
      const part = x.id.slice(t.id.length + 1);
      const ml = t.style === 'modern' ? modernFieldLayout(t, true) : null;
      if (ml) return part === 'title' ? ml.titleY : part === 'sub' ? ml.subY
        : part === 'offer' ? ml.offerY : ml.contactY;
      const ty = H >= 600 ? R(H * 0.3) : 54;
      return part === 'title' ? ty : part === 'sub' ? ty + (H >= 600 ? 124 : 110)
        : part === 'offer' ? ty + 244 : ty + 354;
    };
    const effBaseY = brokenForce ? canonY : baseY;
    const effTitleBaseY = brokenForce ? canonY(title) : titleBaseY;
    // 0.7.9: sequential compact stack — real line heights plus
    // bounded gaps, centred in the band-free region. Scaling
    // canonical offsets multiplied the gaps themselves and
    // spread the portrait stack across the board.
    const seqY = new Map();
    let seqSpan = stackSpan, seqTop = targetTop;
    // 0.7.54: the paper company block is three written lines;
    // composition scaling must cap its font so each line fits
    // the box width — uncapped, the long lines wrapped at the
    // scaled font, overflowed the frame and the spacing pass
    // shrank the TITLE to 24 trying to make room.
    const capPaperContact = (x, font, width = 840) => {
      if (t.field !== 'paper' || !x.id.endsWith('-contact')) return font;
      const written = String(x.text || '').split(/\r?\n/).length;
      let f = font;
      while (f > 14 && estimatedTextLines({ ...x, fontSize: f, width }) > written) f -= 1;
      return f;
    };
    if (needsRepair) {
      const fontFor = (x) => {
        const part = x.id.slice(t.id.length + 1);
        const want = part === 'title' ? wantTitleFont
          : part === 'sub' ? (t.style === 'modern' ? modernFieldLayout(t, true).subSize : H >= 600 ? 36 : 31)
          : part === 'offer' ? 27 : 24;
        return capPaperContact(x, compressed && !brokenForce
          ? Math.max(14, R((Number(x.fontSize) || want) * scaleFit))
          : Math.max(14, Math.min(R(want * 2.6), R(want * scaleFit))));
      };
      const heights = parts.map((x) => {
        const f = fontFor(x);
        const lh = t.field === 'paper' && x.id.endsWith('-contact')
          ? Math.max(1.2, Number(x.lineHeight) || 1.2, arabicLineHeightFloor(x)) : 1.2;
        const h = estimatedTextLines({ ...x, fontSize: f, width: 840 }) * f * lh;
        // Offer pill is taller than its word; count it so the
        // pill never leaves the frame at the stack bottom.
        return x.id.endsWith('-offer') && t.style === 'modern' ? f * 1.95 : h;
      });
      const heightsSum = heights.reduce((a, b) => a + b, 0);
      // 0.7.15: distribute gaps toward 55% portrait / 62%
      // landscape occupancy (bounded, never spread to edges).
      const targetSpan = regionH * (portrait ? 0.55 : 0.68);
      const gap = parts.length > 1
        ? Math.max(8, Math.min(R(regionH * 0.16), R((targetSpan - heightsSum) / (parts.length - 1))))
        : 64;
      seqSpan = heightsSum + gap * Math.max(0, parts.length - 1);
      seqTop = Math.min(regionTop + Math.max(0, (regionH - seqSpan) / 2), Math.max(regionTop, regionBottom - seqSpan));
      let cursor = seqTop;
      parts.forEach((x, i) => { seqY.set(x.id, cursor); cursor += heights[i] + gap; });
    }
    const yFor = (x) => seqY.has(x.id) ? seqY.get(x.id)
      : targetTop + (effBaseY(x) - effTitleBaseY) * scaleFit * gapStretch;
    portraitStacks.set(t.id, { offset: seqTop - titleBaseY * scaleFit * gapStretch,
      titleY: needsRepair ? yFor(title) : Number(title.y) || 0,
      stackBottom: needsRepair ? seqTop + seqSpan : actualBottom,
      ratio, H, needsRepair });
    if (!needsRepair) {
      // Compact already: stamp the new marker version without
      // moving anything, so deliberate placement is preserved.
      // Classic stamp-only patches would bypass the classic
      // scaling branch below and strand grown geometry at
      // 100%; classic parts keep their stamp and scale back.
      if (!stampedSame) for (const x of parts) {
        const prior = textPatches.get(x.id) || {};
        textPatches.set(x.id, { ...prior, portraitFit: CH, portraitFitV: 9, portraitFitDims: dims });
      }
      continue;
    }
    for (const x of parts) {
      const prior = textPatches.get(x.id) || {};
      const y = R(yFor(x));
      const part = x.id.slice(t.id.length + 1);
      const wantFont = part === 'title'
        ? (t.style === 'modern' ? modernFieldLayout(t, true).titleSize : H >= 600 ? 92 : 72)
        : part === 'sub' ? (t.style === 'modern' ? modernFieldLayout(t, true).subSize : H >= 600 ? 36 : 31)
        : part === 'offer' ? 27 : 24;
      const shrunk = !compressed && prior.fontSize === undefined
        && (Number(x.fontSize) || 0) < wantFont * 0.85;
      // Font follows the composition scale; a font left over
      // from another board (huge portrait title in landscape)
      // resets to the template size at this scale.
      const curFont = Number(prior.fontSize ?? x.fontSize) || 0;
      const scaledFont = (brokenForce || prior.fontSize === undefined)
          && (brokenForce || (!compressed
            && (scaleFit > 1 || curFont < wantFont * 0.85 || curFont > wantFont * scaleFit * 1.05)))
        ? Math.max(14, Math.min(R(wantFont * 2.6), R(wantFont * scaleFit))) : undefined;
      const scaledWidth = (part === 'title' || part === 'sub' || part === 'contact' || part === 'offer' || part === 'detail')
          && (brokenForce || scaleFit > 1 || (Number(x.width) || 0) < 600 || (Number(x.width) || 0) > 845)
        ? Math.min(840, Math.max(part === 'offer' ? 0 : 720, R(720 * scaleFit))) : undefined;
      const patch = { ...prior, y, hidden: false, opacity: Math.max(0.05, Number(x.opacity ?? 1) || 1), portraitFit: CH, portraitFitV: 9, portraitFitDims: dims,
        ...(scaledFont ? { fontSize: capPaperContact(x, scaledFont, scaledWidth || 840) }
          : shrunk ? { fontSize: capPaperContact(x, wantFont, scaledWidth || 840) } : {}),
        ...(scaledWidth ? { x: R(450 - scaledWidth / 2), width: scaledWidth }
          : shrunk && (part === 'title' || part === 'sub' || part === 'contact' || part === 'offer' || part === 'detail')
            ? { x: 90, width: 720 } : {}),
        ...(compressed && !brokenForce && prior.fontSize === undefined && Number(x.fontSize) > 0
          ? { fontSize: capPaperContact(x, Math.max(14, R(Number(x.fontSize) * scaleFit)), scaledWidth || 840) } : {}) };
      if (t.style === 'classic') {
        patch.classicBase = { x: Number(patch.x ?? x.x) || 0, y: y / ratio,
          width: Number(patch.width ?? x.width) || 0,
          ...(x.fontSize !== undefined ? { fontSize: Number(patch.fontSize ?? x.fontSize) || 0 } : {}),
          ...(x.height !== undefined ? { height: (Number(x.height) || 0) / ratio } : {}) };
        patch.classicScale = 1; patch.classicScaleY = ratio;
      }
      textPatches.set(x.id, patch);
    }
  }
  // 0.7.5, Hilal fabric portrait: title wrapped to two lines
  // and the sub line sat ON its second line — stack positions
  // assumed a one-line title. Any field-template stack whose
  // next line starts inside the previous line's real height
  // (wrapped lines counted, conservative width) is pushed down
  // in order title -> sub -> offer -> contact/detail, keeping
  // the gaps between the pushed lines; the pill follows the
  // offer below. If pushing would run past the board/band, the
  // title font shrinks first until the stack fits. A stack
  // with no overlap is never moved, so deliberate placement
  // stays. Runs on every commit/load/orientation via
  // fitFieldTemplatePanels, all 20 templates, both orientations.
  const spacingEffective = (it) => textPatches.has(it.id)
    ? { ...it, ...textPatches.get(it.id) } : it;
  const spacingFixedIds = new Set();
  const stackTextHeight = (it, fontSize) => estimatedTextLines(
    { ...it, fontSize, width: Math.max(40, (Number(it.width) || 40) * 0.9) })
    * fontSize * Math.max(1.2, Number(it.lineHeight) || 1.2,
      // 0.7.29: spacing at the scaled font must include the
      // Arabic floor the text gains at that size, or the next
      // refit pushes following lines down a second time.
      arabicLineHeightFloor({ ...it, fontSize }));
  for (const t of FIELD_TEMPLATES) {
    const parts = ['title', 'sub', 'offer', 'contact', 'detail']
      .map((part) => (items || []).find((x) => x && x.id === `${t.id}-${part}`))
      .filter((x) => x && x.type === 'text')
      .map(spacingEffective);
    if (parts.length < 2 || !parts[0].id.endsWith('-title')) continue;
    const H = fieldTemplateCanvasHeight(t);
    // Classic content scales with the frame (0.7.0 branch below):
    // spacing must judge the SCALED geometry it will render at,
    // and patched classic parts carry their base/scale so the
    // next fit is stable instead of scaling them a second time.
    const csx = W / 900, csy = CH / H;
    const classicBaseOf = (it) => it.classicBase || {
      x: (Number(it.x) || 0) / (Number(it.classicScale) || 1),
      y: (Number(it.y) || 0) / (Number(it.classicScaleY) || Number(it.classicScale) || 1),
      width: (Number(it.width) || 0) / (Number(it.classicScale) || 1),
      ...(it.fontSize !== undefined
        ? { fontSize: (Number(it.fontSize) || 0) / (Number(it.classicScale) || 1) } : {}),
    };
    const effParts = t.style === 'classic' ? parts.map((it) => {
      if (textPatches.has(it.id)) return it;
      const base = classicBaseOf(it);
      // User edit at grown width: actual geometry wins over base.
      if (it.classicBase && (Math.abs((Number(it.x) || 0) - base.x * csx) > 1.5
          || Math.abs((Number(it.y) || 0) - base.y * csy) > 1.5
          || Math.abs((Number(it.width) || 0) - base.width * csx) > 1.5))
        return it;
      return { ...it, x: R(base.x * csx), y: R(base.y * csy),
        width: R(base.width * csx),
        ...(base.fontSize !== undefined ? { fontSize: Math.max(8, R(base.fontSize * csx)) } : {}) };
    }) : parts;
    const bandH = Math.min(R(H * 0.16), R(CH * 0.16));
const limit = CH - 8;
    const simulate = (titleFont) => {
      let cursor = null, shift = 0, bottom = 0, exemptNext = false;
      const ys = effParts.map((it, i) => {
        let y = (Number(it.y) || 0) + shift;
        // 0.7.53: spacing never pushes his deliberate place;
        // the cursor simply continues below it.
        const raw = (items || []).find((x) => x && x.id === it.id);
        if (raw && deliberateMoved(raw) && !brokenTextIds.has(it.id)) {
          y = Number(it.y) || 0; shift = 0; exemptNext = true;
        } else if (exemptNext) {
          // His moved line may overlap the next line by his
          // choice; that neighbour is not pushed either.
          y = Number(it.y) || 0; exemptNext = false;
        } else if (cursor !== null && y < cursor - 2) { shift += cursor - y; y = cursor; }
        const font = i === 0 ? titleFont : Number(it.fontSize) || 24;
        // Offer word lives in its pill at the shrunk font;
        // its unshrunk wrapped height must not push the
        // contact/detail line off the board.
        bottom = y + (it.id.endsWith('-offer') && t.style === 'modern'
          ? Math.max(font * 1.2, stackTextHeight(it, font) > font * 1.2
              && estimatedTextLines({ ...it, fontSize: font }) > 1
              ? stackTextHeight(it, font) : font * 1.2)
          : stackTextHeight(it, font));
        // 0.7.25: clear gap under a diacritic line so the next
        // line's shadda/stroke never connects to the name above.
        const diacritic = /[\u064B-\u065F\u0670]/.test(String(it.text || ''))
          || /[\u064B-\u065F\u0670]/.test(String(effParts[i + 1]?.text || ''));
        cursor = bottom + (diacritic ? Math.max(14, R(font * 0.42)) : 3);
        return y;
      });
      return { ys, bottom, shift };
    };
    let titleFont = Number(effParts[0].fontSize) || 24;
    let sim = simulate(titleFont);
    if (sim.shift > 0) {
      const titleLines = estimatedTextLines({ ...effParts[0], fontSize: titleFont });
      while (sim.bottom > limit
          && (brokenTextIds.has(effParts[0].id)
            || !deliberateMoved((items || []).find((x) => x && x.id === effParts[0].id)))
          && titleFont > Math.max(24, R(24 * (W / 900)))) {
        titleFont -= 2; sim = simulate(titleFont);
      }
      const orderOrDiacritic = effParts.some((x, i) => i > 0
        && ((Number(x.y) || 0) <= (Number(effParts[i - 1].y) || 0)
          || (/[\u064B-\u065F\u0670]/.test(String(x.text || '') + String(effParts[i - 1].text || ''))
            && (Number(x.y) || 0) < (Number(effParts[i - 1].y) || 0)
              + stackTextHeight(effParts[i - 1], Number(effParts[i - 1].fontSize) || 24) + 10)));
      effParts.forEach((it, i) => {
        const raw = (items || []).find((x) => x && x.id === it.id);
        if (raw && deliberateMoved(raw) && !brokenTextIds.has(it.id)) return;
        if (orderOrDiacritic && t.style !== 'classic') spacingFixedIds.add(it.id);
        const prior = textPatches.get(it.id) || {};
        // Spacing/order fix only: a sound user geometry keeps his
        // x/width/font; restack geometry applies only when the
        // stack was objectively broken (inverted/hidden/outside).
        const patch = (brokenTextIds.has(it.id) || t.style === 'classic') ? { ...prior, hidden: false }
          : { hidden: false, y: Math.ceil(sim.ys[i]),
              ...(it.fontSize !== undefined ? { fontSize: i === 0 ? titleFont : it.fontSize } : {}),
              // A narrow box that wraps the title onto the next
              // line keeps the fitted width; sound user widths stay.
              ...(prior.width && estimatedTextLines({ ...it, width: (items.find((x) => x.id === it.id)?.width) || it.width })
                  > estimatedTextLines(it)
                ? { x: prior.x, width: prior.width } : {}) };
        if (Math.ceil(sim.ys[i]) !== R(Number(it.y) || 0)) patch.y = Math.ceil(sim.ys[i]);
        if (i === 0 && titleFont !== (Number(it.fontSize) || 24))
          patch.fontSize = titleFont;
        if (t.style === 'classic') {
          // Carry scaled geometry + base so bypassing the classic
          // scaling branch loses nothing and refit is stable.
          patch.x = it.x; patch.width = it.width;
          if (patch.y === undefined) patch.y = it.y;
          if (patch.fontSize === undefined && it.fontSize !== undefined)
            patch.fontSize = it.fontSize;
          const base = classicBaseOf(parts[i]);
          patch.classicBase = { ...base, x: it.x / csx, y: patch.y / csy,
            width: it.width / csx,
            ...(patch.fontSize !== undefined ? { fontSize: patch.fontSize / csx } : {}) };
          patch.classicScale = csx; patch.classicScaleY = csy;
        }
        if (Object.keys(patch).length) textPatches.set(it.id, patch);
      });
    }
  }
  // 0.6.9: pill/offer pair geometry from the offer word itself.
  const pillPatches = new Map();
  for (const it of items || []) {
    if (!it || it.type !== 'text' || typeof it.id !== 'string' || !it.id.endsWith('-offer')) continue;
    const t = FIELD_TEMPLATES.find((x) => it.id === `${x.id}-offer`);
    if (!t || t.style !== 'modern') continue;
    if (!(items || []).some((x) => x && x.id === `${t.id}-pill`)) continue;
    // 0.7.53: a deliberately moved offer keeps its place;
    // the pill wraps around it there, never recentres it.
    if (deliberateMoved(it) && !brokenTextIds.has(it.id)) {
      const height = Math.max(52, R((Number(it.fontSize) || 27) * 1.2 + 20));
      const py = R((Number(it.y) || 0) - (height - (Number(it.fontSize) || 27) * 1.2) / 2);
      pillPatches.set(`${t.id}-pill`, { x: Number(it.x) || 0, y: py,
        width: Number(it.width) || 280, height, radius: R(height / 2),
        fill: t.accent, stroke: t.accent,
        effectDefaults: { fill: t.accent, stroke: t.accent, strokeWidth: 0, gradientStops: null, gradientPreset: null, gradientDirection: null,
          geometry: { x: Number(it.x) || 0, y: py, width: Number(it.width) || 280, height, opacity: 1 } } });
      continue;
    }
    const g = offerPillGeometry(textPatches.has(it.id) ? { ...it, ...textPatches.get(it.id) } : it);
    pillPatches.set(`${t.id}-pill`, { x: g.x, y: R(((textPatches.get(it.id)?.y ?? Number(it.y)) || 0) - (g.height - g.fontSize * 1.2) / 2),
      width: g.width, height: g.height, radius: g.radius, fill: t.accent, stroke: t.accent,
      effectDefaults: { fill: t.accent, stroke: t.accent, strokeWidth: 0, gradientStops: null, gradientPreset: null, gradientDirection: null,
        geometry: { x: g.x, y: R(((textPatches.get(it.id)?.y ?? Number(it.y)) || 0) - (g.height - g.fontSize * 1.2) / 2), width: g.width, height: g.height, opacity: 1 } } });
    pillPatches.set(it.id, { ...(textPatches.get(it.id) || {}), x: g.x, width: g.width, fontSize: g.fontSize,
      pillBaseFontSize: g.pillBaseFontSize });
  }
  // 0.7.22, Hilal «اصلحيها»: title/sub cropped at both board
  // edges (glyphs wider than the 900 design width). Any field
  // text whose estimated glyph line exceeds the safe width
  // shrinks until it fits inside the board, centred, editor+PDF,
  // saved designs repaired, all templates/orientations. Cropped
  // is broken geometry, so this wins over userMoved preservation.
  // 0.7.27, Hilal «حرف م مؤسسه في العمودي»: portrait title box
  // sat INSIDE the board (x 30, width 840) yet the first letter
  // cropped at the right edge — the composition-scaled font's
  // real bold glyphs overflow the box centred, and the old pass
  // only ran when the BOX itself was cropped, with a 1.15 factor
  // that underestimates Alexandria bold (~0.78em/Arabic letter).
  // Now the glyph line itself decides, factor 1.35, classic
  // included, every field/template/orientation, saved repaired.
  const glyphFitIds = new Set();
  for (const it of items || []) {
    if (!it || it.type !== 'text' || typeof it.id !== 'string') continue;
    const t = FIELD_TEMPLATES.find((x) => it.id.startsWith(`${x.id}-`));
    if (!t) continue;
    const part = it.id.slice(t.id.length + 1);
    if (!['title', 'sub', 'contact', 'detail'].includes(part)) continue;
    // His own geometry is judged as-is: a restack patch must not
    // manufacture a crop (and then override his measurement)
    // when the size he set already fits uncropped.
    const userGeo = !!(it.userMovedElement || it.userMovedShape);
    let eff = userGeo ? it
      : textPatches.has(it.id) ? { ...it, ...textPatches.get(it.id) } : it;
    // 0.7.39: classic content scales with the board in the
    // classic branch below, so glyph fit must judge the FINAL
    // scaled geometry, not the saved base font — a deliberate
    // huge title that fits at base font crops once scaled to a
    // grown board. A geometry patch already carries final
    // geometry; a stamp-only patch does not.
    const priorPatch = textPatches.get(it.id);
    // Deliberate classic geometry (deviating from its base)
    // is judged scaled as his own; auto geometry follows the
    // composition patch. Same distinction as preservation below.
    const classicDeliberate = (() => {
      if (t.style !== 'classic' || !userGeo) return false;
      const prev = Number(it.classicScale) || 1, prevY = Number(it.classicScaleY) || prev;
      const base = it.classicBase || (it.textDefaults ? {
        x: Number(it.textDefaults.x) / prev, y: Number(it.textDefaults.y) / prevY,
        width: Number(it.textDefaults.width) / prev,
        fontSize: Number(it.textDefaults.fontSize) / prev } : null);
      if (!base || ![base.x, base.y, base.width].every(Number.isFinite)) return true;
      return Math.abs((Number(it.x) || 0) - base.x * prev) > 1.5
        || Math.abs((Number(it.y) || 0) - base.y * prevY) > 1.5
        || Math.abs((Number(it.width) || 0) - base.width * prev) > 1.5
        || (Number.isFinite(base.fontSize)
          && Math.abs((Number(it.fontSize) || 0) - base.fontSize * prev) > 1.5);
    })();
    const patchIsFinal = !classicDeliberate && priorPatch && Object.keys(priorPatch)
      .some((k) => !['portraitFit', 'portraitFitV', 'portraitFitDims'].includes(k))
      && (t.style !== 'classic' || priorPatch.portraitFitDims === `${W}x${CH}`
        || Number(priorPatch.classicScale) === W / 900);
    if (patchIsFinal && t.style === 'classic') eff = { ...it, ...priorPatch };
    // Deliberate classic geometry that crops once scaled to
    // this board is broken geometry: the composition re-stack
    // patch (already uncropped) wins whole, so refit is stable
    // instead of glyph-shrinking first and re-stacking second.
    if (classicDeliberate && priorPatch?.portraitFitDims === `${W}x${CH}`
        && Number(priorPatch.fontSize) > 0) {
      const restack = { ...it, ...priorPatch };
      const safe = Math.min(840 * Math.max(1, W / 900), Math.max(200, W - 60));
      const gw = Math.max(...String(restack.text || '').split(/\s+/)
        .map((word) => estimatedOfferGlyphWidth(word, restack.fontSize) * 1.35), 0);
      const prev = Number(it.classicScale) || 1;
      const scaledGlyph = Math.max(...String(it.text || '').split(/\s+/)
        .map((word) => estimatedOfferGlyphWidth(word,
          (Number(it.fontSize) || 24) * (W / 900) / prev) * 1.35), 0);
      if (scaledGlyph > safe && gw <= safe
          && (Number(restack.x) || 0) >= -2
          && (Number(restack.x) || 0) + (Number(restack.width) || 0) <= Math.max(W, 900) + 2) {
        glyphFitIds.add(it.id);
        continue;
      }
    }
    if (t.style === 'classic' && !patchIsFinal) {
      const prev = Number(it.classicScale) || 1, prevY = Number(it.classicScaleY) || prev;
      const sx = (W / 900) / prev, sy = (CH / fieldTemplateCanvasHeight(t)) / prevY;
      if (sx !== 1 || sy !== 1) eff = { ...eff,
        x: R((Number(eff.x) || 0) * sx), y: R((Number(eff.y) || 0) * sy),
        width: R((Number(eff.width) || 0) * sx),
        fontSize: Math.max(8, R((Number(eff.fontSize) || 24) * sx)) };
    }
    const safeW = Math.min(840 * (t.style === 'classic' ? Math.max(1, W / 900) : 1), Math.max(200, W - 60));
    const centre = W <= 900 ? 450 : (Number(eff.x) || 0) + (Number(eff.width) || 0) / 2;
    let font = Number(eff.fontSize) || 24;
    // Longest WORD: sentences wrap inside the box, only a word
    // wider than the board actually crops at the edges.
    const glyphW = (f) => Math.max(...String(eff.text || '').split(/\s+/)
      .map((word) => estimatedOfferGlyphWidth(word, f) * 1.35), 0);
    const boxCropped = (Number(it.x) || 0) < -2
      || (Number(it.x) || 0) + (Number(it.width) || 0) > Math.max(W, 900) + 2
      || (Number(eff.x) || 0) < -2
      || (Number(eff.x) || 0) + (Number(eff.width) || 0) > Math.max(W, 900) + 2;
    if (!boxCropped && glyphW(font) <= safeW) continue;
    // Classic grown geometry scales back from its stored base
    // in the classic branch; a base that fits uncropped needs
    // no glyph patch (it would strand the grown font at 100%).
    if (t.style === 'classic' && eff.classicBase
        && (Number(eff.classicBase.x) || 0) >= -2
        && (Number(eff.classicBase.x) || 0) + (Number(eff.classicBase.width) || 0) <= 902
        && glyphW(Number(eff.classicBase.fontSize) || font) * (W / 900) <= safeW) continue;
    // Composition patch already fits: keep it (do not let
    // userMoved preservation restore the cropped original).
    if ((Number(eff.x) || 0) >= -2
        && (Number(eff.x) || 0) + (Number(eff.width) || 0) <= Math.max(W, 900) + 2
        && glyphW(font) <= safeW) { glyphFitIds.add(it.id); continue; }
    // 0.7.43: an element just reset to its stamped canonical
    // geometry for this board keeps that geometry whole; glyph
    // shrink must not undo the reset in the same update.
    const stampGeo = it.effectDefaults?.geometry;
    if (!(it.id.endsWith('-offer') && Number(it.pillBaseFontSize) > 0) && stampGeo && stampGeo.boardDims === `${W}x${CH}`
        && Math.abs((Number(stampGeo.x) || 0) - (Number(it.x) || 0)) <= 1.5
        && Math.abs((Number(stampGeo.y) || 0) - (Number(it.y) || 0)) <= 1.5
        && Math.abs((Number(stampGeo.width) || 0) - (Number(it.width) || 0)) <= 1.5
        && (stampGeo.fontSize === undefined
          || Math.abs(Number(stampGeo.fontSize) - (Number(it.fontSize) || 0)) <= 1.5))
      continue;
    // 0.7.53: glyph estimation never shrinks/recentres his
    // deliberate geometry inside the board (that returned
    // moved elements); a box truly past an edge is only
    // clamped back in, same size and font.
    if (deliberateMoved(it) && !brokenTextIds.has(it.id)
        && Math.abs(font - (Number(it.fontSize) || font)) <= 1) {
      const bw = Number(it.width) || 0, boardW = Math.max(W, 900);
      const rawFont = Number(it.fontSize) || font;
      if ((Number(it.x) || 0) >= -2 && (Number(it.x) || 0) + bw <= boardW + 2
          && glyphW(rawFont) <= safeW)
        continue;
      if ((Number(it.x) || 0) >= -2 && (Number(it.x) || 0) + bw <= boardW + 2) {
        // Truly cropped glyphs: shrink the font only, his
        // place and box stay exactly.
        let f = rawFont;
        while (glyphW(f) > safeW && f > 14) f -= 1;
        textPatches.set(it.id, { fontSize: f });
        glyphFitIds.add(it.id);
        continue;
      }
      if (bw > 0 && bw <= boardW && glyphW(rawFont) <= safeW) {
        textPatches.set(it.id, { x: R(Math.min(Math.max(Number(it.x) || 0, 0),
          boardW - bw)) });
        glyphFitIds.add(it.id);
        continue;
      }
    }
    while (glyphW(font) > safeW && font > 14) font -= 1;
    const width = Math.min(safeW, Math.max(200, R(glyphW(font)) + 24,
      Math.min(safeW, Number(eff.width) || 0)));
    const x = R(centre - width / 2);
    const patch = { ...(userGeo ? {} : textPatches.get(it.id) || {}), x, width, fontSize: font,
      // Classic eff is final scaled geometry; carry its y or
      // the glyph patch would strand the text at its saved y.
      ...(t.style === 'classic' ? { y: R(Number(eff.y) || 0) } : {}) };
    if (t.style === 'classic') {
      // Keep the stored base in step with the shrunk geometry,
      // or the classic scaling branch would restore the cropped
      // font on the next fit / width change.
      const cs = patchIsFinal ? (Number(eff.classicScale) || 1) : W / 900;
      const csy = patchIsFinal ? (Number(eff.classicScaleY) || cs)
        : CH / fieldTemplateCanvasHeight(t);
      patch.classicBase = { ...(eff.classicBase || {}),
        ...(deliberateMoved(it) ? { userMoved: true } : {}),
        x: x / cs, y: (Number(patch.y ?? eff.y) || 0) / csy,
        width: width / cs, fontSize: font / cs };
      patch.classicScale = cs; patch.classicScaleY = csy;
    }
    textPatches.set(it.id, patch);
    // Mark so userMoved preservation below does not undo the fit.
    glyphFitIds.add(it.id);
  }
  // 0.7.17, Hilal: other elements resized snap back like the
  // band. A user move/resize of ANY element is preserved:
  // template repair never re-geometries it (panel extension
  // x/width alone still applies below).
  // 0.7.39: a classic text whose geometry still exactly
  // matches its stored classicBase (or its stamped defaults)
  // was never deliberately moved — the flag came from an
  // auto-fit commit — so composition re-stack/expansion may
  // move it like an unflagged text, in both orientations. A
  // classic text deviating from its base is his measurement
  // and keeps the preservation below (scaled proportionally
  // by the classic branch, never snapped back).
  const classicAutoGeometry = (it) => {
    if (!it || it.type !== 'text' || typeof it.id !== 'string') return false;
    const t = FIELD_TEMPLATES.find((x) => x.style === 'classic' && it.id.startsWith(`${x.id}-`));
    if (!t) return false;
    const prev = Number(it.classicScale) || 1, prevY = Number(it.classicScaleY) || prev;
    const base = it.classicBase || (it.textDefaults ? {
      x: Number(it.textDefaults.x) / prev, y: Number(it.textDefaults.y) / prevY,
      width: Number(it.textDefaults.width) / prev,
      fontSize: Number(it.textDefaults.fontSize) / prev } : null);
    if (!base || ![base.x, base.y, base.width].every(Number.isFinite)) return false;
    return Math.abs((Number(it.x) || 0) - base.x * prev) <= 1.5
      && Math.abs((Number(it.y) || 0) - base.y * prevY) <= 1.5
      && Math.abs((Number(it.width) || 0) - base.width * prev) <= 1.5
      && (base.fontSize === undefined || !Number.isFinite(base.fontSize)
        || Math.abs((Number(it.fontSize) || 0) - base.fontSize * prev) <= 1.5);
  };
  // 0.7.43: an element sitting exactly at its stamped canonical
  // geometry for this board (just reset there) is preserved from
  // re-stack patches in this same fit, neighbours untouched.
  const atStampedCanonical = (it) => {
    const g = it?.effectDefaults?.geometry;
    // A shrunk long offer word must still restore its font
    // when shortened, so pill-fit patches apply over its stamp.
    return !!g && !(String(it.id || '').endsWith('-offer')
        && Number(it.pillBaseFontSize) > 0)
      && g.boardDims === `${W}x${CH}`
      && Math.abs((Number(g.x) || 0) - (Number(it.x) || 0)) <= 1.5
      && Math.abs((Number(g.y) || 0) - (Number(it.y) || 0)) <= 1.5
      && Math.abs((Number(g.width) || 0) - (Number(it.width) || 0)) <= 1.5
      && (g.fontSize === undefined
        || Math.abs(Number(g.fontSize) - (Number(it.fontSize) || 0)) <= 1.5)
      && (g.height === undefined
        || Math.abs(Number(g.height) - (Number(it.height) || 0)) <= 1.5);
  };
  const shrunkOfferPrefixes = (items || [])
    .filter((x) => String(x?.id || '').endsWith('-offer')
      && Number(x.pillBaseFontSize) > 0)
    .map((x) => x.id.slice(0, -6));
  const stampPreserved = (it) => atStampedCanonical(it)
    && !shrunkOfferPrefixes.some((prefix) => String(it.id || '').startsWith(prefix));
  for (const it of items || []) if (((it?.userMovedElement || it?.userMovedShape)
        || stampPreserved(it)) && !glyphFitIds.has(it.id)
      && (!classicAutoGeometry(it) || stampPreserved(it))
      && !spacingFixedIds.has(it.id) && !brokenTextIds.has(it.id)
      && !(it.type === 'text' && (it.hidden || (Number(it.opacity ?? 1) || 0) < 0.05))) {
    textPatches.delete(it.id);
    pillPatches.delete(it.id);
    if (/-offer$/.test(it.id)) pillPatches.delete(it.id.replace(/-offer$/, '-pill'));
  }
  let changed = false;
  const next = (items || []).flatMap((it) => {
    const stampOnlyPatch = it && textPatches.has(it.id)
      && Object.keys(textPatches.get(it.id))
        .every((k) => ['portraitFit', 'portraitFitV', 'portraitFitDims'].includes(k));
    if (it && textPatches.has(it.id) && !pillPatches.has(it.id)
        && !(stampOnlyPatch && typeof it.id === 'string'
          && FIELD_TEMPLATES.some((x) => x.style === 'classic' && it.id.startsWith(`${x.id}-`)))) {
      const patch = textPatches.get(it.id);
      if (Object.entries(patch).every(([k, v]) => JSON.stringify(it[k]) === JSON.stringify(v))) return [it];
      changed = true;
      return [{ ...it, ...patch }];
    }
    if (it && pillPatches.has(it.id)) {
      const patch = pillPatches.get(it.id);
      const same = Object.entries(patch).every(([k, v]) => v === undefined ? it[k] === undefined : JSON.stringify(it[k]) === JSON.stringify(v));
      if (same) return [it];
      changed = true;
      const out = { ...it, ...patch };
      if (patch.pillBaseFontSize === undefined) delete out.pillBaseFontSize;
      return [out];
    }
    // 0.7.0: classic content scales/centres with the grown frame
    // (Hilal at 175%: frame huge, content small at the left, in
    // the editor and PDF) + title contrast repair. Scaling is
    // derived from a stored base geometry, so it is reversible
    // (175 -> 100 restores base exactly) and a user edit made at
    // any width becomes the new base instead of being reverted.
    if (it && typeof it.id === 'string') {
      const t = FIELD_TEMPLATES.find((x) => it.id.startsWith(`${x.id}-`));
      const part = t ? it.id.slice(t.id.length + 1) : '';
      // 0.7.39, Hilal «كلاسيكي قديم للبنر المربع الداخلي
      // لايتوسع» (banner classic at 200%, board 1800x600): the
      // inner frame and its writing stayed at the base 900x300
      // geometry in the top of the grown board. Cause: saved
      // userMoved flags (commit marks any geometry change, so
      // auto-fit/orientation/restore changes carry them too)
      // froze classic texts/rules here and frame bars/stars in
      // the shape branch below. Classic composition now scales
      // with the board regardless of those flags, all fields/
      // templates/orientations; a deliberate move is preserved
      // proportionally through classicBase (same board = same
      // place, grown board = same relative place, back to 100%
      // restores it), so his measurements are not lost.
      if (t && t.style === 'classic'
          && ['title', 'sub', 'offer', 'contact', 'detail', 'rule-top', 'rule-bottom'].includes(part)) {
        if (!it.effectDefaults) {
          const canon = buildFieldTemplateItems(t, {}).find((x) => x.id === it.id);
          if (canon) { changed = true; it = { ...it, effectDefaults: canon.effectDefaults }; }
        }
        const H = fieldTemplateCanvasHeight(t);
        const sx = W / 900, sy = CH / H;
        const prev = Number(it.classicScale) || 1;
        let base = it.classicBase || null;
        const matches = base
          && Math.abs((Number(it.x) || 0) - base.x * prev) <= 1.5
          && Math.abs((Number(it.y) || 0) - base.y * (Number(it.classicScaleY) || prev)) <= 1.5
          && Math.abs((Number(it.width) || 0) - base.width * prev) <= 1.5;
        if (!matches) {
          const prevY = Number(it.classicScaleY) || prev;
          base = { ...(deliberateMoved(it) ? { userMoved: true } : {}),
            x: (Number(it.x) || 0) / prev, y: (Number(it.y) || 0) / prevY,
            width: (Number(it.width) || 0) / prev,
            ...(it.height !== undefined ? { height: (Number(it.height) || 0) / prevY } : {}),
            ...(it.fontSize !== undefined ? { fontSize: (Number(it.fontSize) || 0) / prev } : {}),
            ...(it.strokeWidth !== undefined ? { strokeWidth: (Number(it.strokeWidth) || 0) / prev } : {}),
            ...(it.textDefaults ? { defaults: {
              ...(it.textDefaults.x !== undefined ? { x: it.textDefaults.x / prev } : {}),
              ...(it.textDefaults.y !== undefined ? { y: it.textDefaults.y / prevY } : {}),
              ...(it.textDefaults.width !== undefined ? { width: it.textDefaults.width / prev } : {}),
              ...(it.textDefaults.fontSize !== undefined ? { fontSize: it.textDefaults.fontSize / prev } : {}),
            } } : {}) };
        }
        let fill = it.fill;
        if (part === 'title') {
          const ratio = effectiveTextContrast(it, t.bg);
          if (ratio === null || ratio < 4.5) fill = t.gold;
        }
        // 0.7.41, Hilal «هذا العنصر يتحرك كشريط ثم يعود كعصا»:
        // a classic rule is a thin horizontal band (height 1 in
        // its base), but a handle drag could inflate its box
        // height until the line rendered as a diagonal stick
        // corner-to-corner, and this branch then preserved the
        // corrupted base forever. A rule whose base height is
        // no longer thin (or whose box left the design) is
        // broken geometry, not his measurement: it returns to
        // the canonical thin rule, scaled with the board, in
        // every field/template/orientation, editor and PDF. A
        // sane deliberate move (thin, inside the design) keeps
        // its proportional place below.
        const isRule = part === 'rule-top' || part === 'rule-bottom';
        let ruleRepaired = false;
        if (isRule) {
          const canon = buildFieldTemplateItems(t, {}).find((x) => x.id === it.id);
          const sane = base && (Number(base.height) || 0) <= 16
            && !(part === 'rule-top' && base.y < (H >= 600 ? 56 : 26))
            && (Number(base.height) || 0) <= base.width * 0.25
            && base.width >= 100 && base.width <= 700
            && base.x >= -2 && base.x + base.width <= 952
            && base.y >= -2 && base.y <= H + 2;
          if (!sane && canon) {
            base = { x: canon.x, y: canon.y, width: canon.width,
              height: 1, strokeWidth: Number(canon.strokeWidth) || 3 };
            ruleRepaired = true;
          } else if (base) {
            base = { ...base, height: 1 };
          }
        }
        if (sx === 1 && sy === 1 && prev === 1 && fill === it.fill && !ruleRepaired
            && !(isRule && (it.shapeKind !== 'line' || (Number(it.height) || 0) > 4
              || Number(it.rotation || 0) !== 0)))
          return textPatches.has(it.id) ? [{ ...it, ...textPatches.get(it.id) }] : [it];
        const out = { ...it, ...(textPatches.get(it.id) || {}),
          x: R(base.x * sx), y: R(base.y * sy), width: R(base.width * sx),
          classicBase: base, classicScale: sx, classicScaleY: sy, fill };
        if (base.height !== undefined) out.height = Math.max(1, R(base.height * sy));
        if (isRule) {
          out.shapeKind = 'line';
          out.height = Math.max(1, R(sy));
          out.rotation = 0;
          if (ruleRepaired) {
            out.userMovedElement = undefined;
            out.userMovedShape = undefined;
          }
          // Stamp the canonical thin geometry so element/shape
          // reset restores the band, never the stick — and never
          // the deliberate moved place either (0.7.43).
          const ruleCanon = buildFieldTemplateItems(t, {})
            .find((x) => x.id === it.id);
          out.effectDefaults = { ...(out.effectDefaults || {}),
            geometry: ruleCanon
              ? { x: R(ruleCanon.x * sx), y: R(ruleCanon.y * sy),
                  width: R(ruleCanon.width * sx),
                  height: Math.max(1, R(sy)), opacity: out.opacity ?? 1,
                  boardDims: `${W}x${CH}` }
              : { x: out.x, y: out.y, width: out.width,
                  height: out.height, opacity: out.opacity ?? 1 } };
        }
        if (base.fontSize !== undefined) out.fontSize = Math.max(8, R(base.fontSize * sx));
        if (base.strokeWidth !== undefined) out.strokeWidth = Math.max(1, R(base.strokeWidth * sx));
        if (it.textDefaults) {
          out.textDefaults = { ...it.textDefaults,
            ...(base.defaults?.x !== undefined ? { x: R(base.defaults.x * sx) } : {}),
            ...(base.defaults?.y !== undefined ? { y: R(base.defaults.y * sy) } : {}),
            ...(base.defaults?.width !== undefined ? { width: R(base.defaults.width * sx) } : {}),
            ...(base.defaults?.fontSize !== undefined ? { fontSize: Math.max(8, R(base.defaults.fontSize * sx)) } : {}),
            ...(part === 'title' && fill === t.gold ? { fill: t.gold } : {}) };
        }
        const same = ['x', 'y', 'width', 'height', 'fontSize', 'strokeWidth', 'fill',
          'shapeKind', 'rotation']
          .every((k) => out[k] === it[k]) && it.classicScale === sx && it.classicScaleY === sy
          && JSON.stringify(out.effectDefaults) === JSON.stringify(it.effectDefaults)
          && JSON.stringify(out.classicBase) === JSON.stringify(it.classicBase);
        if (same) return [it];
        changed = true;
        return [out];
      }
    }
    if (!it || it.type !== 'shape' || typeof it.id !== 'string') return [it];
    const t = FIELD_TEMPLATES.find((x) => it.id.startsWith(`${x.id}-`));
    if (!t) return [it];
    const part = it.id.slice(t.id.length + 1);
    // 0.7.15, Hilal: transparent background box in fabrics
    // snaps up when dragged down. Any field shape he moved
    // stays where he put it (panel keeps full width below).
    if (!it.effectDefaults) {
      const canon = buildFieldTemplateItems(t, {}).find((x) => x.id === it.id)
        || classicFrameBars(t, W, CH).filter((b) => `${t.id}-${b.part}` === it.id)
          .map((b) => ({ fill: b.colour, stroke: b.colour, strokeWidth: 0 }))[0];
      if (canon) { changed = true; it = { ...it, effectDefaults: {
        fill: canon.fill, stroke: canon.stroke || '',
        strokeWidth: Number(canon.strokeWidth) || 0,
        gradientStops: canon.gradientStops ?? null,
        gradientPreset: canon.gradientPreset ?? null,
        gradientDirection: canon.gradientDirection ?? null } }; }
    }
    const H = fieldTemplateCanvasHeight(t);
    const tall = H >= 600;
    const m = tall ? 42 : 22;
    let patch = null;
    if (part === 'panel') {
      // 0.6.7, Hilal at 175%: vertical geometry is anchored to the
      // template's base height H, never the grown canvas height.
      // Texts stay at base coordinates when the frame grows, so a
      // band sized 16% of the grown height grew too tall and its
      // accent bar sank onto the title. Width still spans the
      // whole grown frame; height/position keep base proportion.
      const ps = portraitStacks.get(t.id);
      const bandH = t.style === 'modern'
        ? Math.min(R(H * 0.16), R(CH * 0.16))
        : Math.min(tall ? 48 : 18, Math.max(8, R(CH * 0.16)));
      // 0.7.12, Hilal «اقمشه»: band floating below the stack,
      // not on the board edge (grown/uniform frames skipped the
      // portrait stack, so layout 1 fell back to base H*0.84).
      // The band is ALWAYS pinned to its board edge, every
      // template/orientation/size, saved designs forced.
      // 0.7.15, Hilal «عند إنزال مربع الخلفيه للاسفل يرجع
      // للاعلى»: a panel he deliberately dragged stays where
      // he put it (full width both edges, clamped in board);
      // only an unmoved saved panel is pinned to its edge.
      // 0.7.18, Hilal «اين اختفت الكتابه»: a saved band whose
      // height had grown to cover the whole board hid the texts
      // (white on the pink gradient) in the PDF/preview. The
      // band keeps its template height always — extension is
      // width only, his dragged y stays — so it can never cover
      // the writing, saved designs repaired, all templates.
      // 0.7.21, Hilal «الان صار متجمد لايمتد فقط يتحرك بحجمه
      // الطبيعي»: a height HE set with the handles
      // (userSizedPanel) is his measurement and stays, clamped
      // inside the board; only an unsized saved band (the
      // whole-board bug era) returns to the template height.
      // Texts render above the band in editor and PDF either way.
      // 0.7.22, Hilal «اصلحيها»: band extended to cover the
      // whole board, texts cropped at the edges. The band is a
      // strip: his height is honoured only up to 1.6x the
      // template strip (~25.6% of the board), saved whole-board
      // heights repaired, all templates/orientations.
      // 0.7.23: no strip cap (it froze the band at the cap);
      // his sized height is honoured up to the whole board.
      const bandMaxH = Math.max(8, CH);
      // 0.7.54, Hilal «فراغ ابيض تحت مقاس ١٠٠» vertical: a
      // band he extended over the whole board kept its old
      // absolute height when the board turned portrait, so
      // the gradient stopped mid-board with white below.
      // A user-sized band keeps its PROPORTION of the board
      // when the board aspect changes at 100% (W=900): its
      // stamped board height (bandMaxHeight / geometry
      // boardDims) scales height and y to the new board.
      // Frame-grow zoom (W>900) keeps the anchored height.
      const stampDims = String(it.effectDefaults?.geometry?.boardDims || '');
      const stampH = Number(stampDims.split('x')[1]) || Number(it.bandMaxHeight) || 0;
      const aspectScale = (W === 900 && stampH > 0 && Math.abs(stampH - CH) > 2
        && (Number(it.height) || 0) <= stampH * 1.02)
        ? CH / stampH : 1;
      const rawH = Number(it.height) || bandH;
      // Already covering this board (orientation switch scaled
      // it): keep full cover, never scale a second time. And a
      // saved band exactly the template's landscape board height
      // on a portrait board was whole-board before the turn
      // (its stamp may already read the new board): restore
      // full cover instead of white below.
      const canonH = fieldTemplateCanvasHeight(t);
      const savedWholeLandscape = it.userSizedPanel && (Number(it.y) || 0) <= 2
        && CH > canonH * 1.4 && Math.abs(rawH - canonH) <= canonH * 0.02;
      const userH = !it.userSizedPanel ? bandH
        : savedWholeLandscape ? bandMaxH
        : rawH >= CH * 0.9 ? bandMaxH
        : Math.max(8, Math.min(bandMaxH, R(rawH * aspectScale)));
      const userY = it.userMovedPanel
        ? Math.max(0, Math.min(CH - userH,
            R((Number(it.y) || 0) * (rawH >= CH * 0.9 ? 1 : aspectScale)))) : null;
      // 0.7.19, Hilal «الشريط الشفاف عاد كسابق عهده وايضا
      // اختفاء لونه من الاقمشه»: after 0.7.18 capped the saved
      // whole-board band height, its colour stayed the board
      // colour (the grown band had been treated as background
      // and its gradient cleared), so only its outline showed.
      // Restore the template gradient whenever the saved band
      // is effectively invisible on its board; a deliberate
      // visible colour/gradient and his dragged y stay.
      const canonStops = t.style === 'modern' && t.layout === 1
        ? [0, t.gold, 1, t.accent] : [0, t.accent, 1, t.gold];
      const stops = Array.isArray(it.gradientStops)
        ? it.gradientStops.filter((v) => typeof v === 'string') : [];
      const colours = stops.length ? stops : [it.fill];
      const deliberatePreset = ['gold','sunset','ocean','forest','rose','amber','violet','turquoise','crimson','night'].includes(it.gradientPreset);
      const visible = deliberatePreset || ((Number(it.opacity ?? 1) || 0) >= 0.05 && colours.some((c) => {
        const ratio = effectiveTextContrast({ fill: c, opacity: it.opacity ?? 1 }, t.bg);
        return ratio !== null && ratio >= 1.15;
      }));
      patch = { x: 0, y: userY ?? 0, width: W, height: userH, ...(Number(it.rotation) ? { rotation: 0 } : {}),
        bandMaxHeight: bandMaxH,
        effectDefaults: { fill: t.accent, stroke: t.accent, strokeWidth: 0,
          gradientStops: canonStops, gradientPreset: 'custom',
          gradientDirection: 'horizontal' },
        ...(visible ? {} : { fill: t.accent, stroke: t.accent, strokeWidth: 0,
          gradientStops: canonStops, gradientPreset: 'custom',
          gradientDirection: 'horizontal', opacity: 1 }) };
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
      // 0.7.4: in portrait the bar rides with the compact stack
      // (just above the title), not stranded under the top band
      // a board-height away from the words it accents.
      const ps = portraitStacks.get(t.id);
      const finalTitleY = textPatches.get(`${t.id}-title`)?.y
        ?? (items || []).find((x) => x && x.id === `${t.id}-title`)?.y;
      patch = t.layout === 0
        ? { x: 350, y: ps && finalTitleY !== undefined ? R(finalTitleY - 18) : modernFieldLayout(t, false).barY, width: 200, height: 8 }
        : { x: 390, y: ps && finalTitleY !== undefined ? R(finalTitleY - 18) : modernFieldLayout(t, false).barY, width: 120, height: 10 };
    } else if (part === 'dot' && t.style === 'modern') {
      const ps = portraitStacks.get(t.id);
      patch = t.layout === 0
        ? { x: W - 110, y: ps ? Math.max(Math.min(R(H * 0.16), R(CH * 0.16)) + 10, R(ps.titleY - 96)) : H - 92, width: 64, height: 64 }
        : { x: 46, y: H - 68, width: 44, height: 44 };
    } else if ((part === 'frame-outer' || part === 'frame-inner') && t.style === 'classic') {
      // 0.7.0: saved stroked-rectangle ring expands into its four
      // filled bars, anchored to the base design.
      changed = true;
      return classicFrameBars(t, W, CH).filter((bar) => bar.part.startsWith(`${part}-`))
        .map((bar) => ({ ...it, userMovedElement: undefined, userMovedShape: undefined,
          id: `${t.id}-${bar.part}`, shapeKind: 'rectangle',
          x: bar.x, y: bar.y, width: bar.width, height: bar.height,
          fill: bar.colour, stroke: bar.colour, strokeWidth: 0,
          gradientStops: undefined, gradientPreset: undefined, gradientDirection: undefined }));
    } else if (/^frame-(outer|inner)-(top|bottom|left|right)$/.test(part) && t.style === 'classic') {
      const bar = classicFrameBars(t, W, CH).find((b) => b.part === part);
      patch = { x: bar.x, y: bar.y, width: bar.width, height: bar.height,
        fill: bar.colour, stroke: bar.colour, strokeWidth: 0 };
    } else if ((part === 'rule-top' || part === 'rule-bottom') && t.style === 'classic') {
      // Same 0.6.8 centre rule as the modern bar: rules centre
      // on the base design (450), not the grown canvas. In
      // portrait they follow the compact centred stack (0.7.3).
      const ps = portraitStacks.get(t.id);
      patch = ps
        ? { x: 300, width: 300, y: R((part === 'rule-top'
            ? ps.titleY - 34 : ps.stackBottom - 60)) }
        : { x: 300, width: 300 };
    }
    if (!patch) return [it];
    // 0.7.28: stamp this board's canonical geometry so element/
    // shape reset can restore the dot (and every field shape) to
    // its natural size/place. A shape he moved/resized keeps his
    // geometry on screen; only the stamp is refreshed.
    const canonGeometry = part === 'panel'
      ? { x: 0, y: 0, width: W,
          height: t.style === 'modern'
            ? Math.min(R(H * 0.16), R(CH * 0.16))
            : Math.min(tall ? 48 : 18, Math.max(8, R(CH * 0.16))),
          opacity: 1 }
      : { x: patch.x ?? it.x, y: patch.y ?? it.y,
          width: patch.width ?? it.width, height: patch.height ?? it.height,
          opacity: part === 'dot' ? (t.layout === 0 ? 0.85 : 0.9)
            : patch.opacity ?? it.effectDefaults?.geometry?.opacity ?? it.opacity ?? 1 };
    const stampedDefaults = { ...(patch.effectDefaults || it.effectDefaults || {}),
      geometry: { ...canonGeometry, boardDims: `${W}x${CH}` } };
    // 0.7.39: structural template decoration — classic frame
    // bars, corner stars and rules — always follows the
    // board (the modern panel already did), whatever
    // saved userMoved flag it carries; the flags are stripped
    // so they cannot freeze it again after save/reopen. A dot
    // or any other shape he moved keeps his place (0.7.17/33).
    const structural = /^frame-(outer|inner)-(top|bottom|left|right)$/.test(part)
      || part === 'rule-top' || part === 'rule-bottom';
    // 0.7.47: a frame bar inflated to a tall orange rectangle
    // (Hilal's three photographed bands, 122-243 thick against
    // a canonical 2-5) is broken geometry, not a user
    // measurement: it returns to its canonical thin bar at
    // every board size, whatever flag it carries. A sane thin
    // bar he deliberately moved/resized keeps his geometry
    // (0.7.17), as do his own shapes and texts.
    const structuralAuto = (() => {
      if (!structural || t.style !== 'classic') return false;
      const baseBar = classicFrameBars(t).find((b) => b.part === part);
      if (!baseBar) return false;
      const vertical = part.endsWith('-left') || part.endsWith('-right');
      const thick = vertical ? Number(it.width) || 0 : Number(it.height) || 0;
      const canonThick = vertical ? baseBar.width : baseBar.height;
      if (thick > Math.max(20, canonThick * 4 * Math.max(1, W / 900)))
        return true;
      // Exactly canonical at some board scale: auto-placed,
      // flag stripped so it expands with the board (0.7.39).
      const near = (a, b) => Math.abs(a - b) <= Math.max(2, Math.abs(b) * 0.02);
      const sx = (Number(it.width) || 0) / baseBar.width;
      const horizontal = !vertical;
      const sy = horizontal
        ? (baseBar.y > 0 ? (Number(it.y) || 0) / baseBar.y : 1)
        : (Number(it.height) || 0) / baseBar.height;
      return sx > 0 && sy > 0
        && near(Number(it.x) || 0, baseBar.x * sx)
        && near(Number(it.y) || 0, baseBar.y * sy)
        && near(Number(it.height) || 0, horizontal ? baseBar.height * sx : baseBar.height * sy);
    })();
    if (it.userMovedShape && part !== 'panel' && !structuralAuto) {
      if (JSON.stringify(it.effectDefaults) === JSON.stringify(stampedDefaults)) return [it];
      changed = true;
      return [{ ...it, effectDefaults: stampedDefaults }];
    }
    patch = { ...patch, effectDefaults: stampedDefaults,
      ...(structural && structuralAuto ? { userMovedElement: undefined, userMovedShape: undefined } : {}) };
    if (Object.entries(patch).every(([k, v]) => v === undefined ? it[k] === undefined
      : typeof v === 'string' ? it[k] === v
      : v && typeof v === 'object' ? JSON.stringify(it[k]) === JSON.stringify(v)
      : Number(it[k]) === v)) return [it];
    changed = true;
    return [{ ...it, ...patch }];
  });
  // 0.7.29: the stack fit above can scale a title font up until
  // it wraps to two lines only AFTER the entry repair judged it
  // single-line. Repair line height again at final geometry so
  // a wrapped Arabic title never renders its lines touching,
  // in any field/template/orientation, editor and PDF alike.
  const fitted = repairArabicLineHeight(changed ? next : items, CH, W);
  // 0.7.43, Hilal «ازحت عنصر... كيف اعيده الى موضعه الاول» /
  // «لايعمل»: stamp every field-template element's canonical
  // geometry for THIS board (both orientations, grown frames)
  // while it sits unmoved, so element reset returns the exact
  // composition place. A deliberately moved element keeps its
  // earlier stamp untouched — the moved place is never stamped
  // as the original.
  const dims = `${W}x${CH}`;
  let stampChanged = false;
  const stamped = fitted.map((it) => {
    if (!it || typeof it.id !== 'string'
      || !FIELD_TEMPLATES.some((t) => it.id.startsWith(`${t.id}-`))) return it;
    const geometry = { x: Number(it.x) || 0, y: Number(it.y) || 0,
      width: Number(it.width) || 0,
      ...(it.type === 'shape' ? { height: Number(it.height) || 0 } : {}),
      ...(it.type === 'text' ? { fontSize: Number(it.fontSize) || 0 } : {}),
      opacity: it.opacity ?? 1 };
    const old = it.effectDefaults?.geometry;
    const sameGeometry = !!old && ['x', 'y', 'width', 'height', 'fontSize']
      .every((k) => geometry[k] === undefined ? old[k] === undefined
        : Number(old[k]) === geometry[k]);
    const moved = it.userMovedElement || it.userMovedShape || it.userMovedPanel;
    if (moved && !sameGeometry) return it;
    if (sameGeometry && old.boardDims === dims
      && Number(old.opacity ?? 1) === Number(geometry.opacity)) return it;
    stampChanged = true;
    return { ...it, effectDefaults: { ...(it.effectDefaults || {}),
      geometry: { ...geometry, boardDims: dims } } };
  });
  // 0.7.49: the fixed square frame is enforced canonically
  // on every fit (fresh, saved, grown, portrait, print):
  // exactly one for the primary template, fixed and locked.
  // 0.7.52, Hilal «عند ابعاد الاسم عن الخط بعدها الخط يذهب
  // خلف الاسم تلقائيا ولا أستطيع تحريره»: the 0.7.51 line
  // was recomputed from the title's CURRENT place on every
  // fit, so moving the name away dragged the line after it
  // and, being fixed/locked, he could not edit it either.
  // All solutions at once, every field/template/orientation,
  // editor and PDF: the line is ANCHORED to its template
  // place — moving/resizing the name never moves it — and
  // tapping the line itself edits it (move, resize, colour,
  // hide, lock, delete all persist; a deleted line stays
  // deleted). Canonical placement below the title ink
  // (titleRuleY) applies only to a fresh template, a
  // pre-0.7.51 stuck/junk line, or an unedited line when the
  // board itself changes size/orientation; a line he edited
  // scales proportionally with the board instead.
  const fixedCounts = new Map();
  for (const it of stamped || []) {
    if (!it || typeof it.id !== 'string') continue;
    const t = FIELD_TEMPLATES.find((x) => it.id.startsWith(`${x.id}-`));
    if (t) fixedCounts.set(t.id, (fixedCounts.get(t.id) || 0)
      + (it.type === 'text' ? 3 : 1));
  }
  const fixedPrimaryId = [...fixedCounts.entries()]
    .sort((a, b) => b[1] - a[1])[0]?.[0];
  const fixedPrimary = FIELD_TEMPLATES.find((x) => x.id === fixedPrimaryId);
  if (!fixedPrimary) return stampChanged ? stamped : fitted;
  const fH = fieldTemplateCanvasHeight(fixedPrimary);
  const fTall = fH >= 600;
  const inset = Math.max(8, Math.min(R((fTall ? 42 : 22) * W / 900),
    Math.floor(Math.min(W, CH) / 4)));
  const fTitle = (stamped || []).find((x) => x && x.id === `${fixedPrimaryId}-title`);
  const fSub = (stamped || []).find((x) => x && x.id === `${fixedPrimaryId}-sub`);
  const ruleW = Math.max(60, R(Math.min(360 * W / 900, W * 0.5)));
  const titleCentre = fTitle
    ? (Number(fTitle.x) || 0) + (Number(fTitle.width) || 0) / 2 : W / 2;
  const canonFrame = { x: inset, y: inset, width: W - 2 * inset,
    height: CH - 2 * inset, shapeKind: 'rectangle',
    fill: 'rgba(0,0,0,0)', stroke: fixedPrimary.gold,
    strokeWidth: Math.max(2, R((fTall ? 4 : 3) * W / 900)) };
  const canonRule = { x: R(titleCentre - ruleW / 2),
    y: fTitle ? titleRuleY(fTitle, fSub) : R(CH * 0.4),
    width: ruleW, height: 1, shapeKind: 'line',
    fill: fixedPrimary.accent, stroke: fixedPrimary.accent,
    strokeWidth: Math.max(2, R(3 * W / 900)) };
  // The line as it arrived (pre-stamp): its stamp decides
  // whether its place is his anchored place or old junk.
  const rawRule = (fitted || []).find((x) => x
    && x.id === `${fixedPrimaryId}-title-rule`);
  // Auto-fit commits stamp userMoved flags on every piece
  // (0.7.39 frozen designs); a line still exactly at its
  // fresh-build geometry was never deliberately edited.
  const buildRule = rawRule ? buildFieldTemplateItems(fixedPrimary, {})
    .find((x) => x.id === `${fixedPrimaryId}-title-rule`) : null;
  const ruleAtBuild = !!rawRule && !!buildRule
    && ['x', 'y', 'width', 'height'].every((k) =>
      Math.abs((Number(rawRule[k]) || 0) - (Number(buildRule[k]) || 0)) <= 1);
  const ruleStamp = rawRule?.effectDefaults?.geometry;
  const ruleAtStamp = !!rawRule && !!ruleStamp
    && ['x', 'y', 'width'].every((k) => ruleStamp[k] === undefined
      || Math.abs((Number(rawRule[k]) || 0) - Number(ruleStamp[k])) <= 1.5);
  const ruleEdited = !!(rawRule?.userMovedElement || rawRule?.userMovedShape)
    && !ruleAtBuild && !ruleAtStamp;
  const ruleStampDims = rawRule?.effectDefaults?.geometry?.boardDims;
  const ruleValid = !!rawRule && rawRule.type === 'shape'
    && rawRule.shapeKind === 'line'
    && Number(rawRule.width) >= 20 && Number(rawRule.width) <= W * 0.85
    && Number(rawRule.height) >= 1
    && Number(rawRule.height) <= (ruleEdited ? 24 : 6)
    && Number(rawRule.x) >= -50 && Number(rawRule.x) < W
    && Number(rawRule.y) >= 0 && Number(rawRule.y) < CH
    && (ruleEdited || !(Number(rawRule.rotation) || 0));
  // 0.7.53, Hilal «الخط تحت دعوه كالشريط الملون»: an
  // unedited line detached far below the title ink (or
  // crossing it, or band-wide) is repaired to the thin
  // line under the title, even wearing an anchored
  // stamp. A line he edited, or a title he moved away
  // from its anchored line (0.7.52), stays exactly.
  const ruleDetached = ruleValid && !ruleEdited && fTitle
    && !deliberateMoved(fTitle)
    && ((Number(rawRule.y) || 0) > canonRule.y
        + Math.max(48, (Number(fTitle.fontSize) || 24) * 0.55)
      || (Number(rawRule.y) || 0) < titleInkBottom(fTitle) + 8
      || (Number(rawRule.width) || 0) > W * 0.55);
  const ruleAnchored = ruleValid && !ruleDetached
    && Number(rawRule.topBandV) >= 51
    && String(ruleStampDims || '') === `${W}x${CH}`;
  const ruleScaled = ruleValid && ruleEdited && ruleStampDims
    && String(ruleStampDims) !== `${W}x${CH}`;
  let ruleGeom = canonRule;
  if (ruleAnchored || (ruleValid && ruleEdited && !ruleStampDims)) {
    ruleGeom = { x: Number(rawRule.x) || 0, y: Number(rawRule.y) || 0,
      width: Number(rawRule.width) || ruleW,
      height: Number(rawRule.height) || 1, shapeKind: 'line',
      fill: rawRule.fill || canonRule.fill,
      stroke: rawRule.stroke || rawRule.fill || canonRule.stroke,
      strokeWidth: Number(rawRule.strokeWidth) || canonRule.strokeWidth };
  } else if (ruleScaled) {
    const [oW, oCH] = String(ruleStampDims).split('x').map(Number);
    const sx = oW > 0 ? W / oW : 1, sy = oCH > 0 ? CH / oCH : 1;
    ruleGeom = { x: R((Number(rawRule.x) || 0) * sx),
      y: R((Number(rawRule.y) || 0) * sy),
      width: Math.max(20, R((Number(rawRule.width) || ruleW) * sx)),
      height: Number(rawRule.height) || 1, shapeKind: 'line',
      fill: rawRule.fill || canonRule.fill,
      stroke: rawRule.stroke || rawRule.fill || canonRule.stroke,
      strokeWidth: Number(rawRule.strokeWidth) || canonRule.strokeWidth };
  }
  const ruleCanonical = ruleGeom === canonRule;
  // A line deleted while editable (stamp 52 on the rest of
  // the template) stays deleted; an older missing line is
  // restored canonically once.
  const ruleDeleted = !rawRule && (fitted || []).some((x) => x
    && typeof x.id === 'string' && x.id.startsWith(`${fixedPrimaryId}-`)
    && Number(x.topBandV) >= 52);
  let fixedChanged = false;
  const withFixed = (stamped || []).map((it) => {
    if (!it || typeof it.id !== 'string') return it;
    const part = it.id.startsWith(`${fixedPrimaryId}-`)
      ? it.id.slice(fixedPrimaryId.length + 1) : null;
    let base = it;
    if (!(Number(it.topBandV) >= 53) && part) {
      base = { ...it, topBandV: 53 };
      fixedChanged = true;
    }
    if (part === 'title-rule') {
      const defaults = ruleCanonical
        ? { ...(base.effectDefaults || {}),
            fill: canonRule.fill, stroke: canonRule.stroke,
            strokeWidth: canonRule.strokeWidth,
            gradientStops: null, gradientPreset: null,
            gradientDirection: null,
            geometry: { x: canonRule.x, y: canonRule.y,
              width: canonRule.width, height: canonRule.height,
              opacity: 1, boardDims: `${W}x${CH}` } }
        : { ...(base.effectDefaults || {}),
            ...(ruleEdited ? {} : { geometry: {
              x: ruleGeom.x, y: ruleGeom.y, width: ruleGeom.width,
              height: ruleGeom.height, opacity: 1,
              boardDims: `${W}x${CH}` } }) };
      const out = { ...base, ...ruleGeom, type: 'shape',
        effectDefaults: defaults,
        // Editable again, but anchored: never fixed, and the
        // 0.7.51 lock migrates off; a lock he sets himself
        // afterwards (stamp 52, not fixed) is honoured.
        fixed: undefined,
        locked: Number(rawRule?.topBandV) >= 52 && !rawRule?.fixed
          ? !!rawRule.locked : false,
        hidden: Number(rawRule?.topBandV) >= 52 ? !!rawRule.hidden : false,
        opacity: ruleCanonical ? 1 : (rawRule?.opacity ?? 1),
        rotation: ruleCanonical ? 0 : (Number(rawRule?.rotation) || 0),
        ...(ruleCanonical ? { userMovedElement: undefined,
          userMovedShape: undefined, gradientStops: undefined,
          gradientPreset: undefined, gradientDirection: undefined } : {}) };
      if (JSON.stringify(out) === JSON.stringify(it)) return it;
      fixedChanged = true;
      return out;
    }
    if (part !== 'frame-square') return base;
    const defaults = { ...(base.effectDefaults || {}),
      fill: canonFrame.fill, stroke: canonFrame.stroke,
      strokeWidth: canonFrame.strokeWidth,
      gradientStops: null, gradientPreset: null,
      gradientDirection: null,
      geometry: { x: canonFrame.x, y: canonFrame.y,
        width: canonFrame.width, height: canonFrame.height,
        opacity: 1, boardDims: `${W}x${CH}` } };
    const out = { ...base, ...canonFrame, type: 'shape',
      effectDefaults: defaults,
      fixed: true, locked: true, hidden: false, opacity: 1,
      rotation: 0, userMovedElement: undefined,
      userMovedShape: undefined, gradientStops: undefined,
      gradientPreset: undefined, gradientDirection: undefined };
    if (JSON.stringify(out) === JSON.stringify(it)) return it;
    fixedChanged = true;
    return out;
  });
  for (const part of ['frame-square', 'title-rule']) {
    if (part === 'title-rule' && ruleDeleted) continue;
    if (withFixed.some((x) => x && x.id === `${fixedPrimaryId}-${part}`)) continue;
    const canon = buildFieldTemplateItems(fixedPrimary, {})
      .find((x) => x.id === `${fixedPrimaryId}-${part}`);
    if (!canon) continue;
    fixedChanged = true;
    const geom = part === 'frame-square' ? canonFrame : canonRule;
    const panelAt = withFixed.findIndex((x) => x
      && x.id === `${fixedPrimaryId}-panel`);
    withFixed.splice(panelAt >= 0 ? panelAt + 1 : 0, 0,
      { ...canon, ...geom, topBandV: 53,
        ...(part === 'frame-square'
          ? { fixed: true, locked: true }
          : { fixed: undefined, locked: false }),
        hidden: false, opacity: 1, rotation: 0,
        effectDefaults: { ...(canon.effectDefaults || {}),
          fill: geom.fill, stroke: geom.stroke,
          strokeWidth: geom.strokeWidth,
          gradientStops: null, gradientPreset: null,
          gradientDirection: null,
          geometry: { x: geom.x, y: geom.y,
            width: geom.width, height: geom.height,
            opacity: 1, boardDims: `${W}x${CH}` } } });
  }
  return (stampChanged || fixedChanged) ? withFixed : fitted;
}


// 0.7.54, Hilal approved full company data + logo in paper
// templates: a saved field-paper design (built before this, or
// fresh-opened unfilled) gains the full company block and logo
// on return/refill, every paper field template, both
// orientations, editor and print (same items). Rules, all at
// once: a contact block he rewrote himself is kept on normal
// return (force refills it); a block/logo he deleted by hand
// is never revived (companyContactV/companyLogoV stamps ride
// on the remaining pieces, force refill excepted); nothing is
// duplicated; his geometry is untouched.
export function applyCompanyDataToFieldPaperItems(t, items, company = {}, opts = {}) {
  const force = !!opts.force;
  if (!t || t.field !== 'paper' || !Array.isArray(items)) return items;
  const hasData = ['name','address','phone','email','website']
    .some((k) => String(company[k] || '').trim()) || !!company.logo;
  if (!hasData) return items;
  const reference = buildFieldTemplateItems(t, company);
  const refContact = reference.find((x) => x.id === `${t.id}-contact`);
  const refLogo = reference.find((x) => x.id === 'company-logo');
  const mine = items.filter((x) => x && typeof x.id === 'string'
    && x.id.startsWith(`${t.id}-`));
  const contactStamped = mine.some((x) => Number(x.companyContactV) >= 54);
  const logoStamped = mine.some((x) => Number(x.companyLogoV) >= 54);
  // No duplication: if he already wrote the company name as
  // another line (e.g. the title), the block omits its name
  // line instead of repeating it.
  const name = String(company.name || '').trim();
  const nameElsewhere = !!name && items.some((x) => x && x.type === 'text'
    && x.id !== `${t.id}-contact`
    && String(x.text || '').includes(name));
  const refText = refContact
    ? (nameElsewhere ? paperCompanyText({ ...company, name: '' }) : refContact.text)
    : '';
  let changed = false;
  let next = items.map((item) => {
    if (item.id === 'company-logo' && company.logo && item.src !== company.logo) {
      changed = true;
      return { ...item, src: company.logo,
        sourceWidth: company.logoWidth || item.sourceWidth || 1,
        sourceHeight: company.logoHeight || item.sourceHeight || 1 };
    }
    if (item.id === `${t.id}-contact` && refContact && refText) {
      const cur = String(item.text || '').trim();
      const missing = ['name','address','phone','email','website']
        .some((k) => String(company[k] || '').trim()
          && !(k === 'name' && nameElsewhere)
          && !cur.includes(String(company[k]).trim()));
      const partial = /العنوان:|الهاتف:|البريد:|الموقع:/.test(cur);
      if (force || !cur || (missing && (partial
          || cur === String(item.textDefaults?.text || '').trim()))) {
        if (cur !== refText.trim()) {
          changed = true;
          // His place/size stay; only the words complete, and
          // the font never grows past the reference fit.
          return { ...item, text: refText,
            fontSize: Math.min(item.fontSize || refContact.fontSize, refContact.fontSize),
            lineHeight: Math.max(Number(item.lineHeight) || 1.2,
              arabicLineHeightFloor({ ...item, text: refText }) || 1.2),
            textDefaults: { ...(item.textDefaults || {}), text: refText } };
        }
      }
    }
    return item;
  });
  if (refContact && refText && !next.some((x) => x.id === refContact.id)
      && (force || !contactStamped)) {
    // An unedited «اكتب التفاصيل هنا» placeholder makes way
    // for the company block; his written detail line stays.
    next = next.filter((x) => !(x.id === `${t.id}-detail`
      && String(x.text || '').trim() === tr('اكتب التفاصيل هنا')));
    next = [...next, { ...refContact, text: refText,
      textDefaults: { ...(refContact.textDefaults || {}), text: refText } }];
    changed = true;
  }
  if (refLogo && !next.some((x) => x.id === 'company-logo')
      && (force || !logoStamped)) {
    const firstText = next.findIndex((x) => x.type === 'text');
    next = [...next];
    if (firstText >= 0) next.splice(firstText, 0, { ...refLogo });
    else next.push({ ...refLogo });
    changed = true;
  }
  // Stamp what is now present, so a later hand deletion of
  // either piece is honoured instead of revived.
  const stampContact = next.some((x) => x.id === `${t.id}-contact`);
  const stampLogo = next.some((x) => x.id === 'company-logo');
  if (stampContact || stampLogo) {
    next = next.map((x) => {
      if (!x || typeof x.id !== 'string' || !x.id.startsWith(`${t.id}-`)) return x;
      const add = { ...(stampContact && !(Number(x.companyContactV) >= 54)
          ? { companyContactV: 54 } : {}),
        ...(stampLogo && !(Number(x.companyLogoV) >= 54)
          ? { companyLogoV: 54 } : {}) };
      if (!Object.keys(add).length) return x;
      changed = true;
      return { ...x, ...add };
    });
  }
  return changed ? next : items;
}
