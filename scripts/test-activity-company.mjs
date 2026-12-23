// 0.7.55, Hilal: choosing one of the 39 activity templates did
// not show the filled company information. Matrix: all 39
// templates, new + saved-old + fresh, both orientations, full
// data + logo, no duplication, hand deletions honoured, manual
// writing and moved geometry kept, partial/empty data clean.
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { TEMPLATE_VARIANTS, buildActivityTemplateItems,
  applyCompanyDataToActivityItems } from '../src/editor/templates.js';
import { estimatedTextLines, switchBoardOrientation }
  from '../src/editor/boardOrientation.js';

assert.equal(JSON.parse(readFileSync('package.json', 'utf8')).version, '0.7.57');
assert.equal(TEMPLATE_VARIANTS.length, 39);
let checks = 0; let cells = 0;
const company = { name: 'شركة الاختبار للتجارة',
  address: 'مدينة الاختبار، الشارع الرئيسي', phone: '+968 9000 1111',
  email: 'test@example.om', website: 'www.example.om',
  logo: 'data:image/png;base64,iVBORw0KGgo=', logoWidth: 400, logoHeight: 300 };
const FIELDS = [company.name, company.address, company.phone,
  company.email, company.website];
const stripStamps = (items) => items.map((x) => {
  const { companyContactV, companyLogoV, ...rest } = x; return rest;
});
const bottomOf = (x) => x.y + estimatedTextLines(x)
  * x.fontSize * (x.lineHeight || 1.2);

