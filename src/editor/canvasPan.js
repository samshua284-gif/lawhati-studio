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

// 0.2.14, Hilal's literal spec after the second field failure
// («ما زالت الصوره تخرج اجعليها ثابته في حواف الإطار تكبر مع تكبير
// الإطار وتصغر الى اخر مكان محدد قبل التكبير»): the image is FIXED
// inside the frame edges and never exits, at any zoom. So an image
// larger than the frame no longer slides with part of it outside —
// it is scaled down proportionally to fit wholly inside, and its
// position is clamped to [0, frame-size] on both axes. Zoom is a
// view-only scale of frame+image together; it never changes the
// image's stored place or size, so zooming back out returns it to
// exactly the last place specified before zooming.
export function fitImageWithinFrame(x, y, width, height, frameWidth, frameHeight) {
  const w0 = Math.max(1, Number(width) || 1);
  const h0 = Math.max(1, Number(height) || 1);
  const k = Math.min(1, frameWidth / w0, frameHeight / h0);
  const width2 = w0 * k;
  const height2 = h0 * k;
  return {
    x: Math.max(0, Math.min(frameWidth - width2, Number(x) || 0)),
    y: Math.max(0, Math.min(frameHeight - height2, Number(y) || 0)),
    width: width2,
    height: height2,
  };
}

// Clamp an image's position wholly inside the board frame while
// dragging it: it stops at each frame edge and never crosses it.
export function clampImageWithinFrame(x, y, width, height, frameWidth, frameHeight) {
  const clampAxis = (pos, size, frame) =>
    Math.max(0, Math.min(Math.max(0, frame - size), pos));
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
  // Cap the box SIZE at the frame too (0.2.13 only clamped position,
  // so anchor-resizing could grow the image beyond the right/bottom
  // edges — one path by which it still exited).
  const f = fitImageWithinFrame(
    newBox.x / s, newBox.y / s,
    Math.abs(newBox.width) / s, Math.abs(newBox.height) / s,
    900, canvasHeight,
  );
  return { ...newBox, x: f.x * s, y: f.y * s, width: f.width * s, height: f.height * s };
}

// 0.2.15, Hilal chose «املئي الإطار مع قصّ بسيط من الحواف» after
// 0.2.14 succeeded («جميل جدا») but thin white strips of the photo's
// own edge still showed at the frame: the photo's aspect ratio
// differs from the board's, so fitting it wholly inside leaves a
// margin on one axis. A frame-filling image now COVERS the frame
// edge to edge: it is scaled by one factor on both axes (no stretch,
// no distortion) and the excess is cropped symmetrically from the
// two opposite sides (cover). Only an image that already fills at
// least 85% of the frame on BOTH axes counts as frame-filling, so a
// deliberately placed small image/logo is never blown up to the
// board. Once cover, the stored geometry is exactly the frame
// (0,0,900,canvasHeight) with coverFrame set; zoom stays view-only,
// so zoom-out returns it to exactly that place, and every commit
// path (including load of his current design) applies it at once.
export const COVER_FILL_RATIO = 0.85;

export function isFrameFillingImage(item, canvasHeight) {
  if (!item || item.type !== 'image') return false;
  const f = fitImageWithinFrame(item.x, item.y, item.width, item.height, 900, canvasHeight);
  return f.width >= COVER_FILL_RATIO * 900 && f.height >= COVER_FILL_RATIO * canvasHeight;
}

// Centered cover crop of a source image into the frame: one scale
// factor for both axes, excess cropped equally from both sides.
export function coverCrop(sourceWidth, sourceHeight, frameWidth, frameHeight) {
  const sw = Math.max(1, Number(sourceWidth) || 1);
  const sh = Math.max(1, Number(sourceHeight) || 1);
  const scale = Math.max(frameWidth / sw, frameHeight / sh);
  const cropWidth = frameWidth / scale;
  const cropHeight = frameHeight / scale;
  return {
    cropX: (sw - cropWidth) / 2,
    cropY: (sh - cropHeight) / 2,
    cropWidth,
    cropHeight,
    scale,
    croppedFraction: 1 - (cropWidth * cropHeight) / (sw * sh),
  };
}

// Clamp a stored image item (any commit path: drag, transform, align,
// keyboard, import, orientation, undo, load) so it sits wholly inside
// the frame: oversized images scale down proportionally to fit, and
// a design saved with the image outside returns inside immediately.
// A frame-filling (or already cover) image instead fills the frame
// exactly, edge to edge, with the symmetric cover crop at render.
export function clampImageItem(item, canvasHeight) {
  if (!item || item.type !== 'image') return item;
  if (item.coverFrame || isFrameFillingImage(item, canvasHeight)) {
    return item.coverFrame && item.x === 0 && item.y === 0 && item.width === 900 && item.height === canvasHeight
      ? item
      : { ...item, x: 0, y: 0, width: 900, height: canvasHeight, coverFrame: true };
  }
  const f = fitImageWithinFrame(item.x, item.y, item.width, item.height, 900, canvasHeight);
  return f.x === item.x && f.y === item.y && f.width === item.width && f.height === item.height
    ? item
    : { ...item, x: f.x, y: f.y, width: f.width, height: f.height };
}
