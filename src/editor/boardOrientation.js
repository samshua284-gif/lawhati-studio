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

// 0.2.48, Hilal: «تعديل العمودي لا يثبت بعد التعديل الافقي
// ويعود الى الحجم الطبيعي ١٠٠٪» + «لابد من إصلاح هذا الأمر
// وفصل الطرفين» + «حتى عند الخروج من التطبيق تبقى تعديلات
// العمودي والافقي بدون تغير». Each orientation keeps its own
// frame growth (frameGrow/frameWidth) and each element's own
// size/place there. Leaving an orientation snapshots it into
// print.orientationStates (persisted with lawhati-print, so it
// survives leaving and reopening the app; the orientation he
// leaves the app in is the live items + frameGrow, also
// persisted). Returning restores that snapshot exactly instead
// of resetting to 100%. A first entry into an orientation
// behaves exactly as 0.2.47 (y spread, frame at 100%), so the
// vertical balance he confirmed («ناجح نجاح كلي») is untouched.
// Only geometry is separated: elements added or deleted in one
// orientation stay added/deleted in the other.
const GEOM_FIELDS = ['x', 'y', 'width', 'height', 'rotation', 'fontSize',
  'cropAspect', 'containFrameHeight'];
const clampGrow = v => Math.min(4, Math.max(1, Number(v) || 1));
const clampFrameWidth = v => Math.min(3600, Math.max(900, Number(v) || 900));

export function snapshotOrientation(print, items) {
  const geom = {};
  for (const it of items || []) {
    if (!it || typeof it.id !== 'string') continue;
    const g = {};
    for (const f of GEOM_FIELDS) if (Number.isFinite(Number(it[f]))) g[f] = Number(it[f]);
    g.cropOffset = it.cropOffset && Number.isFinite(Number(it.cropOffset.x))
      && Number.isFinite(Number(it.cropOffset.y))
      ? { x: Number(it.cropOffset.x), y: Number(it.cropOffset.y) } : null;
    g.frameContain = it.frameContain ? true : null;
    geom[it.id] = g;
  }
  return { frameGrow: clampGrow(print?.frameGrow),
    frameWidth: clampFrameWidth(print?.frameWidth), geom };
}

function validSnapshot(s) {
  return s && typeof s === 'object' && s.geom && typeof s.geom === 'object'
    && Number.isFinite(Number(s.frameGrow));
}

export function switchBoardOrientation(print, items, target) {
  const current = boardOrientation(print);
  if (current === target) return null;
  const states = (print.orientationStates && typeof print.orientationStates === 'object')
    ? print.orientationStates : {};
  const nextStates = { ...states, [current]: snapshotOrientation(print, items) };
  const width = print.height, height = print.width;
  const baseH = canvasHeightFor(width, height);
  const saved = validSnapshot(states[target]) ? states[target] : null;
  let nextItems, frameGrow, frameWidth;
  if (saved) {
    frameGrow = clampGrow(saved.frameGrow);
    frameWidth = clampFrameWidth(saved.frameWidth);
    nextItems = items.map(it => {
      const g = saved.geom[it.id];
      if (!g || typeof g !== 'object') return it;
      const merged = { ...it };
      for (const f of GEOM_FIELDS) if (Number.isFinite(Number(g[f]))) merged[f] = Number(g[f]);
      merged.cropOffset = g.cropOffset && Number.isFinite(Number(g.cropOffset.x))
        ? { x: Number(g.cropOffset.x), y: Number(g.cropOffset.y) } : undefined;
      merged.frameContain = g.frameContain ? true : undefined;
      if (!merged.frameContain) merged.containFrameHeight = undefined;
      return merged;
    });
  } else {
    // First entry: exactly the 0.2.47 behaviour.
    nextItems = setBoardOrientation(print, items, target).items;
    frameGrow = 1;
    frameWidth = 900;
  }
  return {
    print: { ...print, width, height, frameGrow, frameWidth,
      orientationStates: nextStates },
    items: nextItems,
    canvasHeight: Math.round(baseH * frameGrow),
    canvasWidth: frameGrow > 1 ? frameWidth : 900,
  };
}
