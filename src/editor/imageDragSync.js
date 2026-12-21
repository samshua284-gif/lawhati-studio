// 0.5.9, Hilal's video: «خروج الصوره من مربع المقابض وتحريكها»
// — dragging the photo body moved the image node alone while the
// Transformer rides a separate invisible proxy rect whose position
// came from committed state, so the handles box stayed behind
// empty until the finger lifted and the patch re-rendered. The
// box must follow the body in the SAME frame, every frame.
import { proxyBoxForVisible, clampImageWithinFrame, PHOTO_INSET } from './canvasPan.js';

// Handles box for a live drag body: the proxy rect (centre-origin
// node position included) whose centre is the body's centre
// exactly, at any zoom scale, orientation or rotation.
export function handlesBoxForBody(body, scale, canvasHeight, rotation = 0, canvasWidth = 900) {
  const proxy = proxyBoxForVisible(body, scale, canvasHeight, rotation, canvasWidth);
  return {
    ...proxy,
    centreX: body.x + body.width / 2,
    centreY: body.y + body.height / 2,
  };
}

// Inverse for a Transformer back-rect drag: the proxy centre the
// finger dragged to becomes the body centre, clamped inside the
// frame so image and box stop together at the edge.
export function bodyForProxyCentre(centreX, centreY, width, height, canvasWidth, canvasHeight) {
  const p = clampImageWithinFrame(
    centreX - width / 2, centreY - height / 2,
    width, height, canvasWidth, canvasHeight, PHOTO_INSET);
  return { x: p.x, y: p.y, width, height };
}
