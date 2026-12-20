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

// 0.2.47, Hilal on 0.2.46: «جميل لكن هل يمكن تمديد الاطار افقيا
// ليملا بعض المساحه من اليمين واليسار مع بقاء مساحه قليله فارغه
// من الاتجاهين» — the golden frame also extends HORIZONTALLY as
// the view percentage rises. On his vertical board the frame is
// narrow and centred with wide empty sides, so it widens toward
// the screen edges leaving only a small empty margin (12px) on
// each side, reached at 150%; the extra side area inside it is
// real workspace for more images, like the extra height of
// 0.2.46. The stage scale never changes, so the first photo's
// screen size is unchanged.
//
// 0.2.48, Hilal on 0.2.47: «الوضع العمودي ناجح نجاح كلي وارجو
// فصل تعديل الصور فيه عن الافقي، والافقي لايزال يخرج الصوره
// خارج الاطار», then «عندما تعمل حجم او وضع لصوره في العمودي
// ينطبق على الافقي ارجو الفصل بينهم», then «اجعلي تمدد إطار
// المحرر في الافقي أفقي وعمودي كالعمودي الان». So: each
// orientation keeps its own saved image size/position and grown
// frame (boardOrientation.js), AND the horizontal editor frame
// extends horizontally and vertically exactly as the vertical
// one does now — width by the percentage (past the screen edges
// where it already fills them, view-pan reveals the side area),
// height by the percentage. The photo and its handles are
// clamped inside the grown frame in both orientations, and
// element-move auto-pans the view so the selected photo is
// brought on screen instead of reading as outside the frame.
export function isVerticalBoard(baseCanvasHeight) {
  return Number(baseCanvasHeight) > 900;
}
export function grownCanvasWidth(containerWidth, scale, frameGrow, baseCanvasHeight) {
  const g = Math.min(4, Math.max(1, Number(frameGrow) || 1));
  if (g <= 1) return 900;
  const s = Number(scale) > 0 ? Number(scale) : 1;
  const baseDisplay = 900 * s;
  const target = Math.max(200, Number(containerWidth) || 900) - 24;
  let display;
  if (target > baseDisplay) {
    const f = Math.min(1, (g - 1) / 0.5);
    display = baseDisplay + (target - baseDisplay) * f;
  } else {
    display = baseDisplay * g;
  }
  return Math.min(3600, Math.round(display / s));
}
