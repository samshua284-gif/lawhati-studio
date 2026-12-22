// 0.2.99, Hilal: «بعد تكبير الاطار الشفاف لايمكن تكبيره او تصغير
// والتسميات خلفه تتحرك» — after enlarging the transparent frame
// (a shape panel behind the texts) he could neither enlarge nor
// shrink it, and the labels behind/above it moved instead. The
// shape anchors were the small 8px image squares with no hit band,
// so a finger aimed at a handle landed on the text above or the
// shape body and dragged that. Shape handles now match the text
// handles that work on his phone: a constant 14px light square
// with a 30px invisible hit band, at every board scale.
export const SHAPE_ANCHOR_SIZE = 11; // 0.5.2 Hilal: «تصغير المقابض قليلا» (hit band stays 30)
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
export function boundShapeBox(oldBox, newBox, scale, canvasWidth = 900, canvasHeight = 500, opts = {}) {
  const s = Number(scale) > 0 ? Number(scale) : 1;
  // 0.7.20, Hilal «عاد الشريط ولكن الامتداد يرجع ويعود»: the
  // transparent band's handles were bound inside the frame inset,
  // so dragging them shrank/shifted the band off the board edges
  // and the template fit then restored it — extension came and
  // went. A band transform is bound edge-to-edge for the whole
  // gesture: x/width/height/rotation never leave the extension,
  // only its dragged y moves, clamped inside the board.
  if (opts?.bandExtension) {
    const height = Math.max(8, Math.abs(Number(oldBox?.height ?? newBox.height) || 8) / s);
    const y = Math.max(0, Math.min(Math.max(0, canvasHeight - height), (Number(newBox.y) || 0) / s));
    return { ...newBox, x: 0, y: y * s, width: canvasWidth * s, height: height * s, rotation: 0 };
  }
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

// 0.5.2, Hilal video: «في الافقي تكبير الشكل يعود صغيرا» — the
// star/triangle were drawn from min(width,height), so enlarging a
// shape on the short landscape board committed a wide box but the
// drawing snapped back to the small side. Points now span the full
// width AND height (elliptical star), centred on item x/y like the
// ellipse, so the enlarged size is what stays on screen, in save/
// reopen and in export.
export function starPoints(width, height) {
  const rx = Math.max(4, Number(width) || 8) / 2, ry = Math.max(4, Number(height) || 8) / 2;
  const pts = [];
  for (let k = 0; k < 10; k++) {
    const a = -Math.PI / 2 + k * Math.PI / 5, f = k % 2 ? 0.45 : 1;
    pts.push(Math.cos(a) * rx * f, Math.sin(a) * ry * f);
  }
  return pts;
}
export function trianglePoints(width, height) {
  const w = Math.max(8, Number(width) || 8), h = Math.max(8, Number(height) || 8);
  return [0, -h / 2, w / 2, h / 2, -w / 2, h / 2];
}
export function shapePoints(item) {
  if (item?.shapeKind === 'star') return starPoints(item.width, item.height);
  if (item?.shapeKind === 'triangle') return trianglePoints(item.width, item.height);
  return null;
}
