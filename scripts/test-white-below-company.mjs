// 0.7.54, Hilal «فراغ ابيض تحت مقاس ١٠٠» vertical + his
// approved full company data/logo in paper templates.
// Matrix: all 20 field templates, both orientations.
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { FIELD_TEMPLATES, buildFieldTemplateItems,
  fitFieldTemplatePanels, applyCompanyDataToFieldPaperItems }
  from '../src/editor/fieldTemplates.js';
import { setBoardOrientation } from '../src/editor/boardOrientation.js';
import { bandStripRect } from '../src/editor/printRender.js';
import { PAPER_TEMPLATES, buildPaperTemplateItems }
  from '../src/editor/templates.js';

assert.equal(JSON.parse(readFileSync('package.json', 'utf8')).version, '0.7.56');
let checks = 0; let cells = 0;
const company = { name: 'شركة الاختبار', address: 'المدينة · الشارع',
  phone: '90000000', email: 'a@example.com', website: 'www.example.com',
  logo: 'data:image/png;base64,iVBORw0KGgo=', logoWidth: 100, logoHeight: 100 };
const print = (w, h, o) => ({ widthCm: w, heightCm: h, orientation: o,
  material: 'x', finish: 'x', dpi: 150, bleedMm: 3 });

for (const t of FIELD_TEMPLATES) {
  for (const vertical of [false, true]) {
    cells++;
    const w = t.w, h = t.h;
    const pw = vertical ? Math.min(w, h) : Math.max(w, h);
    const ph = vertical ? Math.max(w, h) : Math.min(w, h);
    const boardH = Math.round(900 * ph / pw);
    // He extends the band over the whole board, then turns it.
    let items = buildFieldTemplateItems(t, company);
    items = fitFieldTemplatePanels(items, 900, boardH);
    items = items.map((x) => x.id === `${t.id}-panel`
      ? { ...x, y: 0, height: boardH, userSizedPanel: true, userMovedPanel: true } : x);
    items = fitFieldTemplatePanels(items, 900, boardH);
    const turned = pw === ph ? items : setBoardOrientation({ width: pw, height: ph }, items, vertical ? 'landscape' : 'portrait')?.items || items;
    const newH = boardH === 900 ? 900 : Math.round(900 * pw / ph);
    const fitted = fitFieldTemplatePanels(turned, 900, newH);
    const panel = fitted.find((x) => x.id === `${t.id}-panel`);
    assert.ok(panel, `${t.id} panel exists`); checks++;
    assert.ok(Math.abs(panel.height - newH) <= 2 && panel.y <= 2,
      `${t.id} vertical=${vertical}: whole-board band covers turned board ${panel.height}/${newH} y=${panel.y}`); checks++;
    const rect = bandStripRect({ destX: 0, destY: 0, destWidth: 900,
      destHeight: newH, scale: 1, canvasHeight: newH,
      pageWidthPx: 900, pageHeightPx: newH }, panel, { y: 0, height: newH });
    assert.ok(rect && rect.y <= 0 && rect.y + rect.height >= newH,
      `${t.id}: print strip reaches page edges, no white below`); checks++;
    // Saved half-height band (his screenshot state) repairs too:
    // stamped board height is the old landscape board.
    const saved = buildFieldTemplateItems(t, company).map((x) =>
      x.id === `${t.id}-panel`
        ? { ...x, y: 0, height: Math.round(boardH / 2), userSizedPanel: true,
            userMovedPanel: true, bandMaxHeight: Math.round(boardH / 2),
            effectDefaults: { ...(x.effectDefaults || {}),
              geometry: { ...(x.effectDefaults?.geometry || {}),
                boardDims: `900x${Math.round(boardH / 2)}` } } } : x);
    const repaired = fitFieldTemplatePanels(saved, 900, boardH);
    const rp = repaired.find((x) => x.id === `${t.id}-panel`);
    assert.ok(Math.abs(rp.height - boardH) <= 2,
      `${t.id} vertical=${vertical}: saved half band repairs to full ${rp.height}/${boardH}`); checks++;
  }
  // Company data: paper field templates full; others phone/site.
  const items = buildFieldTemplateItems(t, company);
  const contact = items.find((x) => x.id === `${t.id}-contact`);
  assert.ok(contact, `${t.id} contact`); checks++;
  if (t.field === 'paper') {
    for (const v of [company.name, company.address, company.phone, company.email, company.website]) {
      assert.ok(contact.text.includes(v), `${t.id} contact has ${v}`); checks++;
    }
    assert.ok(items.some((x) => x.id === 'company-logo' && x.src === company.logo),
      `${t.id} logo present`); checks++;
    // Saved pre-0.7.54 design: phone-only contact, no logo,
    // no company stamps -> repaired whole on return.
    const old = items.filter((x) => x.id !== 'company-logo').map((x) => {
      const { companyContactV, companyLogoV, ...rest } = x;
      return x.id === contact.id
        ? { ...rest, text: `الهاتف: ${company.phone}` } : rest;
    });
    const fixed = applyCompanyDataToFieldPaperItems(t, old, company);
    const fc = fixed.find((x) => x.id === contact.id);
    for (const v of [company.name, company.address, company.email]) {
      assert.ok(fc.text.includes(v), `${t.id} saved contact gains ${v}`); checks++;
    }
    assert.ok(fixed.some((x) => x.id === 'company-logo'), `${t.id} saved gains logo`); checks++;
    // Fresh-open unfilled stays unfilled until return/refill path:
    const fresh = buildFieldTemplateItems(t, {});
    assert.ok(!fresh.some((x) => x.id === 'company-logo'), `${t.id} fresh no logo`); checks++;
    const refilled = applyCompanyDataToFieldPaperItems(t, fresh, company, { force: true });
    assert.ok(refilled.some((x) => x.id === 'company-logo'), `${t.id} refill logo`); checks++;
  }
}
// Old paper templates still full.
for (const t of PAPER_TEMPLATES) {
  const items = buildPaperTemplateItems(t, company);
  const all = items.map((x) => x.text || '').join(' ');
  for (const v of [company.name, company.address, company.phone, company.email, company.website]) {
    assert.ok(all.includes(v), `${t.id} has ${v}`); checks++;
  }
  assert.ok(items.some((x) => x.id === 'company-logo'), `${t.id} logo`); checks++;
}
// App wiring: refill reaches field paper templates too.
const app = readFileSync('src/App.jsx', 'utf8');
assert.ok(app.includes('applyCompanyDataAll'), 'app company wiring'); checks++;
assert.ok(app.includes("FIELD_TEMPLATES.filter(x=>x.field==='paper')"), 'refill field paper'); checks++;

