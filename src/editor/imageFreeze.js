// 0.2.92, Hilal's order: «الان اريد خاصية تجميد الصوره وفتحها عند
// الضغط على تحريك العنصر». A frozen image is a placed background:
// taps pass through it to the text/elements above (or board pan), it
// cannot be dragged, resized, rotated or selected by touch. Pressing
// «تحريك العنصر» thaws frozen images for moving; pressing
// «تحريك العرض» (leaving move mode) refreezes them. The thaw is a
// session state only — the persisted `frozen` flag on the item is
// what survives save/reopen, and only an explicit unfreeze clears it.
export function isFrozenImage(item) {
  return !!item && (item.type === 'image' || item.type === 'shape') && !!item.frozen; // 0.2.99: frame shapes freeze too
}
// Frozen and not currently thawed by the «تحريك العنصر» press.
export function frozenActive(item, thawedIds) {
  return isFrozenImage(item) && !(thawedIds && thawedIds.has(item.id));
}
export function canTouchImage(item, thawedIds) {
  return !frozenActive(item, thawedIds);
}
// Pressing «تحريك العنصر» thaws every frozen image; any other mode
// press refreezes (empty thaw set).
export function thawForMode(items, mode) {
  if (mode !== 'move') return new Set();
  return new Set(items.filter(isFrozenImage).map(x => x.id));
}
export function toggleFrozen(item) {
  return { frozen: !item.frozen };
}
// Export never filters frozen images out: they print like any image.
export function exportableItems(items) {
  return items.filter(x => !x.hidden);
}
