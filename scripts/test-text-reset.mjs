// 0.2.96, Hilal: «اعادة الضبط لاتعمل» — reset under the text box
// must visibly restore the text's original size/font/colour, remove
// the stray «نص جديد» under the company name, and the font-size
// slider must agree with the rendered size.
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { resetSelectedText, removeStrayPlaceholderTexts, isStrayPlaceholderText } from '../src/editor/textReset.js';
import { buildPaperTemplateItems, buildActivityTemplateItems, PAPER_TEMPLATES, TEMPLATE_VARIANTS, paperTemplateCanvasHeight } from '../src/editor/templates.js';
import { estimatedTextLines } from '../src/editor/boardOrientation.js';
import { clampTextSize } from '../src/editor/textSize.js';

// His case: letterhead date/number text shrunk to font size 8,
// wrong font/colour/alignment, effects on. Reset -> template
// original (23, Tahoma, right, #333333), words/position preserved.
const shrunk = { id: 'lh-date', type: 'text', text: 'التاريخ: 21/12/2026   الرقم: 0000',
  x: 70, y: 245, width: 760, fontSize: 8, fontFamily: 'Cairo', align: 'center',
  fill: '#ff0000', bold: true, lineHeight: 2.5, letterSpacing: 4,
  stroke: '#00f', strokeWidth: 3, shadowBlur: 20, rotation: -12, opacity: 0.6 };
const r = resetSelectedText(shrunk, { primaryColor: '#244b42', company: { address: '', website: '' } });
assert.equal(r.action, 'reset');
assert.equal(r.patch.fontSize, 23, 'font size restored from 8 to template 23');
assert.equal(r.patch.fontFamily, 'Tahoma');
assert.equal(r.patch.align, 'right');
assert.equal(r.patch.fill, '#333333');
assert.equal(r.patch.bold, false);
assert.equal(r.patch.lineHeight, 1.2);
assert.deepEqual([r.patch.letterSpacing, r.patch.stroke, r.patch.shadowBlur, r.patch.rotation, r.patch.opacity],
  [0, '', 0, 0, 1], 'spacing/effects cleared');
const after = { ...shrunk, ...r.patch };
assert.deepEqual([after.x, after.y, after.width],
  [70, 245, 760], 'position/width preserved');
assert.ok(after.text.includes('التاريخ'), 'template words restored (0.2.99)');
assert.equal(clampTextSize(after.fontSize), 23, 'slider value matches rendered size');

// Stamped baseline (new template application) wins over library.
const lh = PAPER_TEMPLATES.find(t => t.id === 'letterhead');
const built = buildPaperTemplateItems(lh, { name: 'مؤسسة النور', address: '', phone: '+968 9000 0000', email: '', website: '' });
const brand = built.find(i => i.id === 'lh-brand');
assert.ok(brand.textDefaults, 'template text stamped with baseline');
assert.equal(brand.textDefaults.fontSize, brand.fontSize, 'baseline = applied size');
const messed = { ...brand, fontSize: 8, fill: '#000000', align: 'left' };
const rb = resetSelectedText(messed, { primaryColor: '#244b42', company: {} });
assert.equal(rb.patch.fontSize, brand.fontSize, 'reset returns stamped size');
assert.equal(rb.patch.fill, brand.fill, 'reset returns stamped colour');
assert.equal(rb.patch.align, 'right');

// Generic new text resets to 42/Tahoma/centre/primary.
const generic = { id: 'txt123', type: 'text', text: 'عنوان المحل', x: 10, y: 10, width: 340,
  fontSize: 8, fontFamily: 'Cairo', fill: '#111111', align: 'left' };
const rg = resetSelectedText(generic, { primaryColor: '#e9b94f', company: { address: 'أدم', website: 'example.om' } });
assert.deepEqual([rg.patch.fontSize, rg.patch.fontFamily, rg.patch.align, rg.patch.fill],
  [42, 'Tahoma', 'center', '#e9b94f'], 'generic defaults restored');

