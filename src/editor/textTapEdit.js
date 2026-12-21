// 0.6.8, Hilal: «لم يظهر مربع النص لتغيير كلمه» — tapping the
// offer pill/word selected handles but no text-edit box appeared:
// the textarea lives in the text tool section and a canvas tap
// never switched to it, and tapping the pill shape selected the
// shape, not its word. Resolve a tapped item to the text whose
// editor must open: a text itself, or the offer text sitting on
// a field-template pill. Anything else opens nothing.
export function resolveTextEditTarget(items, id) {
  const list = items || [];
  const item = list.find((x) => x && x.id === id);
  if (!item) return null;
  if (item.type === 'text') return item;
  if (item.type === 'shape' && typeof item.id === 'string'
      && item.id.endsWith('-pill')) {
    const offer = list.find((x) => x && x.type === 'text'
      && x.id === item.id.slice(0, -'-pill'.length) + '-offer');
    if (offer) return offer;
  }
  return null;
}
