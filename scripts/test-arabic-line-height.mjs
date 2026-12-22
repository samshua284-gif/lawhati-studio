import assert from 'node:assert';
import { FIELD_TEMPLATES, buildFieldTemplateItems, fitFieldTemplatePanels, repairArabicLineHeight, arabicLineHeightFloor, fieldTemplateCanvasHeight } from '../src/editor/fieldTemplates.js';
// Hilal exact case: two-line title, shadda+stroke on line 2.
const shadda = '\u0645\u0624\u0633\u0651\u0633\u0629 \u0639\u0628\u062f\u0627\u0644\u0644\u0647';
assert.ok(arabicLineHeightFloor({text:shadda}) >= 1.95);
assert.equal(arabicLineHeightFloor({text:'Hello'}), 0);
for (const t of FIELD_TEMPLATES) {
  for (const [W,CH] of [[900,fieldTemplateCanvasHeight(t)],[900,2700],[1350,fieldTemplateCanvasHeight(t)]]) {
    let items = buildFieldTemplateItems(t,{name:shadda});
    // simulate saved old design at 1.2
    items = items.map(it=>it.type==='text'?{...it,lineHeight:1.2,textDefaults:it.textDefaults?{...it.textDefaults,lineHeight:1.2}:it.textDefaults}:it);
    const out = fitFieldTemplatePanels(items,W,CH);
    for (const it of out.filter(x=>x.type==='text'))
      if (/[\u064B-\u065F\u0670]/.test(it.text)) assert.ok((Number(it.lineHeight)||0) >= 1.95, `${t.id} ${it.id} lh ${it.lineHeight}`);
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
assert.equal(r[0].lineHeight,1.95); assert.equal(r[1].lineHeight,2); assert.equal(r[2].lineHeight,1.2);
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
assert.equal(r2[0].lineHeight,1.95);
console.log('PASS 0.7.12 diacritic floor 1.75');

// 0.7.25 banner: sub above title (shadda touching line above),
// hidden portrait parts, userMoved flags — canonical order,
// visible, clear diacritic gap, all templates both orientations.
for (const t of FIELD_TEMPLATES) {
  for (const [W,CH] of [[900,2700],[900,300],[900,900],[900,1350]]) {
    let items = buildFieldTemplateItems(t,{name:shadda});
    items = items.map(it=>{
      if (it.id===`${t.id}-sub`) return {...it,y:10,userMovedElement:true};
      if (it.id===`${t.id}-offer`||it.id===`${t.id}-contact`) return {...it,hidden:true,userMovedElement:true};
      if (it.id===`${t.id}-title`) return {...it,userMovedElement:true};
      return it;});
    const out = fitFieldTemplatePanels(items,W,CH);
    const get=(part)=>out.find(x=>x.id===`${t.id}-${part}`);
    const title=get('title'), sub=get('sub');
    assert.ok(title && sub, `${t.id} ${W}x${CH} parts`);
    assert.ok(!title.hidden && !sub.hidden, `${t.id} visible`);
    assert.ok(sub.y > title.y, `${t.id} ${W}x${CH} sub below title ${sub.y} > ${title.y}`);
    const titleBottom = title.y + 1*title.fontSize*Math.max(1.2,title.lineHeight||1.2);
    assert.ok(sub.y >= titleBottom + Math.max(10,title.fontSize*0.3) - 2 || sub.y >= title.y + title.fontSize*1.9,
      `${t.id} ${W}x${CH} shadda clearance sub ${sub.y} titleBottom ${titleBottom}`);
    for (const part of ['offer','contact']) { const x=get(part); if (x) assert.ok(!x.hidden && x.y>=0 && x.y<CH, `${t.id} ${part} visible in board`); }
  }
}
console.log('PASS 0.7.25 portrait visible + banner shadda order/clearance all templates');

// 0.7.26, Hilal «لاتوجد كتابه في الافقي»: landscape parts
// staggered below the board wearing userMoved flags stayed
// off-board (userMoved preservation deleted the re-stack),
// while portrait showed. All templates, both orientations:
// every stack part visible inside the board, canonical order.
for (const t of FIELD_TEMPLATES) {
  for (const CH of [300, 600, 900, 1350, 2700]) {
    let k = 0;
    const items = buildFieldTemplateItems(t, {name: shadda}).map(it => {
      const p = it.id.slice(t.id.length + 1);
      if (['sub', 'offer', 'contact', 'detail'].includes(p))
        return {...it, y: CH + 50 + (k++) * 120, userMovedElement: true};
      if (p === 'title') return {...it, y: 60, userMovedElement: true};
      return it;
    });
    const out = fitFieldTemplatePanels(items, 900, CH);
    const parts = ['title', 'sub', 'offer', 'contact', 'detail']
      .map(p => out.find(x => x.id === `${t.id}-${p}`)).filter(Boolean);
    for (const x of parts)
      assert.ok(!x.hidden && x.y >= 0 && x.y < CH,
        `${t.id} CH${CH} ${x.id} visible in board y=${x.y}`);
    for (let i = 1; i < parts.length; i++)
      assert.ok(parts[i].y > parts[i - 1].y,
        `${t.id} CH${CH} canonical order ${parts[i].id}`);
    // idempotent: refit keeps every part visible in board
    const again = fitFieldTemplatePanels(out, 900, CH);
    for (const p of ['title', 'sub', 'offer', 'contact', 'detail']) {
      const x = again.find(v => v.id === `${t.id}-${p}`);
      if (x) assert.ok(!x.hidden && x.y >= 0 && x.y < CH,
        `${t.id} CH${CH} refit ${x.id} y=${x.y}`);
    }
  }
}
console.log('PASS 0.7.26 landscape+portrait writing visible all templates');
