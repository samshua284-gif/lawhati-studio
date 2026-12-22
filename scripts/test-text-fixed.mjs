// 0.5.8, Hilal: «مربع المقابض في الكلمات بعض احيان لايحرك
// الكلمه من موضعها الا بتكبير وتصغير ارجو تطبيقه على كل
// الاوضاع ان تتحرك الجمله بضغط داخل مربع الكلمات وسحبه في
// كل الاتجاهات». Prove: pressing anywhere inside the words
// box (centre/body/border, selected or not) drags the sentence
// in all 8 directions at every zoom, both orientations, every
// writing position (default, 39 activity + 5 paper templates,
// added text); pan/locked/frozen/hidden never move it; handles
// still resize/rotate; shape-over-writing and selection
// transfer preserved.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TEXT_BODY_DRAGGABLE, textBoxHeight, pointOnTextBorder, pointInTextBox, canMoveTextByBody, pickTextAtPoint, dragTextPosition } from '../src/editor/textFixed.js';
import { TEMPLATE_VARIANTS, PAPER_TEMPLATES, buildActivityTemplateItems, buildPaperTemplateItems, paperTemplateCanvasHeight } from '../src/editor/templates.js';
import { pickShapeDragTarget } from '../src/editor/shapeDrag.js';
import { frozenActive } from '../src/editor/imageFreeze.js';

let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
ok(TEXT_BODY_DRAGGABLE === false, 'text body moves by custom path, not Konva draggable');

const sets = [];
sets.push({ label: 'default', items: [
  { id: 'brand', type: 'text', text: 'اسم المحل', x: 180, y: 70, width: 540, fontSize: 100, lineHeight: 1.2 },
  { id: 'sub', type: 'text', text: 'نشاط', x: 180, y: 185, width: 540, fontSize: 35, lineHeight: 1.2 },
  { id: 'added', type: 'text', text: 'نص جديد', x: 280, y: 120, width: 340, fontSize: 42, lineHeight: 1.2 },
], H: 500 });
for (const t of TEMPLATE_VARIANTS) sets.push({ label: t.id, items: buildActivityTemplateItems(t), H: 500 });
for (const t of PAPER_TEMPLATES) sets.push({ label: t.id, items: buildPaperTemplateItems(t, {}), H: paperTemplateCanvasHeight(t) });
ok(sets.length === 1 + 39 + 5, 'all template sets covered');

