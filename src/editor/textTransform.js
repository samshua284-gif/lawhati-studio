// 0.2.82, Hilal's video: dragging the text handles made
// «محل مجوهرات تجاري» jump between levels — one line, then huge
// multi-line, then a narrow column, then stretched — «لا أدري
// التدرج عادي او به خطأ». The mechanism: the Transformer had
// keepRatio off and the text end-handler multiplied width by
// scaleX and fontSize by scaleY independently, only on release,
// so a corner drag changed box and font by different amounts and
// the text rewrapped abruptly. The slider (0.2.80) was never the
// defect he saw.
//
// Now, live during the drag, from the drag-start state:
// - corner handles scale width and fontSize together by one
//   uniform factor (Transformer keepRatio for text), so small
//   drags reach every intermediate size and lines never rewrap
//   from a width/font mismatch;
// - side handles (middle-left/right) change box width only —
//   rewrap at the same fontSize;
// - top/bottom handles change line spacing only — no glyph
//   stretching, fontSize and width untouched;
// - the rotater changes rotation only.
// fontSize stays a float during the drag so tiny steps never
// stall on rounding; it is clamped to the same 8-300 range as
// the slider/steppers, so handle and slider always agree.
import { TEXT_SIZE_MIN, TEXT_SIZE_MAX } from './textSize.js';

export const TEXT_MIN_WIDTH = 50;
export const LINE_HEIGHT_MIN = 0.8;
export const LINE_HEIGHT_MAX = 2.5;

const CORNERS = ['top-left', 'top-right', 'bottom-left', 'bottom-right'];

export function textAnchorKind(anchor) {
  if (CORNERS.includes(anchor)) return 'corner';
  if (anchor === 'middle-left' || anchor === 'middle-right') return 'side-x';
  if (anchor === 'top-center' || anchor === 'bottom-center') return 'side-y';
  if (anchor === 'rotater') return 'rotater';
  return null;
}

export function startTextTransform(item) {
  return {
    id: item.id,
    width: Math.max(TEXT_MIN_WIDTH, Number(item.width) || 340),
    fontSize: Math.min(TEXT_SIZE_MAX, Math.max(TEXT_SIZE_MIN, Number(item.fontSize) || 42)),
    lineHeight: Math.min(LINE_HEIGHT_MAX, Math.max(LINE_HEIGHT_MIN, Number(item.lineHeight) || 1.2)),
  };
}

// One live transform step. `state` is the running drag state
// (mutated and returned); scaleX/scaleY are this step's node
// scale, reset to 1 by the caller after applying, so steps
// accumulate gradually instead of snapping on release.
export function stepTextTransform(state, anchor, scaleX, scaleY) {
  const kind = textAnchorKind(anchor);
  const sx = Math.abs(Number(scaleX)) || 1;
  const sy = Math.abs(Number(scaleY)) || 1;
  if (kind === 'corner') {
    const s = (sx + sy) / 2;
    const fontSize = Math.min(TEXT_SIZE_MAX, Math.max(TEXT_SIZE_MIN, state.fontSize * s));
    const ratio = fontSize / state.fontSize;
    state.fontSize = fontSize;
    state.width = Math.max(TEXT_MIN_WIDTH, state.width * ratio);
  } else if (kind === 'side-x') {
    state.width = Math.max(TEXT_MIN_WIDTH, state.width * sx);
  } else if (kind === 'side-y') {
    state.lineHeight = Math.min(LINE_HEIGHT_MAX, Math.max(LINE_HEIGHT_MIN, state.lineHeight * sy));
  }
  return state;
}

// Committed patch on release: integer fontSize in the slider's
// range (no snap — it is the size the drag already showed),
// width/lineHeight rounded only enough to store cleanly.
export function finishTextTransform(state, node) {
  return {
    x: node.x,
    y: node.y,
    width: Math.round(state.width * 10) / 10,
    fontSize: Math.min(TEXT_SIZE_MAX, Math.max(TEXT_SIZE_MIN, Math.round(state.fontSize))),
    lineHeight: Math.round(state.lineHeight * 100) / 100,
    rotation: node.rotation,
  };
}
