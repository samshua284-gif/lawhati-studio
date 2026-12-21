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
// The gold frame is drawn inset from the board edges; the photo's
// edges must stay inside THAT frame, not merely inside the board
// (Hilal 0.2.22: «الافقي ما زالت حواف الصوره ظاهره من الاطار» —
// contained height was the full 300 while the gold frame is 280
// tall, so the photo protruded 10 above and 10 below it).
export const FRAME_INSET = 10;
// 0.2.42, Hilal's video (horizontal, zoom 200%): «عندما تريد
// تمديد الصوره افقيا تخرج من الأعلى والاسفل». The handle
// squares were bounded only to FRAME_INSET, the CENTRE of the
// gold stroke (strokeWidth 5), so while stretching sideways
// they sat across the gold line at the top and bottom and read
// as outside the frame. Handles are now bounded to the stroke's
// INNER edge, in both orientations; the body (PHOTO_INSET) and
// the fill-by-crop expansion are unchanged.
export const FRAME_INNER_INSET = FRAME_INSET + 2.5;
// 0.2.24, Hilal: «حواف الافقي ظاهره قليلا كسابق» — with the photo
// edge exactly at FRAME_INSET it sits on the CENTRE of the gold
// stroke (strokeWidth 5 spans 7.5..12.5), so a sliver of photo
// still shows past the stroke's inner edge. The photo therefore
// lives at PHOTO_INSET, inside the inner edge with a small gap,
// in every path: contained, ordinary placed, dragged, resized,
// and a saved design from an older version on open.
export const PHOTO_INSET = 16;

export function fitImageWithinFrame(x, y, width, height, frameWidth, frameHeight, inset = 0) {
  const i = Math.max(0, Number(inset) || 0);
  const w0 = Math.max(1, Number(width) || 1);
  const h0 = Math.max(1, Number(height) || 1);
  const k = Math.min(1, (frameWidth - 2 * i) / w0, (frameHeight - 2 * i) / h0);
  const width2 = w0 * k;
  const height2 = h0 * k;
  return {
    x: Math.max(i, Math.min(frameWidth - i - width2, Number(x) || 0)),
    y: Math.max(i, Math.min(frameHeight - i - height2, Number(y) || 0)),
    width: width2,
    height: height2,
  };
}

