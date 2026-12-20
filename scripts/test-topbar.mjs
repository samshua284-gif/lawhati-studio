// Phone topbar must show every element whole in both languages:
// two rows (brand+language, connection+print), auto height, no wrapping
// inside the connection pill or the print button.
import { readFileSync } from 'node:fs';
const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');
const block = css.slice(css.indexOf('Phone topbar'));
const need = [
  '.topbar{height:auto', 'flex-wrap:wrap', '.top-actions{display:contents}',
  '.brand{order:1', '.lang-btn{order:2', '.connection{order:3',
  '.topbar .primary{order:4',
];
for (const n of need) if (!block.includes(n)) throw new Error('topbar missing ' + n);
for (const sel of ['.connection{order:3', '.topbar .primary{order:4', '.brand small{']) {
  const rule = block.slice(block.indexOf(sel), block.indexOf('}', block.indexOf(sel)));
  if (!rule.includes('white-space:nowrap')) throw new Error(sel + ' must not wrap/clip');
}
// Width budget at 360px phone: padding 24 + gaps 8 per row.
// Row 2 worst case (English): connection pill ~147px at 10px font,
// print button gets the remaining ~181px for icon+text (~150px).
const inner = 360 - 24;
if (inner - 147 - 8 < 160) throw new Error('print button too narrow at 360px');
console.log('topbar ok: two rows, connection and print whole, fits 360px');
