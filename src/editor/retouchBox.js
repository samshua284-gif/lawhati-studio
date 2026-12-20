// Rectangle selection for blemish removal (Hilal, 2026-12-19: «هل يمكن عمل
// وضع تحديد مربع تتحكم في مقاسه على الشي المراد ازالة العيب منه اضافه الى
// الفرشاه»). Pure geometry in image pixels so it is unit-testable; the
// editor converts pointer events through the canvas rect, which already
// includes zoom and pan transforms.

export const MIN_BOX = 8;

// A box may carry `angle` (degrees, rotation about its centre) so the
// selection can tilt onto a tilted element (0.2.69, Hilal: «اجعلى مربع
// التحديد يقبل الميلان» — the air conditioner is tilted in the photo).
// x/y/w/h stay the unrotated frame; the mask is the tilted rectangle
// itself, never its straight bounding box.
export function boxAngle(box) {
  const a = box?.angle || 0;
  return ((a + 180) % 360 + 360) % 360 - 180;
}
export function boxCentre(box) { return { x: box.x + box.w / 2, y: box.y + box.h / 2 }; }
// World point -> box-local coordinates (origin at the unrotated top-left).
export function toBoxLocal(box, point) {
  const a = boxAngle(box) * Math.PI / 180, c = boxCentre(box);
  const dx = point.x - c.x, dy = point.y - c.y;
  const cos = Math.cos(a), sin = Math.sin(a);
  return { x: dx * cos + dy * sin + box.w / 2, y: -dx * sin + dy * cos + box.h / 2 };
}
export function fromBoxLocal(box, local) {
  const a = boxAngle(box) * Math.PI / 180, c = boxCentre(box);
  const dx = local.x - box.w / 2, dy = local.y - box.h / 2;
  const cos = Math.cos(a), sin = Math.sin(a);
  return { x: c.x + dx * cos - dy * sin, y: c.y + dx * sin + dy * cos };
}

export function clampBox(box, width, height) {
  const w = Math.max(MIN_BOX, Math.min(width, Math.round(box.w)));
  const h = Math.max(MIN_BOX, Math.min(height, Math.round(box.h)));
  const angle = boxAngle(box);
  // Keep the centre inside the image; tilted corners may reach the edge
  // and the mask raster clips there, as a tilted element at the frame
  // edge requires.
  const cx = Math.max(0, Math.min(width, box.x + box.w / 2));
  const cy = Math.max(0, Math.min(height, box.y + box.h / 2));
  const out = angle
    ? { x: Math.round(cx - w / 2), y: Math.round(cy - h / 2), w, h, angle }
    : { x: Math.max(0, Math.min(width - w, Math.round(box.x))),
        y: Math.max(0, Math.min(height - h, Math.round(box.y))), w, h };
  return out;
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
  // Resize in the box's own (possibly tilted) frame: the opposite edge
  // stays anchored in that frame, so a tilted box grows along its tilt.
  const local = toBoxLocal(box, point);
  let left = 0, top = 0, right = box.w, bottom = box.h;
  if (handle.includes('w')) left = Math.min(local.x, right - MIN_BOX);
  if (handle.includes('e')) right = Math.max(left + MIN_BOX, local.x);
  if (handle.includes('n')) top = Math.min(local.y, bottom - MIN_BOX);
  if (handle.includes('s')) bottom = Math.max(top + MIN_BOX, local.y);
  const w = Math.round(right - left), h = Math.round(bottom - top);
  const centre = fromBoxLocal(box, { x: (left + right) / 2, y: (top + bottom) / 2 });
  return clampBox({ x: centre.x - w / 2, y: centre.y - h / 2, w, h, angle: boxAngle(box) }, width, height);
}

