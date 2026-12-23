import {lazy,Suspense,useEffect,useMemo,useRef,useState} from 'react';
import {Capacitor,registerPlugin} from '@capacitor/core';
import {Directory,Filesystem} from '@capacitor/filesystem';
import {Share} from '@capacitor/share';

import {Printer,ImagePlus,Type,Shapes,Layers,Download,Undo2,Redo2,Sparkles,Ruler,Palette,Check,Store,Shirt,Sticker,FileImage,Trash2,Copy,Plus,MoveUp,MoveDown,Save,MapPin,ExternalLink,Share2,Brush,RotateCcw,Pause,PenLine} from 'lucide-react';
import DesignCanvas from './editor/DesignCanvas.jsx';
const RetouchEditor=lazy(()=>import('./editor/RetouchEditor.jsx'));
const SignaturePad=lazy(()=>import('./editor/SignaturePad.jsx'));
// 0.7.50: signature + gallery-save load on first use, not at open.
const PublicMedia=registerPlugin('PublicMedia');
// 0.2.67: the fixed gallery saver under a new plugin name, because the
// repackaged APK's classes.dex still carries the old PublicMedia class
// and would shadow a same-name replacement in a later dex.
const PublicMediaAlpha=registerPlugin('PublicMediaAlpha');
const PublicDownload=registerPlugin('PublicDownload');
const EnhancementWakeLock=registerPlugin('EnhancementWakeLock');
const NativeImageEnhancement=registerPlugin('NativeImageEnhancement');
const LawhatiBack=registerPlugin('LawhatiBack');
// 0.7.44: enhancement/encoding engines load on first use, not at open.
import {gradeImageResolution,recommendedDpi,resolutionGuidance} from './editor/printResolution.js';
import {deleteSelectedItem} from './editor/deleteItem.js';
import {boardOrientation,switchBoardOrientation} from './editor/boardOrientation.js';
import {clampImageItem,imageExportViewBox,imageVisibleRect,orderFrameFillBehind} from './editor/canvasPan.js';
import {isVerticalText,setTextOrientation,textVisualBox} from './editor/textOrientation.js';
import {TEXT_SIZE_MIN,TEXT_SIZE_MAX,TEXT_SIZE_STEP,clampTextSize,stepTextSize} from './editor/textSize.js';
import {hasArabicScript,effectiveLetterSpacing} from './editor/letterSpacing.js';
import {layerSelect,layerLabelKey} from './editor/layerSelect.js';
import {PRINT_FIELDS,printFieldById,graduatedWidthRange,stepPrintWidth,clampPrintWidth,switchPrintField,normalizePrintFieldSettings,syncCurrentFieldSettings,resetFieldDefaults} from './editor/printFields.js';
import {BACKGROUND_SWATCHES,normalizeBackground,applyBackgroundToItems} from './editor/boardBackground.js';
import {DESIGN_COLOR_DEFAULTS,resetDesignColorValues,EXPORT_QUALITY_DEFAULT,resetExportQuality,ENHANCE_DEFAULTS,elementResetPlan,textStyleDefaults,shapeResetPlan,stampElementGeometry,resetLayers,resetCompany,resetLocation} from './editor/sectionResets.js';
import {storeEnhancedAsset,getEnhancedAsset,persistDesignHonest,loadInitialDesign,clearSavedDesign,DESIGN_SAVE_WARNING,persistTemplateSnapshot,loadTemplateSnapshot,clearTemplateSnapshot} from './editor/designStorage.js';
import {makeTemplateSnapshot,isTemplateSnapshot,inferTemplateIdFromItems,freshBaselineFor,isUneditedFresh} from './editor/templateMemory.js';
import {baseProjectName,buildProjectPayload,cleanProjectName,orientationLabel,projectFileName,projectNameFromFile} from './editor/projectName.js';
import {tr,getLang,setLang} from './i18n.js';
import {planPrintPdf,buildPrintPdfParts,printPdfFileName,planPrintStrips,fitPrintSizeToFrame,PRINT_LOSSLESS_MAX_PIXELS} from './editor/printPdf.js';
// 0.7.44: print rendering loads on first save, not at app open.
// 0.7.44: gradient export rendering loads on first save, not at open.
import {createPrintStripCache,printStripCacheKey} from './editor/printStripCache.js';
// 0.6.7 (Hilal's idea): rendered PDF strips are cached in memory
// per design fingerprint + size/settings, so saving the same
// unchanged design at the same size again skips strip drawing.
// Any design or settings change changes the key and redraws.
const printStripCache=createPrintStripCache();
// 0.7.37, Hilal «استعملي كل الحلول مره واحده»: lossless PDF
// strip (zlib RGB rows, PNG Sub predictor) for gradient designs
// up to PRINT_LOSSLESS_MAX_PIXELS (20MP since 0.7.38), so JPEG step edges never
// return to the analytically dithered gradient. Returns null
// when CompressionStream is unavailable; caller falls back to
// JPEG q99. Alpha is dropped: the strip canvas is opaque
// (background painted first), exactly as JPEG treated it.
const encodeFlateStrip=async(canvas)=>{
 try{
  if(typeof CompressionStream==='undefined')return null;
  const ctx=canvas.getContext('2d');if(!ctx)return null;
  const {data}=ctx.getImageData(0,0,canvas.width,canvas.height);
  const w=canvas.width,h=canvas.height,rowBytes=1+w*3;
  const rows=new Uint8Array(rowBytes*h);
  for(let y=0;y<h;y++){
   let o=y*rowBytes;rows[o++]=1; // PNG Sub filter
   let i=y*w*4;
   for(let x=0;x<w;x++,i+=4){
    if(x===0){rows[o++]=data[i];rows[o++]=data[i+1];rows[o++]=data[i+2];}
    else{rows[o++]=data[i]-data[i-4];rows[o++]=data[i+1]-data[i-3];rows[o++]=data[i+2]-data[i-2];}
   }
  }
  const stream=new Blob([rows]).stream().pipeThrough(new CompressionStream('deflate'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
 }catch{return null;}
};
import {TEMPLATE_VARIANTS,PAPER_TEMPLATES,buildActivityTemplateItems,buildPaperTemplateItems,applyCompanyDataToPaperItems,applyCompanyDataToActivityItems,ensureTemplateTopBand} from './editor/templates.js';
import {FIELD_TEMPLATES,fieldTemplatesFor,buildFieldTemplateItems,fitFieldTemplatePanels,structuralPartOf,applyCompanyDataToFieldPaperItems} from './editor/fieldTemplates.js';
// 0.7.55: full company data + logo in every template — paper,
// field paper, and the 39 activity templates alike.
// 0.7.56: and the one coloured band at the top in every
// template — a saved activity/paper design gains it on
// return/restore/refill even with no company data filled.
const applyCompanyDataAll=(t,items,company,opts)=>ensureTemplateTopBand(t,applyCompanyDataToActivityItems(t,applyCompanyDataToFieldPaperItems(t,applyCompanyDataToPaperItems(t,items,company,opts),company,opts),company,opts));
import {resolveTemplateDisplay} from './editor/templateName.js';
import {resetSelectedText,removeStrayPlaceholderTexts,stampTextBaseline} from './editor/textReset.js';
import {resolveTextEditTarget} from './editor/textTapEdit.js';
import {applyGradientPreset,setGradientDirection,clearGradient,hasGradient,gradientDirection,svgGradientDef,svgGradientId} from './editor/shapeGradient.js';
import {applyShadowColor,setShadowStrength,hasShadow,svgShadowFilter,svgShadowId} from './editor/shadow.js';
import {applyShapeEffect,activeShapeEffect} from './editor/shapeEffect.js';
import {alignPatch,arrangePressed} from './editor/arrange.js';
const CAT_ICONS={sign:Store,banner:FileImage,fabric:Shirt,sticker:Sticker,paper:Printer};
const CAT_LABELS={sign:tr("لافتات ولوحات"),banner:tr("بنرات وإعلانات"),fabric:tr("أقمشة وملابس"),sticker:tr("استيكر وملصقات"),paper:tr("مطبوعات ورقية")};
const CATS=PRINT_FIELDS.map(f=>({...f,label:CAT_LABELS[f.id],icon:CAT_ICONS[f.id]}));
const DEFAULT=[{id:'brand',type:'text',text:tr("اسم المحل"),x:180,y:70,width:540,fontSize:100,fontFamily:'Tahoma',align:'center',lineHeight:1.2,letterSpacing:0,fill:'#e9b94f',bold:true},{id:'sub',type:'text',text:tr("اكتب نشاطك التجاري هنا"),x:180,y:185,width:540,fontSize:35,fontFamily:'Tahoma',align:'center',lineHeight:1.2,letterSpacing:0,fill:'#fff1d1',bold:true}];
const initial={kind:'sign',material:'Flex',width:300,height:100,finish:'Satin',dpi:300,bleed:true,bleedMm:10,notes:'',frameGrow:1,frameWidth:900};
const copy=x=>JSON.parse(JSON.stringify(x));
const bytesToBase64=bytes=>{let binary='';for(let offset=0;offset<bytes.length;offset+=0x8000)binary+=String.fromCharCode(...bytes.subarray(offset,Math.min(offset+0x8000,bytes.length)));return btoa(binary);};
const base64ToBytes=encoded=>{const binary=atob(encoded),bytes=new Uint8ClampedArray(binary.length);for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);return bytes;};
// Shallow snapshot for history: image data-URLs are immutable strings, so
// sharing them avoids duplicating multi-MB strings on every edit (OOM/black screen).
const snapshot=items=>items.map(x=>({...x}));
const safeSet=(k,v)=>{try{localStorage.setItem(k,v);return true;}catch{return false;}};
export default function App(){
 const [items,setItems]=useState(()=>{try{return JSON.parse(localStorage.getItem('lawhati-design'))||copy(DEFAULT)}catch{return copy(DEFAULT)}});
 const itemsRef=useRef(items);itemsRef.current=items;
 const [print,setPrint]=useState(()=>{try{return normalizePrintFieldSettings(JSON.parse(localStorage.getItem('lawhati-print'))||initial)}catch{return normalizePrintFieldSettings(initial)}});
 const [selected,setSelected]=useState('brand'),[tool,setTool]=useState('text'),[bg,setBg]=useState(()=>localStorage.getItem('lawhati-background')||'#171411'),[gold,setGold]=useState(()=>localStorage.getItem('lawhati-primary-color')||'#e9b94f'),[colorBaseline,setColorBaselineState]=useState(()=>{try{return JSON.parse(localStorage.getItem('lawhati-color-baseline'))||null}catch{return null}}),[modal,setModal]=useState(false),[notice,setNoticeState]=useState(''),[sizeText,setSizeText]=useState({w:'',h:''}),[dpiManual,setDpiManual]=useState(()=>!!print.dpiManual);
 const noticeTimer=useRef(null);
 const setNotice=(message,duration=2000)=>{if(noticeTimer.current)clearTimeout(noticeTimer.current);setNoticeState(message);if(message&&duration>0)noticeTimer.current=setTimeout(()=>{setNoticeState('');noticeTimer.current=null;},duration);};
 const [history,setHistory]=useState([]),[future,setFuture]=useState([]),file=useRef(null),projectFile=useRef(null),replaceImageId=useRef(null);
 const [projectName,setProjectName]=useState(()=>{try{return cleanProjectName(localStorage.getItem('lawhati-project-name')||'')}catch{return ''}}),[saveNameOpen,setSaveNameOpen]=useState(false),[deleteProjectOpen,setDeleteProjectOpen]=useState(false),[freshTemplateTarget,setFreshTemplateTarget]=useState(null),[saveNameDraft,setSaveNameDraft]=useState('');
 useEffect(()=>{safeSet('lawhati-project-name',projectName);},[projectName]);
 const [templateSearch,setTemplateSearch]=useState('');
 const [fieldTemplateField,setFieldTemplateField]=useState(()=>print.kind||'sign');
 useEffect(()=>{setFieldTemplateField(print.kind);},[print.kind]);
 const [licencesOpen,setLicencesOpen]=useState(false),[licencesText,setLicencesText]=useState('');
 const openLicences=async()=>{setLicencesOpen(true);if(!licencesText){try{const r=await fetch('THIRD_PARTY_NOTICES.md');setLicencesText(await r.text());}catch{setLicencesText('THIRD_PARTY_NOTICES.md');}}};
 const [lastArrange,setLastArrange]=useState(null);
 // 0.3.7 per-template last-written memory: active template id persists
 // across app closure; resetGuard holds text ids reset in this visit
 // whose last written version must return on switching back / reopen.
 const [activeTemplateId,setActiveTemplateIdState]=useState(()=>{try{return localStorage.getItem('lawhati-active-template')||null}catch{return null}});
 const activeTemplateRef=useRef(activeTemplateId);
 const setActiveTemplateId=id=>{activeTemplateRef.current=id;setActiveTemplateIdState(id);try{id?localStorage.setItem('lawhati-active-template',id):localStorage.removeItem('lawhati-active-template');}catch{}};
 const resetGuardRef=useRef(new Set());
 const templateSaveTimerRef=useRef(null);
 const templateGenRef=useRef(0); // 0.3.8: stale saves cannot revive cleared memory
 const freshBaselineRef=useRef(null); // 0.4.1: unedited fresh open never overwrites last written edit
 const templateSaveChainRef=useRef(Promise.resolve()); // 0.4.1: template saves land in order
 const [company,setCompany]=useState(()=>{try{return JSON.parse(localStorage.getItem('lawhati-company'))||{name:'',address:'',phone:'',email:'',website:''}}catch{return {name:'',address:'',phone:'',email:'',website:''}}});
 const locationLink=()=>{const lat=String(company.latitude??'').trim(),lon=String(company.longitude??'').trim(),customUrl=String(company.locationUrl??'').trim(),address=String(company.address??'').trim();if(lat||lon){if(!lat||!lon)return '';const a=Number(lat),b=Number(lon);if(!Number.isFinite(a)||!Number.isFinite(b)||a < -90||a > 90||b < -180||b > 180)return '';return 'https://www.google.com/maps?q='+encodeURIComponent(a+','+b);}if(customUrl){try{const parsed=new URL(customUrl);if(!['http:','https:'].includes(parsed.protocol))return '';return parsed.href;}catch{return '';}}if(address)return 'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(address);return '';};
 const addLocationQr=async()=>{const url=locationLink();if(!url){setNotice(tr("أدخل رابط الموقع أو العنوان أو الإحداثيات أولاً."));return;}
  // 0.7.44 audit: the QR image is fetched ONCE and stored inside
  // the design as a data URL, so reopening/exporting never
  // re-sends the location and it works offline afterwards. The
  // one creation request does send the link to the QR service.
  try{
   const r=await fetch('https://api.qrserver.com/v1/create-qr-code/?size=500x500&data='+encodeURIComponent(url));
   if(!r.ok)throw new Error('qr');
   const blob=await r.blob();
   const src=await new Promise((res,rej)=>{const rd=new FileReader();rd.onload=()=>res(rd.result);rd.onerror=rej;rd.readAsDataURL(blob);});
   const id='location-qr'+Date.now();
   commit([...itemsRef.current,stampElementGeometry({id,type:'image',src,x:350,y:80,width:180,height:180,sourceWidth:500,sourceHeight:500,locationQr:true},`${canvasWidth}x${canvasHeight}`)]);
   setSelected(id);setTool('location');
   setNotice(tr("أُضيف رمز QR للموقع وحُفظ داخل التصميم؛ يعمل بعدها دون إنترنت. أُرسل الرابط مرة واحدة لخدمة إنشاء الرمز."),4000);
  }catch{setNotice(tr("تعذر إنشاء رمز QR؛ يلزم اتصال بالإنترنت مرة واحدة لإنشائه."),4000);}
 };
 const handleCompanyLogo=async e=>{const f=e.target.files?.[0];e.target.value='';if(!f)return;try{const [{encodeCanvas},{prepareLogoImage}]=await Promise.all([import('./editor/imageEncode.js'),import('./editor/logoImage.js')]);const logo=await prepareLogoImage(f,{encodeCanvas});setCompany(c=>({...c,logo:logo.data,logoWidth:logo.width,logoHeight:logo.height}));setNotice(logo.scaled?tr("قُبل الشعار وصُغّر داخل هاتفك إلى ")+logo.width.toLocaleString('en')+' × '+logo.height.toLocaleString('en')+tr(" بكسل ليبقى خفيفًا؛ الشفافية محفوظة إن وجدت."):tr("حُفظ الشعار كما هو."),3000);}catch(error){setNotice(error?.code==='unsupported'?tr("اختر شعاراً بصيغة PNG أو JPG أو WebP."):tr("تعذر قراءة هذا الملف كصورة؛ قد يكون تالفًا أو بصيغة غير مدعومة. جرّب صورة أخرى."),4000);}};
 useEffect(()=>{if(!safeSet('lawhati-company',JSON.stringify(company)))setNotice(tr("تعذر حفظ بيانات الشركة داخل الهاتف لامتلاء مساحة التخزين؛ صدّر مشروعك احتياطًا."),5000);},[company]);
 const filteredTemplates=TEMPLATE_VARIANTS.filter(t=>(t.name+' '+t.tag+' '+t.title+' '+t.sub).toLowerCase().includes(templateSearch.trim().toLowerCase()));
 const [quality,setQuality]=useState(()=>localStorage.getItem('lawhati-quality')||'standard'),[upscaleFactor,setUpscaleFactor]=useState('2'),[enhancementLook,setEnhancementLook]=useState(()=>localStorage.getItem('lawhati-enhancement-look')||'natural'),[enhanceLoading,setEnhanceLoading]=useState(false),[enhanceProgress,setEnhanceProgress]=useState(0),[enhanceStage,setEnhanceStage]=useState(''),[enhanceTiles,setEnhanceTiles]=useState({done:0,total:0});
 useEffect(()=>{safeSet('lawhati-enhancement-look',enhancementLook);},[enhancementLook]);
 const [enhancedPreviewOpen,setEnhancedPreviewOpen]=useState(false),[retouchOpen,setRetouchOpen]=useState(false),[enhancePaused,setEnhancePaused]=useState(false),[previewZoom,setPreviewZoom]=useState(1),[previewSave,setPreviewSave]=useState({status:'idle',message:''});
  const previewPanRef=useRef(null);
  useEffect(()=>{const viewport=previewPanRef.current;if(viewport){viewport.scrollLeft=0;viewport.scrollTop=0;}},[previewZoom,enhancedPreviewOpen]);
 useEffect(()=>{
  if(!enhancedPreviewOpen)return;
  const scrollY=window.scrollY||window.pageYOffset||0;
  const body=document.body,html=document.documentElement;
  const previous={position:body.style.position,top:body.style.top,left:body.style.left,right:body.style.right,width:body.style.width,overflow:body.style.overflow,htmlOverflow:html.style.overflow};
  body.style.position='fixed';
  body.style.top=`-${scrollY}px`;
  body.style.left='0';
  body.style.right='0';
  body.style.width='100%';
  body.style.overflow='hidden';
  html.style.overflow='hidden';
  return()=>{
   body.style.position=previous.position;
   body.style.top=previous.top;
   body.style.left=previous.left;
   body.style.right=previous.right;
   body.style.width=previous.width;
   body.style.overflow=previous.overflow;
   html.style.overflow=previous.htmlOverflow;
   window.scrollTo(0,scrollY);
  };
 },[enhancedPreviewOpen]);
 const enhanceControl=useRef({paused:false,cancelled:false});
 const preRetouchSrcRef=useRef({});
 const modalRef=useRef(false),noticeRef=useRef(''),dialogsRef=useRef(null);
 const showSaveNotice=setNotice;
 useEffect(()=>{modalRef.current=modal;},[modal]);
 useEffect(()=>{dialogsRef.current=saveNameOpen?()=>setSaveNameOpen(false):deleteProjectOpen?()=>setDeleteProjectOpen(false):freshTemplateTarget?()=>setFreshTemplateTarget(null):licencesOpen?()=>setLicencesOpen(false):retouchOpen?()=>setRetouchOpen(false):enhancedPreviewOpen?()=>setEnhancedPreviewOpen(false):null;},[saveNameOpen,deleteProjectOpen,freshTemplateTarget,licencesOpen,retouchOpen,enhancedPreviewOpen]);
 useEffect(()=>{noticeRef.current=notice;},[notice]);
 useEffect(()=>{
  try{history.pushState({lawhati:1},'');}catch{}
  const onPop=()=>{
   if(dialogsRef.current)dialogsRef.current();
   else if(modalRef.current)setModal(false);
   else if(noticeRef.current)setNotice('');
   try{history.pushState({lawhati:1},'');}catch{}
  };
  window.addEventListener('popstate',onPop);
  // 0.2.61: Android back never reaches popstate without a native
  // interceptor (Hilal: back in the print window exited the app).
  // The LawhatiBack plugin forwards the press here: close the
  // open window first, then a notice, and only exit when
  // nothing is open.
  let backHandle=null;
  if(Capacitor.isNativePlatform()){
   LawhatiBack.addListener('backButton',()=>{
    if(dialogsRef.current)dialogsRef.current();
    else if(modalRef.current)setModal(false);
    else if(noticeRef.current)setNotice('');
    else LawhatiBack.exitApp().catch(()=>{});
   }).then(h=>{backHandle=h;}).catch(()=>{});
  }
  return()=>{window.removeEventListener('popstate',onPop);if(backHandle)backHandle.remove();};
 },[]);
 useEffect(()=>{let c;import('./editor/focusGuard.js').then(m=>{c=m.installFocusGuard();});return()=>c?.();},[]); // 0.2.89 focus guard, loaded after first paint (0.7.50)
 useEffect(()=>{safeSet('lawhati-quality',quality);},[quality]);
 // 0.2.50 honest saving: the full design (large/enhanced images
 // included) lives in IndexedDB; localStorage is only a slim backup.
 // Nothing is written until the saved design has been loaded, so the
 // slim first paint can never overwrite the complete saved design.
 const designReadyRef=useRef(false),designEditedBeforeReadyRef=useRef(false),designLoadStartedRef=useRef(false),initialItemsRef=useRef(items),saveTimerRef=useRef(null),saveWarningRef=useRef(false);
 const designReadyPromiseRef=useRef(null),designReadyResolveRef=useRef(null),adoptingDesignRef=useRef(false);
 if(!designReadyPromiseRef.current)designReadyPromiseRef.current=new Promise(r=>{designReadyResolveRef.current=r;});
 const markDesignReady=()=>{designReadyRef.current=true;designReadyResolveRef.current?.();};
 const saveDesignNow=next=>{
  persistDesignHonest(next).then(result=>{
   if(!result.ok){saveWarningRef.current=true;setNotice(result.warning||DESIGN_SAVE_WARNING,0);}
   else if(saveWarningRef.current){saveWarningRef.current=false;setNotice(tr("حُفظ التصميم كاملًا داخل التطبيق."),3000);}
  }).catch(()=>{saveWarningRef.current=true;setNotice(DESIGN_SAVE_WARNING,0);});
 };
 useEffect(()=>{
  if(!designReadyRef.current){if(items!==initialItemsRef.current&&!adoptingDesignRef.current)designEditedBeforeReadyRef.current=true;return;}
  if(saveTimerRef.current)clearTimeout(saveTimerRef.current);
  saveTimerRef.current=setTimeout(()=>{saveTimerRef.current=null;saveDesignNow(itemsRef.current);},500);
  return()=>{if(saveTimerRef.current){clearTimeout(saveTimerRef.current);saveTimerRef.current=null;}};
 },[items]);
 useEffect(()=>{
  const flush=()=>{if(designReadyRef.current)saveDesignNow(itemsRef.current);};
  const onVisibility=()=>{if(document.visibilityState==='hidden')flush();};
  window.addEventListener('pagehide',flush);
  document.addEventListener('visibilitychange',onVisibility);
  return()=>{window.removeEventListener('pagehide',flush);document.removeEventListener('visibilitychange',onVisibility);};
 },[]);
 const templateStateNow=(nextItems=itemsRef.current)=>({items:nextItems,print,background:bg,primaryColor:gold,colorBaseline,selected,projectName});
 const mergedWrittenItems=(nextItems=itemsRef.current,guard=resetGuardRef.current,memoryItems=null)=>{
  if(!guard.size||!memoryItems)return nextItems;
  const mem=new Map(memoryItems.map(x=>[x.id,x]));
  return nextItems.map(x=>guard.has(x.id)&&mem.has(x.id)?copy(mem.get(x.id)):x);
 };
 const saveTemplateMemoryNow=(id=activeTemplateRef.current,state=null,guard=resetGuardRef.current)=>{
  if(!id)return Promise.resolve(null);
  // 0.4.1: an unedited fresh design is not the last written edit;
  // saving it would erase the written project a normal tap returns.
  const probeItems=state?.items||itemsRef.current;
  if(isUneditedFresh(freshBaselineRef.current,id,probeItems))return Promise.resolve(null);
  if(freshBaselineRef.current?.templateId===id)freshBaselineRef.current=null; // edited after fresh: new last written
  const run=async()=>{
  const gen=templateGenRef.current;
  let base=state||templateStateNow();
  if(guard.size&&!state?.writtenItems){
   const existing=await loadTemplateSnapshot(id).catch(()=>null);
   if(existing)base={...base,items:mergedWrittenItems(base.items,guard,existing.items)};
  }
  if(gen!==templateGenRef.current)return null; // fresh start/delete superseded this save
  const snap={...makeTemplateSnapshot(id,base),resetGuardIds:[...guard]};
  if(gen!==templateGenRef.current)return null; // 0.4.0: in-flight stale save must not revive cleared memory
  await persistTemplateSnapshot(snap).catch(()=>{});
  return snap;
  };
  templateSaveChainRef.current=templateSaveChainRef.current.then(run,run);
  return templateSaveChainRef.current;
 };
 useEffect(()=>{
  if(!designReadyRef.current||!activeTemplateId)return;
  if(templateSaveTimerRef.current)clearTimeout(templateSaveTimerRef.current);
  templateSaveTimerRef.current=setTimeout(()=>{templateSaveTimerRef.current=null;saveTemplateMemoryNow(activeTemplateId);},600);
  return()=>{if(templateSaveTimerRef.current){clearTimeout(templateSaveTimerRef.current);templateSaveTimerRef.current=null;}};
 },[items,print,bg,gold,colorBaseline,selected,projectName,activeTemplateId]);
 useEffect(()=>{safeSet('lawhati-print',JSON.stringify(print));},[print]);
 useEffect(()=>{setPrint(p=>syncCurrentFieldSettings(p));},[print.kind,print.material,print.finish,print.dpi,print.dpiManual,print.bleed,print.bleedMm,print.notes]);
 useEffect(()=>{safeSet('lawhati-background',bg);},[bg]);
 useEffect(()=>{safeSet('lawhati-primary-color',gold);},[gold]);
 const frameGrow=Math.min(4,Math.max(1,Number(print.frameGrow)||1));
 const baseCanvasHeight=Math.max(300,Math.round(900*Number(print.height||100)/Number(print.width||300)));
 // 0.2.46: «تحريك العرض» grows the golden photo frame itself;
 // the extra area inside it is real workspace for more images,
 // persisted with the design and included in export/print.
 const canvasHeight=Math.round(baseCanvasHeight*frameGrow);
 const effectiveHeightCm=Number(print.height||100)*frameGrow;
 // 0.2.47: the frame also extends horizontally as the view
 // percentage rises (Hilal: fill some of the right/left space,
 // a little empty on both sides); canvasWidth is the grown
 // logical width persisted with the design, side area inside
 // the gold frame is workspace, export/print include it.
 const canvasWidth=frameGrow>1?Math.min(3600,Math.max(900,Number(print.frameWidth)||900)):900;
 const effectiveWidthCm=Number(print.width||300)*canvasWidth/900;
 const active=items.find(x=>x.id===selected),pixels=useMemo(()=>({w:Math.round(Number(print.width||300)/2.54*print.dpi),h:Math.round(Number(print.height||100)/2.54*print.dpi)}),[print]);
 // 0.2.60, Hilal's choice: «المقاس يتبع نسبة المحرر تلقائيًا».
 // 0.2.61 correction: at 400% view growth the grown frame ratio
 // (1710x10800) turned his 100 cm width into 631.58 cm at 32 DPI
 // — view growth is not the design ratio. The print size now
 // follows the design board ratio (900 x baseCanvasHeight, i.e.
 // print.width:print.height) automatically, anchored on the
 // entered width; the grown design is contained undistorted
 // inside that page when the PDF renders.
 const boardRatioWidth=900,boardRatioHeight=baseCanvasHeight;
 const printSize=fitPrintSizeToFrame({widthCm:Number(print.printSizeW)||Number(print.width),heightCm:Number(print.printSizeH)||Number(print.height),frameWidth:boardRatioWidth,frameHeight:boardRatioHeight})||{widthCm:Number(print.width),heightCm:Number(print.height)};
 const printPlan=useMemo(()=>planPrintPdf({widthCm:printSize.widthCm,heightCm:printSize.heightCm,bleedMm:print.bleed?Number(print.bleedMm):0}),[printSize.widthCm,printSize.heightCm,print.bleed,print.bleedMm]);
 const dpiRecommendation=recommendedDpi({widthCm:printSize.widthCm,heightCm:printSize.heightCm});
 const dpiReason=dpiRecommendation.tier==='large'?tr("لافتة كبيرة تُرى من بعيد، فتكفيها دقة أقل ويكون الملف أخف وأسرع."):dpiRecommendation.tier==='medium'?tr("مقاس متوسط يُرى من مسافة متوسطة، فالدقة المتوسطة توازن الوضوح وحجم الملف."):tr("مقاس صغير يُقرأ من قرب كالبطاقة والورقة، فيحتاج أعلى دقة.");
 const withRecommendedDpi=(p,w,h)=>dpiManual?p:{...p,dpi:recommendedDpi({widthCm:w,heightCm:h}).dpi};
 const openPrintModal=()=>{const fitted=fitPrintSizeToFrame({widthCm:Number(print.printSizeW)||Number(print.width),frameWidth:boardRatioWidth,frameHeight:boardRatioHeight});if(fitted){setPrint(p=>withRecommendedDpi({...p,printSizeW:fitted.widthCm,printSizeH:fitted.heightCm},fitted.widthCm,fitted.heightCm));setSizeText({w:String(fitted.widthCm),h:String(fitted.heightCm)});}setModal(true);};
 const editPrintWidth=text=>{setSizeText(t=>({...t,w:text}));const fitted=fitPrintSizeToFrame({widthCm:Number(text),frameWidth:boardRatioWidth,frameHeight:boardRatioHeight});if(fitted){setPrint(p=>withRecommendedDpi({...p,printSizeW:fitted.widthCm,printSizeH:fitted.heightCm},fitted.widthCm,fitted.heightCm));setSizeText({w:text,h:String(fitted.heightCm)});}};
 const editPrintHeight=text=>{setSizeText(t=>({...t,h:text}));const fitted=fitPrintSizeToFrame({heightCm:Number(text),frameWidth:boardRatioWidth,frameHeight:boardRatioHeight,anchor:'height'});if(fitted){setPrint(p=>withRecommendedDpi({...p,printSizeW:fitted.widthCm,printSizeH:fitted.heightCm},fitted.widthCm,fitted.heightCm));setSizeText({w:String(fitted.widthCm),h:text});}};
 const fmtCm=v=>String(Math.round(Number(v)*100)/100);
 const preflight=useMemo(()=>{const checks=[];const visibleItems=items.filter(x=>!x.hidden);if(!visibleItems.length)checks.push({level:'warning',text:tr("لا توجد عناصر ظاهرة؛ أظهر طبقة واحدة على الأقل قبل التصدير.")});if(!Number.isFinite(Number(print.width))||!Number.isFinite(Number(print.height))||Number(print.width)<=0||Number(print.height)<=0)checks.push({level:'error',text:tr("مقاس الطباعة غير صالح؛ أدخل عرضاً وارتفاعاً أكبر من صفر.")});if(!visibleItems.length&&items.length===0)checks.push({level:'warning',text:tr("التصميم فارغ؛ أضف نصاً أو صورة قبل التصدير.")});const outside=visibleItems.filter(x=>x.type!=='image').filter(x=>{const textHeight=x.type==='text'?String(x.text||'').split(/\\r?\\n/).length*(Number(x.fontSize)||24)*(Number(x.lineHeight)||1.2):Number(x.height)||0;return Number(x.x)<0||Number(x.y)<0||Number(x.x)+(Number(x.width)||0)>canvasWidth||Number(x.y)+textHeight>canvasHeight;});if(outside.length)checks.push({level:'warning',text:outside.length+tr(" عنصر خارج حدود لوحة التصميم وقد يظهر مقصوصاً.")});const emptyText=visibleItems.filter(x=>x.type==='text'&&!String(x.text||'').trim());if(emptyText.length)checks.push({level:'warning',text:tr("يوجد ")+emptyText.length+tr(" عنصر نصي فارغ.")});if(print.bleed&&Number(print.bleedMm)>0)checks.push({level:'warning',text:tr("هامش القص مفعّل. امتداد الخلفية والصور الملامسة للحواف له معالجة أولية؛ افحص حدود القص يدوياً، ولا يتم تمديد النصوص والأشكال تلقائياً.")});if(printPlan)checks.push({level:printPlan.capped?'warning':'ok',text:tr("ملف PDF الفعلي: صفحة ")+fmtCm(printPlan.pageWidthCm)+' × '+fmtCm(printPlan.pageHeightCm)+tr(" سم (قص ")+fmtCm(printPlan.trimWidthCm)+' × '+fmtCm(printPlan.trimHeightCm)+tr(" سم + هامش ")+printPlan.bleedMm+tr(" مم لكل طرف)، ")+printPlan.pixelWidth.toLocaleString('en')+' × '+printPlan.pixelHeight.toLocaleString('en')+tr(" بكسل بدقة فعلية ")+printPlan.effectiveDpi+' DPI'+(printPlan.capped?tr(" — خُفّضت عن 300 DPI بسقف ذاكرة آمن للمقاسات الكبيرة حتى لا ينهار الهاتف."):tr(" — دقة طباعة حقيقية."))});
 if(!checks.length)checks.push({level:'ok',text:tr("لم تُكتشف مشكلات أساسية في المقاس أو حدود العناصر.")});return checks;},[items,print,printPlan]);
 const bleedEdgeChecks=useMemo(()=>{if(!print.bleed||Number(print.bleedMm)<=0)return [];const edge=Number(print.bleedMm)/(Number(print.width)||1)/10*900;return items.filter(item=>!item.hidden).map(item=>{const x=Number(item.x)||0,y=Number(item.y)||0,w=Number(item.width)||0,h=item.type==='text'?String(item.text||'').split(/\\r?\\n/).length*(Number(item.fontSize)||24)*(Number(item.lineHeight)||1.2):(Number(item.height)||0);const sides=[];if(x<=edge)sides.push(tr("اليسار"));if(x+w>=canvasWidth-edge)sides.push(tr("اليمين"));if(y<=edge/3)sides.push(tr("الأعلى"));if(y+h>=canvasHeight-edge*(canvasHeight/900))sides.push(tr("الأسفل"));return sides.length?{id:item.id,type:item.type,sides}:null;}).filter(Boolean);},[items,print]);
 const resolutionGuide=useMemo(()=>resolutionGuidance({widthCm:print.width,heightCm:effectiveHeightCm,selectedDpi:print.dpi}),[print,effectiveHeightCm]);
 const imageResolutionChecks=useMemo(()=>items.filter(x=>!x.hidden&&x.type==='image').map(x=>{const pxW=Number(x.sourceWidth||0),pxH=Number(x.sourceHeight||0),cmW=(Number(x.width)||0)/canvasWidth*effectiveWidthCm,cmH=(Number(x.height)||0)/canvasHeight*effectiveHeightCm;const effectiveDpi=pxW>0&&pxH>0&&cmW>0&&cmH>0?Math.min(pxW/(cmW/2.54),pxH/(cmH/2.54)):null;return {id:x.id,dpi:effectiveDpi,...gradeImageResolution(effectiveDpi,resolutionGuide)};}),[items,print,resolutionGuide]);
 const safeAreaChecks=useMemo(()=>{const marginX=27,marginY=canvasHeight*.03;return items.filter(x=>!x.hidden).filter(x=>{const right=(Number(x.x)||0)+(Number(x.width)||0),fontSize=Number(x.fontSize)||24,textHeight=x.type==='text'?String(x.text||'').split(/\\r?\\n/).length*fontSize*(Number(x.lineHeight)||1.2):0,bottom=(Number(x.y)||0)+(x.type==='text'?textHeight:(Number(x.height)||0));return (Number(x.x)||0)<marginX||(Number(x.y)||0)<marginY||right>canvasWidth-marginX||bottom>canvasHeight-marginY;}).map(x=>({id:x.id,label:x.type==='text'?tr("نص"):x.type==='shape'?tr("شكل"):tr("صورة أو شعار")}));},[items,canvasHeight]);
 // 0.6.9: every commit/update refits field-template panels + offer pill to its word.
 const clampImages=(next,h=canvasHeight,w=canvasWidth)=>orderFrameFillBehind(fitFieldTemplatePanels(next,w,h).map(it=>it.type==='text'&&((it.scaleX??1)!==1||(it.scaleY??1)!==1)?{...it,scaleX:1,scaleY:1}:it).map(it=>clampImageItem(it,it.frameContain&&h===canvasHeight?(it.containFrameHeight||baseCanvasHeight):h,it.frameContain&&h===canvasHeight?900:w)),h);
 // 0.6.4: canvas dims a saved print state opens on, so field-template
 // panels can be fitted to its grown frame on load/restore/import.
 const canvasDimsForPrint=pr=>{const g=Math.min(4,Math.max(1,Number(pr?.frameGrow)||1));return{w:g>1?Math.min(3600,Math.max(900,Number(pr?.frameWidth)||900)):900,h:Math.round(Math.max(300,Math.round(900*Number(pr?.height||100)/Number(pr?.width||300)))*g)};};
 const fitPanelsForPrint=(next,pr)=>{const d=canvasDimsForPrint(pr);return fitFieldTemplatePanels(next,d.w,d.h);};
 useEffect(()=>{
  if(designLoadStartedRef.current)return;
  designLoadStartedRef.current=true;
  loadInitialDesign(initialItemsRef.current).then(async result=>{
   if(designEditedBeforeReadyRef.current){markDesignReady();saveDesignNow(itemsRef.current);}
   else{
    adoptingDesignRef.current=true;
    let loaded=clampImages(fitFieldTemplatePanels(removeStrayPlaceholderTexts(result.items,company).items,canvasWidth,canvasHeight));
    setItems(loaded);itemsRef.current=loaded;
    // 0.3.8: adoption completes BEFORE the design is ready and
    // before any template tap can run, so a tap during load can
    // never fresh-overwrite the saved edited design (Hilal's menu
    // lost its orange background, signature and written lines).
    const tid=activeTemplateRef.current||inferTemplateIdFromItems(loaded,PAPER_TEMPLATES,TEMPLATE_VARIANTS,FIELD_TEMPLATES);
    if(tid){
     // 0.4.1: reopening after an unedited fresh open keeps the
     // baseline guard, so a normal icon tap returns last written.
     const tpl=[...FIELD_TEMPLATES,...PAPER_TEMPLATES,...TEMPLATE_VARIANTS].find(x=>x.id===tid);
     if(tpl){const freshItems=FIELD_TEMPLATES.some(x=>x.id===tid)?buildFieldTemplateItems(tpl,{}):PAPER_TEMPLATES.some(x=>x.id===tid)?buildPaperTemplateItems(tpl,{}):buildActivityTemplateItems(tpl);
      if(JSON.stringify(freshItems)===JSON.stringify(loaded))freshBaselineRef.current=freshBaselineFor(tid,loaded);
      else{loaded=clampImages(applyCompanyDataAll(tpl,loaded,company));setItems(loaded);itemsRef.current=loaded;}}
     if(!activeTemplateRef.current)setActiveTemplateId(tid);
     try{
      const snap=await loadTemplateSnapshot(tid);
      if(isTemplateSnapshot(snap,tid)&&(snap.resetGuardIds||[]).length){
       resetGuardRef.current=new Set();
       const restored=clampImages(fitPanelsForPrint(removeStrayPlaceholderTexts(applyCompanyDataAll(tpl,copy(snap.items),company),company).items,snap.print||print));
       setItems(restored);itemsRef.current=restored;
       if(snap.print){setPrint(normalizePrintFieldSettings({...initial,...snap.print}));setDpiManual(!!snap.print.dpiManual);}
       if(snap.background)setBg(snap.background);
       if(snap.primaryColor)setGold(snap.primaryColor);
       if(snap.colorBaseline)setColorBaseline(snap.colorBaseline);
       setSelected(snap.selected||snap.items[0]?.id||null);
       await persistTemplateSnapshot({...snap,resetGuardIds:[]}).catch(()=>{});
       setNotice(tr("رجع آخر تعديل مكتوب لهذا القالب كما تركته."),3000);
      }else if(!snap&&loaded.length&&!isUneditedFresh(freshBaselineRef.current,tid,loaded)){
       await saveTemplateMemoryNow(tid,{items:loaded,print,background:bg,primaryColor:gold,colorBaseline,selected:loaded[0]?.id||null,projectName},new Set());
      }
     }catch{}
    }
    adoptingDesignRef.current=false;
    markDesignReady();
   }
   if(result.warning){saveWarningRef.current=result.warning===DESIGN_SAVE_WARNING;setNotice(result.warning,0);}
  }).catch(()=>{adoptingDesignRef.current=false;markDesignReady();saveWarningRef.current=true;setNotice(DESIGN_SAVE_WARNING,0);});
 },[]);
 const onFrameGrow=(next,nextW)=>{const g=Math.min(4,Math.max(1,Math.round(Number(next)*100)/100));
  if(g>frameGrow&&itemsRef.current.some(it=>it.type==='image'&&it.frameContain))
   setItems(cur=>cur.map(it=>{if(!(it.type==='image'&&it.frameContain))return it;const g=clampImageItem(it,it.containFrameHeight||baseCanvasHeight);return{...it,x:g.x,y:g.y,width:g.width,height:g.height,frameContain:undefined,containFrameHeight:undefined};}));
  setPrint(p=>({...p,frameGrow:g,frameWidth:g>1?Math.min(3600,Math.max(900,Number(nextW)||900)):900}));};
 // 0.2.14: a design saved with an image outside the frame returns
 // inside immediately on load and on any board-height change.
 useEffect(()=>{setItems(cur=>{const next=clampImages(fitFieldTemplatePanels(cur,canvasWidth,canvasHeight));return next.some((x,i)=>x!==cur[i])?next:cur;});},[canvasHeight,canvasWidth]);
 // Silent commits (automatic cover trim/edge-colour recording) must
 // not push undo history or clear redo: invisible bookkeeping steps
 // in the undo stack made repeated undo walk back past the photo.
 const commit=(next,h,opts,w)=>{if(!opts?.silent){setHistory(hh=>[...hh.slice(-40),snapshot(items)]);setFuture([]);setLastArrange(null);}const marked=next.map(x=>{const prev=items.find(y=>y.id===x.id);const geom=prev&&['x','y','width','height','fontSize','rotation'].some(k=>Number(x[k])!==Number(prev[k]));return geom?{...x,userMovedElement:true,...(x.type==='shape'?{userMovedShape:true}:{}),...(/-panel$/.test(x.id)?{userMovedPanel:true,...(prev&&Number(x.height)!==Number(prev.height)?{userSizedPanel:true}:{})}:{})}:x;});setItems(clampImages(marked,h,w))};
 // 0.4.0: background change recolours board-cover frame shapes too,
 // so it is visible in EVERY template, and persists with the items.
 const changeBackground=value=>{const next=normalizeBackground(value);setBg(next);const recoloured=applyBackgroundToItems(itemsRef.current,next,canvasWidth,canvasHeight);if(recoloured!==itemsRef.current)commit(recoloured);};
 const update=(id,p)=>{if(p&&Object.prototype.hasOwnProperty.call(p,'text'))resetGuardRef.current.delete(id);const current=items.find(x=>x.id===id);if(!current||(current.locked&&p.locked!==false)){if(current?.locked)setNotice(tr("العنصر مقفل؛ ألغِ قفله أولاً لتعديل خصائصه."));return;}const geomP=['x','y','width','height','fontSize','rotation'].some(k=>p[k]!==undefined&&Number(p[k])!==Number(current[k]));const next=items.map(x=>x.id===id?{...x,...p,...(geomP?{...(p.userMovedElement===false?{}:{userMovedElement:true}),...(x.type==='shape'&&p.userMovedShape!==false?{userMovedShape:true}:{})}:{}),...(/-panel$/.test(id)&&p.userMovedPanel!==false&&((p.y!==undefined&&Number(p.y)!==Number(x.y))||(p.height!==undefined&&Number(p.height)!==Number(x.height)))?{userMovedPanel:true,...(p.height!==undefined&&Number(p.height)!==Number(x.height)&&p.userSizedPanel!==false?{userSizedPanel:true}:{})}:{})}:x);if(next.some((x,i)=>Object.keys(x).length!==Object.keys(items[i]).length||Object.keys(x).some(k=>x[k]!==items[i][k]))){setHistory(h=>[...h.slice(-40),snapshot(items)]);setFuture([]);setItems(clampImages(next));}};
 const restoreTemplateSnapshot=(t,snap)=>{
  resetGuardRef.current=new Set();
  // 0.4.0: a saved cover shape recolours to the saved background,
  // so his already-chosen colour shows on return, not the old fill.
  const snapH=snap.print?Math.max(300,Math.round(900*Number(snap.print.height||100)/Number(snap.print.width||300))):canvasHeight;
  commit(fitPanelsForPrint(applyBackgroundToItems(applyCompanyDataAll(t,copy(snap.items),company),snap.background||t.bg,900,snapH),snap.print||print));
  if(snap.print){setPrint(normalizePrintFieldSettings({...initial,...snap.print}));setDpiManual(!!snap.print.dpiManual);}
  setBg(snap.background||t.bg);setGold(snap.primaryColor||t.gold);
  setColorBaseline(snap.colorBaseline||{background:t.bg,primary:t.gold});
  setSelected(snap.selected||snap.items[0]?.id||null);setTool('text');
  if(snap.projectName!==undefined)setProjectName(snap.projectName||'');
  persistTemplateSnapshot({...snap,resetGuardIds:[]}).catch(()=>{});
  setNotice(tr("رجع آخر تعديل مكتوب لقالب ")+t.name+tr(" كما تركته."),3000);
 };
 const openTemplate=async(t,applyFresh)=>{
  // 0.3.8: never apply a template before the saved design has
  // loaded and been adopted as its template's last edit.
  if(!designReadyRef.current)await designReadyPromiseRef.current;
  // Leaving a template saves its last written edit first (a reset
  // text keeps its written version in memory, see resetGuard).
  const leavingId=activeTemplateRef.current||inferTemplateIdFromItems(itemsRef.current,PAPER_TEMPLATES,TEMPLATE_VARIANTS,FIELD_TEMPLATES);
  if(leavingId&&leavingId!==t.id)await saveTemplateMemoryNow(leavingId);
  if(activeTemplateRef.current===t.id){
   // 0.4.1: normal icon tap after an unedited fresh open returns
   // the last written project, not the fresh design.
   if(isUneditedFresh(freshBaselineRef.current,t.id,itemsRef.current)){
    const snap=await loadTemplateSnapshot(t.id).catch(()=>null);
    if(isTemplateSnapshot(snap,t.id)){freshBaselineRef.current=null;restoreTemplateSnapshot(t,snap);return;}
    // 0.4.3: no snapshot yet — icon tap after unfilled fresh
    // returns the last filled company data into the fresh design.
    freshBaselineRef.current=null;
    commit(applyCompanyDataAll(t,copy(itemsRef.current),company));
    setTool('text');setNotice(tr("رجعت آخر بيانات شركة معبّأة إلى قالب ")+t.name+tr("."),3000);return;
   }
   // 0.7.57: even staying in the same template, a saved
   // design missing its top band gains it (Hilal: «هذا
   // القالب ليس به شريط ملون»).
   const ensured=applyCompanyDataAll(t,copy(itemsRef.current),company);
   if(JSON.stringify(ensured)!==JSON.stringify(itemsRef.current))commit(ensured);
   setTool('text');setNotice(tr("أنت في قالب ")+t.name+tr(" وآخر تعديل مكتوب فيه محفوظ."),3000);return;
  }
  const snap=await loadTemplateSnapshot(t.id).catch(()=>null);
  setActiveTemplateId(t.id);
  if(isTemplateSnapshot(snap,t.id)){restoreTemplateSnapshot(t,snap);return;}
  // Upgrade path: the design already on the phone belongs to this
  // template, so it IS its last written edit; do not wipe it fresh.
  if(inferTemplateIdFromItems(itemsRef.current,PAPER_TEMPLATES,TEMPLATE_VARIANTS,FIELD_TEMPLATES)===t.id){
   resetGuardRef.current=new Set();setTool('text');
   // 0.7.57: the upgrade path too — band/company completed,
   // his written edit kept whole.
   const ensured=applyCompanyDataAll(t,copy(itemsRef.current),company);
   if(JSON.stringify(ensured)!==JSON.stringify(itemsRef.current)){commit(ensured);itemsRef.current=ensured;}
   await saveTemplateMemoryNow(t.id,templateStateNow(),new Set());
   setNotice(tr("رجع آخر تعديل مكتوب لقالب ")+t.name+tr(" كما تركته."),3000);return;
  }
  resetGuardRef.current=new Set();
  applyFresh();
 };
 const applyTemplate=t=>openTemplate(t,()=>{commit(buildActivityTemplateItems(t,company));setBg(t.bg);setGold(t.gold);setColorBaseline({background:t.bg,primary:t.gold});setSelected('brand');setTool('text');setNotice(tr("تم تطبيق قالب ")+t.name+tr("؛ يمكنك تعديل النصوص والألوان والعناصر بحرية. آخر تعديل تكتبه سيُحفظ لهذا القالب."));});
 const applyPaperTemplate=t=>openTemplate(t,()=>{const next=buildPaperTemplateItems(t,company);commit(next);setDpiManual(false);setPrint(p=>normalizePrintFieldSettings({...p,kind:'paper',material:'Paper',width:t.w,height:t.h,printSizeW:t.w,printSizeH:t.h,finish:'Matte',dpi:300,dpiManual:false,frameGrow:1,frameWidth:900,orientationStates:undefined,orientation:undefined}));setBg(t.bg);setGold(t.gold);setColorBaseline({background:t.bg,primary:t.gold});setSelected(next[0]?.id||null);setTool('text');setNotice(tr("تم تطبيق قالب ")+t.name+tr(" بمقاسه الفعلي؛ جميع النصوص والأشكال قابلة للتعديل. آخر تعديل تكتبه سيُحفظ لهذا القالب."));});
 const applyFieldTemplate=t=>openTemplate(t,()=>{const next=buildFieldTemplateItems(t,company);commit(next);const switched=switchPrintField(print,printFieldById(t.field));if(!switched.dpiManual)switched.dpi=recommendedDpi({widthCm:t.w,heightCm:t.h}).dpi;setDpiManual(!!switched.dpiManual);setPrint(normalizePrintFieldSettings({...switched,width:t.w,height:t.h,printSizeW:t.w,printSizeH:t.h,frameGrow:1,frameWidth:900,orientationStates:undefined,orientation:undefined}));setBg(t.bg);setGold(t.gold);setColorBaseline({background:t.bg,primary:t.gold});setSelected(next.find(x=>x.type==='text')?.id||next[0]?.id||null);setTool('text');setNotice(tr("تم تطبيق قالب ")+t.name+tr(" بمجاله ومقاسه؛ جميع النصوص والأشكال قابلة للتعديل. آخر تعديل تكتبه سيُحفظ لهذا القالب."));});
 const restartTemplate=async(t)=>{
  if(!t)return;
  if(!designReadyRef.current)await designReadyPromiseRef.current;
  const leavingId=activeTemplateRef.current||inferTemplateIdFromItems(itemsRef.current,PAPER_TEMPLATES,TEMPLATE_VARIANTS,FIELD_TEMPLATES);
  if(leavingId&&leavingId!==t.id)await saveTemplateMemoryNow(leavingId);
  // 0.3.8: fresh start truly clears memory+guard and stays fresh:
  // cancel pending autosave, invalidate in-flight stale saves,
  // clear stored snapshot, then persist the fresh state explicitly.
  templateGenRef.current++;
  if(templateSaveTimerRef.current){clearTimeout(templateSaveTimerRef.current);templateSaveTimerRef.current=null;}
  resetGuardRef.current=new Set();
  // 0.4.1: fresh open does NOT clear the last written edit; the
  // baseline guard stops autosave/leaving-save overwriting it
  // until Hilal actually edits the fresh design.
  const isPaper=PAPER_TEMPLATES.some(x=>x.id===t.id);
  const isField=FIELD_TEMPLATES.some(x=>x.id===t.id);
  let next,printNext=print;
  if(isField){next=buildFieldTemplateItems(t,{});const switched=switchPrintField(print,printFieldById(t.field));if(!switched.dpiManual)switched.dpi=recommendedDpi({widthCm:t.w,heightCm:t.h}).dpi;setDpiManual(!!switched.dpiManual);printNext=normalizePrintFieldSettings({...switched,width:t.w,height:t.h,printSizeW:t.w,printSizeH:t.h,frameGrow:1,frameWidth:900,orientationStates:undefined,orientation:undefined});setPrint(printNext);}
  else if(isPaper){next=buildPaperTemplateItems(t,{});setDpiManual(false);printNext=normalizePrintFieldSettings({...print,kind:'paper',material:'Paper',width:t.w,height:t.h,printSizeW:t.w,printSizeH:t.h,finish:'Matte',dpi:300,dpiManual:false,frameGrow:1,frameWidth:900,orientationStates:undefined,orientation:undefined});setPrint(printNext);}
  else next=buildActivityTemplateItems(t);
  commit(next);itemsRef.current=next;
  setBg(t.bg);setGold(t.gold);setColorBaseline({background:t.bg,primary:t.gold});
  setSelected(isField?(next.find(x=>x.type==='text')?.id||next[0]?.id||null):isPaper?(next[0]?.id||null):'brand');
  setActiveTemplateId(t.id);setTool('text');
  freshBaselineRef.current=freshBaselineFor(t.id,next);setProjectName('');
  setNotice(tr("بدأ قالب ")+t.name+tr(" من جديد؛ آخر تعديل مكتوب فيه محفوظ، واضغط أيقونة القالب لفتحه."),3000);
 };
 const restartCurrentTemplate=()=>restartTemplate([...FIELD_TEMPLATES,...PAPER_TEMPLATES,...TEMPLATE_VARIANTS].find(x=>x.id===activeTemplateRef.current)||[...FIELD_TEMPLATES,...PAPER_TEMPLATES,...TEMPLATE_VARIANTS].find(x=>x.id===inferTemplateIdFromItems(itemsRef.current,PAPER_TEMPLATES,TEMPLATE_VARIANTS,FIELD_TEMPLATES)));
 const markExplicitFocus=()=>{import('./editor/focusGuard.js').then(m=>m.markExplicitFocus());};
 const addText=()=>{const id='txt'+Date.now();commit([...items,stampElementGeometry(stampTextBaseline({id,type:'text',text:tr("نص جديد"),x:280,y:120,width:340,fontSize:42,fontFamily:'Tahoma',align:'center',lineHeight:1.2,letterSpacing:0,fill:gold,bold:true},gold),`${canvasWidth}x${canvasHeight}`)]);setSelected(id);setTool('text');markExplicitFocus();setTimeout(()=>{const box=document.querySelector('[data-lawhati-text-content]');if(box){box.focus();box.select?.();}},60)};
 // 0.7.5, Hilal: «عند الضغط على عنصر يعيدك الى مربع تحرير
 // النص» — canvas tap only selects/drags, never opens/scrolls to
 // the text editor (supersedes 0.6.8 tap-to-edit). Editing opens
 // only from the النصوص tab or this explicit edit button.
 const openTextEditor=id=>{const target=resolveTextEditTarget(items,id);if(!target)return;setSelected(target.id);setTool('text');markExplicitFocus();setTimeout(()=>{const box=document.querySelector('[data-lawhati-text-content]');if(box){box.scrollIntoView({behavior:'smooth',block:'center'});box.focus();box.select?.();}},80);};
 const duplicate=()=>{if(!active)return;if(active.locked){setNotice(tr("ألغِ قفل العنصر قبل تكراره."));return;}if(active.type==='shape'&&structuralPartOf(active.id)){setNotice(tr("هذا جزء من القالب ولا يُكرَّر؛ أضف شكلًا جديدًا من الأشكال."));return;}const id='copy'+Date.now();commit([...items,stampElementGeometry({...copy(active),id,x:Math.min(canvasWidth-80,active.x+24),y:Math.min(240,active.y+24),userMovedElement:false,userMovedShape:false,userMovedPanel:false,userSizedPanel:false,...(active.type==='text'&&active.textDefaults?{textDefaults:{...active.textDefaults,x:Math.min(canvasWidth-80,active.x+24),y:Math.min(240,active.y+24),width:active.width,fontSize:active.fontSize}}:{})},`${canvasWidth}x${canvasHeight}`)]);setSelected(id);setLastArrange({id,action:'duplicate'});setNotice(tr("تم تكرار العنصر."));};
 const alignSelected=axis=>{if(!active)return;const p=axis==='h'?{x:(canvasWidth-active.width)/2}:{y:(canvasHeight-(active.type==='text'?active.fontSize:active.height))/2};commit(items.map(x=>x.id===active.id?{...x,...p}:x));};
 const alignTo=edge=>{if(!active)return;if(active.locked){setNotice(tr("ألغِ قفل العنصر قبل محاذاته."));return;}commit(items.map(x=>x.id===active.id?{...x,...alignPatch(active,edge,canvasWidth,canvasHeight)}:x));setLastArrange({id:active.id,action:edge});};
 const addSignature=async(strokes,rendered)=>{const {buildSignatureItem}=await import('./editor/signature.js');const id='signature'+Date.now();const item=stampElementGeometry(buildSignatureItem(strokes,rendered,items,canvasWidth,canvasHeight,id),`${canvasWidth}x${canvasHeight}`);commit([...items,item]);setSelected(id);setNotice(tr("أُضيف التوقيع فوق الاسم؛ حرّكه وكبّره بالمقابض كما تريد."));};
 const addShape=(shapeKind='rectangle')=>{const id='shape'+Date.now();const base={id,type:'shape',shapeKind,userShape:true,x:350,y:90,width:200,height:120,fill:gold,stroke:'#f5dfaa',strokeWidth:2,opacity:1};commit([...items,stampElementGeometry(base,`${canvasWidth}x${canvasHeight}`)]);setSelected(id);setTool('shapes');};
 const addImage=f=>{if(!f){replaceImageId.current=null;return;}const rd=new FileReader();rd.onload=()=>{const probe=new Image();probe.onload=()=>{const replaceId=replaceImageId.current;replaceImageId.current=null;const current=itemsRef.current;if(replaceId)delete preRetouchSrcRef.current[replaceId];if(replaceId&&current.some(item=>item.id===replaceId&&item.type==='image')){commit(current.map(item=>item.id===replaceId?{...item,src:rd.result,srcDropped:false,sourceWidth:probe.naturalWidth,sourceHeight:probe.naturalHeight,upscaled:false,enhancedOriginalSrc:undefined,preRetouchAvailable:false}:item));setSelected(replaceId);setTool('images');setNotice(tr("تم استبدال الصورة المختارة."));return;}const id='img'+Date.now();commit([...current,stampElementGeometry({id,type:'image',src:rd.result,x:frameGrow>1&&canvasWidth>980?Math.min(canvasWidth-296,930):300,y:60,width:280,height:180,sourceWidth:probe.naturalWidth,sourceHeight:probe.naturalHeight},`${canvasWidth}x${canvasHeight}`)]);setSelected(id);setTool('images')};probe.onerror=()=>{replaceImageId.current=null;setNotice(tr("تعذر قراءة أبعاد الصورة؛ جرّب ملف صورة آخر."));};probe.src=rd.result};rd.onerror=()=>{replaceImageId.current=null;setNotice(tr("تعذر فتح ملف الصورة."));};rd.readAsDataURL(f)};
 const upscaleSelectedImage=async()=>{if(!active||active.type!=='image'||!active.src){setNotice(tr("اختر صورة من قائمة الطبقات أولاً."));return;}setEnhanceLoading(true);try{const [{targetSize},{encodeCanvas}]=await Promise.all([import('./editor/localEnhance.js'),import('./editor/imageEncode.js')]);const image=await loadImage(active.src);const {width,height,capped}=targetSize(image.naturalWidth,image.naturalHeight,Number(upscaleFactor));const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;const ctx=canvas.getContext('2d');ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.drawImage(image,0,0,width,height);const {data}=await encodeCanvas(canvas);update(active.id,{src:data,sourceWidth:width,sourceHeight:height,upscaled:true,enhancementMethod:'local-resampling'});setNotice(tr("تم تكبير الصورة محلياً إلى ")+width.toLocaleString('en')+' × '+height.toLocaleString('en')+tr(" بكسل.")+(capped?tr(" خُفّض المقاس النهائي حتى لا تنفد ذاكرة الهاتف."):'')+tr(" هذا تكبير فقط دون ضبط إضاءة أو حدّة؛ لم تُستعد تفاصيل غير موجودة في الأصل. يمكنك الآن حفظ النسخة الناتجة على جهازك."));}catch{setNotice(tr("تعذر تكبير الصورة. جرّب صورة أصغر أو اختر صورة أخرى."));}finally{setEnhanceLoading(false);}};
 // 0.2.66, Hilal: preview checkerboard correct, but the gallery file
 // appeared white like the previous save. The save path now decodes
 // the enhanced image, measures transparency from its pixels, and
 // re-encodes a transparent image as PNG from those pixels; the
 // payload bytes are then verified (PNG signature + alpha channel)
 // and given a truly unique name before MediaStore ever sees them.
 const prepareEnhancedData=async()=>{
  const [{canvasHasTransparency},{parseImageDataUrl,gallerySavePayload}]=await Promise.all([import('./editor/imageEncode.js'),import('./editor/gallerySave.js')]);
  if(!active||active.type!=='image'||!active.src||!active.upscaled)throw new Error('Enhance the image before exporting');
  const image=await new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=reject;img.src=active.src;});
  const canvas=document.createElement('canvas');
  canvas.width=image.naturalWidth;canvas.height=image.naturalHeight;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  if(!ctx)throw new Error('Canvas is unavailable');
  ctx.drawImage(image,0,0);
  const transparent=canvasHasTransparency(canvas);
  let base64;
  if(transparent){
   const {data}=await encodeCanvas(canvas,{transparent:true});
   base64=parseImageDataUrl(data).base64;
  }else{
   base64=parseImageDataUrl(active.src).base64;
  }
  canvas.width=0;canvas.height=0;
  const suffix=Date.now()+'-'+Math.random().toString(36).slice(2,8);
  return gallerySavePayload({base64,transparent,width:image.naturalWidth,height:image.naturalHeight,suffix});
 };
 const saveEnhancedImage=async()=>{
  try{
   const {base64,mime,fileName,transparent}=await prepareEnhancedData();
   if(Capacitor.isNativePlatform()){
    // Save to Android's shared MediaStore Pictures collection, not the
    // app-specific externalMediaDirs folder (which Android removes on uninstall).
    const saved=await PublicMediaAlpha.saveImage({base64,mimeType:mime,fileName,transparent});
    if(!saved?.uri)throw new Error(tr("لم يُرجع نظام الصور مساراً صالحاً للصورة المحفوظة."));
    const savedName=saved.fileName||fileName;
    const message=(transparent?tr("تم الحفظ بنجاح في معرض الصور بصيغة PNG مع الشفافية."):tr("تم الحفظ بنجاح في معرض الصور."))+tr(" اسم الملف: ")+savedName;
    showSaveNotice(message);
    return {ok:true,message};
   }
   const binary=atob(base64),bytes=new Uint8Array(binary.length);
   for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);
   const blob=new Blob([bytes],{type:mime});
   const url=URL.createObjectURL(blob),a=document.createElement('a');
   a.href=url;a.download=fileName;a.style.display='none';document.body.appendChild(a);a.click();a.remove();
   setTimeout(()=>URL.revokeObjectURL(url),60000);
   const message=tr("بدأ تنزيل الصورة المحسّنة إلى جهازك.")+tr(" اسم الملف: ")+fileName;
   showSaveNotice(message);
   return {ok:true,message};
  }catch(error){
   console.error('Enhanced image save failed',error);
   const detail=tr(String(error?.message||error?.code||error||'Unknown error'));
   setNotice(tr("تعذر حفظ الصورة: ")+detail);
   return {ok:false,message:tr("تعذر حفظ الصورة: ")+detail};
  }
 };
 const saveFromPreview=async()=>{if(previewSave.status==='saving')return;setPreviewSave({status:'saving',message:tr("جارٍ حفظ الصورة في الاستوديو…")});const result=await saveEnhancedImage();setPreviewSave(result?.ok?{status:'success',message:result.message}:{status:'error',message:result?.message||tr("تعذر حفظ الصورة. حاول مرة أخرى.")});};
 const shareEnhancedImage=async()=>{
  try{
   const {base64,mime,fileName}=await prepareEnhancedData();
   if(Capacitor.isNativePlatform()){
    const cacheName='lawhati-share-'+Date.now()+'-'+fileName;
    const saved=await Filesystem.writeFile({path:cacheName,data:base64,directory:Directory.Cache,recursive:true});
    const fileUri=saved?.uri;
    if(!fileUri)throw new Error('Cache file URI unavailable');
    await Share.share({title:tr("الصورة المحسّنة"),text:tr("الصورة المحسّنة من لوحتي"),files:[fileUri],dialogTitle:tr("مشاركة الصورة المحسّنة")});
    setNotice(tr("تم فتح قائمة مشاركة الصورة المحسّنة."));
    return;
   }
   const binary=atob(base64),bytes=new Uint8Array(binary.length);
   for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);
   const blob=new Blob([bytes],{type:mime}),file=new File([blob],fileName,{type:blob.type});
   if(navigator.share&&navigator.canShare&&navigator.canShare({files:[file]})){
    await navigator.share({files:[file],title:tr("الصورة المحسّنة"),text:tr("الصورة المحسّنة من لوحتي")});
    setNotice(tr("تم فتح قائمة مشاركة الصورة المحسّنة."));
    return;
   }
   setNotice(tr("مشاركة الملفات غير مدعومة في هذا المتصفح؛ استخدم زر الحفظ لتنزيل الصورة."));
  }catch(error){
   if(error?.name==='AbortError'||String(error?.message||'').toLowerCase().includes('cancel')){setNotice(tr("أُلغيت المشاركة. لم يتأثر ملف الصورة المحفوظ."));return;}
   console.error('Enhanced image share failed',error);
   const detail=tr(String(error?.message||error?.code||error||'Unknown error'));
   setNotice(tr("تعذرت مشاركة الصورة: ")+detail);
  }
 };
 const loadImage=src=>new Promise((resolve,reject)=>{const image=new Image();image.onload=()=>resolve(image);image.onerror=reject;image.src=src;});

 // 0.2.39, Hilal: «عند الضغط على استعادة الصوره المحسنه يخرجك الى
 // واجهة التطبيق اجعليه يستعيد الصوره بدون الخروج من قائمة التعديل» —
 // from inside the blemish-removal UI (stayInRetouch) the restore
 // stays in that UI: updating src reloads the retouch canvas with
 // the enhanced pre-removal image and he keeps editing; nothing
 // closes. From the enhanced preview it still returns to the editor.
 const restorePreRetouchImage=async(stayInRetouch=false)=>{if(!active||active.type!=='image'||!active.upscaled)return false;if(!active.preRetouchAvailable&&!preRetouchSrcRef.current[active.id]&&!(await getEnhancedAsset(active.id+'-pre-retouch').catch(()=>null))){setSelected(active.id);setNotice(tr("الصورة المحسّنة كما هي؛ لم تُعتمد إزالة عيب بعد، فلا شيء لاستعادته."));return false;}try{const previous=preRetouchSrcRef.current[active.id]||await getEnhancedAsset(active.id+'-pre-retouch');if(!previous){setNotice(tr("تعذر العثور على الصورة المحسّنة المحفوظة قبل إزالة العيب."));return false;}delete preRetouchSrcRef.current[active.id];update(active.id,{src:previous,srcDropped:false,preRetouchAvailable:false});setSelected(active.id);if(!stayInRetouch){setRetouchOpen(false);setEnhancedPreviewOpen(false);}setNotice(stayInRetouch?tr("تمت استعادة الصورة المحسّنة قبل إزالة العيب، ويمكنك متابعة التعديل."):tr("تمت استعادة الصورة المحسّنة قبل إزالة العيب في المحرر."),3000);try{await storeEnhancedAsset(active.id,previous);}catch(storageError){console.warn('Could not persist restored enhanced image',storageError);setNotice(tr("استُعيدت الصورة المحسّنة، لكن تعذر حفظها الدائم داخل التطبيق. صدّر التصميم أو احفظها في الاستوديو قبل إغلاق التطبيق."),8000);}return true;}catch(error){console.error('Could not restore pre-retouch image',error);setNotice(tr("تعذر استعادة الصورة المحسّنة السابقة."));return false;}};
