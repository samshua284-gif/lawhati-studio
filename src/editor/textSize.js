// 0.2.80, Hilal: «عيبه له مستويين فقط» — text size seemed to have
// only two levels, huge or small. The slider already stepped by 1
// (12-150), but handle resizing could push fontSize past 150 with
// no upper clamp; touching the slider then snapped it back to at
// most 150 in one jump. One shared graduated range now governs the
// slider, the -/+ steppers and handle resizing alike, so every
// level between the extremes is reachable and nothing snaps.
export const TEXT_SIZE_MIN = 8;
export const TEXT_SIZE_MAX = 300;
export const TEXT_SIZE_STEP = 1;

export function clampTextSize(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 42;
  return Math.min(TEXT_SIZE_MAX, Math.max(TEXT_SIZE_MIN, Math.round(n)));
}

export function stepTextSize(current, delta) {
  return clampTextSize(clampTextSize(current) + (Number(delta) || 0));
}

export function textSizeLevels() {
  return Math.floor((TEXT_SIZE_MAX - TEXT_SIZE_MIN) / TEXT_SIZE_STEP) + 1;
}
