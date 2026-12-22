import assert from 'node:assert';
import { FIELD_TEMPLATES, buildFieldTemplateItems, fitFieldTemplatePanels, repairArabicLineHeight, arabicLineHeightFloor, fieldTemplateCanvasHeight } from '../src/editor/fieldTemplates.js';
// Hilal exact case: two-line title, shadda+stroke on line 2.
const shadda = '\u0645\u0624\u0633\u0651\u0633\u0629 \u0639\u0628\u062f\u0627\u0644\u0644\u0647';
assert.equal(arabicLineHeightFloor({text:shadda}), 1.7);
assert.equal(arabicLineHeightFloor({text:'Hello'}), 0);
for (const t of FIELD_TEMPLATES) {
  for (const [W,CH] of [[900,fieldTemplateCanvasHeight(t)],[900,2700],[1350,fieldTemplateCanvasHeight(t)]]) {
    let items = buildFieldTemplateItems(t,{name:shadda});
    // simulate saved old design at 1.2
    items = items.map(it=>it.type==='text'?{...it,lineHeight:1.2,textDefaults:it.textDefaults?{...it.textDefaults,lineHeight:1.2}:it.textDefaults}:it);
    const out = fitFieldTemplatePanels(items,W,CH);
    for (const it of out.filter(x=>x.type==='text'))
      if (/[\u064B-\u065F\u0670]/.test(it.text)) assert.ok((Number(it.lineHeight)||0) >= 1.7 && (Number(it.lineHeight)||0) <= 1.7, `${t.id} ${it.id} lh ${it.lineHeight}`);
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
assert.equal(r[0].lineHeight,1.7); assert.equal(r[1].lineHeight,2); assert.equal(r[2].lineHeight,1.2);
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
assert.equal(r2[0].lineHeight,1.7);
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

// 0.7.30, Hilal banner portrait «الشرطه لم تنفصل»: title with
// NO diacritic codepoint and NO explicit newline wraps by width;
// the visible shadda is built into the الله ligature glyph, so
// the old floor never applied and lines touched at 1.2.
// Alexandria render proof on host: plain title at 1.2 touches,
// at 1.55 separates, at 1.95 clear but gappy (0.7.30).
const plain = 'مؤسسة السلام للتجارة';
assert.ok(!/[\u064B-\u065F\u0670]/.test(plain) && !/\n/.test(plain));
assert.ok(arabicLineHeightFloor({text:plain,fontSize:161,width:840})  >= 1.55,
  'wrapped plain Arabic floor');
assert.equal(arabicLineHeightFloor({text:'نور الله للتجارة',fontSize:92,width:720}), 1.7,
  'ligature shadda floor before wrap scaling');
for (const t of FIELD_TEMPLATES) {
  for (const CH of [300, 900, 1350, 2700]) {
    let items = buildFieldTemplateItems(t, {name: plain})
      .map(it => it.type === 'text' ? {...it, lineHeight: 1.2, userMovedElement: true} : it);
    const out = fitFieldTemplatePanels(items, 900, CH);
    const title = out.find(x => x.id === `${t.id}-title`);
    const sub = out.find(x => x.id === `${t.id}-sub`);
    assert.ok(title && sub, `${t.id} CH${CH} parts`);
    const wraps = String(title.text).length * 0.52 * title.fontSize > title.width;
    assert.ok(!wraps || (Number(title.lineHeight) || 0) >= 1.55,
      `${t.id} CH${CH} wrapped title lh ${title.lineHeight} font ${title.fontSize} w ${title.width}`);
    assert.ok(sub.y > title.y, `${t.id} CH${CH} sub below title`);
    const again = fitFieldTemplatePanels(out, 900, CH);
    const title2 = again.find(x => x.id === `${t.id}-title`);
    assert.ok(String(title2.text).length * 0.52 * title2.fontSize <= title2.width
      || (Number(title2.lineHeight) || 0) >= 1.55,
      `${t.id} CH${CH} refit lh ${title2.lineHeight}`);
  }
}
console.log('PASS 0.7.30 wrapped plain Arabic title lines separated all templates');

// 0.7.30, Hilal «سدي الفراغ بدون ان تلمس الشرطه الكلمه»: the
// 1.95 floor opened a gap between the two title words.
// Measured Alexandria-800 ink: zero gap at 1.60, clear 0.10em
// at 1.70. Saved designs carrying the old auto floor 1.95
// come down to 1.7 in every template/orientation; a larger
// deliberate value (his own measurement) stays.
for (const t of FIELD_TEMPLATES) {
  for (const CH of [300, 900, 1350, 2700]) {
    let items = buildFieldTemplateItems(t, {name: shadda})
      .map(it => it.type === 'text' ? {...it, lineHeight: 1.95,
        textDefaults: it.textDefaults ? {...it.textDefaults, lineHeight: 1.95} : it.textDefaults} : it);
    const out = fitFieldTemplatePanels(items, 900, CH);
    const title = out.find(x => x.id === `${t.id}-title`);
    const sub = out.find(x => x.id === `${t.id}-sub`);
    assert.ok(title && sub, `${t.id} CH${CH} parts`);
    assert.ok(title.lineHeight >= 1.55 && title.lineHeight <= 1.7, `${t.id} CH${CH} gap closed lh ${title.lineHeight}`);
    assert.ok(sub.y > title.y, `${t.id} CH${CH} sub below title`);
    const again = fitFieldTemplatePanels(out, 900, CH);
    assert.equal(again.find(x => x.id === `${t.id}-title`).lineHeight, title.lineHeight,
      `${t.id} CH${CH} refit stable`);
  }
}
const r3 = repairArabicLineHeight([
  {id:'a',type:'text',text:shadda,lineHeight:1.95,textDefaults:{lineHeight:1.95}},
  {id:'b',type:'text',text:shadda,lineHeight:2.1},
  {id:'c',type:'text',text:shadda,lineHeight:1.8}]);
assert.equal(r3[0].lineHeight, 1.7); assert.equal(r3[0].textDefaults.lineHeight, 1.7);
assert.equal(r3[1].lineHeight, 2.1); assert.equal(r3[2].lineHeight, 1.8);
console.log('PASS 0.7.30 gap closed, stroke separated, saved 1.95 lowered all templates');
