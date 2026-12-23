// Built-in template library (Hilal 2026-12-21: «قوالب الطعام وغيرها
// توجد طبقي التصحيح عليها جميعها» — the reset/freeze correction must
// hold on EVERY template). Extracted from App.jsx unchanged so the
// all-templates regression test can iterate the real library:
// 13 activities x 3 styles = 39 activity designs + 5 paper templates
// (business card, invoice, letterhead, product label, food menu).
import { tr } from '../i18n.js';
import { companyLine, isolateValue } from './companyLine.js';
import { estimatedTextLines } from './boardOrientation.js';

export const TEMPLATES=[
 {id:'fashion',name:tr("ملابس وأزياء"),tag:tr("أناقة وبساطة"),bg:'#171b24',gold:'#e7c66d',title:tr("عالم الأناقة"),sub:tr("أحدث صيحات الموضة • جودة تليق بك"),offer:tr("تشكيلات جديدة")},
 {id:'perfume',name:tr("عطور"),tag:tr("فاخر وذهبي"),bg:'#20150f',gold:'#e7b85d',title:tr("عبير يليق بك"),sub:tr("عطور فاخرة • ثبات يدوم"),offer:tr("اكتشف عطرك")},
 {id:'restaurant',name:tr("مطعم ومأكولات"),tag:tr("دافئ وشهي"),bg:'#3a1b16',gold:'#ffd17a',title:tr("مذاق لا يُنسى"),sub:tr("أشهى الأطباق • طازج يومياً"),offer:tr("أهلاً وسهلاً")},
 {id:'cafe',name:tr("مقهى"),tag:tr("قهوة مختصة"),bg:'#252019',gold:'#c99a65',title:tr("قهوة ومزاج"),sub:tr("قهوتك المفضلة تبدأ من هنا"),offer:tr("قهوتنا تجمعنا")},
 {id:'salon',name:tr("صالون تجميل"),tag:tr("ناعم وعصري"),bg:'#38252d',gold:'#f1c6cf',title:tr("جمالك عنوانك"),sub:tr("عناية • أناقة • اهتمام"),offer:tr("احجزي موعدك")},
 {id:'electronics',name:tr("هواتف وإلكترونيات"),tag:tr("تقني وحديث"),bg:'#10232b',gold:'#65d5d0',title:tr("تقنية المستقبل"),sub:tr("أحدث الأجهزة والإكسسوارات"),offer:tr("عروض مميزة")},
 {id:'barber',name:tr("حلاقة رجالية"),tag:tr("رجالي وكلاسيكي"),bg:'#18221e',gold:'#d6b477',title:tr("أناقة الرجل"),sub:tr("حلاقة عصرية • عناية متكاملة"),offer:tr("نورتنا")},
 {id:'realestate',name:tr("عقارات"),tag:tr("ثقة واستثمار"),bg:'#17232d',gold:'#d6c08b',title:tr("بيتك يبدأ هنا"),sub:tr("خيارات عقارية تناسب طموحك"),offer:tr("تواصل معنا")},
 {id:'construction',name:tr("مقاولات وبناء"),tag:tr("قوة واحتراف"),bg:'#29251e',gold:'#e5a84f',title:tr("نبني بثقة"),sub:tr("مقاولات عامة • جودة في التنفيذ"),offer:tr("خبرة وإنجاز")},
 {id:'clinic',name:tr("عيادات ومراكز طبية"),tag:tr("هادئ وموثوق"),bg:'#16302e',gold:'#9ed8c7',title:tr("رعايتك أولويتنا"),sub:tr("خدمات طبية ورعاية باهتمام"),offer:tr("نسعد بخدمتكم")},
 {id:'autoparts',name:tr("قطع غيار سيارات"),tag:tr("قوة واعتمادية"),bg:'#20252a',gold:'#e6a45f',title:tr("قطع غيار أصلية"),sub:tr("للسيارات • جودة وأداء"),offer:tr("اسأل عن القطعة")},
 {id:'market',name:tr("سوبرماركت"),tag:tr("متنوع وحيوي"),bg:'#24301d',gold:'#d6d978',title:tr("كل احتياجاتك"),sub:tr("منتجات يومية • أسعار مناسبة"),offer:tr("تسوق بسهولة")},
 {id:'office',name:tr("مكاتب ومؤسسات"),tag:tr("رسمي وأنيق"),bg:'#202633',gold:'#b9c8df',title:tr("حلول أعمال متكاملة"),sub:tr("احتراف • ثقة • إنجاز"),offer:tr("يسعدنا تواصلكم")}
];
export const TEMPLATE_VARIANTS=TEMPLATES.flatMap(t=>[
 {...t,id:t.id+'-classic',tag:tr("كلاسيكي · ")+t.tag},
 {...t,id:t.id+'-light',tag:tr("فاتح وأنيق · ")+t.tag,bg:'#f2eadb',gold:'#79552d'},
 {...t,id:t.id+'-modern',tag:tr("عصري وجريء · ")+t.tag,bg:'#101c2c',gold:'#55c7d2'},
]);
export const PAPER_TEMPLATES=[
 {id:'business-card',name:tr("كرت أعمال"),tag:tr("أفقي · 9 × 5 سم"),w:9,h:5,bg:'#f5f0e6',gold:'#735437',items:[
 {id:'pc-accent',type:'shape',shapeKind:'rectangle',x:65,y:65,width:14,height:370,fill:'#b89a70',stroke:'#b89a70',strokeWidth:0},
 {id:'pc-brand',type:'text',text:tr("اسم الشركة"),x:90,y:65,width:720,fontSize:62,align:'center',fill:'#735437',bold:true},
 {id:'pc-role',type:'text',text:tr("الاسم الكامل · المسمى الوظيفي"),x:90,y:155,width:720,fontSize:28,align:'center',fill:'#333333'},
 {id:'pc-contact',type:'text',text:tr("الهاتف:  +968 0000 0000"),x:90,y:245,width:720,fontSize:25,align:'center',fill:'#333333'},
 {id:'pc-web',type:'text',text:tr("البريد الإلكتروني  ·  الموقع الإلكتروني"),x:90,y:315,width:720,fontSize:22,align:'center',fill:'#735437'},
 {id:'pc-line',type:'shape',shapeKind:'line',x:180,y:220,width:540,height:1,fill:'#b89a70',stroke:'#b89a70',strokeWidth:2}
 ]},
 {id:'invoice',name:tr("فاتورة"),tag:tr("A4 عمودي · 21 × 29.7 سم"),w:21,h:29.7,bg:'#ffffff',gold:'#183b56',items:[
 {id:'inv-title',type:'text',text:tr("فاتورة ضريبية"),x:70,y:65,width:760,fontSize:58,align:'right',fill:'#183b56',bold:true},
 {id:'inv-company',type:'text',text:tr("اسم المؤسسة | العنوان | الهاتف"),x:70,y:145,width:760,fontSize:25,align:'right',fill:'#333333'},
 {id:'inv-no',type:'text',text:tr("رقم الفاتورة: 0001     التاريخ:  /  /"),x:70,y:230,width:760,fontSize:24,align:'right',fill:'#333333'},
 {id:'inv-client',type:'text',text:tr("العميل: ........................................"),x:70,y:300,width:760,fontSize:25,align:'right',fill:'#333333'},
 {id:'inv-band',type:'shape',shapeKind:'rectangle',x:65,y:395,width:770,height:58,fill:'#183b56',stroke:'#183b56',strokeWidth:1},
 {id:'inv-head',type:'text',text:tr("الوصف                         الكمية              السعر              الإجمالي"),x:70,y:405,width:760,fontSize:22,align:'right',fill:'#ffffff',bold:true},
 {id:'inv-sep1',type:'shape',shapeKind:'line',x:65,y:515,width:770,height:1,fill:'#cbd5df',stroke:'#cbd5df',strokeWidth:2},
 {id:'inv-sep2',type:'shape',shapeKind:'line',x:65,y:585,width:770,height:1,fill:'#cbd5df',stroke:'#cbd5df',strokeWidth:2},
 {id:'inv-total-box',type:'shape',shapeKind:'rectangle',x:440,y:650,width:395,height:90,fill:'#eef3f7',stroke:'#d5e0e8',strokeWidth:2},
 {id:'inv-row1',type:'text',text:tr("خدمة أو منتج                 1                  0.00                0.00"),x:70,y:480,width:760,fontSize:21,align:'right',fill:'#333333'},
 {id:'inv-row2',type:'text',text:'.................................................................',x:70,y:545,width:760,fontSize:21,align:'right',fill:'#777777'},
 {id:'inv-total',type:'text',text:tr("الإجمالي:  0.00 ر.ع"),x:70,y:680,width:760,fontSize:34,align:'left',fill:'#183b56',bold:true},
 {id:'inv-thanks',type:'text',text:tr("شكراً لثقتكم بنا"),x:70,y:1120,width:760,fontSize:30,align:'center',fill:'#183b56',bold:true}
 ]},
 {id:'letterhead',name:tr("ورقة رسمية"),tag:tr("A4 عمودي · 21 × 29.7 سم"),w:21,h:29.7,bg:'#ffffff',gold:'#244b42',items:[
 {id:'lh-accent',type:'shape',shapeKind:'rectangle',x:65,y:65,width:12,height:105,fill:'#244b42',stroke:'#244b42',strokeWidth:0},
 {id:'lh-brand',type:'text',text:tr("اسم المؤسسة"),x:70,y:65,width:760,fontSize:54,align:'right',fill:'#244b42',bold:true},
 {id:'lh-sub',type:'text',text:tr("الشعار التعريفي · العنوان · وسائل التواصل"),x:70,y:135,width:760,fontSize:22,align:'right',fill:'#555555'},
 {id:'lh-rule',type:'shape',shapeKind:'line',x:65,y:195,width:770,height:1,fill:'#244b42',stroke:'#244b42',strokeWidth:4},
 {id:'lh-date',type:'text',text:tr("التاريخ:  /  /                         الرقم: ................"),x:70,y:245,width:760,fontSize:23,align:'right',fill:'#333333'},
 {id:'lh-greeting',type:'text',text:tr("السادة / ................................ المحترمون"),x:70,y:355,width:760,fontSize:28,align:'right',fill:'#222222',bold:true},
 {id:'lh-body',type:'text',text:tr("الموضوع: ........................................\n\nيسرّنا أن نتقدم إليكم بهذا الخطاب، ونأمل أن يحظى باهتمامكم.\n\nوتفضلوا بقبول فائق الاحترام والتقدير."),x:70,y:440,width:760,fontSize:25,align:'right',fill:'#333333'},
 {id:'lh-sign',type:'text',text:tr("الاسم والتوقيع\n........................"),x:70,y:900,width:760,fontSize:24,align:'left',fill:'#333333'}
 ]},
 {id:'label',name:tr("ملصق منتج"),tag:tr("مربع · 10 × 10 سم"),w:10,h:10,bg:'#f4ead7',gold:'#8b4d32',items:[
 {id:'lb-frame',type:'shape',shapeKind:'rectangle',x:55,y:55,width:790,height:790,fill:'#f4ead7',stroke:'#8b4d32',strokeWidth:7,radius:24},
 {id:'lb-brand',type:'text',text:tr("اسم العلامة"),x:100,y:180,width:700,fontSize:68,align:'center',fill:'#8b4d32',bold:true},
 {id:'lb-product',type:'text',text:tr("اسم المنتج"),x:100,y:350,width:700,fontSize:48,align:'center',fill:'#3a3028',bold:true},
 {id:'lb-desc',type:'text',text:tr("وصف مختصر ومميز للمنتج"),x:100,y:465,width:700,fontSize:27,align:'center',fill:'#594b40'},
 {id:'lb-footer',type:'text',text:tr("الوزن الصافي · صنع في عُمان"),x:100,y:700,width:700,fontSize:23,align:'center',fill:'#8b4d32'}
 ]},
 {id:'menu',name:tr("قائمة طعام"),tag:tr("A4 عمودي · 21 × 29.7 سم"),w:21,h:29.7,bg:'#211b17',gold:'#e8bd79',items:[
 {id:'mn-title',type:'text',text:tr("قائمة الطعام"),x:70,y:70,width:760,fontSize:66,align:'center',fill:'#e8bd79',bold:true},
 {id:'mn-sub',type:'text',text:tr("أهلاً وسهلاً بكم"),x:70,y:155,width:760,fontSize:27,align:'center',fill:'#f7ead8'},
 {id:'mn-rule1',type:'shape',shapeKind:'line',x:80,y:245,width:740,height:1,fill:'#9b7545',stroke:'#9b7545',strokeWidth:2},
 {id:'mn-cat1',type:'text',text:tr("المقبلات"),x:80,y:275,width:740,fontSize:36,align:'right',fill:'#e8bd79',bold:true},
 {id:'mn-items1',type:'text',text:tr("سلطة طازجة ........................ 1.500 ر.ع\nشوربة اليوم ........................ 1.200 ر.ع\nمقبلات مشكلة ..................... 2.500 ر.ع"),x:80,y:340,width:740,fontSize:25,align:'right',fill:'#ffffff'},
 {id:'mn-rule2',type:'shape',shapeKind:'line',x:80,y:530,width:740,height:1,fill:'#9b7545',stroke:'#9b7545',strokeWidth:2},
 {id:'mn-cat2',type:'text',text:tr("الأطباق الرئيسية"),x:80,y:560,width:740,fontSize:36,align:'right',fill:'#e8bd79',bold:true},
 {id:'mn-items2',type:'text',text:tr("طبق اليوم .......................... 3.500 ر.ع\nمشاوي مشكلة ..................... 4.500 ر.ع\nطبق خاص ........................... 5.000 ر.ع"),x:80,y:625,width:740,fontSize:25,align:'right',fill:'#ffffff'},
 {id:'mn-footer',type:'text',text:tr("نتمنى لكم وجبة شهية"),x:70,y:1080,width:760,fontSize:29,align:'center',fill:'#e8bd79',bold:true}
 ]}
];

