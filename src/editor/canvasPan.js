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

// Clamp an image's position wholly inside the board frame while
// dragging it: it stops at each frame edge and never crosses it.
export function clampImageWithinFrame(x, y, width, height, frameWidth, frameHeight, inset = 0) {
  const i = Math.max(0, Number(inset) || 0);
  const clampAxis = (pos, size, frame) =>
    Math.max(i, Math.min(Math.max(i, frame - i - size), pos));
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
  const p = clampImageWithinFrame(pos.x / s, pos.y / s, width, height, 900, canvasHeight, PHOTO_INSET);
  return { x: p.x * s, y: p.y * s };
}

export function boundTransformBox(oldBox, newBox, scale, canvasHeight, aspect) {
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
  // Cap the box SIZE at the frame too (0.2.13 only clamped position,
  // so anchor-resizing could grow the image beyond the right/bottom
  // edges — one path by which it still exited). Fitting scales
  // both axes by one factor, so the aspect survives the cap.
  const f = fitImageWithinFrame(x, y, width, height, 900, canvasHeight, PHOTO_INSET);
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

// Export viewBox for an image with a stored content trim: the
// trimmed content box in source pixels, drawn with meet at the
// item's own geometry — the whole photo at its natural aspect, no
// background-colour rectangle, no slice crop. Null without a trim
// or usable source size.
export function imageExportViewBox(item) {
  const sw = Number(item?.sourceWidth) || 0;
  const sh = Number(item?.sourceHeight) || 0;
  const t = item?.contentTrim || item?.coverTrim;
  if (!t || sw < 2 || sh < 2) return null;
  const region = { x: t.x * sw, y: t.y * sh, width: t.width * sw, height: t.height * sh };
  if (!(region.width > 1 && region.height > 1)) return null;
  return `${region.x} ${region.y} ${region.width} ${region.height}`;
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
export function touchDragPosition(startClient, client, orig, width, height, canvasHeight, displayScale, inset = PHOTO_INSET) {
  const s = Number(displayScale) > 0 ? Number(displayScale) : 1;
  return clampImageWithinFrame(
    (Number(orig.x) || 0) + ((Number(client.x) || 0) - (Number(startClient.x) || 0)) / s,
    (Number(orig.y) || 0) + ((Number(client.y) || 0) - (Number(startClient.y) || 0)) / s,
    width, height, 900, canvasHeight, inset);
}

// 0.2.23, Hilal: «تحريك المقابض لايعمل في الافقي والعمودي».
// Konva Transformer anchors are anchorSize=10 LOGICAL units, and
// the stage is fitted at scale ~0.38 (horizontal) / ~0.16
// (vertical) on his phone — a 4px / 2px touch target no finger
// can grab, however correct boundTransformBox is. Image handles
// therefore get the same own touch path as the photo drag
// (0.2.22): large hit areas in DesignCanvas feed the finger's
// screen coordinates through here. Every handle (side, top,
// bottom, corner) resizes aspect-locked, the opposite edge (or
// centre, for edge-centre handles) anchored, capped so the photo
// never crosses the gold frame.
export function resizeImageByHandle(orig, handle, dx, dy, aspect, canvasHeight, inset = PHOTO_INSET) {
  const i = Math.max(0, Number(inset) || 0);
  const ratio = Number(aspect) > 0 ? Number(aspect) : orig.width / orig.height;
  const sx = handle.includes('left') ? -1 : handle.includes('right') ? 1 : 0;
  const sy = handle.includes('top') ? -1 : handle.includes('bottom') ? 1 : 0;
  let width = orig.width, height = orig.height;
  if (sx && sy) {
    const w = orig.width + sx * dx, h = orig.height + sy * dy;
    if (Math.abs(h - orig.height) / orig.height > Math.abs(w - orig.width) / orig.width) {
      height = h; width = height * ratio;
    } else { width = w; height = width / ratio; }
  } else if (sx) { width = orig.width + sx * dx; height = width / ratio; }
  else if (sy) { height = orig.height + sy * dy; width = height * ratio; }
  const cx = orig.x + orig.width / 2, cy = orig.y + orig.height / 2;
  const maxW = sx < 0 ? orig.x + orig.width - i
    : sx > 0 ? 900 - i - orig.x
    : 2 * Math.min(cx - i, 900 - i - cx);
  const maxH = sy < 0 ? orig.y + orig.height - i
    : sy > 0 ? canvasHeight - i - orig.y
    : 2 * Math.min(cy - i, canvasHeight - i - cy);
  const cap = Math.min(1, maxW / width, maxH / height);
  width *= cap; height *= cap;
  const minH = 40, minW = minH * ratio;
  if (height < minH && maxH >= minH && maxW >= minW) { height = minH; width = minW; }
  const x = sx < 0 ? orig.x + orig.width - width : sx > 0 ? orig.x : cx - width / 2;
  const y = sy < 0 ? orig.y + orig.height - height : sy > 0 ? orig.y : cy - height / 2;
  const p = clampImageWithinFrame(x, y, width, height, 900, canvasHeight, i);
  return { x: p.x, y: p.y, width, height };
}

export function handleTouchResizePosition(startClient, client, orig, handle, aspect, canvasHeight, displayScale, inset = PHOTO_INSET) {
  const s = Number(displayScale) > 0 ? Number(displayScale) : 1;
  return resizeImageByHandle(orig, handle,
    ((Number(client.x) || 0) - (Number(startClient.x) || 0)) / s,
    ((Number(client.y) || 0) - (Number(startClient.y) || 0)) / s,
    aspect, canvasHeight, inset);
}

export function clampImageItem(item, canvasHeight) {
  if (!item || item.type !== 'image') return item;
  if (item.frameContain || item.coverFrame || item.coverTrim || item.coverBg) {
    const aspect = imageContentAspect(item);
    if (aspect) {
      const rect = containRectInFrame(aspect.width, aspect.height, 900, canvasHeight, PHOTO_INSET);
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
        x = PHOTO_INSET + frac(item.x - PHOTO_INSET, item.width, 900 - 2 * PHOTO_INSET)
          * Math.max(0, 900 - 2 * PHOTO_INSET - rect.width);
        // Old frame height is stored on the item; without it
        // (0.2.20 saves) a width-flush photo's y fraction is
        // unknowable, so it re-centres on that axis once.
        const oldH = Number(item.containFrameHeight) || 0;
        y = PHOTO_INSET + (oldH ? frac(item.y - PHOTO_INSET, item.height, oldH - 2 * PHOTO_INSET)
          : item.width >= 879.5 ? 0.5 : frac(item.y - PHOTO_INSET, item.height, canvasHeight - 2 * PHOTO_INSET))
          * Math.max(0, canvasHeight - 2 * PHOTO_INSET - rect.height);
        // Same frame, same size: keep the exact stored position.
        if (item.width === rect.width && item.height === rect.height) {
          const p = clampImageWithinFrame(item.x, item.y, rect.width, rect.height, 900, canvasHeight, PHOTO_INSET);
          x = p.x; y = p.y;
        }
      }
      if (item.frameContain && !migrating
        && item.x === x && item.y === y
        && item.width === rect.width && item.height === rect.height
        && item.containFrameHeight === canvasHeight) return item;
      return {
        ...item, x, y, width: rect.width, height: rect.height,
        frameContain: true, containFrameHeight: canvasHeight,
        contentTrim: trim,
        coverFrame: undefined, coverTrim: undefined, coverBg: undefined,
      };
    }
    // Source size unknown: leave for the editor to migrate from the
    // loaded image; export contains it with meet meanwhile.
    if (item.coverBg) return { ...item, coverBg: undefined };
    return item;
  }
  const f = fitImageWithinFrame(item.x, item.y, item.width, item.height, 900, canvasHeight, PHOTO_INSET);
  return f.x === item.x && f.y === item.y && f.width === item.width && f.height === item.height
    ? item
    : { ...item, x: f.x, y: f.y, width: f.width, height: f.height };
}