// Stray «نص جديد» under company name: removed on load/reset when
// address/website cleared; kept when both fields present or edited.
const stray = { id: 'txt1700000000000', type: 'text', text: 'نص جديد', x: 280, y: 120, width: 340, fontSize: 42 };
const keep = { id: 'lh-brand', type: 'text', text: 'اسم الشركة', x: 70, y: 65, width: 760, fontSize: 54 };
assert.ok(isStrayPlaceholderText(stray, { address: '', website: '' }), 'stray detected, fields cleared');
assert.ok(!isStrayPlaceholderText(stray, { address: 'أدم', website: 'example.om' }), 'kept when fields present');
assert.ok(!isStrayPlaceholderText({ ...stray, text: 'عروض اليوم' }, { address: '', website: '' }), 'edited text kept');
const cleaned = removeStrayPlaceholderTexts([keep, stray], { address: '', website: '' });
assert.deepEqual(cleaned.items.map(i => i.id), ['lh-brand'], 'stray removed, design kept');
assert.equal(cleaned.removed, 1);
assert.equal(resetSelectedText(stray, { company: { address: '', website: '' } }).action, 'remove',
  'reset on stray removes it');

// Wiring: visible reset, cleanup on load/import/company-clear,
// slider LTR so thumb position matches value, notice confirms.
const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
assert.ok(app.includes('resetSelectedText(active,{primaryColor:gold,company,boardHeight:canvasHeight,boardWidth:canvasWidth})'), 'reset wired to visible restore');
assert.ok(app.includes('removeStrayPlaceholderTexts(result.items,company)'), 'cleanup on design load');
assert.ok(app.includes('removeStrayPlaceholderTexts(p.items,company)'), 'cleanup on project import');
assert.ok(app.includes('[company.address,company.website]'), 'cleanup when fields cleared');
assert.ok(app.includes('dir="ltr" data-lawhati-font-size'), 'font slider LTR, thumb matches value');
assert.ok(app.includes('value={clampTextSize(active.fontSize)}'), 'slider value = clamped rendered size');
assert.ok(app.includes('رجعت كلمات القالب الأصلية'), 'notice confirms template words restored');
const i18n = readFileSync(new URL('../src/i18n.js', import.meta.url), 'utf8');
assert.ok(i18n.includes('original template words'), 'English notice');
console.log('PASS text reset: 8->23 template size/font/colour/alignment restored, words/position kept; stray «نص جديد» removed; slider synced LTR');

// 0.2.99, Hilal: reset notice showed, text unchanged in editor AND
// box (business-card role edited to a job title). Reset restores
// template words+style; canvas and textarea both render item.text.
const card = PAPER_TEMPLATES.find(t => t.id === 'business-card');
const cardBuilt = buildPaperTemplateItems(card, {});
const role = cardBuilt.find(i => i.id === 'pc-role');
const edited = { ...role, text: 'الاسم الكامل · سائق سيارة', fontSize: 28, fontFamily: 'Tahoma' };
const rr = resetSelectedText(edited, { primaryColor: '#244b42', company: {} });
assert.equal(rr.action, 'reset');
assert.equal(rr.patch.text, role.text, 'template words restored');
assert.equal(rr.patch.fontSize, 28);
const synced = { ...edited, ...rr.patch };
assert.equal(synced.text, role.text, 'canvas text = textarea value (same item)');
// Already at baseline: honest 'already', no fake success.
const again = resetSelectedText(synced, { primaryColor: '#244b42', company: {} });
assert.equal(again.action, 'already', 'already original reported honestly');
assert.ok(app.includes('بكلمات القالب الأصلية وفي حجمه وموضعه الأصليين'), 'already notice wired');
assert.ok(app.includes('value={active.text}'), 'textarea controlled by item text');
console.log('PASS text reset content: edited role words restored in canvas+box; already-original honest');

// 0.3.1, Hilal: «بعد اعادة ضبط الهاتف» font 271 giant covering
// the card. Stamped baseline scaled up -> reset caps at library
// size and box/board fit; existing huge text repaired.
const card2 = buildPaperTemplateItems(PAPER_TEMPLATES.find(t=>t.id==='business-card'), {});
const phone = card2.find(i=>i.id==='pc-contact');
const huge = { ...phone, fontSize: 271, textDefaults: { ...phone.textDefaults, fontSize: 271 } };
const rh = resetSelectedText(huge, { primaryColor:'#735437', company:{}, boardHeight: 500 });
assert.equal(rh.patch.fontSize, 25, 'phone reset 271 -> original 25');
assert.equal(rh.patch.textDefaults.fontSize, 25, 'baseline repaired too');
// Generic huge baseline capped to box width fit.
const genHuge = { id:'txt9', type:'text', text:'عنوان المحل', x:10,y:10,width:340,fontSize:271,
  textDefaults:{text:'عنوان المحل',fontSize:271,fontFamily:'Tahoma',align:'center',fill:'#e9b94f',bold:true,lineHeight:1.2} };
