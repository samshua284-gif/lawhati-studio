// 0.6.0, Hilal's video: «عندما اريد النزول للاسفل تتحرك
// الكلمات» — vertical swipe over unselected words scrolled the
// words instead of the page. Prove the separation: unselected
// vertical swipe = page scroll (element + selection unchanged),
// tap selects, selected drag moves every direction, horizontal/
// diagonal unselected drag selects+moves (0.5.8), mouse drags.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { classifyPressGesture, createPressGate, pageScrollTop, scrollMomentumTravel, GESTURE_THRESHOLD_PX } from '../src/editor/scrollGesture.js';

let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };

// Classifier matrix.
for (const dy of [-300, -80, -25, 25, 80, 300]) {
  ok(classifyPressGesture({ dx: 0, dy }) === 'scroll', `unselected vertical ${dy} scrolls`);
  ok(classifyPressGesture({ dx: 4, dy }) === 'scroll', `unselected near-vertical ${dy} scrolls`);
  ok(classifyPressGesture({ dx: 0, dy, wasSelected: true }) === 'drag', `selected vertical ${dy} drags`);
  ok(classifyPressGesture({ dx: 0, dy, isTouch: false }) === 'drag', `mouse vertical ${dy} drags`);
}
for (const [dx, dy] of [[60, 0], [-60, 0], [60, 40], [-60, -40], [40, 60], [0, 0]]) {
  const want = (dx === 0 && dy === 0) ? 'pending' : 'drag';
  ok(classifyPressGesture({ dx, dy }) === want, `unselected ${dx},${dy} -> ${want}`);
}
ok(classifyPressGesture({ dx: 2, dy: GESTURE_THRESHOLD_PX - 1 }) === 'pending', 'small move pending (tap)');
ok(classifyPressGesture({ dx: 2, dy: -9 }) === 'pending', 'small up pending');

// Gate: slow vertical swipe on unselected words (his video pace,
// seconds) still scrolls; sticky; scrollTop follows finger.
{
  const g = createPressGate({ wasSelected: false, isTouch: true, start: { x: 200, y: 600 }, startScrollY: 500 });
  ok(g.move({ x: 200, y: 595 }, 100) === 'pending', 'gate pending at 5px');
  ok(g.move({ x: 202, y: 560 }, 900) === 'scroll', 'slow vertical swipe scrolls');
  ok(g.scrollTop({ x: 202, y: 560 }) === 540, 'finger up 40 -> page down 40');
  ok(g.move({ x: 320, y: 560 }, 1200) === 'scroll', 'scroll sticky even if finger turns');
  const done = g.end(1300);
  ok(done.kind === 'scroll', 'gate ends scroll, no element commit');
}
// Gate: tap on unselected words selects (pending at end).
{
  const g = createPressGate({ wasSelected: false, isTouch: true, start: { x: 200, y: 600 }, startScrollY: 0 });
  g.move({ x: 203, y: 602 }, 80);
  ok(g.end(120).kind === 'pending', 'tap stays pending -> select');
}
// Gate: selected sentence drags vertical immediately, all directions.
for (const [dx, dy] of [[0, -80], [0, 80], [-80, 0], [80, 0], [50, 50], [-50, -50]]) {
  const g = createPressGate({ wasSelected: true, isTouch: true, start: { x: 200, y: 600 }, startScrollY: 500 });
  ok(g.kind === 'drag' && g.move({ x: 200 + dx, y: 600 + dy }, 100) === 'drag', `selected drag ${dx},${dy}`);
}
// Gate: unselected horizontal drag selects+moves same gesture.
{
  const g = createPressGate({ wasSelected: false, isTouch: true, start: { x: 200, y: 600 }, startScrollY: 0 });
  ok(g.move({ x: 260, y: 610 }, 150) === 'drag', 'unselected horizontal drags');
}
// Page scroll math + momentum.
ok(pageScrollTop(500, -120) === 620, 'swipe up scrolls page down');
ok(pageScrollTop(500, 120) === 380, 'swipe down reveals top');
ok(pageScrollTop(50, 120) === 0, 'clamped at top');
ok(scrollMomentumTravel(-0.1) === 0, 'slow release no momentum');
ok(scrollMomentumTravel(-1) === 180, 'flick up momentum down-page');
ok(scrollMomentumTravel(1) === -180, 'flick down momentum up-page');
ok(Math.abs(scrollMomentumTravel(-50)) <= 900, 'momentum capped');

// Wiring: gate in picture/signature, shape and text paths;
// selection deferred until drag/tap; scroll suppresses tap-pick;
// touch transfer deferred except back-rect; empty board scrolls.
const dc = readFileSync(new URL('../src/editor/DesignCanvas.jsx', import.meta.url), 'utf8');
ok((dc.match(/createPressGate\(/g) || []).length >= 4, 'gate wired picture+shape+text+fallback');
ok(dc.includes('wasSelected:selected,isTouch:!!t0'), 'picture/signature gate by selection');
ok(dc.includes('wasSelected:selected===item.id'), 'text gate by selection');
ok(dc.includes('wasSelected:selected===shape.id'), 'shape gate by selection');
ok(dc.includes("if(done.kind==='pending')onPick();"), 'picture tap selects');
ok(dc.includes("if(done.kind==='pending'){setSelected(item.id);if(selected!==item.id)onTapItem?.(item.id);}"), 'unselected text tap selects + opens editor (0.6.8); selected handles-box tap stays (0.7.3)');
ok(dc.includes("if(done.kind==='pending'){setSelected(shape.id);if(selected!==shape.id)onTapItem?.(shape.id);}"), 'shape tap selects');
ok(dc.includes('suppressPickRef'), 'scroll suppresses tap-pick');
ok(dc.includes("tname!=='back'"), 'back-rect transfer preserved (0.5.7)');
ok(dc.includes('startScrollFallback'), 'locked/frozen press scrolls page');
ok(dc.includes("if(!panMode&&!onStage&&!tapSelectId&&!tapDeselect)return;"), 'empty-board/board-cover swipe scrolls in move mode (0.7.32)');
ok(dc.includes('applyScrollMomentum(done.velocityY)'), 'scroll momentum applied');
console.log(`test-scroll-gesture: ${n} PASS`);
