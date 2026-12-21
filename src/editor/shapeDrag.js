// 0.4.6, Hilal: «عند وضع مستطيل تتحرك الكتابه خلفه ولايمكن تحريكه
// كاملا في اي اتجاه فقط بالمقابظ تصغير وتكبير» and «الإصلاح لكل
// أوضاع الشكل» (every shape kind, both orientations, gradient or
// effects). Cause: texts always render above shapes (texts above
// images rule), so a finger on a placed shape landed on the wide
// text box above it and dragged the writing behind, while the shape
// itself only resized by its handles. Shapes now drag by their whole
// body with the same custom touch path the photo uses (Konva
// draggable never moved reliably under his finger, 0.2.22), and a
// press inside a shape that sits over the writing (added after it,
// or currently selected) drags the shape — the text behind stays
// exactly where it is. Template shapes under the texts keep yielding
// to the writing unless the press lands on the shape itself, and a
// board-cover frame shape never steals a text drag.

const CENTERED = new Set(['ellipse', 'triangle', 'star']);

// Board-space box a shape occupies. Rectangle/line/arrow store x/y as
// the top-left corner; ellipse/triangle/star nodes are centre-origin
// in Konva, so their stored x/y is the centre.
export function shapeBox(item) {
  const w = Math.max(1, Number(item.width) || 1);
  const h = Math.max(1, Number(item.height) || 1);
  if (CENTERED.has(item.shapeKind)) return { x: item.x - w / 2, y: item.y - h / 2, width: w, height: h };
  return { x: item.x, y: item.y, width: w, height: h };
}

export function pointInShape(item, point, pad = 0) {
  if (!item || !point) return false;
  // Thin shapes (line/arrow, height can be 1) need a finger-sized band.
  const band = (item.shapeKind === 'line' || item.shapeKind === 'arrow') ? Math.max(pad, 22) : pad;
  const box = shapeBox(item);
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  let dx = point.x - cx, dy = point.y - cy;
  const rot = ((Number(item.rotation) || 0) * Math.PI) / 180;
  if (rot) {
    const cos = Math.cos(-rot), sin = Math.sin(-rot);
    const rx = dx * cos - dy * sin, ry = dx * sin + dy * cos;
    dx = rx; dy = ry;
  }
  return Math.abs(dx) <= box.width / 2 + band && Math.abs(dy) <= box.height / 2 + band;
}

export function isBoardCoverShape(item, canvasWidth, canvasHeight) {
  return item && item.type === 'shape'
    && (Number(item.width) || 0) >= canvasWidth * 0.8
    && (Number(item.height) || 0) >= canvasHeight * 0.8;
}

// Which shape, if any, a press at `point` should drag. `targetId` is
// the item Konva actually hit (often a text above the shape).
export function pickShapeDragTarget(items, point, opts = {}) {
  const { selectedId = null, targetId = null, canvasWidth = 900, canvasHeight = 500, isFrozen = () => false } = opts;
  const targetIndex = items.findIndex(it => it && it.id === targetId);
  let best = null;
  items.forEach((it, index) => {
    if (!it || it.type !== 'shape' || it.hidden || it.locked || isFrozen(it)) return;
    if (!pointInShape(it, point)) return;
    const onShapeItself = targetId === it.id;
    const overWriting = targetIndex >= 0 && index > targetIndex;
    const selected = selectedId === it.id;
    if (!onShapeItself && !overWriting && !selected) return;
    // A board-cover frame only drags from its own exposed body, never
    // by stealing a press meant for the writing inside it.
    if (!onShapeItself && isBoardCoverShape(it, canvasWidth, canvasHeight)) return;
    if (!best || index > best.index) best = { item: it, index };
  });
  return best ? best.item : null;
}

// Whole-body drag: finger travel in screen px -> board units, clamped
// so the shape stays inside the board in every direction. Only x/y
// change; size, rotation, gradient and effects are untouched.
export function dragShapePosition(start, current, orig, item, canvasWidth, canvasHeight, displayScale) {
  const s = Number(displayScale) > 0 ? Number(displayScale) : 1;
  const box = shapeBox(item);
  const minX = orig.x - box.x, minY = orig.y - box.y;
  const maxX = minX + Math.max(0, canvasWidth - box.width);
  const maxY = minY + Math.max(0, canvasHeight - box.height);
  return {
    x: Math.max(minX, Math.min(maxX, orig.x + (current.x - start.x) / s)),
    y: Math.max(minY, Math.min(maxY, orig.y + (current.y - start.y) / s)),
  };
}
