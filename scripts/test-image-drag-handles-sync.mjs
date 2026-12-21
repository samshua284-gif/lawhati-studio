// 0.5.9, Hilal's video: «خروج الصوره من مربع المقابض وتحريكها»
// — the image separated from the handles box during drag, the
// box left behind empty, then caught up on release. Image and
// handles box must move together every frame, all directions,
// modes, zooms and orientations.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { handlesBoxForBody, bodyForProxyCentre } from '../src/editor/imageDragSync.js';
import { dragImageBody } from '../src/editor/canvasPan.js';

let checks = 0;
const near = (a, b, msg) => { assert.ok(Math.abs(a - b) < 1e-6, `${msg}: ${a} != ${b}`); checks++; };

// Simulated drag frames through the real body-drag geometry:
// at every intermediate finger position the handles box centre
// equals the body centre (never left behind), in 8 directions,
// both orientations, phone zoom scales, with/without rotation.
const boards = [
  { effW: 900, effH: 540 },   // landscape
  { effW: 900, effH: 1620 },  // portrait
  { effW: 1800, effH: 1000 }, // grown landscape frame
  { effW: 900, effH: 3600 },  // grown portrait frame
];
const scales = [0.16, 0.37, 0.5, 1];
const dirs = [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
for (const { effW, effH } of boards) {
  for (const scale of scales) {
    for (const rotation of [0, 30, -45, 90]) {
      const orig = { x: effW / 2 - 150, y: effH / 2 - 100, width: 300, height: 200 };
      for (const [dx, dy] of dirs) {
        for (let step = 1; step <= 10; step++) {
          const finger = { x: dx * step * 18, y: dy * step * 18 };
          const { body } = dragImageBody({ x: 0, y: 0 }, finger, orig, undefined, undefined, effH, scale, effW);
          const box = handlesBoxForBody(body, scale, effH, rotation, effW);
          near(box.centreX, body.x + body.width / 2, 'box centre x follows body');
          near(box.centreY, body.y + body.height / 2, 'box centre y follows body');
          near(box.x + box.width / 2, box.centreX, 'proxy centre x is body centre');
          near(box.y + box.height / 2, box.centreY, 'proxy centre y is body centre');
          assert.ok(box.width > 0 && box.height > 0, 'box never empty'); checks++;
          assert.ok(box.x >= body.x - 1e-6 && box.y >= body.y - 1e-6 &&
            box.x + box.width <= body.x + body.width + 1e-6 &&
            box.y + box.height <= body.y + body.height + 1e-6, 'box inside body edges'); checks++;
        }
      }
    }
  }
}

// Back-rect drag inverse: proxy centre -> clamped body, and the
// round trip returns the same centre (image stops with the box
// at frame edges instead of separating).
for (const { effW, effH } of boards) {
  for (const [cx, cy] of [[450, 270], [0, 0], [effW, effH], [-500, 9999], [effW / 2, effH / 2]]) {
    const body = bodyForProxyCentre(cx, cy, 300, 200, effW, effH);
    const box = handlesBoxForBody(body, 0.37, effH, 0, effW);
    near(box.centreX, body.x + 150, 'round-trip centre x');
    near(box.centreY, body.y + 100, 'round-trip centre y');
    assert.ok(body.x >= 0 && body.y >= 0 && body.x + 300 <= effW && body.y + 200 <= effH,
      'body clamped inside frame'); checks++;
  }
}

// Wiring: Picture move syncs checker + handles in the same
// handler that moves the image node; parent moves the proxy and
// force-updates the Transformer; back-rect drag syncs the image.
const src = readFileSync(new URL('../src/editor/DesignCanvas.jsx', import.meta.url), 'utf8');
assert.ok(src.includes("if(onBodyDragMove)onBodyDragMove(v,origRotation);"),
  'picture drag move syncs handles same frame'); checks++;
assert.ok(src.includes("stage.findOne('#'+item.id+'-checker')"),
  'checkerboard follows body'); checks++;
assert.ok(src.includes('const syncImageHandles=(id,body,rotation=0)=>{'),
  'parent sync helper exists'); checks++;
assert.ok(src.includes('proxyNode.x(box.centreX);proxyNode.y(box.centreY);'),
  'proxy moved to live body centre'); checks++;
assert.ok(src.includes("trRef.current?.forceUpdate?.();trRef.current?.getLayer()?.batchDraw();"),
  'transformer redrawn same frame'); checks++;
assert.ok(src.includes('onDragMove:e=>{') && src.includes('bodyForProxyCentre(e.target.x(),e.target.y()'),
  'back-rect drag carries image'); checks++;
assert.ok(src.includes('onBodyDragMove={(body,rotation)=>syncImageHandles(it.id,body,rotation)}'),
  'picture wired to sync'); checks++;
// Signature: invisible hit rect fills its box so pressing inside
// (on transparent gaps between ink) starts the same body drag,
// and the hit rect itself follows the body during the drag.
assert.ok(src.includes("item.signature&&<Rect id={item.id+'-hit'}"),
  'signature hit rect fills box'); checks++;
assert.ok(src.includes("stage.findOne('#'+item.id+'-hit')"),
  'signature hit rect follows body'); checks++;

console.log(`test-image-drag-handles-sync PASS (${checks} checks)`);