// Applying a template builds fresh items every time (deep copy), so
// edits/resets on one application never mutate the library template.
// 0.2.96: every template text carries its own original style, so
// «إعادة ضبط» restores that text's template size/font/colour.
export function stampTextDefaults(item) {
  if (!item || item.type !== 'text') return item;
  const d = { text: item.text }; // 0.2.99: baseline words too, reset restores them
  // 0.3.3: baseline geometry too — a handle drag can leave the box
  // width/position scaled up with the font, so reset needs the
  // original box to restore when geometry is no longer sane.
  for (const k of ['fontSize','fontFamily','align','fill','bold','lineHeight','x','y','width'])
    if (item[k] !== undefined) d[k] = item[k];
  if (d.fontFamily === undefined) d.fontFamily = 'Tahoma';
  if (d.align === undefined) d.align = 'center';
  if (d.bold === undefined) d.bold = false;
  if (d.lineHeight === undefined) d.lineHeight = 1.2;
  return { ...item, textDefaults: d };
}
// 0.7.43: every template element (text, shape, logo) carries its
// first geometry + original fill/border/gradient, so element and
// shape reset return it to its first position and size in every
// paper/activity template, not only field-template shapes.
export function stampElementDefaults(item) {
  if (!item || typeof item !== 'object') return item;
  const geometry = {};
  for (const k of ['x', 'y', 'width', 'height', 'fontSize'])
    if (item[k] !== undefined && Number.isFinite(Number(item[k])))
      geometry[k] = Number(item[k]);
  if (item.type === 'text') delete geometry.height;
  geometry.opacity = item.opacity ?? 1;
  return { ...item, effectDefaults: { ...(item.effectDefaults || {}),
    ...(typeof item.fill === 'string' ? { fill: item.fill } : {}),
    stroke: item.stroke || '', strokeWidth: Number(item.strokeWidth) || 0,
    gradientStops: item.gradientStops ?? null,
    gradientPreset: item.gradientPreset ?? null,
    gradientDirection: item.gradientDirection ?? null,
    geometry } };
}
// 0.7.56, Hilal «لكن لايوجد شريط ملون في القوالب»: the 20
// field templates carried the one coloured band at the top,
// but the 39 activity templates and the 5 paper templates
// carried none at all. Every template now carries exactly
// ONE coloured band, at the top only, built into the template
// itself (fresh, saved and print alike). The band id ends in
// -panel so the existing band machinery serves it whole:
// 0.7.57, Hilal «هذا القالب ليس به شريط ملون قد تحققت من
// كم قالب وبها شريط ملون لم استطع التحقق من جميعها» +
// «كل قالب بما يناسبه من لون»: some saved templates still
// reached the board with no band (stamped 56 without the
// panel, or the panel hidden/tiny/covered). The stamp rises
// to 57 so every activity/paper template missing its band
// gains it once more in its own suitable colour, a hidden
// or tiny panel is made visible once, and only a deletion
// after the 57 stamp is honoured as his choice.
// bleed extension and gradient dithering in print, duplicate
// guard, and the moved/sized stamps. A saved design from
// before 0.7.56 gains its band once (ensureTemplateTopBand);
// deleting it after the topBandV stamp is his choice and is
// honoured, exactly like the field-template band.
export const TEMPLATE_TOP_BAND_V = 57;
const mixWithWhite = (hex, amount) => {
  const m = /^#([0-9a-f]{6})$/i.exec(String(hex || ''));
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const ch = (v) => Math.round(v + (255 - v) * amount)
    .toString(16).padStart(2, '0');
  return `#${ch(n >> 16)}${ch((n >> 8) & 255)}${ch(n & 255)}`;
};
export function templateTopBandItem(t, height, boardHeight) {
  return stampElementDefaults({
    id: `${t.id}-panel`, type: 'shape', shapeKind: 'rectangle',
    x: 0, y: 0, width: 900, height,
    fill: t.gold, stroke: t.gold, strokeWidth: 0,
    gradientStops: [0, t.gold, 1, mixWithWhite(t.gold, 0.38)],
    gradientPreset: 'custom', gradientDirection: 'horizontal',
    bandMaxHeight: boardHeight, topBandV: TEMPLATE_TOP_BAND_V });
}
const isTemplatePanelCopy = (x, panelId) => !!x && x.type === 'shape'
  && x.id !== panelId && /^copy\d/.test(String(x.id || ''))
  && Number(x.topBandV) >= TEMPLATE_TOP_BAND_V
  && x.bandMaxHeight !== undefined && !x.userShape;
