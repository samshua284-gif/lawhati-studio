// Text orientation (Hilal, 2026-12-19: «اكتب نشاطك التجاري هل يمكن
// تخصيصها عموديه كالافقيه الان»). Vertical = rotated -90 degrees so the
// text reads bottom-to-top, as on vertical signs. Konva rotates a node
// about its x/y origin, so x/y are recomputed to keep the visual centre
// exactly where it was; switching back restores the original x/y/rotation.

export function textHeight(item) {
  const lines = String(item.text || '').split(/\r?\n/).length;
  return lines * (Number(item.fontSize) || 24) * (Number(item.lineHeight) || 1.2);
}

export function isVerticalText(item) {
  return item?.type === 'text' &&
    (item.textOrientation === 'vertical' || Number(item.rotation) === -90);
}

// Axis-aligned visual box of a text item at rotation 0 or -90.
export function textVisualBox(item) {
  const w = Number(item.width) || 0, h = textHeight(item);
  if (isVerticalText(item))
    return { x: item.x, y: item.y - w, w: h, h: w };
  return { x: item.x, y: item.y, w, h };
}

// Patch that switches orientation, centre preserved. Idempotent.
export function setTextOrientation(item, orientation) {
  const w = Number(item.width) || 0, h = textHeight(item);
  if (orientation === 'vertical') {
    if (isVerticalText(item)) return {};
    const cx = item.x + w / 2, cy = item.y + h / 2;
    return { x: cx - h / 2, y: cy + w / 2, rotation: -90, textOrientation: 'vertical' };
  }
  if (!isVerticalText(item)) return { rotation: Number(item.rotation) || 0, textOrientation: 'horizontal' };
  const cx = item.x + h / 2, cy = item.y - w / 2;
  return { x: cx - w / 2, y: cy - h / 2, rotation: 0, textOrientation: 'horizontal' };
}
