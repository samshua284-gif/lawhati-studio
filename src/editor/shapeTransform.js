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
  // gesture: x/width/rotation never leave the extension.
  // 0.7.21, Hilal «الان صار متجمد لايمتد فقط يتحرك بحجمه
  // الطبيعي»: freezing the height too made the band a fixed-size
  // block he could only move. His measurements are his: the
  // top/bottom handles extend/shrink its height freely (bottom
  // edge anchored on a top drag, top edge on a bottom drag),
  // clamped inside the board, while the width stays edge-to-edge.
  if (opts?.bandExtension) {
    // 0.7.23, Hilal «ماهذا عاد الشريط لتجميد»: the 0.7.22 strip
    // cap (~25.6%) froze the band again once it reached the cap.
    // His measurements are his («اتركي القياسات أفقي وعمودي سوف
    // يصنعها المستخدم بنفسه»): handles extend/shrink up to the
    // whole board, texts stay above the band in editor and PDF,
    // so a full-board gradient never hides the writing.
    const maxH = Math.max(8, canvasHeight);
    let height = Math.max(8, Math.min(maxH, canvasHeight, Math.abs(Number(newBox.height) || 8) / s));
    const oldY = (Number(oldBox?.y) || 0) / s;
    const oldH = Math.abs(Number(oldBox?.height) || 0) / s;
    let y = (Number(newBox.y) || 0) / s;
    if (oldBox && Math.abs(y - oldY) > 0.5 && Math.abs(height - oldH) > 0.5) {
      // Top handle: the bottom edge stays where it was.
      y = oldY + oldH - height;
      if (y < 0) { height = Math.max(8, Math.min(maxH, oldY + oldH)); y = 0; }
    }
    y = Math.max(0, Math.min(Math.max(0, canvasHeight - height), y));
    return { ...newBox, x: 0, y: y * s, width: canvasWidth * s, height: height * s, rotation: 0 };
  }
  if (newBox && Math.abs(Number(newBox.rotation) || 0) > 1e-9) return newBox;
  const inset = SHAPE_FRAME_INSET;
  const maxW = Math.max(8, canvasWidth - 2 * inset);
  const maxH = Math.max(8, canvasHeight - 2 * inset);
  // 0.7.41, Hilal «هذا العنصر يتحرك كشريط ثم يعود كعصا»: a
  // thin line/rule (height 1-2) bound to the generic 8-unit
  // minimum box was inflated by every handle drag until the
  // horizontal band rendered as a diagonal stick. A thin
  // line keeps its own height as the floor, and a template
  // rule's height is fixed for the whole gesture — it moves
  // and widens as a band and stays a band.
  const minH = Math.max(1, Number(opts?.minHeight) || 8);
  let width = Math.min(maxW, Math.max(8, Math.abs(newBox.width) / s));
  let height = Math.min(maxH, Math.max(minH, Math.abs(newBox.height) / s));
  let x = newBox.x / s;
  let y = newBox.y / s;
  if (Number(opts?.fixedHeight) > 0) {
    height = Math.max(1, Number(opts.fixedHeight));
    y = oldBox ? (Number(oldBox.y) || 0) / s : y;
  }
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
  // 0.7.41: a thin line/arrow commits its real thin height
  // (the generic 8-unit floor turned the band into a stick),
  // and a template rule commits exactly its band height and
  // no rotation, whatever the handle gesture did.
  const isRule = /-rule-(top|bottom)$/.test(item?.id || '');
  const thin = item?.shapeKind === 'line' || item?.shapeKind === 'arrow';
  return {
    x: node.x(), y: isRule ? (Number(item.y) || node.y()) : node.y(),
    width: Math.max(8, node.width() * node.scaleX()),
    height: isRule ? Math.max(1, Number(item.height) || 1)
      : Math.max(thin ? 1 : 8, node.height() * node.scaleY()),
    rotation: isRule ? 0 : node.rotation(),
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
