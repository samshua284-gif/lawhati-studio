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
// 0.2.18: 0.2.17 still showed the white strips on Hilal's phone in
// both orientations. Measuring his screenshots: horizontal board
// the photo spans ~80.5% of the frame width and ~99% of its
// height; vertical board 100% of the width and ~51% of the height.
// The 85%-on-BOTH-axes gate therefore never let the cover fill (or
// the white-margin trim, which only runs for a cover image) engage
// at all — the trim code was fine, it simply never ran. A photo
// that spans essentially the whole frame on one axis and at least
// 45% on the other is his main frame photo, not a placed logo, so
// it covers; a stored coverTrim (recorded while cover was active)
// also keeps the fill intent after a resize/orientation change
// dropped the geometry below the gate. An explicit shrink below
// the gate clears both flags (DesignCanvas patch), so a deliberate
// smaller placement still sticks exactly where he puts it.
export const COVER_MAIN_AXIS_RATIO = 0.98;
export const COVER_SECONDARY_RATIO = 0.45;
// 0.2.17: Hilal's horizontal board still showed white strips after
// 0.2.16 («ما زالت حواف الصوره ظاهره», «في الافقي فقط»). Measuring
// his screenshot: the photo's blue content spans ~91% of the frame
// height centred, with pure-white bands above/below the gold frame
// and none at the sides — the white is baked into the photo itself
// (a white margin around the printed photo), so the symmetric cover
// crop, which only trims the excess axis, left the top/bottom white
// bands untouched. On the vertical board the cover crop cuts
// top/bottom heavily, which is why only the horizontal board showed
// it. Fix: near-white margin bands baked into the photo's own edges
// are trimmed before the cover crop (trimWhiteMargins +
// coverCropInRegion below). The 85%-on-both-axes frame-filling rule
// is unchanged, so a deliberately placed smaller image keeps its
// exact place (0.2.14 spec).
export function isFrameFillingGeometry(width, height, canvasHeight) {
  if (width >= COVER_FILL_RATIO * 900 && height >= COVER_FILL_RATIO * canvasHeight) return true;
  return (width >= COVER_MAIN_AXIS_RATIO * 900 && height >= COVER_SECONDARY_RATIO * canvasHeight)
    || (height >= COVER_MAIN_AXIS_RATIO * canvasHeight && width >= COVER_SECONDARY_RATIO * 900);
}

