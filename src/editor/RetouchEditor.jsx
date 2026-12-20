import {useEffect,useRef,useState} from 'react';
import {Brush,Undo2,ZoomIn,ZoomOut,Eye,Check,RotateCcw,Trash2,Move,Square} from 'lucide-react';
import {inpaintAsync} from './inpaint.js';
import {clampRetouchPan,dragRetouchPan} from './retouchPan.js';
import {boxFromCorners,moveBox,resizeBox,hitHandle,insideBox,boxToMask,screenToImage} from './retouchBox.js';
import {tr} from '../i18n.js';

const loadImage=src=>new Promise((resolve,reject)=>{const image=new Image();image.onload=()=>resolve(image);image.onerror=reject;image.src=src;});
const canvasToDataUrl=canvas=>new Promise((resolve,reject)=>{
 let transparent=false;
 try{
  const sample=document.createElement('canvas');sample.width=64;sample.height=64;
  const ctx=sample.getContext('2d',{willReadFrequently:true});
  ctx.drawImage(canvas,0,0,64,64);
  const pixels=ctx.getImageData(0,0,64,64).data;
  for(let i=3;i<pixels.length;i+=4)if(pixels[i]<250){transparent=true;break;}
 }catch{transparent=true;}
 const type=transparent?'image/png':'image/jpeg';
 canvas.toBlob(blob=>{
  if(!blob){reject(new Error(tr("تعذر ترميز الصورة بعد التعديل.")));return;}
  const reader=new FileReader();
  reader.onload=()=>resolve(reader.result);
  reader.onerror=()=>reject(reader.error||new Error(tr("تعذر قراءة الصورة المعدلة.")));
  reader.readAsDataURL(blob);
 },type,0.9);
});