for (const t of TEMPLATE_VARIANTS) {
  cells++;
  // New build: full data + logo, whole block inside the
  // 900x300 landscape board, no overlap with the offer line.
  const items = buildActivityTemplateItems(t, company);
  const contact = items.find((x) => x.id === 'company-contact');
  assert.ok(contact, `${t.id} company block present`); checks++;
  for (const v of FIELDS) {
    assert.ok(contact.text.includes(v), `${t.id} block has ${v}`); checks++;
  }
  assert.equal(items.filter((x) => x.id === 'company-logo').length, 1,
    `${t.id} one logo`); checks++;
  assert.ok(bottomOf(contact) <= 300,
    `${t.id} block inside landscape board (${Math.round(bottomOf(contact))}/300)`);
  checks++;
  const offer = items.find((x) => x.id === 'offer');
  assert.ok(bottomOf(offer) <= contact.y + 2,
    `${t.id} offer clear of company block`); checks++;
  // Vertical board: same items, block + logo survive the turn.
  const turned = switchBoardOrientation(
    { width: 300, height: 100, orientation: 'horizontal' },
    items, 'vertical');
  const tc = turned.items.find((x) => x.id === 'company-contact');
  assert.ok(tc && FIELDS.every((v) => tc.text.includes(v)),
    `${t.id} vertical block complete`); checks++;
  assert.ok(turned.items.some((x) => x.id === 'company-logo'),
    `${t.id} vertical logo`); checks++;
  assert.ok(bottomOf(tc) <= turned.canvasHeight,
    `${t.id} vertical block inside board`); checks++;
  // Saved pre-0.7.55 design (no block, no logo, no stamps):
  // normal return gains both, his edit is kept, no duplicates.
  const oldSaved = stripStamps(buildActivityTemplateItems(t, {}))
    .map((x) => x.id === 'sub' ? { ...x, text: 'تعديل محفوظ' } : x);
  const restored = applyCompanyDataToActivityItems(t, oldSaved, company);
  const rc = restored.find((x) => x.id === 'company-contact');
  assert.ok(rc && FIELDS.every((v) => rc.text.includes(v)),
    `${t.id} saved gains full data`); checks++;
  assert.ok(restored.some((x) => x.id === 'company-logo'),
    `${t.id} saved gains logo`); checks++;
  assert.ok(restored.some((x) => x.text === 'تعديل محفوظ'),
    `${t.id} saved edit kept`); checks++;
  const twice = applyCompanyDataToActivityItems(t, restored, company);
  assert.equal(twice.filter((x) => x.id === 'company-contact').length, 1,
    `${t.id} no contact dup`); checks++;
  assert.equal(twice.filter((x) => x.id === 'company-logo').length, 1,
    `${t.id} no logo dup`); checks++;
  // Hand deletions honoured; force refill revives both.
  const deleted = items.filter((x) => x.id !== 'company-logo'
    && x.id !== 'company-contact');
  const afterDelete = applyCompanyDataToActivityItems(t, deleted, company);
  assert.ok(!afterDelete.some((x) => x.id === 'company-logo'),
    `${t.id} deleted logo stays deleted`); checks++;
  assert.ok(!afterDelete.some((x) => x.id === 'company-contact'),
    `${t.id} deleted block stays deleted`); checks++;
  const forced = applyCompanyDataToActivityItems(t, deleted, company,
    { force: true });
  assert.ok(forced.some((x) => x.id === 'company-logo')
    && forced.some((x) => x.id === 'company-contact'),
    `${t.id} force refill revives both`); checks++;
  // Manual company writing kept on return, force overwrites.
  const manual = items.map((x) => x.id === 'company-contact'
    ? { ...x, text: 'سطر كتبته بنفسي' } : x);
  assert.ok(applyCompanyDataToActivityItems(t, manual, company)
    .some((x) => x.text === 'سطر كتبته بنفسي'),
    `${t.id} manual line kept`); checks++;
  assert.ok(!applyCompanyDataToActivityItems(t, manual, company,
    { force: true }).some((x) => x.text === 'سطر كتبته بنفسي'),
    `${t.id} force overwrites manual`); checks++;
  // His moved stack geometry is untouched; block goes below it.
  const moved = stripStamps(buildActivityTemplateItems(t, {}))
    .map((x) => x.id === 'brand'
      ? { ...x, x: 123, y: 40, userMovedElement: true } : x);
  const movedFixed = applyCompanyDataToActivityItems(t, moved, company);
  const mb = movedFixed.find((x) => x.id === 'brand');
  assert.deepEqual([mb.x, mb.y], [123, 40],
    `${t.id} moved brand geometry kept`); checks++;
  assert.ok(movedFixed.some((x) => x.id === 'company-contact'),
    `${t.id} moved design still gains block`); checks++;
  // Fresh open: no company data, no logo; normal return fills.
  const fresh = buildActivityTemplateItems(t, {});
  const freshText = fresh.map((x) => x.text || '').join(' ');
  for (const v of FIELDS) {
    assert.ok(!freshText.includes(v), `${t.id} fresh clean of ${v}`); checks++;
  }
  assert.ok(!fresh.some((x) => x.id === 'company-logo'
    || x.id === 'company-contact'), `${t.id} fresh unfilled`); checks++;
  assert.ok(applyCompanyDataToActivityItems(t, fresh, company)
    .some((x) => x.id === 'company-contact'),
    `${t.id} normal return fills fresh`); checks++;
  // Name already written as the brand: block does not repeat it.
  const named = stripStamps(buildActivityTemplateItems(t, {}))
    .map((x) => x.id === 'brand' ? { ...x, text: company.name } : x);
  const namedFixed = applyCompanyDataToActivityItems(t, named, company);
  assert.equal(namedFixed.filter((x) => x.type === 'text'
    && String(x.text || '').includes(company.name)).length, 1,
    `${t.id} company name not duplicated`); checks++;
  // Partial data: only filled fields, no placeholders, no logo.
  const partial = buildActivityTemplateItems(t, { phone: company.phone });
  const pc = partial.find((x) => x.id === 'company-contact');
  assert.ok(pc.text.includes(company.phone)
    && !/العنوان:|البريد:|الموقع:/.test(pc.text),
    `${t.id} partial data clean`); checks++;
  assert.ok(!partial.some((x) => x.id === 'company-logo'),
    `${t.id} no logo without logo data`); checks++;
  // Empty company: apply is a no-op (same array).
  assert.equal(applyCompanyDataToActivityItems(t, fresh, {}), fresh,
    `${t.id} empty company no-op`); checks++;
}
// App wiring: choosing a 39-template builds with company data,
// return/refill reach activity templates too.
const app = readFileSync('src/App.jsx', 'utf8');
assert.ok(app.includes('buildActivityTemplateItems(t,company)'),
  'activity choose builds with company data'); checks++;
assert.ok(app.includes('applyCompanyDataToActivityItems(t,'),
  'return/refill reach activity templates'); checks++;
assert.ok(app.includes('...TEMPLATE_VARIANTS].find(x=>x.id===tid)'),
  'refill button reaches activity templates'); checks++;
assert.ok(app.includes('else next=buildActivityTemplateItems(t);'),
  'fresh open stays unfilled'); checks++;

console.log(`test-activity-company: ${checks} checks, ${cells} cells OK`);