// Saved activity/paper design: gain the one top band once,
// drop duplicate copies of it, honour a hand deletion after
// the stamp, keep every other element and measurement whole.
export function ensureTemplateTopBand(t, items) {
  if (!t || !Array.isArray(items)) return items;
  const isActivity = TEMPLATE_VARIANTS.some((x) => x.id === t.id);
  const isPaper = PAPER_TEMPLATES.some((x) => x.id === t.id);
  if (!isActivity && !isPaper) return items;
  const panelId = `${t.id}-panel`;
  const panels = items.filter((x) => x && x.id === panelId);
  const copies = items.filter((x) => isTemplatePanelCopy(x, panelId));
  if (panels.length) {
    let kept = false; let changed = copies.length > 0;
    const next = items.filter((x) => {
      if (isTemplatePanelCopy(x, panelId)) return false;
      if (x && x.id === panelId) {
        if (kept) { changed = true; return false; }
        kept = true;
      }
      return true;
    }).map((x) => {
      if (!x) return x;
      const oldStamp = !(Number(x.topBandV) >= TEMPLATE_TOP_BAND_V);
      // A panel saved hidden, faded or shrunk to a sliver
      // before 0.7.57 is the missing band he photographed:
      // make it visible once, in the template's own colour.
      const invisible = x.id === panelId && oldStamp
        && (x.hidden || !(Number(x.opacity ?? 1) > 0.05)
          || !(Number(x.height) >= 8)
          || String(x.fill || '').toLowerCase() === String(t.bg || '').toLowerCase());
      if (!oldStamp && !invisible) return x;
      changed = true;
      return { ...x, topBandV: TEMPLATE_TOP_BAND_V,
        ...(invisible ? { hidden: false, opacity: 1,
          height: Math.max(16, Number(x.height) || 16),
          ...(String(x.fill || '').toLowerCase() === String(t.bg || '').toLowerCase()
            ? { fill: t.gold, stroke: t.gold,
              gradientStops: [0, t.gold, 1, mixWithWhite(t.gold, 0.38)],
              gradientPreset: 'custom', gradientDirection: 'horizontal' }
            : {}) } : {}) };
    });
    return changed ? next : items;
  }
  if (items.some((x) => Number(x?.topBandV) >= TEMPLATE_TOP_BAND_V))
    return copies.length
      ? items.filter((x) => !isTemplatePanelCopy(x, panelId)) : items;
  const reference = isActivity
    ? buildActivityTemplateItems(t, {})
    : buildPaperTemplateItems(t, {});
  const band = reference.find((x) => x.id === panelId);
  if (!band) return items;
  return [band, ...items
    .filter((x) => !isTemplatePanelCopy(x, panelId))
    .map((x) => ({ ...x, topBandV: TEMPLATE_TOP_BAND_V }))];
}
// 0.7.55, Hilal: choosing one of the 39 activity templates did
// not show the filled company information at all — only paper
// templates carried it. Every activity template now carries the
// full filled company block + logo (name/address/phone/email/
// website), built into the template itself. Fresh open builds
// with no company and stays unfilled, as before; normal return
// and the refill button complete a saved design, a block/logo
// deleted by hand is honoured (stamps), manual writing is kept.
const ACTIVITY_COMPANY_V = 55;
const hasCompanyData = (company = {}) =>
  ['name','address','phone','email','website']
    .some(k => String(company[k] || '').trim()) || !!company.logo;
