// Shape gradient presets (0.4.5). Hilal: «تعبئات متدرجه جاهزه
// لاتعمل في تغيير لون الشكل». Root cause: Konva's fillPriority
// defaults to 'color', so the solid fill always won over the
// gradient stops, and the start/end points were passed as arrays
// where Konva expects {x,y}. SVG export also ignored gradients.
// This module is the single source for presets, direction points,
// Konva props and SVG defs so editor, PNG/PDF (stage render) and
// SVG all show the same gradient.

// 0.7.23, Hilal liked the transparent band gradient (banner and
// fabric) and ordered ten optional gradient colours for all
// fields: «عشره». Optional only — nothing changes until he taps
// one in shape properties, in every field/template/orientation.
// 0.7.25, Hilal «لم تضيفي العشره كلها»: the ten presets are now
// exactly the ten samples he approved («كلها جميله ضعيها»),
// sampled from that sheet, three stops each, in sample order.
// Old preset keys are kept so saved designs keep their choice:
// rose=وردي القماش amber=ذهبي البنر ocean=أزرق سماوي
// forest=أخضر زمردي violet=بنفسجي ليلي sunset=غروب برتقالي
// turquoise=فيروزي بحري crimson=عنابي وردي gold=بني ذهبي
// night=نيلي قزحي.
// 0.7.38, Hilal «ما زال توجد ظلال لونيه»: painter stops are the
// OKLab spline densified (gradientDither.densifyGradientStops),
// so the editor shows the same shade-free path the saved file
// gets; stored stops/presets are unchanged.
import { densifyGradientStops, parseGradientStops, gradientFloatColor } from './gradientDither.js';

export const GRADIENT_PRESETS = {
  rose: [0, '#dbe8fc', 0.5, '#f8a7d3', 1, '#ec4a9a'],
  amber: [0, '#131829', 0.5, '#b45309', 1, '#f39c0a'],
  ocean: [0, '#1e3b8c', 0.5, '#2563eb', 1, '#37baf7'],
  forest: [0, '#05503c', 0.5, '#059668', 1, '#9ee336'],
  violet: [0, '#301168', 0.5, '#7c39ec', 1, '#d8277a'],
  sunset: [0, '#811d1d', 0.5, '#dc2625', 1, '#f87016'],
  turquoise: [0, '#083547', 0.5, '#0891b2', 1, '#2cd2be'],
  crimson: [0, '#4c0519', 0.5, '#9f1239', 1, '#f86e83'],
  gold: [0, '#2b1605', 0.5, '#92400e', 1, '#f8bb23'],
  night: [0, '#12182b', 0.5, '#4238ca', 1, '#07b2d3'],
};

export const GRADIENT_DIRECTIONS = ['horizontal', 'vertical', 'diagonal'];

