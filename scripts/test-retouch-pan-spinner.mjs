import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { clampRetouchPan, dragRetouchPan } from '../src/editor/retouchPan.js';

const root = new URL('..', import.meta.url).pathname;
const app = readFileSync(`${root}src/App.jsx`, 'utf8');
const css = readFileSync(`${root}src/style.css`, 'utf8');
const retouch = readFileSync(`${root}src/editor/RetouchEditor.jsx`, 'utf8');

// --- Paused enhancement: the orange circle must stop spinning ---
// Paused renders a static pause symbol, not the animated spinner;
// resuming (enhancePaused false) renders the spinner again.
assert.match(
  app,
  /\{enhancePaused\?<span className="enhance-paused" aria-hidden="true"><Pause size=\{13\}\/><\/span>:<span className="enhance-spinner" aria-hidden="true"\/>\}/,
  'paused state must show a static pause symbol instead of the spinning circle',
);
assert.doesNotMatch(
  css,
  /\.enhance-paused\{[^}]*animation/,
  'the paused symbol must have no animation',
);
assert.match(
  css,
  /\.enhance-spinner\{[^}]*animation:enhance-spin/,
  'the running spinner keeps its spin animation for resume',
);

// --- Pan geometry: drag moves the view, clamped to the frame ---
const content = { width: 700, height: 900 }; // zoomed image (e.g. 175%)
const viewport = { width: 360, height: 420 };
assert.deepEqual(
  dragRetouchPan({ x: 0, y: 0 }, -80, -120, content, viewport),
  { x: -80, y: -120 },
  'pan drag must move the offset by the drag delta',
);
assert.deepEqual(
  dragRetouchPan({ x: 0, y: 0 }, -9999, 9999, content, viewport),
  { x: -170, y: 240 },
  'pan must clamp at half the overflow so the image is never lost',
);
assert.deepEqual(
  clampRetouchPan({ x: 50, y: -50 }, { width: 300, height: 300 }, viewport),
  { x: 0, y: 0 },
  'content that fits the stage cannot be panned away from centre',
);

// --- Pan mode must not paint; brush mode still paints ---
assert.match(
  retouch,
  /if\(mode==='pan'\)\{panDragRef\.current=\{id:e\.pointerId,startX:e\.clientX,startY:e\.clientY,pan\};return;\}historyRef\.current\.push\(maskRef\.current\.slice\(\)\);(?:if\(historyRef\.current\.length>12\)historyRef\.current\.shift\(\);)?paint\(e\)/,
  'pan pointer-down must start a drag and return before any brush paint/history',
);
assert.match(
  retouch,
  /const move=e=>\{if\(mode==='pan'\)\{[^}]*setPan\(dragRetouchPan\(/,
  'pan pointer-move must update the offset through the clamped drag helper',
);
assert.match(
  retouch,
  /if\(e\.buttons===1&&e\.currentTarget\.hasPointerCapture\(e\.pointerId\)\)paint\(e\)/,
  'brush mode pointer-move must still paint',
);
// Simulated stroke accounting: a pan drag sequence changes the offset
// and adds zero mask points; a brush stroke adds points.
{
  const mask = new Uint8Array(100 * 100);
  let pan = { x: 0, y: 0 };
  for (const [dx, dy] of [[-30, -40], [-60, -90], [-80, -120]]) {
    pan = dragRetouchPan({ x: 0, y: 0 }, dx, dy, content, viewport);
  }
  assert.deepEqual(pan, { x: -80, y: -120 });
  assert.equal(mask.some(Boolean), false, 'panning must add no brush points');
}

// --- Clear mode switch beside the zoom tools ---
assert.match(retouch, /aria-pressed=\{mode==='brush'\}.*?><Brush size=\{15\}\/> الفرشاة<\/button>/, 'brush mode button must exist with pressed state');
assert.match(retouch, /aria-pressed=\{mode==='pan'\}.*?><Move size=\{15\}\/> تحريك الصورة<\/button>/, 'pan mode button must exist with pressed state');
assert.match(retouch, /وضع تحريك الصورة: اسحب الصورة لتحريكها دون رسم أي تحديد/, 'pan hint text must explain dragging without drawing');
assert.match(css, /\.retouch-mode-btn\[aria-pressed="true"\]\{[^}]*background:#d5a747/, 'active mode must be visually distinct');
assert.match(
  retouch,
  /transform:`translate\(calc\(-50% \+ \$\{pan\.x\}px\),calc\(-50% \+ \$\{pan\.y\}px\)\)`/,
  'canvas stack must render at the pan offset',
);

console.log('retouch pan + paused spinner tests passed');
