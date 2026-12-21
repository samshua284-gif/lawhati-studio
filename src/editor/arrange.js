// Arrange & align (0.5.1). Hilal: «ايضا ترتيب ومحاذاه العنصر
// لايتغير لون المربع المختار» — the chosen arrange/alignment
// button must turn gold (aria-pressed, same style as gradient
// preset/direction and ready effects) so he can see which one
// he pressed. Single source: alignment patch + deriving which
// alignments the element is actually at right now, so the gold
// button is truthful after pressing, dragging away, reopening,
// or in either board orientation. Lock/freeze highlight from
// their own state; duplicate from the last press.
import { textVisualBox } from './textOrientation.js';

export const ALIGN_EDGES = ['left', 'center', 'right', 'top', 'middle', 'bottom'];

export function elementVisualBox(item) {
  if (!item) return { x: 0, y: 0, w: 0, h: 0 };
  if (item.type === 'text') return textVisualBox(item);
  return {
    x: Number(item.x) || 0,
    y: Number(item.y) || 0,
    w: Number(item.width) || 0,
    h: Number(item.height) || 0,
  };
}

// Patch moving the element to the named edge/centre of the board.
// Only x or only y changes; size, content and rotation untouched.
export function alignPatch(item, edge, canvasWidth, canvasHeight) {
  if (!item || !ALIGN_EDGES.includes(edge)) return {};
  const vb = elementVisualBox(item);
  const targets = {
    left: { x: 0 },
    center: { x: (canvasWidth - vb.w) / 2 },
    right: { x: canvasWidth - vb.w },
    top: { y: 0 },
    middle: { y: (canvasHeight - vb.h) / 2 },
    bottom: { y: canvasHeight - vb.h },
  };
  const t = targets[edge];
  const patch = {};
  if (t.x !== undefined) patch.x = (Number(item.x) || 0) + (t.x - vb.x);
  if (t.y !== undefined) patch.y = (Number(item.y) || 0) + (t.y - vb.y);
  return patch;
}

// Which alignment buttons are gold for this element right now:
// every edge/centre its visual box actually sits on. Tolerance
// covers the contained-photo frame inset (PHOTO_INSET 16px in
// canvasPan.js): aligning a contained photo to an edge clamps it
// 16px inside the frame, so a 1px test never lit محاذاة لليسار /
// لليمين / للأعلى / للأسفل for it (Hilal 2026-12-21 20:24: only
// توسيط عمودي turned gold). A centred element highlights
// توسيط أفقي and توسيط عمودي together; dragging away clears it.
export function activeAlignments(item, canvasWidth, canvasHeight) {
  if (!item) return [];
  const vb = elementVisualBox(item);
  const near = (a, b) => Math.abs(a - b) <= 17;
  const out = [];
  if (near(vb.x, 0)) out.push('left');
  if (near(vb.x, (canvasWidth - vb.w) / 2)) out.push('center');
  if (near(vb.x, canvasWidth - vb.w)) out.push('right');
  if (near(vb.y, 0)) out.push('top');
  if (near(vb.y, (canvasHeight - vb.h) / 2)) out.push('middle');
  if (near(vb.y, canvasHeight - vb.h)) out.push('bottom');
  // A box as wide/tall as the board sits on every edge at once;
  // that is geometry, not a chosen alignment, so highlight none
  // on that axis rather than three gold buttons at once.
  let result = out;
  if (vb.w >= canvasWidth - 1) result = result.filter(e => !['left', 'center', 'right'].includes(e));
  if (vb.h >= canvasHeight - 1) result = result.filter(e => !['top', 'middle', 'bottom'].includes(e));
  return result;
}

export function isAligned(item, edge, canvasWidth, canvasHeight) {
  return activeAlignments(item, canvasWidth, canvasHeight).includes(edge);
}

// Gold state for every button in ترتيب ومحاذاة العنصر (0.5.7).
// Hilal: «بعض الاختيارات لايظهر عليها تحديد المربع الذهبي عند
// الضغط عليها» — pressing any button must show the gold box.
// Alignment/duplicate: gold when actually aligned OR when it is
// the last arrange press for this element (a board-cover element
// sits on every edge at once, so geometry alone lights none).
// Lock/freeze are toggles: gold only while on, plain while off,
// so on/off stays clear. lastArrange is cleared by any canvas
// commit (drag/edit), so a stale press cannot stay gold.
export function arrangePressed(item, action, lastArrange, canvasWidth, canvasHeight) {
  if (!item) return false;
  if (action === 'lock') return !!item.locked;
  if (action === 'freeze') return !!item.frozen;
  if (lastArrange?.id === item.id && lastArrange?.action === action) return true;
  if (ALIGN_EDGES.includes(action)) return isAligned(item, action, canvasWidth, canvasHeight);
  return false;
}
