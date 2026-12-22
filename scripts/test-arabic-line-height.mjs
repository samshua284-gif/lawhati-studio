import assert from 'node:assert';
import { FIELD_TEMPLATES, buildFieldTemplateItems, fitFieldTemplatePanels, repairArabicLineHeight, arabicLineHeightFloor, fieldTemplateCanvasHeight } from '../src/editor/fieldTemplates.js';
// Hilal exact case: two-line title, shadda+stroke on line 2.
const shadda = '\u0645\u0624\u0633\u0651\u0633\u0629 \u0639\u0628\u062f\u0627\u0644\u0644\u0647';
assert.ok(arabicLineHeightFloor({text:shadda}) >= 1.75);
assert.equal(arabicLineHeightFloor({text:'Hello'}), 0);
for (const t of FIELD_TEMPLATES) {
  for (const [W,CH] of [[900,fieldTemplateCanvasHeight(t)],[900,2700],[1350,fieldTemplateCanvasHeight(t)]]) {
    let items = buildFieldTemplateItems(t,{name:shadda});
    // simulate saved old design at 1.2
    items = items.map(it=>it.type==='text'?{...it,lineHeight:1.2,textDefaults:it.textDefaults?{...it.textDefaults,lineHeight:1.2}:it.textDefaults}:it);
    const out = fitFieldTemplatePanels(items,W,CH);
    for (const it of out.filter(x=>x.type==='text'))
      if (/[\u064B-\u065F\u0670]/.test(it.text)) assert.ok((Number(it.lineHeight)||0) >= 1.75, `${t.id} ${it.id} lh ${it.lineHeight}`);
    const title = out.find(x=>x.id===`${t.id}-title`), sub = out.find(x=>x.id===`${t.id}-sub`);
    if (title && sub) {
      const titleH = 2 * title.fontSize * title.lineHeight;
      assert.ok(sub.y >= title.y + Math.min(titleH, title.fontSize*title.lineHeight) - 1, `${t.id} sub clear`);
    }
    // idempotent
    const again=fitFieldTemplatePanels(out,W,CH); const third=fitFieldTemplatePanels(again,W,CH); third.forEach((x,i)=>{ if(t.style==='classic') return;assert.ok(Math.abs((x.y||0)-(again[i].y||0))<=2,`${t.id} stable ${x.id} ${again[i].y}->${x.y}`); assert.equal(x.lineHeight,again[i].lineHeight);});
  }
}
// user text repaired, deliberate larger kept, latin untouched
const r = repairArabicLineHeight([{id:'a',type:'text',text:shadda,lineHeight:1.2},{id:'b',type:'text',text:shadda,lineHeight:2},{id:'c',type:'text',text:'Hi',lineHeight:1.2}]);
assert.equal(r[0].lineHeight,1.75); assert.equal(r[1].lineHeight,2); assert.equal(r[2].lineHeight,1.2);
console.log('PASS arabic line height shadda all templates');

// Hilal banner portrait: sub must clear two-line title, landscape too
for (const t of FIELD_TEMPLATES.filter(x=>x.field==='banner')) {
  for (const CH of [300,2700]) {
    let items=buildFieldTemplateItems(t,{name:shadda}).map(it=>it.type==='text'?{...it,lineHeight:1.2}:it);
    const out=fitFieldTemplatePanels(items,900,CH);
    const title=out.find(x=>x.id===`${t.id}-title`), sub=out.find(x=>x.id===`${t.id}-sub`);
    assert.ok(sub.y >= title.y + title.fontSize*title.lineHeight, `${t.id} CH${CH} sub ${sub.y} title ${title.y}+${title.fontSize*title.lineHeight}`);
  }
}
console.log('PASS banner portrait sub clear');

// 0.7.12: saved design already at 1.55 still repaired to 1.75
const r2 = repairArabicLineHeight([{id:'a',type:'text',text:shadda,lineHeight:1.55}]);
assert.equal(r2[0].lineHeight,1.75);
console.log('PASS 0.7.12 diacritic floor 1.75');
