// Board orientation (0.2.10): Hilal clarified «انا اقصد اتجاه اللوحه» —
// the board itself, not only the text. Horizontal/vertical swaps the print
// width and height (100x50 cm becomes 50x100); the logical canvas stays
// 900 wide, so element x/width/font keep their proportions and only y
// positions spread over the new canvas height. Going back restores the
// exact size and positions.
//
// 0.2.48, Hilal: «عندما تعمل حجم او وضع لصوره في العمودي ينطبق على
// الافقي ارجو الفصل بينهم» — an image's size/position made in the
// vertical board was applying to the horizontal board. Each
// orientation now keeps its OWN saved image geometry (and its own
// grown frame): switching away stores the current orientation's
// geometry on the image, switching back restores exactly what he
// left there, and editing one orientation never touches the
// other's saved geometry. First entry to an orientation (no saved
// geometry yet) derives from the current place as before.
export function boardOrientation(print) {
  return Number(print?.height) > Number(print?.width) ? 'vertical' : 'horizontal';
}

export function canvasHeightFor(width, height) {
  return Math.max(300, Math.round(900 * Number(height || 100) / Number(width || 300)));
}

const GEOM_FIELDS = ['x', 'y', 'width', 'height', 'rotation',
  'cropOffset', 'cropAspect', 'frameContain', 'containFrameHeight'];

function snapshotGeom(item) {
  const g = {};
  for (const f of GEOM_FIELDS) g[f] = f === 'cropOffset' && item[f] ? { ...item[f] } : item[f];
  return g;
}

function restoreGeom(item, saved, fallbackY) {
  const num = (v, d) => (Number.isFinite(Number(v)) ? Number(v) : d);
  return {
    ...item,
    x: num(saved.x, item.x),
    y: num(saved.y, fallbackY),
    width: Math.max(1, num(saved.width, item.width)),
    height: Math.max(1, num(saved.height, item.height)),
    rotation: num(saved.rotation, 0),
    cropOffset: saved.cropOffset ? { ...saved.cropOffset } : undefined,
    cropAspect: saved.cropAspect > 0 ? saved.cropAspect : undefined,
    frameContain: saved.frameContain || undefined,
    containFrameHeight: saved.containFrameHeight || undefined,
  };
}

function sanitizeFrame(frame, orientation) {
  const grow = Math.min(4, Math.max(1, Number(frame?.frameGrow) || 1));
  // Both orientations extend horizontally and vertically
  // (0.2.48); each keeps its own grown frame exactly as left.
  const width = grow > 1
    ? Math.min(3600, Math.max(900, Number(frame?.frameWidth) || 900))
    : 900;
  return { frameGrow: grow, frameWidth: width };
}

export function setBoardOrientation(print, items, target) {
  const current = boardOrientation(print);
  if (current === target) return null;
  const width = print.height, height = print.width;
  const oldH = canvasHeightFor(print.width, print.height);
  const newH = canvasHeightFor(width, height);
  const ratio = newH / oldH;
  const orientFrame = {
    ...(print.orientFrame || {}),
    [current]: sanitizeFrame(print, current),
  };
  const targetFrame = sanitizeFrame(orientFrame[target], target);
  const scaled = items.map(it => {
    const h = it.type === 'text'
      ? String(it.text || '').split(/\r?\n/).length * (Number(it.fontSize) || 24) * (Number(it.lineHeight) || 1.2)
      : Number(it.height) || 0;
    const y = Math.max(0, Math.min(newH - Math.min(h, newH), (Number(it.y) || 0) * ratio));
    if (it.type !== 'image') return { ...it, y };
    const orientGeom = { ...(it.orientGeom || {}), [current]: snapshotGeom(it) };
    const saved = orientGeom[target];
    const restored = saved
      ? restoreGeom(it, saved, y)
      : { ...it, y };
    return { ...restored, orientGeom };
  });
  return {
    print: {
      ...print, width, height,
      frameGrow: targetFrame.frameGrow,
      frameWidth: targetFrame.frameWidth,
      orientFrame,
    },
    items: scaled,
    canvasHeight: Math.round(newH * targetFrame.frameGrow),
    canvasWidth: targetFrame.frameWidth,
    baseCanvasHeight: newH,
  };
}
