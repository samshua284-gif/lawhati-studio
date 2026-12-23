// 0.4.6, Hilal: «عند وضع مستطيل تتحرك الكتابه خلفه ولايمكن تحريكه
// كاملا في اي اتجاه فقط بالمقابظ تصغير وتكبير» and «الإصلاح لكل
// أوضاع الشكل» (every shape kind, both orientations, gradient or
// effects). Cause: texts always render above shapes (texts above
// images rule), so a finger on a placed shape landed on the wide
// text box above it and dragged the writing behind, while the shape
// itself only resized by its handles. Shapes now drag by their whole
// body with the same custom touch path the photo uses (Konva
// draggable never moved reliably under his finger, 0.2.22), and a
// press inside a shape that sits over the writing (added after it,
// or currently selected) drags the shape — the text behind stays
// exactly where it is. Template shapes under the texts keep yielding
// to the writing unless the press lands on the shape itself, and a
// board-cover frame shape never steals a text drag.

const CENTERED = new Set(['ellipse', 'triangle', 'star']);

// Board-space box a shape occupies. Rectangle/line/arrow store x/y as
// the top-left corner; ellipse/triangle/star nodes are centre-origin
// in Konva, so their stored x/y is the centre.
export function shapeBox(item) {
  const w = Math.max(1, Number(item.width) || 1);
  const h = Math.max(1, Number(item.height) || 1);
  if (CENTERED.has(item.shapeKind)) return { x: item.x - w / 2, y: item.y - h / 2, width: w, height: h };
  return { x: item.x, y: item.y, width: w, height: h };
}

export function pointInShape(item, point, pad = 0) {
  if (!item || !point) return false;
  // Thin shapes (line/arrow, height can be 1) need a finger-sized band.
  const padX = typeof pad === 'object' ? (Number(pad.x) || 0) : pad;
  const padY = typeof pad === 'object' ? (Number(pad.y) || 0) : pad;
  const bandX = (item.shapeKind === 'line' || item.shapeKind === 'arrow') ? Math.max(padX, 22) : padX;
  const bandY = (item.shapeKind === 'line' || item.shapeKind === 'arrow') ? Math.max(padY, 22) : padY;
  const box = shapeBox(item);
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  let dx = point.x - cx, dy = point.y - cy;
  const rot = ((Number(item.rotation) || 0) * Math.PI) / 180;
  if (rot) {
    const cos = Math.cos(-rot), sin = Math.sin(-rot);
    const rx = dx * cos - dy * sin, ry = dx * sin + dy * cos;
    dx = rx; dy = ry;
  }
  return Math.abs(dx) <= box.width / 2 + bandX && Math.abs(dy) <= box.height / 2 + bandY;
}

export function isBoardCoverShape(item, canvasWidth, canvasHeight) {
  return item && item.type === 'shape'
    && (Number(item.width) || 0) >= canvasWidth * 0.8
    && (Number(item.height) || 0) >= canvasHeight * 0.8;
}

// 0.7.33, Hilal: «جيد نجح ، لكن هذا العنصر الصغير لايتحرك الا بعد
// تكبيره» — the small white dot over the board-cover band only
// moved after he enlarged it: a finger missing the tiny ellipse
// by a few px landed on the cover beneath and panned the project
// (0.7.32) instead of moving the dot. A small/thin shape therefore
// gets a finger-sized invisible hit area (48 screen px each way,
// the standard touch target) around its real body — visual size
// and his measurements never change, only the press is caught.
// Large shapes get no pad, so writing/band/project drags are as
// before.
export const SMALL_SHAPE_TOUCH_PX = 48;
export function smallShapeHitPad(item, displayScale) {
  const ds = Number(displayScale) > 0 ? Number(displayScale) : 1;
  const box = shapeBox(item);
  return {
    x: Math.max(0, (SMALL_SHAPE_TOUCH_PX / ds - box.width) / 2),
    y: Math.max(0, (SMALL_SHAPE_TOUCH_PX / ds - box.height) / 2),
  };
}

