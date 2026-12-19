import {useEffect,useRef,useState} from 'react';
import {Brush,Undo2,ZoomIn,ZoomOut,Eye,Check,RotateCcw,Trash2} from 'lucide-react';

function loadImage(src){
 return new Promise((resolve,reject)=>{const image=new Image();image.onload=()=>resolve(image);image.onerror=reject;image.src=src;});
}

function inpaint(imageData,mask,width,height){
 const source=imageData.data;
 const result=new Uint8ClampedArray(source);
 const active=new Uint8Array(mask);
 // Expand the selected area slightly to avoid leaving a dark fringe.
 const expanded=new Uint8Array(mask);
 for(let y=Math.max(1,minY-1);y<Math.min(height-1,maxY+2);y++)for(let x=Math.max(1,minX-1);x<Math.min(width-1,maxX+2);x++){
  const i=y*width+x;
  if(mask[i]){expanded[i]=1;expanded[i-1]=1;expanded[i+1]=1;expanded[i-width]=1;expanded[i+width]=1;}
 }
 let remaining=0,minX=width,minY=height,maxX=0,maxY=0;
 for(let i=0;i<expanded.length;i++)if(expanded[i]){active[i]=1;remaining++;const x=i%width,y=Math.floor(i/width);minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);}
 // Propagate color inward from the unselected boundary, layer by layer.
 let rounds=0;
 while(remaining&&rounds<Math.max(width,height)){
  const updates=[];
  for(let y=1;y<height-1;y++)for(let x=1;x<width-1;x++){
   const p=y*width+x;if(!active[p])continue;
   let rr=0,gg=0,bb=0,weight=0;
   for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
    if(!dx&&!dy)continue;
    const q=(y+dy)*width+x+dx;
    if(active[q])continue;
    const w=(dx===0||dy===0)?1:0.7071;
    rr+=result[q*4]*w;gg+=result[q*4+1]*w;bb+=result[q*4+2]*w;weight+=w;
   }
   if(weight){updates.push([p,rr/weight,gg/weight,bb/weight]);}
  }
  if(!updates.length)break;
  for(const [p,r,g,b] of updates){result[p*4]=r;result[p*4+1]=g;result[p*4+2]=b;active[p]=0;remaining--;}
  rounds++;
 }
 const output=new ImageData(result,width,height);
 return output;
}