const applyRetouchResult=async(data,imageId)=>{try{if(typeof data!=='string'||!data.startsWith('data:image/'))throw new Error(tr("بيانات الصورة الناتجة غير صالحة."));if(typeof imageId!=='string'||!imageId)throw new Error(tr("تعذر تحديد الصورة المطلوب تطبيق النتيجة عليها."));const current=itemsRef.current;const target=current.find(item=>item.id===imageId&&item.type==='image');if(!target)throw new Error(tr("الصورة الأصلية لم تعد موجودة في مساحة العمل."));const previousSrc=target.src,originalSrc=target.enhancedOriginalSrc||target.src;if(!target.preRetouchAvailable)preRetouchSrcRef.current[imageId]=previousSrc;const next=current.map(item=>item.id===imageId?{...item,src:data,enhancedOriginalSrc:originalSrc,srcDropped:false,preRetouchAvailable:true}:item);const clampedNext=clampImages(next);itemsRef.current=clampedNext;setItems(clampedNext);setSelected(imageId);setHistory([]);setFuture([]);setRetouchOpen(false);setPreviewZoom(1);setPreviewSave({status:'idle',message:''});setEnhancedPreviewOpen(true);setNotice(tr("تم تطبيق النتيجة على الصورة. الحفظ والمشاركة اختياريان."));void (async()=>{let resultSaved=true,previousSaved=true;if(!target.preRetouchAvailable){try{await storeEnhancedAsset(imageId+'-pre-retouch',previousSrc);}catch(error){previousSaved=false;console.warn('Could not persist pre-retouch image',error);}}try{await storeEnhancedAsset(imageId,data);}catch(error){resultSaved=false;console.warn('Could not persist retouch result',error);}if(!resultSaved)setNotice(tr("تم تطبيق النتيجة على الصورة، لكن تعذر حفظها الدائم داخل التطبيق. احفظها في الاستوديو أو صدّر التصميم قبل إغلاق التطبيق حتى لا تضيع."),8000);else if(!previousSaved)setNotice(tr("تم تطبيق النتيجة وحفظها، لكن تعذر حفظ النسخة قبل إزالة العيب لاستعادتها لاحقًا."),8000);})();return true;}catch(error){console.error('Retouch approval failed',error);setNotice(error?.message||tr("تعذر تطبيق النتيجة."));return false;}};

 const enhanceOnDevice=async(auto=false)=>{
  if(!active||active.type!=='image'||!active.src||enhanceLoading)return;
  enhanceControl.current={paused:false,cancelled:false};setEnhancePaused(false);
  setEnhanceLoading(true);setEnhanceProgress(0);setEnhanceStage(tr("تجهيز الصورة وتهيئة محرك الذكاء الاصطناعي…"));setEnhanceTiles({done:0,total:0});
  let inputCanvas=null,outputCanvas=null,alphaCanvas=null,wakeLockHeld=false;
  try{
   const [{blendWithNaturalBase,enhancePixels,targetSize},{encodeCanvas,hasTransparentPixels},{upscaleRgbaWithRealEsrgan}]=await Promise.all([import('./editor/localEnhance.js'),import('./editor/imageEncode.js'),import('./editor/realEsrgan.js')]);
   if(Capacitor.isNativePlatform()){
    try{await EnhancementWakeLock.acquire();wakeLockHeld=true;}
    catch(wakeError){console.warn('Could not acquire Android enhancement wake lock',wakeError);}
   }
   await new Promise(r=>setTimeout(r,30));
   const image=await loadImage(active.src);
   const srcW=image.naturalWidth,srcH=image.naturalHeight;
   const {width,height,capped}=targetSize(srcW,srcH,Number(upscaleFactor));
   const workW=Math.max(1,Math.ceil(width/4)),workH=Math.max(1,Math.ceil(height/4));
   inputCanvas=document.createElement('canvas');inputCanvas.width=workW;inputCanvas.height=workH;
   const inputCtx=inputCanvas.getContext('2d',{willReadFrequently:true});
   if(!inputCtx)throw new Error('Canvas is unavailable');
   inputCtx.imageSmoothingEnabled=true;inputCtx.imageSmoothingQuality='high';
   inputCtx.drawImage(image,0,0,workW,workH);
   const sourcePixels=inputCtx.getImageData(0,0,workW,workH);
   const modelUrl=new URL(`${import.meta.env.BASE_URL}models/Real-ESRGAN-General-x4v3.onnx`,window.location.origin).href;
   setEnhanceStage(tr("تشغيل نموذج Real-ESRGAN ومعالجة الصورة…"));
   const nativeEngine=Capacitor.isNativePlatform();
   let usedNativeEngine=nativeEngine;
   let result;
   if(nativeEngine){
    setEnhanceStage(tr("بدء خدمة Android المستقلة لتحسين الصورة…"));
    const progressListener=await NativeImageEnhancement.addListener('progress',event=>{
     if(enhanceControl.current.paused||enhanceControl.current.cancelled)return;
     const done=Number(event?.done)||0,total=Number(event?.total)||1;
     setEnhanceTiles({done,total});
     setEnhanceProgress(Math.min(98,Math.round(done/total*100)));
     setEnhanceStage(tr("جارٍ تحسين الجزء ")+Math.min(done+1,total)+tr(" من ")+total+tr(" عبر خدمة Android…"));
    });
    let nativeError=null;
    try{
     const response=await NativeImageEnhancement.enhance({
      rgbaBase64:bytesToBase64(sourcePixels.data),width:workW,height:workH,
      outputWidth:width,outputHeight:height
     });
     if(!response?.rgbaBase64)throw new Error(tr("لم تُرجع خدمة Android بيانات الصورة الناتجة."));
     result=base64ToBytes(response.rgbaBase64);
     if(result.length!==width*height*4)throw new Error(tr("حجم الصورة الناتجة من خدمة Android غير صحيح."));
    }catch(error){nativeError=error;}
    finally{await progressListener.remove();}
    if(nativeError&&enhanceControl.current.cancelled){const cancelled=new Error('Enhancement cancelled');cancelled.name='AbortError';throw cancelled;}
    if(nativeError){
     console.warn('Native foreground enhancement unavailable; falling back to WebView ONNX inference',nativeError);
     usedNativeEngine=false;
     setEnhanceStage(tr("تعذر تشغيل خدمة Android؛ تتم متابعة التحسين بالمحرك الاحتياطي…"));
     result=await upscaleRgbaWithRealEsrgan(
      sourcePixels.data,workW,workH,width,height,modelUrl,
      (done,total,phase)=>{
       setEnhanceTiles({done,total});
       setEnhanceProgress(Math.min(98,Math.round(done/total*100)));
       setEnhanceStage(phase==='processing'
        ?tr("جارٍ تحسين الجزء ")+Math.min(done+1,total)+tr(" من ")+total+'…'
        :tr("اكتمل تحسين ")+done+tr(" من ")+total+tr(" أجزاء"));
      },
      enhanceControl.current
     );
    }
   }else{
    result=await upscaleRgbaWithRealEsrgan(
     sourcePixels.data,workW,workH,width,height,modelUrl,
     (done,total,phase)=>{
      setEnhanceTiles({done,total});
      setEnhanceProgress(Math.min(98,Math.round(done/total*100)));
      setEnhanceStage(phase==='processing'
       ?tr("جارٍ تحسين الجزء ")+Math.min(done+1,total)+tr(" من ")+total+'…'
       :tr("اكتمل تحسين ")+done+tr(" من ")+total+tr(" أجزاء"));
     },
     enhanceControl.current
    );
   }
   if(enhanceControl.current.cancelled){const cancelled=new Error('Enhancement cancelled');cancelled.name='AbortError';throw cancelled;}
   setEnhanceProgress(98);setEnhanceStage(tr("إنهاء الألوان والشفافية وتجهيز الصورة…"));
   // Keep the previously working finalization path while isolating the new WebView responsiveness changes.
   // Preserve transparency in source logos and PNG artwork.
   alphaCanvas=document.createElement('canvas');alphaCanvas.width=width;alphaCanvas.height=height;
   const alphaCtx=alphaCanvas.getContext('2d',{willReadFrequently:true});
   if(!alphaCtx)throw new Error('Alpha canvas is unavailable');
   alphaCtx.imageSmoothingEnabled=true;alphaCtx.imageSmoothingQuality='high';
   alphaCtx.drawImage(image,0,0,width,height);
   const alpha=alphaCtx.getImageData(0,0,width,height).data;
   blendWithNaturalBase(result,alpha,width,height,enhancementLook==='natural'?0.45:1);
   if(auto)await enhancePixels(result,width,height,{auto:true,tone:enhancementLook==='strong',sharpen:enhancementLook==='strong'?0.2:0});
   outputCanvas=document.createElement('canvas');outputCanvas.width=width;outputCanvas.height=height;
   const outputCtx=outputCanvas.getContext('2d');
   if(!outputCtx)throw new Error('Output canvas is unavailable');
   outputCtx.putImageData(new ImageData(result,width,height),0,0);
   const {data}=await encodeCanvas(outputCanvas,{transparent:hasTransparentPixels(result)});
   // Asset persistence must never block the enhancement result, but a
   // failure is reported, never silent (the design itself saves whole).
   const enhancedImageId=active.id,sourceForBackup=active.src;delete preRetouchSrcRef.current[enhancedImageId];
   Promise.resolve().then(async()=>{try{await storeEnhancedAsset(enhancedImageId+'-original',sourceForBackup);await storeEnhancedAsset(enhancedImageId,data);await storeEnhancedAsset(enhancedImageId+'-pre-retouch',data);}catch(storageError){console.warn('Enhanced-image persistence unavailable; result remains in the current session',storageError);setNotice(tr("اكتمل التحسين، لكن تعذر حفظ نسخة الاستعادة الدائمة داخل التطبيق. التصميم نفسه يُحفظ كاملًا، واحفظ الصورة في الاستوديو احتياطًا."),8000);}});
   update(active.id,{
    src:data,enhancedOriginalSrc:active.src,sourceWidth:width,sourceHeight:height,upscaled:true,
    localEnhanced:true,autoEnhanced:auto,preRetouchAvailable:false,enhancementMethod:auto?(usedNativeEngine?'real-esrgan-x4-android-auto':'real-esrgan-x4-wasm-auto'):(usedNativeEngine?'real-esrgan-x4-android':'real-esrgan-x4-wasm')
   });
   setEnhanceProgress(100);setEnhanceStage(tr("اكتمل التحسين بنجاح."));
   // Honest size: the 4MP memory cap can make a large photo come out
   // smaller than its original (measured: 4000x3000 -> 2309x1732).
   // Say the real output size and the cap, never a bare "x4".
   setNotice(tr("اكتمل التحسين بالذكاء الاصطناعي Real-ESRGAN x4")+tr(" — المقاس الناتج ")+width.toLocaleString('en')+' × '+height.toLocaleString('en')+tr(" بكسل.")+(capped?tr(" خُفّض المقاس النهائي حتى لا تنفد ذاكرة الهاتف."):'')+((width<srcW||height<srcH)?tr(" النتيجة أصغر من صورتك الأصلية لأن الأصل أكبر من سقف ذاكرة آمن؛ التحسين هنا ينقّي التفاصيل ولا يكبّر المقاس."):'') ,capped?8000:4000);
  }catch(error){
   if(error?.name==='AbortError'||enhanceControl.current.cancelled){setNotice(tr("تم إيقاف التحسين بناءً على طلبك. بقيت الصورة الأصلية دون تغيير."));}
   else{console.error('Real-ESRGAN enhancement failed',error);setNotice(tr("تعذر تحسين الصورة: ")+tr(String(error?.message||error))+tr(" — لم تتغير الصورة الأصلية."));}
  }finally{
   if(inputCanvas){inputCanvas.width=0;inputCanvas.height=0;}
   if(outputCanvas){outputCanvas.width=0;outputCanvas.height=0;}
   if(alphaCanvas){alphaCanvas.width=0;alphaCanvas.height=0;}
   if(wakeLockHeld){try{await EnhancementWakeLock.release();}catch(wakeError){console.warn('Could not release Android enhancement wake lock',wakeError);}}

   setEnhanceLoading(false);setEnhancePaused(false);enhanceControl.current={paused:false,cancelled:false};
   setEnhanceStage('');
  }
 };

 const toggleEnhancePause=()=>{if(!enhanceLoading||enhanceControl.current.cancelled)return;const paused=!enhanceControl.current.paused;enhanceControl.current.paused=paused;setEnhancePaused(paused);setEnhanceStage(paused?tr("توقف التحسين مؤقتًا. اضغط «استئناف التحسين» للمتابعة من مكانه."):tr("استؤنف التحسين…"));if(Capacitor.isNativePlatform())NativeImageEnhancement.setPaused({paused}).catch(error=>console.warn('Could not pause native enhancement',error));};
 const stopEnhancement=()=>{if(!enhanceLoading||enhanceControl.current.cancelled)return;enhanceControl.current.cancelled=true;enhanceControl.current.paused=false;setEnhancePaused(false);setEnhanceStage(tr("جارٍ إيقاف التحسين…"));if(Capacitor.isNativePlatform())NativeImageEnhancement.cancel().catch(error=>console.warn('Could not cancel native enhancement',error));};
 const deleteActive=()=>{if(!active)return;if(active.locked){setNotice(tr("العنصر مقفل؛ ألغِ قفله أولاً لحذفه."));return;}commit(deleteSelectedItem(items,active.id));setSelected(null);setNotice(tr("حُذف العنصر المحدد. يمكنك التراجع بزر التراجع."));};
 const deleteWholeProject=async()=>{setDeleteProjectOpen(false);const tid=activeTemplateRef.current;setActiveTemplateId(null);resetGuardRef.current=new Set();freshBaselineRef.current=null;setItems([]);setSelected(null);setHistory([]);setFuture([]);setProjectName('');try{await clearSavedDesign();if(tid)await clearTemplateSnapshot(tid);}catch{}setNotice(tr("حُذف المشروع كاملًا وصارت اللوحة فارغة. ملفاتك المحفوظة في التنزيلات لم تُمس."),3000);};
 const undo=()=>{if(!history.length)return;setFuture(v=>[snapshot(items),...v]);setItems(clampImages(history.at(-1)));setHistory(v=>v.slice(0,-1))};
 const redo=()=>{if(!future.length)return;setHistory(v=>[...v,snapshot(items)]);setItems(clampImages(future[0]));setFuture(v=>v.slice(1))};
 useEffect(()=>{const onKey=e=>{const target=e.target;const typing=target&&(target.isContentEditable||['INPUT','TEXTAREA','SELECT'].includes(target.tagName)||target.closest?.('input,textarea,select,[contenteditable]'));if(typing||modalRef.current)return;const mod=e.ctrlKey||e.metaKey;if(mod&&e.key.toLowerCase()==='z'){e.preventDefault();e.shiftKey?redo():undo();return;}if(mod&&e.key.toLowerCase()==='y'){e.preventDefault();redo();return;}if(mod&&e.key.toLowerCase()==='s'){e.preventDefault();openSaveProject();return;}if(!active)return;if(e.key==='Delete'||e.key==='Backspace'){e.preventDefault();deleteActive();return;}if(mod&&e.key.toLowerCase()==='d'){e.preventDefault();duplicate();return;}const delta=e.shiftKey?10:1;const move={ArrowLeft:{x:-delta},ArrowRight:{x:delta},ArrowUp:{y:-delta},ArrowDown:{y:delta}}[e.key];if(move&&!active.locked){e.preventDefault();commit(items.map(x=>x.id===active.id?{...x,...(move.x!==undefined?{x:x.x+move.x}:{}),...(move.y!==undefined?{y:x.y+move.y}:{})}:x));}};window.addEventListener('keydown',onKey);return()=>window.removeEventListener('keydown',onKey);},[active,items,history,future]);
 const download=(blob,name)=>{const u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)};
 const saveToDownloads=async(blob,name)=>{const {saveBlobToDownloads}=await import('./editor/downloadSave.js');return saveBlobToDownloads({blob,name,isNative:Capacitor.isNativePlatform(),plugin:PublicDownload,fallbackDownload:download});};
 const openSaveProject=()=>{markExplicitFocus();setSaveNameDraft(projectName);setSaveNameOpen(true);};
 const exportProject=async()=>{const name=baseProjectName(saveNameDraft);const orientation=boardOrientation(print);const project=buildProjectPayload({name,orientation,items,print,background:bg,primaryColor:gold});
  // 0.7.44 audit: never save a project file the app would refuse
  // to reopen (same limits as import).
  const payload=JSON.stringify(project,null,2);
  if(items.length>500||payload.length>20*1024*1024||items.some(x=>x.type==='image'&&typeof x.src==='string'&&x.src.length>16*1024*1024)||items.some(x=>x.type==='text'&&String(x.text||'').length>10000)){setNotice(tr("المشروع أكبر مما يمكن إعادة فتحه لاحقًا؛ صغّر الصور الكبيرة أو قسّم التصميم ثم احفظ من جديد."),5000);return;}
  try{const saved=await saveToDownloads(new Blob([payload],{type:'application/json'}),projectFileName(name,orientation,print.kind));setProjectName(name);setSaveNameOpen(false);setNotice(tr("حُفظ ملف المشروع في التنزيلات باسم ")+saved.fileName+tr(". افتحه لاحقاً بزر «فتح مشروع» لمتابعة التعديل."));}catch{setNotice(tr("تعذر حفظ ملف المشروع في التنزيلات. تصميمك ما زال محفوظاً داخل التطبيق."));}};
 const importProject=f=>{if(!f)return;if(f.size>20*1024*1024){setNotice(tr("حجم ملف المشروع أكبر من 20 ميجابايت."));return;}const reader=new FileReader();reader.onload=()=>{try{const p=JSON.parse(reader.result);if(p.format!=='lawhati-project'||!Array.isArray(p.items)||p.items.length>500||!p.print||typeof p.print!=='object')throw new Error('invalid');const finite=(v,min,max)=>Number.isFinite(Number(v))&&Number(v)>=min&&Number(v)<=max;const valid=p.items.every(x=>x&&typeof x==='object'&&typeof x.id==='string'&&x.id.length>0&&x.id.length<=120&&['text','image','shape'].includes(x.type)&&finite(x.x,-100000,100000)&&finite(x.y,-100000,100000)&&finite(x.width,0.01,100000)&&finite(x.height??1,0.01,100000)&&finite(x.opacity??1,0,1)&&finite(x.rotation??0,-3600,3600)&&(x.type!=='image'||(typeof x.src==='string'&&x.src.length<=16*1024*1024&&(x.src.startsWith('data:image/')||(x.locationQr&&x.src.startsWith('https://api.qrserver.com/')))&&finite(x.sourceWidth??1,1,100000)&&finite(x.sourceHeight??1,1,100000)))&&(x.type!=='text'||(typeof x.text==='string'&&x.text.length<=10000&&finite(x.fontSize??24,1,2000)&&finite(x.strokeWidth??0,0,200)))&&(x.type!=='shape'||(['rectangle','ellipse','triangle','star','line','arrow'].includes(x.shapeKind)&&finite(x.strokeWidth??0,0,200))));const pr=p.print;const validPrint=finite(pr.width,0.1,2000)&&finite(pr.height,0.1,2000)&&finite(pr.dpi??300,30,1200)&&finite(pr.bleedMm??0,0,100)&&finite(pr.frameGrow??1,1,4)&&finite(pr.frameWidth??900,900,3600)&&typeof (pr.material??'')==='string'&&typeof (pr.finish??'')==='string';if(!valid||!validPrint||new Set(p.items.map(x=>x.id)).size!==p.items.length)throw new Error('invalid');setActiveTemplateId(null);resetGuardRef.current=new Set();setItems(clampImages(fitPanelsForPrint(removeStrayPlaceholderTexts(p.items,company).items,pr),Math.round(Math.max(300,Math.round(900*Number(pr.height||100)/Number(pr.width||300)))*Math.min(4,Math.max(1,Number(pr.frameGrow)||1))),Number(pr.frameGrow)>1?Math.min(3600,Math.max(900,Number(pr.frameWidth)||900)):900));setPrint(normalizePrintFieldSettings({...initial,...pr}));setDpiManual(!!pr.dpiManual);setBg(typeof p.background==='string'&&/^#[0-9a-f]{6}$/i.test(p.background)?p.background:'#171411');setGold(typeof p.primaryColor==='string'&&/^#[0-9a-f]{6}$/i.test(p.primaryColor)?p.primaryColor:'#e9b94f');setSelected(p.items[0]?.id||null);setHistory([]);setFuture([]);setProjectName(projectNameFromFile(p.name,f.name));setNotice(tr("تم استيراد المشروع والتحقق من عناصره وإعدادات الطباعة."));}catch{setNotice(tr("تعذر فتح الملف: تحقق من سلامة العناصر ومقاسات الطباعة وحجم الملف."));}};reader.onerror=()=>setNotice(tr("تعذر قراءة ملف المشروع."));reader.readAsText(f);};
 const exportPng=async()=>{const [{ditherCanvas,designHasGradient},{gradientDitherSpecs}]=await Promise.all([import('./editor/gradientDither.js'),import('./editor/printRender.js')]);const stage=window.__lawhatiStage;if(!stage){setNotice(tr("لا توجد لوحة للتصدير"));return}const ratio=quality==='high'?3:quality==='standard'?2:1;let transformer=null,wasVisible=false,frameRect=null,frameWasVisible=false;try{transformer=stage.findOne('Transformer');wasVisible=transformer?transformer.visible():false;if(transformer)transformer.hide();frameRect=stage.findOne('#lawhati-editor-frame');frameWasVisible=frameRect?frameRect.visible():false;if(frameRect)frameRect.hide();const checkers=stage.find('.lawhati-transparency-checker');checkers.forEach(n=>n.hide());stage.draw();const pngCanvas=stage.toCanvas({pixelRatio:ratio});
   // 0.7.37: PNG is lossless, so the analytic float gradient
   // re-render applies here too (editor-coord placement).
   if(designHasGradient(items)){const specs=gradientDitherSpecs(items,{destX:0,destY:0,scale:ratio,destWidth:canvasWidth*ratio,destHeight:canvasHeight*ratio,canvasHeight,pageWidthPx:pngCanvas.width,pageHeightPx:pngCanvas.height},{y:0,height:pngCanvas.height});ditherCanvas(pngCanvas,specs.length?{specs}:{ });}const url=pngCanvas.toDataURL('image/png');pngCanvas.width=0;pngCanvas.height=0;const blob=await(await fetch(url)).blob();const saved=await saveToDownloads(blob,(baseProjectName(projectName)||'lawhati')+' - '+(CAT_LABELS[print.kind]||print.kind)+' - '+orientationLabel(boardOrientation(print))+' - '+quality+'.png');setNotice(tr("حُفظ PNG في التنزيلات باسم ")+saved.fileName+tr(" بجودة ")+(ratio===3?tr("عالية"):ratio===2?tr("عادية"):tr("سريعة"))+tr(" للمعاينة. لا يمثل هذا ملف إنتاج بالحجم الطباعي الفعلي."))}catch{setNotice(tr("تعذر التصدير؛ جرّب جودة أقل أو صورة أصغر."))}finally{if(transformer&&wasVisible)transformer.show();if(frameRect&&frameWasVisible)frameRect.show();stage.find('.lawhati-transparency-checker').forEach(n=>n.show());stage.draw();}};
 const buildSvg=(physicalSize=false)=>{
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
  const shadowDefs='<filter id="lawhatiShadow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur in="SourceAlpha" stdDeviation="4" result="blur"/><feOffset in="blur" dx="0" dy="3" result="offset"/><feComponentTransfer><feFuncA type="linear" slope=".45"/></feComponentTransfer><feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge></filter>';
  const body=orderFrameFillBehind(items,canvasHeight).filter(x=>!x.hidden).map((x,i)=>{
   const cx=x.type==='text'?x.x:x.x+(x.width||0)/2,cy=x.type==='text'?x.y:x.y+(x.height||0)/2,rotate=x.rotation? ' transform="rotate('+Number(x.rotation)+' '+cx+' '+cy+')"':'';
   const opacity=Number.isFinite(x.opacity)?Math.max(0,Math.min(1,x.opacity)):1;
   const filter=hasShadow(x)?' filter="url(#'+svgShadowId(x,i)+')"':'';
   if(x.type==='shape'){const gid=svgGradientId(x,i),grad=hasGradient(x);const fillPaint=grad&&x.shapeKind!=='line'?'url(#'+gid+')':esc(x.fill||gold);const strokePaint=grad&&(x.shapeKind==='line'||x.shapeKind==='arrow')?'url(#'+gid+')':esc(x.stroke||'none');const sw=(x.shapeKind==='line'&&grad&&!(Number(x.strokeWidth)>0))?4:(Number(x.strokeWidth)||0);const common=' opacity="'+opacity+'" fill="'+fillPaint+'" stroke="'+strokePaint+'" stroke-width="'+sw+'"'+filter+rotate;const xx=Number(x.x),yy=Number(x.y),ww=Number(x.width),hh=Number(x.height);if(x.shapeKind==='ellipse')return '<ellipse cx="'+(xx+ww/2)+'" cy="'+(yy+hh/2)+'" rx="'+ww/2+'" ry="'+hh/2+'"'+common+'/>';if(x.shapeKind==='triangle')return '<polygon points="'+(xx+ww/2)+','+yy+' '+(xx+ww)+','+(yy+hh)+' '+xx+','+(yy+hh)+'"'+common+'/>';if(x.shapeKind==='star')return '<polygon points="'+Array.from({length:10},(_,k)=>{const a=-Math.PI/2+k*Math.PI/5,f=k%2?.45:1;return (xx+ww/2+Math.cos(a)*ww/2*f)+','+(yy+hh/2+Math.sin(a)*hh/2*f)}).join(' ')+'"'+common+'/>';if(x.shapeKind==='line'||x.shapeKind==='arrow')return '<line x1="'+xx+'" y1="'+yy+'" x2="'+(xx+ww)+'" y2="'+(yy+hh)+'"'+common+' fill="none" stroke-linecap="round"'+(x.shapeKind==='arrow'?' marker-end="url(#lawhatiArrow)"':'')+'/>';return '<rect x="'+xx+'" y="'+yy+'" width="'+ww+'" height="'+hh+'" rx="'+(Number(x.radius)||0)+'"'+common+'/>';}
   if(x.type==='text'){
    const align=x.align||'center',anchor=align==='left'?'start':align==='right'?'end':'middle',tx=align==='left'?x.x:align==='right'?x.x+x.width:x.x+(x.width||0)/2;
    const step=(x.fontSize||24)*(x.lineHeight||1.2);
    // 0.2.91: SVG text does not wrap by itself; unwrapped lines
    // ran past the frame and clipped in export. Wrap by measured
    // width like the editor canvas does.
    const lines=(()=>{const raw=String(x.text??'').split(/\r?\n/);const maxW=Math.max(10,Number(x.width)||10);let measure=null;try{const c=document.createElement('canvas').getContext('2d');c.font=(x.bold?'700 ':'400 ')+(x.fontSize||24)+'px '+(x.fontFamily||'Tahoma');measure=t=>c.measureText(t).width;}catch{measure=t=>t.length*(x.fontSize||24)*0.55;}const out=[];for(const line of raw){if(!line||measure(line)<=maxW){out.push(line);continue;}let cur='';for(const word of line.split(/\s+/)){const trial=cur?cur+' '+word:word;if(cur&&measure(trial)>maxW){out.push(cur);cur=word;}else cur=trial;}if(cur)out.push(cur);}return out.length?out:[''];})();
    const tspans=lines.map((line,j)=>'<tspan x="'+tx+'" dy="'+(j===0?0:step)+'">'+esc(line)+'</tspan>').join('');
    return '<text x="'+tx+'" y="'+(x.y+(x.fontSize||24))+'" text-anchor="'+anchor+'" font-family="'+esc(x.fontFamily||'Tahoma,Arial,sans-serif')+'" font-size="'+(x.fontSize||24)+'" font-weight="'+(x.bold?'700':'400')+'" letter-spacing="'+effectiveLetterSpacing(x)+'" opacity="'+opacity+'" fill="'+esc(x.fill||'#000000')+'"'+(x.stroke&&x.strokeWidth?' stroke="'+esc(x.stroke)+'" stroke-width="'+(Number(x.strokeWidth)||0)+'" paint-order="stroke"':'')+filter+rotate+'>'+tspans+'</text>';
   }
   // 0.2.31: export/print show exactly the part visible inside
   // the frame — the stored geometry may pass the frame after
   // expansion, and only the visible intersection is placed,
   // cropped from the content by the same fractions. The nested
   // svg is preserveAspectRatio="none" (0.2.43): when the viewBox
   // aspect equals the body (contained/cropped) that is identical
   // to meet, and when Hilal stretched the photo by a side handle
   // to fill the frame with no crop, export/print stretch exactly
   // as the editor shows instead of letterboxing the gap back.
   const vis=imageVisibleRect(x,canvasHeight,canvasWidth);
   const vrotate=x.rotation?' transform="rotate('+Number(x.rotation)+' '+(vis.x+vis.width/2)+' '+(vis.y+vis.height/2)+')"':'';
   const vb=imageExportViewBox(x,canvasHeight,canvasWidth);
   if(vb)return '<svg x="'+vis.x+'" y="'+vis.y+'" width="'+vis.width+'" height="'+vis.height+'" viewBox="'+vb+'" preserveAspectRatio="none" opacity="'+opacity+'"'+filter+vrotate+'><image href="'+esc(x.src)+'" x="0" y="0" width="'+x.sourceWidth+'" height="'+x.sourceHeight+'" preserveAspectRatio="none"/></svg>';
   return '<image href="'+esc(x.src)+'" x="'+vis.x+'" y="'+vis.y+'" width="'+vis.width+'" height="'+vis.height+'" opacity="'+opacity+'"'+filter+vrotate+' preserveAspectRatio="'+(x.coverFrame||x.frameContain?'xMidYMid meet':'none')+'"/>';
  }).join('');
  const physical=physicalSize&&Number.isFinite(Number(print.width))&&Number(print.width)>0&&Number.isFinite(Number(print.height))&&Number(print.height)>0;
  const svgWidth=physical?esc(effectiveWidthCm)+'cm':String(canvasWidth),svgHeight=physical?esc(effectiveHeightCm)+'cm':String(canvasHeight);
  const printDescription=physical?tr("<title>لوحتي - ملف تصميم للطباعة</title><desc>المقاس الفعلي: ")+esc(effectiveWidthCm)+' × '+esc(effectiveHeightCm)+tr(" سم. الخامة: ")+esc(print.material)+tr(". التشطيب: ")+esc(tr(print.finish))+tr(". الدقة المطلوبة حسب الإعداد: ")+esc(print.dpi)+tr(" DPI. الصور المضمنة تحتفظ بدقتها الأصلية والخطوط تعتمد على توفرها لدى المطبعة.</desc>"):'';
  const gradientDefs=orderFrameFillBehind(items,canvasHeight).filter(x=>!x.hidden).map((x,i)=>(x.type==='shape'?svgGradientDef(x,svgGradientId(x,i)):'')+svgShadowFilter(x,svgShadowId(x,i))).join('');
  const svg='<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="'+svgWidth+'" height="'+svgHeight+'" viewBox="0 0 '+canvasWidth+' '+canvasHeight+'">'+printDescription+'<defs>'+shadowDefs+gradientDefs+'<clipPath id="lawhatiFrameClip"><rect width="'+canvasWidth+'" height="'+canvasHeight+'"/></clipPath><marker id="lawhatiArrow" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto"><path d="M0,0 L0,6 L7,3 z" fill="'+esc(gold)+'"/></marker></defs><rect width="'+canvasWidth+'" height="'+canvasHeight+'" fill="'+esc(bg)+'"/><g clip-path="url(#lawhatiFrameClip)">'+body+'</g></svg>';
  return svg;
 };
 const exportSvg=async()=>{if(!Number.isFinite(Number(print.width))||!Number.isFinite(Number(print.height))||Number(print.width)<=0||Number(print.height)<=0){setNotice(tr("أدخل مقاس طباعة صحيحاً قبل تصدير SVG."));return;}const svg=buildSvg(true);try{const saved=await saveToDownloads(new Blob([svg],{type:'image/svg+xml'}),(baseProjectName(projectName)||'lawhati')+' - '+(CAT_LABELS[print.kind]||print.kind)+' - '+orientationLabel(boardOrientation(print))+' - '+effectiveWidthCm+'x'+effectiveHeightCm+'cm.svg');setNotice(tr("حُفظ SVG في التنزيلات باسم ")+saved.fileName+tr(" بمقاس صفحة فعلي ")+effectiveWidthCm+' × '+effectiveHeightCm+tr(" سم. العناصر المتجهية قابلة للتكبير دون فقدان، لكن الصور تبقى ضمن دقتها الأصلية والخطوط يجب توفيرها أو تحويلها لمسارات لدى المطبعة."));}catch{setNotice(tr("تعذر حفظ SVG في التنزيلات."));}};
 const exportPdf=async()=>{
  const [{ditherCanvas,designHasGradient,densifyGradientStops},{planDesignPlacement,stripDesignSlice,designContentBounds,bandStripRect,gradientDitherRects,gradientDitherSpecs},{drawSignatureStrokes}]=await Promise.all([import('./editor/gradientDither.js'),import('./editor/printRender.js'),import('./editor/signature.js')]);
  const plan=printPlan;
  if(!plan){setNotice(tr("تحقق من المقاس وهوامش القص؛ المقاس حتى 2000 سم والهامش من 0 إلى 100 مم."));return;}
  const stage=window.__lawhatiStage;
  if(!stage){setNotice(tr("لا توجد لوحة للتصدير"));return;}
  // 0.2.91: strips render from the editor stage itself, exactly
  // as the design looks (Konva text wrapping and frame clipping
  // included). The nested-SVG strip route left every strip after
  // the first empty dark on Hilal's phone and ran unwrapped text
  // past the frame edge.
  const boundsItems=items.map(x=>{if(x.type!=='text')return x;const node=stage.findOne('#'+x.id);const mw=node&&typeof node.getTextWidth==='function'?node.getTextWidth():0;return mw>0?{...x,measuredTextWidth:mw}:x;});
  const placement=planDesignPlacement({canvasWidth,canvasHeight,plan,bounds:designContentBounds(boundsItems,canvasWidth,canvasHeight,{background:bg})});
  if(!placement){setNotice(tr("تعذر تجهيز هندسة الطباعة؛ لم يتم إنشاء PDF."));return;}
  const outsideCount=items.filter(x=>!x.hidden&&x.type!=='image').filter(x=>{const h=x.type==='text'?String(x.text||'').split(/\r?\n/).length*(Number(x.fontSize)||24)*(Number(x.lineHeight)||1.2):Number(x.height)||0;return Number(x.x)<0||Number(x.y)<0||Number(x.x)+(Number(x.width)||0)>canvasWidth||Number(x.y)+h>canvasHeight;}).length;
  const stripPlan=planPrintStrips(plan);
  const stripCacheKey=printStripCacheKey({items,canvasWidth,canvasHeight,background:bg,primaryColor:gold,print,orientation:boardOrientation(print),plan,placement});
  const cachedStrips=printStripCache.get(stripCacheKey);
  let stageLabel=tr("رسم التصميم");
  let transformer=null,wasVisible=false,frameRect=null,frameWasVisible=false;
  const signatureItems=items.filter(x=>x.signature&&x.strokes?.length&&!x.hidden);
  const signatureNodes=signatureItems.map(x=>stage.findOne('#'+x.id)).filter(Boolean);
  try{
   transformer=stage.findOne('Transformer');wasVisible=transformer?transformer.visible():false;if(transformer)transformer.hide();
   frameRect=stage.findOne('#lawhati-editor-frame');frameWasVisible=frameRect?frameRect.visible():false;if(frameRect)frameRect.hide();
   stage.find('.lawhati-transparency-checker').forEach(n=>n.hide());
   // 0.5.7: signature ink is drawn as strokes on each strip at
   // page resolution, not resampled from its PNG (blurry in PDF).
   signatureNodes.forEach(n=>n.hide());
   stage.draw();
   const stageScale=stage.scaleX()||1;
   const strips=cachedStrips||[];
   for(let i=0;!cachedStrips&&i<stripPlan.length;i++){
    const strip=stripPlan[i];
    stageLabel=tr("رسم شريط ")+(i+1)+'/'+stripPlan.length;
    setNotice(tr("جارٍ تجهيز ملف PDF للطباعة بالمقاس الفعلي… ")+stageLabel,0);
    const canvas=document.createElement('canvas');canvas.width=plan.pixelWidth;canvas.height=strip.height;
    const ctx=canvas.getContext('2d');if(!ctx)throw new Error('canvas-context');
    ctx.fillStyle=bg;ctx.fillRect(0,0,canvas.width,canvas.height);
    const slice=stripDesignSlice(placement,strip);
    if(slice){
     const sliceCanvas=stage.toCanvas({x:(slice.srcX||0)*stageScale,y:slice.srcY*stageScale,width:Math.max(1,(slice.srcWidth||canvasWidth)*stageScale),height:Math.max(1,slice.srcHeight*stageScale),pixelRatio:placement.scale/stageScale});
     // 0.7.18, Hilal «اين اختفت الكتابه» / «ولكنها كانت ظاهره
     // في المحرر»: the transparent band extension is painted
     // BEFORE the design slice, never over it — texts above the
     // band always in PDF, exactly as in the editor. The slice
     // (band behind texts inside the board) covers the middle;
     // the extension remains only outside the board edges.
     for(const panel of items.filter(x=>!x.hidden&&x.type==='shape'&&/-panel$/.test(x.id))){const br=bandStripRect(placement,panel,strip);if(!br)continue;ctx.save();ctx.globalAlpha=br.opacity;const stops=Array.isArray(br.gradientStops)?densifyGradientStops(br.gradientStops):null;if(stops&&stops.length>=4){const g=br.gradientDirection==='vertical'?ctx.createLinearGradient(0,br.gradientY0??br.y,0,br.gradientY1??(br.y+br.height)):br.gradientDirection==='diagonal'?ctx.createLinearGradient(br.gradientX0??0,br.gradientY0??br.y,br.gradientX1??br.width,br.gradientY1??(br.y+br.height)):ctx.createLinearGradient(br.gradientX0??0,0,br.gradientX1??br.width,0);for(let i=0;i+1<stops.length;i+=2)g.addColorStop(Math.min(1,Math.max(0,Number(stops[i])||0)),stops[i+1]);ctx.fillStyle=g;}else ctx.fillStyle=br.fill;ctx.fillRect(br.x,br.y,br.width,br.height);ctx.restore();}
     ctx.drawImage(sliceCanvas,slice.destX,slice.destY,slice.destWidth,slice.destHeight);
     sliceCanvas.width=0;sliceCanvas.height=0;
     signatureItems.forEach(x=>drawSignatureStrokes(ctx,x,placement,strip.y));
    }
    // 0.7.35, Hilal «ما زالت خطوط في اللون»: dither gradient
    // areas before encoding so banding lines break up in the
    // saved PDF, all fields/templates/orientations. 0.7.37
    // «استعملي كل الحلول مره واحده»: analytic float re-render
    // of gradient pixels, lossless strips for gradient designs
    // up to 10MP, JPEG q99 above that (q97 solid designs).
    const gradSpecs=gradientDitherSpecs(items,placement,strip);
    ditherCanvas(canvas,{rects:gradientDitherRects(items,placement,strip),specs:gradSpecs,offsetY:strip.y});
    stageLabel=tr("ترميز شريط ")+(i+1)+'/'+stripPlan.length;
    const hasGrad=designHasGradient(items);
    let flateBytes=null;
    if(hasGrad&&plan.pixelWidth*plan.pixelHeight<=PRINT_LOSSLESS_MAX_PIXELS)flateBytes=await encodeFlateStrip(canvas);
    if(flateBytes?.length){strips.push({flateBytes,y:strip.y,height:strip.height});}
    else{
     const jpeg=await new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error('jpeg-encode')),'image/jpeg',hasGrad?0.99:0.97));
     strips.push({jpegBytes:new Uint8Array(await jpeg.arrayBuffer()),y:strip.y,height:strip.height});
    }
    canvas.width=0;canvas.height=0;
    await new Promise(r=>setTimeout(r,0));
   }
   if(!cachedStrips)printStripCache.set(stripCacheKey,strips);
   stageLabel=tr("تجميع ملف PDF");
   setNotice(tr("جارٍ تجهيز ملف PDF للطباعة بالمقاس الفعلي… ")+stageLabel,0);
   const pdfParts=buildPrintPdfParts({strips,plan,title:(projectName||'lawhati-project')+' - '+fmtCm(plan.trimWidthCm)+'x'+fmtCm(plan.trimHeightCm)+'cm'});strips.length=0;
   stageLabel=tr("حفظ الملف في التنزيلات");
   setNotice(tr("جارٍ تجهيز ملف PDF للطباعة بالمقاس الفعلي… ")+stageLabel,0);
   const saved=await saveToDownloads(new Blob(pdfParts,{type:'application/pdf'}),printPdfFileName(projectName,boardOrientation(print),print.kind));
   setNotice(tr("حُفظ PDF للطباعة في التنزيلات باسم ")+saved.fileName+tr(" — صفحة ")+fmtCm(plan.pageWidthCm)+' × '+fmtCm(plan.pageHeightCm)+tr(" سم (قص ")+fmtCm(plan.trimWidthCm)+' × '+fmtCm(plan.trimHeightCm)+tr(" سم + هامش ")+plan.bleedMm+tr(" مم)، ")+plan.pixelWidth.toLocaleString('en')+' × '+plan.pixelHeight.toLocaleString('en')+tr(" بكسل بدقة فعلية ")+plan.effectiveDpi+' DPI'+(plan.capped?tr(" بسقف ذاكرة آمن للمقاسات الكبيرة."):'.')+tr(" الخلفية تمتد إلى الهامش؛ النصوص والأشكال لا تُمدد تلقائياً، فافحص حدود القص مع المطبعة.")+(outsideCount?(' '+outsideCount+tr(" عنصر خارج حدود لوحة التصميم وقد يظهر مقصوصاً.")):''),0);
  }catch(e){setNotice(tr("تعذر إنشاء ملف PDF عند مرحلة ")+stageLabel+tr(" (")+String(e?.message||e)+tr("). تصميمك ما زال محفوظاً داخل التطبيق."),0);}
  finally{
   if(transformer&&wasVisible)transformer.show();
   if(frameRect&&frameWasVisible)frameRect.show();
   signatureNodes.forEach(n=>n.show());
   stage.find('.lawhati-transparency-checker').forEach(n=>n.show());
   stage.draw();
  }
 };
 const choose=c=>{if(!c)return;const next=switchPrintField(print,c);if(!next.dpiManual)next.dpi=recommendedDpi({widthCm:printSize.widthCm,heightCm:printSize.heightCm}).dpi;setDpiManual(!!next.dpiManual);setPrint(syncCurrentFieldSettings(next));setNotice(tr("تبديل المجال يطبّق إعدادات هذا المجال المحفوظة (الخامة والتشطيب والدقة وهوامش القص)، ولا يغيّر مقاس تصميمك أو نصوصك. عدّل العرض تدريجيًا بالمنزلق أو زري + و−."));};
 const activeField=CATS.find(c=>c.id===print.kind)||CATS[0];
 const widthRange=graduatedWidthRange(activeField,printSize.widthCm);
 const graduatedWidthControl=<div><label>{tr("عرض الطباعة (سم):")} {fmtCm(printSize.widthCm)} × {fmtCm(printSize.heightCm)} {tr("سم")}</label><div style={{display:'flex',alignItems:'center',gap:8}}><button type="button" className="secondary" aria-label={tr("تصغير عرض الطباعة")} disabled={printSize.widthCm<=widthRange.min} onClick={()=>editPrintWidth(String(stepPrintWidth(activeField,printSize.widthCm,-1)))} style={{minWidth:44,minHeight:44,fontSize:20,lineHeight:1}}>−</button><input type="range" min={widthRange.min} max={widthRange.max} step={widthRange.step} value={printSize.widthCm} onChange={e=>editPrintWidth(String(clampPrintWidth(activeField,+e.target.value,printSize.widthCm)))} style={{flex:1}}/><button type="button" className="secondary" aria-label={tr("تكبير عرض الطباعة")} disabled={printSize.widthCm>=widthRange.max} onClick={()=>editPrintWidth(String(stepPrintWidth(activeField,printSize.widthCm,1)))} style={{minWidth:44,minHeight:44,fontSize:20,lineHeight:1}}>+</button></div><small className="muted tiny">{tr("المقاس الموصى به لهذا المجال:")} {activeField.w} × {activeField.h} {tr("سم، وحجم خط موصى به بين")} {activeField.textMin} {tr("و")} {activeField.textMax}. {tr("الارتفاع يتبع نسبة اللوحة تلقائيًا، فلا يُمدّ التصميم.")}</small></div>;
 const changeBoardOrientation=target=>{const r=switchBoardOrientation(print,items,target);if(!r)return;commit(r.items,r.canvasHeight,undefined,r.canvasWidth);const ratioW=r.print.width/(print.width||r.print.width),ratioH=r.print.height/(print.height||r.print.height);setPrint({...r.print,printSizeW:Math.round((print.printSizeW||print.width)*ratioW*100)/100,printSizeH:Math.round((print.printSizeH||print.height)*ratioH*100)/100});setNotice(target==='vertical'?tr("صارت اللوحة عمودية: ")+r.print.width+' × '+r.print.height+tr(" سم."):tr("صارت اللوحة أفقية: ")+r.print.width+' × '+r.print.height+tr(" سم."));};
 const resetCurrentField=()=>{const fitted=fitPrintSizeToFrame({widthCm:activeField.w,frameWidth:boardRatioWidth,frameHeight:boardRatioHeight})||{widthCm:activeField.w,heightCm:activeField.h};setDpiManual(false);setPrint(p=>resetFieldDefaults(p,recommendedDpi({widthCm:fitted.widthCm,heightCm:fitted.heightCm}).dpi,fitted));setSizeText({w:String(fitted.widthCm),h:String(fitted.heightCm)});setNotice(tr("أعيد ضبط إعدادات هذا المجال وحده ومقاس طباعته الموصى به؛ التصميم ونصوصه وإعدادات المجالات الأخرى كما هي."));};
 const resetElement=()=>{if(!active)return;if(active.locked){setNotice(tr("العنصر مقفل؛ ألغِ قفله أولاً لتعديل خصائصه."),4000);return;}const plan=elementResetPlan(active,`${canvasWidth}x${canvasHeight}`);if(!plan.changed){setNotice(tr("العنصر على الضبط الافتراضي أصلًا: موضعه ومقاسه الطبيعيان والدوران صفر والشفافية كاملة وبلا ظل وحدوده كما كانت أصلاً."),4000);return;}update(active.id,plan.patch);setNotice(tr("أعيد ضبط العنصر المحدد وحده إلى أصله: موضعه ومقاسه الطبيعيان والدوران صفر والظل والحدود كما كانت أصلاً؛ محتواه والعناصر الأخرى كما هي."),4000);};
 useEffect(()=>{const cleaned=removeStrayPlaceholderTexts(itemsRef.current,company);if(cleaned.removed>0)setItems(clampImages(cleaned.items));},[company.address,company.website]);
 const resetText=async()=>{if(active?.type!=='text')return;
 // 0.3.7: reset shows template words now, but the last written
 // version stays in this template's memory and returns when Hilal
 // leaves/returns or reopens the app.
 if(activeTemplateRef.current){
  const guard=new Set(resetGuardRef.current);guard.add(active.id);
  const existing=await loadTemplateSnapshot(activeTemplateRef.current).catch(()=>null);
  const writtenItems=existing?mergedWrittenItems(itemsRef.current,resetGuardRef.current,existing.items):itemsRef.current;
  await saveTemplateMemoryNow(activeTemplateRef.current,{...templateStateNow(),items:writtenItems,writtenItems:true},guard);
  resetGuardRef.current=guard;
 }const r=resetSelectedText(active,{primaryColor:gold,company,boardHeight:canvasHeight,boardWidth:canvasWidth});if(r.action==='remove'){const cleaned=removeStrayPlaceholderTexts(items,company);commit(cleaned.items);setSelected(cleaned.items.find(x=>x.type==='text')?.id||cleaned.items[0]?.id||null);setNotice(tr("أُزيل عنصر «نص جديد» الشارد؛ سطر الشركة نظيف الآن."),3000);return;}if(r.action!=='reset'&&r.action!=='already')return;const cleaned=removeStrayPlaceholderTexts(items,company);commit(cleaned.items.map(x=>x.id===active.id?{...x,...r.patch}:x));
// 0.3.4: even an 'already' reset applies its patch, so a leftover
// node scale is cleared in the editor; and the other orientation's
// snapshot learns the reset size, so switching back cannot revive
// the old giant font by itself.
setPrint(p=>{const st=p.orientationStates;if(!st)return p;const next={};for(const k of Object.keys(st)){const snap=st[k];next[k]=snap?.geom?.[active.id]?{...snap,geom:{...snap.geom,[active.id]:{...snap.geom[active.id],fontSize:r.patch.fontSize,width:r.patch.width,x:r.patch.x,y:r.patch.y}}}:snap;}return{...p,orientationStates:next};});
setNotice(r.action==='already'?tr("هذا النص بكلمات القالب الأصلية وفي حجمه وموضعه الأصليين. آخر تعديل مكتوب لهذا القالب محفوظ ويرجع عند الرجوع إليه أو إعادة فتح التطبيق."):tr("أُعيد ضبط هذا النص: رجعت كلمات القالب الأصلية الآن، وآخر تعديل كتبته محفوظ لهذا القالب ويرجع عند الرجوع إليه أو إعادة فتح التطبيق."),4000);};
 const resetShape=()=>{if(active?.type!=='shape')return;if(active.locked){setNotice(tr("الشكل مقفل؛ ألغِ قفله أولاً لإعادة ضبط خصائصه."),4000);return;}const plan=shapeResetPlan(active,gold,`${canvasWidth}x${canvasHeight}`);if(!plan.changed){setNotice(tr("خصائص هذا الشكل على الضبط الافتراضي أصلًا؛ لم يتغير شيء."),4000);return;}update(active.id,plan.patch);setNotice(tr("أعيد ضبط هذا الشكل وحده إلى أصله: موضعه ومقاسه الطبيعيان والتعبئة والحدود والشفافية والظل."),4000);};
 const setColorBaseline=b=>{setColorBaselineState(b);safeSet('lawhati-color-baseline',JSON.stringify(b));};
 const resetDesignColors=()=>{const base=resetDesignColorValues(colorBaseline);changeBackground(base.background);setGold(base.primary);setNotice(tr("أعيد ضبط ألوان التصميم وحدها إلى الأصلية؛ العناصر كما هي."));};
 const resetLayersSection=()=>{commit(resetLayers(items));setNotice(tr("أعيد ضبط الطبقات: الكل ظاهر وغير مقفل، وترتيبها كما هو."));};
 const resetCompanySection=()=>{setCompany(resetCompany());setNotice(tr("أعيد ضبط بيانات الشركة وحدها إلى فارغة؛ التصميم كما هو."));};
 // 0.4.4 (Hilal proposal): «إعادة تعبئة بيانات القوالب» beside
 // company-data reset refills last filled company data+logo into
 // the current paper template design, visibly.
 const refillCompanyData=()=>{
  const hasData=['name','address','phone','email','website'].some(k=>String(company[k]||'').trim())||!!company.logo;
  if(!hasData){setNotice(tr("بيانات الشركة فارغة؛ املأها أولاً ثم اضغط إعادة تعبئة بيانات القوالب."),4000);return;}
  const tid=activeTemplateRef.current||inferTemplateIdFromItems(itemsRef.current,PAPER_TEMPLATES,TEMPLATE_VARIANTS,FIELD_TEMPLATES);
  const t=[...PAPER_TEMPLATES,...FIELD_TEMPLATES.filter(x=>x.field==='paper'),...TEMPLATE_VARIANTS].find(x=>x.id===tid);
  if(!t){setNotice(tr("افتح قالبًا أولاً، ثم اضغط إعادة تعبئة بيانات القوالب."),4000);return;}
  freshBaselineRef.current=null;
  commit(applyCompanyDataAll(t,copy(itemsRef.current),company,{force:true}));
  setNotice(tr("أُعيدت تعبئة بيانات الشركة والشعار في قالب ")+t.name+tr("."),4000);
 };
 const resetLocationSection=()=>{setCompany(c=>resetLocation(c));setNotice(tr("أعيد ضبط بيانات الموقع وحدها إلى فارغة؛ باقي بيانات الشركة والتصميم كما هي."));};
 const resetEnhanceSection=()=>{setUpscaleFactor(ENHANCE_DEFAULTS.factor);setEnhancementLook(ENHANCE_DEFAULTS.look);setNotice(tr("أعيد ضبط إعدادات التحسين وحدها إلى الأصلية؛ الصورة كما هي."));};
 // 0.7.6, Hilal: «وضع اختيار المحرر عمودي وافقي فوق المحرر
 // مباشره انقليه من الاسفل» — the portrait/landscape selector
 // sits directly above the editor canvas; only the field reset
 // stays below in print settings.
 const boardOrientationSelector=<div className="board-orientation-bar" data-lawhati-board-orientation><label>{tr("اتجاه اللوحة")}</label><div className="shape-list"><button type="button" aria-pressed={boardOrientation(print)==='horizontal'} onClick={()=>changeBoardOrientation('horizontal')}>{tr("أفقي")}</button><button type="button" aria-pressed={boardOrientation(print)==='vertical'} onClick={()=>changeBoardOrientation('vertical')}>{tr("عمودي")}</button></div></div>;
 const resetFieldButtons=<div><div className="shape-list"><button type="button" onClick={resetCurrentField}>{tr("إعادة الضبط الافتراضي لهذا المجال")}</button></div><small className="muted tiny">{tr("إعادة الضبط تعيد خامة هذا المجال وتشطيبه ودقته وهوامش قصه وتعليماته ومقاس طباعته الموصى به إلى ما يناسبه، ولا تغيّر التصميم أو نصوصه أو إعدادات المجالات الأخرى.")}</small></div>;
 const tools=[['templates',Store,tr("القوالب")],['text',Type,tr("النصوص")],['images',ImagePlus,tr("الصور")],['shapes',Shapes,tr("الأشكال")],['layers',Layers,tr("الطبقات")],['style',Palette,tr("الألوان")],['signature',PenLine,tr("التوقيع")]];
 return <div className="app-shell"><header className="topbar"><div className="brand"><div className="brand-mark">{tr("ل")}</div><div><b>{tr("لوحتي")}</b><small>{tr("استوديو التصميم والطباعة")}</small></div></div><div className="top-actions"><span className="save-state"><Check size={14}/> {tr("حفظ تلقائي على الجهاز")}</span><button type="button" className="lang-btn" aria-label={tr("اللغة")} onClick={()=>{setLang(getLang()==='en'?'ar':'en');if(designReadyRef.current)saveDesignNow(itemsRef.current);setTimeout(()=>location.reload(),350);}}>{getLang()==='en'?'العربية':'English'}</button><button className="primary" onClick={openPrintModal}><Printer size={17}/> {tr("تجهيز للطباعة")}</button></div></header>
 <main className="workspace"><aside className="rail">{tools.map(([id,I,label])=><button key={id} className={tool===id?'selected':''} onClick={()=>setTool(id)}><I/><span>{label}</span></button>)}<button className={tool==='location'?'selected':''} onClick={()=>setTool('location')}><MapPin/><span>{tr("الموقع")}</span></button></aside>
 <section className="editor-area"><div className="editor-heading"><div><span className="eyebrow">{tr("محرر التصميم")}</span><h1>{tr("صمّم لافتتك بحرية")}</h1><div className="muted tiny">{tr("المشروع:")} {projectName||'lawhati-project'} - {tr(orientationLabel(boardOrientation(print)))}</div><div className="template-name" data-lawhati-template-name>{tr("القالب الحالي:")} <b>{resolveTemplateDisplay({activeTemplateId,items,paperTemplates:PAPER_TEMPLATES,activityVariants:TEMPLATE_VARIANTS,fieldTemplates:FIELD_TEMPLATES,inferTemplateId:inferTemplateIdFromItems}).name}</b></div></div><div className="history"><span className="muted tiny">{tr("حدد العنصر ثم اضغط «حذف العنصر» · Ctrl+D تكرار · الأسهم تحريك")}</span><button onClick={undo} disabled={!history.length}><Undo2/></button><button onClick={redo} disabled={!future.length}><Redo2/></button>{active&&<button type="button" className="delete-element-btn" onClick={deleteActive}><Trash2 size={15}/> {tr("حذف العنصر")}</button>}<button onClick={openSaveProject}><Save/> {tr("حفظ المشروع")}</button><button onClick={()=>projectFile.current?.click()}><Copy/> {tr("فتح مشروع")}</button><button type="button" className="delete-project-btn" data-lawhati-delete-project onClick={()=>setDeleteProjectOpen(true)}><Trash2 size={15}/> {tr("حذف المشروع")}</button><input ref={projectFile} hidden type="file" accept="application/json,.json" onChange={e=>{importProject(e.target.files?.[0]);e.target.value=''}}/><button onClick={exportPng}><Download/> PNG</button><button onClick={exportSvg}><Download/> SVG</button><button onClick={exportPdf}><Printer/> {tr("PDF للطباعة")}</button></div></div>
 <div className="quality-bar"><label>{tr("جودة تصدير المعاينة")}</label><select value={quality} onChange={e=>setQuality(e.target.value)}><option value="quick">{tr("سريعة · 1×")}</option><option value="standard">{tr("عادية · 2×")}</option><option value="high">{tr("عالية · 3×")}</option></select><small>{tr("كلما زادت الجودة زاد حجم الملف واستهلاك الذاكرة.")}</small><button type="button" className="text-btn" onClick={()=>{const r=resetExportQuality(quality);setQuality(r.quality);safeSet('lawhati-quality',r.quality);setNotice(r.changed?tr("أعيد ضبط جودة تصدير المعاينة وحدها إلى العادية 2×."):tr("جودة تصدير المعاينة على الافتراضي أصلًا: العادية 2×."),4000);}}>{tr("إعادة الضبط الافتراضي للجودة")}</button></div>{boardOrientationSelector}<div className="canvas-stage"><DesignCanvas items={items} onCommit={commit} selected={selected} setSelected={setSelected} background={bg} canvasHeight={canvasHeight} baseCanvasHeight={baseCanvasHeight} canvasWidth={canvasWidth} frameGrow={frameGrow} onFrameGrow={onFrameGrow}/><div className="canvas-caption"><span>{tr("حدد العنصر واسحبه، واستخدم مقابض التحويل لتغيير الحجم والتدوير")}</span>{active&&resolveTextEditTarget(items,active.id)&&<button type="button" className="text-btn" data-lawhati-edit-text onClick={()=>openTextEditor(active.id)}>{tr("تحرير النص المحدد")}</button>}<span>{Math.round(effectiveWidthCm*10)/10} × {Math.round(effectiveHeightCm*10)/10} {tr("سم")}</span></div></div>
 <div className="quick-bar"><button onClick={openSaveProject}><Save/> {tr("حفظ المشروع")}</button><button onClick={()=>projectFile.current?.click()}><Copy/> {tr("فتح مشروع محفوظ")}</button><button type="button" className="delete-project-btn" data-lawhati-delete-project onClick={()=>setDeleteProjectOpen(true)}><Trash2 size={15}/> {tr("حذف المشروع")}</button><button onClick={addText}><Type/> {tr("إضافة نص")}</button><button onClick={()=>file.current?.click()}><ImagePlus/> {tr("رفع صورة أو شعار")}</button><button onClick={openPrintModal}><Ruler/> {tr("إعداد الطباعة")}</button><input ref={file} hidden type="file" accept="image/*" onChange={e=>{addImage(e.target.files?.[0]);e.target.value=''}}/></div></section>
 <aside className="properties"><div className="panel-title"><div><span className="eyebrow">{tr("لوحة التحكم")}</span><h2>{tr("خصائص التصميم")}</h2></div><Sparkles className="spark"/></div>
 <section className="property-section"><h3>{tr("مجالات الطباعة")}</h3><div className="category-grid">{CATS.map(c=><button key={c.id} className={print.kind===c.id?'category active':'category'} onClick={()=>choose(c)}><c.icon size={17}/>{c.label}</button>)}</div><p className="muted tiny">{tr("لكل مجال إعداداته المناسبة المحفوظة: تبديل المجال يطبّق خامة ذلك المجال وتشطيبه ودقته وهوامش قصه، ولا يغيّر مقاس تصميمك أو نصوصك فجأة.")}</p>{graduatedWidthControl}</section>
 {tool==='templates'&&<section className="property-section"><h3>{tr("بيانات الشركة")}</h3><p className="muted tiny">{tr("احفظ بيانات نشاطك مرة واحدة؛ ستُدرج تلقائياً في القوالب الورقية المناسبة عند تطبيقها. يمكنك تعديلها لاحقاً.")}</p><label>{tr("شعار الشركة")}</label><input type="file" accept="image/png,image/jpeg,image/webp" onChange={handleCompanyLogo}/>{company.logo&&<div className="company-logo-preview"><img src={company.logo} alt={tr("شعار الشركة المحفوظ")} /><button type="button" className="text-btn" onClick={()=>setCompany(c=>({...c,logo:"",logoWidth:0,logoHeight:0}))}>{tr("إزالة الشعار")}</button></div>}<small className="muted tiny">{tr("يُضاف الشعار وبيانات الشركة تلقائياً إلى كل القوالب الورقية عند فتحها. PNG الشفاف مناسب للشعارات.")}</small><label>{tr("اسم الشركة أو العلامة")}</label><input value={company.name} onChange={e=>setCompany(c=>({...c,name:e.target.value}))} placeholder={tr("مثال: مؤسسة النور")}/><label>{tr("العنوان")}</label><input value={company.address} onChange={e=>setCompany(c=>({...c,address:e.target.value}))} placeholder={tr("المدينة · العنوان")}/><label>{tr("رقم الهاتف")}</label><input value={company.phone} onChange={e=>setCompany(c=>({...c,phone:e.target.value}))} placeholder="+968"/><label>{tr("البريد الإلكتروني")}</label><input type="email" value={company.email} onChange={e=>setCompany(c=>({...c,email:e.target.value}))} placeholder="name@example.com"/><label>{tr("الموقع الإلكتروني")}</label><input value={company.website} onChange={e=>setCompany(c=>({...c,website:e.target.value}))} placeholder="www.example.com"/><small className="muted tiny">{tr("تُحفظ البيانات محلياً على هذا الجهاز، ولا تُرسل إلى خادم.")}</small><div className="company-data-actions"><button type="button" className="secondary" onClick={resetCompanySection}>{tr("إعادة الضبط الافتراضي لبيانات الشركة")}</button><button type="button" className="secondary company-refill-btn" data-lawhati-company-refill onClick={refillCompanyData}>{tr("إعادة تعبئة بيانات القوالب")}</button></div><small className="muted tiny">{tr("يعيد هذه البيانات وحدها فارغة كما كانت، ولا يغيّر التصميم.")}</small></section>}
 {tool==='templates'&&<section className="property-section"><h3>{tr("قوالب مجالات الطباعة · 20 قالباً")}</h3><p className="muted tiny">{tr("لكل مجال طباعة قوالبه الخاصة: أحدث موضات عصرية وأشياء قديمة كلاسيكية. اختر المجال ثم القالب، فيُضبط مجال الطباعة ومقاسه تلقائياً.")}</p><div className="template-field-tabs" data-lawhati-field-template-tabs>{CATS.map(c=><button key={c.id} type="button" className={fieldTemplateField===c.id?'secondary selected':'secondary'} data-lawhati-field-template-field={c.id} onClick={()=>setFieldTemplateField(c.id)}>{c.label}</button>)}</div>{['modern','classic'].map(style=><div key={style}><h4>{style==='modern'?tr("أحدث موضة"):tr("كلاسيكي قديم")}</h4><div className="template-grid">{fieldTemplatesFor(fieldTemplateField).filter(t=>t.style===style).map(t=><div className="template-card-wrap" key={t.id}><button type="button" className="template-card" data-lawhati-field-template={t.id} onClick={()=>applyFieldTemplate(t)}><span className="template-preview" style={{background:t.bg,borderColor:t.gold}}><em className="template-top-band" style={{background:`linear-gradient(90deg,${t.accent},${t.gold})`}}/><b style={{color:t.gold}}>{t.title}</b><small>{t.sub}</small><i style={{background:t.accent}}/></span><strong>{t.name}</strong><small>{t.tag}</small></button><button type="button" className="template-fresh-btn" data-lawhati-template-fresh onClick={()=>setFreshTemplateTarget(t)}>{tr("فتح من جديد")}</button></div>)}</div></div>)}</section>}
 {tool==='templates'&&<section className="property-section"><h3>{tr("قوالب المطبوعات · 5 قوالب")}</h3><p className="muted tiny">{tr("كل قالب يحفظ آخر تعديل كتبته فيه تلقائيًا؛ عند الرجوع إليه أو إعادة فتح التطبيق يظهر آخر تعديلك، حتى لو أعدت ضبط نص فيه.")}</p>{activeTemplateId&&<button type="button" className="secondary full" data-lawhati-template-restart onClick={restartCurrentTemplate}>{tr("بدء القالب الحالي من جديد")}</button>}<p className="muted tiny">{tr("قوالب أولية قابلة للتعديل. اختر القالب لتعيين مقاس الطباعة تلقائياً، ثم عدّل النصوص والألوان والعناصر.")}</p><div className="template-grid">{PAPER_TEMPLATES.map(t=><div className="template-card-wrap" key={t.id}><button type="button" className="template-card" onClick={()=>applyPaperTemplate(t)}><span className="template-preview" style={{background:t.bg,borderColor:t.gold}}><em className="template-top-band" style={{background:t.gold}}/><b style={{color:t.gold}}>{t.name}</b><small>{t.tag}</small><i style={{background:t.gold}}/></span><strong>{t.name}</strong><small>{t.tag}</small></button><button type="button" className="template-fresh-btn" data-lawhati-template-fresh onClick={()=>setFreshTemplateTarget(t)}>{tr("فتح من جديد")}</button></div>)}</div></section>}
 {tool==='templates'&&<section className="property-section"><h3>{tr("مكتبة القوالب · 39 تصميماً")}</h3><p className="muted tiny">{tr("كل قالب يحفظ آخر تعديل كتبته فيه تلقائيًا؛ عند الرجوع إليه أو إعادة فتح التطبيق يظهر آخر تعديلك، حتى لو أعدت ضبط نص فيه.")}</p><p className="muted tiny">{tr("ثلاثة أساليب لكل نشاط: كلاسيكي، فاتح وأنيق، وعصري وجريء. اختر التصميم ثم عدّل النصوص والألوان وأضف شعارك وصورك.")}</p><label htmlFor="template-search">{tr("ابحث عن نشاط أو أسلوب تصميم")}</label><input id="template-search" type="search" value={templateSearch} onChange={e=>setTemplateSearch(e.target.value)} placeholder={tr("مثال: مطعم، عطور، فاتح، عصري...")} />{templateSearch&&<button type="button" className="text-btn" onClick={()=>setTemplateSearch('')}>{tr("إعادة الضبط الافتراضي لبحث القوالب")}</button>}<p className="muted tiny">{tr("عرض")} {filteredTemplates.length} {tr("من")} {TEMPLATE_VARIANTS.length} {tr("تصميماً")}</p><div className="template-grid">{filteredTemplates.map(t=><div className="template-card-wrap" key={t.id}><button type="button" className="template-card" onClick={()=>applyTemplate(t)}><span className="template-preview" style={{background:t.bg,borderColor:t.gold}}><em className="template-top-band" style={{background:t.gold}}/><b style={{color:t.gold}}>{t.title}</b><small>{t.sub}</small><i style={{background:t.gold}}/></span><strong>{t.name}</strong><small>{t.tag}</small></button><button type="button" className="template-fresh-btn" data-lawhati-template-fresh onClick={()=>setFreshTemplateTarget(t)}>{tr("فتح من جديد")}</button></div>)}</div>{filteredTemplates.length===0&&<p className="muted tiny">{tr("لا توجد نتائج مطابقة. جرّب كلمة أخرى.")}</p>}</section>}
 {tool==='location'&&<section className="property-section"><h3>{tr("الموقع والخرائط")}</h3><p className="muted tiny">{tr("ميزة اختيارية لإضافة موقع نشاطك إلى التصميم. لا نطلب صلاحية GPS؛ أدخل البيانات يدوياً.")}</p><label>{tr("عنوان النشاط")}</label><input value={company.address||''} onChange={e=>setCompany(c=>({...c,address:e.target.value}))} placeholder={tr("المدينة · الشارع · المنطقة")}/><label>{tr("رابط خرائط Google أو رابط الموقع")}</label><input value={company.locationUrl||''} onChange={e=>setCompany(c=>({...c,locationUrl:e.target.value}))} placeholder="https://maps.app.goo.gl/..."/><div className="two-fields"><div><label>{tr("خط العرض")}</label><input inputMode="decimal" value={company.latitude||''} onChange={e=>setCompany(c=>({...c,latitude:e.target.value}))} placeholder="23.2250"/></div><div><label>{tr("خط الطول")}</label><input inputMode="decimal" value={company.longitude||''} onChange={e=>setCompany(c=>({...c,longitude:e.target.value}))} placeholder="57.4000"/></div></div><small className="muted tiny">{tr("يمكنك نسخ الإحداثيات من تطبيق الخرائط. لا يتم تحديد موقعك تلقائياً أو إرساله.")}</small><button type="button" className="print-cta" style={{marginTop:12}} onClick={()=>{const u=locationLink();if(u)window.open(u,'_blank','noopener,noreferrer');else setNotice(tr("أدخل العنوان أو الرابط أو الإحداثيات أولاً."))}}><ExternalLink/> {tr("فتح الموقع على الخريطة")}</button><button type="button" className="primary full" style={{marginTop:9}} onClick={addLocationQr}><MapPin/> {tr("إنشاء QR وإضافته للتصميم")}</button><small className="muted tiny">{tr("يُضاف QR كصورة مستقلة قابلة للتحريك وتغيير الحجم. يتطلب تحميل الرمز اتصالاً بالإنترنت.")}</small><button type="button" className="secondary full" style={{marginTop:10}} onClick={resetLocationSection}>{tr("إعادة الضبط الافتراضي للموقع")}</button><small className="muted tiny">{tr("يعيد العنوان والرابط والإحداثيات وحدها فارغة، ولا يغيّر باقي بيانات الشركة أو التصميم.")}</small></section>}
 {tool==='text'&&<section className="property-section"><div className="section-line"><h3>{tr("تحرير النص المحدد")}</h3><button className="text-btn" onClick={addText}>{tr("+ نص جديد")}</button></div>{active?.type==='text'?<><label>{tr("النص")}</label><textarea key={active.id} data-lawhati-text-content rows="3" value={active.text} onChange={e=>update(active.id,{text:e.target.value})}/><button type="button" className="secondary full" data-lawhati-text-reset style={{marginTop:6}} onClick={resetText}>{tr("إعادة ضبط")}</button><label>{tr("حجم الخط:")} {clampTextSize(active.fontSize)}</label><div style={{display:'flex',alignItems:'center',gap:8}}><button type="button" className="secondary" aria-label={tr("تصغير الخط")} disabled={clampTextSize(active.fontSize)<=TEXT_SIZE_MIN} onClick={()=>update(active.id,{fontSize:stepTextSize(active.fontSize,-2)})} style={{minWidth:44,minHeight:44,fontSize:20,lineHeight:1}}>−</button><input type="range" dir="ltr" data-lawhati-font-size min={TEXT_SIZE_MIN} max={TEXT_SIZE_MAX} step={TEXT_SIZE_STEP} value={clampTextSize(active.fontSize)} onChange={e=>update(active.id,{fontSize:clampTextSize(+e.target.value)})} style={{flex:1}}/><button type="button" className="secondary" aria-label={tr("تكبير الخط")} disabled={clampTextSize(active.fontSize)>=TEXT_SIZE_MAX} onClick={()=>update(active.id,{fontSize:stepTextSize(active.fontSize,2)})} style={{minWidth:44,minHeight:44,fontSize:20,lineHeight:1}}>+</button></div><label>{tr("نوع الخط")}</label><select value={active.fontFamily||"Cairo"} onChange={e=>update(active.id,{fontFamily:e.target.value})}><optgroup label={tr("خطوط عربية")}><option value="Cairo">{tr("Cairo · كايرو")}</option><option value="Alexandria">{tr("Alexandria · إسكندرية")}</option><option value="Tajawal">{tr("Tajawal · تجوال")}</option><option value="IBM Plex Sans Arabic">IBM Plex Sans Arabic</option><option value="Noto Naskh Arabic">{tr("Noto Naskh Arabic · نسخ")}</option></optgroup><optgroup label={tr("خطوط إنجليزية")}><option value="Inter">Inter</option><option value="Montserrat">Montserrat</option><option value="Poppins">Poppins</option><option value="Roboto">Roboto</option><option value="Playfair Display">Playfair Display</option><option value="Lora">Lora</option></optgroup><optgroup label={tr("خطوط النظام")}><option value="Tahoma">Tahoma</option><option value="Arial">Arial</option><option value="serif">Serif</option><option value="monospace">Monospace</option></optgroup></select><label>{tr("محاذاة النص")}</label><select value={active.align||"center"} onChange={e=>update(active.id,{align:e.target.value})}><option value="right">{tr("يمين")}</option><option value="center">{tr("توسيط")}</option><option value="left">{tr("يسار")}</option></select><label>{tr("اتجاه النص")}</label><div className="shape-list"><button type="button" aria-pressed={!isVerticalText(active)} onClick={()=>update(active.id,setTextOrientation(active,'horizontal'))}>{tr("أفقي")}</button><button type="button" aria-pressed={isVerticalText(active)} onClick={()=>update(active.id,setTextOrientation(active,'vertical'))}>{tr("عمودي")}</button></div><label>{tr("تباعد الأسطر:")} {Number(active.lineHeight||1.2).toFixed(1)}</label><input type="range" min="0.8" max="2.5" step="0.1" value={active.lineHeight||1.2} onChange={e=>update(active.id,{lineHeight:+e.target.value})}/><label>{tr("تباعد الحروف:")} {effectiveLetterSpacing(active)}</label><input type="range" min="-2" max="20" step="1" disabled={hasArabicScript(active.text)} value={effectiveLetterSpacing(active)} onChange={e=>update(active.id,{letterSpacing:+e.target.value})}/>{hasArabicScript(active.text)&&<small className="muted tiny">{tr("تباعد الحروف لا يناسب العربية لأنه يقطع اتصال الحروف، لذلك يبقى صفرًا في النص العربي.")}</small>}<label>{tr("لون النص")}</label><div className="color-row"><input type="color" value={active.fill} onChange={e=>update(active.id,{fill:e.target.value})}/><code>{active.fill}</code></div><label className="checkline"><input type="checkbox" checked={!!active.bold} onChange={e=>update(active.id,{bold:e.target.checked})}/> {tr("خط عريض")}</label><label>{tr("تأثيرات جاهزة للنص")}</label><div className="shape-list"><button type="button" onClick={()=>update(active.id,{stroke:"",strokeWidth:0,shadowBlur:0,shadowColor:"#000000"})}>{tr("عادي")}</button><button type="button" onClick={()=>update(active.id,{stroke:"#8be9fd",strokeWidth:1,shadowBlur:22,shadowColor:"#00cfff"})}>{tr("توهج نيون")}</button><button type="button" onClick={()=>update(active.id,{stroke:"#ffffff",strokeWidth:3,shadowBlur:0,shadowColor:"#000000"})}>{tr("حد أبيض")}</button><button type="button" onClick={()=>update(active.id,{stroke:"#171717",strokeWidth:2,shadowBlur:12,shadowColor:"#000000"})}>{tr("ظل ناعم")}</button><button type="button" onClick={()=>update(active.id,{stroke:"#f7d774",strokeWidth:1.5,shadowBlur:20,shadowColor:"#d99b22"})}>{tr("توهج ذهبي")}</button></div><label>{tr("لون حدود النص")}</label><div className="color-row"><input type="color" value={active.stroke||"#000000"} onChange={e=>update(active.id,{stroke:e.target.value,strokeWidth:active.strokeWidth||1})}/><code>{active.stroke||tr("بدون حدود")}</code><button className="text-btn" type="button" onClick={()=>update(active.id,{stroke:"",strokeWidth:0})}>{tr("إزالة")}</button></div><label>{tr("سماكة الحدود:")} {active.strokeWidth||0}</label><input type="range" min="0" max="8" step="0.5" value={active.strokeWidth||0} onChange={e=>update(active.id,{strokeWidth:+e.target.value,stroke:active.stroke||"#000000"})}/><label>{tr("ظل النص:")} {active.shadowBlur||0}</label><input type="range" min="0" max="30" step="1" value={active.shadowBlur||0} onChange={e=>update(active.id,{shadowBlur:+e.target.value,shadowColor:active.shadowColor||"#000000"})}/><label>{tr("لون الظل")}</label><div className="color-row"><input type="color" value={active.shadowColor||"#000000"} onChange={e=>{update(active.id,applyShadowColor(active,e.target.value));setNotice(tr("طُبّق لون الظل على العنصر المحدد."),4000);}}/><code>{active.shadowColor||"#000000"}</code></div><button type="button" className="secondary full" style={{marginTop:10}} onClick={resetText}>{tr("إعادة الضبط الافتراضي لتنسيق النص")}</button><small className="muted tiny">{tr("يعيد كلمات هذا النص وحجمه وخطه ولونه ومحاذاته وتباعده ومؤثراته إلى أصل القالب في المحرر ومربع النص، ويبقي موضعه كما هو.")}</small></>:<p className="muted">{tr("اختر نصاً من اللوحة أو قائمة الطبقات.")}</p>}</section>}
 {tool==='images'&&<><section className="property-section"><h3>{tr("الصور والشعارات")}</h3>{active?.type==='image'&&active.src?<button type="button" className="upload-placeholder selected-image-preview" onClick={()=>{replaceImageId.current=active.id;file.current?.click();}} aria-label={tr("الصورة المختارة، اضغط لاختيار غيرها")}><img src={active.src} alt={tr("الصورة المختارة")}/><b>{tr("الصورة المختارة — اضغط لاختيار غيرها")}</b><small>PNG · JPG · WebP</small></button>:<button type="button" className="upload-placeholder" onClick={()=>{replaceImageId.current=null;file.current?.click();}}><ImagePlus/><b>{tr("اختيار صورة من الجهاز")}</b><small>PNG · JPG · WebP</small></button>}</section><section className="property-section"><h3>{tr("تحسين الصور داخل الهاتف")}</h3>{active?.type==='image'?<><p className="muted tiny">{tr("تحسين فائق الدقة بنموذج Real-ESRGAN x4 داخل الهاتف عبر WASM. لا تُرفع صورتك إلى أي خادم؛ قد يحتاج أول تشغيل إلى تنزيل ملف النموذج المرفق بالتطبيق.")}</p><label>{tr("مقاس التحسين")}</label><select value={upscaleFactor} onChange={e=>setUpscaleFactor(e.target.value)}><option value="2">{tr("2× · ضعف الأبعاد")}</option><option value="4">{tr("4× · أربعة أضعاف الأبعاد")}</option></select><label style={{marginTop:10}}>{tr("طبيعة النتيجة")}</label><select value={enhancementLook} onChange={e=>setEnhancementLook(e.target.value)}><option value="natural">{tr("واقعي ومتوازن · يحافظ على ملمس الصورة")}</option><option value="strong">{tr("تفاصيل أقوى · إعادة بناء أكثر")}</option></select><p className="muted tiny">{tr("النمط الواقعي يمزج تفاصيل الأصل مع التحسين لتقليل ملمس البشرة الكرتوني. النمط الأقوى يحتفظ بتفاصيل الذكاء الاصطناعي كاملة.")}</p>{enhanceLoading&&<div className="enhance-progress" style={{marginTop:12,padding:12,border:'1px solid var(--border)',borderRadius:12,background:'var(--panel,rgba(127,127,127,.08))'}} role="status" aria-live="polite"><div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:8,marginBottom:8}}><div style={{display:'flex',alignItems:'center',gap:8,minWidth:0}}>{enhancePaused?<span className="enhance-paused" aria-hidden="true"><Pause size={13}/></span>:<span className="enhance-spinner" aria-hidden="true"/>}<b style={{fontSize:13}}>{enhanceStage||tr("جارٍ التحسين…")}</b></div><strong style={{fontSize:18,fontVariantNumeric:'tabular-nums'}}>{enhanceProgress}%</strong></div><div style={{height:9,background:'var(--border)',borderRadius:99,overflow:'hidden'}}><div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={enhanceProgress} style={{height:'100%',width:enhanceProgress+'%',background:'var(--accent,#d6a84f)',borderRadius:99,transition:'width .2s ease'}}/></div><div style={{display:'flex',justifyContent:'space-between',marginTop:7,fontSize:11,opacity:.8}}><span>{enhanceTiles.total?(tr("أجزاء الصورة: ")+enhanceTiles.done+' / '+enhanceTiles.total):tr("تهيئة النموذج وتحميله أول مرة")}</span><span>{enhanceProgress===100?tr("اكتمل"):tr("يرجى إبقاء التطبيق مفتوحاً")}</span></div></div>}{enhanceLoading&&<div className="shape-list" style={{marginTop:8}}><button type="button" className="secondary" onClick={toggleEnhancePause}>{enhancePaused?tr("استئناف التحسين"):tr("إيقاف مؤقت")}</button><button type="button" className="secondary" onClick={stopEnhancement}>{tr("إيقاف التحسين")}</button></div>}<button className="print-cta" style={{marginTop:10}} onClick={()=>enhanceOnDevice(false)} disabled={enhanceLoading}><Sparkles size={15}/> {enhanceLoading?tr("جارٍ تحسين الذكاء الاصطناعي… ")+enhanceProgress+'%':tr("تحسين الصورة بالذكاء الاصطناعي")}</button><button className="primary full" style={{marginTop:8}} onClick={()=>enhanceOnDevice(true)} disabled={enhanceLoading}><Sparkles size={15}/> {enhanceLoading?tr("جارٍ التحليل والتحسين… ")+enhanceProgress+'%':tr("تحسين تلقائي بالذكاء الاصطناعي")}</button><p className="muted tiny">{tr("يعيد بناء التفاصيل ورفع الدقة بنموذج تعلم عميق x4. خيار التحسين التلقائي يضيف ضبطاً لونياً بعد النموذج؛ النتيجة تعتمد على جودة الصورة الأصلية.")}</p><button className="secondary full" style={{marginTop:8}} onClick={upscaleSelectedImage}>{tr("تكبير فقط دون تحسين")}</button>{active.upscaled&&<><button className="print-cta" style={{marginTop:8}} onClick={()=>setRetouchOpen(true)}><Brush size={15}/> {tr("إزالة العيوب والشوائب")}</button><button className="secondary full" style={{marginTop:8}} onClick={()=>{setPreviewZoom(1);setPreviewSave({status:'idle',message:''});setEnhancedPreviewOpen(true);}}><FileImage size={15}/> {tr("معاينة الصورة المحسنة")}</button><button className="primary full" style={{marginTop:8}} onClick={saveEnhancedImage}><Download size={15}/> {tr("حفظ في الاستوديو")}</button><button className="secondary full" style={{marginTop:8}} onClick={shareEnhancedImage}><Share2 size={15}/> {tr("مشاركة الصورة")}</button></>}</>:<p className="muted tiny">{tr("حدد صورة من اللوحة أو قائمة الطبقات لاستخدام أدوات التكبير.")}</p>}<div className="pixel-note"><b>{tr("مجاني · دون إنترنت · بلا حد يومي")}</b><small>{tr("كل المعالجة داخل هاتفك. المقاس النهائي يُخفَّض عند الحاجة حتى لا تنفد ذاكرة الهاتف.")}</small></div><button type="button" className="secondary full" style={{marginTop:10}} onClick={resetEnhanceSection}>{tr("إعادة الضبط الافتراضي لإعدادات التحسين")}</button><small className="muted tiny">{tr("يعيد مقاس التحسين وطبيعة النتيجة وحدهما إلى الأصلي، ولا يغيّر الصورة.")}</small></section></>}
 {tool==='shapes'&&<section className="property-section"><h3>{tr("العناصر")}</h3><div className="shape-list"><button onClick={()=>addShape('rectangle')}>{tr("مستطيل")}</button><button onClick={()=>addShape('ellipse')}>{tr("دائرة / بيضاوي")}</button><button onClick={()=>addShape('triangle')}>{tr("مثلث")}</button><button onClick={()=>addShape('star')}>{tr("نجمة")}</button><button onClick={()=>addShape('line')}>{tr("خط")}</button><button onClick={()=>addShape('arrow')}>{tr("سهم")}</button><button onClick={addText}>{tr("إضافة عنوان")}</button></div></section>}
 {tool==='layers'&&<section className="property-section"><div className="section-line"><h3>{tr("الطبقات")}</h3><span className="text-btn">{items.length} {tr("عناصر")}</span></div><div className="shape-list"><button type="button" className="text-btn" disabled={!items.some(x=>x.hidden)} onClick={()=>commit(items.map(x=>({...x,hidden:false})))}>{tr("إظهار الكل")}</button><button type="button" className="text-btn" disabled={!items.some(x=>!x.hidden)} onClick={()=>commit(items.map(x=>({...x,hidden:true})))}>{tr("إخفاء الكل")}</button><button type="button" className="text-btn" onClick={resetLayersSection}>{tr("إعادة الضبط الافتراضي للطبقات")}</button></div><small className="muted tiny">{tr("يعيد كل الطبقات ظاهرة وغير مقفلة، ويبقي ترتيبها كما هو.")}</small>{[...items].map((x,index)=><div className="layer-row" key={x.id}><button onClick={()=>{const sel=layerSelect(x);setSelected(sel.selectedId);setTool(sel.tool);setTimeout(()=>document.querySelector('.editor-area')?.scrollIntoView({behavior:'smooth',block:'start'}),60)}}>{x.type==='text'?x.text:tr(layerLabelKey(x))}</button><span>{x.type==='text'?tr("نص"):x.type==='shape'?tr("شكل"):tr("صورة")}{x.frozen?' ❄ '+tr("مجمدة"):''}</span><button title={x.hidden?tr("إظهار الطبقة"):tr("إخفاء الطبقة")} onClick={()=>commit(items.map(i=>i.id===x.id?{...i,hidden:!i.hidden}:i))}>{x.hidden?'◌':'◉'}</button>{(x.type==='image'||x.type==='shape')&&<button title={x.frozen?(x.type==='shape'?tr("إلغاء تجميد الإطار"):tr("إلغاء تجميد الصورة")):(x.type==='shape'?tr("تجميد الإطار"):tr("تجميد الصورة"))} onClick={()=>commit(items.map(i=>i.id===x.id?{...i,frozen:!i.frozen}:i))}>{x.frozen?'❄':'○'}</button>}<button title={x.locked?tr("إلغاء القفل"):tr("قفل الطبقة")} onClick={()=>commit(items.map(i=>i.id===x.id?{...i,locked:!i.locked}:i))}>{x.locked?'🔒':'🔓'}</button><button title={tr("تقديم الطبقة")} onClick={()=>{if(index===items.length-1)return;const next=[...items];[next[index],next[index+1]]=[next[index+1],next[index]];commit(next)}}><MoveUp size={13}/></button><button title={tr("تأخير الطبقة")} onClick={()=>{if(index===0)return;const next=[...items];[next[index],next[index-1]]=[next[index-1],next[index]];commit(next)}}><MoveDown size={13}/></button><button title={x.locked?tr("ألغِ قفل الطبقة قبل حذفها"):tr("حذف الطبقة")} disabled={x.locked} onClick={()=>commit(items.filter(i=>i.id!==x.id))}><Trash2 size={13}/></button></div>)}</section>}
 {tool==='style'&&<section className="property-section"><h3>{tr("ألوان التصميم")}</h3><label>{tr("لون الخلفية")}</label><div className="background-swatches" role="group" aria-label={tr("لون الخلفية")}>{BACKGROUND_SWATCHES.map(c=><button key={c} type="button" className={normalizeBackground(bg)===c?"background-swatch selected":"background-swatch"} style={{background:c}} aria-label={tr("لون الخلفية")+" "+c} aria-pressed={normalizeBackground(bg)===c} onClick={()=>changeBackground(c)}/>)}</div><label>{tr("لون مخصص")}</label><div className="color-row"><input type="color" value={normalizeBackground(bg)} onChange={e=>changeBackground(e.target.value)} aria-label={tr("لون مخصص")}/><code>{normalizeBackground(bg)}</code></div><small className="muted tiny">{tr("يغيّر خلفية لوحة التصميم في كل القوالب، ولا يغيّر حدود الإطار أو النصوص.")}</small><label>{tr("اللون الرئيسي")}</label><div className="color-row"><input type="color" value={gold} onChange={e=>setGold(e.target.value)}/><code>{gold}</code></div><button type="button" className="secondary full" style={{marginTop:10}} onClick={resetDesignColors}>{tr("إعادة الضبط الافتراضي لألوان التصميم")}</button><small className="muted tiny">{tr("يعيد الخلفية واللون الرئيسي وحدهما إلى الأصلي، ولا يغيّر العناصر.")}</small></section>}
 {active?.type==='shape'&&<section className="property-section"><h3>{tr("خصائص الشكل")}</h3><label>{tr("تعبئات متدرجة جاهزة")}</label><div className="shape-list"><button type="button" aria-pressed={active.gradientPreset==='rose'&&hasGradient(active)} onClick={()=>update(active.id,applyGradientPreset(active,'rose'))}>{tr("وردي القماش")}</button><button type="button" aria-pressed={active.gradientPreset==='amber'&&hasGradient(active)} onClick={()=>update(active.id,applyGradientPreset(active,'amber'))}>{tr("ذهبي البنر")}</button><button type="button" aria-pressed={active.gradientPreset==='ocean'&&hasGradient(active)} onClick={()=>update(active.id,applyGradientPreset(active,'ocean'))}>{tr("أزرق سماوي")}</button><button type="button" aria-pressed={active.gradientPreset==='forest'&&hasGradient(active)} onClick={()=>update(active.id,applyGradientPreset(active,'forest'))}>{tr("أخضر زمردي")}</button><button type="button" aria-pressed={active.gradientPreset==='violet'&&hasGradient(active)} onClick={()=>update(active.id,applyGradientPreset(active,'violet'))}>{tr("بنفسجي ليلي")}</button><button type="button" aria-pressed={active.gradientPreset==='sunset'&&hasGradient(active)} onClick={()=>update(active.id,applyGradientPreset(active,'sunset'))}>{tr("غروب برتقالي")}</button><button type="button" aria-pressed={active.gradientPreset==='turquoise'&&hasGradient(active)} onClick={()=>update(active.id,applyGradientPreset(active,'turquoise'))}>{tr("فيروزي بحري")}</button><button type="button" aria-pressed={active.gradientPreset==='crimson'&&hasGradient(active)} onClick={()=>update(active.id,applyGradientPreset(active,'crimson'))}>{tr("عنابي وردي")}</button><button type="button" aria-pressed={active.gradientPreset==='gold'&&hasGradient(active)} onClick={()=>update(active.id,applyGradientPreset(active,'gold'))}>{tr("بني ذهبي")}</button><button type="button" aria-pressed={active.gradientPreset==='night'&&hasGradient(active)} onClick={()=>update(active.id,applyGradientPreset(active,'night'))}>{tr("نيلي قزحي")}</button><button type="button" onClick={()=>update(active.id,clearGradient())}>{tr("لون موحد")}</button></div><label>{tr("اتجاه التدرج")}</label><div className="shape-list"><button type="button" aria-pressed={hasGradient(active)&&gradientDirection(active)==='horizontal'} onClick={()=>{update(active.id,setGradientDirection(active,'horizontal'));setNotice(tr("صار تدرج الشكل أفقيًا: يتغير اللون من اليسار إلى اليمين."),4000);}}>{tr("أفقي")}</button><button type="button" aria-pressed={hasGradient(active)&&gradientDirection(active)==='vertical'} onClick={()=>{update(active.id,setGradientDirection(active,'vertical'));setNotice(tr("صار تدرج الشكل عموديًا: يتغير اللون من الأعلى إلى الأسفل."),4000);}}>{tr("عمودي")}</button><button type="button" aria-pressed={hasGradient(active)&&gradientDirection(active)==='diagonal'} onClick={()=>{update(active.id,setGradientDirection(active,'diagonal'));setNotice(tr("صار تدرج الشكل قطريًا: يتغير اللون من زاوية إلى الزاوية المقابلة."),4000);}}>{tr("قطري")}</button></div><label>{tr("تأثيرات جاهزة للشكل")}</label><div className="shape-list"><button type="button" aria-pressed={activeShapeEffect(active)==='normal'} onClick={()=>update(active.id,applyShapeEffect(active,'normal'))}>{tr("عادي")}</button><button type="button" aria-pressed={activeShapeEffect(active)==='neon'} onClick={()=>update(active.id,applyShapeEffect(active,'neon'))}>{tr("توهج نيون")}</button><button type="button" aria-pressed={activeShapeEffect(active)==='soft'} onClick={()=>update(active.id,applyShapeEffect(active,'soft'))}>{tr("ظل ناعم")}</button><button type="button" aria-pressed={activeShapeEffect(active)==='goldGlow'} onClick={()=>update(active.id,applyShapeEffect(active,'goldGlow'))}>{tr("توهج ذهبي")}</button><button type="button" aria-pressed={activeShapeEffect(active)==='frame'} onClick={()=>update(active.id,applyShapeEffect(active,'frame'))}>{tr("إطار بارز")}</button></div><label>{tr("لون التعبئة")}</label><div className="color-row"><input type="color" value={active.fill||gold} onChange={e=>update(active.id,{fill:e.target.value,...clearGradient()})}/><code>{active.fill||gold}</code></div><label>{tr("لون الحدود")}</label><div className="color-row"><input type="color" value={active.stroke||'#f5dfaa'} onChange={e=>update(active.id,{stroke:e.target.value})}/><code>{active.stroke||'#f5dfaa'}</code></div><label>{tr("سماكة الحدود:")} {active.strokeWidth||0}</label><input type="range" min="0" max="20" value={active.strokeWidth||0} onChange={e=>update(active.id,{strokeWidth:+e.target.value})}/><label>{tr("الشفافية:")} {Math.round((active.opacity??1)*100)}{tr("٪")}</label><input type="range" min="0" max="100" value={Math.round((active.opacity??1)*100)} onChange={e=>update(active.id,{opacity:+e.target.value/100})}/><button type="button" className="secondary full" style={{marginTop:10}} onClick={resetShape}>{tr("إعادة الضبط الافتراضي لخصائص الشكل")}</button><small className="muted tiny">{tr("يعيد هذا الشكل إلى أصله: موضعه ومقاسه الطبيعيان وتعبئته وحدوده وشفافيته وظله.")}</small></section>}
 {tool==='signature'&&<section className="property-section"><h3>{tr("رسم التوقيع بالإصبع")}</h3><p className="muted tiny">{tr("ارسم توقيعك بإصبعك داخل المربع، ثم أضفه إلى التصميم.")}</p><Suspense fallback={null}><SignaturePad key={active?.signature?active.id:'new'} initialStrokes={active?.signature?active.strokes:undefined} onAdd={addSignature}/></Suspense></section>}
 {active&&<section className="property-section"><h3>{tr("ترتيب ومحاذاة العنصر")}</h3><div className="shape-list"><button type="button" aria-pressed={arrangePressed(active,'duplicate',lastArrange,canvasWidth,canvasHeight)} onClick={duplicate}><Copy size={13}/> {tr("تكرار")}</button><button type="button" aria-pressed={arrangePressed(active,'left',lastArrange,canvasWidth,canvasHeight)} onClick={()=>alignTo('left')}>{tr("محاذاة لليسار")}</button><button type="button" aria-pressed={arrangePressed(active,'center',lastArrange,canvasWidth,canvasHeight)} onClick={()=>alignTo('center')}>{tr("توسيط أفقي")}</button><button type="button" aria-pressed={arrangePressed(active,'right',lastArrange,canvasWidth,canvasHeight)} onClick={()=>alignTo('right')}>{tr("محاذاة لليمين")}</button><button type="button" aria-pressed={arrangePressed(active,'top',lastArrange,canvasWidth,canvasHeight)} onClick={()=>alignTo('top')}>{tr("للأعلى")}</button><button type="button" aria-pressed={arrangePressed(active,'middle',lastArrange,canvasWidth,canvasHeight)} onClick={()=>alignTo('middle')}>{tr("توسيط عمودي")}</button><button type="button" aria-pressed={arrangePressed(active,'bottom',lastArrange,canvasWidth,canvasHeight)} onClick={()=>alignTo('bottom')}>{tr("للأسفل")}</button><button type="button" aria-pressed={arrangePressed(active,'lock',lastArrange,canvasWidth,canvasHeight)} onClick={()=>{update(active.id,{locked:!active.locked});setLastArrange({id:active.id,action:'lock'});setNotice(active.locked?tr("أُلغي قفل العنصر؛ صار يتحرك ويُعدَّل كالمعتاد."):tr("قُفل العنصر؛ لا يتحرك ولا يُعدَّل حتى تلغي القفل."),4000);}}>{active.locked?tr("إلغاء القفل"):tr("قفل العنصر")}</button>{(active.type==='image'||active.type==='shape')&&<button type="button" aria-pressed={arrangePressed(active,'freeze',lastArrange,canvasWidth,canvasHeight)} onClick={()=>{update(active.id,{frozen:!active.frozen});setLastArrange({id:active.id,action:'freeze'});setNotice(active.frozen?(active.type==='shape'?tr("أُلغي تجميد الإطار؛ صار يتحرك ويُحدد باللمس كالمعتاد."):tr("أُلغي تجميد الصورة؛ صارت تتحرك وتُحدد باللمس كالمعتاد.")):(active.type==='shape'?tr("جُمّد الإطار؛ اللمس يمر فوقه إلى النصوص، واضغط «تحريك العنصر» لفتحه وتحريكه."):tr("جُمّدت الصورة؛ اللمس يمر فوقها إلى النصوص، واضغط «تحريك العنصر» لفتحها وتحريكها.")));}}>{active.frozen?(active.type==='shape'?tr("إلغاء تجميد الإطار"):tr("إلغاء تجميد الصورة")):(active.type==='shape'?tr("تجميد الإطار"):tr("تجميد الصورة"))}</button>}</div>{active.type==='image'&&<small className="muted tiny">{active.frozen?tr("الصورة مجمدة: لا تتحرك ولا تُحدد باللمس، واللمس يمر إلى ما فوقها. اضغط «تحريك العنصر» لفتحها وتحريكها، و«تحريك العرض» يعيد تجميدها."):tr("جمّد الصورة بعد وضعها في مكانها، فلا تتحرك خطأً أثناء تحريك النصوص فوقها.")}</small>}<label>{tr("زاوية الدوران:")} {Math.round(active.rotation||0)}°</label><input type="range" min="-180" max="180" value={active.rotation||0} onChange={e=>update(active.id,{rotation:+e.target.value})}/></section>}
 {active&&<section className="property-section"><h3>{tr("المؤثرات والمظهر")}</h3><label>{tr("شفافية العنصر:")} {Math.round((active.opacity??1)*100)}{tr("٪")}</label><input type="range" min="10" max="100" value={Math.round((active.opacity??1)*100)} onChange={e=>update(active.id,{opacity:+e.target.value/100})}/><label>{tr("قوة الظل:")} {active.shadowBlur||0}</label><input type="range" min="0" max="40" value={active.shadowBlur||0} onChange={e=>update(active.id,setShadowStrength(active,+e.target.value))}/><label>{tr("لون الظل")}</label><div className="color-row"><input type="color" value={active.shadowColor||'#000000'} onChange={e=>{update(active.id,applyShadowColor(active,e.target.value));setNotice(tr("طُبّق لون الظل على العنصر المحدد."),4000);}}/><code>{active.shadowColor||'#000000'}</code></div><label>{tr("لون الحدود")}</label><div className="color-row"><input type="color" value={active.stroke||'#e9b94f'} onChange={e=>update(active.id,{stroke:e.target.value})}/><code>{active.stroke||'#e9b94f'}</code></div><label>{tr("سماكة الحدود:")} {active.strokeWidth||0}</label><input type="range" min="0" max="20" value={active.strokeWidth||0} onChange={e=>update(active.id,{strokeWidth:+e.target.value})}/><button type="button" className="secondary full" style={{marginTop:10}} onClick={resetElement}>{tr("إعادة الضبط الافتراضي للعنصر")}</button><small className="muted tiny">{tr("يعيد هذا العنصر وحده إلى أصله: موضعه ومقاسه الطبيعيان ودورانه صفر وظله وحدوده إلى الأصل، ولا يحذفه ولا يغيّر محتواه أو العناصر الأخرى. وهو غير إعادة ضبط مجال الطباعة.")}</small></section>}
 <section className="property-section"><div className="section-line"><h3>{tr("إعداد الطباعة النشط")}</h3><button className="text-btn" onClick={openPrintModal}>{tr("تعديل")}</button></div><div className="preset-card"><div className="preset-icon"><Printer/></div><div><b>{print.kind==='sign'?tr("لافتة فلكس – 3 متر"):CATS.find(c=>c.id===print.kind)?.label}</b><small>{print.material} · {tr(print.finish)}</small></div><Check className="check"/></div><div className="spec-grid"><div><small>{tr("المقاس")}</small><b>{fmtCm(printSize.widthCm)} × {fmtCm(printSize.heightCm)} {tr("سم")}</b></div><div><small>{tr("دقة PDF الفعلية")}</small><b>{printPlan?printPlan.effectiveDpi:print.dpi} DPI</b></div><div><small>{tr("هوامش القص")}</small><b>{print.bleed?tr("مفعّلة"):tr("متوقفة")}</b></div><div><small>{tr("بكسل PDF الفعلي")}</small><b>{printPlan?printPlan.pixelWidth.toLocaleString('en'):pixels.w.toLocaleString('en')} × {printPlan?printPlan.pixelHeight.toLocaleString('en'):pixels.h.toLocaleString('en')}</b></div></div>{resetFieldButtons}<p className="muted tiny">{tr("ملف PDF يُحفظ في التنزيلات بالمقاس الفعلي مع الهامش، والدقة المعروضة هي الفعلية في الملف.")}</p></section>
 <section className="property-section"><h3>{tr("دقة الصور بالنسبة للمقاس الطباعي")}</h3><p className="muted tiny">{tr("الحكم حسب مقاس الطباعة: مسافة مشاهدة مفترضة نحو")} {resolutionGuide.distanceM} {tr("م، والمطلوب التقريبي لهذا المقاس")} {resolutionGuide.targetDpi} {tr("DPI. الدقة المحددة (")}{print.dpi} {tr("DPI) لم تتغير.")}</p>{imageResolutionChecks.length?imageResolutionChecks.map((x,i)=><p className={'preflight-item '+x.level} key={x.id}>{tr("صورة")} {i+1}: {x.dpi===null?x.verdict:tr("نحو ")+Math.round(x.dpi)+tr(" DPI فعلي عند حجمها الحالي — ")+x.verdict+tr(" (المطلوب التقريبي ")+resolutionGuide.targetDpi+' DPI).'}</p>):<p className="muted tiny">{tr("لا توجد صور في التصميم حالياً.")}</p>}<small className="muted tiny">{tr("تقدير يعتمد على أبعاد الصورة المسجلة وحجمها على اللوحة ومسافة مشاهدة مفترضة من المقاس؛ لا يقيس جودة الصورة أو تفاصيلها ولا يضمنها، وتكبير الصورة لا يضمن استعادة التفاصيل.")}</small></section>
 <section className="property-section"><h3>{tr("امتداد العناصر إلى هوامش القص")}</h3>{!print.bleed||Number(print.bleedMm)<=0?<p className="preflight-item ok">{tr("هوامش القص متوقفة؛ لا توجد منطقة Bleed لفحصها.")}</p>:bleedEdgeChecks.length?bleedEdgeChecks.map((x,i)=><p className="preflight-item warning" key={x.id}>{tr("العنصر")} {i+1} ({x.type==="image"?tr("صورة"):x.type==="text"?tr("نص"):tr("شكل")}{tr(") قريب من حافة")} {x.sides.join(tr(" و "))}{tr("؛ راجع تمديده يدوياً إلى خارج خط القص.")}</p>):<p className="preflight-item ok">{tr("لا توجد عناصر مرصودة ضمن نطاق الحواف المحسوب. تحقق من الخلفية والامتداد المطلوب يدوياً؛ هذه النتيجة لا تثبت اكتمال الـ Bleed.")}</p>}<small className="muted tiny">{tr("يُحسب نطاق الفحص من قيمة الهامش وعرض التصميم. لون الخلفية يمتد في ملف PDF، أما الصور الملامسة للحواف لها امتداد أولي في PDF؛ النصوص والأشكال لا تُمدد تلقائياً. افحص النتيجة مع المطبعة.")}</small></section>
 <section className="property-section"><h3>{tr("منطقة الأمان (Safe Area)")}</h3>{safeAreaChecks.length?safeAreaChecks.map((x,i)=><p className="preflight-item warning" key={x.id}>{x.label} {i+1}{tr(": قريب من حافة التصميم؛ اترك مسافة أمان قبل القص أو التركيب.")}</p>):<p className="preflight-item ok">{tr("النصوص والصور ضمن منطقة الأمان المقترحة.")}</p>}<small className="muted tiny">{tr("المنطقة المقترحة داخلية بمقدار 3٪ من عرض اللوحة وارتفاعها. هذه إرشادات عامة وليست بديلاً عن مواصفات المطبعة أو طريقة التركيب.")}</small></section>
 <section className="property-section"><h3>{tr("فحص ما قبل الطباعة")}</h3><div className="preflight-list">{preflight.map((c,i)=><p key={i} className={'preflight-item '+c.level}><b>{c.level==='error'?'✕':c.level==='warning'?'!':'✓'}</b> {c.text}</p>)}</div><small className="muted tiny">{tr("الفحص آلي مبدئي ولا يغني عن اعتماد المقاس والدقة والألوان والقص لدى المطبعة.")}</small></section>
 <button className="print-cta" onClick={openPrintModal}><Printer/> {tr("إعداد ملف المطبعة ←")}</button></aside></main>
 {modal&&<div className="modal-backdrop" onClick={()=>setModal(false)}><div className="print-modal" onClick={e=>e.stopPropagation()}><div className="modal-head"><div><span className="eyebrow">{tr("إعدادات الإنتاج")}</span><h2>{tr("تجهيز ملف الطباعة")}</h2></div><button className="icon-btn" onClick={()=>setModal(false)}>×</button></div>
 <label>{tr("المجال")}</label><select value={print.kind} onChange={e=>choose(CATS.find(c=>c.id===e.target.value))}>{CATS.map(c=><option value={c.id} key={c.id}>{c.label}</option>)}</select><label>{tr("الخامة")}</label><input value={print.material} onChange={e=>setPrint(p=>({...p,material:e.target.value}))}/><div className="two-fields"><div><label>{tr("العرض (سم)")}</label><input type="number" value={sizeText.w} onChange={e=>editPrintWidth(e.target.value)}/></div><div><label>{tr("الارتفاع (سم)")}</label><input type="number" value={sizeText.h} onChange={e=>editPrintHeight(e.target.value)}/></div></div>{graduatedWidthControl}{resetFieldButtons}<div className="two-fields"><div><label>{tr("التشطيب")}</label><select value={tr(print.finish)} onChange={e=>setPrint(p=>({...p,finish:e.target.value}))}><option>Satin</option><option>Matte</option><option>Glossy</option><option>{tr("حسب الخامة")}</option></select></div><div><label>{tr("الدقة")}</label><select value={print.dpi} onChange={e=>{setDpiManual(true);setPrint(p=>({...p,dpi:+e.target.value,dpiManual:true}));}}><option value="150">150 DPI</option><option value="200">200 DPI</option><option value="300">300 DPI</option></select><small className="muted tiny">{tr("الموصى بها لهذا المقاس: ")}{dpiRecommendation.dpi} DPI — {dpiReason}{dpiManual?tr(" اختيارك اليدوي يبقى كما هو."):tr(" اختيرت تلقائيًا، ويمكنك تغييرها يدويًا.")}</small></div></div><label className="checkline"><input type="checkbox" checked={print.bleed} onChange={e=>setPrint(p=>({...p,bleed:e.target.checked}))}/> {tr("هوامش القص (Bleed)")}</label>{print.bleed&&<><label>{tr("الهامش لكل طرف (مم)")}</label><input type="number" value={print.bleedMm} onChange={e=>setPrint(p=>({...p,bleedMm:+e.target.value}))}/></>}<label>{tr("تعليمات المطبعة")}</label><textarea rows="2" value={print.notes} onChange={e=>setPrint(p=>({...p,notes:e.target.value}))}/><p className="muted tiny">{tr("المقاس يتبع نسبة لوحة التصميم تلقائيًا لا نمو تحريك العرض: إدخال العرض يحسب الارتفاع بنفس النسبة وإدخال الارتفاع يحسب العرض، فلا يُمدّ التصميم في PDF.")}</p><div className="pixel-note">{tr("أبعاد PDF الفعلية:")} <b>{printPlan?fmtCm(printPlan.trimWidthCm):fmtCm(printSize.widthCm)} × {printPlan?fmtCm(printPlan.trimHeightCm):fmtCm(printSize.heightCm)} {tr("سم")}</b> · <b>{printPlan?printPlan.pixelWidth.toLocaleString('en'):pixels.w.toLocaleString('en')} × {printPlan?printPlan.pixelHeight.toLocaleString('en'):pixels.h.toLocaleString('en')} {tr("بكسل")} · {printPlan?printPlan.effectiveDpi:print.dpi} DPI</b><small>{tr("يجب تأكيد الدقة والهوامش وملف الألوان مع المطبعة قبل الإنتاج.")}</small></div><button className="primary full" onClick={()=>setModal(false)}><Check/> {tr("حفظ الإعدادات")}</button><button className="print-cta" style={{width:"100%",marginTop:10}} onClick={exportPdf}><Printer/> {tr("تجهيز PDF بالمقاس الفعلي")}</button><p className="muted tiny">{tr("لإعادة إعدادات هذا المجال إلى ما يناسبه افتراضيًا استخدم خانة «إعادة الضبط الافتراضي لهذا المجال» أعلاه.")}</p></div></div>}
 {enhancedPreviewOpen&&active?.type==='image'&&active.upscaled&&<div className="modal-backdrop" onClick={()=>setEnhancedPreviewOpen(false)}><div className="print-modal" style={{width:'min(94vw,760px)',maxHeight:'90vh',overflowY:'auto'}} onClick={e=>e.stopPropagation()}><div className="modal-head"><div><span className="eyebrow">{tr("نتيجة Real-ESRGAN")}</span><h2>{tr("معاينة الصورة المحسّنة")}</h2></div><button className="icon-btn" type="button" onClick={()=>setEnhancedPreviewOpen(false)}>×</button></div><button className="primary full" type="button" style={{marginTop:10}} onClick={saveFromPreview} disabled={previewSave.status==='saving'}><Save size={16}/> {previewSave.status==='saving'?tr("جارٍ الحفظ…"):tr("حفظ في الاستوديو")}</button>{previewSave.message&&<p role="status" aria-live="polite" style={{textAlign:'center',margin:'8px 0 0',fontSize:13,fontWeight:700,color:previewSave.status==='error'?'#e5484d':previewSave.status==='success'?'#30a46c':'inherit'}}>{previewSave.message}</p>}<div style={{display:'flex',justifyContent:'center',alignItems:'center',gap:12,margin:'8px 0 10px'}}><button className="secondary" type="button" aria-label={tr("تصغير الصورة")} disabled={previewZoom<=1} onClick={()=>setPreviewZoom(z=>Math.max(1,Math.round((z-0.25)*100)/100))} style={{minWidth:44,fontSize:22,lineHeight:1}}>−</button><b style={{minWidth:58,textAlign:'center'}}>{Math.round(previewZoom*100)}{tr("٪")}</b><button className="secondary" type="button" aria-label={tr("تكبير الصورة")} disabled={previewZoom>=4} onClick={()=>setPreviewZoom(z=>Math.min(4,Math.round((z+0.25)*100)/100))} style={{minWidth:44,fontSize:22,lineHeight:1}}>+</button></div><div ref={previewPanRef} className="enhanced-image-pan" style={{background:'repeating-conic-gradient(#3a3a3a 0% 25%,#2a2a2a 0% 50%) 50%/16px 16px',borderRadius:12,padding:0,height:'58vh',minHeight:180,maxHeight:'58vh',overflowX:'auto',overflowY:'auto',display:'block',overscrollBehavior:'contain',overflowAnchor:'none',touchAction:'pan-x pan-y',WebkitOverflowScrolling:'touch'}}><img src={active.src} alt={tr("الصورة المحسّنة")} draggable="false" style={{display:'block',width:`${previewZoom*100}%`,minWidth:`${previewZoom*100}%`,maxWidth:'none',maxHeight:'none',height:'auto',objectFit:'contain',userSelect:'none',WebkitUserDrag:'none'}}/></div><p className="muted tiny" style={{textAlign:'center',marginTop:10}}>{(active.sourceWidth||0).toLocaleString('en')} × {(active.sourceHeight||0).toLocaleString('en')} {tr("بكسل · احفظها من زر «حفظ في الاستوديو» أعلى المعاينة دون الخروج منها.")}</p><button className="print-cta full" type="button" style={{marginTop:10}} onClick={()=>{setEnhancedPreviewOpen(false);setRetouchOpen(true);}}><Brush size={15}/> {tr("إزالة العيوب والشوائب")}</button>{active.preRetouchAvailable&&<button className="secondary full" type="button" style={{marginTop:10}} onClick={()=>restorePreRetouchImage(false)}><RotateCcw size={15}/> {tr("استعادة الصورة المحسّنة")}</button>}<button className="primary full" type="button" style={{marginTop:10}} onClick={saveFromPreview} disabled={previewSave.status==='saving'}><Download size={15}/> {previewSave.status==='saving'?tr("جارٍ الحفظ…"):tr("حفظ في الاستوديو")}</button><button className="secondary full" type="button" style={{marginTop:8}} onClick={shareEnhancedImage}><Share2 size={15}/> {tr("مشاركة الصورة")}</button><button className="secondary full" type="button" style={{marginTop:8}} onClick={()=>setEnhancedPreviewOpen(false)}>{tr("إغلاق المعاينة")}</button></div></div>}
 {retouchOpen&&active?.type==='image'&&active.upscaled&&<div className="modal-backdrop" onClick={()=>setRetouchOpen(false)}><div className="print-modal retouch-modal" onClick={e=>e.stopPropagation()}><div className="modal-head"><div><span className="eyebrow">{tr("معالجة موضعية للصورة")}</span><h2>{tr("إزالة العيوب والشوائب")}</h2></div><button className="icon-btn" type="button" onClick={()=>setRetouchOpen(false)}>×</button></div><Suspense fallback={null}><RetouchEditor key={active.id} imageId={active.id} src={active.src} originalSrc={active.enhancedOriginalSrc||active.src} canRestoreEnhanced={!!active.upscaled} preRetouchAvailable={!!active.preRetouchAvailable} onRestoreEnhanced={()=>restorePreRetouchImage(true)} onApply={applyRetouchResult} onClose={()=>setRetouchOpen(false)}/></Suspense></div></div>}
 {saveNameOpen&&<div className="modal-backdrop" onClick={()=>setSaveNameOpen(false)}><div className="print-modal" onClick={e=>e.stopPropagation()}><div className="modal-head"><div><span className="eyebrow">{tr("حفظ المشروع")}</span><h2>{tr("اسم المشروع")}</h2></div><button className="icon-btn" onClick={()=>setSaveNameOpen(false)}>×</button></div>
 <label>{tr("اكتب اسم المشروع ليظهر به في مدير الملفات")}</label><input autoFocus value={saveNameDraft} onChange={e=>setSaveNameDraft(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')exportProject();}} placeholder={tr("مثال: لافتة محل النور")}/>
 <p className="muted tiny">{tr("يُحفظ في التنزيلات باسم")} {projectFileName(saveNameDraft,boardOrientation(print),print.kind)} {tr("— الاتجاه (")}{tr(orientationLabel(boardOrientation(print)))}{tr(") يُضاف تلقائيًا، واترك الاسم فارغًا ليُحفظ باسم lawhati-project.")}</p>
 <div className="dialog-actions"><button className="primary dialog-confirm" onClick={exportProject}><Save size={15}/> {tr("حفظ في التنزيلات")}</button><button className="dialog-cancel" onClick={()=>setSaveNameOpen(false)}>{tr("إلغاء")}</button></div></div></div>}
 {deleteProjectOpen&&<div className="modal-backdrop" onClick={()=>setDeleteProjectOpen(false)}><div className="print-modal" role="alertdialog" aria-modal="true" onClick={e=>e.stopPropagation()}><div className="modal-head"><div><span className="eyebrow">{tr("حذف المشروع")}</span><h2>{tr("حذف المشروع كاملًا؟")}</h2></div><button className="icon-btn" type="button" onClick={()=>setDeleteProjectOpen(false)}>×</button></div><p>{tr("سيُحذف التصميم الحالي بكل عناصره دفعة واحدة وتصير اللوحة فارغة، ولا يمكن التراجع عن هذا الحذف.")}</p><p className="muted tiny">{tr("ملفات المشاريع المحفوظة في التنزيلات لن تُحذف.")}</p><div className="dialog-actions"><button type="button" className="delete-project-btn dialog-confirm" data-lawhati-delete-project-confirm onClick={deleteWholeProject}><Trash2 size={15}/> {tr("نعم، حذف المشروع كاملًا")}</button><button type="button" className="dialog-cancel" onClick={()=>setDeleteProjectOpen(false)}>{tr("إلغاء")}</button></div></div></div>}
 {freshTemplateTarget&&<div className="modal-backdrop" onClick={()=>setFreshTemplateTarget(null)}><div className="print-modal" role="alertdialog" aria-modal="true" onClick={e=>e.stopPropagation()}><div className="modal-head"><div><span className="eyebrow">{tr("فتح من جديد")}</span><h2>{tr("فتح قالب ")+freshTemplateTarget.name+tr(" كمشروع جديد؟")}</h2></div><button className="icon-btn" type="button" onClick={()=>setFreshTemplateTarget(null)}>×</button></div><p>{tr("يفتح القالب جديدًا كما هو أول مرة، وآخر تعديل مكتوب فيه يبقى محفوظًا: اضغط أيقونة القالب لفتحه. إن عدّلت القالب الجديد صار تعديلك هو آخر تعديل محفوظ. تعديلات القوالب الأخرى وملفات التنزيلات لن تُمس.")}</p><div className="dialog-actions"><button type="button" className="dialog-confirm dialog-fresh-confirm" data-lawhati-template-fresh-confirm onClick={()=>{const t=freshTemplateTarget;setFreshTemplateTarget(null);restartTemplate(t);}}>{tr("نعم، افتحه من جديد")}</button><button type="button" className="dialog-cancel" onClick={()=>setFreshTemplateTarget(null)}>{tr("إلغاء")}</button></div></div></div>}
 {notice&&<div className="notice notice-toast" role="status" aria-live="polite">{notice}<button type="button" aria-label={tr("إغلاق الإشعار")} onClick={()=>setNotice('')}>×</button></div>}
 {licencesOpen&&<div className="modal-backdrop" onClick={()=>setLicencesOpen(false)}><div className="print-modal" role="dialog" aria-modal="true" onClick={e=>e.stopPropagation()} style={{width:'min(720px,100%)'}}><div className="modal-head"><div><span className="eyebrow">{tr("التراخيص")}</span><h2>{tr("تراخيص الطرف الثالث")}</h2></div><button className="icon-btn" type="button" onClick={()=>setLicencesOpen(false)}>×</button></div><pre dir="ltr" style={{maxHeight:'65vh',overflow:'auto',whiteSpace:'pre-wrap',fontSize:11,lineHeight:1.6,textAlign:'left'}}>{licencesText||tr("جارٍ التحميل…")}</pre></div></div>}
 <footer className="footer">{tr("لوحتي © 2026")} <span>{tr("استوديو التصميم والطباعة")}</span><button type="button" className="text-btn" data-lawhati-licences onClick={openLicences}>{tr("التراخيص")}</button><span>{tr("نسخة تطوير قابلة للاختبار")}</span></footer></div>
}