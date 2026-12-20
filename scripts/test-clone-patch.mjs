// Clone-patch test (0.2.73): Hilal's idea — cut a clean wall patch and
// paste it over the tilted element. Synthetic air-conditioner scene:
// cream wall, ceiling + wood frame line, tilted dark element + shadow.
// Clone result must match ground-truth wall far better than the 0.2.72
// automatic fill on the same scene, leave outside pixels untouched,
// and feather its border (no hard rectangle edge).
import { readFileSync } from 'node:fs';
import { clonePatchAsync, defaultSourceBox } from '../src/editor/clonePatch.js';
import { inpaintAsync } from '../src/editor/inpaint.js';
import { boxFromCorners, boxToMask, moveBox, rotateBoxTo, pointerAngle, toBoxLocal, fromBoxLocal, insideBox, hitRotateHandle } from '../src/editor/retouchBox.js';

let failed = 0;
const check = (name, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}: ${detail}`); if (!ok) failed++; };

const W = 800, H = 1000;
let seed = 42;
const rand = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
// Ground truth: ceiling (top, blue-grey) above a slanted frame line,
// cream wall below with vertical gradient + grain.
function groundTruth() {
  const data = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const lineY = 200 - x * 0.08, p = (y * W + x) * 4, grain = (rand() - 0.5) * 10;
    let r, g, b;
    if (y < lineY - 14) { r = 120; g = 150; b = 175; }            // ceiling
    else if (y < lineY) { r = 140; g = 95; b = 55; }              // wood frame
    else { const t = (y - lineY) / H, stripe = Math.sin(x * 2 * Math.PI / 32) * 20; r = 238 - 26 * t + stripe; g = 228 - 30 * t + stripe; b = 205 - 34 * t + stripe; } // vertically striped textured wall; clone keeps x phase
    data[p] = r + grain; data[p + 1] = g + grain; data[p + 2] = b + grain; data[p + 3] = 255;
  }
  return data;
}
const truth = groundTruth();
const scene = new Uint8ClampedArray(truth);
// Tilted element (air conditioner) crossing the frame line + shadow.
const dest = { x: 250, y: 130, w: 320, h: 190, angle: -14 };
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const l = toBoxLocal(dest, { x: x + 0.5, y: y + 0.5 }), p = (y * W + x) * 4;
  if (l.x >= -18 && l.x < dest.w + 18 && l.y >= -6 && l.y < dest.h + 26) {
    for (let ch = 0; ch < 3; ch++) scene[p + ch] *= 0.72; // shadow rim
  }
  if (l.x >= 0 && l.x < dest.w && l.y >= 0 && l.y < dest.h) {
    scene[p] = 70; scene[p + 1] = 78; scene[p + 2] = 92; scene[p + 3] = 255;
    if (l.y > dest.h * 0.55 && l.y < dest.h * 0.8) { scene[p] = 45; scene[p + 1] = 50; scene[p + 2] = 62; }
  }
}
const rmseIn = (data, erode) => {
  let sum = 0, n = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const l = toBoxLocal(dest, { x: x + 0.5, y: y + 0.5 });
    if (l.x < erode || l.x >= dest.w - erode || l.y < Math.max(erode,100) || l.y >= dest.h - erode) continue; // wall part below frame line
    const p = (y * W + x) * 4;
    for (let ch = 0; ch < 3; ch++) { const d = data[p + ch] - truth[p + ch]; sum += d * d; n++; }
  }
  return Math.sqrt(sum / n);
};

// Default source box: below the element, same size/tilt.
const source = defaultSourceBox(dest, W, H);
check('default source below', source.y > dest.y && source.w === dest.w && source.h === dest.h && source.angle === dest.angle,
  `source=${JSON.stringify(source)}`);

// Clone paste from the clean wall below (user may nudge it; here the
// default already sits on clean wall).
let progress = [];
const cloned = await clonePatchAsync({ data: scene, width: W, height: H }, dest, source, W, H,
  { onProgress: p => progress.push(p) });
const cloneRmse = rmseIn(cloned.data, 20);
check('clone matches wall', cloneRmse < 16, `RMSE inside element (eroded 20px) = ${cloneRmse.toFixed(2)}`);
check('clone progress', progress.length > 2 && progress[progress.length - 1] === 1,
  `progress calls=${progress.length}`);

// Automatic fill (0.2.72 path) on the same scene for comparison.
const mask = boxToMask(dest, W, H);
const auto = await inpaintAsync({ data: new Uint8ClampedArray(scene), width: W, height: H }, mask, W, H, { element: true });
const autoRmse = rmseIn(auto.data, 20);
check('clone beats automatic', cloneRmse < autoRmse * 0.75,
  `clone RMSE ${cloneRmse.toFixed(2)} vs automatic RMSE ${autoRmse.toFixed(2)}`);

// Outside the dest box: byte-identical.
let outsideDiff = 0;
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const l = toBoxLocal(dest, { x: x + 0.5, y: y + 0.5 });
  if (l.x >= 0 && l.x < dest.w && l.y >= 0 && l.y < dest.h) continue;
  const p = (y * W + x) * 4;
  for (let ch = 0; ch < 4; ch++) if (cloned.data[p + ch] !== scene[p + ch]) outsideDiff++;
}
check('outside unchanged', outsideDiff === 0, `differing channel values outside dest = ${outsideDiff}`);

// Feather: crossing the dest border, no single-pixel jump like a hard
// paste edge (element was ~160 levels darker than wall).
{
  let maxJump = 0, prev = null;
  for (let lx = -30; lx < 70; lx++) {
    const pt = fromBoxLocal(dest, { x: lx, y: dest.h * 0.75 });
    const v = cloned.data[(Math.round(pt.y) * W + Math.round(pt.x)) * 4];
    if (prev !== null) maxJump = Math.max(maxJump, Math.abs(v - prev));
    prev = v;
  }
  check('feathered border', maxJump < 70, `max adjacent jump across border = ${maxJump}`);
}

// Transparent image: alpha outside dest untouched, source alpha copied in.
{
  const w = 200, h = 200, data = new Uint8ClampedArray(w * h * 4);
  for (let y = 60; y < 140; y++) for (let x = 60; x < 140; x++) {
    const p = (y * w + x) * 4; data[p] = 200; data[p + 1] = 160; data[p + 2] = 40; data[p + 3] = 255;
  }
  const d = { x: 80, y: 80, w: 40, h: 40 }, s = { x: 10, y: 10, w: 40, h: 40 }; // source transparent
  const out = await clonePatchAsync({ data, width: w, height: h }, d, s, w, h, {});
  const centreAlpha = out.data[(100 * w + 100) * 4 + 3];
  const outsideAlpha = out.data[(70 * w + 70) * 4 + 3];
  check('transparent clone', centreAlpha < 10 && outsideAlpha === 255,
    `centre alpha=${centreAlpha} (source transparent), outside alpha=${outsideAlpha}`);
}

// Cancel: aborted signal rejects, input untouched.
{
  const controller = new AbortController(); controller.abort();
  let threw = false;
  try { await clonePatchAsync({ data: scene, width: W, height: H }, dest, source, W, H, { signal: controller.signal }); }
  catch (e) { threw = e.name === 'AbortError'; }
  check('cancel aborts', threw, 'AbortError on pre-aborted signal');
}

// Touch path simulation through the real geometry handlers the editor
// uses: draw element box, tilt via rotate handle swing to -14°, start
// clone (default source), drag source inside, paste, and confirm the
// editor wiring (buttons, edited flag -> approve/restore paths).
{
  let box = boxFromCorners({ x: 250, y: 130 }, { x: 570, y: 320 }, W, H);
  const centre = { x: box.x + box.w / 2, y: box.y + box.h / 2 };
  const stem = 34;
  check('rotate handle hit', hitRotateHandle(box, { x: centre.x, y: box.y - stem }, 20, stem), 'handle above box');
  const startPt = { x: centre.x, y: box.y - stem };
  const swingPt = fromBoxLocal({ ...box, angle: -14 }, { x: box.w / 2, y: -stem });
  box = rotateBoxTo(box, swingPt, pointerAngle(box, startPt), 0);
  check('tilt by handle', Math.abs(box.angle - -14) < 1.5, `angle=${box.angle.toFixed(1)}`);
  let srcBox = defaultSourceBox(box, W, H);
  check('source inside hit', insideBox(srcBox, fromBoxLocal(srcBox, { x: 10, y: 10 })), 'drag from inside');
  srcBox = moveBox(srcBox, 0, 30, W, H);
  const out = await clonePatchAsync({ data: scene, width: W, height: H }, box, srcBox, W, H, {});
  check('touch-path paste', rmseIn(out.data, 20) < 22, `RMSE=${rmseIn(out.data, 20).toFixed(2)} after simulated drag/tilt/paste`);
  const editor = readFileSync(new URL('../src/editor/RetouchEditor.jsx', import.meta.url), 'utf8');
  check('editor wiring',
    editor.includes('اختر بقعة نظيفة للنسخ') && editor.includes('لصق البقعة مكان العنصر') &&
    editor.includes('clonePatchAsync') && editor.includes('editedRef.current=true;clearSelection();') &&
    editor.includes('drag.clone?setSourceBox:setBox'),
    'buttons + clone handlers + edited flag (approve/restore) present');
}

console.log(failed ? `\n${failed} FAILURES` : '\nALL PASS');
process.exit(failed ? 1 : 0);
