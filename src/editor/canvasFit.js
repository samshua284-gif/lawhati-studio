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
