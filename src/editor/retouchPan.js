// Pan geometry for the retouch stage. The canvas stack is centred in
// the stage and translated by this offset, so the offset is clamped to
// half the overflow on each axis: the image can be dragged until its
// edge meets the stage edge, never lost outside the frame. When the
// content fits the stage the only valid offset is zero.
export function clampRetouchPan(pan, content, viewport) {
  const maxX = Math.max(0, (content.width - viewport.width) / 2);
  const maxY = Math.max(0, (content.height - viewport.height) / 2);
  return {
    x: Math.max(-maxX, Math.min(maxX, pan.x)) + 0,
    y: Math.max(-maxY, Math.min(maxY, pan.y)) + 0,
  };
}

export function dragRetouchPan(startPan, dx, dy, content, viewport) {
  return clampRetouchPan({ x: startPan.x + dx, y: startPan.y + dy }, content, viewport);
}
