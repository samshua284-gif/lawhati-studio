// 0.7.44, Hilal: «عندما تريد الجهه الثانيه من القالب في وضع تحريك
// العنصر تتحرك العناصر في الاطار لان مقابضها طويله اجعلي ظهور
// المقابض مرتبط بضغط على الكلمه او العنصر ليس بظهورها عندما تضغط
// بجانب العناصر» + «لكل المجالات الارضيه والجويه» — handles appear
// only when the press lands on the word/element itself, never beside
// it inside its long box. This supersedes the wide-box picks
// (0.5.8 press anywhere inside the words box, selected shape over
// writing, Transformer back-rect drag): a press in the empty part of
// a long text/shape box now belongs to whatever exact element is
// under it, or to the board (pan/deselect), in every field,
// template and orientation. A small finger tolerance (screen px)
// keeps a real tap on a thin rule/dot/word working; the 0.7.33
// small-element finger area stays for tiny elements only.
import { shapeBox, isBoardCoverShape, smallShapeHitPad } from './shapeDrag.js';
import { shapePoints } from './shapeTransform.js';
import { textLocalPoint, textBoxHeight } from './textFixed.js';
import { effectiveLetterSpacing } from './letterSpacing.js';

export const EXACT_HIT_TOLERANCE_PX = 8;

function rotatePoint(dx, dy, rotationDeg) {
  const rot = ((Number(rotationDeg) || 0) * Math.PI) / 180;
  if (!rot) return { x: dx, y: dy };
  const cos = Math.cos(-rot), sin = Math.sin(-rot);
  return { x: dx * cos - dy * sin, y: dx * sin + dy * cos };
}

// Estimated rendered width of one line when Konva's measured
// textArr is unavailable (tests, first paint). Factors match the
// Arabic line-height estimator: display faces ~0.58em, Cairo 0.5em.
export function estimateLineWidth(item, line) {
  const fontSize = Number(item?.fontSize) > 0 ? Number(item.fontSize) : 24;
  const arabicEm = /Cairo/.test(String(item?.fontFamily || '')) ? 0.5 : 0.58;
  let em = 0;
  for (const ch of String(line || '')) {
    if (/[\u064B-\u065F\u0670]/.test(ch)) continue;
    em += ch === ' ' ? 0.3 : /[\u0600-\u06FF]/.test(ch) ? arabicEm : 0.55;
  }
  const spacing = effectiveLetterSpacing(item);
  return em * fontSize + Math.max(0, String(line || '').length - 1) * spacing;
}

// Wrap explicit lines by estimated width, as Konva wraps by box
// width, so a wrapped title's second line is hit where it renders.
export function textHitLines(item, measuredWidths) {
  const width = Math.max(1, Number(item?.width) || 1);
  if (Array.isArray(measuredWidths) && measuredWidths.length) {
    return measuredWidths.map((w) => Math.min(width, Math.max(1, Number(w) || 1)));
  }
  const lines = [];
  for (const raw of String(item?.text || '').split(/\r?\n/)) {
    const words = raw.split(/\s+/).filter(Boolean);
    if (!words.length) { lines.push(1); continue; }
    let cur = '';
    for (const word of words) {
      const next = cur ? `${cur} ${word}` : word;
      if (cur && estimateLineWidth(item, next) > width) {
        lines.push(Math.min(width, estimateLineWidth(item, cur)));
        cur = word;
      } else cur = next;
    }
    lines.push(Math.min(width, Math.max(1, estimateLineWidth(item, cur))));
  }
  return lines.length ? lines : [1];
}

// Press on the glyphs themselves: inside a rendered line's width
// (by alignment) and its glyph band, not the empty box beside it.
export function pointOnTextGlyphs(item, point, opts = {}) {
  if (!item || item.type !== 'text' || !point) return false;
  const pad = Math.max(0, Number(opts.pad) || 0);
  const width = Math.max(1, Number(item.width) || 1);
  const fontSize = Number(item.fontSize) > 0 ? Number(item.fontSize) : 24;
  const lineHeight = Math.max(1, Number(item.lineHeight) || 1.2);
  const lines = textHitLines(item, opts.measuredWidths);
  const p = textLocalPoint(item, point);
  const align = item.align || 'center';
  for (let i = 0; i < lines.length; i++) {
    const lw = lines[i];
    const x0 = align === 'left' ? 0 : align === 'right' ? width - lw : (width - lw) / 2;
    const lineTop = i * fontSize * lineHeight;
    const glyphH = fontSize * 1.15;
    const y0 = lineTop + Math.max(0, (fontSize * lineHeight - glyphH) / 2);
    if (p.x >= x0 - pad && p.x <= x0 + lw + pad
      && p.y >= y0 - pad && p.y <= y0 + glyphH + pad) return true;
  }
  return false;
}

