import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const root = new URL('..', import.meta.url).pathname;
const app = readFileSync(`${root}src/App.jsx`, 'utf8');
const css = readFileSync(`${root}src/style.css`, 'utf8');

// The chosen image must be visible inside the selection box in the
// «الصور والشعارات» section before any enhancement, bound to the
// currently selected image item (so an enhanced/retouched image shows
// its current state, exactly as in the editor).
assert.match(
  app,
  /active\?\.type==='image'&&active\.src\?<button[^>]*className="upload-placeholder selected-image-preview"/,
  'selected image preview must render in the selection box when an image is selected',
);
assert.match(
  app,
  /<img src=\{active\.src\} alt=\{tr\("الصورة المختارة"\)\}\/>/,
  'preview img must be bound to the selected image src',
);
assert.match(
  app,
  /الصورة المختارة — اضغط لاختيار غيرها/,
  'preview must carry the clear Arabic replace caption',
);

// Tapping the preview replaces that same image in place (same id,
// position and size), resetting enhancement state for the new raw image.
assert.match(
  app,
  /replaceImageId\.current=active\.id;file\.current\?\.click\(\)/,
  'tapping the preview must target the selected image for replacement',
);
assert.match(
  app,
  /current\.map\(item=>item\.id===replaceId\?\{\.\.\.item,src:rd\.result,srcDropped:false,sourceWidth:probe\.naturalWidth,sourceHeight:probe\.naturalHeight,upscaled:false/,
  'replacement must swap src/dimensions in place and reset enhancement state',
);
assert.match(
  app,
  /setSelected\(replaceId\)/,
  'replaced image must stay selected so the preview shows the new image',
);

// Without a selected image the original placeholder remains, and it
// clears any stale replacement target so it adds a new image.
assert.match(
  app,
  /replaceImageId\.current=null;file\.current\?\.click\(\);\}\}><ImagePlus\/><b>\{tr\("اختيار صورة من الجهاز"\)\}<\/b>/,
  'empty placeholder must remain and add a new image',
);

// Aspect ratio preserved without distorted cropping; PNG transparency
// sits on a checkerboard.
assert.match(
  css,
  /\.selected-image-preview img\{[^}]*object-fit:contain/,
  'preview must preserve aspect ratio (object-fit: contain)',
);
assert.match(
  css,
  /\.selected-image-preview img\{[^}]*repeating-conic-gradient/,
  'preview must show transparency on a checkerboard background',
);

console.log('selected image preview tests passed');
