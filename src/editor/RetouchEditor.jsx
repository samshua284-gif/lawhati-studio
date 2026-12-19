import {useEffect,useRef,useState} from 'react';
import {Brush,Undo2,ZoomIn,ZoomOut,Eye,Check,RotateCcw,Trash2} from 'lucide-react';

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
  if(!blob){reject(new Error('تعذر ترميز الصورة بعد التعديل.'));return;}
  const reader=new FileReader();
  reader.onload=()=>resolve(reader.result);
  reader.onerror=()=>reject(reader.error||new Error('تعذر قراءة الصورة المعدلة.'));
  reader.readAsDataURL(blob);
 },type,0.9);
});

function inpaint(imageData,mask,width,height){
 const source=imageData.data,output=new Uint8ClampedArray(source),repair=new Uint8Array(mask.length);
 let selected=0;
 for(let i=0;i<mask.length;i++)if(mask[i])selected++;
 if(!selected)return new ImageData(output,width,height);
 const maxSelection=Math.max(12000,Math.min(40000,Math.floor(width*height*0.01)));\n if(selected>maxSelection)throw new Error('مساحة التحديد كبيرة لهذه الصورة. قلّل حجم الفرشاة أو قسّم المنطقة إلى أجزاء أصغر.');
 // Expand the repair region by two pixels so the transition is not left on
 // the exact edge of the brush stroke.
 for(let y=0;y<height;y++)for(let x=0;x<width;x++)if(mask[y*width+x]){
  for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){
   if(dx*dx+dy*dy>4)continue;
   const xx=x+dx,yy=y+dy;
   if(xx>=0&&yy>=0&&xx<width&&yy<height)repair[yy*width+xx]=1;
  }
 }
 const indices=[];
 for(let i=0;i<repair.length;i++)if(repair[i])indices.push(i);
 // Diffuse color inward from the untouched boundary in simultaneous layers.
 // Unlike single-pixel donor copying, this cannot introduce an isolated dark
 // donor pixel or a sharp patch boundary beside the repaired blemish.
 const filled=new Uint8Array(mask.length),values=new Uint8ClampedArray(source);
 for(let i=0;i<repair.length;i++)if(!repair[i])filled[i]=1;
 let remaining=indices.length,passes=0;
 while(remaining>0&&passes<Math.max(width,height)){
  const updates=[];
  for(const p of indices){
   if(filled[p])continue;
   const x=p%width,y=Math.floor(p/width);
   let r=0,g=0,b=0,total=0;
   for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
    if(!dx&&!dy)continue;
    const xx=x+dx,yy=y+dy;
    if(xx<0||yy<0||xx>=width||yy>=height)continue;
    const q=yy*width+xx;
    if(!filled[q])continue;
    const weight=(dx===0||dy===0)?1:0.7071,k=q*4;
    r+=values[k]*weight;g+=values[k+1]*weight;b+=values[k+2]*weight;total+=weight;
   }
   if(total>0)updates.push([p,Math.round(r/total),Math.round(g/total),Math.round(b/total)]);
  }
  if(!updates.length)break;
  for(const [p,r,g,b] of updates){const k=p*4;values[k]=r;values[k+1]=g;values[k+2]=b;filled[p]=1;}
  remaining-=updates.length;passes++;
 }
 // Blend the expanded outer ring gently; replace the actual brush selection fully.
 for(const p of indices){
  if(!filled[p])continue;
  const x=p%width,y=Math.floor(p/width),k=p*4;
  let distance=3;
  for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){
   const xx=x+dx,yy=y+dy;
   if(xx>=0&&yy>=0&&xx<width&&yy<height&&mask[yy*width+xx])distance=Math.min(distance,Math.hypot(dx,dy));
  }
  const blend=mask[p]?1:Math.max(0,Math.min(1,(3-distance)/2));
  for(let ch=0;ch<3;ch++)output[k+ch]=Math.round(source[k+ch]*(1-blend)+values[k+ch]*blend);
 }
 return new ImageData(output,width,height);
}

