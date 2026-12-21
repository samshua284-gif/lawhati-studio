// 0.2.89: changing a value (font size, spacing, colour, print
// width…) must never throw the user back into the text-writing box
// with the keyboard open (Hilal 2026-12-21: «عند تغيير قيمة حجم
// الخط او بعض القيم يعيدك الى مربع نص الكتابه»). No code called
// focus() on the textarea; the steal comes from the WebView/browser
// restoring focus + scroll anchoring when the panel re-renders under
// the finger. This guard makes the rule explicit and enforced:
// a text-entry field may only receive focus from a direct tap on
// that same field, from keyboard Tab navigation, or from an
// explicit programmatic intent (adding a new text, opening the
// save-name dialog). Any other focus arrival is blurred at once
// and the scroll position from the last pointer press is restored,
// so the user stays exactly where they were adjusting the value.

const TEXT_ENTRY_TYPES = new Set([
  '', 'text', 'search', 'number', 'email', 'tel', 'url', 'password',
]);

export function isTextEntry(el) {
  if (!el || typeof el !== 'object') return false;
  const tag = String(el.tagName || '').toUpperCase();
  if (tag === 'TEXTAREA') return true;
  if (tag === 'INPUT') return TEXT_ENTRY_TYPES.has(String(el.type || '').toLowerCase());
  return !!el.isContentEditable;
}

let explicitFocusUntil = 0;

// Call right before an intentional focus (add new text, save-name
// dialog autoFocus) so the guard lets that one through.
export function markExplicitFocus(now = Date.now(), windowMs = 1500) {
  explicitFocusUntil = now + windowMs;
  return explicitFocusUntil;
}

export function shouldAllowFocus({ directPointer = false, keyboardIntent = false, now = Date.now() } = {}) {
  if (directPointer || keyboardIntent) return true;
  return now <= explicitFocusUntil;
}

export function installFocusGuard(doc = document, win = window) {
  let lastPointer = null; // {target, time, scrollY}
  let keyboardIntentUntil = 0;

  const onPointerDown = (e) => {
    // 0.3.2, Hilal: «عند الانتهاء من كتابة النص والاتجاه الى المحرر
    // يعود الى مربع النص انجاذبيا» — after typing, focus stayed in
    // the text box, so tapping/scrolling to the editor magnetically
    // pulled the page (and keyboard) back to the box. A press
    // anywhere outside a text-entry field now releases retained
    // text focus at once; only a direct tap on the box itself
    // keeps/starts typing.
    const active = doc.activeElement;
    if (isTextEntry(active) && e.target !== active) {
      const inside = e.target && typeof e.target.closest === 'function'
        && e.target.closest('textarea,input,[contenteditable]') === active;
      if (!inside && typeof active.blur === 'function') active.blur();
    }
    lastPointer = {
      target: e.target,
      time: Date.now(),
      scrollY: win.scrollY || win.pageYOffset || 0,
    };
  };
  const onKeyDown = (e) => {
    if (e.key === 'Tab') keyboardIntentUntil = Date.now() + 1000;
  };
  const onFocusIn = (e) => {
    const el = e.target;
    if (!isTextEntry(el)) return;
    const now = Date.now();
    const directPointer = !!lastPointer
      && now - lastPointer.time < 1500
      && (lastPointer.target === el
        || (lastPointer.target && typeof lastPointer.target.closest === 'function'
          && lastPointer.target.closest('textarea,input,[contenteditable]') === el));
    if (shouldAllowFocus({ directPointer, keyboardIntent: now <= keyboardIntentUntil, now })) return;
    // Stolen focus: close the keyboard again and put the page back
    // where the user's finger was adjusting the value.
    const restoreY = lastPointer ? lastPointer.scrollY : null;
    if (typeof el.blur === 'function') el.blur();
    if (restoreY !== null && typeof win.scrollTo === 'function') {
      const restore = () => win.scrollTo(0, restoreY);
      if (typeof win.requestAnimationFrame === 'function') win.requestAnimationFrame(restore);
      else restore();
    }
  };

  doc.addEventListener('pointerdown', onPointerDown, true);
  doc.addEventListener('keydown', onKeyDown, true);
  doc.addEventListener('focusin', onFocusIn, true);
  return () => {
    doc.removeEventListener('pointerdown', onPointerDown, true);
    doc.removeEventListener('keydown', onKeyDown, true);
    doc.removeEventListener('focusin', onFocusIn, true);
  };
}
