// 0.2.91: PDF strips are rendered from the editor stage itself,
// exactly as Hilal sees the design (Konva wrapping and frame
// clipping included). The previous route nested the design SVG
// inside per-strip SVG viewBoxes; on his phone only the first
// strip carried content and the rest of the page was empty dark
// background, while unwrapped SVG text ran past the frame edge
// and clipped. This module is the pure geometry: where the whole
// design frame lands inside the bleed page, and which slice of
// it each strip must draw.

// Bounds of the visible design content (images, signature, text,
// shapes), clamped to the editor frame. 0.5.5, Hilal's PDF: the
// grown editor frame (200% view) is mostly empty workspace on the
// right, so containing the whole frame shrank his design into the
// left half of the trim with the signature at the crop edge. The
// PDF now fits the CONTENT bounds into the trim: every element
// keeps its exact relative position, nothing is clipped by bleed
// or crop, and the board background fills the rest of the page.
export function designContentBounds(items, canvasWidth, canvasHeight) {
  const cw = Number(canvasWidth), ch = Number(canvasHeight);
  if (!(cw > 0) || !(ch > 0)) return null;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const it of items || []) {
    if (!it || it.hidden) continue;
    const w = Math.max(0, Number(it.width) || 0);
    const h = it.type === 'text'
      ? String(it.text || '').split(/\r?\n/).length
        * (Number(it.fontSize) || 24) * (Number(it.lineHeight) || 1.2)
      : Math.max(0, Number(it.height) || 0);
    if (!(w > 0) || !(h > 0)) continue;
    const cx = (Number(it.x) || 0) + w / 2, cy = (Number(it.y) || 0) + h / 2;
    const rad = (Number(it.rotation) || 0) * Math.PI / 180;
    const cos = Math.abs(Math.cos(rad)), sin = Math.abs(Math.sin(rad));
    const bw = w * cos + h * sin, bh = w * sin + h * cos;
    minX = Math.min(minX, cx - bw / 2); maxX = Math.max(maxX, cx + bw / 2);
    minY = Math.min(minY, cy - bh / 2); maxY = Math.max(maxY, cy + bh / 2);
  }
  if (!Number.isFinite(minX)) return null;
  minX = Math.max(0, minX); minY = Math.max(0, minY);
  maxX = Math.min(cw, maxX); maxY = Math.min(ch, maxY);
  if (!(maxX > minX) || !(maxY > minY)) return null;
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

export function planDesignPlacement({ canvasWidth, canvasHeight, plan, bounds } = {}) {
  const cw = Number(canvasWidth), ch = Number(canvasHeight);
  if (!plan || !(cw > 0) || !(ch > 0)) return null;
  const bleedPxX = plan.pixelWidth * (plan.bleedMm / 10) / plan.pageWidthCm;
  const bleedPxY = plan.pixelHeight * (plan.bleedMm / 10) / plan.pageHeightCm;
  const trimWidthPx = plan.pixelWidth - bleedPxX * 2;
  const trimHeightPx = plan.pixelHeight - bleedPxY * 2;
  // Contain the content bounds (or the whole frame when no bounds
  // are given) in the trim, undistorted, centred. When the frame
  // ratio equals the trim ratio (canvas 2475x825, trim 100x33.33)
  // the destination is the trim exactly: no band, no clipping.
  const b = bounds && bounds.width > 0 && bounds.height > 0
    ? bounds : { x: 0, y: 0, width: cw, height: ch };
  const scale = Math.min(trimWidthPx / b.width, trimHeightPx / b.height);
  const destWidth = cw * scale;
  const destHeight = ch * scale;
  return {
    bleedPxX, bleedPxY, trimWidthPx, trimHeightPx,
    pageWidthPx: plan.pixelWidth, pageHeightPx: plan.pixelHeight,
    scale, bounds: b,
    // Full-canvas destination origin: the bounds land centred in
    // the trim, so the origin shifts by the bounds offset. It may
    // sit in the bleed; strip slices intersect with the page.
    destX: bleedPxX + (trimWidthPx - b.width * scale) / 2 - b.x * scale,
    destY: bleedPxY + (trimHeightPx - b.height * scale) / 2 - b.y * scale,
    destWidth, destHeight,
    canvasWidth: cw, canvasHeight: ch,
  };
}

// For one page strip (y/height in page pixels), the intersection
// with the design destination: source slice in canvas logical
// units and where to draw it inside the strip canvas. Null when
// the strip is pure bleed/background.
export function stripDesignSlice(placement, strip) {
  if (!placement || !strip) return null;
  const top = Math.max(strip.y, placement.destY);
  const bottom = Math.min(strip.y + strip.height, placement.destY + placement.destHeight);
  if (bottom <= top) return null;
  const left = Math.max(0, placement.destX);
  const right = Math.min(placement.pageWidthPx || Infinity,
    placement.destX + placement.destWidth);
  if (right <= left) return null;
  return {
    srcX: (left - placement.destX) / placement.scale,
    srcWidth: (right - left) / placement.scale,
    srcY: (top - placement.destY) / placement.scale,
    srcHeight: (bottom - top) / placement.scale,
    destX: left,
    destY: top - strip.y,
    destWidth: right - left,
    destHeight: bottom - top,
  };
}

// Exact editor -> PDF page-pixel mapping for one design point.
export function editorPointToPdf(placement, x, y) {
  return {
    x: placement.destX + Number(x) * placement.scale,
    y: placement.destY + Number(y) * placement.scale,
  };
}
