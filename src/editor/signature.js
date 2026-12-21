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
  const scale = Math.min(3, 1200 / Math.max(1, bounds.width));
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
