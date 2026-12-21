// Finger signature (Hilal 2026-12-21: «ابني خاصية رسم التوقيع
// بالإصبع»). Strokes are stored on the element itself, so the
// signature persists in the design/project and can be re-opened;
// the rendered image is a transparent PNG (no background fill), so
// it sits over the name/paper in editor, PNG, PDF and SVG export,
// and freeze/move/resize/rotate work as for any image element.
export const SIGNATURE_PAD = { width: 900, height: 360 };

export function strokeBounds(strokes, pad = 24) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const s of strokes || []) for (const p of s.points || []) {
    const r = (Number(s.width) || 4) / 2;
    minX = Math.min(minX, p.x - r); maxX = Math.max(maxX, p.x + r);
    minY = Math.min(minY, p.y - r); maxY = Math.max(maxY, p.y + r);
  }
  if (!Number.isFinite(minX)) return null;
  return { x: Math.max(0, minX - pad), y: Math.max(0, minY - pad),
    width: Math.min(SIGNATURE_PAD.width, maxX + pad) - Math.max(0, minX - pad),
    height: Math.min(SIGNATURE_PAD.height, maxY + pad) - Math.max(0, minY - pad) };
}

// Render strokes to a transparent PNG data URL, trimmed to the ink
// bounds and scaled up for print sharpness. createCanvas is
// injectable for tests; in the app it is document.createElement.
export function renderSignaturePng(strokes, createCanvas) {
  const bounds = strokeBounds(strokes);
  if (!bounds) return null;
  const scale = Math.min(6, 2400 / Math.max(1, bounds.width)); // 0.5.7: sharper ink
  const canvas = createCanvas();
  canvas.width = Math.max(1, Math.round(bounds.width * scale));
  canvas.height = Math.max(1, Math.round(bounds.height * scale));
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height); // stays transparent
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const s of strokes) {
    if (!s.points?.length) continue;
    ctx.strokeStyle = s.color || '#1a2a6b';
    ctx.lineWidth = (Number(s.width) || 4) * scale;
    ctx.beginPath();
    s.points.forEach((p, i) => {
      const x = (p.x - bounds.x) * scale, y = (p.y - bounds.y) * scale;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    if (s.points.length === 1) ctx.lineTo((s.points[0].x - bounds.x) * scale + 0.1,
      (s.points[0].y - bounds.y) * scale);
    ctx.stroke();
  }
  return { src: canvas.toDataURL('image/png'),
    sourceWidth: canvas.width, sourceHeight: canvas.height, bounds };
}

// Place the signature over the name/signature line when the design
// has one (letterhead lh-sign, invoice thanks, any «الاسم والتوقيع»
// text), otherwise centred in the lower half of the board.
export function signaturePlacement(items, canvasWidth, canvasHeight, aspect) {
  const width = Math.min(320, canvasWidth * 0.4);
  const height = Math.max(40, width * (aspect || 0.35));
  const anchor = (items || []).find(i => i.id === 'lh-sign')
    || (items || []).find(i => i.type === 'text'
      && /الاسم والتوقيع|Name and signature/.test(String(i.text || '')));
  if (anchor) {
    const x = Math.max(0, Math.min(canvasWidth - width,
      anchor.align === 'left' ? anchor.x : anchor.x + (anchor.width || 0) - width));
    const y = Math.max(0, Math.min(canvasHeight - height, anchor.y - height * 0.55));
    return { x, y, width, height };
  }
  return { x: (canvasWidth - width) / 2,
    y: Math.max(0, Math.min(canvasHeight - height, canvasHeight * 0.62)),
    width, height };
}

export function buildSignatureItem(strokes, rendered, items, canvasWidth, canvasHeight, id) {
  const aspect = rendered.sourceHeight / Math.max(1, rendered.sourceWidth);
  const place = signaturePlacement(items, canvasWidth, canvasHeight, aspect);
  return { id, type: 'image', signature: true,
    src: rendered.src, sourceWidth: rendered.sourceWidth,
    sourceHeight: rendered.sourceHeight,
    strokes: JSON.parse(JSON.stringify(strokes)),
    ...place, rotation: 0, opacity: 1 };
}

// 0.5.7, Hilal: «لماذا التوقيع يظهر مشوشا بعد حفظ وفتح ملف pdf».
// The PDF route rasterised the signature PNG through the editor
// stage and JPEG strips, so thin ink blurred. Strokes are stored
// on the element, so PDF export now hides the PNG node and draws
// the strokes directly on each strip canvas at page-pixel
// resolution (placement.scale page px per editor unit): ink is
// rasterised once, at the strip's own 300dpi geometry, never
// resampled from the PNG. Pure geometry here for tests: stroke
// pad points -> element local (trimmed bounds stretched to the
// element box, as the PNG displays) -> rotate about the element
// centre -> editor coords -> PDF page pixels.
export function signaturePdfStrokes(item, placement) {
  if (!item?.signature || !item.strokes?.length || !placement) return [];
  const bounds = strokeBounds(item.strokes);
  if (!bounds || !(item.width > 0) || !(item.height > 0)) return [];
  const rad = (Number(item.rotation) || 0) * Math.PI / 180;
  const cos = Math.cos(rad), sin = Math.sin(rad);
  const cx = (Number(item.x) || 0) + item.width / 2;
  const cy = (Number(item.y) || 0) + item.height / 2;
  const toPage = (p) => {
    const lx = (p.x - bounds.x) / bounds.width * item.width - item.width / 2;
    const ly = (p.y - bounds.y) / bounds.height * item.height - item.height / 2;
    const ex = cx + lx * cos - ly * sin;
    const ey = cy + lx * sin + ly * cos;
    return { x: placement.destX + ex * placement.scale,
             y: placement.destY + ey * placement.scale };
  };
  return item.strokes.filter(s => s.points?.length).map(s => ({
    color: s.color || '#1a2a6b',
    // Ink width in page pixels: pad units -> element units -> page px.
    widthPx: Math.max(1, (Number(s.width) || 4)
      * (item.width / bounds.width) * placement.scale),
    points: s.points.map(toPage),
  }));
}

// Draw the signature strokes on one PDF strip canvas (stripY is
// the strip's page-pixel top). Returns strokes drawn.
export function drawSignatureStrokes(ctx, item, placement, stripY = 0) {
  const strokes = signaturePdfStrokes(item, placement);
  if (!strokes.length) return 0;
  ctx.save();
  ctx.globalAlpha = item.opacity ?? 1;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const s of strokes) {
    ctx.strokeStyle = s.color;
    ctx.lineWidth = s.widthPx;
    ctx.beginPath();
    s.points.forEach((p, i) => {
      if (i === 0) ctx.moveTo(p.x, p.y - stripY);
      else ctx.lineTo(p.x, p.y - stripY);
    });
    if (s.points.length === 1) ctx.lineTo(s.points[0].x + 0.1, s.points[0].y - stripY);
    ctx.stroke();
  }
  ctx.restore();
  return strokes.length;
}
