// Ready shape effects (0.4.9). Hilal: «تأثيرات جاهزه لشكل
// لايتغير لون المربع المحدد كتعبئات متدرجه واتجاه التدرج» —
// the selected effect button must turn gold (aria-pressed, same
// style as gradient preset/direction) so he can see which effect
// is on the shape. Single source: presets, apply patch, and
// deriving the active effect from the shape's current
// shadow/border values (so it also highlights after reopen,
// reset, or manual matching values).

export const SHAPE_EFFECTS = {
  normal: { shadowBlur: 0, shadowColor: '#000000' },
  neon: { shadowBlur: 24, shadowColor: '#00cfff', stroke: '#8be9fd', strokeWidth: 2 },
  soft: { shadowBlur: 14, shadowColor: '#000000', stroke: '#ffffff', strokeWidth: 2 },
  goldGlow: { shadowBlur: 22, shadowColor: '#d99b22', stroke: '#f7d774', strokeWidth: 2 },
  frame: { shadowBlur: 0, shadowColor: '#000000', stroke: '#ffffff', strokeWidth: 5 },
};

export function applyShapeEffect(item, effect) {
  const preset = SHAPE_EFFECTS[effect];
  if (!preset) return {};
  // عادي keeps the shape's own border width, as before.
  if (effect === 'normal')
    return { ...preset, strokeWidth: Number(item?.strokeWidth) || 0 };
  return { ...preset };
}

export function activeShapeEffect(item) {
  if (!item || item.type !== 'shape') return null;
  const blur = Number(item.shadowBlur) || 0;
  const color = String(item.shadowColor || '#000000').toLowerCase();
  const stroke = String(item.stroke || '').toLowerCase();
  const width = Number(item.strokeWidth) || 0;
  for (const name of ['neon', 'soft', 'goldGlow', 'frame']) {
    const p = SHAPE_EFFECTS[name];
    if (blur === p.shadowBlur && color === p.shadowColor
        && stroke === p.stroke && width === p.strokeWidth) return name;
  }
  if (blur === 0) return 'normal';
  return null; // custom shadow: no ready effect highlighted
}
