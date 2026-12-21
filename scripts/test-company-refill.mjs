// 0.4.4 (Hilal proposal): «إعادة تعبئة بيانات القوالب» button beside
// company-data reset refills last filled company data+logo into the
// current paper template, visibly; empty fields get honest notice.
import assert from 'node:assert';
import fs from 'node:fs';
import { PAPER_TEMPLATES, buildPaperTemplateItems, applyCompanyDataToPaperItems } from '../src/editor/templates.js';

const company = { name:'شركة الاختبار', address:'مدينة الاختبار', phone:'+968 9000 1111',
  email:'test@example.om', website:'www.example.om', logo:'data:image/png;base64,AAAA', logoWidth:400, logoHeight:300 };
const fields = [company.name, company.address, company.phone, company.email, company.website];
let pass = 0;
const ok = (c,m)=>{ assert.ok(c,m); pass++; console.log('PASS',m); };

for (const t of PAPER_TEMPLATES) {
  // Fresh unfilled design + manually edited company line + a
  // deleted company text: explicit refill restores everything.
  let items = buildPaperTemplateItems(t, {})
    .map(x => x.id==='pc-brand'||x.id==='lh-brand'||x.id==='lb-brand' ? {...x,text:'اسم عدلته يدويا'} : x)
    .filter(x => x.id!=='mn-footer');
  const refilled = applyCompanyDataToPaperItems(t, items, company, {force:true});
  const txt = refilled.filter(x=>x.type==='text').map(x=>x.text).join(' ');
  ok(fields.every(f=>txt.includes(f)), `${t.id} refill shows all filled fields`);
  ok(refilled.some(x=>x.id==='company-logo'&&x.src===company.logo), `${t.id} refill shows logo`);
  ok(!txt.includes('اسم عدلته يدويا'), `${t.id} refill overwrites manual company line`);
  // Normal return (no force) still preserves manual writing.
  const manual = buildPaperTemplateItems(t, company)
    .map(x => x.id==='pc-brand'||x.id==='lh-brand'||x.id==='lb-brand' ? {...x,text:'اسم كتبته بنفسي'} : x);
  const kept = applyCompanyDataToPaperItems(t, manual, company);
  if (manual.some(x=>x.text==='اسم كتبته بنفسي')) ok(kept.some(x=>x.text==='اسم كتبته بنفسي'), `${t.id} normal return keeps manual brand`);
}
// Empty company: refill logic leaves design unchanged (button shows
// honest fill-first notice instead).
const card = PAPER_TEMPLATES[0];
const plain = buildPaperTemplateItems(card, {});
ok(applyCompanyDataToPaperItems(card, plain, {}, {force:true})===plain, 'empty company refill unchanged');

const app = fs.readFileSync(new URL('../src/App.jsx', import.meta.url),'utf8');
const css = fs.readFileSync(new URL('../src/style.css', import.meta.url),'utf8');
const i18n = fs.readFileSync(new URL('../src/i18n.js', import.meta.url),'utf8');
ok(app.includes('data-lawhati-company-refill'), 'refill button present');
ok(app.includes('company-data-actions'), 'refill beside company reset');
const actions=app.slice(app.indexOf('company-data-actions')); ok(actions.indexOf('إعادة الضبط الافتراضي لبيانات الشركة') < actions.indexOf('إعادة تعبئة بيانات القوالب'), 'refill next to reset');
ok(app.includes("{force:true}"), 'refill forces company data');
ok(app.includes('بيانات الشركة فارغة؛ املأها أولاً'), 'empty fields honest notice');
ok(app.includes('افتح قالبًا ورقيًا أولاً'), 'non-paper honest notice');
ok(css.includes('.company-data-actions{display:grid;grid-template-columns:1fr 1fr'), 'side-by-side smaller buttons');
ok(css.includes('@media (max-width:380px){.company-data-actions{grid-template-columns:1fr}}'), 'responsive stack narrow');
ok(i18n.includes('"إعادة تعبئة بيانات القوالب": "Refill Template Company Data"'), 'english label');
console.log(`\n${pass} PASS`);
console.log('PASS company refill button');
