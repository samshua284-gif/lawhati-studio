// 0.2.81, Hilal: «جدتي اجعلي التغيير يشمل مجالات الطباعه» — the
// graduated sizing of 0.2.80 (text 8-300 step 1) must also cover the
// print fields. Before this, each field was one fixed preset
// (sign/banner 300x100, fabric 100x100, sticker 100x50, paper
// 21x29.7) and switching field snapped the print size to that preset
// and rescaled every item and font size by the board ratio in one
// jump — the same two-level behaviour he had just reported for text.
//
// Now every field carries its own graduated width range and step, a
// recommended starting size, and a recommended text-size range that
// is shown as guidance only. Switching field changes material,
// finish and the DPI recommendation; it never moves the current
// size, items or font sizes. The width slider/steppers then adjust
// gradually inside the field range, and the effective range always
// includes the current width so a size outside the field range can
// be walked back gradually instead of snapping to the bound.
export const PRINT_FIELDS = [
  { id: 'sign', material: 'Flex', finish: 'Satin', w: 300, h: 100, minW: 50, maxW: 600, stepW: 5, textMin: 42, textMax: 160 },
  { id: 'banner', material: 'Flex', finish: 'Matte', w: 300, h: 100, minW: 50, maxW: 600, stepW: 5, textMin: 36, textMax: 160 },
  { id: 'fabric', material: 'Polyester', finish: null, w: 100, h: 100, minW: 10, maxW: 200, stepW: 2, textMin: 24, textMax: 96 },
  { id: 'sticker', material: 'Vinyl', finish: 'Glossy', w: 100, h: 50, minW: 5, maxW: 200, stepW: 1, textMin: 14, textMax: 64 },
  { id: 'paper', material: 'Paper', finish: 'Matte', w: 21, h: 29.7, minW: 5, maxW: 60, stepW: 0.5, textMin: 12, textMax: 48 },
];

export function printFieldById(id) {
  return PRINT_FIELDS.find((f) => f.id === id) || PRINT_FIELDS[0];
}

const round2 = (n) => Math.round(n * 100) / 100;

// The slider range for a field at the current width: the field range
// widened to include the current width, so switching field can never
// snap an out-of-range size to a bound.
export function graduatedWidthRange(field, currentWidthCm) {
  const cur = Number(currentWidthCm);
  const min = Number.isFinite(cur) ? Math.min(field.minW, cur) : field.minW;
  const max = Number.isFinite(cur) ? Math.max(field.maxW, cur) : field.maxW;
  return { min: round2(min), max: round2(max), step: field.stepW };
}

export function widthLevels(field) {
  return Math.floor((field.maxW - field.minW) / field.stepW) + 1;
}

// One stepper tap: exactly one field step, clamped only at the
// effective bounds (which include the current width).
export function stepPrintWidth(field, currentWidthCm, direction) {
  const cur = Number(currentWidthCm);
  if (!Number.isFinite(cur) || cur <= 0) return field.w;
  const { min, max } = graduatedWidthRange(field, cur);
  const next = cur + (direction < 0 ? -field.stepW : field.stepW);
  return round2(Math.min(max, Math.max(min, next)));
}

export function clampPrintWidth(field, widthCm, currentWidthCm) {
  const n = Number(widthCm);
  if (!Number.isFinite(n) || n <= 0) return round2(Number(currentWidthCm) || field.w);
  const { min, max } = graduatedWidthRange(field, currentWidthCm);
  return round2(Math.min(max, Math.max(min, n)));
}

// Switching field: material/finish change, size and design do not.
// Returns the print patch; width/height/printSize/frame/items/fonts
// are deliberately absent so nothing snaps.
export function switchPrintField(print, field) {
  return {
    ...print,
    kind: field.id,
    material: field.material,
    finish: field.finish === null ? print.finish : field.finish,
  };
}
