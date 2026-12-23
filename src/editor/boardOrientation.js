// Board orientation (0.2.10): Hilal clarified «انا اقصد اتجاه اللوحه» —
// the board itself, not only the text. Horizontal/vertical swaps the print
// width and height (100x50 cm becomes 50x100); the logical canvas stays
// 900 wide, so element x/width/font keep their proportions and only y
// positions spread over the new canvas height. Going back restores the
// exact size and positions.
export function boardOrientation(print) {
  const w = Number(print?.width), h = Number(print?.height);
  // 0.7.3, Hilal: «عند التبديل الى عمودي المربع الذهبي لايتغير» —
  // fabric is square (100x100), so height>width could never say
  // vertical and swapping equal sides changed nothing. A square
  // board keeps the orientation he chose explicitly.
  if (w > 0 && w === h && (print?.orientation === 'vertical'
      || print?.orientation === 'horizontal')) return print.orientation;
  return h > w ? 'vertical' : 'horizontal';
}

const round1 = n => Math.round(n * 10) / 10;

// Target print size for an orientation switch. Non-square boards
// swap sides as before. A square board cannot swap into a new
// shape, so vertical keeps the height and narrows the width to
// 2:3 (100x100 -> 66.7x100: the golden frame visibly turns
// portrait); the saved snapshot of the square side restores
// 100x100 exactly on the way back, and the saved portrait size
// is reused on the next entry — fully reversible.
export function orientationTargetSize(print, target, saved) {
  const curW = Number(print?.width), curH = Number(print?.height);
  const savedW = Number(saved?.width), savedH = Number(saved?.height);
  if (savedW > 0 && savedH > 0) {
    if (savedW === curH && savedH === curW) return { width: savedW, height: savedH };
    if (savedW === savedH
        && ((target === 'horizontal' && curH === savedH && curW === round1(savedW * 2 / 3))
          || (target === 'vertical' && curW === savedW && curH === round1(savedH * 2 / 3))))
      return { width: savedW, height: savedH };
    if (curW === curH
        && ((target === 'vertical' && savedW === round1(curW * 2 / 3) && savedH === curH)
          || (target === 'horizontal' && savedH === round1(curH * 2 / 3) && savedW === curW)))
      return { width: savedW, height: savedH };
  }
  if (curW > 0 && curW === curH) {
    return target === 'vertical'
      ? { width: round1(curH * 2 / 3), height: curH }
      : { width: curW, height: round1(curW * 2 / 3) };
  }
  return { width: curH, height: curW };
}

export function canvasHeightFor(width, height) {
  return Math.max(300, Math.round(900 * Number(height || 100) / Number(width || 300)));
}

// Estimated rendered text height, including wrapping: Arabic glyphs
// ~0.52em, Latin/digits ~0.55em, spaces/punctuation ~0.3em. Used only
// for overlap detection, so a slight overestimate is the safe side.
export function estimatedTextLines(item) {
  const font = Number(item.fontSize) || 24;
  const width = Math.max(40, Number(item.width) || 40);
  return String(item.text || '').split(/\r?\n/).reduce((sum, line) => {
    let em = 0;
    for (const ch of line) {
      if (ch === ' ' || '·.,:;|/\\-()'.includes(ch)) em += 0.3;
      else if (/[\u0600-\u06FF]/.test(ch)) em += 0.52;
      else em += 0.55;
    }
    return sum + Math.max(1, Math.ceil(em * font / width));
  }, 0);
}
export function itemBoxHeight(item) {
  return item.type === 'text'
    ? estimatedTextLines(item) * (Number(item.fontSize) || 24) * (Number(item.lineHeight) || 1.2)
    : Number(item.height) || 0;
}
function textOverlaps(items) {
  const texts = items.filter(it => it.type === 'text' && !it.hidden);
  for (let i = 0; i < texts.length; i++) for (let j = i + 1; j < texts.length; j++) {
    const a = texts[i], b = texts[j];
    const xOverlap = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
    const yOverlap = Math.min(a.y + itemBoxHeight(a), b.y + itemBoxHeight(b)) - Math.max(a.y, b.y);
    if (xOverlap > 2 && yOverlap > 2) return true;
  }
  return false;
}
// Push overlapping texts apart vertically; if that runs past the
// board, scale fonts/heights (and image widths, keeping aspect)
// down until the whole layout fits. Shapes/images behind text are
// intentional and untouched in x/width (images scale about centre).
export function deoverlapTexts(items, canvasHeight) {
  if (!textOverlaps(items)) return items;
  let next = items.map(it => ({ ...it }));
  for (let pass = 0; pass < 3; pass++) {
    const placed = [];
    const order = next.filter(it => it.type === 'text' && !it.hidden)
      .sort((a, b) => a.y - b.y);
    for (const t of order) {
      for (const p of placed) {
        const xOverlap = Math.min(t.x + t.width, p.x + p.width) - Math.max(t.x, p.x);
        if (xOverlap > 2 && t.y < p.y + itemBoxHeight(p) + 4
            && t.y + itemBoxHeight(t) > p.y) t.y = p.y + itemBoxHeight(p) + 4;
      }
      placed.push(t);
    }
    const bottom = Math.max(...next.map(it => (Number(it.y) || 0) + itemBoxHeight(it)), 0);
    if (bottom <= canvasHeight) break;
    const s = canvasHeight * 0.98 / bottom;
    next = next.map(it => scaleItem(it, s, 0));
  }
  return next;
}
function scaleItem(it, s, yOffset, yBase = 0) {
  const next = { ...it, y: yOffset + ((Number(it.y) || 0) - yBase) * s };
  if (it.type === 'text') next.fontSize = Math.max(8, (Number(it.fontSize) || 24) * s);
  if (it.type === 'image') {
    const w = (Number(it.width) || 0) * s;
    next.x = (Number(it.x) || 0) + ((Number(it.width) || 0) - w) / 2;
    next.width = w; next.height = (Number(it.height) || 0) * s;
  }
  if (it.type === 'shape') {
    next.height = Math.max(1, (Number(it.height) || 0) * s);
    if (Number(it.strokeWidth) > 0) next.strokeWidth = Math.max(1, it.strokeWidth * s);
    if (Number(it.radius) > 0) next.radius = it.radius * s;
  }
  return next;
}

