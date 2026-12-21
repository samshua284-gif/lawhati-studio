import { readFileSync } from 'node:fs';
const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');
const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
let pass = 0;
const ok = (cond, name) => { if (!cond) { console.error('FAIL', name); process.exit(1); } pass++; console.log('PASS', name); };
const ruleFor = (sel) => css.match(new RegExp(sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\{([^}]+)\\}'))?.[1] || '';
const num = (rule, prop) => Number(rule.match(new RegExp(prop + ':(\\d*\\.\\d+|\\d+)'))?.[1]);

const row = ruleFor('.dialog-actions');
ok(row, 'dialog-actions row rule exists');
ok(/align-items:center/.test(row), 'cancel does not stretch to confirm height');
const rule = ruleFor('.dialog-actions button');
ok(rule, 'dialog-actions button rule exists');
const minH = num(rule, 'min-height');
ok(minH >= 44 && minH <= 46, `base touch target safe but smaller (${minH}px)`);
const font = num(rule, 'font-size');
ok(font === 12, `button font smaller (${font}px, was 13px)`);
const pad = rule.match(/padding:(\d+)px (\d+)px/);
ok(pad && +pad[1] <= 6 && +pad[2] <= 10, `padding shrunk (${pad?.[0]})`);
ok(/line-height:1\.3/.test(rule), 'two-line label fits without clipping');

const confirm = ruleFor('.dialog-actions .dialog-confirm');
const cancel = ruleFor('.dialog-actions .dialog-cancel');
ok(confirm && cancel, 'confirm and cancel size rules exist');
ok(num(cancel, 'flex') < num(confirm, 'flex'), `cancel narrower than confirm (flex ${num(cancel, 'flex')} < ${num(confirm, 'flex')})`);
ok(num(cancel, 'min-height') < num(confirm, 'min-height'), `cancel shorter than confirm (${num(cancel, 'min-height')}px < ${num(confirm, 'min-height')}px)`);
ok(num(cancel, 'min-height') >= 44, 'cancel touch target still safe (>=44px)');

ok((app.match(/className="dialog-actions"/g) || []).length === 3, 'delete + save + fresh-template dialogs use dialog-actions');
ok((app.match(/dialog-confirm/g) || []).length === 3, 'all dialogs mark confirm button');
ok((app.match(/dialog-cancel/g) || []).length === 3, 'all dialogs mark cancel button');
ok(!app.includes("display:'flex',gap:10,marginTop:14"), 'no oversized inline dialog row left');
ok(!/dialog-(confirm|cancel)"[^>]*style=\{\{flex:1\}\}/.test(app), 'no inline flex:1 overriding cancel/confirm sizes');
const modalRule = css.match(/\.print-modal \.primary[^{]*\{([^}]+)\}/)?.[1] || '';
ok(/min-height:44px/.test(modalRule) && /font-size:12px/.test(modalRule), 'other modal action buttons shrunk too');

const fresh = ruleFor('.dialog-actions .dialog-fresh-confirm');
ok(fresh, 'fresh-open confirm rule exists');
ok(/background:#bfe3ff/.test(fresh), 'fresh-open confirm is light blue (#bfe3ff)');
ok(/color:#12324d/.test(fresh), 'fresh-open confirm text dark and readable (#12324d)');
ok((app.match(/dialog-fresh-confirm/g) || []).length === 1, 'only fresh-open confirm is light blue');
ok(app.includes('className="dialog-confirm dialog-fresh-confirm" data-lawhati-template-fresh-confirm'), 'fresh-open button wired to light-blue class');
console.log(`dialog-buttons: ${pass} PASS`);
