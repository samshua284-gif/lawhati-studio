// 0.2.84, Hilal after 0.2.82: «لايعمل بشكل الصحيح في توسيع
// التدرج وايضا المقابض غير مستقره». Field outranks host: the
// 0.2.82 math passed, but on the phone the handles were still
// unstable. Measured with the real Konva Transformer under
// touch (scripts/test-text-transform.mjs):
// - 0.2.82 mutated width/fontSize/lineHeight live on every
//   transform step and reset the node scale to 1. Any React
//   re-render mid-drag (notice timer, autosave, online state)
//   reapplies the stored width/fontSize props and snaps the
//   node back to its drag-start size while the Transformer box
//   stays grown — the anchors jump under the finger. At the
//   line-height clamp the mutated text height also stopped
//   matching the box, detaching the bottom anchor by ~22
//   screen px in the measured drag.
// - keepRatio constrained a corner anchor to the box diagonal.
//   His text box is wide and short (340x~50), so the diagonal
//   is shallow and a natural diagonal finger drag left the
//   anchor up to ~34 screen px from the finger.
// - The generic boundBoxFunc clamped the text box with the
//   image frame fit, fighting the finger near frame edges.
//
// Now (alternative A, measured against live mutation and
// quantised live steps): during the drag Konva scales the
// node only — no width/fontSize mutation, so re-renders cannot
// snap it and the anchors track the finger through Konva's
// own transform. A text-specific bound box drives a corner
// drag from the box's long axis (width for his wide text),
// clamps fontSize to the slider's 8-300 and line spacing to
// its range at the box level, so the anchor itself stops at
// every limit instead of detaching. On release the total
// scale commits once: corner and top/bottom = fontSize+width
// together (0.2.88, see boundTextBox), side = width only,
// rotater = rotation only. Preview and commit sizes match
// within rounding, so there is no release jump.
import { TEXT_SIZE_MIN, TEXT_SIZE_MAX } from './textSize.js';

// 0.2.85, Hilal: «ماهذه المقابض المريبه ولاتعمل» — at 275% the
// text anchors were huge black squares covering the text.
// Konva Transformer anchors are drawn in SCREEN px (its
// getAbsoluteTransform ignores the stage scale), so 0.2.84's
// anchorSize 7/scale divided by the board fit scale (~0.38
// horizontal, ~0.19 vertical) and produced 18-24px black
// squares, overlapping on a small text box. Anchor size is
// therefore a constant screen size at every zoom/board scale:
// small light gold-outlined squares, with a generous invisible
// hit band (hitStrokeWidth) so the finger target stays large
// without giant visuals.
export const TEXT_ANCHOR_SIZE = 11; // 0.5.2: smaller handles, hit band stays 30
export const TEXT_ANCHOR_HIT = 30;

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

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// Drag-start state. `box` is the Transformer box in absolute
// (screen) coordinates: {x, y, width, height, rotation} with
// rotation in radians, exactly as Konva's boundBoxFunc sees
// it. Captured once; every bound/commit decision is made
// against this fixed start, never accumulated step by step,
// so jitter cannot compound.
// 0.3.4, Hilal: «عند ارجاعها ٢٥ ترجع طبيعي ولكن حجم الخط يتغير
// تلقائيا» — a leftover Konva node scale (from an interrupted
// drag) was folded into fontSize at the next transform commit,
// so the size changed by itself. The drag-start node scale is
// captured and commit uses only the ratio the finger actually
// moved; a leftover scale alone never changes the font.
export function startTextTransform(item, box, scale, nodeScale) {
  const s = Number(scale) > 0 ? Number(scale) : 1;
  const width = Math.max(TEXT_MIN_WIDTH, Number(item.width) || 340);
  const fontSize = clamp(Number(item.fontSize) || 42, TEXT_SIZE_MIN, TEXT_SIZE_MAX);
  const lineHeight = clamp(Number(item.lineHeight) || 1.2, LINE_HEIGHT_MIN, LINE_HEIGHT_MAX);
  const rotation = (Number(item.rotation) || 0) * Math.PI / 180;
  return {
    id: item.id,
    width,
    fontSize,
    lineHeight,
    anchor: null,
    startScaleX: Math.abs(Number(nodeScale?.x)) || 1,
    startScaleY: Math.abs(Number(nodeScale?.y)) || 1,
    box: box && box.width > 0 && box.height > 0
      ? { x: box.x, y: box.y, width: Math.abs(box.width), height: Math.abs(box.height), rotation: box.rotation || 0 }
      : {
          x: (Number(item.x) || 0) * s,
          y: (Number(item.y) || 0) * s,
          width: width * s,
          // 0.3.2: multi-line text (food-menu lines) box height is
          // every written line, not one — a one-line height made
          // vertical/corner scaling inflate the font (menu 298).
          height: Math.max(1, fontSize * lineHeight
            * Math.max(1, String(item.text || '').split(/\r?\n/).length)) * s,
          rotation,
        },
  };
}

