import {useEffect,useRef,useState} from 'react';
import {Brush,Undo2,ZoomIn,ZoomOut,Eye,Check,RotateCcw,Trash2} from 'lucide-react';

const loadImage=src=>new Promise((resolve,reject)=>{const image=new Image();image.onload=()=>resolve(image);image.onerror=reject;image.src=src;});

function inpaint(imageData,mask,width,height){
 // Conservative harmonic fill: keep all unmasked pixels fixed and solve only
 // inside the selected region. Jacobi buffers prevent newly filled pixels
 // from cascading across the whole mask in a single pass.
 const source=imageData.data;
 let minX=width,minY=height,maxX=-1,maxY=-1;
 for(let i=0;i<mask.length;i++)if(mask[i]){
  const x=i%width,y=Math.floor(i/width);
  minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);
 }
 if(maxX<0)return new ImageData(new Uint8ClampedArray(source),width,height);
 // A one-pixel expansion softens brush-edge seams without flooding a large area.
 const region=new Uint8Array(mask);
 for(let y=Math.max(1,minY-1);y<=Math.min(height-2,maxY+1);y++)for(let x=Math.max(1,minX-1);x<=Math.min(width-2,maxX+1);x++){
  const p=y*width+x;
  if(mask[p]||mask[p-1]||mask[p+1]||mask[p-width]||mask[p+width])region[p]=1;
 }
 let left=width,top=height,right=0,bottom=0,area=0;
 for(let y=Math.max(1,minY-1);y<=Math.min(height-2,maxY+1);y++)for(let x=Math.max(1,minX-1);x<=Math.min(width-2,maxX+1);x++)if(region[y*width+x]){
  left=Math.min(left,x);top=Math.min(top,y);right=Math.max(right,x);bottom=Math.max(bottom,y);area++;
 }
 if(!area)return new ImageData(new Uint8ClampedArray(source),width,height);
 const current=new Float32Array(source.length),next=new Float32Array(source.length);
 current.set(source);next.set(source);
 // Small blemishes converge quickly; cap work for mobile devices.
 const span=Math.max(right-left+1,bottom-top+1);
 const iterations=Math.min(320,Math.max(80,span*2));
 for(let round=0;round<iterations;round++){
  next.set(current);
  let maxDelta=0;
  for(let y=top;y<=bottom;y++)for(let x=left;x<=right;x++){
   const p=y*width+x;if(!region[p])continue;
   const q=p*4;
   for(let ch=0;ch<3;ch++){
    const value=(current[(p-1)*4+ch]+current[(p+1)*4+ch]+current[(p-width)*4+ch]+current[(p+width)*4+ch])*.25;
    maxDelta=Math.max(maxDelta,Math.abs(value-current[q+ch]));
    next[q+ch]=value;
   }
  }
  current.set(next);
  if(round>24&&maxDelta<.08)break;
 }
 const output=new Uint8ClampedArray(source);
 // Feather only the very edge of the painted mask to avoid a hard cut.
 for(let y=top;y<=bottom;y++)for(let x=left;x<=right;x++){
  const p=y*width+x;if(!region[p])continue;
  const q=p*4;
  const selected=mask[p]?1:0;
  let edge=0;
  if(!selected)edge=.48;
  const amount=selected?1:edge;
  for(let ch=0;ch<3;ch++)output[q+ch]=Math.round(source[q+ch]*(1-amount)+current[q+ch]*amount);
 }
 return new ImageData(output,width,height);
}

