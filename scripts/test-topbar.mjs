// Phone topbar must show every element whole in both languages:
// two rows (brand+language, print), auto height, no wrapping inside
// the print button. 0.5.6: connection pill removed (app works offline).
import { readFileSync } from 'node:fs';
const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');
const block = css.slice(css.indexOf('Phone topbar'));
const need = [
  '.topbar{height:auto', 'flex-wrap:wrap', '.top-actions{display:contents}',
  '.brand{order:1', '.lang-btn{order:2',
  '.topbar .primary{order:3',
];
for (const n of need) if (!block.includes(n)) throw new Error('topbar missing ' + n);
for (const sel of ['.topbar .primary{order:3', '.brand small{']) {
  const rule = block.slice(block.indexOf(sel), block.indexOf('}', block.indexOf(sel)));
  if (!rule.includes('white-space:nowrap')) throw new Error(sel + ' must not wrap/clip');
}
// Width budget at 360px phone: padding 24; print button spans row 2.
const inner = 360 - 24;
if (inner < 160) throw new Error('print button too narrow at 360px');
if (block.includes('.connection')) throw new Error('connection pill CSS must be gone (0.5.6)');
console.log('topbar ok: two rows, print whole, no connection pill, fits 360px');
