// Delete exactly the selected element (image, text or shape), whatever
// its size or overlap. Every other element — including an image under
// or over it — and the background stay untouched.
export function deleteSelectedItem(items, selectedId) {
  return items.filter(item => item.id !== selectedId);
}
