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

// 0.2.44, Hilal after the 0.2.43 stretch succeeded in both
// orientations: «عند تحريك العرض تتوسع الصوره مع توسع العرض ولا
// تكون مساحه في العرض الا بتصغير الصوره» — zooming enlarged the
// board to fill the whole scrollable view, so view-pan had no
// space around the board to move in; the only way to get space
// was shrinking the photo itself. The zoomed view therefore
// carries empty space AROUND the board (padding in the scroll
// content, view-only): he can pan in every direction and see
// space beyond every board edge, while the photo's stored size
// and its fill of the frame never change. At 100% there is no
// padding, so the fitted board shows exactly as before.
export function panSpace(viewWidth, viewHeight, zoom) {
  if (!(Number(zoom) > 1)) return { x: 0, y: 0 };
  return {
    x: Math.round(Math.max(0, Number(viewWidth) || 0) * 0.45),
    y: Math.round(Math.max(0, Number(viewHeight) || 0) * 0.45),
  };
}

// Scroll position that centres the board in the view when the
// zoom changes, so the space around it is reachable both ways
// instead of the board starting pinned to one corner. RTL
// containers scroll from 0 down to -maxLeft.
export function centeredPanScroll(scrollWidth, scrollHeight, clientWidth, clientHeight, rtl) {
  const maxLeft = Math.max(0, (Number(scrollWidth) || 0) - (Number(clientWidth) || 0));
  const maxTop = Math.max(0, (Number(scrollHeight) || 0) - (Number(clientHeight) || 0));
  return { left: (rtl ? -maxLeft : maxLeft) / 2 + 0, top: maxTop / 2 };
}
