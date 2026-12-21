// 0.2.94, Hilal: «تحريك العنصر لايخفي المقابض». State machine for
// the two mode buttons and the transformer handles:
//  - Press «تحريك العنصر» while it is active with an element
//    selected -> deselect: handles hide, clean preview. The mode
//    stays 'move', so a frozen image thawed by the earlier press
//    stays thawed (hiding handles never refreezes unexpectedly).
//  - Press «تحريك العنصر» again (nothing selected) -> reselect
//    the last selected element (or the topmost image), handles
//    show again. Tapping an element also reselects it.
//  - Press «تحريك العرض» -> pan mode, handles hide, frozen
//    images refreeze (thawForMode in imageFreeze.js). The pan
//    button is never greyed out: at 100% it still hides handles
//    and pans, instead of sitting disabled while handles show.
export function handlesVisible(state) {
  return state.mode === 'move' && !!state.selected;
}
export function pressModeButton(state, press, items = []) {
  const { mode, selected, lastSelected } = state;
  if (press === 'pan') {
    return { mode: 'pan', selected: null, lastSelected: selected || lastSelected || null };
  }
  // press === 'move'
  if (mode === 'move' && selected) {
    return { mode: 'move', selected: null, lastSelected: selected };
  }
  const alive = id => items.some(it => it.id === id && !it.hidden && !it.locked);
  const restore = alive(lastSelected) ? lastSelected
    : alive(selected) ? selected
    : [...items].reverse().find(it => it.type === 'image' && !it.hidden && !it.locked)?.id || null;
  return { mode: 'move', selected: restore, lastSelected: restore || lastSelected || null };
}
export function tapSelect(state, id) {
  return { ...state, selected: id, lastSelected: id };
}
