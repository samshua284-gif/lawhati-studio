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
// every edge/centre its visual box actually sits on (within 1px,
// so a centred element highlights توسيط أفقي and توسيط عمودي
// together, and dragging it away clears the gold honestly).
export function activeAlignments(item, canvasWidth, canvasHeight) {
  if (!item) return [];
  const vb = elementVisualBox(item);
  const near = (a, b) => Math.abs(a - b) <= 1;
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