const BAND = 47; // 18 screen px at phone display scale ~0.38
for (const { label, items, H } of sets) {
  for (const W of [900, 900]) for (const boardH of [H, 500]) { // portrait + landscape boards
    for (const it of items.filter(x => x.type === 'text')) {
      const h = textBoxHeight(it);
      const centre = { x: it.x + it.width / 2, y: it.y + h / 2 };
      // Inside the box: centre, body and border all drag, with
      // or without the handles box already shown.
      ok(pointInTextBox(it, centre), `${label}/${it.id} centre inside box`);
      ok(canMoveTextByBody(it, centre, {}), `${label}/${it.id} unselected centre drags`);
      ok(canMoveTextByBody(it, centre, { pad: BAND }), `${label}/${it.id} selected centre drags`);
      const edge = { x: it.x + 2, y: it.y + h / 2 };
      ok(pointOnTextBorder(it, edge, BAND), `${label}/${it.id} edge is border`);
      ok(canMoveTextByBody(it, edge, {}), `${label}/${it.id} border drags`);
      ok(!canMoveTextByBody(it, centre, { panMode: true }), `${label}/${it.id} pan mode pans view`);
      ok(!canMoveTextByBody({ ...it, locked: true }, centre, {}), `${label}/${it.id} locked fixed`);
      ok(!canMoveTextByBody({ ...it, hidden: true }, centre, {}), `${label}/${it.id} hidden fixed`);
      ok(!canMoveTextByBody(it, centre, { isFrozen: () => true }), `${label}/${it.id} frozen fixed`);
      ok(!canMoveTextByBody(it, { x: it.x - BAND - 50, y: centre.y }, { pad: 4 }), `${label}/${it.id} outside box no drag`);
      // Body drag follows finger, clamped inside board, x/y only.
      const ds = 0.38, orig = { x: it.x, y: it.y };
      const pos = dragTextPosition({ x: 100, y: 100 }, { x: 140, y: 60 }, orig, it, W, boardH, ds);
      ok(pos.x >= 0 && pos.x + it.width <= W + 0.01, `${label}/${it.id} drag x inside board`);
      ok(pos.y >= 0 && pos.y + Math.min(h, boardH) <= boardH + Math.max(0, h - boardH) + 0.01, `${label}/${it.id} drag y clamped`);
      const far = dragTextPosition({ x: 0, y: 0 }, { x: 99999, y: 99999 }, orig, it, W, boardH, ds);
      ok(far.x + it.width <= W + 0.01 && far.y <= Math.max(0, boardH - h) + 0.01, `${label}/${it.id} far drag clamped`);
    }
  }
}
// Multi-line + rotated writing: border follows rotation, body fixed.
const menu = { id: 'm', type: 'text', text: 'أ\nب\nج', x: 80, y: 340, width: 740, fontSize: 25, lineHeight: 1.2 };
ok(textBoxHeight(menu) === 90, 'multi-line height counts every line');
const rot = { id: 'r', type: 'text', text: 'مائل', x: 450, y: 200, width: 300, fontSize: 40, lineHeight: 1.2, rotation: 90 };
ok(pointOnTextBorder(rot, { x: 448, y: 350 }, BAND), 'rotated border hit');
ok(canMoveTextByBody(rot, { x: 448, y: 350 }, {}), 'rotated centre drags unselected');
// All 8 directions, every zoom (display scale), both board
// orientations: exact finger-following delta, no zoom change.
const sentence = { id: 'w', type: 'text', text: 'جملة', x: 300, y: 600, width: 300, fontSize: 40, lineHeight: 1.2 };
for (const [bw, bh] of [[900, 500], [900, 1620]]) {
  const orig = { x: 300, y: Math.min(600, bh - 200) };
  for (const zoom of [1, 1.25, 1.5, 2, 4]) {
    const ds = 0.38 * zoom;
    for (const [dx, dy] of [[40,0],[-40,0],[0,40],[0,-40],[40,40],[-40,40],[40,-40],[-40,-40]]) {
      const pos = dragTextPosition({ x: 100, y: 100 }, { x: 100 + dx, y: 100 + dy }, orig, sentence, bw, bh, ds);
      ok(Math.abs(pos.x - (orig.x + dx / ds)) < 0.01 && Math.abs(pos.y - (orig.y + dy / ds)) < 0.01,
        `drag ${dx},${dy} zoom ${zoom} board ${bw}x${bh} exact`);
    }
  }
}
// Screenshot geometry: wide short box at 150% vertical, centre
// press (dead zone under 0.4.7) now drags.
const shot = { id: 'shot', type: 'text', text: 'جملة قصيرة', x: 200, y: 1200, width: 500, fontSize: 42, lineHeight: 1.2 };
ok(canMoveTextByBody(shot, { x: 450, y: 1225 }, {}), 'screenshot centre press drags');
// Topmost text wins inside its box even over a later image;
// locked/frozen text is skipped.
const under = { id: 'img', type: 'image', x: 200, y: 1150, width: 500, height: 200 };
ok(pickTextAtPoint([shot, under], { x: 450, y: 1225 }, {}) === shot, 'words box press picks writing');
ok(pickTextAtPoint([{ ...shot, locked: true }], { x: 450, y: 1225 }, {}) === null, 'locked writing not picked');
ok(pickTextAtPoint([shot], { x: 450, y: 1225 }, { panMode: true }) === null, 'pan mode picks no writing');
// Shapes still drag by body over writing; frozen image tap-through.
const shape = { id: 's', type: 'shape', shapeKind: 'rectangle', x: 350, y: 200, width: 200, height: 120 };
const txt = { id: 't', type: 'text', x: 300, y: 220, width: 300, fontSize: 28, text: 'كتابة' };
ok(pickShapeDragTarget([txt, shape], { x: 450, y: 260 }, { selectedId: 's', targetId: 't', canvasWidth: 900, canvasHeight: 500 }) === shape, 'shape body drag preserved');
const frozenImg = { id: 'i', type: 'image', frozen: true };
ok(frozenActive(frozenImg, new Set()) === true, 'frozen image tap-through preserved');
// Wiring: body fixed select-only, border custom drag, back proxy
// disabled for text, anchors/transform + pan untouched.
const dc = readFileSync(new URL('../src/editor/DesignCanvas.jsx', import.meta.url), 'utf8');
ok(dc.includes('draggable={TEXT_BODY_DRAGGABLE}'), 'custom text drag wired, not Konva draggable');
ok(!dc.includes('draggable={!panMode&&!it.locked}'), 'old text body drag gone');
ok(dc.includes('canMoveTextByBody') && dc.includes('pickTextAtPoint') && dc.includes('dragTextPosition'), 'inside-box drag wired');
ok(dc.includes('startTextDrag(e,exact)'), '0.7.44: press on the word itself drags same gesture; beside it does not');
ok(dc.includes('setSelected(item.id);'), 'drag selects the sentence');
ok(dc.includes("exact.type==='shape'&&startShapeDrag(e)"), 'shape-over-writing preserved by exact pick');
ok(dc.includes('back.draggable(false)'), '0.7.44: transformer back never drags (beside press)');
ok(dc.includes("tname!=='back'"), 'anchors still resize/rotate');
ok(dc.includes('onTransformEnd={e=>{const n=e.target;const st=textTransformRef.current'), 'text transform commit preserved');
ok(dc.includes('if(panMode)return false'), 'pan mode untouched');
ok(dc.includes('patch(item.id,{x:last.x,y:last.y})'), 'body commit x/y only');
console.log(`test-text-fixed: ${n} PASS`);
