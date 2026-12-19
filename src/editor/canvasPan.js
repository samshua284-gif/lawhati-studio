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