// ---- 0.7.54 extended matrix: full company block + logo ----
// Every paper field template: new + saved-old + fresh, both
// orientations, no duplication, no reviving hand deletions,
// his geometry/manual writing kept, other fields isolated,
// title never shrunk by the company block, block inside frame.
import { switchBoardOrientation } from '../src/editor/boardOrientation.js';
const full = { name: 'شركة الاختبار للتجارة', address: 'مدينة الاختبار، الشارع الرئيسي',
  phone: '+968 9000 1111', email: 'test@example.om', website: 'www.example.om',
  logo: 'data:image/png;base64,iVBORw0KGgo=', logoWidth: 400, logoHeight: 300 };
const FIELDS = [full.name, full.address, full.phone, full.email, full.website];
const stripStamps = (items) => items.map((x) => {
  const { companyContactV, companyLogoV, ...rest } = x; return rest;
});
for (const t of FIELD_TEMPLATES.filter((x) => x.field === 'paper')) {
  const H = Math.round(900 * t.h / t.w);
  const swapH = Math.round(900 * t.w / t.h);
  // New build, both orientations after fit: complete + inside.
  for (const [label, boardH] of [['base', H], ['swap', swapH]]) {
    const fit = fitFieldTemplatePanels(buildFieldTemplateItems(t, full), 900, boardH);
    const c = fit.find((x) => x.id === `${t.id}-contact`);
    const title = fit.find((x) => x.id === `${t.id}-title`);
    for (const v of FIELDS) { assert.ok(c.text.includes(v), `${t.id} ${label} contact has ${v}`); checks++; }
    assert.equal(fit.filter((x) => x.id === 'company-logo').length, 1, `${t.id} ${label} one logo`); checks++;
    assert.ok(title.fontSize >= 80, `${t.id} ${label} title not shrunk (${title.fontSize})`); checks++;
    const bottom = c.y + c.text.split('\n').length * c.fontSize * (c.lineHeight || 1.2);
    assert.ok(bottom <= boardH - 30, `${t.id} ${label} company block inside frame (${Math.round(bottom)}/${boardH})`); checks++;
    // Refit is stable (no creep on every commit).
    assert.equal(JSON.stringify(fitFieldTemplatePanels(fit, 900, boardH)), JSON.stringify(fit),
      `${t.id} ${label} refit stable`); checks++;
  }
  // Orientation switch round-trip keeps block + logo.
  const startPrint = { width: t.w, height: t.h, orientation: t.w >= t.h ? 'horizontal' : 'vertical' };
  const built = fitFieldTemplatePanels(buildFieldTemplateItems(t, full), 900, H);
  const turned = switchBoardOrientation(startPrint, built,
    startPrint.orientation === 'horizontal' ? 'vertical' : 'horizontal');
  const turnedFit = fitFieldTemplatePanels(turned.items, 900, turned.canvasHeight);
  const tc = turnedFit.find((x) => x.id === `${t.id}-contact`);
  for (const v of FIELDS) { assert.ok(tc.text.includes(v), `${t.id} turned contact has ${v}`); checks++; }
  assert.ok(turnedFit.some((x) => x.id === 'company-logo'), `${t.id} turned logo`); checks++;
  // Saved old (pre-0.7.54, phone only, detail placeholder):
  // return completes it, placeholder makes way, edit kept.
  const oldSaved = stripStamps(buildFieldTemplateItems(t, {}))
    .map((x) => x.id === `${t.id}-sub` ? { ...x, text: 'تعديل محفوظ' } : x);
  const restored = applyCompanyDataToFieldPaperItems(t, oldSaved, full);
  const rc = restored.find((x) => x.id === `${t.id}-contact`);
  for (const v of FIELDS) { assert.ok(rc.text.includes(v), `${t.id} saved gains ${v}`); checks++; }
  assert.ok(restored.some((x) => x.id === 'company-logo'), `${t.id} saved gains logo`); checks++;
  assert.ok(restored.some((x) => x.text === 'تعديل محفوظ'), `${t.id} saved edit kept`); checks++;
  assert.ok(!restored.some((x) => x.id === `${t.id}-detail`), `${t.id} placeholder replaced`); checks++;
  // Applying twice never duplicates.
  const twice = applyCompanyDataToFieldPaperItems(t, restored, full);
  assert.equal(twice.filter((x) => x.id === `${t.id}-contact`).length, 1, `${t.id} no contact dup`); checks++;
  assert.equal(twice.filter((x) => x.id === 'company-logo').length, 1, `${t.id} no logo dup`); checks++;
  // Hand deletions after 0.7.54 are honoured; force refill revives.
  const deleted = buildFieldTemplateItems(t, full)
    .filter((x) => x.id !== 'company-logo' && x.id !== `${t.id}-contact`);
  const afterDelete = applyCompanyDataToFieldPaperItems(t, deleted, full);
  assert.ok(!afterDelete.some((x) => x.id === 'company-logo'), `${t.id} deleted logo stays deleted`); checks++;
  assert.ok(!afterDelete.some((x) => x.id === `${t.id}-contact`), `${t.id} deleted block stays deleted`); checks++;
  const forced = applyCompanyDataToFieldPaperItems(t, deleted, full, { force: true });
  assert.ok(forced.some((x) => x.id === 'company-logo'), `${t.id} force refill logo`); checks++;
  assert.ok(forced.some((x) => x.id === `${t.id}-contact`), `${t.id} force refill block`); checks++;
  // Manual contact writing kept on return, force overwrites.
  const manual = buildFieldTemplateItems(t, full).map((x) =>
    x.id === `${t.id}-contact` ? { ...x, text: 'سطر كتبته بنفسي' } : x);
  assert.ok(applyCompanyDataToFieldPaperItems(t, manual, full)
    .some((x) => x.text === 'سطر كتبته بنفسي'), `${t.id} manual line kept`); checks++;
  assert.ok(!applyCompanyDataToFieldPaperItems(t, manual, full, { force: true })
    .some((x) => x.text === 'سطر كتبته بنفسي'), `${t.id} force overwrites manual`); checks++;
  // His moved contact geometry is untouched by completion.
  const moved = stripStamps(buildFieldTemplateItems(t, { phone: full.phone }))
    .map((x) => x.id === `${t.id}-contact`
      ? { ...x, x: 123, y: 456, width: 500, userMovedElement: true } : x);
  const movedFixed = applyCompanyDataToFieldPaperItems(t, moved, full)
    .find((x) => x.id === `${t.id}-contact`);
  assert.deepEqual([movedFixed.x, movedFixed.y, movedFixed.width], [123, 456, 500],
    `${t.id} moved geometry kept`); checks++;
  // Fresh open: no company data, no logo, no stamps; normal
  // return (apply) brings the last filled data back.
  const fresh = buildFieldTemplateItems(t, {});
  const freshText = fresh.map((x) => x.text || '').join(' ');
  for (const v of FIELDS) { assert.ok(!freshText.includes(v), `${t.id} fresh clean of ${v}`); checks++; }
  assert.ok(!fresh.some((x) => x.id === 'company-logo'), `${t.id} fresh no logo`); checks++;
  const back = applyCompanyDataToFieldPaperItems(t, fresh, full);
  assert.ok(back.some((x) => x.id === `${t.id}-contact`
    && FIELDS.every((v) => x.text.includes(v))), `${t.id} normal return full data`); checks++;
  // Name already written as title: block does not repeat it.
  const namedTitle = stripStamps(buildFieldTemplateItems(t, {}))
    .map((x) => x.id === `${t.id}-title` ? { ...x, text: full.name } : x);
  const namedFixed = applyCompanyDataToFieldPaperItems(t, namedTitle, full);
  const nameCount = namedFixed.filter((x) => x.type === 'text'
    && String(x.text || '').includes(full.name)).length;
  assert.equal(nameCount, 1, `${t.id} company name not duplicated`); checks++;
  // Partial company data: only filled fields, no placeholders.
  const partial = buildFieldTemplateItems(t, { phone: full.phone });
  const pc = partial.find((x) => x.id === `${t.id}-contact`);
  assert.ok(pc.text.includes(full.phone) && !/العنوان:|البريد:|الموقع:/.test(pc.text),
    `${t.id} partial data clean`); checks++;
  assert.ok(!partial.some((x) => x.id === 'company-logo'), `${t.id} no logo without logo data`); checks++;
  // Empty company: apply is a no-op (same array).
  assert.equal(applyCompanyDataToFieldPaperItems(t, fresh, {}), fresh,
    `${t.id} empty company no-op`); checks++;
}
// Isolation: the other four fields are byte-identical in
// behaviour — phone/website contact only, no logo, no stamps,
// apply function leaves them untouched.
for (const t of FIELD_TEMPLATES.filter((x) => x.field !== 'paper')) {
  const items = buildFieldTemplateItems(t, full);
  const c = items.find((x) => x.id === `${t.id}-contact`);
  assert.ok(c.text.includes(full.phone) && c.text.includes(full.website)
    && !c.text.includes(full.address) && !c.text.includes(full.email),
    `${t.id} other-field contact unchanged`); checks++;
  assert.ok(!items.some((x) => x.id === 'company-logo'), `${t.id} other-field no logo`); checks++;
  assert.ok(!items.some((x) => x.companyContactV || x.companyLogoV),
    `${t.id} other-field no company stamps`); checks++;
  assert.equal(applyCompanyDataToFieldPaperItems(t, items, full), items,
    `${t.id} apply no-op outside paper`); checks++;
  // One top band + fixed square frame still present.
  assert.equal(items.filter((x) => x.id === `${t.id}-panel`).length, 1, `${t.id} one top band`); checks++;
  assert.ok(items.some((x) => x.id === `${t.id}-frame-square` && x.fixed), `${t.id} fixed frame`); checks++;
}
for (const t of FIELD_TEMPLATES.filter((x) => x.field === 'paper')) {
  const items = buildFieldTemplateItems(t, full);
  assert.equal(items.filter((x) => x.id === `${t.id}-panel`).length, 1, `${t.id} one top band`); checks++;
  assert.ok(items.some((x) => x.id === `${t.id}-frame-square` && x.fixed), `${t.id} fixed frame`); checks++;
  assert.ok(items.some((x) => x.id === `${t.id}-title-rule`), `${t.id} title line present`); checks++;
}

console.log(`test-white-below-company: ${checks} checks, ${cells} cells OK`);
