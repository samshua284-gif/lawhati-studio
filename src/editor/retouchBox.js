// Rectangle selection for blemish removal (Hilal, 2026-12-19: «هل يمكن عمل
// وضع تحديد مربع تتحكم في مقاسه على الشي المراد ازالة العيب منه اضافه الى
// الفرشاه»). Pure geometry in image pixels so it is unit-testable; the
// editor converts pointer events through the canvas rect, which already
// includes zoom and pan transforms.

export const MIN_BOX = 8;

export function clampBox(box, width, height) {
  const w = Math.max(MIN_BOX, Math.min(width, Math.round(box.w)));
  const h = Math.max(MIN_BOX, Math.min(height, Math.round(box.h)));
  return {
    x: Math.max(0, Math.min(width - w, Math.round(box.x))),
    y: Math.max(0, Math.min(height - h, Math.round(box.y))),
    w, h,
  };
}

// Box from two opposite corners (drag in any direction).
export function boxFromCorners(a, b, width, height) {
  const ax = Math.max(0, Math.min(width, a.x)), ay = Math.max(0, Math.min(height, a.y));
  const bx = Math.max(0, Math.min(width, b.x)), by = Math.max(0, Math.min(height, b.y));
  return clampBox({
    x: Math.min(ax, bx), y: Math.min(ay, by),
    w: Math.abs(bx - ax), h: Math.abs(by - ay),
  }, width, height);
}

export function moveBox(box, dx, dy, width, height) {
  return clampBox({ ...box, x: box.x + dx, y: box.y + dy }, width, height);
}

// handle: 'nw'|'n'|'ne'|'e'|'se'|'s'|'sw'|'w'; point = new handle position.
export function resizeBox(box, handle, point, width, height) {
  let { x, y, w, h } = box;
  const right = x + w, bottom = y + h;
  if (handle.includes('w')) { x = Math.min(point.x, right - MIN_BOX); w = right - x; }
  if (handle.includes('e')) { w = Math.max(MIN_BOX, point.x - x); }
  if (handle.includes('n')) { y = Math.min(point.y, bottom - MIN_BOX); h = bottom - y; }
  if (handle.includes('s')) { h = Math.max(MIN_BOX, point.y - y); }
  return clampBox({ x, y, w, h }, width, height);
}

export function boxHandles(box) {
  const { x, y, w, h } = box, mx = x + w / 2, my = y + h / 2;
  return [
    ['nw', x, y], ['n', mx, y], ['ne', x + w, y], ['e', x + w, my],
    ['se', x + w, y + h], ['s', mx, y + h], ['sw', x, y + h], ['w', x, my],
  ];
}

// Which edge/corner (if any) is under point, within tolerance image
// pixels. No handles are drawn (Hilal 2026-12-19: «مربع متقطع بدون
// مربعات» and the left/right sides tangled on a narrow box): the frame
// edges themselves are the touch targets, and when both sides of a narrow
// box are within tolerance the NEAREST edge to the finger wins, so left
// and right never fight. A corner is chosen only near an actual corner.
export function hitHandle(box, point, tolerance) {
  if (!box) return null;
  const right = box.x + box.w, bottom = box.y + box.h;
  const inX = point.x >= box.x - tolerance && point.x <= right + tolerance;
  const inY = point.y >= box.y - tolerance && point.y <= bottom + tolerance;
  if (!inX || !inY) return null;
  const edges = [
    ['w', Math.abs(point.x - box.x)],
    ['e', Math.abs(point.x - right)],
    ['n', Math.abs(point.y - box.y)],
    ['s', Math.abs(point.y - bottom)],
  ].filter(([, d]) => d <= tolerance).sort((a, b) => a[1] - b[1]);
  if (!edges.length) return null;
  const [first, second] = edges;
  // Corner: a perpendicular edge is also within tolerance AND the point is
  // near that corner along both axes (not merely near a long edge).
  if (second && 'we'.includes(first[0]) !== 'we'.includes(second[0])) {
    const cornerX = first[0] === 'w' || second[0] === 'w' ? box.x : right;
    const cornerY = first[0] === 'n' || second[0] === 'n' ? box.y : bottom;
    if (Math.hypot(point.x - cornerX, point.y - cornerY) <= tolerance * 1.4)
      return (first[0] === 'n' || second[0] === 'n' ? 'n' : 's') +
             (first[0] === 'w' || second[0] === 'w' ? 'w' : 'e');
  }
  return first[0];
}

export function insideBox(box, point) {
  return !!box && point.x >= box.x && point.x <= box.x + box.w &&
    point.y >= box.y && point.y <= box.y + box.h;
}

// Rasterise the box into a removal mask (same shape as the brush mask).
export function boxToMask(box, width, height, into) {
  const mask = into || new Uint8Array(width * height);
  if (!box) return mask;
  const b = clampBox(box, width, height);
  for (let y = b.y; y < b.y + b.h; y++)
    for (let x = b.x; x < b.x + b.w; x++) mask[y * width + x] = 1;
  return mask;
}

// Pointer client coords -> image pixels. rect is the canvas bounding rect,
// which already reflects zoom (scale) and pan (transform), so this stays
// correct at any zoom/pan.
export function screenToImage(clientX, clientY, rect, scale, width, height) {
  return {
    x: Math.max(0, Math.min(width - 1, Math.round((clientX - rect.left) / scale))),
    y: Math.max(0, Math.min(height - 1, Math.round((clientY - rect.top) / scale))),
  };
}
