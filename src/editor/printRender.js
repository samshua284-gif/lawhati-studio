// 0.2.91: PDF strips are rendered from the editor stage itself,
// exactly as Hilal sees the design (Konva wrapping and frame
// clipping included). The previous route nested the design SVG
// inside per-strip SVG viewBoxes; on his phone only the first
// strip carried content and the rest of the page was empty dark
// background, while unwrapped SVG text ran past the frame edge
// and clipped. This module is the pure geometry: where the whole
// design frame lands inside the bleed page, and which slice of
// it each strip must draw.

export function planDesignPlacement({ canvasWidth, canvasHeight, plan } = {}) {
  const cw = Number(canvasWidth), ch = Number(canvasHeight);
  if (!plan || !(cw > 0) || !(ch > 0)) return null;
  const bleedPxX = plan.pixelWidth * (plan.bleedMm / 10) / plan.pageWidthCm;
  const bleedPxY = plan.pixelHeight * (plan.bleedMm / 10) / plan.pageHeightCm;
  const trimWidthPx = plan.pixelWidth - bleedPxX * 2;
  const trimHeightPx = plan.pixelHeight - bleedPxY * 2;
  // Contain the whole frame in the trim, undistorted, centred.
  // When the frame ratio equals the trim ratio (Hilal's case:
  // canvas 2475x825, trim 100x33.33) the destination is the trim
  // exactly: no empty band, no clipping.
  const scale = Math.min(trimWidthPx / cw, trimHeightPx / ch);
  const destWidth = cw * scale;
  const destHeight = ch * scale;
  return {
    bleedPxX, bleedPxY, trimWidthPx, trimHeightPx,
    scale,
    destX: bleedPxX + (trimWidthPx - destWidth) / 2,
    destY: bleedPxY + (trimHeightPx - destHeight) / 2,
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
  return {
    srcY: (top - placement.destY) / placement.scale,
    srcHeight: (bottom - top) / placement.scale,
    destX: placement.destX,
    destY: top - strip.y,
    destWidth: placement.destWidth,
    destHeight: bottom - top,
  };
}
