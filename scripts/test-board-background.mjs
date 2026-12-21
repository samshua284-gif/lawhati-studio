// Board background colour (0.3.5, Hilal: «لايوجد خيار تغيير لون
// الخلفيه»): clear swatches + custom picker in Design colors; board
// only, persisted, template/reset behaviour and exports keep it.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BACKGROUND_SWATCHES, normalizeBackground, isBackgroundSwatch }
  from '../src/editor/boardBackground.js';
import { buildProjectPayload } from '../src/editor/projectName.js';
import { resetDesignColorValues } from '../src/editor/sectionResets.js';

assert.ok(BACKGROUND_SWATCHES.length >= 12, 'ready swatches');
assert.equal(new Set(BACKGROUND_SWATCHES).size, BACKGROUND_SWATCHES.length);
for (const c of BACKGROUND_SWATCHES) assert.match(c, /^#[0-9a-f]{6}$/);
assert.equal(normalizeBackground('#ABCDEF'), '#abcdef');
assert.equal(normalizeBackground('red'), '#171411', 'invalid falls back');
assert.ok(isBackgroundSwatch('#ffffff') && !isBackgroundSwatch('#123456'));

// Project save/reopen payload carries the chosen background.
const payload = buildProjectPayload({ name: 'x', orientation: 'vertical',
  items: [], print: {}, background: '#1d3557', primaryColor: '#e9b94f' });
assert.equal(payload.background, '#1d3557');
// Reset colours restores the template background, not a fixed dark.
assert.deepEqual(resetDesignColorValues({ background: '#f7f1e3', primary: '#111111' }),
  { background: '#f7f1e3', primary: '#111111' });

const app = readFileSync('src/App.jsx', 'utf8');
assert.ok(app.includes('tr("لون الخلفية")'), 'clear Arabic label');
assert.ok(app.includes('BACKGROUND_SWATCHES.map'), 'swatches rendered');
assert.ok(app.includes('type="color" value={normalizeBackground(bg)}'),
  'custom colour picker');
assert.ok(app.includes("safeSet('lawhati-background',bg)"),
  'persists across reopen; orientation shares the one board value');
assert.ok(app.includes('background={bg}'), 'canvas board uses it');
assert.ok(app.includes("fill=\"'+esc(bg)+'\""), 'SVG export paints it');
assert.ok(app.includes('ctx.fillStyle=bg;ctx.fillRect'), 'PNG/PDF raster paints it');
assert.ok(app.includes('setBg(t.bg)'), 'template apply sets its background');
assert.ok(app.includes('setBg(base.background)'), 'reset restores template background');
assert.ok(app.includes('background:bg'), 'project export carries it');
const css = readFileSync('src/style.css', 'utf8');
assert.ok(css.includes('.background-swatch{height:44px'), 'safe touch target');
const i18n = readFileSync('src/i18n.js', 'utf8');
assert.ok(i18n.includes('"لون الخلفية": "Background color"'));
assert.ok(i18n.includes('"لون مخصص": "Custom color"'));
console.log('PASS board background colour');
