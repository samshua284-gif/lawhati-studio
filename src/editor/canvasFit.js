// Board preview fit (0.2.11): Hilal field-tested the vertical board
// (300x100 cm swapped to 100x300) and reported «العمودي طويل جدا مقارنه
// بالافقي» — the preview was scaled to the screen width only, so the
// vertical board stretched ~990px tall on his phone with the text lost
// in the middle. Fit the whole board inside the preview frame in both
// directions: scale by whichever of width/height is tighter, so a
// vertical board shows complete, narrower and centred, and a horizontal
// board keeps its comfortable width. Logical canvas stays 900 wide.
export function fitCanvas(availWidth, availHeight, canvasHeight) {
  const w = Math.max(200, Number(availWidth) || 900);
  const h = Math.max(200, Number(availHeight) || 520);
  const ch = Math.max(1, Number(canvasHeight) || 300);
  const scale = Math.min(w / 900, h / ch);
  return { scale, width: Math.round(900 * scale), height: Math.round(ch * scale) };
}

// 0.2.45, Hilal's choice after 0.2.44 failed on his phone
// («نفس السابق يزيد حجم الصورة مع زيادة تحريك العرض ولا تزيد
// مساحة إطار المحرر»): «يكبر إطار المحرر على الشاشة والصورة
// بحجمها» — increasing the view (+/%) grows the editor frame
// container itself on screen, while the photo's screen size
// stays exactly as at 100% and changes only by its handles.
// So the view percentage multiplies the container height,
// never the stage scale. At 100% the container is the fitted
// board height, exactly as before.
export function editorFrameHeight(boardDisplayHeight, zoom) {
  const h = Math.max(1, Number(boardDisplayHeight) || 1);
  const z = Math.max(1, Number(zoom) || 1);
  return Math.round(h * z);
}

// 0.2.46, Hilal: «أنا أريد إطار الصورة يكبر» and «لا أستطيع وضع
// صور في الإطار المتقطع» — the view percentage's work moves to
// the photo frame itself: the golden frame (the board) grows by
// the percentage and the extra area inside it is real workspace
// for more images, kept at 100% and in export/print. The first
// photo keeps its size; only its handles change it.
export function grownCanvasHeight(baseCanvasHeight, frameGrow) {
  const h = Math.max(1, Number(baseCanvasHeight) || 1);
  const g = Math.min(4, Math.max(1, Number(frameGrow) || 1));
  return Math.round(h * g);
}
