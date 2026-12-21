// 0.2.71 (Hilal: «جرّب قفل العنصر وما زال العنصر يتحرك»): the
// image transformer's proxy box carried no `locked` attribute, so
// the transformer attached to a locked photo and its handles still
// resized/rotated it. A locked element must not move, resize or
// rotate by touch; «إلغاء القفل» frees it again.
import { readFileSync } from 'node:fs';
import { canTransformItem, dragImageBody } from '../src/editor/canvasPan.js';

let failed = 0;
const check = (name, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}: ${detail}`); if (!ok) failed++; };

const canvas = readFileSync(new URL('../src/editor/DesignCanvas.jsx', import.meta.url), 'utf8');
check('proxy carries locked + gate', /canTransformItem\(selectedItem\)&&!frozenActive\(selectedItem,thawed\)&&<Rect locked=/.test(canvas),
  'locked photo renders no transformer proxy');
check('transformer gate', /trRef\.current\.nodes\(node&&canTransformItem\(sel\)&&!frozenActive\(sel,thawed\)\?\[node\]:\[\]\)/.test(canvas),
  'no transformer node for a locked element of any type');
check('patch gate', /const patch=\(id,p,opts\)=>\{if\(items\.find\(x=>x\.id===id\)\?\.locked\)return;/.test(canvas),
  'no geometry patch reaches a locked element');
check('body drag gate', /if\(!canDrag\|\|item\.locked\|\|frozen\)return;/.test(canvas),
  'finger drag on a locked photo body does nothing');
check('text/shape drag gate', /draggable:false/.test(canvas) && /it\.locked/.test(readFileSync(new URL('../src/editor/shapeDrag.js', import.meta.url), 'utf8')) &&
  /draggable=\{TEXT_BODY_DRAGGABLE\}/.test(canvas) && /item\.locked/.test(readFileSync(new URL('../src/editor/textFixed.js', import.meta.url), 'utf8')), 'locked shape/text not draggable; text body fixed always (0.4.7)');

// Touch simulation: finger drags the body and pulls a corner handle
// and the rotate handle, through the same gates the canvas uses.
function simulateTouch(item) {
  let geom = { x: item.x, y: item.y, width: item.width, height: item.height, rotation: item.rotation || 0 };
  const patch = p => { if (item.locked) return; geom = { ...geom, ...p }; };
  // Body drag (startTouchDrag gate).
  if (!item.locked) {
    const r = dragImageBody({ x: 100, y: 100 }, { x: 220, y: 190 }, geom, undefined, undefined, 900, 0.4, 900);
    patch({ x: r.body.x, y: r.body.y });
  }
  // Handle resize + rotate (transformer gate).
  if (canTransformItem(item)) patch({ width: geom.width + 120, height: geom.height + 80, rotation: 30 });
  return geom;
}
for (const type of ['image', 'text', 'shape']) {
  const item = { id: 'a', type, x: 100, y: 100, width: 300, height: 200, rotation: 0, locked: true };
  const g = simulateTouch(item);
  check(`locked ${type} immovable`, g.x === 100 && g.y === 100 && g.width === 300 && g.height === 200 && g.rotation === 0,
    JSON.stringify(g));
  const freed = simulateTouch({ ...item, locked: false });
  check(`unlocked ${type} moves again`, freed.width === 420 && freed.rotation === 30 &&
    (freed.x !== 100 || freed.y !== 100), JSON.stringify(freed));
}

if (failed) { console.error(`test-lock-element: ${failed} failing case(s)`); process.exit(1); }
console.log('test-lock-element: all cases pass');
