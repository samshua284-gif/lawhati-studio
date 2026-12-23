// 0.7.45, Hilal «هذا العنصر عند تحريكه لتبديل موضعه يتمدد»
// (classic banner, thin rule selected at 100%): the anchors'
// invisible 30px hit band lies on the element body, so a press
// meant to move grabbed an anchor and stretched the element.
// The visible square resizes; the body moves; the band off the
// body still resizes; thin-axis centre anchors always move;
// the rotater always rotates. Every field template, both
// orientations, and a body drag patches x/y only.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { anchorPressAction as apa } from '../src/editor/exactHit.js';
const anchorPressAction = (o) => apa(o.anchorName, o.press, o.anchorCentre,
  o.anchorSize ?? 11, o.item, o.displayScale, o.onBody) ? 'move'
  : o.anchorName === 'rotater' ? 'rotate' : 'resize';
import { dragShapePosition } from '../src/editor/shapeDrag.js';
import { FIELD_TEMPLATES, buildFieldTemplateItems,
  fieldTemplateCanvasHeight } from '../src/editor/fieldTemplates.js';

let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
assert.equal(JSON.parse(readFileSync('package.json', 'utf8')).version, '0.7.48');

const ANCHORS = ['top-left', 'top-center', 'top-right', 'middle-right',
  'bottom-right', 'bottom-center', 'bottom-left', 'middle-left'];
const centre = { x: 200, y: 100 };

// His case: thin horizontal rule, press on the line inside an
// anchor's invisible band but off its visible square -> move.
const rule = { id: 'x-rule-top', type: 'shape', shapeKind: 'line',
  x: 300, y: 120, width: 300, height: 1, strokeWidth: 3 };
for (const name of ANCHORS) {
  ok(anchorPressAction({ anchorName: name, press: { x: 212, y: 100 },
    anchorCentre: centre, anchorSize: 11, onBody: true, item: rule,
    displayScale: 0.78 }) === 'move', `rule body in ${name} band moves`);
  ok(anchorPressAction({ anchorName: name, press: { x: 200, y: 86 },
    anchorCentre: centre, anchorSize: 11, onBody: false, item: rule,
    displayScale: 0.78 }) === 'resize', `rule ${name} band off body resizes`);
}
// Visible end/corner squares still resize the rule's width;
// centre squares on the thin axis move (they resize nothing).
for (const name of ['top-left', 'middle-left', 'bottom-left',
  'top-right', 'middle-right', 'bottom-right']) {
  ok(anchorPressAction({ anchorName: name, press: centre,
    anchorCentre: centre, anchorSize: 11, onBody: true, item: rule,
    displayScale: 0.78 }) === 'resize', `rule visible ${name} resizes`);
}
for (const name of ['top-center', 'bottom-center']) {
  ok(anchorPressAction({ anchorName: name, press: centre,
    anchorCentre: centre, anchorSize: 11, onBody: true, item: rule,
    displayScale: 0.78 }) === 'move', `rule visible ${name} moves`);
}
// Vertical thin line: middle-left/right move, ends resize.
const vline = { ...rule, id: 'v', width: 1, height: 300 };
for (const name of ['middle-left', 'middle-right']) {
  ok(anchorPressAction({ anchorName: name, press: centre,
    anchorCentre: centre, anchorSize: 11, onBody: true, item: vline,
    displayScale: 0.78 }) === 'move', `vertical line ${name} moves`);
}
ok(anchorPressAction({ anchorName: 'rotater', press: centre,
  anchorCentre: centre, onBody: true, item: rule }) === 'rotate',
  'rotater rotates');
// Plain shape/text/image: body in band moves, visible square
// and off-body band resize.
for (const item of [
  { id: 'r', type: 'shape', shapeKind: 'rectangle', x: 100, y: 100, width: 300, height: 120 },
  { id: 't', type: 'text', x: 100, y: 100, width: 500, fontSize: 40 },
  { id: 'i', type: 'image', x: 100, y: 100, width: 300, height: 200 },
]) {
  for (const name of ANCHORS) {
    ok(anchorPressAction({ anchorName: name, press: { x: 213, y: 100 },
      anchorCentre: centre, anchorSize: 11, onBody: true, item,
      displayScale: 0.5 }) === 'move', `${item.type} body in ${name} band moves`);
    ok(anchorPressAction({ anchorName: name, press: centre,
      anchorCentre: centre, anchorSize: 11, onBody: true, item,
      displayScale: 0.5 }) === 'resize', `${item.type} visible ${name} resizes`);
    ok(anchorPressAction({ anchorName: name, press: { x: 200, y: 85 },
      anchorCentre: centre, anchorSize: 11, onBody: false, item,
      displayScale: 0.5 }) === 'resize', `${item.type} ${name} off body resizes`);
  }
}

// Every field template x both orientations: every shape's body
// press in an anchor band classifies as move, and the body-drag
// geometry patches x/y only — width/height never stretch.
let cells = 0;
for (const t of FIELD_TEMPLATES) {
  for (const orient of ['landscape', 'portrait']) {
    cells++;
    const H = fieldTemplateCanvasHeight(t, orient);
    const items = buildFieldTemplateItems(t, orient);
    for (const it of items.filter((x) => x.type === 'shape' && !x.hidden)) {
      ok(anchorPressAction({ anchorName: 'middle-right',
        press: { x: 214, y: 100 }, anchorCentre: centre, anchorSize: 11,
        onBody: true, item: it, displayScale: 0.5 }) === 'move',
        `${t.id}/${orient} ${it.id} body press moves`);
      const moved = dragShapePosition({ x: 0, y: 0 }, { x: 40, y: 25 },
        { x: it.x, y: it.y }, it, 900, H, 0.5);
      ok(Object.keys(moved).sort().join(',') === 'x,y',
        `${t.id}/${orient} ${it.id} drag patches x/y only`);
    }
  }
}
ok(cells === 40, '20 templates x 2 orientations');

// Wiring: anchor branch classifies, stops the transform, and
// runs the body-drag paths; beside/off-body anchors untouched.
const dc = readFileSync(new URL('../src/editor/DesignCanvas.jsx', import.meta.url), 'utf8');
ok(dc.includes('anchorPressAction(tname,'), 'anchor press classified');
ok(dc.includes('trRef.current?.stopTransform?.()'), 'started transform stopped');
ok(dc.includes('startTextDrag(e,exactA,true)'), 'word body in band moves');
ok(dc.includes('startShapeDrag(e,true)'), 'shape body in band moves');
ok(dc.includes("nodeA.fire(e.evt?.touches?.[0]?'touchstart':'mousedown'"),
  'image body in band moves');
console.log(`test-move-not-stretch: ${n} PASS cells=${cells}`);