export default function RetouchEditor({src,originalSrc,onApply,onClose}){
 const imageCanvas=useRef(null),maskCanvas=useRef(null),maskRef=useRef(null),historyRef=useRef([]);
 const [dimensions,setDimensions]=useState({w:0,h:0,fit:1});
 const [brushSize,setBrushSize]=useState(22),[zoom,setZoom]=useState(1),[hasMask,setHasMask]=useState(false),[busy,setBusy]=useState(false),[compare,setCompare]=useState(false),[revision,setRevision]=useState(0),[currentSrc,setCurrentSrc]=useState(src),[operationError,setOperationError]=useState('');
 useEffect(()=>{let alive=true;loadImage(src).then(img=>{if(!alive)return;const w=img.naturalWidth,h=img.naturalHeight,c=imageCanvas.current,m=maskCanvas.current;if(!c||!m)return;c.width=m.width=w;c.height=m.height=h;c.getContext('2d').drawImage(img,0,0);maskRef.current=new Uint8Array(w*h);historyRef.current=[];const maxW=Math.max(240,Math.min(window.innerWidth-64,900)),maxH=Math.max(240,window.innerHeight*.48);setDimensions({w,h,fit:Math.min(maxW/w,maxH/h,1)});setCurrentSrc(src);setHasMask(false);setRevision(v=>v+1);}).catch(()=>{});return()=>{alive=false};},[src]);
 const scale=dimensions.fit*zoom;
 const redrawMask=()=>{const canvas=maskCanvas.current;if(!canvas||!maskRef.current||!dimensions.w)return;const ctx=canvas.getContext('2d');ctx.clearRect(0,0,dimensions.w,dimensions.h);const overlay=ctx.createImageData(dimensions.w,dimensions.h);for(let i=0;i<maskRef.current.length;i++)if(maskRef.current[i]){const p=i*4;overlay.data[p]=255;overlay.data[p+1]=65;overlay.data[p+2]=45;overlay.data[p+3]=115;}ctx.putImageData(overlay,0,0);};
 useEffect(()=>{redrawMask();},[revision,dimensions]);
 const point=e=>{const r=maskCanvas.current.getBoundingClientRect();return{x:Math.max(0,Math.min(dimensions.w-1,Math.round((e.clientX-r.left)/scale))),y:Math.max(0,Math.min(dimensions.h-1,Math.round((e.clientY-r.top)/scale)))}};
 const paint=e=>{const p=point(e),radius=Math.max(1,brushSize/2),mask=maskRef.current;for(let y=Math.max(0,Math.floor(p.y-radius));y<Math.min(dimensions.h,Math.ceil(p.y+radius));y++)for(let x=Math.max(0,Math.floor(p.x-radius));x<Math.min(dimensions.w,Math.ceil(p.x+radius));x++)if((x-p.x)**2+(y-p.y)**2<=radius*radius)mask[y*dimensions.w+x]=1;setHasMask(true);setRevision(v=>v+1);};
 const start=e=>{if(busy||compare)return;e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);historyRef.current.push(maskRef.current.slice());paint(e)};
 const move=e=>{if(e.buttons===1&&e.currentTarget.hasPointerCapture(e.pointerId))paint(e)};
 const undo=()=>{const previous=historyRef.current.pop();if(!previous)return;maskRef.current=previous;setHasMask(previous.some(Boolean));setRevision(v=>v+1)};
 const clear=()=>{historyRef.current.push(maskRef.current.slice());maskRef.current=new Uint8Array(dimensions.w*dimensions.h);setHasMask(false);setRevision(v=>v+1)};
 const clearSelection=()=>{maskRef.current=new Uint8Array(dimensions.w*dimensions.h);historyRef.current=[];setHasMask(false);setRevision(v=>v+1)};
 const remove=async()=>{if(!hasMask||busy)return;setBusy(true);setOperationError('');try{const c=imageCanvas.current,ctx=c.getContext('2d',{willReadFrequently:true}),result=inpaint(ctx.getImageData(0,0,dimensions.w,dimensions.h),maskRef.current,dimensions.w,dimensions.h);ctx.putImageData(result,0,0);setCurrentSrc(await canvasToDataUrl(c));clearSelection();}catch(error){console.error('Local blemish removal failed',error);setOperationError(error?.message||'تعذرت معالجة هذه الصورة. جرّب تحديداً أصغر.');}finally{setBusy(false)}};
 const restoreMarked=async()=>{if(!hasMask||!originalSrc||busy)return;setBusy(true);try{
  const img=await loadImage(originalSrc),w=dimensions.w,h=dimensions.h;
  let minX=w,minY=h,maxX=-1,maxY=-1;
  for(let i=0;i<maskRef.current.length;i++)if(maskRef.current[i]){const x=i%w,y=Math.floor(i/w);minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);}
  if(maxX<0)throw new Error('No selected area');
  const pad=8,left=Math.max(0,minX-pad),top=Math.max(0,minY-pad),right=Math.min(w,maxX+pad+1),bottom=Math.min(h,maxY+pad+1),rw=right-left,rh=bottom-top;
  const sourceX=left*img.naturalWidth/w,sourceY=top*img.naturalHeight/h,sourceW=rw*img.naturalWidth/w,sourceH=rh*img.naturalHeight/h;
  const patch=document.createElement('canvas');patch.width=rw;patch.height=rh;const pc=patch.getContext('2d',{willReadFrequently:true});pc.drawImage(img,sourceX,sourceY,sourceW,sourceH,0,0,rw,rh);const clean=pc.getImageData(0,0,rw,rh).data;
  const mask=document.createElement('canvas');mask.width=rw;mask.height=rh;const mc=mask.getContext('2d');const alpha=mc.createImageData(rw,rh);
  for(let y=top;y<bottom;y++)for(let x=left;x<right;x++)if(maskRef.current[y*w+x]){const p=((y-top)*rw+x-left)*4;alpha.data[p]=255;alpha.data[p+1]=255;alpha.data[p+2]=255;alpha.data[p+3]=255;}
  mc.putImageData(alpha,0,0);const feather=document.createElement('canvas');feather.width=rw;feather.height=rh;const fc=feather.getContext('2d',{willReadFrequently:true});fc.filter='blur(5px)';fc.drawImage(mask,0,0);const blend=fc.getImageData(0,0,rw,rh).data;
  const c=imageCanvas.current,ctx=c.getContext('2d',{willReadFrequently:true}),current=ctx.getImageData(left,top,rw,rh);
  for(let i=0;i<rw*rh;i++){const amount=blend[i*4+3]/255;if(amount<=0)continue;const p=i*4;for(let ch=0;ch<3;ch++)current.data[p+ch]=Math.round(current.data[p+ch]*(1-amount)+clean[p+ch]*amount);}
  ctx.putImageData(current,left,top);setCurrentSrc(await canvasToDataUrl(c));clearSelection();
 }catch(error){console.error('Restore original details failed',error);}finally{setBusy(false)}};

 const applyResult=async()=>{if(busy)return;const result=currentSrc;if(!result||typeof result!=='string'){setOperationError('لا توجد نتيجة صالحة للاعتماد.');return;}setBusy(true);setOperationError('');try{const verified=await loadImage(result);if(!verified.naturalWidth||!verified.naturalHeight)throw new Error('الصورة الناتجة غير صالحة.');const saved=await onApply(result);if(saved!==true)throw new Error('تعذر حفظ الصورة المعدلة. بقيت الصورة السابقة دون تغيير؛ حاول مرة أخرى.');}catch(error){console.error('Could not apply retouch result',error);setOperationError(error?.message||'تعذر اعتماد النتيجة.');setBusy(false);}};
 const restoreOriginal=async()=>{if(!originalSrc||busy)return;setBusy(true);try{const img=await loadImage(originalSrc),c=imageCanvas.current,m=maskCanvas.current,w=img.naturalWidth,h=img.naturalHeight;c.width=m.width=w;c.height=m.height=h;c.getContext('2d').drawImage(img,0,0);maskRef.current=new Uint8Array(w*h);historyRef.current=[];setDimensions(d=>({...d,w,h,fit:Math.min(Math.max(240,Math.min(window.innerWidth-64,900))/w,Math.max(240,window.innerHeight*.48)/h,1)}));setCurrentSrc(originalSrc);setHasMask(false);setRevision(v=>v+1);}catch(error){console.error(error)}finally{setBusy(false)}};
 return <div className="retouch-editor" onClick={e=>e.stopPropagation()}>
  <div className="retouch-toolbar"><label><Brush size={15}/> حجم الفرشاة <b>{brushSize}px</b></label><input aria-label="حجم الفرشاة" type="range" min="4" max="100" step="2" value={brushSize} onChange={e=>setBrushSize(+e.target.value)}/><button type="button" onClick={()=>setZoom(z=>Math.max(.5,z-.25))} disabled={zoom<=.5}><ZoomOut size={15}/></button><span>{Math.round(zoom*100)}٪</span><button type="button" onClick={()=>setZoom(z=>Math.min(4,z+.25))} disabled={zoom>=4}><ZoomIn size={15}/></button></div>
  {compare?<div className="retouch-compare"><div><small>قبل التعديل</small><img src={src} alt="قبل التعديل"/></div><div><small>بعد التعديل</small><img src={currentSrc} alt="بعد التعديل"/></div></div>:<div className="retouch-stage"><div className="retouch-canvas-stack" style={{width:dimensions.w*scale,height:dimensions.h*scale}}><canvas ref={imageCanvas} style={{width:dimensions.w*scale,height:dimensions.h*scale}}/><canvas ref={maskCanvas} style={{width:dimensions.w*scale,height:dimensions.h*scale,touchAction:'none',cursor:'crosshair'}} onPointerDown={start} onPointerMove={move}/></div></div>}
  {operationError&&<p role="alert" className="muted tiny" style={{color:"#d97757",padding:"8px 10px",border:"1px solid currentColor",borderRadius:8}}>{operationError}</p>}\n   <p className="muted tiny">ارسم فوق العيب أو العين التي تغيّر شكلها. التحديد الأحمر يوضح المنطقة. استعادة التفاصيل تنقل تفاصيل الأصل إلى المنطقة المحددة بانتقال ناعم.</p>
  <div className="retouch-actions"><button type="button" className="secondary" onClick={undo} disabled={!historyRef.current.length}><Undo2 size={15}/> تراجع</button><button type="button" className="secondary" onClick={clear} disabled={!hasMask}><Trash2 size={15}/> مسح التحديد</button><button type="button" className="secondary" onClick={()=>setCompare(v=>!v)}><Eye size={15}/>{compare?'العودة للمحرر':'مقارنة قبل / بعد'}</button><button type="button" className="secondary" onClick={restoreMarked} disabled={!hasMask||busy}><RotateCcw size={15}/> استعادة التفاصيل من الأصل</button><button type="button" className="secondary" onClick={restoreOriginal} disabled={busy}><RotateCcw size={15}/> استعادة الأصل كاملاً</button><button type="button" className="primary" onClick={remove} disabled={!hasMask||busy}>{busy?'جارٍ إزالة العيب…':'إزالة العيب المحدد'}</button><button type="button" className="primary" onClick={applyResult} disabled={busy}>{busy?'جارٍ حفظ النتيجة…':<><Check size={15}/> اعتماد النتيجة</>}</button><button type="button" className="secondary" onClick={onClose}>إغلاق</button></div>
 </div>;
}