export function setBoardOrientation(print, items, target) {
  if (boardOrientation(print) === target) return null;
  const { width, height } = orientationTargetSize(print, target);
  const oldH = canvasHeightFor(print.width, print.height);
  const newH = canvasHeightFor(width, height);
  const ratio = newH / oldH;
  // Legacy layout: y spread/compressed, sizes unchanged. Kept exact
  // when it neither overlaps texts nor runs off the board (the
  // confirmed sign behaviour).
  const legacy = items.map(it => {
    const h = itemBoxHeight(it);
    const y = Math.max(0, Math.min(newH - Math.min(h, newH), (Number(it.y) || 0) * ratio));
    // 0.7.54, Hilal «فراغ ابيض تحت» vertical: a shape covering
    // the board (his extended gradient/background) kept its old
    // height while y spread, leaving white below. Board-cover
    // shapes scale height with the board; other shapes keep
    // his exact measurement.
    const cover = it.type === 'shape'
      && (Number(it.width) || 0) >= 720
      && (Number(it.height) || 0) >= oldH * 0.8;
    if (cover && (Number(it.y) || 0) <= 2
        && (Number(it.height) || 0) >= oldH * 0.9) {
      return { ...it, y: 0, height: newH };
    }
    return cover
      ? { ...it, y: Math.max(0, (Number(it.y) || 0) * ratio),
          height: Math.max(1, Math.round((Number(it.height) || 0) * ratio)) }
      : { ...it, y };
  });
  const legacyFits = !textOverlaps(legacy)
    && legacy.every(it => it.y + itemBoxHeight(it) <= newH + 1);
  if (ratio >= 1 || legacyFits) {
    return { print: { ...print, width, height, orientation: target },
      items: deoverlapTexts(legacy, newH), canvasHeight: newH };
  }
  // 0.2.95, Hilal: «الاتجاه الافقي اسم الشركه فوق العنوان» — on a
  // shorter board the legacy y-compression halved the gaps while
  // fonts stayed full size, so the company name sat on the address
  // line. Re-layout proportionally instead: scale fonts, heights
  // and gaps together so the whole design fits the new board
  // height, centred, x/width (and image aspect) preserved.
  const top = Math.min(...items.map(it => Number(it.y) || 0), 0);
  const bottom = Math.max(...items.map(it => (Number(it.y) || 0) + itemBoxHeight(it)), 0);
  const bboxH = Math.max(1, bottom - top);
  const s = Math.min(1, newH * 0.96 / bboxH);
  const yOffset = (newH - bboxH * s) / 2;
  const fitted = items.map(it => {
    const scaled = scaleItem(it, s, yOffset, top);
    // 0.7.54: a whole-board cover stays whole-board on the
    // turned board (the 96% fit left white below at 100%).
    const cover = it.type === 'shape' && (Number(it.width) || 0) >= 720
      && (Number(it.y) || 0) <= 2 && (Number(it.height) || 0) >= oldH * 0.9;
    return cover ? { ...scaled, y: 0, height: newH } : scaled;
  });
  return { print: { ...print, width, height, orientation: target },
    items: deoverlapTexts(fitted, newH), canvasHeight: newH };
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
    frameWidth: clampFrameWidth(print?.frameWidth),
    width: Number(print?.width) || undefined,
    height: Number(print?.height) || undefined, geom };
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
  const saved = validSnapshot(states[target]) ? states[target] : null;
  const { width, height } = orientationTargetSize(print, target, saved);
  const baseH = canvasHeightFor(width, height);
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
    print: { ...print, width, height, orientation: target, frameGrow, frameWidth,
      orientationStates: nextStates },
    // A snapshot saved before 0.2.95 may restore the overlapped
    // horizontal layout; de-overlap it, exact otherwise.
    items: deoverlapTexts(nextItems, Math.round(baseH * frameGrow)),
    canvasHeight: Math.round(baseH * frameGrow),
    canvasWidth: frameGrow > 1 ? frameWidth : 900,
  };
}
