// 0.2.94, Hilal: «تحريك العنصر لايخفي المقابض» + «واختلاط
// العنوان بالموقع الالكتروني». Toggle sequence, pan hides, tap
// reselects, freeze/thaw intact; company header segments
// bidi-isolated in clear order in every paper template.
import { readFileSync } from 'node:fs';
import { pressModeButton, tapSelect, handlesVisible } from '../src/editor/handlesToggle.js';
import { frozenActive, thawForMode } from '../src/editor/imageFreeze.js';
import { companyLine, isolateValue, FSI, PDI, RLI } from '../src/editor/companyLine.js';
import { PAPER_TEMPLATES, TEMPLATE_VARIANTS, buildPaperTemplateItems, buildActivityTemplateItems } from '../src/editor/templates.js';

let failed = 0;
const check = (name, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}: ${detail}`); if (!ok) failed++; };

const items = [
  { id: 'img1', type: 'image', frozen: true },
  { id: 'txt1', type: 'text', text: 'نص' },
];
// His case: letterhead text selected, «تحريك العنصر» active.
let st = { mode: 'move', selected: 'txt1', lastSelected: null };
check('handles shown', handlesVisible(st), 'move + selected');
st = pressModeButton(st, 'move', items);
check('move press hides', !handlesVisible(st) && st.selected === null && st.mode === 'move', JSON.stringify(st));
st = pressModeButton(st, 'move', items);
check('move press again shows same element', handlesVisible(st) && st.selected === 'txt1', JSON.stringify(st));
// Tap reselects after hiding.
st = pressModeButton(st, 'move', items);
st = tapSelect(st, 'txt1');
check('tap reselects', handlesVisible(st) && st.selected === 'txt1', JSON.stringify(st));
// Pan hides (any zoom; button never greyed — wiring below).
st = pressModeButton(st, 'pan', items);
check('pan hides', !handlesVisible(st) && st.mode === 'pan' && st.selected === null, JSON.stringify(st));
st = pressModeButton(st, 'move', items);
check('move after pan restores', handlesVisible(st) && st.selected === 'txt1', JSON.stringify(st));
// Freeze/thaw: move press thaws; hiding press keeps mode 'move'
// so thaw survives; pan refreezes.
let thawed = thawForMode(items, 'move');
check('move thaws frozen', thawed.has('img1') && !frozenActive(items[0], thawed), 'thawed');
let st2 = pressModeButton({ mode: 'move', selected: 'img1', lastSelected: null }, 'move', items);
thawed = thawForMode(items, st2.mode);
check('hiding does not refreeze', st2.mode === 'move' && thawed.has('img1'), 'thaw kept while handles hidden');
st2 = pressModeButton(st2, 'pan', items);
thawed = thawForMode(items, st2.mode);
check('pan refreezes', thawed.size === 0 && frozenActive(items[0], thawed), 'refrozen');
// Restore falls back to topmost image when last element is gone.
const st3 = pressModeButton({ mode: 'move', selected: null, lastSelected: 'gone' }, 'move', items);
check('fallback top image', st3.selected === 'img1', JSON.stringify(st3));

// Company line: generic examples only.
const line = companyLine([
  { label: 'العنوان:', value: 'المدينة' },
  { label: 'الهاتف:', value: '+968 9000 0000' },
  { label: 'البريد:', value: 'name@example.com' },
  { label: 'الموقع:', value: 'www.example.com' },
]);
const order = ['العنوان:', 'الهاتف:', 'البريد:', 'الموقع:'].map(l => line.indexOf(l));
check('segment order', order.every((v, i) => v >= 0 && (i === 0 || v > order[i - 1])), 'العنوان · الهاتف · البريد · الموقع');
check('each value isolated', (line.match(new RegExp(FSI, 'g')) || []).length === 4 &&
  (line.match(new RegExp(PDI, 'g')) || []).length === 8 && (line.match(new RegExp(RLI, 'g')) || []).length === 4 &&
  line.includes(FSI + 'name@example.com' + PDI) && line.includes(FSI + 'www.example.com' + PDI),
  'FSI/PDI around every value, Latin intact');
check('empty dropped', companyLine([{ label: 'العنوان:', value: ' ' }, { label: 'الهاتف:', value: '123' }]) === RLI + 'الهاتف: ' + isolateValue('123') + PDI, 'no empty segment');

// Every paper template company line isolated + ordered.
const company = { name: 'مؤسسة النور', address: 'المدينة', phone: '+968 9000 0000', email: 'name@example.com', website: 'www.example.com' };
for (const t of PAPER_TEMPLATES) {
  const built = buildPaperTemplateItems(t, company);
  const lines = built.filter(i => i.type === 'text' && i.text.includes(FSI));
  check(`paper ${t.id} company line`, lines.length >= 1 && lines.every(l =>
    (l.text.match(new RegExp(PDI, 'g')) || []).length >= (l.text.match(new RegExp(FSI, 'g')) || []).length),
    `${lines.length} isolated line(s)`);
  const main = lines.map(l => l.text).join('\n');
  if (t.id === 'letterhead' || t.id === 'invoice') {
    const o = ['العنوان:', 'الهاتف:', 'البريد:', 'الموقع:'].map(l => main.indexOf(l));
    check(`paper ${t.id} order`, o.every((v, i) => v >= 0 && (i === 0 || v > o[i - 1])), 'clear RTL order');
  }
}
// Audit all 44: no template text mixes raw email/website unisolated.
let mixed = 0;
for (const t of TEMPLATE_VARIANTS) for (const i of buildActivityTemplateItems(t))
  if (i.type === 'text' && /@|www\./.test(i.text) && !i.text.includes(FSI)) mixed++;
for (const t of PAPER_TEMPLATES) for (const i of buildPaperTemplateItems(t, company))
  if (i.type === 'text' && /@|www\./.test(i.text) && !i.text.includes(FSI)) mixed++;
check('all 44 audit', mixed === 0, 'no unisolated email/website anywhere');

// Wiring.
const canvas = readFileSync(new URL('../src/editor/DesignCanvas.jsx', import.meta.url), 'utf8');
check('toggle wiring', /pressModeButton\(\{mode,selected,lastSelected:lastSelectedRef\.current\},value,items\)/.test(canvas), 'mode buttons use state machine');
check('pan never greyed', /modeBtn\('pan',tr\("تحريك العرض"\),false\)/.test(canvas) && /const panMode=mode==='pan';/.test(canvas), 'pan usable at 100%, hides handles');
check('thaw wiring kept', /setThawed\(thawForMode\(items,next\.mode\)\)/.test(canvas), 'thaw/refreeze by resulting mode');

if (failed) { console.error(`${failed} FAIL`); process.exit(1); }
console.log('ALL PASS handles-toggle + company-line');