const rgh = resetSelectedText(genHuge, { company:{address:'x',website:'y'}, boardHeight:500 });
assert.ok(rgh.patch.fontSize <= 90, 'generic huge capped to box fit: '+rgh.patch.fontSize);
assert.equal(estimatedTextLines({...genHuge, fontSize:rgh.patch.fontSize}), 1, 'fits one line');
// ALL 44 templates: mess every text to 271 (item + baseline),
// reset, size back at/below original and fits its box/board.
let checked=0;
for (const t of TEMPLATE_VARIANTS) {
  for (const item of buildActivityTemplateItems(t).filter(i=>i.type==='text')) {
    const messed={...item,fontSize:271,textDefaults:{...item.textDefaults,fontSize:271}};
    const rr2=resetSelectedText(messed,{company:{},boardHeight:300});
    assert.ok(rr2.patch.fontSize<=item.fontSize, t.id+'/'+item.id+' reset <= original');
    assert.ok(rr2.patch.fontSize*(rr2.patch.lineHeight||1.2)<=300, t.id+' fits board height');
    checked++;
  }
}
for (const t of PAPER_TEMPLATES) {
  const bh=paperTemplateCanvasHeight(t);
  for (const item of buildPaperTemplateItems(t,{}).filter(i=>i.type==='text')) {
    const messed={...item,fontSize:271,textDefaults:{...item.textDefaults,fontSize:271}};
    const rr2=resetSelectedText(messed,{company:{},boardHeight:bh});
    assert.ok(rr2.patch.fontSize<=item.fontSize, t.id+'/'+item.id+' reset <= original '+rr2.patch.fontSize+'<='+item.fontSize);
    const written=String(rr2.patch.text).split(/\r?\n/).length;
    assert.ok(estimatedTextLines({...item,text:rr2.patch.text,fontSize:rr2.patch.fontSize})<=written+1,
      t.id+'/'+item.id+' fits box');
    checked++;
  }
}
console.log('PASS text reset fit: phone 271->25, generic capped, all-template texts checked='+checked);

// 0.3.6, Hilal chose: «ترجع كلمات القالب الأصلية وتمسح أسعاري»
// — edited phone digits are erased back to template words.
const phoneEdited = { ...huge, text: 'الهاتف: 9000 1234' };
const rp = resetSelectedText(phoneEdited, { primaryColor:'#735437', company:{}, boardHeight:500 });
assert.equal(rp.patch.text, phone.text, 'phone edit erased to template words');
assert.ok(!rp.patch.text.includes('9000 1234'), 'edited digits gone');
assert.equal(rp.patch.fontSize, 25, 'size still restored');
assert.equal(({...phoneEdited, ...rp.patch}).text, phone.text, 'canvas=textarea template text');
console.log('PASS text reset digits: edited phone erased to template words, size 271->25');

// Company name reset visibly changes words to template original.
const brandEdited = { ...card2.find(i=>i.id==='pc-brand'), text:'مؤسسة النور' };
const rbrand = resetSelectedText(brandEdited, { company:{}, boardHeight:500 });
assert.equal(rbrand.action,'reset');
assert.notEqual(rbrand.patch.text,'مؤسسة النور','brand words restored visibly');
assert.equal(rbrand.patch.fontSize,62,'brand size sane baseline 62');
const brandAgain = resetSelectedText({...brandEdited,...rbrand.patch},{company:{},boardHeight:500});
assert.equal(brandAgain.action,'already','truly baseline -> honest already');
console.log('PASS brand reset: edited name -> template words, font 62, already honest');

