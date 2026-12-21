// 0.2.92, Hilal: «الان اريد خاصية تجميد الصوره وفتحها عند الضغط
// على تحريك العنصر». Frozen image: no drag/resize/rotate/select by
// touch, taps pass through; «تحريك العنصر» thaws, «تحريك العرض»
// refreezes; explicit unfreeze clears; state persists; export keeps it.
import { readFileSync } from 'node:fs';
import { isFrozenImage, frozenActive, canTouchImage, thawForMode, toggleFrozen, exportableItems } from '../src/editor/imageFreeze.js';

let failed = 0;
const check = (name, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}: ${detail}`); if (!ok) failed++; };

const img = { id: 'p1', type: 'image', x: 100, y: 80, width: 400, height: 200, rotation: 0 };
const text = { id: 't1', type: 'text', text: 'عطور' };

// Default: existing designs are NOT frozen unexpectedly.
check('default unfrozen', !isFrozenImage(img) && canTouchImage(img, new Set()), 'no frozen flag = touchable');
check('text never freezes', !isFrozenImage({ ...text, frozen: true }), 'freeze is images and frame shapes (0.2.99)');
check('shape freezes', isFrozenImage({ id:'s', type:'shape', frozen:true }), 'frame shape freeze (0.2.99)');

// Freeze explicitly -> active, untouchable.
const frozen = { ...img, ...toggleFrozen(img) };
check('freeze toggle', frozen.frozen === true && frozenActive(frozen, new Set()) && !canTouchImage(frozen, new Set()),
  'frozen image cannot be touched/selected');
let geom = { x: frozen.x, y: frozen.y, width: frozen.width, rotation: 0 };
const patch = (item, thawed, p) => { if (!frozenActive(item, thawed)) geom = { ...geom, ...p }; };
patch(frozen, new Set(), { x: 300, y: 200, width: 600, rotation: 25 });
check('frozen drag/resize/rotate no-op', geom.x === 100 && geom.y === 80 && geom.width === 400 && geom.rotation === 0,
  JSON.stringify(geom));

// Press «تحريك العنصر» -> thawed, movable; flag itself stays frozen.
const thawed = thawForMode([frozen, text], 'move');
check('move press thaws', thawed.has('p1') && !frozenActive(frozen, thawed) && canTouchImage(frozen, thawed),
  'selected/frozen image movable in move mode');
patch(frozen, thawed, { x: 300, width: 600, rotation: 25 });
check('thawed moves', geom.x === 300 && geom.width === 600 && geom.rotation === 25, JSON.stringify(geom));
check('flag survives thaw', frozen.frozen === true, 'thaw is session-only');

// Press «تحريك العرض» -> refrozen.
const refrozen = thawForMode([frozen], 'pan');
check('pan press refreezes', refrozen.size === 0 && frozenActive(frozen, refrozen), 'leaving move mode refreezes');

// Explicit unfreeze.
const unfrozen = { ...frozen, ...toggleFrozen(frozen) };
check('explicit unfreeze', unfrozen.frozen === false && canTouchImage(unfrozen, new Set()), 'toggle clears freeze');

// Persistence round-trip (project JSON / design storage keep the flag).
const round = JSON.parse(JSON.stringify({ items: [frozen, text] }));
check('persistence', round.items[0].frozen === true && frozenActive(round.items[0], new Set()),
  'frozen survives save/reopen');

// Export includes frozen image normally; hidden still excluded.
const exp = exportableItems([frozen, { ...img, id: 'h', hidden: true }, text]);
check('export includes frozen', exp.length === 2 && exp[0].id === 'p1', 'frozen prints like any image');

// Wiring in the real canvas/app.
const canvas = readFileSync(new URL('../src/editor/DesignCanvas.jsx', import.meta.url), 'utf8');
check('tap pass-through', /listening=\{!frozen\}/.test(canvas), 'frozen image listening=false, taps reach text above');
check('body drag gate', /if\(!canDrag\|\|item\.locked\|\|frozen\)return;/.test(canvas), 'no body drag while frozen');
check('patch gate', /if\(frozenActive\(items\.find\(x=>x\.id===id\),thawed\)\)return;/.test(canvas), 'no geometry patch while frozen');
check('transformer gate', /canTransformItem\(sel\)&&!frozenActive\(sel,thawed\)/.test(canvas), 'no handles while frozen');
check('mode press wiring', /setThawed\(thawForMode\(items,next\.mode\)\)/.test(canvas), 'mode buttons thaw/refreeze by resulting mode (0.2.94 toggle)');
const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
check('freeze button + badge', app.includes('تجميد الصورة') && app.includes('إلغاء تجميد الصورة') && app.includes('مجمدة'),
  'properties toggle, explicit unfreeze, layers badge');
const i18n = readFileSync(new URL('../src/i18n.js', import.meta.url), 'utf8');
check('english labels', i18n.includes('"Freeze Image"') && i18n.includes('"Unfreeze Image"') && i18n.includes('"Frozen"'),
  'ar/en labels present');

if (failed) { console.error(`test-image-freeze: ${failed} failing case(s)`); process.exit(1); }
console.log('test-image-freeze: all cases pass');