// Which shape, if any, a press at `point` should drag. `targetId` is
// the item Konva actually hit (often a text above the shape).
export function pickShapeDragTarget(items, point, opts = {}) {
  const { selectedId = null, targetId = null, canvasWidth = 900, canvasHeight = 500, displayScale = 1, isFrozen = () => false } = opts;
  const targetIndex = items.findIndex(it => it && it.id === targetId);
  let best = null;
  items.forEach((it, index) => {
    if (!it || it.type !== 'shape' || it.hidden || it.locked || isFrozen(it)) return;
    // 0.7.46: a thin line's finger band is a padded hit, never an
    // exact body hit — pressing the top band itself must drag the
    // band, not a rule line whose invisible pad overlaps it.
    const exact = pointInShape(it, point)
      && !((it.shapeKind === 'line' || it.shapeKind === 'arrow')
        && Math.abs(point.y - (shapeBox(it).y + shapeBox(it).height / 2)) > 3);
    const pad = smallShapeHitPad(it, displayScale);
    if (!exact && !pointInShape(it, point, pad)) return;
    const onShapeItself = targetId === it.id;
    const overWriting = targetIndex >= 0 && index > targetIndex;
    const selected = selectedId === it.id;
    if (!onShapeItself && !overWriting && !selected) return;
    // 0.7.32, Hilal's video: «عند تحريك العرض تتحرك صورة المشروع
    // اريد تتحرك ايضا عند ضغط تحريك عنصر» — a board-cover shape
    // (the gradient band extended over the whole board) cannot move
    // as an element, it is clamped to the board it covers, so in
    // «تحريك العنصر» his drag on the project surface did nothing
    // while «تحريك العرض» moved the whole project. A board-cover
    // shape therefore never drags as an element body and never
    // steals the writing; DesignCanvas pans the project instead
    // (boardCoverPanTarget below), tap still selects it and its
    // handles still resize it.
    if (isBoardCoverShape(it, canvasWidth, canvasHeight)) return;
    // Exact body hits keep the old topmost rule; a padded-only hit
    // (finger just missed the small element) loses to any exact
    // hit and, among padded small elements, the nearest centre
    // wins — never a farther dot stealing the press.
    const box = shapeBox(it);
    const dist = Math.hypot(point.x - (box.x + box.width / 2), point.y - (box.y + box.height / 2));
    const cand = { item: it, index, exact, dist };
    if (!best || (cand.exact && !best.exact)
      || (cand.exact === best.exact && (cand.exact ? index > best.index : dist < best.dist))) best = cand;
  });
  return best ? best.item : null;
}

// Whole-body drag: finger travel in screen px -> board units, clamped
// so the shape stays inside the board in every direction. Only x/y
// change; size, rotation, gradient and effects are untouched.
export function dragShapePosition(start, current, orig, item, canvasWidth, canvasHeight, displayScale) {
  const s = Number(displayScale) > 0 ? Number(displayScale) : 1;
  const box = shapeBox(item);
  const minX = orig.x - box.x, minY = orig.y - box.y;
  const maxX = minX + Math.max(0, canvasWidth - box.width);
  const maxY = minY + Math.max(0, canvasHeight - box.height);
  return {
    x: Math.max(minX, Math.min(maxX, orig.x + (current.x - start.x) / s)),
    y: Math.max(minY, Math.min(maxY, orig.y + (current.y - start.y) / s)),
  };
}

// 0.7.32: which board-cover shape, if any, turns a press in
// «تحريك العنصر» into a project pan exactly like «تحريك العرض»
// (Hilal's video above). Only a press landing on the cover shape
// itself — or inside its handles box (Transformer back) while it
// is selected — pans; a press on writing, a photo or any smaller
// element above it keeps moving that element, and a band that
// does not cover the board still drags as an element (his band
// measurement stays his). Locked cover still pans (tap selects
// it for unlocking); frozen/hidden cover is tap-through already.
export function boardCoverPanTarget(items, opts = {}) {
  const { selectedId = null, targetId = null, targetKind = null,
    canvasWidth = 900, canvasHeight = 500, isFrozen = () => false } = opts;
  const wanted = targetKind === 'back' ? selectedId : targetId;
  if (!wanted) return null;
  const it = (items || []).find(x => x && x.id === wanted);
  if (!it || it.type !== 'shape' || it.hidden || isFrozen(it)) return null;
  return isBoardCoverShape(it, canvasWidth, canvasHeight) ? it : null;
}
