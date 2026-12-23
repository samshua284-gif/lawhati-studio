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
assert.ok(app.includes('changeBackground(base.background)'), 'reset restores template background visibly');
assert.ok(app.includes('background:bg'), 'project export carries it');
const css = readFileSync('src/style.css', 'utf8');
assert.ok(css.includes('.background-swatch{height:44px'), 'safe touch target');
const i18n = readFileSync('src/i18n.js', 'utf8');
assert.ok(i18n.includes('"لون الخلفية": "Background color"'));
assert.ok(i18n.includes('"لون مخصص": "Custom color"'));
console.log('PASS board background colour');

// 0.4.0 (Hilal: background works only in the menu, make it work in
// every template): a full-board frame shape covered the board rect.
import { applyBackgroundToItems, isBoardCoverShape, visibleBackground }
  from '../src/editor/boardBackground.js';
import { TEMPLATE_VARIANTS, PAPER_TEMPLATES, buildActivityTemplateItems,
  buildPaperTemplateItems, paperTemplateCanvasHeight } from '../src/editor/templates.js';

const NEW_BG = '#1d3557';
let audited = 0;
for (const t of TEMPLATE_VARIANTS) {
  const items = buildActivityTemplateItems(t);
  const h = 300;
  // As built, and with his enlarged frame shape added (card case).
  for (const withCover of [false, true]) {
    const base = withCover
      ? [{ id: 'frame', type: 'shape', shapeKind: 'rectangle', x: 20, y: 15,
           width: 860, height: h - 30, fill: '#c9a877', stroke: '#735437', strokeWidth: 3 }, ...items]
      : items;
    const next = applyBackgroundToItems(base, NEW_BG, 900, h);
    assert.equal(visibleBackground(next, NEW_BG, 900, h), NEW_BG,
      `${t.id} cover=${withCover} visible background changes`);
    if (withCover) {
      assert.equal(next[0].fill, NEW_BG, `${t.id} cover fill recoloured`);
      assert.equal(next[0].stroke, '#735437', `${t.id} frame border kept`);
    }
    assert.deepEqual(next.filter(x => x.type === 'text').map(x => x.text),
      base.filter(x => x.type === 'text').map(x => x.text), `${t.id} texts untouched`);
  }
  audited++;
}
for (const t of PAPER_TEMPLATES) {
  const items = buildPaperTemplateItems(t, {});
  const h = paperTemplateCanvasHeight(t);
  for (const withCover of [false, true]) {
    const base = withCover
      ? [{ id: 'frame', type: 'shape', shapeKind: 'rectangle', x: 20, y: 15,
           width: 860, height: h - 30, fill: '#c9a877', stroke: '#735437', strokeWidth: 3 }, ...items]
      : items;
    const next = applyBackgroundToItems(base, NEW_BG, 900, h);
    assert.equal(visibleBackground(next, NEW_BG, 900, h), NEW_BG,
      `${t.id} cover=${withCover} visible background changes`);
    if (withCover) assert.equal(next[0].stroke, '#735437', `${t.id} border kept`);
  }
  audited++;
}
assert.equal(audited, 44, 'all 44 templates audited');
// Label frame is a real cover shape; invoice band / card accent are not.
const label = PAPER_TEMPLATES.find(t => t.id === 'label');
const labelItems = buildPaperTemplateItems(label, {});
const labelFrame = labelItems.find(it => it.id === 'lb-frame');
assert.ok(isBoardCoverShape(labelFrame, 900, paperTemplateCanvasHeight(label)));
const labelNext = applyBackgroundToItems(labelItems, NEW_BG, 900, 900);
assert.equal(labelNext.find(it => it.id === 'lb-frame').fill, NEW_BG);
assert.equal(labelNext.find(it => it.id === 'lb-frame').stroke, '#8b4d32');
// 0.7.56: the top band is decoration, never recoloured as background.
assert.notEqual(labelNext.find(it => /-panel$/.test(it.id)).fill, NEW_BG);
const invoice = buildPaperTemplateItems(PAPER_TEMPLATES.find(t => t.id === 'invoice'), {});
assert.ok(!invoice.some(it => isBoardCoverShape(it, 900, 1273)), 'invoice band not background');
assert.ok(app.includes('changeBackground(c)'), 'swatches recolour cover shapes');
assert.ok(app.includes('changeBackground(e.target.value)'), 'custom picker too');
assert.ok(app.includes('applyBackgroundToItems(applyCompanyDataAll(t,copy(snap.items),company)'), 'saved template syncs on return');
console.log('PASS background visible in all 44 templates');