function activityCompanyText(company = {}, omitName = false) {
  const name = omitName ? '' : String(company.name || '').trim();
  const contact = companyLine([
    {label:tr("العنوان:"),value:String(company.address || '').trim()},
    {label:tr("الهاتف:"),value:String(company.phone || '').trim()},
    {label:tr("البريد:"),value:String(company.email || '').trim()},
    {label:tr("الموقع:"),value:String(company.website || '').trim()},
  ]);
  return [name ? isolateValue(name) : '', contact].filter(Boolean).join('\n');
}
const isLightBg = (hex) => {
  const m = /^#([0-9a-f]{6})$/i.exec(String(hex || ''));
  if (!m) return false;
  const n = parseInt(m[1], 16);
  return (0.2126 * (n >> 16) + 0.7152 * ((n >> 8) & 255)
    + 0.0722 * (n & 255)) > 150;
};
export function buildActivityTemplateItems(t, company = {}) {
  const filled = hasCompanyData(company);
  const text = filled ? activityCompanyText(company) : '';
  const logo = filled && company.logo;
  // With company data the stack rises and shrinks a little so the
  // company block fits the 900x300 landscape board whole; the
  // same items sit at the top of the taller vertical board.
  const stackX = logo ? 95 : 110, stackW = logo ? 620 : 680;
  const items = [
    {id:'brand',type:'text',text:t.title,x:stackX,y:filled?26:65,width:stackW,fontSize:filled?76:92,fontFamily:'Tahoma',align:'center',lineHeight:1.2,letterSpacing:0,fill:t.gold,bold:true},
    {id:'sub',type:'text',text:t.sub,x:logo?95:100,y:filled?118:175,width:logo?620:700,fontSize:filled?30:32,fontFamily:'Tahoma',align:'center',lineHeight:1.25,letterSpacing:0,fill:isLightBg(t.bg)?'#4a3b28':'#fff1d1',bold:true},
    {id:'offer',type:'text',text:t.offer,x:logo?225:270,y:filled?162:238,width:360,fontSize:filled?22:23,fontFamily:'Tahoma',align:'center',lineHeight:1.2,letterSpacing:0,fill:t.gold,bold:true},
  ];
  // Long titles/subs shrink to one line instead of wrapping onto
  // the line below (0.2.95 overlap audit, both orientations).
  for (const item of items) {
    let guard = 0;
    while (estimatedTextLines(item) > 1 && item.fontSize > 14 && guard++ < 80) item.fontSize -= 1;
  }
  if (logo) items.unshift({id:'company-logo',type:'image',src:company.logo,
    x:798,y:22,width:80,height:80,
    sourceWidth:company.logoWidth||1,sourceHeight:company.logoHeight||1});
  if (text) {
    const contact = {id:'company-contact',type:'text',text,x:70,y:198,width:760,
      fontSize:20,fontFamily:'Tahoma',align:'center',lineHeight:1.35,
      letterSpacing:0,fill:isLightBg(t.bg)?'#333333':'#fff1d1',bold:true};
    let guard = 0;
    while (estimatedTextLines(contact) > 3 && contact.fontSize > 14 && guard++ < 40)
      contact.fontSize -= 1;
    items.push(contact);
  }
  // 0.7.56: the one coloured band at the top, behind the
  // logo and writing, clear of both (band 0..18, logo from
  // 22, filled title from 26, fresh title from 65).
  items.unshift(templateTopBandItem(t, 18, 300));
  const stamped = items.map(x => stampElementDefaults(stampTextDefaults(x)))
    .map(x => ({...x, topBandV: TEMPLATE_TOP_BAND_V}));
  if (!filled) return stamped;
  // Stamps ride on the template pieces so a later hand deletion
  // of the block/logo is honoured instead of revived.
  return stamped.map(x => ({...x,
    ...(text ? {companyContactV:ACTIVITY_COMPANY_V} : {}),
    ...(logo ? {companyLogoV:ACTIVITY_COMPANY_V} : {})}));
}
export function applyCompanyDataToActivityItems(t, items, company = {}, opts = {}) {
  const force = !!opts.force;
  if (!t || !TEMPLATE_VARIANTS.some(x => x.id === t.id)
      || !Array.isArray(items) || !hasCompanyData(company)) return items;
  const reference = buildActivityTemplateItems(t, company);
  const refContact = reference.find(x => x.id === 'company-contact');
  const refLogo = reference.find(x => x.id === 'company-logo');
  const name = String(company.name || '').trim();
  const nameElsewhere = !!name && items.some(x => x && x.type === 'text'
    && x.id !== 'company-contact' && String(x.text || '').includes(name));
  const refText = refContact
    ? activityCompanyText(company, nameElsewhere) : '';
  const contactStamped = items.some(x => Number(x?.companyContactV) >= ACTIVITY_COMPANY_V);
  const logoStamped = items.some(x => Number(x?.companyLogoV) >= ACTIVITY_COMPANY_V);
  let changed = false;
  let next = items.map(item => {
    if (item.id === 'company-logo' && company.logo && item.src !== company.logo) {
      changed = true;
      return {...item,src:company.logo,
        sourceWidth:company.logoWidth||item.sourceWidth||1,
        sourceHeight:company.logoHeight||item.sourceHeight||1};
    }
    if (item.id === 'company-contact' && refContact && refText) {
      const cur = String(item.text || '').trim();
      const missing = ['name','address','phone','email','website']
        .some(k => String(company[k] || '').trim()
          && !(k === 'name' && nameElsewhere)
          && !cur.includes(String(company[k]).trim()));
      const partial = /العنوان:|الهاتف:|البريد:|الموقع:/.test(cur);
      if (force || !cur || (missing && (partial
          || cur === String(item.textDefaults?.text || '').trim()))) {
        if (cur !== refText.trim()) {
          changed = true;
          return {...item,text:refText,
            fontSize:Math.min(item.fontSize || refContact.fontSize, refContact.fontSize),
            textDefaults:{...(item.textDefaults || {}),text:refText}};
        }
      }
    }
    return item;
  });
  // An untouched pre-0.7.55 stack makes room for the block; a
  // stack he moved himself keeps his geometry whole.
  const plain = buildActivityTemplateItems(t, {});
  const untouched = ['brand','sub','offer'].every(id => {
    const cur = next.find(x => x.id === id), ref = plain.find(x => x.id === id);
    return cur && ref && !cur.userMovedElement
      && cur.x === ref.x && cur.y === ref.y && cur.width === ref.width;
  });
  const addContact = refContact && refText
    && !next.some(x => x.id === 'company-contact')
    && (force || !contactStamped);
  const addLogo = refLogo && !next.some(x => x.id === 'company-logo')
    && (force || !logoStamped);
  if ((addContact || addLogo) && untouched) {
    next = next.map(item => {
      const ref = reference.find(x => x.id === item.id);
      if (!ref || !['brand','sub','offer'].includes(item.id)) return item;
      if (item.x === ref.x && item.y === ref.y && item.width === ref.width
          && item.fontSize === ref.fontSize) return item;
      changed = true;
      return {...item,x:ref.x,y:ref.y,width:ref.width,fontSize:ref.fontSize,
        textDefaults:ref.textDefaults,effectDefaults:ref.effectDefaults};
    });
  }
  if (addContact) {
    const contact = {...refContact,text:refText,
      textDefaults:{...(refContact.textDefaults || {}),text:refText}};
    if (!untouched) {
      const bottom = Math.max(0, ...next
        .filter(x => ['brand','sub','offer'].includes(x.id))
        .map(x => (x.y || 0) + (x.fontSize || 20) * (x.lineHeight || 1.2)
          * Math.max(1, estimatedTextLines(x))));
      contact.y = Math.max(contact.y, Math.round(bottom + 8));
    }
    next = [...next, contact];
    changed = true;
  }
  if (addLogo) {
    const firstText = next.findIndex(x => x.type === 'text');
    next = [...next];
    if (firstText >= 0) next.splice(firstText, 0, {...refLogo});
    else next.push({...refLogo});
    changed = true;
  }
  const stampContact = next.some(x => x.id === 'company-contact');
  const stampLogo = next.some(x => x.id === 'company-logo');
  if (stampContact || stampLogo) {
    next = next.map(x => {
      if (!x || !['brand','sub','offer','company-contact','company-logo'].includes(x.id))
        return x;
      const add = {...(stampContact && !(Number(x.companyContactV) >= ACTIVITY_COMPANY_V)
          ? {companyContactV:ACTIVITY_COMPANY_V} : {}),
        ...(stampLogo && !(Number(x.companyLogoV) >= ACTIVITY_COMPANY_V)
          ? {companyLogoV:ACTIVITY_COMPANY_V} : {})};
      if (!Object.keys(add).length) return x;
      changed = true;
      return {...x,...add};
    });
  }
  return changed ? next : items;
}
export function buildPaperTemplateItems(t, company = {}) {
  const next = JSON.parse(JSON.stringify(t.items));
  // 0.2.95: placeholders only when NO company data exists at all
  // (fresh template preview). Once the user has data, a field they
  // cleared (address/website/…) is omitted cleanly — no placeholder
  // and no stray «نص جديد» element appears in the header.
  const hasCompanyData = ['name','address','phone','email','website']
    .some(k => String(company[k] || '').trim()) || !!company.logo;
  const field = (value, placeholder) =>
    String(value || '').trim() || (hasCompanyData ? '' : placeholder);
  const identity = {name:field(company.name,tr("اسم الشركة")),address:field(company.address,tr("العنوان")),phone:field(company.phone,'+968 0000 0000'),email:field(company.email,tr("البريد الإلكتروني")),website:field(company.website,tr("الموقع الإلكتروني"))};
  if (company.logo && ['business-card','invoice','letterhead','label','menu'].includes(t.id)) {
    const box = t.id==='business-card'?{x:735,y:65,width:100,height:100}:t.id==='invoice'?{x:720,y:55,width:110,height:110}:t.id==='letterhead'?{x:720,y:65,width:105,height:105}:t.id==='menu'?{x:760,y:60,width:90,height:90}:{x:385,y:65,width:130,height:100};
    const logoItem={id:'company-logo',type:'image',src:company.logo,...box,sourceWidth:company.logoWidth||1,sourceHeight:company.logoHeight||1};
    const firstText=next.findIndex(x=>x.type==='text');
    if(firstText>=0)next.splice(firstText,0,logoItem);else next.push(logoItem);
  }
  // 0.2.95: with a logo at the top corner the brand/contact text
  // boxes stop before it, and long company values shrink to fit
  // their line(s) instead of wrapping onto the next line below.
  if (company.logo) next.forEach(item=>{
    if(['pc-brand','pc-role','lh-brand','lh-sub','inv-title','inv-company','mn-title','mn-sub'].includes(item.id)) item.width=620;
  });
  const fitFont=(item,maxLines)=>{
    let guard=0;
    while(estimatedTextLines(item)>maxLines && item.fontSize>13 && guard++<60) item.fontSize-=1;
  };
  next.forEach(item=>{
    if(item.type!=='text')return;
    if(item.id==='pc-brand'||item.id==='lh-brand'||item.id==='lb-brand')item.text=identity.name;
    // 0.2.94: every company field bidi-isolated behind its label,
    // clear RTL order العنوان · الهاتف · البريد · الموقع, in every
    // paper template (card/invoice/letterhead/label/menu).
    const contact=[{label:tr("العنوان:"),value:identity.address},{label:tr("الهاتف:"),value:identity.phone},{label:tr("البريد:"),value:identity.email},{label:tr("الموقع:"),value:identity.website}];
    if(item.id==='pc-contact')item.text=companyLine([contact[0],contact[1]]);
    if(item.id==='pc-web')item.text=companyLine([contact[2],contact[3]]);
    if(item.id==='inv-company')item.text=[identity.name?isolateValue(identity.name):'',companyLine(contact)].filter(Boolean).join(' · ');
    if(item.id==='lh-sub')item.text=companyLine(contact);
    if(item.id==='lb-footer'&&(company.address||company.phone||company.email||company.website))item.text=companyLine(contact.filter(f=>String(f.value).trim()&&![tr("العنوان"),tr("البريد الإلكتروني"),tr("الموقع الإلكتروني"),'+968 0000 0000'].includes(String(f.value).trim())));
    if(item.id==='mn-footer'&&(company.name||company.address||company.phone||company.email||company.website))item.text=[identity.name?isolateValue(identity.name):'',companyLine(contact.filter(f=>String(f.value).trim()&&![tr("العنوان"),tr("البريد الإلكتروني"),tr("الموقع الإلكتروني"),'+968 0000 0000'].includes(String(f.value).trim())))].filter(Boolean).join(' · ');
    if(['pc-brand','lh-brand','lb-brand'].includes(item.id))fitFont(item,1);
    if(['lh-sub','inv-company','pc-contact','pc-web','lb-footer','mn-footer'].includes(item.id))fitFont(item,1);
  });
  // 0.7.56: the one coloured band at the top of every paper
  // template too, behind logo and writing and clear of both
  // (band 0..24, logo from 55, writing from 65).
  next.unshift(templateTopBandItem(t, 24, paperTemplateCanvasHeight(t)));
  return next.map(x => stampElementDefaults(stampTextDefaults(x)))
    .map(x => ({...x, topBandV: TEMPLATE_TOP_BAND_V}));
}
// 0.4.2 (Hilal: only product label restored last filled company
// data): a paper design saved before company data was filled (or
// by a placeholder fresh-open) must show the last filled company
// name/address/phone/email/website/logo on normal return, in
// EVERY paper template. Company-derived texts that still carry
// placeholders/empty values take the filled reference text; other
// user edits are preserved. The logo is added when missing and
// refreshed to the last chosen logo when present.
const COMPANY_TEXT_IDS=['pc-brand','pc-contact','pc-web','inv-company','lh-brand','lh-sub','lb-brand','lb-footer','mn-footer'];
// 0.4.4 (Hilal proposal): explicit «إعادة تعبئة بيانات القوالب»
// button beside company-data reset. force=true refills company
// texts/logo visibly even over manually edited company lines;
// normal return keeps preserving manual writing (force=false).
export function applyCompanyDataToPaperItems(t, items, company = {}, opts = {}) {
  const force=!!opts.force;
  if (!t || !PAPER_TEMPLATES.some(x=>x.id===t.id) || !Array.isArray(items)) return items;
  const hasCompanyData=['name','address','phone','email','website']
    .some(k=>String(company[k]||'').trim()) || !!company.logo;
  if (!hasCompanyData) return items;
  const reference=buildPaperTemplateItems(t,company);
  const placeholder=buildPaperTemplateItems(t,{});
  const refById=new Map(reference.map(x=>[x.id,x]));
  const phById=new Map(placeholder.map(x=>[x.id,x]));
  let changed=false;
  const next=items.map(item=>{
    if (item.id==='company-logo' && company.logo && item.src!==company.logo) {
      changed=true;
      return {...item,src:company.logo,sourceWidth:company.logoWidth||item.sourceWidth||1,sourceHeight:company.logoHeight||item.sourceHeight||1};
    }
    if (item.type!=='text' || !COMPANY_TEXT_IDS.includes(item.id)) return item;
    const ref=refById.get(item.id), ph=phById.get(item.id);
    if (!ref) return item;
    const cur=String(item.text||'').trim();
    const phText=String(ph?.text||'').trim();
    const baseText=String(item.textDefaults?.text||'').trim();
    // Placeholder, empty, or a company line missing filled fields
    // (e.g. card contact saved with phone only, before address).
    const missingFilled=['name','address','phone','email','website']
      .some(k=>String(company[k]||'').trim() && !cur.includes(String(company[k]).trim()));
    if (!force && cur && cur!==phText && cur!==baseText && !missingFilled) return item;
    if (cur===String(ref.text||'').trim()) return item;
    // A manually rewritten brand/contact that is neither the
    // placeholder nor its stamped baseline is the user's last
    // writing: keep it, unless it is a partial company line.
    const partialCompanyLine=/العنوان:|الهاتف:|البريد:|الموقع:/.test(cur);
    if (!force && cur && cur!==phText && cur!==baseText && !partialCompanyLine) return item;
    changed=true;
    return {...item,text:ref.text,fontSize:Math.min(item.fontSize||ref.fontSize,ref.fontSize),textDefaults:ref.textDefaults};
  });
  const refLogo=refById.get('company-logo');
  if (refLogo && !next.some(x=>x.id==='company-logo')) { next.push({...refLogo}); changed=true; }
  if (force) for (const id of COMPANY_TEXT_IDS) {
    const ref=refById.get(id);
    if (ref && !next.some(x=>x.id===id)) { next.push({...ref}); changed=true; }
  }
  // 0.4.3 (Hilal: company name/address/phone appear over the
  // picture in some templates): a design saved before the logo
  // existed keeps full-width company text boxes, so the restored
  // logo landed on the company line. Repair geometry: company
  // texts that overlap the logo take the reference box (stopping
  // before the logo), a logo overlapping company texts returns to
  // its reference box, and the logo sits behind the texts.
  if (refLogo) {
    const rectOf=x=>({x:x.x||0,y:x.y||0,w:x.width||0,h:x.type==='text'?(x.fontSize||20)*(x.lineHeight||1.2)*Math.max(1,String(x.text||'').split('\n').length):(x.height||0)});
    const overlaps=(a,b)=>a.x<b.x+b.w&&b.x<a.x+a.w&&a.y<b.y+b.h&&b.y<a.y+a.h;
    let logo=next.find(x=>x.id==='company-logo');
    const GEOMETRY_IDS=[...COMPANY_TEXT_IDS,'pc-role','inv-title','mn-title','mn-sub'];
    const companyTexts=next.filter(x=>x.type==='text'&&GEOMETRY_IDS.includes(x.id));
    if (logo && companyTexts.some(x=>overlaps(rectOf(logo),rectOf(x))) &&
        (logo.x!==refLogo.x||logo.y!==refLogo.y||logo.width!==refLogo.width||logo.height!==refLogo.height)) {
      // Only move the logo itself if it is not already in its
      // reference place; otherwise shrink the text boxes below.
      const atRef=logo.x===refLogo.x&&logo.y===refLogo.y&&logo.width===refLogo.width&&logo.height===refLogo.height;
      if (!atRef) { logo={...logo,x:refLogo.x,y:refLogo.y,width:refLogo.width,height:refLogo.height};
        next[next.findIndex(x=>x.id==='company-logo')]=logo; changed=true; }
    }
    for (let i=0;i<next.length;i++) {
      const item=next[i];
      if (item.type!=='text'||!GEOMETRY_IDS.includes(item.id)) continue;
      const ref=refById.get(item.id);
      if (ref && overlaps(rectOf(logo),rectOf(item)) && (item.x!==ref.x||item.width!==ref.width)) {
        next[i]={...item,x:ref.x,width:ref.width}; changed=true;
      }
    }
    const li=next.findIndex(x=>x.id==='company-logo');
    const ft=next.findIndex(x=>x.type==='text');
    if (li>ft && ft>=0) { const [logoItem]=next.splice(li,1); next.splice(ft,0,logoItem); changed=true; }
  }
  return changed?next:items;
}
// Board height (logical units, width 900) a paper template is applied on.
export function paperTemplateCanvasHeight(t) {
  return Math.max(300, Math.round(900 * t.h / t.w));
}