function pointInPolygon(px, py, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 2; i < pts.length; j = i, i += 2) {
    const xi = pts[i], yi = pts[i + 1], xj = pts[j], yj = pts[j + 1];
    if (((yi > py) !== (yj > py))
      && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function distToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1, dy = y2 - y1;
  const len2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / len2));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

// Press on the shape's own body: ellipse/triangle/star by their
// real outline (empty box corners miss), line/arrow/rule by the
// segment itself, rectangle/panel by its filled body.
export function pointOnShapeBody(item, point, opts = {}) {
  if (!item || item.type !== 'shape' || !point) return false;
  const pad = Math.max(0, Number(opts.pad) || 0);
  const box = shapeBox(item);
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  const local = rotatePoint(point.x - cx, point.y - cy, item.rotation);
  const hw = box.width / 2, hh = box.height / 2;
  if (item.shapeKind === 'ellipse') {
    const rx = hw + pad, ry = hh + pad;
    return (local.x * local.x) / (rx * rx) + (local.y * local.y) / (ry * ry) <= 1;
  }
  if (item.shapeKind === 'triangle' || item.shapeKind === 'star') {
    if (pointInPolygon(local.x, local.y, shapePoints(item))) return true;
    // Finger tolerance: near an edge counts, the empty corner far
    // from every edge does not.
    const pts = shapePoints(item);
    for (let i = 0; i < pts.length; i += 2) {
      const j = (i + 2) % pts.length;
      if (distToSegment(local.x, local.y, pts[i], pts[i + 1], pts[j], pts[j + 1]) <= pad) return true;
    }
    return false;
  }
  if (item.shapeKind === 'line' || item.shapeKind === 'arrow') {
    // Stored x/y is the segment start, width/height its run.
    const p = rotatePoint(point.x - (Number(item.x) || 0), point.y - (Number(item.y) || 0), item.rotation);
    const band = Math.max(pad, (Number(item.strokeWidth) || 0) / 2,
      item.shapeKind === 'arrow' ? 7 : 0);
    return distToSegment(p.x, p.y, 0, 0, Number(item.width) || 0, Number(item.height) || 0) <= band;
  }
  return Math.abs(local.x) <= hw + pad && Math.abs(local.y) <= hh + pad;
}

export function pointOnImageBody(item, point, opts = {}) {
  if (!item || item.type !== 'image' || !point) return false;
  const pad = Math.max(0, Number(opts.pad) || 0);
  const w = Math.max(1, Number(item.width) || 1);
  const h = Math.max(1, Number(item.height) || 1);
  const cx = (Number(item.x) || 0) + w / 2, cy = (Number(item.y) || 0) + h / 2;
  const local = rotatePoint(point.x - cx, point.y - cy, item.rotation);
  return Math.abs(local.x) <= w / 2 + pad && Math.abs(local.y) <= h / 2 + pad;
}

export function pointOnExactElement(item, point, opts = {}) {
  if (!item || item.hidden || item.fixed || !point) return false; // 0.7.49/50: the fixed frame is never picked; the title line is editable
  if (item.type === 'text') return pointOnTextGlyphs(item, point, opts);
  if (item.type === 'shape') return pointOnShapeBody(item, point, opts);
  if (item.type === 'image') return pointOnImageBody(item, point, opts);
  return false;
}

