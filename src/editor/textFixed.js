// 0.5.8, Hilal: «مربع المقابض في الكلمات بعض احيان لايحرك
// الكلمه من موضعها الا بتكبير وتصغير ارجو تطبيقه على كل
// الاوضاع ان تتحرك الجمله بضغط داخل مربع الكلمات وسحبه في
// كل الاتجاهات» — the sentence must move by pressing INSIDE
// the words box and dragging, in every direction, orientation
// and zoom, with no zoom change needed first. This supersedes
// 0.4.7 (border-only move, body fixed): its capped border band
// left the middle of a short/wide box dead, so the word often
// would not move at all. Now any press inside the box (centre,
// body or border) starts the custom drag and selects the text
// in the same gesture; the handles themselves still resize/
// rotate exactly as before. Shapes keep dragging by their
// whole body (0.4.6, incl. shape-over-writing), frozen/locked
// text never moves, and view-pan mode still pans the view.

// Text body is never Konva-draggable (custom touch path moves
// it, as with shapes/photos — Konva drag was unreliable under
// his finger); the custom path below does the moving.
export const TEXT_BODY_DRAGGABLE = false;

export function textBoxHeight(item, heightOverride) {
  const h = Number(heightOverride);
  if (h > 0) return h;
  const lines = String(item?.text || '').split(/\r?\n/).length || 1;
  const fontSize = Number(item?.fontSize) > 0 ? Number(item.fontSize) : 24;
  const lineHeight = Number(item?.lineHeight) > 0 ? Number(item.lineHeight) : 1.2;
  return Math.max(1, lines * fontSize * lineHeight);
}

// Local (unrotated) coordinates of a board point in the text box.
// Konva rotates a text about its x/y origin.
export function textLocalPoint(item, point) {
  const dx = point.x - (Number(item.x) || 0);
  const dy = point.y - (Number(item.y) || 0);
  const rot = ((Number(item.rotation) || 0) * Math.PI) / 180;
  if (!rot) return { x: dx, y: dy };
  const cos = Math.cos(-rot), sin = Math.sin(-rot);
  return { x: dx * cos - dy * sin, y: dx * sin + dy * cos };
}

// Is the press on the handles-box border (within a finger band of
// any edge), as opposed to the writing body inside it? A press
// deep inside the box is body: select only, never move.
export function pointOnTextBorder(item, point, band, heightOverride) {
  if (!item || item.type !== 'text' || !point) return false;
  const width = Math.max(1, Number(item.width) || 1);
  const height = textBoxHeight(item, heightOverride);
  const b = Math.max(1, Number(band) || 1);
  // A very short box (one small line) is nearly all border; cap the
  // band so a middle strip of body always remains fixed/select-only.
  const bx = Math.min(b, width / 3);
  const by = Math.min(b, height / 3);
  const p = textLocalPoint(item, point);
  if (p.x < -bx || p.x > width + bx || p.y < -by || p.y > height + by) return false;
  return p.x < bx || p.x > width - bx || p.y < by || p.y > height - by;
}

// Is the press anywhere inside the words box (centre, body or
// border), allowing a small finger pad outside the edges?
export function pointInTextBox(item, point, pad = 0, heightOverride) {
  if (!item || item.type !== 'text' || !point) return false;
  const width = Math.max(1, Number(item.width) || 1);
  const height = textBoxHeight(item, heightOverride);
  const p = textLocalPoint(item, point);
  const m = Math.max(0, Number(pad) || 0);
  return p.x >= -m && p.x <= width + m && p.y >= -m && p.y <= height + m;
}

// Writing moves by pressing inside its box and dragging —
// selected or not (the same gesture selects it), every zoom
// and orientation. Only view-pan mode, locked, frozen or
// hidden writing stays put.
export function canMoveTextByBody(item, point, opts = {}) {
  const { panMode = false, pad = 0, height = null, isFrozen = () => false } = opts;
  if (!item || item.type !== 'text' || item.hidden || item.locked) return false;
  if (panMode || isFrozen(item)) return false;
  return pointInTextBox(item, point, pad, height);
}

// Topmost movable text whose box contains the press. Texts
// render above images/shapes, so a press inside a words box
// belongs to the writing even if another item is later in the
// list (shape-over-writing is resolved by the caller).
export function pickTextAtPoint(items, point, opts = {}) {
  const { panMode = false, pad = 0, isFrozen = () => false } = opts;
  if (panMode) return null;
  let best = null;
  for (const it of items || []) {
    if (canMoveTextByBody(it, point, { panMode, pad, isFrozen })) best = it;
  }
  return best;
}

// Body drag: finger travel in screen px -> board units, clamped
// so the whole writing stays inside the board in every direction.
// Only x/y change; size, font, rotation and wording are untouched.
export function dragTextPosition(start, current, orig, item, canvasWidth, canvasHeight, displayScale, heightOverride) {
  const s = Number(displayScale) > 0 ? Number(displayScale) : 1;
  const width = Math.max(1, Number(item.width) || 1);
  const height = textBoxHeight(item, heightOverride);
  return {
    x: Math.max(0, Math.min(Math.max(0, canvasWidth - width), orig.x + (current.x - start.x) / s)),
    y: Math.max(0, Math.min(Math.max(0, canvasHeight - height), orig.y + (current.y - start.y) / s)),
  };
}