// 0.3.2, Hilal: food-menu lines written at font 298 covering the
// board. Existing giant menu text: reset repairs to template 25,
// 0.3.6: his edited lines/prices erased to template lines.
{
  const menu = PAPER_TEMPLATES.find(t => t.id === 'menu');
  const bh = paperTemplateCanvasHeight(menu);
  const items1 = buildPaperTemplateItems(menu, {}).find(i => i.id === 'mn-items1');
  const editedText = 'سلطة طازجة خيار خس 1.500 ر.ع\nشوربة اليوم جزر طماط 1.200 ر.ع\nمقبلات مشكلة جبن خبز 2.500 ر.ع';
  const giant = { ...items1, text: editedText, fontSize: 298,
    textDefaults: { ...items1.textDefaults, fontSize: 298 } };
  const rm = resetSelectedText(giant, { company: {}, boardHeight: bh });
  assert.equal(rm.action, 'reset');
  assert.equal(rm.patch.fontSize, 25, 'menu giant 298 -> template 25');
  assert.equal(rm.patch.text, items1.text, 'menu edited prices erased to template lines');
  assert.equal(rm.patch.textDefaults.fontSize, 25, 'menu baseline repaired');
  const written = editedText.split('\n').length;
  assert.ok(estimatedTextLines({ ...giant, text: rm.patch.text, fontSize: rm.patch.fontSize }) <= written,
    'menu text fits its box lines after reset');
  // Audit every multi-line text in all 44 templates at 298.
  let multi = 0;
  const audit = (item, boardH, label) => {
    if (!String(item.text).includes('\n')) return;
    const g = { ...item, fontSize: 298, textDefaults: { ...item.textDefaults, fontSize: 298 } };
    const r = resetSelectedText(g, { company: {}, boardHeight: boardH });
    assert.ok(r.patch.fontSize <= item.fontSize, label + '/' + item.id + ' multi-line reset <= original');
    assert.ok(r.patch.fontSize * (r.patch.lineHeight || 1.2)
      * String(r.patch.text).split('\n').length <= boardH + 1, label + '/' + item.id + ' fits board height');
    multi++;
  };
  for (const t of TEMPLATE_VARIANTS)
    for (const item of buildActivityTemplateItems(t).filter(i => i.type === 'text')) audit(item, 300, t.id);
  for (const t of PAPER_TEMPLATES)
    for (const item of buildPaperTemplateItems(t, {}).filter(i => i.type === 'text'))
      audit(item, paperTemplateCanvasHeight(t), t.id);
  assert.ok(multi >= 4, 'multi-line audit covered texts: ' + multi);
  console.log('PASS menu reset: 298->25 template lines restored, multi-line audit all templates checked=' + multi);
}

// 0.3.3, Hilal: «ايضا اعادة الضبط لاتعمل» — controls showed font
// 25/Tahoma/right yet editor writing stayed giant: leftover node
// scale (rendered = fontSize x scale) and box width scaled with
// the drag. Reset clears scale and repairs insane geometry.
{
  const menu = PAPER_TEMPLATES.find(t => t.id === 'menu');
  const bh = paperTemplateCanvasHeight(menu);
  const items1 = buildPaperTemplateItems(menu, {}).find(i => i.id === 'mn-items1');
  const editedText = 'سلطة طازجة خيار خس 1.500 ر.ع\nشوربة اليوم جزر طماط 1.200 ر.ع\nمقبلات مشكلة جبن خبز 2.500 ر.ع';
  // His exact state after the old reset: font already 25, but
  // scale ~12 and width/x scaled up with the earlier drag.
  const giant = { ...items1, text: editedText, fontSize: 25,
    scaleX: 11.92, scaleY: 11.92, width: 8820, x: -3960, y: 340 };
  const rm = resetSelectedText(giant, { company: {}, boardHeight: bh, boardWidth: 900 });
  assert.equal(rm.action, 'reset', 'giant scale is a real reset, not already');
  assert.deepEqual([rm.patch.scaleX, rm.patch.scaleY], [1, 1], 'scale cleared');
  assert.equal(rm.patch.fontSize * rm.patch.scaleY, 25, 'rendered size = baseline 25');
  assert.deepEqual([rm.patch.x, rm.patch.y, rm.patch.width], [80, 340, 740],
    'baseline box restored');
  assert.equal(rm.patch.text, items1.text, 'words/prices erased to template');
  const after = { ...giant, ...rm.patch };
  assert.ok(after.x >= 0 && after.x + after.width <= 900, 'fits board width');
  assert.ok(after.y + 3 * after.fontSize * after.lineHeight * after.scaleY <= bh,
    'fits board height');
  assert.equal(resetSelectedText(after, { company: {}, boardHeight: bh, boardWidth: 900 }).action,
    'already', 'second reset honest already');
  // 0.3.5: moved menu text returns to its baseline place/box.
  const moved = { ...items1, text: editedText, x: 60, y: 400, width: 700, scaleX: 3, scaleY: 3 };
  const rv = resetSelectedText(moved, { company: {}, boardHeight: bh, boardWidth: 900 });
  assert.equal(rv.action, 'reset', 'moved text reset is a visible change');
  assert.deepEqual([rv.patch.x, rv.patch.y, rv.patch.width],
    [items1.x, items1.y, items1.width], 'baseline position/box restored');
  assert.equal(rv.patch.text, items1.text, 'words/prices erased to template');
  assert.deepEqual([rv.patch.scaleX, rv.patch.scaleY], [1, 1]);
  // Wiring: canvas renders item scale so the reset patch reaches
  // the Konva node; transform commit never stores a scale.
  const canvas = readFileSync(new URL('../src/editor/DesignCanvas.jsx', import.meta.url), 'utf8');
  assert.ok(canvas.includes('scaleX={1} scaleY={1}'),
    '0.3.4: text node scale constant 1 (rendered = fontSize)');
  const tt = readFileSync(new URL('../src/editor/textTransform.js', import.meta.url), 'utf8');
  assert.ok(tt.includes('scaleX: 1, scaleY: 1'), 'transform commit clears stored scale');
  // Audit ALL 44 templates: giant scale + scaled box -> reset
  // rendered size at/below original, geometry inside the board.
  let checked = 0;
  const audit = (item, boardH, label) => {
    const g = { ...item, scaleX: 12, scaleY: 12,
      width: (item.width || 340) * 12, x: -2000, y: item.y };
    const r = resetSelectedText(g, { company: {}, boardHeight: boardH, boardWidth: 900 });
    assert.equal(r.action, 'reset', label + '/' + item.id);
    assert.deepEqual([r.patch.scaleX, r.patch.scaleY], [1, 1], label + '/' + item.id + ' scale 1');
    assert.ok(r.patch.fontSize * r.patch.scaleY <= item.fontSize,
      label + '/' + item.id + ' rendered <= original');
    assert.ok(r.patch.x >= 0 && r.patch.x + r.patch.width <= 900,
      label + '/' + item.id + ' inside board width');
    assert.ok(r.patch.y >= 0 && r.patch.y <= boardH, label + '/' + item.id + ' inside board height');
    checked++;
  };
  for (const t of TEMPLATE_VARIANTS)
    for (const item of buildActivityTemplateItems(t).filter(i => i.type === 'text')) audit(item, 300, t.id);
  for (const t of PAPER_TEMPLATES)
    for (const item of buildPaperTemplateItems(t, {}).filter(i => i.type === 'text'))
      audit(item, paperTemplateCanvasHeight(t), t.id);
  assert.ok(checked >= 147, 'scale audit covered texts: ' + checked);
  console.log('PASS reset scale: font25 x scale12 -> rendered 25, box restored, words kept; all-template scale audit checked=' + checked);
}