export function normalizeGradientStops(stops) {
  if (!Array.isArray(stops) || stops.length < 4 || stops.length % 2) return null;
  const out = [];
  for (let i = 0; i < stops.length; i += 2) {
    const at = Number(stops[i]);
    const color = String(stops[i + 1] || '');
    if (!Number.isFinite(at) || at < 0 || at > 1 || !/^#[0-9a-f]{3,8}$/i.test(color)) return null;
    out.push(at, color);
  }
  return out;
}

export function hasGradient(item) {
  return !!normalizeGradientStops(item?.gradientStops);
}

// Local drawing box per shape kind: rect/line/arrow draw from
// (0,0) to (width,height); ellipse/star/triangle are centred on
// (0,0) in Konva, so their gradient must span -w/2..w/2.
export function gradientBox(item) {
  const w = Math.max(1, Number(item?.width) || 1);
  const h = Math.max(1, Number(item?.height) || 1);
  if (['ellipse', 'star', 'triangle'].includes(item?.shapeKind)) {
    return { x0: -w / 2, y0: -h / 2, x1: w / 2, y1: h / 2 };
  }
  return { x0: 0, y0: 0, x1: w, y1: h };
}

export function gradientDirection(item) {
  if (GRADIENT_DIRECTIONS.includes(item?.gradientDirection)) return item.gradientDirection;
  // Legacy saved designs stored only start/end arrays.
  const s = item?.gradientStart, e = item?.gradientEnd;
  if (Array.isArray(s) && Array.isArray(e)) {
    const dx = Math.abs(Number(e[0]) - Number(s[0]));
    const dy = Math.abs(Number(e[1]) - Number(s[1]));
    if (dx > 0 && dy === 0) return 'horizontal';
    if (dy > 0 && dx === 0) return 'vertical';
  }
  return 'diagonal';
}

export function gradientPoints(item) {
  const b = gradientBox(item);
  const dir = gradientDirection(item);
  if (dir === 'horizontal') return { start: { x: b.x0, y: (b.y0 + b.y1) / 2 }, end: { x: b.x1, y: (b.y0 + b.y1) / 2 } };
  if (dir === 'vertical') return { start: { x: (b.x0 + b.x1) / 2, y: b.y0 }, end: { x: (b.x0 + b.x1) / 2, y: b.y1 } };
  return { start: { x: b.x0, y: b.y0 }, end: { x: b.x1, y: b.y1 } };
}

function legacyPoints(item) {
  const p = gradientPoints(item);
  return { gradientStart: [p.start.x, p.start.y], gradientEnd: [p.end.x, p.end.y] };
}

export function applyGradientPreset(item, preset) {
  const stops = GRADIENT_PRESETS[preset];
  if (!stops) return {};
  const next = { ...item, gradientStops: [...stops], gradientPreset: preset, gradientDirection: gradientDirection(item) };
  return { gradientStops: [...stops], gradientPreset: preset, gradientDirection: next.gradientDirection, ...legacyPoints(next) };
}

export function setGradientDirection(item, direction) {
  if (!GRADIENT_DIRECTIONS.includes(direction)) return {};
  // 0.4.8 (Hilal: «اتجاه التدرج لايعمل»): direction buttons were
  // disabled until a preset was chosen, so pressing أفقي/عمودي/قطري
  // first looked dead. Direction now always works visibly: with no
  // gradient yet it applies the last preset (gold by default) in
  // the chosen direction at once.
  const patch = { gradientDirection: direction };
  if (!hasGradient(item)) {
    const preset = GRADIENT_PRESETS[item?.gradientPreset] ? item.gradientPreset : 'gold';
    patch.gradientStops = [...GRADIENT_PRESETS[preset]];
    patch.gradientPreset = preset;
  }
  const next = { ...item, ...patch };
  return { ...patch, ...legacyPoints(next) };
}

// 0.4.9 (Hilal: «إذا جعلت تدرج المستطيل عمودي لايتغير»): the
// direction patch changed state, but the already-mounted Konva
// node on his phone kept painting the old gradient. The canvas
// keys each shape node by this signature, so any preset/direction
// change remounts the node and the new gradient paints at once.
export function gradientSignature(item) {
  if (!hasGradient(item)) return 'solid';
  return [item.gradientPreset || 'custom', gradientDirection(item),
    normalizeGradientStops(item.gradientStops).join(',')].join('|');
}

// Pixel model of the painted gradient: colour at fraction
// (fx,fy) of the shape box, by projecting onto the direction
// axis exactly as canvas createLinearGradient does. Used by the
// test to prove vertical varies top-to-bottom (and not
// left-to-right), horizontal the reverse, diagonal corner to
// corner, for every kind/preset/orientation.
export function gradientColorAt(item, fx, fy) {
  const stops = normalizeGradientStops(item?.gradientStops);
  if (!stops) return null;
  const dir = gradientDirection(item);
  let t;
  if (dir === 'horizontal') t = fx;
  else if (dir === 'vertical') t = fy;
  else {
    const w = Math.max(1, Number(item?.width) || 1);
    const h = Math.max(1, Number(item?.height) || 1);
    t = (fx * w * w + fy * h * h) / (w * w + h * h);
  }
  const fc = [0, 0, 0];
  gradientFloatColor(parseGradientStops(stops), Math.max(0, Math.min(1, t)), fc);
  return fc.map((v) => Math.round(v));
}

export function clearGradient() {
  return { gradientStops: null, gradientPreset: null, gradientDirection: null, gradientStart: null, gradientEnd: null };
}

// Konva props. fillPriority 'linear-gradient' is the fix: without
// it the solid fill colour wins and presets look dead. A line has
// no fill, so its gradient rides the stroke; an arrow fills its
// head/body and strokes its shaft, so it gets both.
export function konvaGradientProps(item) {
  const stops = normalizeGradientStops(item?.gradientStops);
  if (!stops) return { fillPriority: 'color' };
  const { start, end } = gradientPoints(item);
  const paintStops = densifyGradientStops(stops);
  const props = {};
  if (item.shapeKind !== 'line') {
    props.fillPriority = 'linear-gradient';
    props.fillLinearGradientColorStops = paintStops;
    props.fillLinearGradientStartPoint = start;
    props.fillLinearGradientEndPoint = end;
  }
  if (item.shapeKind === 'line' || item.shapeKind === 'arrow') {
    props.strokeLinearGradientColorStops = paintStops;
    props.strokeLinearGradientStartPoint = start;
    props.strokeLinearGradientEndPoint = end;
  }
  return props;
}

// SVG: objectBoundingBox units so direction works for every shape
// geometry without depending on stored pixel points.
export function svgGradientDef(item, id) {
  const stops = normalizeGradientStops(item?.gradientStops);
  if (!stops) return '';
  const dir = gradientDirection(item);
  const coords = dir === 'horizontal' ? 'x1="0" y1="0.5" x2="1" y2="0.5"'
    : dir === 'vertical' ? 'x1="0.5" y1="0" x2="0.5" y2="1"'
    : 'x1="0" y1="0" x2="1" y2="1"';
  const paintStops = densifyGradientStops(stops);
  const stopEls = [];
  for (let i = 0; i < paintStops.length; i += 2) {
    stopEls.push(`<stop offset="${paintStops[i]}" stop-color="${paintStops[i + 1]}"/>`);
  }
  return `<linearGradient id="${id}" ${coords}>${stopEls.join('')}</linearGradient>`;
}

export function svgGradientId(item, index) {
  return `lawhatiGrad${index}`;
}