// Rotate handle: a clear circle on a stem above the top edge centre, in
// the box's tilted frame. stem is in image pixels (editor scales it so
// it stays a comfortable touch target at any zoom).
export function rotateHandlePoint(box, stem) {
  return fromBoxLocal(box, { x: box.w / 2, y: -stem });
}
export function hitRotateHandle(box, point, tolerance, stem) {
  if (!box) return false;
  const hp = rotateHandlePoint(box, stem);
  return Math.hypot(point.x - hp.x, point.y - hp.y) <= tolerance;
}
// New angle while dragging the rotate handle: origAngle plus the swing
// of the finger around the centre; snaps to straight within 2 degrees.
export function rotateBoxTo(box, point, startPointerAngle, origAngle) {
  const c = boxCentre(box);
  const now = Math.atan2(point.y - c.y, point.x - c.x) * 180 / Math.PI;
  let angle = origAngle + (now - startPointerAngle);
  angle = ((angle + 180) % 360 + 360) % 360 - 180;
  if (Math.abs(angle) <= 2) angle = 0;
  return { ...box, angle };
}
export function pointerAngle(box, point) {
  const c = boxCentre(box);
  return Math.atan2(point.y - c.y, point.x - c.x) * 180 / Math.PI;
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
  const local = toBoxLocal(box, point);
  const right = box.w, bottom = box.h;
  const inX = local.x >= -tolerance && local.x <= right + tolerance;
  const inY = local.y >= -tolerance && local.y <= bottom + tolerance;
  if (!inX || !inY) return null;
  const edges = [
    ['w', Math.abs(local.x)],
    ['e', Math.abs(local.x - right)],
    ['n', Math.abs(local.y)],
    ['s', Math.abs(local.y - bottom)],
  ].filter(([, d]) => d <= tolerance).sort((a, b) => a[1] - b[1]);
  if (!edges.length) return null;
  const [first, second] = edges;
  // Corner: a perpendicular edge is also within tolerance AND the point is
  // near that corner along both axes (not merely near a long edge).
  if (second && 'we'.includes(first[0]) !== 'we'.includes(second[0])) {
    const cornerX = first[0] === 'w' || second[0] === 'w' ? 0 : right;
    const cornerY = first[0] === 'n' || second[0] === 'n' ? 0 : bottom;
    if (Math.hypot(local.x - cornerX, local.y - cornerY) <= tolerance * 1.4)
      return (first[0] === 'n' || second[0] === 'n' ? 'n' : 's') +
             (first[0] === 'w' || second[0] === 'w' ? 'w' : 'e');
  }
  return first[0];
}

export function insideBox(box, point) {
  if (!box) return false;
  const local = toBoxLocal(box, point);
  return local.x >= 0 && local.x <= box.w && local.y >= 0 && local.y <= box.h;
}

// Rasterise the box into a removal mask (same shape as the brush mask).
export function boxToMask(box, width, height, into) {
  const mask = into || new Uint8Array(width * height);
  if (!box) return mask;
  const b = clampBox(box, width, height);
  if (!b.angle) {
    for (let y = b.y; y < b.y + b.h; y++)
      for (let x = b.x; x < b.x + b.w; x++) mask[y * width + x] = 1;
    return mask;
  }
  // Tilted box: rasterise the tilted rectangle itself over its straight
  // bounding area; pixels of the bounding corners stay unselected.
  const corners = [[0, 0], [b.w, 0], [b.w, b.h], [0, b.h]].map(([x, y]) => fromBoxLocal(b, { x, y }));
  const minX = Math.max(0, Math.floor(Math.min(...corners.map(c => c.x))));
  const maxX = Math.min(width - 1, Math.ceil(Math.max(...corners.map(c => c.x))));
  const minY = Math.max(0, Math.floor(Math.min(...corners.map(c => c.y))));
  const maxY = Math.min(height - 1, Math.ceil(Math.max(...corners.map(c => c.y))));
  for (let y = minY; y <= maxY; y++)
    for (let x = minX; x <= maxX; x++) {
      const local = toBoxLocal(b, { x: x + 0.5, y: y + 0.5 });
      if (local.x >= 0 && local.x < b.w && local.y >= 0 && local.y < b.h)
        mask[y * width + x] = 1;
    }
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