export function isFrameFillingImage(item, canvasHeight) {
  if (!item || item.type !== 'image') return false;
  const f = fitImageWithinFrame(item.x, item.y, item.width, item.height, 900, canvasHeight);
  return isFrameFillingGeometry(f.width, f.height, canvasHeight);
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

// Centered cover crop inside a sub-region of the source (the
// white-margin-trimmed content box), in source pixels.
export function coverCropInRegion(region, frameWidth, frameHeight) {
  const scale = Math.max(frameWidth / region.width, frameHeight / region.height);
  const cropWidth = frameWidth / scale;
  const cropHeight = frameHeight / scale;
  return {
    cropX: region.x + (region.width - cropWidth) / 2,
    cropY: region.y + (region.height - cropHeight) / 2,
    cropWidth,
    cropHeight,
    scale,
  };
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

// 0.2.19: 0.2.18 finally engaged the cover fill on Hilal's photo
// and he reported «خطأ وكذلك في العمودي» — the horizontal frame
// filled edge to edge but the crop ate most of the photo, leaving
// only the lower face. His photo's aspect is far from the 3:1
// board, so a symmetric cover crop is not the «قصّ بسيط» (small
// crop) he chose: it discards most of the picture. The crop is
// therefore capped: when covering would crop more than ~15% of
// the (white-margin-trimmed) photo, the whole photo is shown
// contained inside the frame instead and the remaining frame area
// is filled with the photo's own edge/background colour, so there
// are no white strips, no black gap, and no cropped face — in
// both orientations and in export/print. A genuinely small crop
// (<=15%) keeps the cover fill exactly as he chose it.
export const COVER_MAX_CROP_FRACTION = 0.15;

// Fraction of the region a cover crop into the frame would discard.
export function coverCropFraction(region, frameWidth, frameHeight) {
  const c = coverCropInRegion(region, frameWidth, frameHeight);
  return 1 - (c.cropWidth * c.cropHeight) / (region.width * region.height);
}

// How a frame-filling photo fills the frame: 'cover' (symmetric
// small crop, edge to edge) or 'contain' (whole trimmed photo
// centred inside, remainder filled with its edge colour). The
// contain rect is in board coordinates; crop is the source region
// to draw (the trimmed content box, so baked white margins never
// show in either mode).
export function frameFillLayout(region, frameWidth, frameHeight) {
  const croppedFraction = coverCropFraction(region, frameWidth, frameHeight);
  if (croppedFraction <= COVER_MAX_CROP_FRACTION) {
    return { mode: 'cover', croppedFraction, crop: coverCropInRegion(region, frameWidth, frameHeight) };
  }
  const scale = Math.min(frameWidth / region.width, frameHeight / region.height);
  const width = region.width * scale;
  const height = region.height * scale;
  return {
    mode: 'contain',
    croppedFraction,
    crop: { cropX: region.x, cropY: region.y, cropWidth: region.width, cropHeight: region.height, scale },
    rect: { x: (frameWidth - width) / 2, y: (frameHeight - height) / 2, width, height },
  };
}

// The photo's own background colour, sampled from just inside the
// trimmed content box's border (median per channel over the border
// ring, so a face or headdress touching one stretch of edge does
// not skew it). Filling the contain remainder with this colour
// extends the photo's background to the frame edges instead of
// leaving white strips or a black gap. Input is an RGBA pixel
// array of a possibly downscaled copy; region is in that copy's
// pixels. Returns a CSS hex colour, or null when nothing opaque
// could be sampled.
export function edgeBackgroundColor(data, width, height, region) {
  if (!data || width < 2 || height < 2 || !region) return null;
  const x0 = Math.max(0, Math.floor(region.x));
  const y0 = Math.max(0, Math.floor(region.y));
  const x1 = Math.min(width - 1, Math.ceil(region.x + region.width) - 1);
  const y1 = Math.min(height - 1, Math.ceil(region.y + region.height) - 1);
  if (x1 < x0 || y1 < y0) return null;
  const rs = [], gs = [], bs = [];
  const take = (x, y) => {
    const i = (y * width + x) * 4;
    if (data[i + 3] < 250) return;
    rs.push(data[i]); gs.push(data[i + 1]); bs.push(data[i + 2]);
  };
  // Two-pixel-deep ring just inside the content box.
  for (let d = 0; d < 2; d++) {
    for (let x = x0; x <= x1; x++) { take(x, Math.min(y1, y0 + d)); take(x, Math.max(y0, y1 - d)); }
    for (let y = y0; y <= y1; y++) { take(Math.min(x1, x0 + d), y); take(Math.max(x0, x1 - d), y); }
  }
  if (!rs.length) return null;
  const median = (a) => { a.sort((p, q) => p - q); return a[Math.floor(a.length / 2)]; };
  const hex = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${hex(median(rs))}${hex(median(gs))}${hex(median(bs))}`;
}

// Export layout for a cover image: the same cover/contain decision
// the editor makes, from the stored white-margin trim (fractions
// of the source) and the stored edge colour, so SVG/PDF print
// shows exactly what the editor shows — small symmetric crop, or
// the whole photo contained over its own background colour, never
// white bands and never a cropped face. Without a stored trim the
// whole source is the region. Null when the item is not a cover
// image or has no usable source size.
export function coverExportLayout(item, frameWidth, frameHeight) {
  const sw = Number(item?.sourceWidth) || 0;
  const sh = Number(item?.sourceHeight) || 0;
  if (!item?.coverFrame || sw < 2 || sh < 2) return null;
  const t = item.coverTrim;
  const region = t
    ? { x: t.x * sw, y: t.y * sh, width: t.width * sw, height: t.height * sh }
    : { x: 0, y: 0, width: sw, height: sh };
  if (!(region.width > 1 && region.height > 1)) return null;
  const layout = frameFillLayout(region, frameWidth, frameHeight);
  const bg = typeof item.coverBg === 'string' && /^#[0-9a-f]{6}$/i.test(item.coverBg) ? item.coverBg : null;
  if (layout.mode === 'cover') {
    const c = layout.crop;
    return { mode: 'cover', croppedFraction: layout.croppedFraction, viewBox: `${c.cropX} ${c.cropY} ${c.cropWidth} ${c.cropHeight}`, bg };
  }
  return {
    mode: 'contain',
    croppedFraction: layout.croppedFraction,
    viewBox: `${region.x} ${region.y} ${region.width} ${region.height}`,
    bg,
  };
}

// SVG viewBox (source pixels) for a cover image in export: the
// white-margin-trimmed content box cover-cropped to the frame
// aspect, so print export drops the same baked white bands the
// editor does. Null when the item has no usable trim/source size,
// in which case export falls back to preserveAspectRatio slice.
export function coverViewBox(item, frameWidth, frameHeight) {
  const sw = Number(item?.sourceWidth) || 0;
  const sh = Number(item?.sourceHeight) || 0;
  const t = item?.coverTrim;
  if (!item?.coverFrame || !t || sw < 2 || sh < 2) return null;
  const region = { x: t.x * sw, y: t.y * sh, width: t.width * sw, height: t.height * sh };
  if (!(region.width > 1 && region.height > 1)) return null;
  const c = coverCropInRegion(region, frameWidth, frameHeight);
  return `${c.cropX} ${c.cropY} ${c.cropWidth} ${c.cropHeight}`;
}

// Clamp a stored image item (any commit path: drag, transform, align,
// keyboard, import, orientation, undo, load) so it sits wholly inside
// the frame: oversized images scale down proportionally to fit, and
// a design saved with the image outside returns inside immediately.
// A frame-filling (or already cover) image instead fills the frame
// exactly, edge to edge, with the symmetric cover crop at render.
// 0.2.19 follow-up: Hilal asked «لماذا يتم حذف العنصر في اسم المحل
// ونشاطك التجاري», then clarified «لان الصوره تظهر امام الكتابه» —
// the photo sits in FRONT of the writing, covering «اسم المحل» and
// «اكتب نشاطك التجاري هنا». Nothing was deleted; the texts were
// hidden under the photo. Layer order is therefore fixed: a
// frame-filling photo is the board background (very back), other
// images/shapes above it, and texts ALWAYS above images, in the
// editor and in export/print. The photo stays selectable/movable
// from any visible part of it or from Layers. Relative order
// inside each group is kept.
export function orderFrameFillBehind(items, canvasHeight) {
  const isBg = (it) => it && it.type === 'image'
    && (it.coverFrame || it.coverTrim || isFrameFillingImage(it, canvasHeight));
  const bg = items.filter(isBg);
  const texts = items.filter((it) => it && it.type === 'text');
  const rest = items.filter((it) => !isBg(it) && !(it && it.type === 'text'));
  const ordered = [...bg, ...rest, ...texts];
  return ordered.some((it, i) => it !== items[i]) ? ordered : items;
}

export function clampImageItem(item, canvasHeight) {
  if (!item || item.type !== 'image') return item;
  if (item.coverFrame || item.coverTrim || isFrameFillingImage(item, canvasHeight)) {
    return item.coverFrame && item.x === 0 && item.y === 0 && item.width === 900 && item.height === canvasHeight
      ? item
      : { ...item, x: 0, y: 0, width: 900, height: canvasHeight, coverFrame: true };
  }
  const f = fitImageWithinFrame(item.x, item.y, item.width, item.height, 900, canvasHeight);
  return f.x === item.x && f.y === item.y && f.width === item.width && f.height === item.height
    ? item
    : { ...item, x: f.x, y: f.y, width: f.width, height: f.height };
}
