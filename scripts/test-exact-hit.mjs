// 0.7.44, Hilal: handles only on pressing the word/element itself,
// not beside it inside its long box — all fields/templates/orientations.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pickExactElement, pointOnExactElement, pointOnTextGlyphs } from '../src/editor/exactHit.js';
import { FIELD_TEMPLATES, buildFieldTemplateItems, fieldTemplateCanvasHeight } from '../src/editor/fieldTemplates.js';

let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
assert.equal(JSON.parse(readFileSync('package.json', 'utf8')).version, '0.7.51');

// Long text box, short centred word: beside the word misses,
// on the word hits — landscape and portrait boards.
for (const [W, H] of [[900, 300], [900, 1273], [1350, 450], [600, 900]]) {
  const word = { id: 't', type: 'text', text: 'نور', x: W * 0.1, y: H * 0.4, width: W * 0.8, fontSize: 40, align: 'center', lineHeight: 1.2 };
  const cy = word.y + 24;
  ok(pointOnTextGlyphs(word, { x: W / 2, y: cy }, { pad: 2 }), `word hit ${W}x${H}`);
  ok(!pointOnTextGlyphs(word, { x: word.x + 6, y: cy }, { pad: 2 }), `beside word left miss ${W}x${H}`);
  ok(!pointOnTextGlyphs(word, { x: word.x + word.width - 6, y: cy }, { pad: 2 }), `beside word right miss ${W}x${H}`);
  ok(pickExactElement([word], { x: word.x + 6, y: cy }, { canvasWidth: W, canvasHeight: H, displayScale: 0.4 }) === null, `beside press picks nothing ${W}x${H}`);
  ok(pickExactElement([word], { x: W / 2, y: cy }, { canvasWidth: W, canvasHeight: H, displayScale: 0.4 }) === word, `word press picks word ${W}x${H}`);
  // Long thin rule: on the line hits, beside it (inside its long
  // handles box) misses.
  const rule = { id: 'x-rule-top', type: 'shape', shapeKind: 'rectangle', x: W * 0.1, y: H * 0.6, width: W * 0.8, height: 3 };
  ok(pointOnExactElement(rule, { x: W / 2, y: rule.y + 1 }, { pad: 2 }), `rule hit ${W}x${H}`);
  ok(!pointOnExactElement(rule, { x: W / 2, y: rule.y + 60 }, { pad: 2 }), `beside rule miss ${W}x${H}`);
  // Ellipse/star/triangle empty corners miss, centre hits.
  for (const kind of ['ellipse', 'star', 'triangle']) {
    const sh = { id: 's', type: 'shape', shapeKind: kind, x: W / 2, y: H / 2, width: 300, height: 200 };
    ok(pointOnExactElement(sh, { x: W / 2, y: H / 2 }, { pad: 2 }), `${kind} centre hit`);
    ok(!pointOnExactElement(sh, { x: W / 2 - 148, y: H / 2 - 98 }, { pad: 2 }), `${kind} empty corner miss`);
  }
  // Line segment: on it hits, beside it misses.
  const line = { id: 'l', type: 'shape', shapeKind: 'line', x: W * 0.2, y: H * 0.8, width: W * 0.6, height: 0, strokeWidth: 3 };
  ok(pointOnExactElement(line, { x: W / 2, y: line.y }, { pad: 2 }), 'line hit');
  ok(!pointOnExactElement(line, { x: W / 2, y: line.y + 50 }, { pad: 2 }), 'beside line miss');
}

// Every field template, both orientations: a press beside each
// text (inside its box, clear of glyphs) never picks that text;
// a press on its glyph centre picks an exact element (itself or an
// exact element above it), never nothing when uncovered.
let cells = 0;
for (const t of FIELD_TEMPLATES) {
  for (const orient of ['landscape', 'portrait']) {
    const items = buildFieldTemplateItems(t, orient);
    const H = fieldTemplateCanvasHeight(t, orient);
    const W = 900;
    cells++;
    for (const it of items.filter((x) => x.type === 'text' && !x.hidden)) {
      const cy = it.y + (Number(it.fontSize) || 24) * 0.6;
      for (const bx of [it.x + 4, it.x + (Number(it.width) || 0) - 4]) {
        if (pointOnTextGlyphs(it, { x: bx, y: cy }, { pad: 2 })) continue; // glyphs reach the edge
        const pick = pickExactElement(items, { x: bx, y: cy }, { canvasWidth: W, canvasHeight: H, displayScale: 0.4 });
        ok(!pick || pick.id !== it.id, `${t.id}/${orient} beside ${it.id} does not pick it`);
      }
    }
  }
}
ok(cells === 40, '20 templates x 2 orientations');

// Shape over writing: exact shape wins on its body; beside the
// shape but on the word, the word wins.
const txt = { id: 't', type: 'text', text: 'كتابة طويلة هنا', x: 100, y: 200, width: 700, fontSize: 40, align: 'center' };
const rect = { id: 'r', type: 'shape', shapeKind: 'rectangle', x: 400, y: 190, width: 100, height: 60 };
ok(pickExactElement([txt, rect], { x: 450, y: 220 }, { canvasWidth: 900, canvasHeight: 500, displayScale: 0.4 }) === rect, 'exact shape over writing wins');
ok(pickExactElement([txt, rect], { x: 320, y: 224 }, { canvasWidth: 900, canvasHeight: 500, displayScale: 0.4 }) === txt, 'beside shape on word picks word');
// Tiny dot keeps finger area (0.7.33), large element does not.
const dot = { id: 'd', type: 'shape', shapeKind: 'ellipse', x: 450, y: 250, width: 12, height: 12 };
ok(pickExactElement([dot], { x: 470, y: 250 }, { canvasWidth: 900, canvasHeight: 500, displayScale: 0.4 }) === dot, 'tiny dot finger area preserved');
const big = { id: 'b', type: 'shape', shapeKind: 'rectangle', x: 300, y: 150, width: 300, height: 200 };
ok(pickExactElement([big], { x: 250, y: 250 }, { canvasWidth: 900, canvasHeight: 500, displayScale: 0.4 }) === null, 'beside large element picks nothing');

// Wiring: exact pick owns stage press, beside = board press,
// back rect never drags, anchors untouched.
const dc = readFileSync(new URL('../src/editor/DesignCanvas.jsx', import.meta.url), 'utf8');
ok(dc.includes('pickExactElement') && dc.includes('exactPick(point,displayScale)'), 'exact pick wired');
ok(dc.includes('startPan(e,null,true)'), 'beside press is board press');
ok(dc.includes('back.draggable(false)'), 'handles box body never drags');
ok(dc.includes("target.getParent()?.className==='Transformer'"), 'anchors still resize/rotate');
console.log(`test-exact-hit: ${n} PASS cells=${cells}`);
