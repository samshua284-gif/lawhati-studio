// 0.5.7, Hilal: «مربع المقابض احيانا يعلق على عنصر ولا يتحرر
// لباقي العناصر الا عند تحريك العرض» — the handles box sometimes
// sticks to one element and will not release to the others except
// by moving the view. Cause: the Konva Transformer 'back' rect
// covers the whole selected box on the top layer, so a press on
// another element under/overlapping that box hit the back rect
// and dragged (or held) the old selection; the tapped element
// never received the press. Empty taps in element-move mode also
// kept the selection (0.2.49), so there was no release at all.
// Rule now: a press that lands on a different element transfers
// selection/handles to it immediately, an empty tap deselects,
// a press on a handle anchor keeps the selection (resize/rotate),
// and view-pan mode never transfers. Pure logic for tests.
import { shapeBox, isBoardCoverShape } from './shapeDrag.js';

export function elementBox(item) {
  if (!item) return null;
  if (item.type === 'shape') return shapeBox(item);
  const w = Math.max(1, Number(item.width) || 1);
  const h = item.type === 'text'
    ? Math.max(1, String(item.text || '').split(/\r?\n/).length
      * (Number(item.fontSize) || 24) * (Number(item.lineHeight) || 1.2))
    : Math.max(1, Number(item.height) || 1);
  return { x: Number(item.x) || 0, y: Number(item.y) || 0, width: w, height: h };
}

export function pointInElement(item, point) {
  if (!item || !point) return false;
  const box = elementBox(item);
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  let dx = point.x - cx, dy = point.y - cy;
  // Text rotates about its x/y origin in Konva, others about centre;
  // for hit purposes rotate the point about the box centre either way.
  const rot = ((Number(item.rotation) || 0) * Math.PI) / 180;
  if (rot) {
    const cos = Math.cos(-rot), sin = Math.sin(-rot);
    const rx = dx * cos - dy * sin, ry = dx * sin + dy * cos;
    dx = rx; dy = ry;
  }
  return Math.abs(dx) <= box.width / 2 && Math.abs(dy) <= box.height / 2;
}

// Topmost element at a board point, in render order (later items
// on top). Frozen elements are tap-through (skipped, as in the
// editor); a board-cover frame shape never steals a press meant
// for an element inside it.
export function pickElementAtPoint(items, point, opts = {}) {
  const { canvasWidth = 900, canvasHeight = 500, isFrozen = () => false } = opts;
  let cover = null;
  for (let i = (items || []).length - 1; i >= 0; i--) {
    const it = items[i];
    if (!it || it.hidden || isFrozen(it)) continue;
    if (!pointInElement(it, point)) continue;
    if (isBoardCoverShape(it, canvasWidth, canvasHeight)) { cover = cover || it; continue; }
    return it;
  }
  return cover;
}

// What a stage press does to the selection.
// targetKind: 'anchor' (transformer handle), 'back' (transformer
// back rect over the selected box), 'element', 'empty'.
export function resolveStagePress({ items, point, selectedId, panMode = false,
  targetKind = 'empty', canvasWidth = 900, canvasHeight = 500,
  isFrozen = () => false } = {}) {
  if (panMode) return { action: 'pan', selectedId };
  if (targetKind === 'anchor') return { action: 'keep', selectedId };
  const pick = pickElementAtPoint(items, point, { canvasWidth, canvasHeight, isFrozen });
  if (pick && pick.id !== selectedId) return { action: 'transfer', selectedId: pick.id };
  if (pick) return { action: 'keep', selectedId };
  return { action: 'deselect', selectedId: null };
}
