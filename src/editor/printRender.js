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
export function designContentBounds(items, canvasWidth, canvasHeight, options = {}) {
  const cw = Number(canvasWidth), ch = Number(canvasHeight);
  if (!(cw > 0) || !(ch > 0)) return null;
  const visible = (items || []).filter(it => it && !it.hidden);
  // 0.6.0, Hilal at 250% view: «هل يمكن ضبطها تلقائيا بعد الحفظ»
  // — the grown frame is mostly empty space and the PDF must
  // auto-fit the DESIGN, not the frame. Three things inflated
  // the bounds: a board-cover background shape (frame fill, not
  // content), centred shapes (ellipse/triangle/star store x/y as
  // centre, not corner), and wide text boxes (glyphs narrower
  // than the box). All three are corrected below; placement then
  // contains these bounds in the trim, uniform scale, centred.
  const isCover = it => it.type === 'shape'
    && (Number(it.width) || 0) >= cw * 0.8 && (Number(it.height) || 0) >= ch * 0.8;
  // 0.6.1, Hilal's landscape PDF: portrait auto-fit filled the
  // page, landscape stayed small centred in huge empty space.
  // The frame/background rectangle is sized to the base board,
  // so on the grown landscape canvas it no longer reaches the
  // 80%-of-canvas cover gate above and inflated the bounds with
  // empty frame area. A rectangle that contains the rest of the
  // design and is painted the board background colour is frame,
  // not content, whatever fraction of the grown canvas it spans.
  const bg = typeof options.background === 'string'
    ? options.background.toLowerCase() : '';
  const boxOf = it => {
    const w = Math.max(0, Number(it.width) || 0);
    const h = it.type === 'text'
      ? String(it.text || '').split(/\r?\n/).length
        * (Number(it.fontSize) || 24) * (Number(it.lineHeight) || 1.2)
      : Math.max(0, Number(it.height) || 0);
    if (!(w > 0) || !(h > 0)) return null;
    let bx = Number(it.x) || 0, by = Number(it.y) || 0, bw = w, bh = h;
    let ox = bx + bw / 2, oy = by + bh / 2;
    if (it.type === 'shape' && it.shapeKind === 'ellipse') {
      bx -= w / 2; by -= h / 2; ox = Number(it.x) || 0; oy = Number(it.y) || 0;
    }
    if (it.type === 'text') {
      ox = bx; oy = by;
      // 0.6.6, Hilal's fabric PDF at width 125: title right edge
      // still cropped after 0.6.5. Konva getTextWidth understates
      // bold Arabic with shadda/diacritics, so the measured width
      // is deliberately OVERestimated (never underestimated):
      // +18% plus half a font size, before glyph padding below.
      const rawMeasured = Number(it.measuredTextWidth);
      const measured = rawMeasured > 0
        ? rawMeasured * 1.18 + (Number(it.fontSize) || 24) * 0.5 : 0;
      if (measured > 0 && measured !== w) {
        // 0.6.5: measured glyphs wider than the box (wide Arabic
        // title) must EXPAND the bounds around the alignment
        // anchor, not be ignored — ignoring them scaled the PDF
        // up until the title cropped on both sides.
        if (it.align === 'left') { /* bx unchanged */ }
        else if (it.align === 'right') bx += w - measured;
        else bx += (w - measured) / 2;
        bw = measured;
      }
    }
    const rad = (Number(it.rotation) || 0) * Math.PI / 180;
    const cos = Math.cos(rad), sin = Math.sin(rad);
    const pad = (Number(it.shadowBlur) || 0) + (Number(it.strokeWidth) || 0);
    // 0.6.5: safe glyph padding around measured text (Arabic
    // diacritics/bold strokes render past the measured advance),
    // so bounds never sit tight on the glyphs themselves.
    const glyphPadX = it.type === 'text' && Number(it.measuredTextWidth) > 0
      ? Math.max(28, (Number(it.fontSize) || 24) * 0.7) : 0;
    const glyphPadY = it.type === 'text' && Number(it.measuredTextWidth) > 0
      ? Math.max(16, (Number(it.fontSize) || 24) * 0.4) : 0;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [px, py] of [[bx, by], [bx + bw, by], [bx, by + bh], [bx + bw, by + bh]]) {
      const dx = px - ox, dy = py - oy;
      const rx = ox + dx * cos - dy * sin, ry = oy + dx * sin + dy * cos;
      x0 = Math.min(x0, rx - pad - glyphPadX); x1 = Math.max(x1, rx + pad + glyphPadX);
      y0 = Math.min(y0, ry - pad - glyphPadY); y1 = Math.max(y1, ry + pad + glyphPadY);
    }
    return { x0, y0, x1, y1 };
  };
  const union = list => {
    let u = null;
    for (const it of list) {
      const b = boxOf(it);
      if (!b) continue;
      u = u ? { x0: Math.min(u.x0, b.x0), y0: Math.min(u.y0, b.y0),
        x1: Math.max(u.x1, b.x1), y1: Math.max(u.y1, b.y1) } : b;
    }
    return u;
  };
  const isFrameRect = it => it.type === 'shape'
    && (!it.shapeKind || it.shapeKind === 'rectangle')
    && !it.gradientStops && (it.opacity ?? 1) >= 0.9
    && ((bg && typeof it.fill === 'string' && it.fill.toLowerCase() === bg)
      // Or the rearmost layer: a frame panel behind everything,
      // whose empty margin auto-fit must not keep (it still
      // paints behind the content out to the bleed when placed).
      || visible.indexOf(it) === 0);
  // 0.6.4, Hilal's saved PDF of a field template: design in the
  // top half, huge empty dark area below. The field templates'
  // full-frame decorative panels (modern gradient band/bar/dot,
  // classic double frame/stars/rules) span the whole grown frame,
  // so counting them as content inflated the bounds with empty
  // workspace and shrank the real design. Like the 0.6.1 frame
  // exclusion, they are background, not content: they still paint
  // behind/around the content out to the bleed when placed, but
  // the bounds fit the texts/images themselves, portrait and
  // landscape alike.
  const isFieldPanel = it => typeof it.id === 'string'
    && /^field-.+-(panel|bar|dot|frame-square|title-rule|frame-(outer|inner)(-(top|bottom|left|right))?|star-(tl|tr|bl|br)|rule-(top|bottom))$/.test(it.id);
  // 0.6.5, Hilal's fabric PDF (100x100cm, 4472x4472): title
  // cropped both sides, design stuck in the top half, top band
  // gone. Excluding the band from the bounds entirely (0.6.4)
  // centred only the texts, so the band fell off the page and
  // tight measured bounds over-scaled the title. Now: the modern
  // band/bar contribute their Y range only (band paints across
  // the full page width via the strip slice, at the top/bottom
  // of the fitted area), classic frame/stars/rules stay in the
  // pool as designed, only the corner dot is excluded, and
  // field-template bounds carry safe padding on every side.
  const isFieldDot = it => typeof it.id === 'string' && /^field-.+-dot$/.test(it.id);
  const isFieldBand = it => typeof it.id === 'string' && /^field-.+-(panel|bar)$/.test(it.id);
  const hasFieldTemplate = visible.some(it => typeof it.id === 'string' && it.id.startsWith('field-'));
  const contentPool = visible.filter(it => !isFieldDot(it) && !isFieldBand(it));
  let pool = (contentPool.length ? contentPool : visible)
    .filter(it => !(visible.some(o => !isCover(o)) && isCover(it)));
  // Drop background-coloured frame rectangles that contain the
  // rest of the design (repeat: nested frames).
  for (;;) {
    const frames = pool.filter(isFrameRect);
    if (!frames.length || pool.length <= 1) break;
    const rest = union(pool.filter(it => !isFrameRect(it)));
    if (!rest) break;
    const restArea = Math.max(1, (rest.x1 - rest.x0) * (rest.y1 - rest.y0));
    const drop = frames.filter(f => {
      const b = boxOf(f);
      if (!b) return false;
      const ix = Math.max(0, Math.min(b.x1, rest.x1) - Math.max(b.x0, rest.x0));
      const iy = Math.max(0, Math.min(b.y1, rest.y1) - Math.max(b.y0, rest.y0));
      return ix * iy >= restArea * 0.8
        && (b.x1 - b.x0) * (b.y1 - b.y0) > restArea * 1.15;
    });
    if (!drop.length) break;
    pool = pool.filter(it => !drop.includes(it));
  }
  const u = union(pool);
  if (u && hasFieldTemplate) {
    for (const it of visible.filter(isFieldBand)) {
      const b = boxOf(it);
      if (b) { u.y0 = Math.min(u.y0, b.y0); u.y1 = Math.max(u.y1, b.y1); }
    }
    const padX = Math.max(36, (u.x1 - u.x0) * 0.08);
    const padY = Math.max(24, (u.y1 - u.y0) * 0.05);
    u.x0 -= padX; u.x1 += padX; u.y0 -= padY; u.y1 += padY;
  }
  let minX = u ? u.x0 : Infinity, minY = u ? u.y0 : Infinity;
  let maxX = u ? u.x1 : -Infinity, maxY = u ? u.y1 : -Infinity;
  if (!Number.isFinite(minX)) return null;
  // 0.6.6: field-template bounds are NOT clamped to the canvas.
  // Clamping an over-wide title asymmetrically shifted the
  // fitted design right and cropped its right edge (width 125).
  // Unclamped bounds + the 92% placement cap below keep a
  // generous margin on both sides; the board background still
  // paints the full page in the strip renderer.
  if (!hasFieldTemplate) {
    minX = Math.max(0, minX); minY = Math.max(0, minY);
    maxX = Math.min(cw, maxX); maxY = Math.min(ch, maxY);
  }
  if (!(maxX > minX) || !(maxY > minY)) return null;
  // 0.7.7, Hilal banner portrait/landscape: the 0.7.4 edge
  // anchor glued the whole composition to the trim edge (stack
  // at the page bottom, empty majority above). Bounds are
  // centred in the trim again; with the centred, distributed
  // stack (fieldTemplates 0.7.7) the band in the bounds Y range
  // still lands at its page edge.
  // 0.7.12, Hilal «اقمشه» PDF: band floating below the stack
  // with empty page under it — centred bounds + 92% cap lifted
  // the edge band off the trim edge. A band/frame pinned to a
  // board edge anchors that edge to the trim edge in placement.
  let anchorY = null;
  if (hasFieldTemplate) {
    const panels = visible.filter(it => typeof it.id === 'string'
      && /^field-.+-(panel|frame-(outer|inner)-(top|bottom))$/.test(it.id));
    const atTop = panels.some(it => (Number(it.y) || 0) <= 2);
    const atBottom = panels.some(it => (Number(it.y) || 0)
      + (Number(it.height) || 0) >= ch - 2);
    // Classic double frame sits inside a margin, never on the
    // edge itself: its presence still anchors the board fit.
    const classicFrame = panels.some(it => /-frame-(outer|inner)-(top|bottom)$/.test(it.id));
    anchorY = classicFrame ? 'both' : atTop && atBottom ? 'both' : atTop ? 'top' : atBottom ? 'bottom' : null;
  }
  // 0.7.17, Hilal «يجب إصلاح امتداد الشريط الشفاف لكل المجالات
  // اولا»: a transparent gradient band he dragged away from its
  // edge lost its anchor, so bounds placement shrank it inset
  // from both page edges (measured 7.5%..92.5% of trim, and
  // overflowing right at grown widths). The band extension is
  // the rule, wherever he put it: any modern panel present
  // forces board-fit placement below, all fields/templates.
  const bandFullWidth = visible.some(it => typeof it.id === 'string'
    && /^field-.+-panel$/.test(it.id));
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY,
    ...(hasFieldTemplate ? { safeMargin: 0.92, anchorY, bandFullWidth } : {}) };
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
  // 0.6.6 decisive safe margin: field-template content is capped
  // at 92% of the trim on both axes (>=4% margin each side),
  // centred horizontally and vertically, all orientations/sizes.
  // Non-field designs keep the exact-fit behaviour.
  const cap = Number(b.safeMargin) > 0 && Number(b.safeMargin) < 1
    ? Number(b.safeMargin) : 1;
  // Anchored band/frame: height scale fits the whole board to
  // the trim height so the pinned edge lands exactly on the
  // trim edge; width keeps the 92% safe cap against cropping.
  const anchored = b.anchorY === 'top' || b.anchorY === 'bottom' || b.anchorY === 'both';
  // 0.7.14, Hilal «قماش» portrait PDF: band floating inset both
  // sides. Over-estimated glyph bounds wider than the canvas
  // shrank the whole board, so the full-width band landed inset.
  // Anchored placement fits the BOARD (band spans it edge to
  // edge); glyph overhang allowance capped at 2% of board width.
  // 0.7.15, Hilal banner/fabric PDF after 0.7.14: bounds width
  // (glyph padding) shrank the anchored board, leaving the
  // stack lower and the band inset. Anchored placement fits
  // the BOARD itself to the trim, centred; when trim and board
  // ratios match (100% size) the band spans edge to edge and
  // the stack lands exactly where the editor centred it.
  // 0.7.17: a user-moved transparent band (no edge anchor) also
  // fits the board, so it spans both trim edges at the height
  // he dragged it to; the board centres vertically instead.
  const boardFit = anchored || !!b.bandFullWidth;
  // 0.7.22, Hilal «اصلحيها»: texts cropped at both page edges —
  // glyph bounds wider than the board were ignored by board-fit.
  // Fit the horizontal extent (board + any glyph overhang) into
  // the trim; band still paints full page width via bandStripRect.
  const overflow = boardFit && (b.x < -cw * 0.1 || b.x + b.width > cw * 1.1);
  const extX0 = overflow ? Math.min(0, b.x) : 0;
  const extX1 = overflow ? Math.max(cw, b.x + b.width) : cw;
  const scale = boardFit
    ? Math.min(trimWidthPx / (extX1 - extX0), trimHeightPx / ch)
    : Math.min(cap * trimWidthPx / b.width,
      cap * trimHeightPx / b.height);
  const destWidth = cw * scale;
  const destHeight = ch * scale;
  return {
    bleedPxX, bleedPxY, trimWidthPx, trimHeightPx,
    pageWidthPx: plan.pixelWidth, pageHeightPx: plan.pixelHeight,
    scale, bounds: b,
    // Full-canvas destination origin: the bounds land centred in
    // the trim, so the origin shifts by the bounds offset. It may
    // sit in the bleed; strip slices intersect with the page.
    destX: boardFit
      ? bleedPxX + (trimWidthPx - (extX1 - extX0) * scale) / 2 - extX0 * scale
      : bleedPxX + (trimWidthPx - b.width * scale) / 2 - b.x * scale,
    destY: b.anchorY === 'bottom'
      ? bleedPxY + trimHeightPx - ch * scale
      : (b.anchorY === 'top' || b.anchorY === 'both')
        ? bleedPxY
        : boardFit
          ? bleedPxY + (trimHeightPx - ch * scale) / 2
          : bleedPxY + (trimHeightPx - b.height * scale) / 2 - b.y * scale,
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

// 0.7.17, Hilal «امتداد الشريط الشفاف لايعمل» at 175%: board-fit
// placement stopped the band at the bleed inset / short of a
// page edge when page and grown-board ratios differed. The band
// itself is painted across the FULL page width in every PDF
// strip at its mapped height, without distorting the design.
export function bandStripRect(placement, panel, strip) {
  if (!placement || !panel || !strip) return null;
  const top = placement.destY + (Number(panel.y) || 0) * placement.scale;
  // 0.7.18, Hilal «اين اختفت الكتابه» / «ولكنها كانت ظاهره في
  // المحرر»: the PDF band covered the whole page and hid texts
  // that were visible in the editor. Cap its painted height at
  // the template band proportion (16% of the board) whatever a
  // saved height says, and App paints it BEFORE the design
  // slice so texts are always above it.
  // 0.7.21: a height he extended himself (userSizedPanel) paints
  // at his size in PDF too; only an unsized saved height is capped.
  // 0.7.23: no strip cap — his extended height paints at his
  // size in PDF too (up to the whole board); App paints the band
  // before the design slice, so texts stay above it always.
  const height = Math.max(1, Math.min((Number(panel.height) || 0) * placement.scale,
    placement.destHeight || Infinity));
  // 0.7.34, Hilal «استيكرات بعد الحفظ لون شريط الخلفية متدرج»:
  // the gradient band covered the whole sticker board in the
  // editor, but the saved PDF showed the template background
  // colour as strips at the top/bottom page edges — the bleed
  // area was painted with the solid background, and the band
  // extension stopped at the trim. A band touching a board edge
  // now extends its gradient to that page edge, bleed included
  // (top band to the page top, bottom band to the page bottom,
  // whole-board band to both), all fields/templates/orientations.
  // A band dragged into the middle keeps his exact height/place.
  // The gradient endpoints stay mapped to the panel itself, so
  // the extension is the same continuous gradient, clamped.
  const panelY = Number(panel.y) || 0;
  const panelBottom = panelY + (Number(panel.height) || 0);
  const paintTop = panelY <= 2 ? 0 : top;
  const paintBottom = placement.canvasHeight > 0
    && panelBottom >= placement.canvasHeight - 2
    ? (placement.pageHeightPx || top + height) : top + height;
  const y0 = Math.max(strip.y, paintTop), y1 = Math.min(strip.y + strip.height, paintBottom);
  if (y1 <= y0) return null;
  // 0.7.24, Hilal «إصلاح للمجالين معا» (banner + fabric PDFs):
  // the extension gradient spanned the PAGE while the panel in
  // the design slice spanned the BOARD, so where board and page
  // ratios differ the two gradients met in a visible inset
  // rectangle seam. Map the extension gradient onto the board
  // destination exactly (colours clamp outside it), so extension
  // and panel are one continuous gradient edge to edge.
  return { x: 0, y: y0 - strip.y, width: placement.pageWidthPx, height: y1 - y0,
    gradientX0: placement.destX, gradientX1: placement.destX + placement.destWidth,
    gradientY0: top - strip.y, gradientY1: top - strip.y + height,
    gradientStops: panel.gradientStops || null, gradientDirection: panel.gradientDirection || 'horizontal', fill: panel.fill || '#000000',
    opacity: panel.opacity ?? 1 };
}

// 0.7.35, Hilal «ما زالت خطوط في اللون»: gradient banding lines
// in the saved PDF. These are the strip-canvas rects that carry
// a gradient and get dithered before JPEG encoding (see
// gradientDither.js): field panels use their full band rect
// (bleed extension included), any other gradient shape uses its
// mapped bounding box (rotation-expanded). All fields,
// templates and orientations; solid designs return no rects.
export function gradientDitherRects(items, placement, strip) {
  if (!placement || !strip) return [];
  const rects = [];
  for (const it of items || []) {
    if (!it || it.hidden || it.type !== 'shape'
      || !Array.isArray(it.gradientStops) || it.gradientStops.length < 4) continue;
    if (/-panel$/.test(it.id || '')) {
      const br = bandStripRect(placement, it, strip);
      if (br) rects.push({ x: br.x, y: br.y, width: br.width, height: br.height });
      continue;
    }
    const w = Math.max(0, Number(it.width) || 0);
    const h = Math.max(0, Number(it.height) || 0);
    if (!(w > 0) || !(h > 0)) continue;
    let bx = Number(it.x) || 0, by = Number(it.y) || 0;
    if (['ellipse', 'star', 'triangle'].includes(it.shapeKind)) { bx -= w / 2; by -= h / 2; }
    const rad = Math.abs((Number(it.rotation) || 0) * Math.PI / 180);
    const ew = w * Math.abs(Math.cos(rad)) + h * Math.abs(Math.sin(rad));
    const eh = w * Math.abs(Math.sin(rad)) + h * Math.abs(Math.cos(rad));
    rects.push({
      x: placement.destX + (bx + w / 2 - ew / 2) * placement.scale,
      y: placement.destY + (by + h / 2 - eh / 2) * placement.scale - strip.y,
      width: ew * placement.scale,
      height: eh * placement.scale,
    });
  }
  return rects;
}

// 0.7.37, Hilal «استعملي كل الحلول مره واحده»: full gradient
// specs for the analytic float re-render in gradientDither.js —
// rect plus the exact gradient mapping the painter used, for
// every field/template/orientation. Panels are axis-mapped
// exactly like the band extension paint in App.jsx (board-mapped
// endpoints, bleed included); user gradient shapes are
// shape-mapped to their Konva node box (rotation included).
export function gradientDitherSpecs(items, placement, strip) {
  if (!placement || !strip) return [];
  const specs = [];
  for (const it of items || []) {
    if (!it || it.hidden || it.type !== 'shape'
      || !Array.isArray(it.gradientStops) || it.gradientStops.length < 4) continue;
    if (/-panel$/.test(it.id || '')) {
      const br = bandStripRect(placement, it, strip);
      if (!br) continue;
      const dir = br.gradientDirection;
      const axis = dir === 'vertical'
        ? { ax0: br.x, ay0: br.gradientY0, ax1: br.x, ay1: br.gradientY1 }
        : dir === 'diagonal'
          ? { ax0: br.gradientX0, ay0: br.gradientY0, ax1: br.gradientX1, ay1: br.gradientY1 }
          : { ax0: br.gradientX0, ay0: br.y, ax1: br.gradientX1, ay1: br.y };
      specs.push({
        rect: { x: br.x, y: br.y, width: br.width, height: br.height },
        stops: it.gradientStops, direction: dir, opacity: br.opacity, ...axis,
      });
      continue;
    }
    const w = Math.max(0, Number(it.width) || 0);
    const h = Math.max(0, Number(it.height) || 0);
    if (!(w > 0) || !(h > 0)) continue;
    let bx = Number(it.x) || 0, by = Number(it.y) || 0;
    if (['ellipse', 'star', 'triangle'].includes(it.shapeKind)) { bx -= w / 2; by -= h / 2; }
    const rad = Math.abs((Number(it.rotation) || 0) * Math.PI / 180);
    const ew = w * Math.abs(Math.cos(rad)) + h * Math.abs(Math.sin(rad));
    const eh = w * Math.abs(Math.sin(rad)) + h * Math.abs(Math.cos(rad));
    specs.push({
      rect: {
        x: placement.destX + (bx + w / 2 - ew / 2) * placement.scale,
        y: placement.destY + (by + h / 2 - eh / 2) * placement.scale - strip.y,
        width: ew * placement.scale,
        height: eh * placement.scale,
      },
      stops: it.gradientStops,
      direction: ['horizontal', 'vertical', 'diagonal'].includes(it.gradientDirection)
        ? it.gradientDirection : 'diagonal',
      opacity: it.opacity ?? 1,
      shape: {
        originX: placement.destX + (Number(it.x) || 0) * placement.scale,
        originY: placement.destY + (Number(it.y) || 0) * placement.scale - strip.y,
        scale: placement.scale, rotation: Number(it.rotation) || 0,
        width: w, height: h, shapeKind: it.shapeKind,
      },
    });
  }
  return specs;
}
