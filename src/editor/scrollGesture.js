// 0.6.0, Hilal's video: «عندما اريد النزول للاسفل تتحرك
// الكلمات» — he swiped vertically over the words to scroll the
// page down and the words moved instead (the shape was selected,
// the words were not). The canvas has touch-action:none, so the
// browser never scrolls from over the board; every press used to
// become an element drag.
//
// The separation, one rule for words/image/signature/shape:
// - A vertical-dominant swipe starting on an UNSELECTED element
//   is a page scroll: the page moves, the element does not, and
//   the selection does not change.
// - A tap selects the element; once selected (handles shown),
//   pressing inside its box and dragging moves it in EVERY
//   direction, vertical included (0.5.8/0.5.9 preserved).
// - A horizontal or diagonal drag on an unselected element
//   still selects and moves it in the same gesture (0.5.8).
// - Mouse drags are always element drags (no page-scroll swipe
//   with a mouse; the wheel scrolls the page).

export const GESTURE_THRESHOLD_PX = 10;
export const VERTICAL_DOMINANCE = 1.8;

export function classifyPressGesture({ dx = 0, dy = 0, wasSelected = false, isTouch = true } = {}) {
  if (!isTouch || wasSelected) return 'drag';
  const ax = Math.abs(dx), ay = Math.abs(dy);
  if (Math.max(ax, ay) < GESTURE_THRESHOLD_PX) return 'pending';
  if (ay >= VERTICAL_DOMINANCE * ax) return 'scroll';
  return 'drag';
}

// Finger travel -> page scroll position. Finger up (dy<0) scrolls
// the page down (scrollY grows), finger down reveals the top.
export function pageScrollTop(startScrollY, dy) {
  return Math.max(0, (Number(startScrollY) || 0) - (Number(dy) || 0));
}

// Stateful gate for one press. move(point, nowMs) returns
// 'pending' | 'scroll' | 'drag' (sticky once decided); the caller
// applies pageScrollTop for 'scroll' and its element drag for
// 'drag'. end() reports the final kind and the finger's vertical
// velocity (px/ms, signed like dy) for scroll momentum.
export function createPressGate({ wasSelected = false, isTouch = true, start, startScrollY = 0 } = {}) {
  let kind = (!isTouch || wasSelected) ? 'drag' : 'pending';
  const samples = [{ y: start.y, t: 0 }];
  return {
    get kind() { return kind; },
    move(point, nowMs = 0) {
      samples.push({ y: point.y, t: nowMs });
      while (samples.length > 2 && nowMs - samples[0].t > 120) samples.shift();
      if (kind === 'pending') {
        kind = classifyPressGesture({ dx: point.x - start.x, dy: point.y - start.y, wasSelected, isTouch });
      }
      return kind;
    },
    scrollTop(point) { return pageScrollTop(startScrollY, point.y - start.y); },
    end(nowMs = 0) {
      const first = samples[0], last = samples[samples.length - 1];
      const dt = Math.max(1, (last.t || nowMs) - first.t);
      const velocityY = samples.length > 1 ? (last.y - first.y) / dt : 0;
      return { kind, velocityY };
    },
  };
}

// Momentum after a scroll flick: extra page travel decays from
// the release velocity; a slow release adds nothing.
export function scrollMomentumTravel(velocityY) {
  const v = Number(velocityY) || 0;
  if (Math.abs(v) < 0.25) return 0;
  // ~180ms of decaying travel, capped so a hard flick cannot
  // throw the page thousands of px past the editor.
  return Math.max(-900, Math.min(900, -v * 180));
}
