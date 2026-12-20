// Board orientation (0.2.10): Hilal clarified «انا اقصد اتجاه اللوحه» —
// the board itself, not only the text. Horizontal/vertical swaps the print
// width and height (100x50 cm becomes 50x100); the logical canvas stays
// 900 wide, so element x/width/font keep their proportions and only y
// positions spread over the new canvas height. Going back restores the
// exact size and positions.
export function boardOrientation(print) {
  return Number(print?.height) > Number(print?.width) ? 'vertical' : 'horizontal';
}

export function canvasHeightFor(width, height) {
  return Math.max(300, Math.round(900 * Number(height || 100) / Number(width || 300)));
}

export function setBoardOrientation(print, items, target) {
  if (boardOrientation(print) === target) return null;
  const width = print.height, height = print.width;
  const oldH = canvasHeightFor(print.width, print.height);
  const newH = canvasHeightFor(width, height);
  const ratio = newH / oldH;
  const scaled = items.map(it => {
    const h = it.type === 'text'
      ? String(it.text || '').split(/\r?\n/).length * (Number(it.fontSize) || 24) * (Number(it.lineHeight) || 1.2)
      : Number(it.height) || 0;
    const y = Math.max(0, Math.min(newH - Math.min(h, newH), (Number(it.y) || 0) * ratio));
    return { ...it, y };
  });
  return { print: { ...print, width, height }, items: scaled, canvasHeight: newH };
}