// 0.3.6 explicit: menu items2 edited prices -> exact template
// lines; company name edit -> template; user-added text ->
// creation words; already only when words+all baseline.
{
  const menu = PAPER_TEMPLATES.find(t => t.id === 'menu');
  const bh = paperTemplateCanvasHeight(menu);
  const items2 = buildPaperTemplateItems(menu, {}).find(i => i.id === 'mn-items2');
  const edited2 = { ...items2, text: 'طبق اليوم أرز عيش 3.500 ر.ع\nمشاوي مشكلة لحم دجاج 4.500 ر.ع\nطبق خاص سلطه 5.000 ر.ع' };
  const r2 = resetSelectedText(edited2, { company: {}, boardHeight: bh, boardWidth: 900 });
  assert.equal(r2.action, 'reset', 'edited prices = real reset even at font 25/place');
  assert.equal(r2.patch.text, items2.text, 'exact template lines back');
  assert.ok(!r2.patch.text.includes('أرز'), 'his edited words erased');
  const after2 = { ...edited2, ...r2.patch };
  assert.equal(resetSelectedText(after2, { company: {}, boardHeight: bh, boardWidth: 900 }).action,
    'already', 'already only at full baseline incl words');
  const userText = { id:'txt42', type:'text', text:'عروض 50%', x:280,y:120,width:340,
    fontSize:60,fontFamily:'Cairo',align:'left',fill:'#111111',bold:false,lineHeight:1.2,
    textDefaults:{text:'نص جديد',fontSize:42,fontFamily:'Tahoma',align:'center',fill:'#e9b94f',bold:true,lineHeight:1.2,x:280,y:120,width:340} };
  const ru = resetSelectedText(userText, { company:{address:'x',website:'y'}, boardHeight:500, boardWidth:900 });
  assert.equal(ru.patch.text, 'نص جديد', 'user-added restores creation words');
  assert.equal(ru.patch.fontSize, 42);
  console.log('PASS 0.3.6 reset semantics: template words erase edits/prices/phone; user text creation words; already honest');
}
