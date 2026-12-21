// 0.4.2: last filled company data restored in ALL paper templates.
import assert from 'node:assert';
import fs from 'node:fs';
import { PAPER_TEMPLATES, buildPaperTemplateItems, applyCompanyDataToPaperItems } from '../src/editor/templates.js';
import { freshBaselineFor, isUneditedFresh } from '../src/editor/templateMemory.js';

const company = { name:'شركة الاختبار', address:'مدينة الاختبار', phone:'+968 9000 1111',
  email:'test@example.om', website:'www.example.om', logo:'data:image/png;base64,AAAA', logoWidth:400, logoHeight:300 };
const fields = [company.name, company.address, company.phone, company.email, company.website];
let pass = 0;
const ok = (c,m)=>{ assert.ok(c,m); pass++; console.log('PASS',m); };

for (const t of PAPER_TEMPLATES) {
  // Fresh open (build with company) shows every filled field + logo.
  const fresh = buildPaperTemplateItems(t, company);
  const freshText = fresh.filter(x=>x.type==='text').map(x=>x.text).join(' ');
  for (const f of fields) ok(freshText.includes(f), `${t.id} fresh shows ${f===company.name?'name':f===company.address?'address':f===company.phone?'phone':f===company.email?'email':'website'}`);
  ok(fresh.some(x=>x.id==='company-logo'&&x.src===company.logo), `${t.id} fresh shows logo`);
  // Normal return: snapshot saved with placeholders (before data
  // was filled / placeholder fresh-open) restores filled data,
  // preserving a non-company user edit.
  const saved = buildPaperTemplateItems(t, {}).map(x =>
    x.id==='mn-items1'||x.id==='inv-row1'||x.id==='lh-body'||x.id==='lb-product'||x.id==='pc-role'
      ? {...x, text:'تعديل المستخدم المحفوظ'} : x);
  const restored = applyCompanyDataToPaperItems(t, saved, company);
  const restoredText = restored.filter(x=>x.type==='text').map(x=>x.text).join(' ');
  for (const f of fields) ok(restoredText.includes(f), `${t.id} restored shows filled field`);
  ok(restored.some(x=>x.id==='company-logo'&&x.src===company.logo), `${t.id} restored adds logo`);
  ok(restoredText.includes('تعديل المستخدم المحفوظ'), `${t.id} restored keeps user edit`);
  ok(!/اسم الشركة|اسم المؤسسة|اسم العلامة|0000 0000/.test(restoredText), `${t.id} restored has no placeholders`);
}
// Manually rewritten brand is last writing: kept.
const card = PAPER_TEMPLATES.find(t=>t.id==='business-card');
const manual = buildPaperTemplateItems(card, company).map(x=>x.id==='pc-brand'?{...x,text:'اسم كتبته بنفسي'}:x);
ok(applyCompanyDataToPaperItems(card, manual, company).find(x=>x.id==='pc-brand').text==='اسم كتبته بنفسي',
  'manual brand writing preserved');
// Partial company line (phone only) completed with address etc.
const partial = buildPaperTemplateItems(card, {phone:company.phone});
const completed = applyCompanyDataToPaperItems(card, partial, company);
ok(completed.find(x=>x.id==='pc-contact').text.includes(company.address), 'partial contact completed with address');
// No company data: unchanged.
const plain = buildPaperTemplateItems(card, {});
ok(applyCompanyDataToPaperItems(card, plain, {})===plain, 'no company data leaves design unchanged');

const app = fs.readFileSync(new URL('../src/App.jsx', import.meta.url),'utf8');
ok(app.includes('applyCompanyDataToPaperItems(t,copy(snap.items),company)'), 'normal tap restore wired');
ok(app.includes('buildPaperTemplateItems(t,{})'), '0.4.3 fresh open placeholders, no last filled company data');
ok(app.includes('applyCompanyDataToPaperItems(t,copy(itemsRef.current),company)'), 'icon tap after unfilled fresh returns company data');
console.log(`\n${pass} PASS`);
console.log('PASS company data all paper templates');

// Clarification 13:06: fresh open not filled -> icon tap returns
// last filled company data, every paper template.
for (const t of PAPER_TEMPLATES) {
  const freshUnfilled = buildPaperTemplateItems(t, {}); // 0.4.3 fresh: placeholders, no company data
  ok(!freshUnfilled.some(x=>x.id==='company-logo') && !fields.some(f=>freshUnfilled.filter(x=>x.type==='text').map(x=>x.text).join(' ').includes(f)), `${t.id} fresh open has no last filled company data/logo`);
  const baseline = freshBaselineFor(t.id, freshUnfilled);
  ok(isUneditedFresh(baseline, t.id, freshUnfilled), `${t.id} fresh unfilled recognised`);
  const lastWritten = buildPaperTemplateItems(t, {}); // old snapshot placeholders
  const onIconTap = applyCompanyDataToPaperItems(t, lastWritten, company);
  const txt = onIconTap.filter(x=>x.type==='text').map(x=>x.text).join(' ');
  ok(fields.every(f=>txt.includes(f)) && onIconTap.some(x=>x.id==='company-logo'),
    `${t.id} icon tap after fresh returns last filled company data`);
}
console.log('PASS fresh-unfilled icon tap company data');