function rotatePoint(x, y, rotation) {
  const cos = Math.cos(rotation || 0);
  const sin = Math.sin(rotation || 0);
  return { x: x * cos - y * sin, y: x * sin + y * cos };
}

function boxCorners(x, y, width, height, rotation) {
  return [[0, 0], [width, 0], [0, height], [width, height]]
    .map(([lx, ly]) => {
      const p = rotatePoint(lx, ly, rotation);
      return { x: x + p.x, y: y + p.y };
    });
}

// Build the bounded box for a new width/height, keeping the
// fixed edge/corner (fractions fx, fy of the box) exactly
// where it was at drag start, under any rotation.
function boxWithFixedPoint(state, width, height, fx, fy) {
  const b = state.box;
  const fixedStart = rotatePoint(fx * b.width, fy * b.height, b.rotation);
  const fixedAbs = { x: b.x + fixedStart.x, y: b.y + fixedStart.y };
  const fixedNew = rotatePoint(fx * width, fy * height, b.rotation);
  return {
    x: fixedAbs.x - fixedNew.x,
    y: fixedAbs.y - fixedNew.y,
    width,
    height,
    rotation: b.rotation,
  };
}

function cornersInside(box, frame) {
  if (!frame) return true;
  return boxCorners(box.x, box.y, box.width, box.height, box.rotation)
    .every(p => p.x >= frame.x - 0.01 && p.y >= frame.y - 0.01
      && p.x <= frame.x + frame.width + 0.01
      && p.y <= frame.y + frame.height + 0.01);
}

// Largest factor <= limit whose box (built by `build`) stays
// inside the frame. Only growth is capped: if the drag-start
// box already sits outside the frame, factor 1 always passes
// so the first step never snaps the text back inside.
function fitFactor(state, frame, limit, build) {
  if (!frame || limit <= 1) return limit;
  if (!cornersInside(state.box, frame)) return limit;
  if (cornersInside(build(limit), frame)) return limit;
  let lo = 1;
  let hi = limit;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (cornersInside(build(mid), frame)) lo = mid;
    else hi = mid;
  }
  return lo;
}

