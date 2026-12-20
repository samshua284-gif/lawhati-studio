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


// 0.2.74 field failure (Hilal, 2026-12-21): clone paste showed a
// bright white tilted rectangle — clean patch from lower, brighter
// wall (light gradient), hard edges, shadow remnant left/bottom.
// Reproduce: cream wall brighter below, ceiling frame, tilted white
// element upper-right, shadow outside the box on left/bottom only,
// source patch from the brighter lower wall. Harmonised paste must
// match surroundings (mean diff + clean-side border jump near wall
// texture level), keep texture, and leave outside byte-identical.
{
  const GW = 900, GH = 1100;
  let gseed = 7;
  const grand = () => { gseed = (gseed * 1103515245 + 12345) & 0x7fffffff; return gseed / 0x7fffffff; };
  const gtruth = new Uint8ClampedArray(GW * GH * 4);
  for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
    const p = (y * GW + x) * 4, lineY = 210 - x * 0.07;
    const mottle = Math.sin(x * 0.021 + Math.sin(y * 0.017) * 2) * 9
      + Math.sin((x + y) * 0.008) * 7 + (grand() - 0.5) * 8;
    let r, g, b;
    if (y < lineY - 16) { r = 90; g = 140; b = 185; }
    else if (y < lineY) { r = 150; g = 100; b = 58; }
    else { const t = (y - lineY) / (GH - lineY); r = 196 + 52 * t + mottle; g = 182 + 54 * t + mottle; b = 152 + 58 * t + mottle; }
    gtruth[p] = r; gtruth[p + 1] = g; gtruth[p + 2] = b; gtruth[p + 3] = 255;
  }
  const gscene = new Uint8ClampedArray(gtruth);
  const gdest = { x: 430, y: 250, w: 360, h: 200, angle: -8 };
  for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
    const l = toBoxLocal(gdest, { x: x + 0.5, y: y + 0.5 }), p = (y * GW + x) * 4;
    const shadow = ((l.x >= -26 && l.x < 0) || (l.y >= gdest.h && l.y < gdest.h + 30))
      && l.x >= -26 && l.x < gdest.w + 10 && l.y >= -8 && l.y < gdest.h + 30;
    if (shadow) for (let ch = 0; ch < 3; ch++) gscene[p + ch] *= 0.78;
    if (l.x >= 0 && l.x < gdest.w && l.y >= 0 && l.y < gdest.h) {
      gscene[p] = 235; gscene[p + 1] = 238; gscene[p + 2] = 240;
    }
  }
  const gsource = { x: 430, y: 640, w: 360, h: 200, angle: -8 }; // brighter lower wall
  const sampleAt = (data, lx, ly) => {
    const pt = fromBoxLocal(gdest, { x: lx, y: ly });
    const p = (Math.round(pt.y) * GW + Math.round(pt.x)) * 4;
    return [data[p], data[p + 1], data[p + 2]];
  };
  const metrics = data => {
    let sum = 0, n = 0, hf = 0, hfn = 0;
    const meanIn = [0, 0, 0];
    for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
      const l = toBoxLocal(gdest, { x: x + 0.5, y: y + 0.5 }), p = (y * GW + x) * 4;
      if (l.x < 25 || l.x >= gdest.w - 25 || l.y < 25 || l.y >= gdest.h - 25) continue;
      for (let ch = 0; ch < 3; ch++) {
        const d = data[p + ch] - gtruth[p + ch]; sum += d * d; n++; meanIn[ch] += data[p + ch];
      }
      hf += Math.abs(data[p] - data[p + 4]); hfn++;
    }
    const innerN = n / 3;
    // Surrounding wall mean from clean top/right ring (no shadow).
    const ringMean = [0, 0, 0]; let rn = 0;
    for (let lx = 0; lx <= gdest.w; lx += 6) { const v = sampleAt(gscene, lx, -14); v.forEach((c, i) => ringMean[i] += c); rn++; }
    for (let ly = 0; ly <= gdest.h; ly += 6) { const v = sampleAt(gscene, gdest.w + 14, ly); v.forEach((c, i) => ringMean[i] += c); rn++; }
    // Border jump across clean top/right sides only (left/bottom face
    // the shadow remnant outside the box, which no inside paste can
    // erase — guidance now tells the user to box the shadow too).
    const jumps = [];
    for (let t = 0.1; t < 0.95; t += 0.05) {
      for (const [a, b] of [[[gdest.w * t, -6], [gdest.w * t, 6]],
                            [[gdest.w + 6, gdest.h * t], [gdest.w - 6, gdest.h * t]]]) {
        const va = sampleAt(data, a[0], a[1]), vb = sampleAt(data, b[0], b[1]);
        jumps.push(Math.max(...[0, 1, 2].map(ch => Math.abs(va[ch] - vb[ch]))));
      }
    }
    jumps.sort((a, b) => a - b);
    return {
      rmse: Math.sqrt(sum / n),
      meanDiff: meanIn.map((v, ch) => v / innerN - ringMean[ch] / rn),
      borderMedian: jumps[Math.floor(jumps.length / 2)],
      borderP90: jumps[Math.floor(jumps.length * 0.9)],
      hf: hf / hfn,
    };
  };
  const before = await clonePatchAsync({ data: gscene, width: GW, height: GH },
    gdest, gsource, GW, GH, { harmonize: false, feather: 12 }); // 0.2.73 behaviour
  const after = await clonePatchAsync({ data: gscene, width: GW, height: GH },
    gdest, gsource, GW, GH, {});
  const mb = metrics(before.data), ma = metrics(after.data), mt = metrics(gtruth);
  console.log(`gradient wall before: RMSE=${mb.rmse.toFixed(2)} meanDiff=${mb.meanDiff.map(v => v.toFixed(1))} borderMedian=${mb.borderMedian} borderP90=${mb.borderP90} hf=${mb.hf.toFixed(2)}`);
  console.log(`gradient wall after:  RMSE=${ma.rmse.toFixed(2)} meanDiff=${ma.meanDiff.map(v => v.toFixed(1))} borderMedian=${ma.borderMedian} borderP90=${ma.borderP90} hf=${ma.hf.toFixed(2)} (truth hf=${mt.hf.toFixed(2)})`);
  check('harmonised mean matches surroundings',
    Math.max(...ma.meanDiff.map(Math.abs)) < 6 && Math.max(...mb.meanDiff.map(Math.abs)) > 8,
    `mean diff before=${mb.meanDiff.map(v => v.toFixed(1))} after=${ma.meanDiff.map(v => v.toFixed(1))}`);
  check('harmonised border jump near texture level',
    ma.borderMedian <= 10 && ma.borderMedian < mb.borderMedian * 0.6,
    `clean-side border jump median before=${mb.borderMedian} after=${ma.borderMedian} p90 after=${ma.borderP90}`);
  check('harmonised RMSE vs truth', ma.rmse < 8 && ma.rmse < mb.rmse * 0.6,
    `RMSE before=${mb.rmse.toFixed(2)} after=${ma.rmse.toFixed(2)}`);
  check('texture preserved', ma.hf > mt.hf * 0.8,
    `high-frequency energy after=${ma.hf.toFixed(2)} truth=${mt.hf.toFixed(2)}`);
  let gOutside = 0;
  for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
    const l = toBoxLocal(gdest, { x: x + 0.5, y: y + 0.5 });
    if (l.x >= 0 && l.x < gdest.w && l.y >= 0 && l.y < gdest.h) continue;
    const p = (y * GW + x) * 4;
    for (let ch = 0; ch < 4; ch++) if (after.data[p + ch] !== gscene[p + ch]) gOutside++;
  }
  check('harmonised outside unchanged', gOutside === 0, `differing values outside=${gOutside}`);

  // Same-brightness patch on a uniform wall: correction ~0.
  const UW = 700, UH = 500;
  const uscene = new Uint8ClampedArray(UW * UH * 4);
  for (let y = 0; y < UH; y++) for (let x = 0; x < UW; x++) {
    const p = (y * UW + x) * 4;
    const mottle = Math.sin(x * 0.05) * 5 + Math.sin(y * 0.04) * 5;
    uscene[p] = 212 + mottle; uscene[p + 1] = 198 + mottle;
    uscene[p + 2] = 170 + mottle; uscene[p + 3] = 255;
  }
  const udest = { x: 380, y: 120, w: 240, h: 150, angle: -6 };
  for (let y = 0; y < UH; y++) for (let x = 0; x < UW; x++) {
    const l = toBoxLocal(udest, { x: x + 0.5, y: y + 0.5 }), p = (y * UW + x) * 4;
    if (l.x >= 0 && l.x < udest.w && l.y >= 0 && l.y < udest.h) {
      uscene[p] = 60; uscene[p + 1] = 66; uscene[p + 2] = 80;
    }
  }
  const usource = { x: 60, y: 120, w: 240, h: 150, angle: -6 };
  const same = await clonePatchAsync({ data: uscene, width: UW, height: UH },
    udest, usource, UW, UH, {});
  const sameLegacy = await clonePatchAsync({ data: uscene, width: UW, height: UH },
    udest, usource, UW, UH, { harmonize: false, feather: 9 });
  let dist = 0, dn = 0;
  for (let y = 0; y < UH; y++) for (let x = 0; x < UW; x++) {
    const l = toBoxLocal(udest, { x: x + 0.5, y: y + 0.5 }), p = (y * UW + x) * 4;
    if (l.x < 20 || l.x >= udest.w - 20 || l.y < 20 || l.y >= udest.h - 20) continue;
    for (let ch = 0; ch < 3; ch++) { const d = same.data[p + ch] - sameLegacy.data[p + ch]; dist += d * d; dn++; }
  }
  check('same-brightness patch undistorted', Math.sqrt(dist / dn) < 3,
    `harmonised vs legacy RMSE on uniform wall=${Math.sqrt(dist / dn).toFixed(2)}`);
}

console.log(failed ? `\n${failed} FAILURES` : '\nALL PASS');
process.exit(failed ? 1 : 0);
