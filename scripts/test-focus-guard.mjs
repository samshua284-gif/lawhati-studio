// 0.2.89: changing a value must never return focus (and the
// keyboard) to the text-writing box. Only a direct tap on the box,
// Tab navigation, or an explicit intent (new text / save dialog)
// may focus a text-entry field.
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { isTextEntry, installFocusGuard, markExplicitFocus, shouldAllowFocus } from '../src/editor/focusGuard.js';

let pass = 0;
const ok = (cond, label) => { assert.ok(cond, label); pass++; console.log('PASS', label); };

// --- classification: value controls are not text entry ---
ok(isTextEntry({ tagName: 'TEXTAREA' }), 'textarea is text entry');
ok(isTextEntry({ tagName: 'INPUT', type: 'text' }), 'text input is text entry');
ok(isTextEntry({ tagName: 'INPUT', type: 'number' }), 'number input is text entry');
ok(!isTextEntry({ tagName: 'INPUT', type: 'range' }), 'range slider is not text entry');
ok(!isTextEntry({ tagName: 'INPUT', type: 'color' }), 'colour input is not text entry');
ok(!isTextEntry({ tagName: 'INPUT', type: 'checkbox' }), 'checkbox is not text entry');
ok(!isTextEntry({ tagName: 'BUTTON' }), 'stepper button is not text entry');
ok(!isTextEntry({ tagName: 'SELECT' }), 'select is not text entry');

// --- simulated DOM ---
function fakeEl(tagName, type) {
  return {
    tagName, type, blurred: 0,
    blur() { this.blurred++; },
    closest() { return null; },
  };
}
const listeners = {};
const doc = {
  addEventListener(name, fn) { (listeners[name] ||= []).push(fn); },
  removeEventListener(name, fn) { listeners[name] = (listeners[name] || []).filter(f => f !== fn); },
};
const scrolls = [];
const win = { scrollY: 900, scrollTo: (x, y) => scrolls.push([x, y]), requestAnimationFrame: fn => fn() };
const fire = (name, e) => (listeners[name] || []).forEach(fn => fn(e));

const uninstall = installFocusGuard(doc, win);
const textBox = fakeEl('TEXTAREA');
const fontSlider = fakeEl('INPUT', 'range');
const plusBtn = fakeEl('BUTTON');

// 1. Tap the + stepper, then focus is stolen into the text box:
//    guard blurs it (keyboard closes) and restores scroll.
fire('pointerdown', { target: plusBtn });
fire('focusin', { target: textBox });
ok(textBox.blurred === 1, 'stolen focus after stepper tap is blurred');
ok(scrolls.at(-1)?.[1] === 900, 'scroll restored to where the value was adjusted');

// 2. Drag the font-size slider, focus stolen again: same guard.
win.scrollY = 1200;
fire('pointerdown', { target: fontSlider });
fire('focusin', { target: textBox });
ok(textBox.blurred === 2, 'stolen focus after slider drag is blurred');
ok(scrolls.at(-1)?.[1] === 1200, 'scroll restored after slider drag');

// 3. Direct tap on the text box itself: focus allowed, no blur.
fire('pointerdown', { target: textBox });
fire('focusin', { target: textBox });
ok(textBox.blurred === 2, 'direct tap on text box keeps focus');

// 4. Value controls themselves receiving focus are never blurred.
fire('pointerdown', { target: fontSlider });
fire('focusin', { target: fontSlider });
ok(fontSlider.blurred === 0, 'slider focus untouched');

// 5. Tab navigation into the box is allowed.
fire('keydown', { key: 'Tab' });
fire('focusin', { target: textBox });
ok(textBox.blurred === 2, 'Tab into text box allowed');

// 6. Explicit intent (add new text / save dialog) is allowed once
//    within its window, then expires.
markExplicitFocus(Date.now(), 50);
ok(shouldAllowFocus({ now: Date.now() }), 'explicit intent allows focus');
ok(!shouldAllowFocus({ now: Date.now() + 5000 }), 'explicit intent expires');
fire('pointerdown', { target: plusBtn });
markExplicitFocus();
fire('focusin', { target: textBox });
ok(textBox.blurred === 2, 'explicit new-text focus allowed');

uninstall();
ok(Object.values(listeners).every(a => a.length === 0), 'guard uninstalls cleanly');

// --- wiring in the app ---
const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
ok(app.includes('installFocusGuard()'), 'guard installed in App');
ok(app.includes('data-lawhati-text-content'), 'text box marked');
ok(app.includes('key={active.id} data-lawhati-text-content'), 'text box keyed by text id only (no remount on value change)');
const autoFocusCount = (app.match(/autoFocus/g) || []).length;
ok(autoFocusCount === 1 && app.includes('<input autoFocus value={saveNameDraft}'),
  'only autoFocus in the app is the explicit save-name dialog');
ok(!/textarea[^>]*autoFocus/.test(app), 'text box has no autoFocus');
// 0.6.8: tap-to-edit is the second explicit focus (word tap),
// also behind markExplicitFocus; no other programmatic focus.
ok(!/\.focus\(\)/.test(app.replace(/box\.focus\(\)/g, '')), 'no other programmatic focus calls');
ok((app.match(/box\.focus\(\)/g) || []).length === 2, 'only addText + tap-to-edit focus the text box');
ok(app.includes("setTool('text');markExplicitFocus();setTimeout"), 'tap-to-edit marks explicit focus intent');
ok(app.includes('markExplicitFocus();setTimeout'), 'addText marks explicit focus intent');
ok(app.includes('const openSaveProject=()=>{markExplicitFocus();'), 'save dialog marks explicit focus intent');
const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');
ok(css.includes('overflow-anchor:none'), 'scroll anchoring disabled (no page jump on reflow)');

console.log(`\n${pass} PASS — focus guard`);

// 0.3.2, Hilal: after typing in the menu text box and heading to
// the editor, the page returned magnetically to the text box.
// Retained focus must release on a press outside the box (canvas),
// with no scroll restore fighting the user's move to the editor.
{
  const listeners2 = {};
  const doc2 = {
    addEventListener(n, fn) { (listeners2[n] ||= []).push(fn); },
    removeEventListener(n, fn) { listeners2[n] = (listeners2[n] || []).filter(f => f !== fn); },
    activeElement: null,
  };
  const scrolls2 = [];
  const win2 = { scrollY: 500, scrollTo: (x, y) => scrolls2.push([x, y]), requestAnimationFrame: fn => fn() };
  const fire2 = (n, e) => (listeners2[n] || []).forEach(fn => fn(e));
  const un2 = installFocusGuard(doc2, win2);
  const box = fakeEl('TEXTAREA');
  const canvas = fakeEl('CANVAS');
  // Typing: direct tap keeps focus.
  doc2.activeElement = box;
  fire2('pointerdown', { target: box });
  ok(box.blurred === 0, 'menu typing: direct tap keeps text focus');
  // Heading to the editor: press on canvas releases retained focus.
  fire2('pointerdown', { target: canvas });
  ok(box.blurred === 1, 'editor tap releases retained text focus (no magnetic return)');
  ok(scrolls2.length === 0, 'editor tap does not restore scroll to text box');
  // A later stolen focusin still gets blurred.
  markExplicitFocus(Date.now() - 10000, 1); // expire earlier explicit window
  fire2('focusin', { target: box });
  ok(box.blurred === 2, 'stolen focus after editor tap blurred');
  un2();
}
console.log('PASS focus release: typing keeps focus, editor tap releases it, no magnetic scroll back');