// Text-specific boundBoxFunc. `frame` is the gold frame in
// absolute coordinates {x, y, width, height} or null.
export function boundTextBox(oldBox, newBox, anchor, state, frame) {
  // Konva renames the moving anchor when a shrink drag crosses
  // the opposite edge (bottom-right becomes bottom-left) and
  // the box then grows again flipped. Lock the drag-start
  // anchor for the whole drag; signed width then clamps at
  // the minimum instead of flipping.
  if (state && !state.anchor && textAnchorKind(anchor)) state.anchor = anchor;
  const crossed = !!(state?.anchor && anchor && anchor !== state.anchor);
  anchor = state?.anchor || anchor;
  const kind = textAnchorKind(anchor);
  if (!kind || kind === 'rotater' || !state?.box) return newBox;
  const b = state.box;
  // One proportional factor for corner and top/bottom drags,
  // clamped to the slider's font range at the box level so
  // the anchor stops at the limit instead of detaching.
  const proportional = raw => {
    const sMin = Math.max(TEXT_SIZE_MIN / state.fontSize, TEXT_MIN_WIDTH / state.width);
    const sMax = Math.max(sMin, TEXT_SIZE_MAX / state.fontSize);
    return crossed ? sMin : clamp(raw || 1, sMin, sMax);
  };
  if (kind === 'corner') {
    // 0.2.86, Hilal: «جميل لكنها تتوسع الكتابه افقيا فقط» —
    // the corner factor came from the long axis alone, so a
    // vertical corner drag changed nothing. 0.2.88, Hilal:
    // «ما زال سحب المقابض عموديا لتوسعة النص لايعمل» — the
    // 1/3 height weight still felt dead vertically on the
    // phone. Both axes now drive equally (geometric mean):
    // a pure vertical drag that doubles the box height grows
    // the text x1.41, exactly like a pure horizontal drag
    // that doubles the width, and a proportional diagonal
    // drag gives exactly its ratio. FontSize, width and
    // height grow together by the one factor.
    const sx = newBox.width / b.width;
    const sy = newBox.height / b.height;
    // Equal weights amplify 1.5px vertical jitter on his short
    // box (measured 6.1px anchor error, preview jumps >4 font
    // units; EMA smoothing measured worse, 6.7px). A median
    // of the last three readings removes the jitter spike
    // while a sustained drag lags by one move event only.
    let s = proportional((sx > 0 && sy > 0) ? Math.sqrt(sx * sy) : 0);
    if (!crossed) {
      const hist = state.factorHist || (state.factorHist = []);
      hist.push(s);
      if (hist.length > 3) hist.shift();
      if (hist.length === 3) s = [...hist].sort((a, b) => a - b)[1];
    }
    const fx = anchor.includes('left') ? 1 : 0;
    const fy = anchor.includes('top') ? 1 : 0;
    const build = f => boxWithFixedPoint(state, b.width * f, b.height * f, fx, fy);
    s = fitFactor(state, frame, s, build);
    return { ...newBox, ...build(s) };
  }
  if (kind === 'side-x') {
    const scale = b.width / state.width;
    let width = crossed ? TEXT_MIN_WIDTH * scale : clamp(newBox.width, TEXT_MIN_WIDTH * scale, Number.MAX_SAFE_INTEGER);
    const fx = anchor === 'middle-left' ? 1 : 0;
    const build = f => boxWithFixedPoint(state, b.width * f, b.height, fx, 0);
    const f = fitFactor(state, frame, width / b.width, build);
    width = b.width * f;
    return { ...newBox, ...build(f) };
  }
  // side-y (top/bottom handles): 0.2.88, Hilal: «ما زال سحب
  // المقابض عموديا لتوسعة النص لايعمل». These handles only
  // changed line spacing, and his line spacing already sat
  // at the 2.5 maximum, so a vertical drag literally did
  // nothing. His expectation is expansion: a vertical drag
  // now grows/shrinks the text proportionally — fontSize,
  // width and height together by the height ratio — exactly
  // like a corner vertical drag. Line spacing stays on the
  // «تباعد الأسطر» slider only and is never touched here.
  // The opposite edge's centre stays fixed, so the box grows
  // symmetrically left/right and the anchor tracks the
  // finger vertically.
  let s = proportional(newBox.height / b.height);
  const fy = anchor === 'top-center' ? 1 : 0;
  const build = f => boxWithFixedPoint(state, b.width * f, b.height * f, 0.5, fy);
  s = fitFactor(state, frame, s, build);
  return { ...newBox, ...build(s) };
}

// Commit once on release from the TOTAL preview scale.
// Preview size and committed size agree within rounding
// (fontSize <= 0.5, width <= 0.05 logical units), so the
// text does not jump when the finger lifts.
export function commitTextTransform(state, anchor, scaleX, scaleY, node) {
  const kind = textAnchorKind(anchor);
  const sx = (Math.abs(Number(scaleX)) || 1) / (Math.abs(Number(state.startScaleX)) || 1);
  const sy = (Math.abs(Number(scaleY)) || 1) / (Math.abs(Number(state.startScaleY)) || 1);
  const patch = {
    x: Math.round(node.x * 10) / 10,
    y: Math.round(node.y * 10) / 10,
    width: state.width,
    fontSize: state.fontSize,
    lineHeight: state.lineHeight,
    rotation: node.rotation,
    // 0.3.3: committed size lives in fontSize/width, never in a
    // leftover node scale (rendered size = fontSize x scale).
    scaleX: 1, scaleY: 1,
  };
  // Finger jitter below half a percent is not a resize.
  // Corner commit uses the same both-axis factor as the bound
  // box (geometric mean of the preview scales); top/bottom
  // commit uses the vertical preview scale. Both commit
  // fontSize and width at one ratio, lineHeight untouched,
  // so preview and commit agree within rounding.
  const s = kind === 'side-y' ? sy : Math.sqrt(sx * sy);
  if ((kind === 'corner' || kind === 'side-y') && Math.abs(s - 1) >= 0.005) {
    const fontFloat = clamp(state.fontSize * s, TEXT_SIZE_MIN, TEXT_SIZE_MAX);
    const ratio = fontFloat / state.fontSize;
    patch.fontSize = Math.round(fontFloat);
    patch.width = Math.round(Math.max(TEXT_MIN_WIDTH, state.width * ratio) * 10) / 10;
  } else if (kind === 'side-x' && Math.abs(sx - 1) >= 0.005) {
    patch.width = Math.round(Math.max(TEXT_MIN_WIDTH, state.width * sx) * 10) / 10;
  }
  return patch;
}
