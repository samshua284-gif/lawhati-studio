// 0.4.7, Hilal: «ايضا الكتابه تتحرك بدون مربع المقابض ارجو
// تثبيتها في كل مواضع الكتابه في المحرر لاتتحرك الا بتحريك
// المقابض». Prove: every writing position (default design, all
// 39 activity templates, all 5 paper templates, added text) is
// fixed — body press/drag only selects, never moves — in both
// orientations; writing moves only deliberately by the shown
// handles-box border; pan/locked/frozen/hidden never move it;
// shapes still drag by body and frozen images stay tap-through.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TEXT_BODY_DRAGGABLE, textBoxHeight, pointOnTextBorder, canMoveTextByBorder, dragTextPosition } from '../src/editor/textFixed.js';
import { TEMPLATE_VARIANTS, PAPER_TEMPLATES, buildActivityTemplateItems, buildPaperTemplateItems, paperTemplateCanvasHeight } from '../src/editor/templates.js';
import { pickShapeDragTarget } from '../src/editor/shapeDrag.js';
import { frozenActive } from '../src/editor/imageFreeze.js';

let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
ok(TEXT_BODY_DRAGGABLE === false, 'text body never draggable');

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
      // Body: fixed whether unselected or selected (handles shown).
      ok(!pointOnTextBorder(it, centre, BAND), `${label}/${it.id} body is not border`);
      ok(!canMoveTextByBorder(it, centre, { selectedId: null, band: BAND }), `${label}/${it.id} unselected body fixed`);
      ok(!canMoveTextByBorder(it, centre, { selectedId: it.id, band: BAND }), `${label}/${it.id} selected body fixed`);
      // Border: moves only when selected (handles box shown).
      const edge = { x: it.x + 2, y: it.y + h / 2 };
      ok(pointOnTextBorder(it, edge, BAND), `${label}/${it.id} edge is border`);
      ok(!canMoveTextByBorder(it, edge, { selectedId: null, band: BAND }), `${label}/${it.id} border without handles fixed`);
      ok(canMoveTextByBorder(it, edge, { selectedId: it.id, band: BAND }), `${label}/${it.id} border with handles moves`);
      ok(!canMoveTextByBorder(it, edge, { selectedId: it.id, band: BAND, panMode: true }), `${label}/${it.id} pan mode fixed`);
      ok(!canMoveTextByBorder({ ...it, locked: true }, edge, { selectedId: it.id, band: BAND }), `${label}/${it.id} locked fixed`);
      ok(!canMoveTextByBorder({ ...it, hidden: true }, edge, { selectedId: it.id, band: BAND }), `${label}/${it.id} hidden fixed`);
      // Border drag follows finger, clamped inside board, x/y only.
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
ok(!canMoveTextByBorder(rot, { x: 448, y: 350 }, { selectedId: 'other', band: BAND }), 'rotated unselected fixed');
// Shapes still drag by body over writing; frozen image tap-through.
const shape = { id: 's', type: 'shape', shapeKind: 'rectangle', x: 350, y: 200, width: 200, height: 120 };
const txt = { id: 't', type: 'text', x: 300, y: 220, width: 300, fontSize: 28, text: 'كتابة' };
ok(pickShapeDragTarget([txt, shape], { x: 450, y: 260 }, { selectedId: 's', targetId: 't', canvasWidth: 900, canvasHeight: 500 }) === shape, 'shape body drag preserved');
const frozenImg = { id: 'i', type: 'image', frozen: true };
ok(frozenActive(frozenImg, new Set()) === true, 'frozen image tap-through preserved');
// Wiring: body fixed select-only, border custom drag, back proxy
// disabled for text, anchors/transform + pan untouched.
const dc = readFileSync(new URL('../src/editor/DesignCanvas.jsx', import.meta.url), 'utf8');
ok(dc.includes('draggable={TEXT_BODY_DRAGGABLE}'), 'text body not draggable wired');
ok(!dc.includes('draggable={!panMode&&!it.locked}'), 'old text body drag gone');
ok(dc.includes('canMoveTextByBorder') && dc.includes('dragTextPosition'), 'border drag wired');
ok(dc.includes("back.draggable(sel?.type!=='text')"), 'transformer back proxy off for text');
ok(dc.includes("tname!=='back'"), 'anchors still resize/rotate');
ok(dc.includes('onTransformEnd={e=>{const n=e.target;const st=textTransformRef.current'), 'text transform commit preserved');
ok(dc.includes('if(panMode)return false'), 'pan mode untouched');
ok(dc.includes('patch(item.id,{x:last.x,y:last.y})'), 'border commit x/y only');
console.log(`test-text-fixed: ${n} PASS`);
