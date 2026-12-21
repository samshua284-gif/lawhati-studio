// 0.2.99, Hilal: «بعد تكبير الاطار الشفاف لايمكن تكبيره او تصغير
// والتسميات خلفه تتحرك» — after enlarging the transparent frame
// (a shape panel behind the texts) he could neither enlarge nor
// shrink it, and the labels behind/above it moved instead. The
// shape anchors were the small 8px image squares with no hit band,
// so a finger aimed at a handle landed on the text above or the
// shape body and dragged that. Shape handles now match the text
// handles that work on his phone: a constant 14px light square
// with a 30px invisible hit band, at every board scale.
export const SHAPE_ANCHOR_SIZE = 14;
export const SHAPE_ANCHOR_HIT = 30;
// Anchor centres stay at least this far (logical units) inside the
// board, so a handle on an edge-filling frame is still reachable
// by a finger instead of half-clipped outside the gold frame.
export const SHAPE_FRAME_INSET = 12.5;

// Bound a shape transform box (absolute stage px, as Konva reports
// it) inside the board: enlarge stops at the frame inset, shrink
// always works, and the opposite edge stays put when the dragged
// edge is the one that moved. Only the shape's own box is touched
// — texts above it are never part of this geometry.
export function boundShapeBox(oldBox, newBox, scale, canvasWidth = 900, canvasHeight = 500) {
  const s = Number(scale) > 0 ? Number(scale) : 1;
  if (newBox && Math.abs(Number(newBox.rotation) || 0) > 1e-9) return newBox;
  const inset = SHAPE_FRAME_INSET;
  const maxW = Math.max(8, canvasWidth - 2 * inset);
  const maxH = Math.max(8, canvasHeight - 2 * inset);
  let width = Math.min(maxW, Math.max(8, Math.abs(newBox.width) / s));
  let height = Math.min(maxH, Math.max(8, Math.abs(newBox.height) / s));
  let x = newBox.x / s;
  let y = newBox.y / s;
  // Dragging a left/top handle: keep the right/bottom edge anchored
  // even when the size clamps at the frame.
  if (oldBox && Math.abs(newBox.x - oldBox.x) > 0.5) x = (oldBox.x + oldBox.width) / s - width;
  if (oldBox && Math.abs(newBox.y - oldBox.y) > 0.5) y = (oldBox.y + oldBox.height) / s - height;
  x = Math.max(inset, Math.min(canvasWidth - inset - width, x));
  y = Math.max(inset, Math.min(canvasHeight - inset - height, y));
  return { ...newBox, x: x * s, y: y * s, width: width * s, height: height * s };
}

// Commit a finished shape transform: only this shape's geometry.
export function commitShapeTransform(item, node) {
  return {
    x: node.x(), y: node.y(),
    width: Math.max(8, node.width() * node.scaleX()),
    height: Math.max(8, node.height() * node.scaleY()),
    rotation: node.rotation(),
  };
}