// Topmost exact element at the press. Render order: panels behind,
// then items in list order (later = on top). A board-cover surface
// is returned only when nothing exact sits above it, so pressing
// beside a word over the cover pans/selects the cover, never the
// word. Tiny elements keep their 0.7.33 finger area (nearest wins)
// when no exact hit exists. Locked elements are exact-pickable for
// selection/unlock but flagged so callers never drag them; frozen
// elements are tap-through.
export function pickExactElement(items, point, opts = {}) {
  const { canvasWidth = 900, canvasHeight = 500, displayScale = 1,
    isFrozen = () => false, measuredWidthsFor = null } = opts;
  const ds = Number(displayScale) > 0 ? Number(displayScale) : 1;
  const pad = EXACT_HIT_TOLERANCE_PX / ds;
  const list = items || [];
  const ordered = [
    ...list.filter((it) => it && it.type === 'shape' && /-panel$/.test(it.id || '')),
    ...list.filter((it) => !(it && it.type === 'shape' && /-panel$/.test(it.id || ''))),
  ];
  let cover = null;
  // 0.7.50, Hilal «الخط ملتصق بالاسم لا استطيع تحريره»:
  // a press dead on an element's own body beats another
  // element's finger-tolerance pad — the editable title
  // line sits inside the title's padded glyph band, so a
  // single padded pass always picked the title and the line
  // could never be selected. Exact pass first, padded second.
  for (const passPad of [0, pad]) {
    for (let i = ordered.length - 1; i >= 0; i--) {
      const it = ordered[i];
      if (!it || it.hidden || it.fixed || isFrozen(it)) continue;
      const hit = pointOnExactElement(it, point, {
        pad: passPad, measuredWidths: measuredWidthsFor ? measuredWidthsFor(it) : null,
      });
      if (!hit) continue;
      if (isBoardCoverShape(it, canvasWidth, canvasHeight)) { cover = cover || it; continue; }
      return it;
    }
  }
  if (cover) return cover;
  // 0.7.33 preserved: a tiny dot/thin element just missed by the
  // finger still moves; nearest centre wins, large elements get
  // no such area (pressing beside them is pressing the board).
  let best = null;
  for (const it of list) {
    if (!it || it.type !== 'shape' || it.hidden || it.fixed || it.locked || isFrozen(it)) continue;
    if (isBoardCoverShape(it, canvasWidth, canvasHeight)) continue;
    const p = smallShapeHitPad(it, ds);
    if (!(p.x > pad || p.y > pad)) continue;
    if (!pointOnShapeBody(it, point, { pad: Math.max(p.x, p.y) })) continue;
    const box = shapeBox(it);
    const dist = Math.hypot(point.x - (box.x + box.width / 2), point.y - (box.y + box.height / 2));
    if (!best || dist < best.dist) best = { item: it, dist };
  }
  return best ? best.item : null;
}

// 0.7.49: is the press inside an element's handles box
// (not just on its glyphs/body)? Used only for the already
// selected element: pressing inside its shown box drags it
// (0.5.8), while pressing beside an UNSELECTED element
// inside its long box still belongs to the board (0.7.44).
export function pointInElementBox(item, point, pad = 0, heightOverride = null) {
  if (!item || item.hidden || item.fixed || !point) return false;
  const m = Math.max(0, Number(pad) || 0);
  if (item.type === 'text') {
    const p = textLocalPoint(item, point);
    const h = textBoxHeight(item, heightOverride);
    return p.x >= -m && p.x <= (Number(item.width) || 1) + m
      && p.y >= -m && p.y <= h + m;
  }
  const box = shapeBox(item);
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  const local = rotatePoint(point.x - cx, point.y - cy, item.rotation);
  return Math.abs(local.x) <= box.width / 2 + m
    && Math.abs(local.y) <= box.height / 2 + m;
}

// 0.7.45, Hilal: «هذا العنصر عند تحريكه لتبديل موضعه يتمدد»
// (classic banner, the thin rule selected at 100%): the anchors'
// invisible 30px hit band lies ON the element body — for a thin
// rule the top/middle/bottom anchor rows all sit on the line
// itself — so a press meant to move the element grabbed an
// anchor and stretched it instead. The visible square is the
// handle; the body is for moving. A press on the selected
// element's exact body therefore moves it unless it lands on
// the visible anchor square itself (deliberate resize), and a
// press in the invisible band OFF the body still resizes (the
// grab help his finger needs). The centre anchors on a thin
// line's thin axis (top/bottom-centre of a horizontal rule,
// middle-left/right of a vertical one) sit on the body and
// resize nothing meaningful, so they always move. The rotater
// always rotates. Every field, template and orientation.
export function anchorPressAction(a = '', p, c, s = 11, item = null,
  ds = 1, onBody = true) {
  // True = move the body; false = anchor resizes/rotates.
  if (a === 'rotater' || !onBody) return false;
  if (item && (item.shapeKind === 'line' || item.shapeKind === 'arrow')) {
    if ((a.endsWith('center') && Math.abs(item.height || 0) * ds <= s + 6)
        || (a.startsWith('middle') && Math.abs(item.width || 0) * ds <= s + 6))
      return true;
  }
  if (!p || !c) return false;
  // 0.7.49, Hilal «تحريك العناصر لايعمل ومشكله في تكبير
  // وتصغير العناصر»: the resize zone was the 11px visible
  // square alone (7.5px half-zone), smaller than a finger
  // centre, so a deliberate handle press became a move and
  // resizing felt dead. A normal element's handle now
  // resizes within a finger-sized 16px half-zone of the
  // anchor centre; a thin line keeps the small zone (its
  // body press must move, 0.7.45) and centre anchors on
  // its thin axis still move.
  const thin = item && (item.shapeKind === 'line' || item.shapeKind === 'arrow');
  const h = thin ? s / 2 + 2 : Math.max(s / 2 + 2, 16);
  return Math.abs(p.x - c.x) > h || Math.abs(p.y - c.y) > h;
}

export { textBoxHeight };