// Clamp an image's position against the board frame while dragging
// or resizing it. 0.2.28, Hilal on 0.2.27: «الان التوسيع يخرج
// الصوره من الاطار من كل الاتجاهات» — expansion is INSIDE the
// editor frame only, never out of it in any direction. So the
// position range is inside-only on both axes: [inset,
// frame-inset-size]. An oversized box (only reachable from a
// design saved by 0.2.27) is pinned at the inset here and shrunk
// back inside by fitImageWithinFrame on every commit/open path.
export function clampImageWithinFrame(x, y, width, height, frameWidth, frameHeight, inset = 0) {
  const i = Math.max(0, Number(inset) || 0);
  const clampAxis = (pos, size, frame) => {
    const hi = Math.max(i, frame - i - size);
    return Math.max(i, Math.min(hi, Number(pos) || 0));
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
// 0.2.31, Hilal's video: «جدتي بقت مشكلة توسيع الصوره افقيا
// وعموديا» — on the horizontal board his portrait photo already
// fills the frame height, so the 0.2.28 inside-only clamp left it
// nowhere to expand in width; on the vertical board expansion
// stopped at the frame width. His settled rule across every
// report: dragging a handle expands the photo at its own aspect,
// no stretch, until it FILLS the frame horizontally and
// vertically; whatever passes the frame edges is clipped there
// visually and never shows outside (not as in 0.2.27, where the
// whole expanded photo drew outside); the handles stay visible
// and grabbable at the edges of the VISIBLE part; sliding the
// photo chooses which part shows and stops with no gap; shrinking
// by the handle brings it wholly back inside. So the stored
// geometry is the photo's real rect, which may pass the frame,
// and everything drawn/exported is its visible intersection with
// the frame rect below, cropped from the same fractions.
export function photoFrameRect(canvasHeight, inset = PHOTO_INSET, canvasWidth = 900) {
  const i = Math.max(0, Number(inset) || 0);
  return { x: i, y: i, width: canvasWidth - 2 * i, height: canvasHeight - 2 * i };
}

// Position clamp with no gap: a photo smaller than the frame on
// an axis stays wholly inside it; a photo larger than the frame
// on an axis may slide only while it still covers that axis
// edge to edge, so sliding chooses the visible part and can
// never leave a blank strip inside the frame.
export function clampCoverPosition(x, y, width, height, canvasHeight, inset = PHOTO_INSET, canvasWidth = 900) {
  const f = photoFrameRect(canvasHeight, inset, canvasWidth);
  const axis = (pos, size, start, frameSize) => {
    const lo = Math.min(start, start + frameSize - size);
    const hi = Math.max(start, start + frameSize - size);
    return Math.max(lo, Math.min(hi, Number(pos) || 0));
  };
  return {
    x: axis(x, width, f.x, f.width),
    y: axis(y, height, f.y, f.height),
  };
}

// Expansion cap: the photo may grow until it fills the frame on
// BOTH axes (cover) and no further — one axis flush with the
// frame, the other clipped. Growing past cover would only crop
// more of the photo away (the 0.2.18 failure he rejected).
export function expansionCapRatio(width, height, canvasHeight, inset = PHOTO_INSET, canvasWidth = 900) {
  const f = photoFrameRect(canvasHeight, inset, canvasWidth);
  return Math.max(f.width / Math.max(1, width), f.height / Math.max(1, height));
}

export function capExpansionSize(width, height, canvasHeight, inset = PHOTO_INSET, canvasWidth = 900) {
  const k = Math.min(1, expansionCapRatio(width, height, canvasHeight, inset, canvasWidth));
  return { width: width * k, height: height * k };
}

// The visible part of a real photo rect: its intersection with
// the frame rect, plus the crop fractions of the real rect that
// intersection represents (fx0..fx1, fy0..fy1 in 0..1).
export function visibleImageRect(geom, canvasHeight, inset = PHOTO_INSET, canvasWidth = 900) {
  const f = photoFrameRect(canvasHeight, inset, canvasWidth);
  const x = Math.max(geom.x, f.x);
  const y = Math.max(geom.y, f.y);
  const right = Math.min(geom.x + geom.width, f.x + f.width);
  const bottom = Math.min(geom.y + geom.height, f.y + f.height);
  const width = Math.max(0, right - x);
  const height = Math.max(0, bottom - y);
  return {
    x, y, width, height,
    fx0: geom.width > 0 ? (x - geom.x) / geom.width : 0,
    fy0: geom.height > 0 ? (y - geom.y) / geom.height : 0,
    fx1: geom.width > 0 ? (right - geom.x) / geom.width : 1,
    fy1: geom.height > 0 ? (bottom - geom.y) / geom.height : 1,
  };
}

// 0.2.37, Hilal: «تبقى مشكلتنا المتعبه لم تحل خروج جسم الصوره
// من إطار المحرر». Root cause of every round since 0.2.31: the
// STORED geometry was the photo's real rect, larger than the
// frame after expansion, and only its drawing was clipped at the
// gold frame. The body itself lived outside the frame, so pan /
// zoom / rotation kept revealing that fact on his phone however
// strict the clip was. The stored/drawn geometry is now the BODY
// rect, wholly inside the frame in every state; expansion fills
// the frame by cropping inside the photo (cropOffset fractions
// of the content region, cropAspect its aspect), never by the
// body leaving. A virtual rect exists only transiently inside
// one handle-drag computation and is converted to body+crop
// before anything is drawn or saved. A design saved by
// 0.2.27-0.2.36 with the body outside migrates on open to the
// same visible part as body+crop.
export function cropFractionsForBody(body, aspect) {
  const a = Number(aspect) > 0 ? Number(aspect) : body.width / Math.max(1, body.height);
  const r = body.width / Math.max(1, body.height);
  return {
    width: Math.min(1, r / a),
    height: Math.min(1, a / r),
  };
}
export function clampCropOffset(offset, body, aspect) {
  const f = cropFractionsForBody(body, aspect);
  const clamp = (v, frac) => Math.max(0, Math.min(Math.max(0, 1 - frac), Number(v) || 0));
  return { x: clamp(offset?.x, f.width), y: clamp(offset?.y, f.height) };
}
// Crop fractions actually shown for a stored item (fx0..fy1).
export function imageCropFractions(item) {
  if (!item?.cropOffset) return { fx0: 0, fy0: 0, fx1: 1, fy1: 1 };
  const aspect = Number(item.cropAspect) > 0 ? Number(item.cropAspect)
    : (() => { const s = imageContentAspect(item); return s ? s.width / s.height : item.width / Math.max(1, item.height); })();
  const f = cropFractionsForBody(item, aspect);
  const o = clampCropOffset(item.cropOffset, item, aspect);
  return { fx0: o.x, fy0: o.y, fx1: o.x + f.width, fy1: o.y + f.height };
}
// Transient virtual rect for one expansion computation, rebuilt
// from the stored body+crop. Never stored, never drawn.
export function virtualFromBody(body, cropOffset, aspect) {
  const a = Number(aspect) > 0 ? Number(aspect) : body.width / Math.max(1, body.height);
  const f = cropFractionsForBody(body, a);
  const o = clampCropOffset(cropOffset, body, a);
  const width = body.width / f.width;
  const height = body.height / f.height;
  return { x: body.x - o.x * width, y: body.y - o.y * height, width, height };
}
// Body+crop for a transient virtual rect: the body is its
// intersection with the frame, wholly inside by construction.
export function bodyFromVirtual(geom, canvasHeight, aspect, canvasWidth = 900) {
  const v = visibleImageRect(geom, canvasHeight, PHOTO_INSET, canvasWidth);
  const a = Number(aspect) > 0 ? Number(aspect) : geom.width / Math.max(1, geom.height);
  return {
    body: { x: v.x, y: v.y, width: v.width, height: v.height },
    cropOffset: { x: v.fx0, y: v.fy0 },
    cropAspect: a,
    fractions: { fx0: v.fx0, fy0: v.fy0, fx1: v.fx1, fy1: v.fy1 },
  };
}
// A rotated body must also stay inside: shrink it about its
// centre (never stretch) until its rotated bounding box fits
// the frame, and shift the centre so that box is inside. At
// 180deg the box is the body itself, so a flip restores the
// exact size; intermediate angles shrink only as much as the
// frame forces, computed from the drag-start body each step.
export function fitRotatedBody(body, rotationDeg, canvasHeight, inset = PHOTO_INSET, canvasWidth = 900) {
  const i = Math.max(0, Number(inset) || 0);
  const rad = (Number(rotationDeg) || 0) * Math.PI / 180;
  const cos = Math.abs(Math.cos(rad)), sin = Math.abs(Math.sin(rad));
  const aabbW = body.width * cos + body.height * sin;
  const aabbH = body.width * sin + body.height * cos;
  const k = Math.min(1, (canvasWidth - 2 * i) / Math.max(1, aabbW), (canvasHeight - 2 * i) / Math.max(1, aabbH));
  const width = body.width * k, height = body.height * k;
  const bw = aabbW * k, bh = aabbH * k;
  const clampC = (c, size, frame) => Math.max(i + size / 2, Math.min(frame - i - size / 2, c));
  const cx = clampC(body.x + body.width / 2, bw, canvasWidth);
  const cy = clampC(body.y + body.height / 2, bh, canvasHeight);
  return { x: cx - width / 2, y: cy - height / 2, width, height };
}
export function bodyInsideFrame(body, rotationDeg, canvasHeight, inset = PHOTO_INSET, canvasWidth = 900) {
  const i = Math.max(0, Number(inset) || 0);
  return rotatedRectCorners(body, rotationDeg).every(p =>
    p.x >= i - 1e-9 && p.y >= i - 1e-9
    && p.x <= canvasWidth - i + 1e-9 && p.y <= canvasHeight - i + 1e-9);
}

// One handle-drag step, from the geometry at drag start and the
// box the finger is asking for (which may pass the frame edges —
// Konva reports the anchor at the finger). The requested box is
// the VISIBLE part's box, so its size ratio against the visible
// part at drag start is the expansion ratio; the real rect scales
// by it at its exact aspect, anchored on the opposite visible
// edge, or on the visible centre on an axis where that edge is
// already cropped/flush (expanding a height-filling portrait
// sideways crops top and bottom symmetrically, and shrinking a
// frame-filling photo returns it toward the centre, wholly
// inside). The result is cover-clamped, so no step ever leaves
// a gap, and capped at cover, so it fills and stops.
export function expandImageGeometry(start, requested, canvasHeight, inset = PHOTO_INSET, canvasWidth = 900) {
  const f = photoFrameRect(canvasHeight, inset, canvasWidth);
  const v = visibleImageRect(start, canvasHeight, inset, canvasWidth);
  const rw = v.width > 0 ? Math.abs(requested.width) / v.width : 1;
  const rh = v.height > 0 ? Math.abs(requested.height) / v.height : 1;
  let ratio = Math.abs(rw - 1) >= Math.abs(rh - 1) ? rw : rh;
  const cap = expansionCapRatio(start.width, start.height, canvasHeight, inset, canvasWidth);
  ratio = Math.max(0.02, Math.min(cap, ratio));
  const width = start.width * ratio;
  const height = start.height * ratio;
  const eps = 0.5;
  const leftMoved = Math.abs(requested.x - v.x) > eps;
  const rightMoved = Math.abs(requested.x + requested.width - (v.x + v.width)) > eps;
  const topMoved = Math.abs(requested.y - v.y) > eps;
  const bottomMoved = Math.abs(requested.y + requested.height - (v.y + v.height)) > eps;
  const croppedLeft = start.x < f.x - eps;
  const croppedRight = start.x + start.width > f.x + f.width + eps;
  const croppedTop = start.y < f.y - eps;
  const croppedBottom = start.y + start.height > f.y + f.height + eps;
  const flushX = start.width >= f.width - eps;
  const flushY = start.height >= f.height - eps;
  let anchorX = v.x + v.width / 2;
  if (leftMoved && !rightMoved && !croppedRight && !flushX) anchorX = v.x + v.width;
  else if (rightMoved && !leftMoved && !croppedLeft && !flushX) anchorX = v.x;
  let anchorY = v.y + v.height / 2;
  if (topMoved && !bottomMoved && !croppedBottom && !flushY) anchorY = v.y + v.height;
  else if (bottomMoved && !topMoved && !croppedTop && !flushY) anchorY = v.y;
  const pos = clampCoverPosition(
    anchorX - (anchorX - start.x) * ratio,
    anchorY - (anchorY - start.y) * ratio,
    width, height, canvasHeight, inset, canvasWidth);
  const geom = { x: pos.x, y: pos.y, width, height };
  return { geom, visible: visibleImageRect(geom, canvasHeight, inset, canvasWidth), ratio };
}

// 0.2.33, Hilal on 0.2.31: «نجح التوسيع لكن الصوره تخرج خارج إطار
// المحرر اجعليها لاتخرج». Diagnosis: the clip that existed was at
// the BOARD edges (layer clip 0..900), not at the gold editor
// frame (inset FRAME_INSET), and the Transformer anchors are
// 10 absolute screen px centred on the visible part's edge — at
// the vertical board's phone scale (~0.163) the visible edge sits
// ~2.6px from the board edge, so half of every anchor (5px) drew
// outside the gold frame, exactly as his screenshot shows, while
// the host test only checked the visible rect's geometry and
// never rasterised an anchor. The proxy box therefore shrinks
// per side by just enough that every anchor lies wholly inside
// the gold frame; a photo away from the edges keeps its handles
// on its corners exactly as before (zero inset), and the layers
// themselves now clip at the gold frame as a second wall.
export const ANCHOR_SIZE = 10; // Konva Transformer default, previous design
export function anchorInsetsForVisible(visible, scale, canvasHeight, canvasWidth = 900) {
  const s = Number(scale) > 0 ? Number(scale) : 1;
  const half = (ANCHOR_SIZE / 2 + 1) / s; // anchor half + stroke, logical units
  const left = Math.max(0, FRAME_INNER_INSET + half - visible.x);
  const top = Math.max(0, FRAME_INNER_INSET + half - visible.y);
  const right = Math.max(0, visible.x + visible.width - (canvasWidth - FRAME_INNER_INSET - half));
  const bottom = Math.max(0, visible.y + visible.height - (canvasHeight - FRAME_INNER_INSET - half));
  return { left, top, right, bottom };
}
export function proxyBoxForVisible(visible, scale, canvasHeight, rotation = 0, canvasWidth = 900) {
  const raw = anchorInsetsForVisible(visible, scale, canvasHeight, canvasWidth);
  // 0.2.35, Hilal: «نجح التوسيع داخل الاطار لكن بعد تحريك مقبض
  // الانعكاس العلوي تخرج المقابض من الصوره في الافقي والعمودي».
  // The photo node rotated about its top-left corner (Konva's
  // default origin) while the Transformer rotates its box about
  // the box CENTRE, so after a flip the photo sat a full height
  // away from its handles, exactly as his screenshot shows.
  // Photo and proxy now both rotate about their centre, and the
  // proxy shrinks SYMMETRICALLY so its centre is the visible
  // part's centre exactly — handles stay glued to the photo's
  // edges at every angle, inset only by the anchor margin.
  let ix = Math.max(raw.left, raw.right);
  let iy = Math.max(raw.top, raw.bottom);
  // 0.2.37: at an angle the proxy shrinks symmetrically just
  // enough that every rotated anchor (10px centred on its
  // corners/edges) also lies wholly inside the gold frame.
  // Centre stays the body's centre, so handles stay glued.
  // 0.2.39: shrink UNIFORMLY (one factor both axes). The old
  // two-constraint solve divided by cos^2-sin^2, which explodes
  // near 45deg: for a tall expanded body the proxy width
  // collapsed to ~0, Konva's min-size guard then swallowed the
  // last rotation steps (41.3deg on a 45deg drag) and the
  // handles sat far inside the photo's corners. A uniform
  // factor keeps the proxy's aspect, the anchors inside the
  // frame, and the handles on the photo's edges.
  const rad = (Number(rotation) || 0) * Math.PI / 180;
  const cos = Math.abs(Math.cos(rad)), sin = Math.abs(Math.sin(rad));
  if (sin > 1e-9) {
    const s = Number(scale) > 0 ? Number(scale) : 1;
    const half = ((ANCHOR_SIZE / 2) * (cos + sin) + 1) / s;
    const cx = visible.x + visible.width / 2;
    const cy = visible.y + visible.height / 2;
    const hx0 = ((visible.width - 2 * ix) / 2) * cos + ((visible.height - 2 * iy) / 2) * sin;
    const hy0 = ((visible.width - 2 * ix) / 2) * sin + ((visible.height - 2 * iy) / 2) * cos;
    const limitX = Math.min(cx - FRAME_INNER_INSET, canvasWidth - FRAME_INNER_INSET - cx) - half;
    const limitY = Math.min(cy - FRAME_INNER_INSET, canvasHeight - FRAME_INNER_INSET - cy) - half;
    const f = Math.min(1,
      hx0 > 0 ? limitX / hx0 : 1,
      hy0 > 0 ? limitY / hy0 : 1);
    if (f < 1) {
      const k = Math.max(0.05, f);
      ix += (1 - k) * (visible.width - 2 * ix) / 2;
      iy += (1 - k) * (visible.height - 2 * iy) / 2;
    }
  }
  ix = Math.min(ix, Math.max(0, (visible.width - 1) / 2));
  iy = Math.min(iy, Math.max(0, (visible.height - 1) / 2));
  let width = Math.max(1, visible.width - 2 * ix);
  let height = Math.max(1, visible.height - 2 * iy);
  return {
    x: visible.x + ix,
    y: visible.y + iy,
    width,
    height,
    insets: { left: ix, top: iy, right: ix, bottom: iy },
  };
}

// Centre-origin rotation geometry (0.2.35). A rect rotated about
// its centre: corners in board units, and the Konva Transformer
// box for it (x/y = the rotated top-left corner point, width/
// height the unrotated dims, in absolute stage px) and back.
export function rotatedRectCorners(rect, rotationDeg) {
  const rad = (Number(rotationDeg) || 0) * Math.PI / 180;
  const cx = rect.x + rect.width / 2, cy = rect.y + rect.height / 2;
  const cos = Math.cos(rad), sin = Math.sin(rad);
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => {
    const dx = sx * rect.width / 2, dy = sy * rect.height / 2;
    return { x: cx + dx * cos - dy * sin, y: cy + dx * sin + dy * cos };
  });
}
export function boxForRotatedRect(rect, rotationDeg, scale) {
  const s = Number(scale) > 0 ? Number(scale) : 1;
  const tl = rotatedRectCorners(rect, rotationDeg)[0];
  return {
    x: tl.x * s, y: tl.y * s,
    width: rect.width * s, height: rect.height * s,
    rotation: Number(rotationDeg) || 0,
  };
}
export function rectForRotatedBox(box, scale) {
  const s = Number(scale) > 0 ? Number(scale) : 1;
  const rad = (Number(box.rotation) || 0) * Math.PI / 180;
  const w = box.width / s, h = box.height / s;
  // Konva's getCenter: box x/y is the rotated top-left corner.
  const cx = box.x / s + (w / 2) * Math.cos(rad) + (h / 2) * Math.sin(-rad);
  const cy = box.y / s + (h / 2) * Math.cos(rad) + (w / 2) * Math.sin(rad);
  return { x: cx - Math.abs(w) / 2, y: cy - Math.abs(h) / 2, width: Math.abs(w), height: Math.abs(h) };
}

export function dragBoundPosition(pos, scale, width, height, canvasHeight, canvasWidth = 900) {
  const s = Number(scale) > 0 ? Number(scale) : 1;
  // 0.2.37: the body itself is clamped wholly inside the frame.
  const p = clampImageWithinFrame(pos.x / s, pos.y / s, width, height, canvasWidth, canvasHeight, PHOTO_INSET);
  return { x: p.x * s, y: p.y * s };
}

// 0.2.43, Hilal's explicit choice after asking about the gaps
// at the photo's sides («ظهور فراغ في جوانب الصوره هل سيسبب
// مشكله في الطباعه», then «الان هذا الحجم الطبيعي في الاطار لا
// استطيع تعديله ليملا الفراغ»): «مدّي الصورة لتملأ الإطار بلا
// قصّ». A SIDE handle (middle-left/right) now stretches the
// photo on the horizontal axis only, and a top/bottom handle on
// the vertical axis only — its aspect changes by his hand, the
// whole photo shows stretched into the body (no crop, no gap),
// and the body stops flush at the frame edges so it can fill
// the frame completely. The other axis is untouched, so
// stretching sideways can never push it out at the top/bottom
// (his 0.2.42 video) nor stretching up/down out at the sides.
// Corner handles keep the field-confirmed 0.2.31 expansion at
// the natural aspect with crop inside the photo.
export function stretchImageGeometry(startBody, requested, canvasHeight, axis, canvasWidth = 900) {
  const f = photoFrameRect(canvasHeight, PHOTO_INSET, canvasWidth);
  const min = 8;
  if (axis === 'x') {
    const left = Math.max(f.x, Math.min(f.x + f.width - min, requested.x));
    const right = Math.max(left + min, Math.min(f.x + f.width, requested.x + requested.width));
    return { x: left, y: startBody.y, width: right - left, height: startBody.height };
  }
  const top = Math.max(f.y, Math.min(f.y + f.height - min, requested.y));
  const bottom = Math.max(top + min, Math.min(f.y + f.height, requested.y + requested.height));
  return { x: startBody.x, y: top, width: startBody.width, height: bottom - top };
}

export function boundTransformBox(oldBox, newBox, scale, canvasHeight, aspect, expandCtx, canvasWidth = 900) {
  // 0.2.39, Hilal: «المقبض العلوي لايعمل عند تحريكه يخرج من إطار
  // الصوره». Konva's Transformer box carries rotation in RADIANS
  // (its _getNodeRect: rotation = getAngle(this.rotation())), while
  // every geometry helper here and the stored item.rotation are in
  // DEGREES. Feeding the radian value to fitRotatedBody/onRotate
  // rotated the photo by ~2.6deg on a full 180deg flip drag, and
  // returning boxForRotatedRect's degree value as the box rotation
  // made Konva rotate the handles box away from the photo — proven
  // with the real Konva Transformer under a touch arc on the
  // rotater itself (scripts/test-rotater-touch.mjs). Convert at
  // this boundary only: degrees inside, radians back to Konva.
  // 0.2.29, Hilal: «ايضا عند التحريك تدور الصوره بشده اجعلي الدوران
  // حسب تحريك المقابض فقط» — rotation only from the long top handle,
  // by exactly how much he drags it. This bound used to refit the box
  // axis-aligned while ignoring rotation, so every transform step
  // fought Konva's rotated box and the photo spun hard. A step that
  // changes rotation is the rotater: pass it through untouched.
  // 0.2.48, Hilal: «تحريك مقابض الصوره غير مستقر اجعليه اكثر
  // استقرار» — handles must move steadily, no jitter/jump.
  // A resize step whose box rotation wobbles by a hair used to
  // flip into the rotater path and back; only a decisive
  // rotation (or a drag already locked as rotating) is the
  // rotater, and it stays locked for the whole drag.
  const rotationDelta = oldBox ? Math.abs((newBox.rotation || 0) - (oldBox.rotation || 0)) : 0;
  if (expandCtx && rotationDelta > 0.002) expandCtx.rotating = true;
  if (oldBox && (expandCtx?.rotating || rotationDelta > 0.002)) {
    // 0.2.37: rotation is by the long top handle alone, but the
    // BODY never leaves the frame while it turns: each step the
    // drag-start body is shrunk about its centre just enough
    // that its rotated corners stay inside, and the handles box
    // returned is that body's proxy at the new angle, glued to
    // it. At 180deg the exact start size returns.
    const rotation = (newBox.rotation || 0) * 180 / Math.PI;
    if (expandCtx?.startBody || expandCtx?.startGeom) {
      const s1 = Number(scale) > 0 ? Number(scale) : 1;
      const startBody = expandCtx.startBody
        || visibleImageRect(expandCtx.startGeom, canvasHeight, PHOTO_INSET, canvasWidth);
      const body = fitRotatedBody(startBody, rotation, canvasHeight, PHOTO_INSET, canvasWidth);
      if (expandCtx.onRotate) expandCtx.onRotate(rotation, body);
      const proxy = proxyBoxForVisible(body, s1, canvasHeight, rotation, canvasWidth);
      expandCtx.proxyInsets = proxy.insets;
      return { ...newBox, ...boxForRotatedRect(proxy, rotation, s1), rotation: newBox.rotation };
    }
    if (expandCtx?.onRotate) expandCtx.onRotate(rotation);
    return newBox;
  }
  const s0 = Number(scale) > 0 ? Number(scale) : 1;
  // 0.2.31 expansion: the transformer rides a proxy box equal to
  // the photo's VISIBLE part, so its handles stay at the visible
  // edges inside the frame. Konva reports the dragged anchor at
  // the finger, even past the frame edge, so the requested box
  // encodes how far he is expanding; expandImageGeometry turns
  // it into the real rect (clipped visually at the frame), the
  // callback redraws the photo live, and the box returned here
  // is the new visible part — handles never leave the frame.
  if (expandCtx?.startGeom) {
    // The requested box is the PROXY box (visible part shrunk by
    // the anchor insets, 0.2.33); expand it back to the visible
    // box the finger is asking for, expand, then return the new
    // proxy box with fresh insets so the anchors stay wholly
    // inside the gold frame at every intermediate step, including
    // the step where the photo first reaches an edge.
    const i = expandCtx.proxyInsets || { left: 0, top: 0, right: 0, bottom: 0 };
    // 0.2.35: after a flip/rotation the Konva box x/y is the
    // ROTATED top-left corner, not the axis-aligned top-left, so
    // reading it as axis-aligned displaced the returned handles
    // box from the photo by its full size. Convert through the
    // centre both ways; resizing a rotated photo expands about
    // its centre at its aspect, handles glued to its edges.
    const rotation = (Number(newBox.rotation) || 0) * 180 / Math.PI;
    const rotated = Math.abs(((rotation % 360) + 360) % 360) > 1e-9;
    const proxyReq = rotated
      ? rectForRotatedBox({ ...newBox, rotation }, s0)
      : { x: newBox.x / s0, y: newBox.y / s0, width: Math.abs(newBox.width) / s0, height: Math.abs(newBox.height) / s0 };
    const requested = {
      x: proxyReq.x - i.left, y: proxyReq.y - i.top,
      width: proxyReq.width + i.left + i.right,
      height: proxyReq.height + i.top + i.bottom,
    };
    // 0.2.43: a single-axis handle drag is Hilal's chosen
    // stretch («مدّي الصورة لتملأ الإطار بلا قصّ»): only that
    // axis changes, the whole photo stretches into the body
    // with no crop and no gap, flush at the frame edges. A
    // corner drag (both axes move) keeps the confirmed
    // aspect expansion with crop inside the photo.
    const startBody = expandCtx.startBody
      || visibleImageRect(expandCtx.startGeom, canvasHeight, PHOTO_INSET, canvasWidth);
    const dw = Math.abs(requested.width - startBody.width);
    const dh = Math.abs(requested.height - startBody.height);
    // 0.2.48 handle stability: the stretch axis is decided
    // once, decisively, and locked for the whole drag — near
    // the old 0.5 threshold a corner/side drag flipped between
    // stretch and aspect-expand step to step and the handles
    // jumped. Until the drag is decisive the box holds still.
    if (expandCtx.stretchAxis === undefined) {
      if (dw > 3 * dh + 1) expandCtx.stretchAxis = 'x';
      else if (dh > 3 * dw + 1) expandCtx.stretchAxis = 'y';
      else if (dw > 2 && dh > 2) expandCtx.stretchAxis = null;
      else return oldBox;
    }
    const stretchAxis = expandCtx.stretchAxis;
    let converted, body;
    if (stretchAxis) {
      const stretched = rotated
        ? (() => {
            const cx = startBody.x + startBody.width / 2;
            const cy = startBody.y + startBody.height / 2;
            const w = stretchAxis === 'x'
              ? Math.max(8, Math.min(canvasWidth - 2 * PHOTO_INSET, requested.width)) : startBody.width;
            const h = stretchAxis === 'y'
              ? Math.max(8, Math.min(canvasHeight - 2 * PHOTO_INSET, requested.height)) : startBody.height;
            return { x: cx - w / 2, y: cy - h / 2, width: w, height: h };
          })()
        : stretchImageGeometry(startBody, requested, canvasHeight, stretchAxis, canvasWidth);
      body = fitRotatedBody(stretched, rotation, canvasHeight, PHOTO_INSET, canvasWidth);
      converted = {
        body, cropOffset: undefined, cropAspect: undefined,
        fractions: { fx0: 0, fy0: 0, fx1: 1, fy1: 1 },
      };
    } else {
      const { geom } = expandImageGeometry(expandCtx.startGeom, requested, canvasHeight, PHOTO_INSET, canvasWidth);
      // 0.2.37: geom is transient virtual math only. What is
      // drawn/saved is the body (visible part, wholly inside the
      // frame, rotation-fitted) plus the crop that fills it.
      converted = bodyFromVirtual(geom, canvasHeight,
        expandCtx.cropAspect || geom.width / Math.max(1, geom.height), canvasWidth);
      body = fitRotatedBody(converted.body, rotation, canvasHeight, PHOTO_INSET, canvasWidth);
    }
    // 0.2.48 handle stability: finger noise (about 1.5 screen
    // px, ~4 logical units at phone scale) does not move the
    // handles at all; a real drag accumulates past it.
    const lastBody = expandCtx.lastBody;
    const edges = b => [b.x <= PHOTO_INSET + 0.01, b.y <= PHOTO_INSET + 0.01,
      b.x + b.width >= canvasWidth - PHOTO_INSET - 0.01,
      b.y + b.height >= canvasHeight - PHOTO_INSET - 0.01];
    const newlyFlush = lastBody
      && edges(body).some((e, i) => e && !edges(lastBody)[i]);
    if (lastBody && !newlyFlush
      && Math.abs(body.x - lastBody.x) < 2
      && Math.abs(body.y - lastBody.y) < 2
      && Math.abs(body.width - lastBody.width) < 2
      && Math.abs(body.height - lastBody.height) < 2) return oldBox;
    expandCtx.lastBody = body;
    if (expandCtx.onExpand) expandCtx.onExpand(body, converted);
    const proxy = proxyBoxForVisible(body, s0, canvasHeight, rotation, canvasWidth);
    expandCtx.proxyInsets = proxy.insets;
    if (rotated) return { ...newBox, ...boxForRotatedRect(proxy, rotation, s0), rotation: newBox.rotation };
    return {
      ...newBox,
      x: proxy.x * s0, y: proxy.y * s0,
      width: proxy.width * s0, height: proxy.height * s0,
    };
  }
  const s = Number(scale) > 0 ? Number(scale) : 1;
  let x = newBox.x / s, y = newBox.y / s;
  let width = Math.abs(newBox.width) / s, height = Math.abs(newBox.height) / s;
  // 0.2.20 follow-up, Hilal's video: dragging a handle stretched
  // his face vertically. «بحجمها وشكلها» includes resizing — an
  // image keeps its natural aspect on EVERY handle (bottom, side,
  // corner), never stretched. The dimension the handle moved
  // drives the other; the anchored opposite edge stays put.
  if (Number(aspect) > 0 && oldBox && oldBox.width > 0 && oldBox.height > 0) {
    const ratio = Number(aspect);
    const oldW = Math.abs(oldBox.width) / s, oldH = Math.abs(oldBox.height) / s;
    const relW = Math.abs(width - oldW) / oldW;
    const relH = Math.abs(height - oldH) / oldH;
    if (relH > relW) width = height * ratio; else height = width / ratio;
    if (Math.abs(newBox.x - oldBox.x) > 0.5) x = (oldBox.x + oldBox.width) / s - width;
    if (Math.abs(newBox.y - oldBox.y) > 0.5) y = (oldBox.y + oldBox.height) / s - height;
  }
  // 0.2.28, Hilal on 0.2.27: «الان التوسيع يخرج الصوره من الاطار
  // من كل الاتجاهات». Expansion by the handle happens INSIDE the
  // editor frame only: this bound runs on every intermediate
  // drag step, so the box grows at its aspect until its edges
  // meet the frame edges and stops there — never past them, in
  // any direction, mid-drag and not only on release. The handles
  // ride the box edges, so they stay inside too.
  const f = fitImageWithinFrame(x, y, width, height, canvasWidth, canvasHeight, PHOTO_INSET);
  return { ...newBox, x: f.x * s, y: f.y * s, width: f.width * s, height: f.height * s };
}

// 0.2.20, Hilal's literal spec after rejecting 0.2.19 («هذا ليس حل
// انما خطا», then «يجب ان تكون الصوره بحجمها وشكلها لا بخلفيتها في
// كامل الاطار»): the photo itself shows at its own size and shape —
// contained whole inside the frame at its natural aspect, no
// stretch, no crop eating it (the 0.2.18 cover crop discarded 76%
// of his portrait photo on the 3:1 board), and NO rectangle of its
// background colour spread over the rest of the frame (the 0.2.19
// contain fill he rejected). Whatever is around the photo is the
// board's own background, exactly as it is. A design saved by
// 0.2.15-0.2.19 with coverFrame/coverTrim/coverBg therefore
// migrates on open: geometry becomes the centred contain rect of
// the photo's (white-margin-trimmed) content aspect, the cover
// flags are dropped, and frameContain marks it so an orientation
// change re-contains it in the new frame. Dragging it slides it
// along the frame's slack and the new place is kept (0.2.21);
// resizing it clears frameContain (DesignCanvas patch), after
// which it is an ordinary placed image, still clamped wholly
// inside the frame (0.2.14 rules unchanged).
export function containRectInFrame(aspectWidth, aspectHeight, frameWidth, frameHeight, inset = 0) {
  const i = Math.max(0, Number(inset) || 0);
  const aw = Math.max(1, Number(aspectWidth) || 1);
  const ah = Math.max(1, Number(aspectHeight) || 1);
  const scale = Math.min((frameWidth - 2 * i) / aw, (frameHeight - 2 * i) / ah);
  const width = aw * scale;
  const height = ah * scale;
  return { x: i + (frameWidth - 2 * i - width) / 2, y: i + (frameHeight - 2 * i - height) / 2, width, height };
}

// Content aspect of an image item: the white-margin-trimmed region
// when a trim is stored (fractions of the source), else the source
// itself. Null when the source size is unknown — the editor then
// migrates from the loaded image's natural size instead.
export function imageContentAspect(item) {
  const sw = Number(item?.sourceWidth) || 0;
  const sh = Number(item?.sourceHeight) || 0;
  if (sw < 2 || sh < 2) return null;
  const t = item.contentTrim || item.coverTrim;
  if (t && t.width > 0 && t.height > 0) return { width: t.width * sw, height: t.height * sh };
  return { width: sw, height: sh };
}

// Find the content box of an image after trimming near-white margin
// bands baked into its own edges (e.g. a photo of a printed photo on
// white paper). A row/column counts as margin when at least 98.5% of
// its pixels are near-white (>=235 on every channel, opaque) —
// loose enough for JPEG noise and the thin dark border line inside
// Hilal's photo, which stops the trim at the content edge. At
// most 25% is trimmed from any side, and an all-white image is left
// whole. Input is an RGBA pixel array (ImageData.data) of a possibly
// downscaled copy; the returned box is in that copy's pixels.
export function trimWhiteMargins(data, width, height) {
  const whole = { x: 0, y: 0, width, height };
  if (!data || width < 2 || height < 2) return whole;
  const isWhite = (i) => data[i] >= 235 && data[i + 1] >= 235 && data[i + 2] >= 235 && data[i + 3] >= 250;
  const rowWhite = (y) => {
    let white = 0;
    for (let x = 0; x < width; x++) if (isWhite((y * width + x) * 4)) white++;
    return white >= width * 0.985;
  };
  const colWhite = (x, y0, y1) => {
    let white = 0;
    for (let y = y0; y < y1; y++) if (isWhite((y * width + x) * 4)) white++;
    return white >= (y1 - y0) * 0.985;
  };
  const maxTrimY = Math.floor(height * 0.25);
  const maxTrimX = Math.floor(width * 0.25);
  let top = 0;
  while (top < maxTrimY && rowWhite(top)) top++;
  let bottom = height;
  while (bottom > height - maxTrimY && bottom > top && rowWhite(bottom - 1)) bottom--;
  let left = 0;
  while (left < maxTrimX && colWhite(left, top, bottom)) left++;
  let right = width;
  while (right > width - maxTrimX && right > left && colWhite(right - 1, top, bottom)) right--;
  if (right - left < 2 || bottom - top < 2) return whole;
  // Trim hit the cap on every side and the remaining border is still
  // white: an all-white (or nearly so) image — leave it whole.
  if (top >= maxTrimY && bottom <= height - maxTrimY && left >= maxTrimX && right <= width - maxTrimX && rowWhite(top)) return whole;
  return { x: left, y: top, width: right - left, height: bottom - top };
}

// Export viewBox for an image: the content box (white-margin
// trimmed when a trim is stored, else the whole source) cut to
// the part visible inside the frame (0.2.31 expansion), in source
// pixels, drawn at the visible rect — export/print show exactly
// the part the editor shows, clipped at the frame edges, at the
// photo's natural aspect with no stretch and no background-colour
// rectangle. Null without a usable source size; the caller then
// falls back to a plain image at the visible rect.
export function imageExportViewBox(item, canvasHeight = 300, canvasWidth = 900) {
  const sw = Number(item?.sourceWidth) || 0;
  const sh = Number(item?.sourceHeight) || 0;
  if (sw < 2 || sh < 2) return null;
  const t = item?.contentTrim || item?.coverTrim;
  const region = t
    ? { x: t.x * sw, y: t.y * sh, width: t.width * sw, height: t.height * sh }
    : { x: 0, y: 0, width: sw, height: sh };
  if (!(region.width > 1 && region.height > 1)) return null;
  const geom = clampImageItem(item, canvasHeight, canvasWidth);
  // 0.2.37: geom is the body inside the frame; the crop inside
  // the photo is what export shows, at the body's exact aspect.
  const v = imageCropFractions(geom);
  const x = region.x + v.fx0 * region.width;
  const y = region.y + v.fy0 * region.height;
  const width = (v.fx1 - v.fx0) * region.width;
  const height = (v.fy1 - v.fy0) * region.height;
  if (!(width > 1 && height > 1)) return null;
  return `${x} ${y} ${width} ${height}`;
}

// The rect an image occupies visibly inside the frame, for
// export/print placement (the stored geometry may pass the frame
// after expansion; only this part ever shows).
export function imageVisibleRect(item, canvasHeight = 300, canvasWidth = 900) {
  // 0.2.37: the stored geometry IS the visible body, inside
  // the frame; export places exactly it.
  const geom = clampImageItem(item, canvasHeight, canvasWidth);
  return { x: geom.x, y: geom.y, width: geom.width, height: geom.height };
}

// Texts ALWAYS above images (Hilal: «لان الصوره تظهر امام الكتابه»
// — the photo covered «اسم المحل» and «اكتب نشاطك التجاري هنا»).
// Non-text elements keep their relative order below, texts keep
// theirs on top, in the editor and in export/print alike.
export function orderFrameFillBehind(items, canvasHeight) {
  const texts = items.filter((it) => it && it.type === 'text');
  const rest = items.filter((it) => !(it && it.type === 'text'));
  const ordered = [...rest, ...texts];
  return ordered.some((it, i) => it !== items[i]) ? ordered : items;
}

// 0.2.22, Hilal: «وايضا الشد لم ينجح للعمودي والافقي» — the
// one-finger touch drag on the photo itself still did not move it
// on his phone, although the geometry simulation passed. So the
// photo no longer relies on Konva's draggable at all: DesignCanvas
// runs its own touchstart/touchmove/touchend drag (window listeners,
// passive:false so the page cannot steal the gesture) and feeds the
// finger's SCREEN coordinates through here. displayScale is screen
// px per logical board unit (displayed stage width / 900), which
// already accounts for the fitted stage scale and any CSS shrink.
export function touchDragPosition(startClient, client, orig, width, height, canvasHeight, displayScale, inset = PHOTO_INSET, canvasWidth = 900) {
  const s = Number(displayScale) > 0 ? Number(displayScale) : 1;
  // 0.2.37: the body slides wholly inside the frame and stops
  // at its edges; it never passes them (no cover geometry).
  return clampImageWithinFrame(
    (Number(orig.x) || 0) + ((Number(client.x) || 0) - (Number(startClient.x) || 0)) / s,
    (Number(orig.y) || 0) + ((Number(client.y) || 0) - (Number(startClient.y) || 0)) / s,
    width, height, canvasWidth, canvasHeight, inset);
}

// Body drag with crop choice (0.2.37): on an axis the body
// fills edge to edge and the photo is cropped, dragging shifts
// the crop inside the photo (chooses the visible part, stops
// flush with no gap) while the body stays put inside the
// frame; on every other axis the body itself slides inside.
export function dragImageBody(startClient, client, origBody, cropOffset, cropAspect, canvasHeight, displayScale, canvasWidth = 900) {
  const s = Number(displayScale) > 0 ? Number(displayScale) : 1;
  const dx = ((Number(client.x) || 0) - (Number(startClient.x) || 0)) / s;
  const dy = ((Number(client.y) || 0) - (Number(startClient.y) || 0)) / s;
  const body = { ...origBody };
  let offset = cropOffset ? { ...cropOffset } : undefined;
  const aspect = Number(cropAspect) > 0 ? Number(cropAspect) : null;
  const f = aspect ? cropFractionsForBody(origBody, aspect) : { width: 1, height: 1 };
  const fillsX = origBody.width >= canvasWidth - 2 * PHOTO_INSET - 0.5;
  const fillsY = origBody.height >= canvasHeight - 2 * PHOTO_INSET - 0.5;
  if (offset && aspect && fillsX && f.width < 1 - 1e-9) {
    offset.x = (Number(cropOffset.x) || 0) - dx / (origBody.width / f.width);
  } else {
    body.x = origBody.x + dx;
  }
  if (offset && aspect && fillsY && f.height < 1 - 1e-9) {
    offset.y = (Number(cropOffset.y) || 0) - dy / (origBody.height / f.height);
  } else {
    body.y = origBody.y + dy;
  }
  const p = clampImageWithinFrame(body.x, body.y, body.width, body.height, canvasWidth, canvasHeight, PHOTO_INSET);
  body.x = p.x; body.y = p.y;
  if (offset && aspect) offset = clampCropOffset(offset, body, aspect);
  return { body, cropOffset: offset };
}

export function clampImageItem(item, canvasHeight, canvasWidth = 900) {
  if (!item || item.type !== 'image') return item;
  // 0.5.5, Hilal: «عند تصغير العرض التوقيع يذهب مع التصغير
  // للأعلى لا يثبت مكانه» — zooming the view shrinks the grown
  // board, and clamping the signature into that smaller board
  // permanently moved it up. A signature keeps its exact design
  // coordinates across zoom/orientation; only his own drag or
  // handle resize (clamped in those paths) may move it.
  if (item.signature) return item;
  if (item.frameContain || item.coverFrame || item.coverTrim || item.coverBg) {
    const aspect = imageContentAspect(item);
    if (aspect) {
      const rect = containRectInFrame(aspect.width, aspect.height, canvasWidth, canvasHeight, PHOTO_INSET);
      const trim = item.contentTrim || item.coverTrim;
      // 0.2.21, Hilal: «نجح الأمر لكن شد الصوره للاسفل في العمودي
      // واليسار او اليمين للأفقي لايعمل». The contained photo must
      // SLIDE along the frame's long axis (down/up vertical,
      // left/right horizontal) and stay where he puts it. 0.2.20
      // re-centred it on every clamp, so any drag was undone.
      // Only a migrating cover design (0.2.15-0.2.19 flags) starts
      // centred; a frame-contained photo keeps its position,
      // clamped to the slack on each axis. When the frame changes
      // (orientation), the position keeps its fraction of the old
      // slack, so bottom stays bottom / left stays left, clamped
      // wholly inside the new frame.
      const migrating = !!(item.coverFrame || item.coverTrim || item.coverBg);
      let { x, y } = rect;
      if (!migrating) {
        const frac = (pos, size, frame) => {
          const slack = frame - size;
          return slack > 0.5 ? Math.max(0, Math.min(1, (Number(pos) || 0) / slack)) : 0.5;
        };
        x = PHOTO_INSET + frac(item.x - PHOTO_INSET, item.width, canvasWidth - 2 * PHOTO_INSET)
          * Math.max(0, canvasWidth - 2 * PHOTO_INSET - rect.width);
        // Old frame height is stored on the item; without it
        // (0.2.20 saves) a width-flush photo's y fraction is
        // unknowable, so it re-centres on that axis once.
        const oldH = Number(item.containFrameHeight) || 0;
        y = PHOTO_INSET + (oldH ? frac(item.y - PHOTO_INSET, item.height, oldH - 2 * PHOTO_INSET)
          : item.width >= canvasWidth - 20.5 ? 0.5 : frac(item.y - PHOTO_INSET, item.height, canvasHeight - 2 * PHOTO_INSET))
          * Math.max(0, canvasHeight - 2 * PHOTO_INSET - rect.height);
        // Same frame, same size: keep the exact stored position.
        if (item.width === rect.width && item.height === rect.height) {
          const p = clampImageWithinFrame(item.x, item.y, rect.width, rect.height, canvasWidth, canvasHeight, PHOTO_INSET);
          x = p.x; y = p.y;
        }
      }
      // 0.2.37: a contained body already rotation-fitted inside
      // (shrunk by a turn) stays exactly as stored on this board.
      if (item.frameContain && !migrating && item.containFrameHeight === canvasHeight
        && bodyInsideFrame(item, item.rotation || 0, canvasHeight, PHOTO_INSET, canvasWidth)
        && (item.width !== rect.width || item.height !== rect.height)
        && !item.cropOffset) return item;
      // Rotated contained body: shrink about its centre until
      // its corners are inside; unrotated/180deg unchanged.
      const fittedBody = fitRotatedBody(
        { x, y, width: rect.width, height: rect.height }, item.rotation || 0, canvasHeight, PHOTO_INSET, canvasWidth);
      if (item.frameContain && !migrating
        && item.x === fittedBody.x && item.y === fittedBody.y
        && item.width === fittedBody.width && item.height === fittedBody.height
        && item.containFrameHeight === canvasHeight && !item.cropOffset) return item;
      return {
        ...item, x: fittedBody.x, y: fittedBody.y,
        width: fittedBody.width, height: fittedBody.height,
        frameContain: true, containFrameHeight: canvasHeight,
        contentTrim: trim, cropOffset: undefined, cropAspect: undefined,
        coverFrame: undefined, coverTrim: undefined, coverBg: undefined,
      };
    }
    // Source size unknown: leave for the editor to migrate from the
    // loaded image; export contains it with meet meanwhile.
    if (item.coverBg) return { ...item, coverBg: undefined };
    return item;
  }
  // 0.2.37: the stored geometry is the BODY, wholly inside the
  // frame on every commit/save/reopen/import/undo path — no
  // path may store a body outside it again. Expansion fills
  // the frame through cropOffset/cropAspect inside the photo.
  // A body saved outside by 0.2.27-0.2.36 (real rect past the
  // frame, no crop stored) migrates here to the same visible
  // part as body+crop; a body saved wholly outside comes back
  // filling the frame. Rotation shrinks the body about its
  // centre until its corners are inside.
  const rotation = Number(item.rotation) || 0;
  const raw = {
    x: Number(item.x) || 0, y: Number(item.y) || 0,
    width: Math.max(1, Number(item.width) || 1),
    height: Math.max(1, Number(item.height) || 1),
  };
  let body, cropOffset = item.cropOffset, cropAspect = item.cropAspect;
  const whollyInside = raw.x >= PHOTO_INSET - 1e-9 && raw.y >= PHOTO_INSET - 1e-9
    && raw.x + raw.width <= canvasWidth - PHOTO_INSET + 1e-9
    && raw.y + raw.height <= canvasHeight - PHOTO_INSET + 1e-9;
  if (cropOffset || whollyInside) {
    const size = {
      width: Math.min(raw.width, canvasWidth - 2 * PHOTO_INSET),
      height: Math.min(raw.height, canvasHeight - 2 * PHOTO_INSET),
    };
    const pos = clampImageWithinFrame(raw.x, raw.y, size.width, size.height, canvasWidth, canvasHeight, PHOTO_INSET);
    body = { x: pos.x, y: pos.y, width: size.width, height: size.height };
    if (cropOffset) {
      cropAspect = Number(cropAspect) > 0 ? Number(cropAspect)
        : (() => { const s = imageContentAspect(item); return s ? s.width / s.height : raw.width / raw.height; })();
      cropOffset = clampCropOffset(cropOffset, body, cropAspect);
    }
  } else {
    const size = capExpansionSize(raw.width, raw.height, canvasHeight, PHOTO_INSET, canvasWidth);
    const pos = clampCoverPosition(raw.x, raw.y, size.width, size.height, canvasHeight, PHOTO_INSET, canvasWidth);
    const converted = bodyFromVirtual(
      { x: pos.x, y: pos.y, width: size.width, height: size.height },
      canvasHeight, raw.width / raw.height, canvasWidth);
    body = converted.body;
    cropOffset = converted.cropOffset;
    cropAspect = converted.cropAspect;
  }
  body = fitRotatedBody(body, rotation, canvasHeight, PHOTO_INSET, canvasWidth);
  if (cropOffset) {
    const clamped = clampCropOffset(cropOffset, body, cropAspect);
    cropOffset = item.cropOffset
      && clamped.x === item.cropOffset.x && clamped.y === item.cropOffset.y
      ? item.cropOffset : clamped;
  }
  const unchanged = Math.abs(body.x - item.x) < 1e-9 && Math.abs(body.y - item.y) < 1e-9
    && Math.abs(body.width - item.width) < 1e-9 && Math.abs(body.height - item.height) < 1e-9
    && cropOffset === item.cropOffset && cropAspect === item.cropAspect;
  return unchanged ? item : { ...item, ...body, cropOffset, cropAspect };
}
export function rotateAnchorOffset(itemY,scale,canvasHeight){
 const topPx=Math.max(0,itemY)*scale;
 const cap=canvasHeight<=300?30:50;
 // 0.2.31: a photo filling the frame has its visible top at the
 // frame edge, so a stem above it would draw off the board and
 // the flip handle could not be grabbed. It sits just inside
 // the top edge instead (negative offset), still on its stem;
 // with room above, the shortened stem of 0.2.29 is unchanged.
 // 0.2.33: itemY is the PROXY top (already inset so its anchors
 // sit inside the gold frame); cap the offset so the rotate
 // anchor's outer edge also stays inside the gold frame.
 let offset;
 if(topPx<16) offset=-16;
 else if(topPx<=26) offset=Math.max(10,topPx-6);
 else offset=Math.max(16,Math.min(cap,topPx-10));
 const maxOffset=topPx-FRAME_INNER_INSET*scale-(ANCHOR_SIZE/2+1);
 return Math.min(offset,maxOffset);
}

// 0.2.37: the long top handle itself stays inside the gold
// frame at every angle. Its centre sits along the body's
// rotated up direction at proxy-height/2 + offset/scale from
// the centre; cap the offset so that centre (plus anchor
// half) never crosses a frame edge. With room, the previous
// stem length is unchanged.
export function rotateAnchorOffsetForBody(body, proxy, scale, canvasHeight, rotation = 0, canvasWidth = 900) {
  const s = Number(scale) > 0 ? Number(scale) : 1;
  const desired = rotateAnchorOffset(proxy.y, s, canvasHeight);
  const rad = (Number(rotation) || 0) * Math.PI / 180;
  const dx = Math.sin(rad), dy = -Math.cos(rad);
  const cx = body.x + body.width / 2, cy = body.y + body.height / 2;
  const half = ((ANCHOR_SIZE / 2) * (Math.abs(Math.cos(rad)) + Math.abs(Math.sin(rad))) + 1) / s;
  let maxDist = Infinity;
  if (dx > 1e-9) maxDist = Math.min(maxDist, (canvasWidth - FRAME_INNER_INSET - half - cx) / dx);
  if (dx < -1e-9) maxDist = Math.min(maxDist, (FRAME_INNER_INSET + half - cx) / dx);
  if (dy > 1e-9) maxDist = Math.min(maxDist, (canvasHeight - FRAME_INNER_INSET - half - cy) / dy);
  if (dy < -1e-9) maxDist = Math.min(maxDist, (FRAME_INNER_INSET + half - cy) / dy);
  const maxOffset = (maxDist - proxy.height / 2) * s;
  return Math.min(desired, maxOffset);
}

// 0.2.35, Hilal: «فوق الاطار العمودي والافقي اجعلى زر محاذاة
// تلقائيا لان المحاذاه اليدويه من حواف الاطار تكون صعبه قليلا» —
// one press above the editor frame aligns the selected element
// automatically inside the frame instead of dragging it by the
// frame edges by hand: centred on both axes, an expanded photo
// centred so its visible part is symmetric, everything clamped
// inside/covering with no gap, handles glued as before.
export function autoAlignGeometry(item, canvasHeight, canvasWidth = 900) {
  if (!item || item.locked) return null;
  // 0.2.40, Hilal: after tilting the photo with the top handle,
  // «محاذاة تلقائيًا» must centre it at its current size inside
  // the editor frame «بدون ميلان» — one press also straightens
  // it to rotation 0 (a 180deg flip comes back upright too).
  if (item.type === 'image') {
    // 0.2.37: centre the BODY inside the frame and centre the
    // crop inside the photo; the body never leaves the frame.
    // Current size is kept; only when the un-tilted body itself
    // is wider/taller than the frame (a long body turned across
    // it) does it shrink proportionally, never stretch, so the
    // straightened body and its handles stay inside.
    const geom = clampImageItem(item, canvasHeight, canvasWidth);
    const k = Math.min(1,
      (canvasWidth - 2 * PHOTO_INSET) / Math.max(1, geom.width),
      (canvasHeight - 2 * PHOTO_INSET) / Math.max(1, geom.height));
    const width = geom.width * k, height = geom.height * k;
    const body = {
      x: canvasWidth / 2 - width / 2, y: canvasHeight / 2 - height / 2,
      width, height,
    };
    let cropOffset = geom.cropOffset;
    if (cropOffset) {
      const f = cropFractionsForBody(body, geom.cropAspect);
      cropOffset = { x: (1 - f.width) / 2, y: (1 - f.height) / 2 };
    }
    return { ...body, rotation: 0, cropOffset, cropAspect: geom.cropAspect };
  }
  const width = Math.max(1, Number(item.width) || 1);
  const height = item.type === 'text'
    ? Math.max(1, (Number(item.fontSize) || 24) * (Number(item.lineHeight) || 1.2))
    : Math.max(1, Number(item.height) || 1);
  const clampAxis = (pos, size, frame) => Math.max(
    FRAME_INSET, Math.min(Math.max(FRAME_INSET, frame - FRAME_INSET - size), pos));
  return {
    x: clampAxis(canvasWidth / 2 - width / 2, width, canvasWidth),
    y: clampAxis(canvasHeight / 2 - height / 2, height, canvasHeight),
    rotation: 0,
  };
}

// Element lock (0.2.71, Hilal: «جرّب قفل العنصر وما زال العنصر
// يتحرك»). The image transformer's proxy box carried no `locked`
// attribute, so the transformer attached to a locked photo and its
// handles still resized/rotated it. One gate for every element
// type: a locked element gets no transformer, no proxy, no patch.
export function canTransformItem(item) {
  return !!item && !item.locked;
}
