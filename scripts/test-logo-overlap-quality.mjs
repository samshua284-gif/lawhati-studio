// 0.4.3: logo clear of company texts in every paper template
// (fresh + restored old geometry), quality reset reports change.
import assert from 'node:assert';
import fs from 'node:fs';
import { PAPER_TEMPLATES, buildPaperTemplateItems, applyCompanyDataToPaperItems } from '../src/editor/templates.js';
import { resetExportQuality, EXPORT_QUALITY_DEFAULT } from '../src/editor/sectionResets.js';

const company = { name:'شركة الاختبار الطويلة للتجارة', address:'مدينة الاختبار الحي الأول', phone:'+968 9000 1111',
  email:'test@example.om', website:'www.example.om', logo:'data:image/png;base64,AAAA', logoWidth:300, logoHeight:400 };
const rect = x => ({x:x.x||0,y:x.y||0,w:x.width||0,
  h:x.type==='text'?(x.fontSize||20)*(x.lineHeight||1.2)*Math.max(1,String(x.text||'').split('\n').length):(x.height||0)});
const overlaps = (a,b)=>a.x<b.x+b.w&&b.x<a.x+a.w&&a.y<b.y+b.h&&b.y<a.y+a.h;
const COMPANY_IDS=['pc-brand','pc-role','pc-contact','pc-web','inv-title','inv-company','lh-brand','lh-sub','lb-brand','lb-footer','mn-title','mn-sub','mn-footer'];
let pass=0; const ok=(c,m)=>{assert.ok(c,m);pass++;console.log('PASS',m);};

for (const t of PAPER_TEMPLATES) {
  for (const [label,items] of [
    ['fresh', buildPaperTemplateItems(t,company)],
    // Restored: saved before logo/company data, full-width boxes.
    ['restored', applyCompanyDataToPaperItems(t, buildPaperTemplateItems(t,{}), company)],
    // Restored with logo manually left over the company line.
    ['restored-logo-over-text', applyCompanyDataToPaperItems(t,
      buildPaperTemplateItems(t,company).map(x=>x.id==='company-logo'?{...x,x:600,y:60}:x), company)],
  ]) {
    const logo=items.find(x=>x.id==='company-logo');
    ok(!!logo, `${t.id} ${label} has logo`);
    for (const txt of items.filter(x=>x.type==='text'&&COMPANY_IDS.includes(x.id)))
      ok(!overlaps(rect(logo),rect(txt)), `${t.id} ${label} logo clear of ${txt.id}`);
    ok(items.indexOf(logo)<items.findIndex(x=>x.type==='text'), `${t.id} ${label} logo behind texts`);
  }
}
ok(resetExportQuality('high').quality===EXPORT_QUALITY_DEFAULT && resetExportQuality('high').changed, 'quality high resets to standard');
ok(resetExportQuality('quick').changed, 'quality quick resets');
ok(!resetExportQuality('standard').changed && resetExportQuality('standard').quality==='standard', 'quality already standard reported');
const app=fs.readFileSync(new URL('../src/App.jsx',import.meta.url),'utf8');
ok(app.includes('resetExportQuality(quality)')&&app.includes("safeSet('lawhati-quality',r.quality)"), 'quality reset wired + persisted');
ok(app.includes('على الافتراضي أصلًا'), 'already-default notice wired');
console.log(`\n${pass} PASS`);
console.log('PASS logo overlap + quality reset');