export default function RetouchEditor({src,originalSrc,onApply,onClose}){
 const imageCanvas=useRef(null),maskCanvas=useRef(null),maskRef=useRef(null),historyRef=useRef([]);
 const [dimensions,setDimensions]=useState({w:0,h:0,fit:1});
 const [brushSize,setBrushSize]=useState(22),[zoom,setZoom]=useState(1),[hasMask,setHasMask]=useState(false),[busy,setBusy]=useState(false),[compare,setCompare]=useState(false),[revision,setRevision]=useState(0),[currentSrc,setCurrentSrc]=useState(src);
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
 const remove=async()=>{if(!hasMask||busy)return;setBusy(true);try{const c=imageCanvas.current,ctx=c.getContext('2d',{willReadFrequently:true}),result=inpaint(ctx.getImageData(0,0,dimensions.w,dimensions.h),maskRef.current,dimensions.w,dimensions.h);ctx.putImageData(result,0,0);setCurrentSrc(c.toDataURL('image/png'));clearSelection();}catch(error){console.error('Local blemish removal failed',error);}finally{setBusy(false)}};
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
  ctx.putImageData(current,left,top);setCurrentSrc(c.toDataURL('image/png'));clearSelection();
 }catch(error){console.error('Restore original details failed',error);}finally{setBusy(false)}};

 const restoreOriginal=async()=>{if(!originalSrc||busy)return;setBusy(true);try{const img=await loadImage(originalSrc),c=imageCanvas.current,m=maskCanvas.current,w=img.naturalWidth,h=img.naturalHeight;c.width=m.width=w;c.height=m.height=h;c.getContext('2d').drawImage(img,0,0);maskRef.current=new Uint8Array(w*h);historyRef.current=[];setDimensions(d=>({...d,w,h,fit:Math.min(Math.max(240,Math.min(window.innerWidth-64,900))/w,Math.max(240,window.innerHeight*.48)/h,1)}));setCurrentSrc(originalSrc);setHasMask(false);setRevision(v=>v+1);}catch(error){console.error(error)}finally{setBusy(false)}};
 return <div className="retouch-editor" onClick={e=>e.stopPropagation()}>
  <div className="retouch-toolbar"><label><Brush size={15}/> حجم الفرشاة <b>{brushSize}px</b></label><input aria-label="حجم الفرشاة" type="range" min="4" max="100" step="2" value={brushSize} onChange={e=>setBrushSize(+e.target.value)}/><button type="button" onClick={()=>setZoom(z=>Math.max(.5,z-.25))} disabled={zoom<=.5}><ZoomOut size={15}/></button><span>{Math.round(zoom*100)}٪</span><button type="button" onClick={()=>setZoom(z=>Math.min(4,z+.25))} disabled={zoom>=4}><ZoomIn size={15}/></button></div>
  {compare?<div className="retouch-compare"><div><small>قبل التعديل</small><img src={src} alt="قبل التعديل"/></div><div><small>بعد التعديل</small><img src={currentSrc} alt="بعد التعديل"/></div></div>:<div className="retouch-stage"><div className="retouch-canvas-stack" style={{width:dimensions.w*scale,height:dimensions.h*scale}}><canvas ref={imageCanvas} style={{width:dimensions.w*scale,height:dimensions.h*scale}}/><canvas ref={maskCanvas} style={{width:dimensions.w*scale,height:dimensions.h*scale,touchAction:'none',cursor:'crosshair'}} onPointerDown={start} onPointerMove={move}/></div></div>}
  <p className="muted tiny">ارسم فوق العيب أو العين التي تغيّر شكلها. التحديد الأحمر يوضح المنطقة. استعادة التفاصيل تنقل تفاصيل الأصل إلى المنطقة المحددة بانتقال ناعم.</p>
  <div className="retouch-actions"><button type="button" className="secondary" onClick={undo} disabled={!historyRef.current.length}><Undo2 size={15}/> تراجع</button><button type="button" className="secondary" onClick={clear} disabled={!hasMask}><Trash2 size={15}/> مسح التحديد</button><button type="button" className="secondary" onClick={()=>setCompare(v=>!v)}><Eye size={15}/>{compare?'العودة للمحرر':'مقارنة قبل / بعد'}</button><button type="button" className="secondary" onClick={restoreMarked} disabled={!hasMask||busy}><RotateCcw size={15}/> استعادة التفاصيل من الأصل</button><button type="button" className="secondary" onClick={restoreOriginal} disabled={busy}><RotateCcw size={15}/> استعادة الأصل كاملاً</button><button type="button" className="primary" onClick={remove} disabled={!hasMask||busy}>{busy?'جارٍ إزالة العيب…':'إزالة العيب المحدد'}</button><button type="button" className="primary" onClick={()=>onApply(currentSrc)} disabled={busy}><Check size={15}/> اعتماد النتيجة</button><button type="button" className="secondary" onClick={onClose}>إغلاق</button></div>
 </div>;
}