export default function RetouchEditor({src,originalSrc,onApply,onClose}){
 const imageCanvas=useRef(null),maskCanvas=useRef(null),stageRef=useRef(null),imageRef=useRef(null),maskRef=useRef(null),historyRef=useRef([]);
 const [dimensions,setDimensions]=useState({w:0,h:0,fit:1});
 const [brushSize,setBrushSize]=useState(22),[zoom,setZoom]=useState(1),[hasMask,setHasMask]=useState(false),[busy,setBusy]=useState(false),[compare,setCompare]=useState(false),[revision,setRevision]=useState(0);
 const [currentSrc,setCurrentSrc]=useState(src);
 useEffect(()=>{
  let alive=true;
  loadImage(src).then(img=>{if(!alive)return;imageRef.current=img;const w=img.naturalWidth,h=img.naturalHeight;const canvas=imageCanvas.current,mask=maskCanvas.current;if(!canvas||!mask)return;canvas.width=mask.width=w;canvas.height=mask.height=h;canvas.getContext('2d').drawImage(img,0,0);mask.getContext('2d').clearRect(0,0,w,h);maskRef.current=new Uint8Array(w*h);historyRef.current=[];const maxW=Math.max(240,Math.min(window.innerWidth-64,900)),maxH=Math.max(240,window.innerHeight*.48);setDimensions({w,h,fit:Math.min(maxW/w,maxH/h,1)});setCurrentSrc(src);setHasMask(false);setRevision(v=>v+1);}).catch(()=>{});
  return()=>{alive=false;};
 },[src]);
 const scale=dimensions.fit*zoom;
 const redrawMask=()=>{const canvas=maskCanvas.current;if(!canvas||!maskRef.current)return;const ctx=canvas.getContext('2d');const {w,h}=dimensions;const overlay=ctx.createImageData(w,h);for(let i=0;i<maskRef.current.length;i++)if(maskRef.current[i]){const p=i*4;overlay.data[p]=255;overlay.data[p+1]=65;overlay.data[p+2]=45;overlay.data[p+3]=115;}ctx.putImageData(overlay,0,0);};
 useEffect(()=>{redrawMask();},[revision,dimensions]);
 const point=e=>{const r=maskCanvas.current.getBoundingClientRect();return {x:Math.max(0,Math.min(dimensions.w-1,Math.round((e.clientX-r.left)/scale))),y:Math.max(0,Math.min(dimensions.h-1,Math.round((e.clientY-r.top)/scale)))};};
 const paint=(e)=>{const p=point(e),radius=Math.max(1,brushSize/2);const mask=maskRef.current;for(let y=Math.max(0,Math.floor(p.y-radius));y<Math.min(dimensions.h,Math.ceil(p.y+radius));y++)for(let x=Math.max(0,Math.floor(p.x-radius));x<Math.min(dimensions.w,Math.ceil(p.x+radius));x++){if((x-p.x)**2+(y-p.y)**2<=radius*radius)mask[y*dimensions.w+x]=1;}const ctx=maskCanvas.current.getContext('2d');ctx.fillStyle='rgba(255,65,45,.45)';ctx.beginPath();ctx.arc(p.x,p.y,radius,0,Math.PI*2);ctx.fill();setHasMask(true);};
 const start=e=>{if(busy||compare)return;e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);historyRef.current.push(maskRef.current.slice());paint(e);};
 const move=e=>{if(e.buttons===1&&e.currentTarget.hasPointerCapture(e.pointerId))paint(e);};
 const undo=()=>{const previous=historyRef.current.pop();if(!previous)return;maskRef.current=previous;setHasMask(previous.some(Boolean));setRevision(v=>v+1);};
 const clear=()=>{historyRef.current.push(maskRef.current.slice());maskRef.current=new Uint8Array(dimensions.w*dimensions.h);setHasMask(false);setRevision(v=>v+1);};
 const remove=async()=>{if(!hasMask||busy)return;setBusy(true);try{const canvas=imageCanvas.current,ctx=canvas.getContext('2d',{willReadFrequently:true});const pixels=ctx.getImageData(0,0,dimensions.w,dimensions.h);const result=inpaint(pixels,maskRef.current,dimensions.w,dimensions.h);ctx.putImageData(result,0,0);const data=canvas.toDataURL('image/png');setCurrentSrc(data);maskRef.current=new Uint8Array(dimensions.w*dimensions.h);historyRef.current=[];setHasMask(false);setRevision(v=>v+1);}catch(error){console.error('Local blemish removal failed',error);}finally{setBusy(false);}};
 const restoreMarked=async()=>{if(!hasMask||!originalSrc||busy)return;setBusy(true);try{const img=await loadImage(originalSrc);const restoreCanvas=document.createElement('canvas');restoreCanvas.width=dimensions.w;restoreCanvas.height=dimensions.h;const restoreCtx=restoreCanvas.getContext('2d',{willReadFrequently:true});restoreCtx.drawImage(img,0,0,dimensions.w,dimensions.h);const clean=restoreCtx.getImageData(0,0,dimensions.w,dimensions.h).data;const canvas=imageCanvas.current,ctx=canvas.getContext('2d',{willReadFrequently:true}),current=ctx.getImageData(0,0,dimensions.w,dimensions.h);for(let i=0;i<maskRef.current.length;i++)if(maskRef.current[i]){const p=i*4;current.data[p]=clean[p];current.data[p+1]=clean[p+1];current.data[p+2]=clean[p+2];current.data[p+3]=clean[p+3];}ctx.putImageData(current,0,0);setCurrentSrc(canvas.toDataURL('image/png'));maskRef.current=new Uint8Array(dimensions.w*dimensions.h);historyRef.current=[];setHasMask(false);setRevision(v=>v+1);}catch(error){console.error(error);}finally{setBusy(false);}};
 const restoreOriginal=async()=>{if(!originalSrc||busy)return;setBusy(true);try{const img=await loadImage(originalSrc);const canvas=imageCanvas.current;canvas.width=img.naturalWidth;canvas.height=img.naturalHeight;canvas.getContext('2d').drawImage(img,0,0);maskCanvas.current.width=img.naturalWidth;maskCanvas.current.height=img.naturalHeight;maskRef.current=new Uint8Array(img.naturalWidth*img.naturalHeight);historyRef.current=[];setDimensions(d=>({...d,w:img.naturalWidth,h:img.naturalHeight,fit:Math.min(Math.max(240,Math.min(window.innerWidth-64,900))/img.naturalWidth,Math.max(240,window.innerHeight*.48)/img.naturalHeight,1)}));setCurrentSrc(originalSrc);setHasMask(false);setRevision(v=>v+1);}catch(error){console.error(error);}finally{setBusy(false);}};
 const showCompare=async()=>{if(compare){setCompare(false);return;}setCompare(true);};
 return <div className="retouch-editor" onClick={e=>e.stopPropagation()}>
  <div className="retouch-toolbar">
   <label><Brush size={15}/> حجم الفرشاة <b>{brushSize}px</b></label>
   <input aria-label="حجم الفرشاة" type="range" min="4" max="100" step="2" value={brushSize} onChange={e=>setBrushSize(+e.target.value)}/>
   <button type="button" onClick={()=>setZoom(z=>Math.max(.5,z-.25))} disabled={zoom<=.5}><ZoomOut size={15}/></button><span>{Math.round(zoom*100)}٪</span><button type="button" onClick={()=>setZoom(z=>Math.min(4,z+.25))} disabled={zoom>=4}><ZoomIn size={15}/></button>
  </div>
  {compare?<div className="retouch-compare"><div><small>قبل التعديل</small><img src={src} alt="قبل إزالة العيوب"/></div><div><small>بعد التعديل</small><img src={currentSrc} alt="بعد إزالة العيوب"/></div></div>:<div className="retouch-stage" ref={stageRef}><div className="retouch-canvas-stack" style={{width:dimensions.w*scale,height:dimensions.h*scale}}><canvas ref={imageCanvas} style={{width:dimensions.w*scale,height:dimensions.h*scale}}/><canvas ref={maskCanvas} style={{width:dimensions.w*scale,height:dimensions.h*scale,touchAction:'none',cursor:'crosshair'}} onPointerDown={start} onPointerMove={move}/></div></div>}
  <p className="muted tiny">ارسم فوق البقعة أو الشائبة فقط. استخدم التكبير لتحديد أدق؛ التحديد الأحمر يوضح المنطقة التي ستُعالج.</p>
  <div className="retouch-actions">
   <button type="button" className="secondary" onClick={undo} disabled={!historyRef.current.length}><Undo2 size={15}/> تراجع عن التحديد</button>
   <button type="button" className="secondary" onClick={clear} disabled={!hasMask}><Trash2 size={15}/> مسح التحديد</button>
   <button type="button" className="secondary" onClick={showCompare}><Eye size={15}/>{compare?'العودة للمحرر':'مقارنة قبل / بعد'}</button>
   <button type="button" className="secondary" onClick={restoreMarked} disabled={!hasMask||busy}><RotateCcw size={15}/> استعادة المنطقة المحددة</button><button type="button" className="secondary" onClick={restoreOriginal} disabled={busy}><RotateCcw size={15}/> استعادة المحسّنة الأصلية</button>
   <button type="button" className="primary" onClick={remove} disabled={!hasMask||busy}>{busy?'جارٍ إزالة العيب…':'إزالة العيب المحدد'}</button>
   <button type="button" className="primary" onClick={()=>onApply(currentSrc)} disabled={busy}><Check size={15}/> اعتماد النتيجة</button>
   <button type="button" className="secondary" onClick={onClose}>إغلاق</button>
  </div>
 </div>;
}
