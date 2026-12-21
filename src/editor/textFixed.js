// 0.4.7, Hilal: «ايضا الكتابه تتحرك بدون مربع المقابض ارجو
// تثبيتها في كل مواضع الكتابه في المحرر لاتتحرك الا بتحريك
// المقابض» — writing was moving without its handles box. Every
// text in the editor is now fixed in place: pressing/dragging its
// body only selects it (handles box appears), it never moves the
// writing. The writing moves only deliberately, once the handles
// box is shown, by dragging the box border; the handles themselves
// still resize/rotate exactly as before. Shapes keep dragging by
// their whole body (0.4.6), frozen images stay tap-through, and
// view-pan is untouched.

// Text body is never Konva-draggable, in any mode or template.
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

// The one deliberate way writing moves: its handles box is shown
// (it is the selected text, element-move mode, not locked/frozen)
// and the press lands on the box border.
export function canMoveTextByBorder(item, point, opts = {}) {
  const { selectedId = null, panMode = false, band = 30, height = null, isFrozen = () => false } = opts;
  if (!item || item.type !== 'text' || item.hidden || item.locked) return false;
  if (panMode || selectedId !== item.id || isFrozen(item)) return false;
  return pointOnTextBorder(item, point, band, height);
}

// Border drag: finger travel in screen px -> board units, clamped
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
