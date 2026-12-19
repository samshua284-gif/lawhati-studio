// Grab-pan geometry for the zoomed board preview (0.2.12).
// Hilal reported at 200% zoom: «عند تحريك الإطار للاسفل تتحرك الصوره
// للأعلى» — dragging down moved the image up. The preview relied on the
// container's native scrolling, whose direction is the opposite of a
// grab: scrolling down reveals lower content by moving the board up.
// Grab-panning instead moves the scroll position against the finger
// delta, so the board itself follows the finger in all four directions:
// drag down -> scrollTop decreases -> board moves down with the finger.
// The browser clamps the assigned scroll values to the scrollable range
// (in RTL scrollLeft runs negative, which this sign also satisfies:
// drag right -> scrollLeft decreases -> board moves right).
//
// Hilal then ordered: «ضبط الصوره على ان لاتتحرك من بعد حواف الاطار» —
// the movement is also clamped at the frame edges explicitly here, so
// an over-drag stops exactly at the edge: the board never passes the
// frame, leaves no gap, and cannot be lost outside it. bounds.maxLeft /
// maxTop are the scrollable overflow on each axis (0 when the board
// fits that axis, so it cannot move on that axis at all).
export function dragCanvasScroll(start, dx, dy, bounds) {
  let left = start.left - dx;
  let top = start.top - dy;
  if (bounds) {
    const maxLeft = Math.max(0, bounds.maxLeft || 0);
    const maxTop = Math.max(0, bounds.maxTop || 0);
    top = Math.max(0, Math.min(maxTop, top));
    // RTL containers scroll from 0 down to -maxLeft; LTR from 0 to maxLeft.
    left = bounds.rtl
      ? Math.max(-maxLeft, Math.min(0, left))
      : Math.max(0, Math.min(maxLeft, left));
  }
  return { left: left + 0, top: top + 0 };
}

// Clamp an image's position inside the board frame while dragging it:
// it stops at each frame edge and never crosses it. An image larger
// than the frame may slide only until its far edge meets the frame
// edge, so it always covers the frame with no gap.
export function clampImageWithinFrame(x, y, width, height, frameWidth, frameHeight) {
  const clampAxis = (pos, size, frame) => {
    const lo = Math.min(0, frame - size);
    const hi = Math.max(0, frame - size);
    return Math.max(lo, Math.min(hi, pos));
  };
  return {
    x: clampAxis(x, width, frameWidth),
    y: clampAxis(y, height, frameHeight),
  };
}

// 0.2.13 field failure of the 0.2.12 clamp: Hilal at 125% zoom tried to
// reach the bottom of the frame — «عند تريد ان تصل الى أسفل الإطار الصوره
// تتحرك معك للاسفل ولا ترى الجزء السفلي الباقي». The zoomed board is
// mostly covered by the image element itself, so his drag grabbed the
// ELEMENT and dragged it out of the frame instead of panning the view;
// the onDragMove clamp also fought Konva's drag offset, and the
// transformer anchors had no bound at all. The fix separates the two
// gestures (view-pan mode vs element-move mode in DesignCanvas) and
// bounds every element path with Konva's own hooks:
// - dragBoundFunc receives/returns ABSOLUTE stage pixels, so convert
//   through the stage scale, clamp in logical board coordinates, and
//   convert back. Konva applies it before setting the position, so the
//   image can never be drawn outside the frame mid-drag.
// - boundBoxFunc receives the transformer's new box in absolute pixels;
//   clamp its position the same way so resizing cannot push the image
//   out or leave a white gap.
export function dragBoundPosition(pos, scale, width, height, canvasHeight) {
  const s = Number(scale) > 0 ? Number(scale) : 1;
  const p = clampImageWithinFrame(pos.x / s, pos.y / s, width, height, 900, canvasHeight);
  return { x: p.x * s, y: p.y * s };
}

export function boundTransformBox(oldBox, newBox, scale, canvasHeight) {
  const s = Number(scale) > 0 ? Number(scale) : 1;
  const p = clampImageWithinFrame(
    newBox.x / s, newBox.y / s,
    Math.abs(newBox.width) / s, Math.abs(newBox.height) / s,
    900, canvasHeight,
  );
  return { ...newBox, x: p.x * s, y: p.y * s };
}

// Clamp a stored image item (any commit path: drag, transform, align,
// keyboard, import, orientation) so its saved position can never sit
// outside the frame leaving a gap. Oversized images slide only until
// their far edge meets the frame edge (cover, no white strip).
export function clampImageItem(item, canvasHeight) {
  if (!item || item.type !== 'image') return item;
  const p = clampImageWithinFrame(
    Number(item.x) || 0, Number(item.y) || 0,
    Number(item.width) || 0, Number(item.height) || 0,
    900, canvasHeight,
  );
  return p.x === item.x && p.y === item.y ? item : { ...item, x: p.x, y: p.y };
}