export default function RetouchEditor({src,originalSrc,imageId,onApply,onClose,canRestoreEnhanced,preRetouchAvailable,onRestoreEnhanced}){
 const imageCanvas=useRef(null),maskCanvas=useRef(null),maskRef=useRef(null),historyRef=useRef([]),stageRef=useRef(null),panDragRef=useRef(null),removeAbortRef=useRef(null),boxDragRef=useRef(null),baselineSrcRef=useRef(src),editedRef=useRef(false);
 const [dimensions,setDimensions]=useState({w:0,h:0,fit:1});
 const [box,setBox]=useState(null),[brushSize,setBrushSize]=useState(22),[zoom,setZoom]=useState(1),[mode,setMode]=useState('brush'),[pan,setPan]=useState({x:0,y:0}),[viewport,setViewport]=useState({w:0,h:0}),[hasMask,setHasMask]=useState(false),[busy,setBusy]=useState(false),[compare,setCompare]=useState(false),[revision,setRevision]=useState(0),[currentSrc,setCurrentSrc]=useState(src),[operationError,setOperationError]=useState(''),[removeProgress,setRemoveProgress]=useState(null);
 // 0.2.42, Hilal: the restore notice (and every notice in this
 // menu, same component) disappears by itself after 3 seconds.
 useEffect(()=>{if(!operationError)return;const timer=setTimeout(()=>setOperationError(''),3000);return()=>clearTimeout(timer);},[operationError]);
 useEffect(()=>{baselineSrcRef.current=src;editedRef.current=false;let alive=true;loadImage(src).then(img=>{if(!alive)return;const w=img.naturalWidth,h=img.naturalHeight,c=imageCanvas.current,m=maskCanvas.current;if(!c||!m)return;c.width=m.width=w;c.height=m.height=h;c.getContext('2d').drawImage(img,0,0);maskRef.current=new Uint8Array(w*h);historyRef.current=[];const maxW=Math.max(240,Math.min(window.innerWidth-64,900)),maxH=Math.max(240,window.innerHeight*.48);setDimensions({w,h,fit:Math.min(maxW/w,maxH/h,1)});setCurrentSrc(src);setHasMask(false);setBox(null);setPan({x:0,y:0});setMode('brush');setCompare(false);setRevision(v=>v+1);}).catch(()=>{});return()=>{alive=false};},[src]);
 const scale=dimensions.fit*zoom;
 const contentSize={width:dimensions.w*scale,height:dimensions.h*scale};
 useEffect(()=>{const stage=stageRef.current;if(!stage)return;const measure=()=>{const r=stage.getBoundingClientRect();if(r.width>0&&r.height>0)setViewport({w:r.width,h:r.height});};measure();const observer=typeof ResizeObserver!=='undefined'?new ResizeObserver(measure):null;observer?.observe(stage);window.addEventListener('resize',measure);return()=>{observer?.disconnect();window.removeEventListener('resize',measure);};},[]);
 useEffect(()=>{if(viewport.w>0&&viewport.h>0)setPan(current=>{const next=clampRetouchPan(current,contentSize,{width:viewport.w,height:viewport.h});return next.x===current.x&&next.y===current.y?current:next;});},[zoom,dimensions,viewport]);
 const redrawMask=()=>{const canvas=maskCanvas.current;if(!canvas||!maskRef.current||!dimensions.w)return;const ctx=canvas.getContext('2d');ctx.clearRect(0,0,dimensions.w,dimensions.h);const overlay=ctx.createImageData(dimensions.w,dimensions.h);for(let i=0;i<maskRef.current.length;i++)if(maskRef.current[i]){const p=i*4;overlay.data[p]=255;overlay.data[p+1]=65;overlay.data[p+2]=45;overlay.data[p+3]=115;}ctx.putImageData(overlay,0,0);};
 useEffect(()=>{if(!compare)redrawMask();},[revision,dimensions,compare]);
 const point=e=>screenToImage(e.clientX,e.clientY,maskCanvas.current.getBoundingClientRect(),scale,dimensions.w,dimensions.h);
 const paint=e=>{const p=point(e),radius=Math.max(1,brushSize/2),mask=maskRef.current;for(let y=Math.max(0,Math.floor(p.y-radius));y<Math.min(dimensions.h,Math.ceil(p.y+radius));y++)for(let x=Math.max(0,Math.floor(p.x-radius));x<Math.min(dimensions.w,Math.ceil(p.x+radius));x++)if((x-p.x)**2+(y-p.y)**2<=radius*radius)mask[y*dimensions.w+x]=1;const mc=maskCanvas.current;if(mc){const mctx=mc.getContext('2d');mctx.fillStyle='rgba(255,65,45,0.45)';mctx.beginPath();mctx.arc(p.x,p.y,radius,0,Math.PI*2);mctx.fill();}setHasMask(true);};
 const start=e=>{if(busy||compare)return;e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);if(mode==='pan'){panDragRef.current={id:e.pointerId,startX:e.clientX,startY:e.clientY,pan};return;}if(mode==='box'){const p=point(e),tol=Math.max(12,18/scale),handle=hitHandle(box,p,tol);pushHistory();if(handle)boxDragRef.current={id:e.pointerId,type:'resize',handle,orig:box};else if(insideBox(box,p))boxDragRef.current={id:e.pointerId,type:'move',start:p,orig:box};else{boxDragRef.current={id:e.pointerId,type:'draw',anchor:p};setBox(boxFromCorners(p,p,dimensions.w,dimensions.h));}setHasMask(true);return;}pushHistory();paint(e)};
 const move=e=>{if(mode==='pan'){const drag=panDragRef.current;if(drag&&drag.id===e.pointerId&&e.currentTarget.hasPointerCapture(e.pointerId))setPan(dragRetouchPan(drag.pan,e.clientX-drag.startX,e.clientY-drag.startY,contentSize,{width:viewport.w,height:viewport.h}));return;}if(mode==='box'){const drag=boxDragRef.current;if(!drag||drag.id!==e.pointerId||!e.currentTarget.hasPointerCapture(e.pointerId))return;const p=point(e);if(drag.type==='draw')setBox(boxFromCorners(drag.anchor,p,dimensions.w,dimensions.h));else if(drag.type==='move')setBox(moveBox(drag.orig,p.x-drag.start.x,p.y-drag.start.y,dimensions.w,dimensions.h));else setBox(resizeBox(drag.orig,drag.handle,p,dimensions.w,dimensions.h));return;}if(e.buttons===1&&e.currentTarget.hasPointerCapture(e.pointerId))paint(e)};
 const endPan=e=>{if(panDragRef.current?.id===e.pointerId)panDragRef.current=null;if(boxDragRef.current?.id===e.pointerId)boxDragRef.current=null;};
 const pushHistory=()=>{historyRef.current.push({mask:maskRef.current.slice(),box});if(historyRef.current.length>12)historyRef.current.shift();};
 const undo=()=>{const previous=historyRef.current.pop();if(!previous)return;maskRef.current=previous.mask;setBox(previous.box);setHasMask(previous.mask.some(Boolean)||!!previous.box);setRevision(v=>v+1)};
 const clear=()=>{pushHistory();maskRef.current=new Uint8Array(dimensions.w*dimensions.h);setBox(null);setHasMask(false);setRevision(v=>v+1)};
 const clearSelection=()=>{maskRef.current=new Uint8Array(dimensions.w*dimensions.h);historyRef.current=[];setBox(null);setHasMask(false);setRevision(v=>v+1)};
 const effectiveMask=()=>box?boxToMask(box,dimensions.w,dimensions.h,maskRef.current.slice()):maskRef.current;
 const remove=async()=>{if(!hasMask||busy)return;setBusy(true);setOperationError('');setRemoveProgress(0);const controller=new AbortController();removeAbortRef.current=controller;try{const c=imageCanvas.current,ctx=c.getContext('2d',{willReadFrequently:true}),result=await inpaintAsync(ctx.getImageData(0,0,dimensions.w,dimensions.h),effectiveMask(),dimensions.w,dimensions.h,{signal:controller.signal,onProgress:p=>setRemoveProgress(Math.round(p*100))});ctx.putImageData(result,0,0);setCurrentSrc(await canvasToDataUrl(c));editedRef.current=true;clearSelection();}catch(error){if(error?.name==='AbortError'){setOperationError(tr("أُلغيت إزالة العيب، وبقي التحديد والتصميم كما هما."));}else{console.error('Local blemish removal failed',error);setOperationError(error?.message||tr("تعذرت معالجة هذه الصورة. جرّب تحديداً أصغر."));}}finally{removeAbortRef.current=null;setRemoveProgress(null);setBusy(false)}};
 const cancelRemove=()=>{removeAbortRef.current?.abort();};
 const restoreMarked=async()=>{if(!hasMask||!originalSrc||busy)return;setBusy(true);try{
  const img=await loadImage(originalSrc),w=dimensions.w,h=dimensions.h;
  let minX=w,minY=h,maxX=-1,maxY=-1;
  const effMask=effectiveMask();for(let i=0;i<effMask.length;i++)if(effMask[i]){const x=i%w,y=Math.floor(i/w);minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);}
  if(maxX<0)throw new Error('No selected area');
  const pad=8,left=Math.max(0,minX-pad),top=Math.max(0,minY-pad),right=Math.min(w,maxX+pad+1),bottom=Math.min(h,maxY+pad+1),rw=right-left,rh=bottom-top;
  const sourceX=left*img.naturalWidth/w,sourceY=top*img.naturalHeight/h,sourceW=rw*img.naturalWidth/w,sourceH=rh*img.naturalHeight/h;
  const patch=document.createElement('canvas');patch.width=rw;patch.height=rh;const pc=patch.getContext('2d',{willReadFrequently:true});pc.drawImage(img,sourceX,sourceY,sourceW,sourceH,0,0,rw,rh);const clean=pc.getImageData(0,0,rw,rh).data;
  const mask=document.createElement('canvas');mask.width=rw;mask.height=rh;const mc=mask.getContext('2d');const alpha=mc.createImageData(rw,rh);
  for(let y=top;y<bottom;y++)for(let x=left;x<right;x++)if(effMask[y*w+x]){const p=((y-top)*rw+x-left)*4;alpha.data[p]=255;alpha.data[p+1]=255;alpha.data[p+2]=255;alpha.data[p+3]=255;}
  mc.putImageData(alpha,0,0);const feather=document.createElement('canvas');feather.width=rw;feather.height=rh;const fc=feather.getContext('2d',{willReadFrequently:true});fc.filter='blur(5px)';fc.drawImage(mask,0,0);const blend=fc.getImageData(0,0,rw,rh).data;
  const c=imageCanvas.current,ctx=c.getContext('2d',{willReadFrequently:true}),current=ctx.getImageData(left,top,rw,rh);
  for(let i=0;i<rw*rh;i++){const amount=blend[i*4+3]/255;if(amount<=0)continue;const p=i*4;for(let ch=0;ch<3;ch++)current.data[p+ch]=Math.round(current.data[p+ch]*(1-amount)+clean[p+ch]*amount);}
  ctx.putImageData(current,left,top);setCurrentSrc(await canvasToDataUrl(c));editedRef.current=true;clearSelection();
 }catch(error){console.error('Restore original details failed',error);}finally{setBusy(false)}};

 const applyResult=async()=>{if(busy)return;const result=currentSrc;if(!result||typeof result!=='string'||!result.startsWith('data:image/')){setOperationError(tr("لا توجد نتيجة صورة صالحة للاعتماد."));return;}setBusy(true);setOperationError('');try{const applied=await onApply(result,imageId);if(applied!==true)throw new Error(tr("تعذر تطبيق النتيجة على مساحة العمل."));}catch(error){console.error('Could not apply retouch result',error);setOperationError(error?.message||tr("تعذر اعتماد النتيجة."));setBusy(false);}};
 // 0.2.39: restore stays inside this UI — the app updates src to
 // the enhanced pre-removal image, the src effect above reloads
 // the canvas with it, selection/history clear, and editing
 // continues here; busy clears on success as well as failure.
 const restoreEnhanced=async()=>{if(busy||!canRestoreEnhanced||!onRestoreEnhanced)return;setBusy(true);setOperationError('');try{
  // 0.2.41: a blemish removed inside this menu (before «اعتماد
  // النتيجة») lives only on this canvas — the app item still holds
  // the enhanced image and knows of no approved removal, so asking
  // it restored nothing while its notice sounded like success.
  // Undo the in-menu removal here, back to the enhanced baseline.
  if(editedRef.current&&!preRetouchAvailable){
   const baseline=baselineSrcRef.current,img=await loadImage(baseline),c=imageCanvas.current,m=maskCanvas.current;
   if(!c||!m)throw new Error('canvas missing');
   const w=img.naturalWidth,h=img.naturalHeight;c.width=m.width=w;c.height=m.height=h;
   c.getContext('2d').drawImage(img,0,0);maskRef.current=new Uint8Array(w*h);historyRef.current=[];
   setDimensions({w,h,fit:Math.min(Math.max(240,Math.min(window.innerWidth-64,900))/w,Math.max(240,window.innerHeight*.48)/h,1)});
   setCurrentSrc(baseline);editedRef.current=false;setBox(null);setHasMask(false);setCompare(false);setPan({x:0,y:0});setRevision(v=>v+1);
   setOperationError(tr("تمت استعادة الصورة المحسّنة قبل إزالة العيب، ويمكنك متابعة التعديل."));
   return;
  }
  if(!editedRef.current&&!preRetouchAvailable){setOperationError(tr("الصورة المحسّنة كما هي؛ لم تُزل عيبًا بعد، فلا شيء لاستعادته."));return;}
  const restored=await onRestoreEnhanced();if(restored!==true)setOperationError(tr("تعذر العثور على الصورة المحسّنة المحفوظة قبل إزالة العيب."));
 }catch(error){console.error('Could not restore enhanced image',error);setOperationError(tr("تعذرت استعادة الصورة المحسّنة."));}finally{setBusy(false);}};
 const restoreOriginal=async()=>{if(!originalSrc||busy)return;setBusy(true);try{const img=await loadImage(originalSrc),c=imageCanvas.current,m=maskCanvas.current,w=img.naturalWidth,h=img.naturalHeight;c.width=m.width=w;c.height=m.height=h;c.getContext('2d').drawImage(img,0,0);maskRef.current=new Uint8Array(w*h);historyRef.current=[];setBox(null);setDimensions(d=>({...d,w,h,fit:Math.min(Math.max(240,Math.min(window.innerWidth-64,900))/w,Math.max(240,window.innerHeight*.48)/h,1)}));setCurrentSrc(originalSrc);editedRef.current=true;setHasMask(false);setRevision(v=>v+1);}catch(error){console.error(error)}finally{setBusy(false)}};
 return <div className="retouch-editor" onClick={e=>e.stopPropagation()}>
  <div className="retouch-toolbar"><label><Brush size={15}/> {tr("حجم الفرشاة")} <b>{brushSize}px</b></label><input aria-label={tr("حجم الفرشاة")} type="range" min="4" max="100" step="2" value={brushSize} onChange={e=>setBrushSize(+e.target.value)}/><button type="button" onClick={()=>setZoom(z=>Math.max(.5,z-.25))} disabled={zoom<=.5}><ZoomOut size={15}/></button><span>{Math.round(zoom*100)}{tr("٪")}</span><button type="button" onClick={()=>setZoom(z=>Math.min(4,z+.25))} disabled={zoom>=4}><ZoomIn size={15}/></button><button type="button" className="retouch-mode-btn" aria-pressed={mode==='brush'} onClick={()=>setMode('brush')}><Brush size={15}/> {tr("الفرشاة")}</button><button type="button" className="retouch-mode-btn" aria-pressed={mode==='box'} onClick={()=>setMode('box')}><Square size={15}/> {tr("تحديد مربع")}</button><button type="button" className="retouch-mode-btn" aria-pressed={mode==='pan'} onClick={()=>setMode('pan')}><Move size={15}/> {tr("تحريك الصورة")}</button></div>
  <p className="retouch-mode-hint">{mode==='pan'?tr("وضع تحريك الصورة: اسحب الصورة لتحريكها دون رسم أي تحديد."):mode==='box'?tr("وضع تحديد مربع: اسحب لرسم مربع فوق الشيء، حرّكه من داخله، واسحب حواف الإطار المتقطع أو زواياه لتغيير مقاسه، ثم اضغط «إزالة العيب المحدد»."):tr("وضع الفرشاة: ارسم فوق العيب، أو اختر «تحديد مربع» لتحديد شيء كامل بمربع. إذا واجهتك مشكلة أزل العيب بالمربع ثم الفرشاة.")}</p>
  {compare&&<div className="retouch-compare"><div><small>{tr("قبل التعديل")}</small><img src={src} alt={tr("قبل التعديل")}/></div><div><small>{tr("بعد التعديل")}</small><img src={currentSrc} alt={tr("بعد التعديل")}/></div></div>}
  <div ref={stageRef} className="retouch-stage" style={compare?{display:'none'}:{height:dimensions.h?Math.max(240,Math.min(window.innerHeight*.52,dimensions.h*scale+16)):240}}><div className="retouch-canvas-stack" style={{width:dimensions.w*scale,height:dimensions.h*scale,transform:`translate(calc(-50% + ${pan.x}px),calc(-50% + ${pan.y}px))`}}><canvas ref={imageCanvas} style={{width:dimensions.w*scale,height:dimensions.h*scale}}/><canvas ref={maskCanvas} style={{width:dimensions.w*scale,height:dimensions.h*scale,touchAction:'none',cursor:mode==='pan'?'grab':'crosshair'}} onPointerDown={start} onPointerMove={move} onPointerUp={endPan} onPointerCancel={endPan}/>{box&&<div aria-hidden="true" style={{position:'absolute',left:box.x*scale,top:box.y*scale,width:box.w*scale,height:box.h*scale,background:'rgba(255,65,45,0.22)',border:'2.5px dashed rgba(255,65,45,0.98)',boxSizing:'border-box',pointerEvents:'none'}}/>}</div></div>
  {operationError&&<p role="alert" className="muted tiny" style={{color:"rgba(217,119,87,0.72)",padding:"8px 10px",border:"1px solid currentColor",borderRadius:8}}>{operationError}</p>}
   <p className="muted tiny">{tr("ارسم فوق العيب. التحديد الأحمر يوضح المنطقة. استعادة التفاصيل تنقل تفاصيل الأصل إلى المنطقة المحددة بانتقال ناعم. يفضل ان يكون حجم علامه الفرشاه الحمراء بحجم العيب.")}</p>
  <p className="retouch-apply-note">{tr("ملاحظة: بعد الضغط على «اعتماد النتيجة» تظهر الصورة المعدّلة في المحرر مكان الصورة نفسها.")}</p>
  {removeProgress!==null&&<div role="status" aria-live="polite" style={{display:'flex',alignItems:'center',gap:10}}><div style={{flex:1,height:9,background:'var(--border,#3a342c)',borderRadius:99,overflow:'hidden'}}><div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={removeProgress} style={{height:'100%',width:removeProgress+'%',background:'var(--accent,#d6a84f)',borderRadius:99,transition:'width .15s ease'}}/></div><b style={{fontVariantNumeric:'tabular-nums'}}>{removeProgress}{tr("٪")}</b><button type="button" className="secondary" onClick={cancelRemove}>{tr("إلغاء الإزالة")}</button></div>}
  <div className="retouch-actions"><button type="button" className="secondary" onClick={undo} disabled={!historyRef.current.length}><Undo2 size={15}/> {tr("تراجع")}</button><button type="button" className="secondary" onClick={clear} disabled={!hasMask}><Trash2 size={15}/> {tr("مسح التحديد")}</button><button type="button" className="secondary" onClick={()=>setCompare(v=>!v)}><Eye size={15}/>{compare?tr("العودة للمحرر"):tr("مقارنة قبل / بعد")}</button><button type="button" className="secondary" onClick={restoreMarked} disabled={!hasMask||busy}><RotateCcw size={15}/> {tr("استعادة التفاصيل من الأصل")}</button><button type="button" className="secondary" onClick={restoreOriginal} disabled={busy}><RotateCcw size={15}/> {tr("استعادة الأصل كاملاً")}</button><button type="button" className="primary" onClick={remove} disabled={!hasMask||busy}>{removeProgress!==null?tr("جارٍ إزالة العيب… ")+removeProgress+tr("٪"):busy?tr("جارٍ إزالة العيب…"):tr("إزالة العيب المحدد")}</button><button type="button" className="primary" onClick={applyResult} disabled={busy}>{busy?tr("جارٍ تطبيق النتيجة…"):<><Check size={15}/> {tr("اعتماد النتيجة")}</>}</button><button type="button" className="secondary" onClick={restoreEnhanced} disabled={busy||!canRestoreEnhanced}><RotateCcw size={15}/> {tr("استعادة الصورة المحسّنة")}</button><button type="button" className="secondary" onClick={onClose}>{tr("إغلاق")}</button></div>{!canRestoreEnhanced&&<p className="muted tiny">{tr("لا توجد صورة محسّنة محفوظة قبل إزالة عيب بعد.")}</p>}
 </div>;
}
