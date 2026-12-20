import { useEffect, useMemo, useRef, useState } from 'react';
import { Stage, Layer, Rect, Text, Image as KImage, Transformer, Ellipse, RegularPolygon, Star, Line, Arrow } from 'react-konva';
import { fitCanvas } from './canvasFit.js';
import { dragCanvasScroll, clampImageWithinFrame, fitImageWithinFrame, touchDragPosition, handleTouchResizePosition, boundTransformBox, clampImageItem, containRectInFrame, imageContentAspect, trimWhiteMargins, orderFrameFillBehind, FRAME_INSET, PHOTO_INSET } from './canvasPan.js';

// Near-white margin bands baked into the photo's own edges (a photo
// of a printed photo on white paper) are not part of the photo
// itself. Analyse a downscaled copy once per image and return the
// content box in natural pixels, so the photo shows at its own
// shape without the baked white bands. Any failure (tainted
// canvas, decode error) falls back to the whole image.
function contentRegion(image) {
  const whole={x:0,y:0,width:image.naturalWidth,height:image.naturalHeight};
  try{
    const k=Math.min(1,256/Math.max(image.naturalWidth,image.naturalHeight));
    const w=Math.max(2,Math.round(image.naturalWidth*k)),h=Math.max(2,Math.round(image.naturalHeight*k));
    const c=document.createElement('canvas');c.width=w;c.height=h;
    const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,0,0,w,h);
    const t=trimWhiteMargins(ctx.getImageData(0,0,w,h).data,w,h);
    return (t.x===0&&t.y===0&&t.width===w&&t.height===h)?whole:{x:t.x/k,y:t.y/k,width:t.width/k,height:t.height/k};
  }catch{return whole;}
}

function useImage(src) {
  const [loaded,setLoaded]=useState({src:null,image:null});
  useEffect(()=>{
    let active=true;
    if(!src){setLoaded({src:null,image:null});return ()=>{active=false;};}
    const img=new window.Image();
    if(/^https?:\/\//i.test(src))img.crossOrigin='anonymous';
    img.onload=()=>{if(active)setLoaded({src,image:img});};
    img.onerror=()=>{if(active)setLoaded({src,image:null});};
    img.src=src;
    return ()=>{active=false;img.onload=null;img.onerror=null;};
  },[src]);
  return loaded.src===src?loaded.image:null;
}
function VectorShape({item,onPick,onPatch,canDrag}) {const common={id:item.id,x:item.x,y:item.y,width:item.width,height:item.height,fill:item.fill||'#e9b94f',fillLinearGradientColorStops:item.gradientStops||undefined,fillLinearGradientStartPoint:item.gradientStops?(item.gradientStart||[0,0]):undefined,fillLinearGradientEndPoint:item.gradientStops?(item.gradientEnd||[item.width,item.height]):undefined,stroke:item.stroke||undefined,strokeWidth:item.strokeWidth||0,shadowColor:item.shadowColor||'#000000',shadowBlur:item.shadowBlur||0,shadowOffsetX:0,shadowOffsetY:Math.round((item.shadowBlur||0)/2),shadowEnabled:(item.shadowBlur||0)>0,opacity:item.opacity??1,rotation:item.rotation||0,locked:!!item.locked,draggable:canDrag&&!item.locked,onClick:onPick,onTap:onPick,onDragEnd:e=>onPatch({x:e.target.x(),y:e.target.y()}),onTransformEnd:e=>{const n=e.target;onPatch({x:n.x(),y:n.y(),width:Math.max(8,n.width()*n.scaleX()),height:Math.max(8,n.height()*n.scaleY()),rotation:n.rotation()});n.scaleX(1);n.scaleY(1);}};if(item.shapeKind==='ellipse')return <Ellipse {...common} radiusX={item.width/2} radiusY={item.height/2}/>;if(item.shapeKind==='triangle')return <RegularPolygon {...common} sides={3} radius={Math.min(item.width,item.height)/1.45}/>;if(item.shapeKind==='star')return <Star {...common} numPoints={5} innerRadius={Math.min(item.width,item.height)*.22} outerRadius={Math.min(item.width,item.height)*.48}/>;if(item.shapeKind==='line')return <Line {...common} points={[0,0,item.width,item.height]} fill="none"/>;if(item.shapeKind==='arrow')return <Arrow {...common} points={[0,0,item.width,item.height]} fill={item.fill||'#e9b94f'} pointerLength={14} pointerWidth={14}/>;return <Rect {...common} cornerRadius={item.radius||0}/>;}
function Picture({item,selected,onPick,onPatch,canvasHeight=300,scale=1,canDrag,geom=null,onLiveGeom=null}) {
  const image=useImage(item.src);
  // Display position is clamped into the board frame, so even a design
  // saved by an older version with the image outside the frame shows it
  // back inside immediately (Hilal 0.2.12: «الصوره تخرج من حواف الإطار
  // وتبتعد خارجا»).
  const fitted=clampImageItem(item,canvasHeight);
  // 0.2.20, Hilal: «يجب ان تكون الصوره بحجمها وشكلها لا بخلفيتها في
  // كامل الاطار» — the photo at its own size and shape, contained
  // whole in the frame; no background-colour rectangle spread over
  // the rest (0.2.19, rejected), no cover crop eating it (0.2.18).
  // A frame-contained photo (including one migrated from a saved
  // cover design) is drawn as the centred contain rect of its
  // trimmed content; around it is the board background itself.
  const contained=!!(fitted.frameContain||fitted.coverFrame||fitted.coverTrim);
  const region=useMemo(()=>(contained||fitted.contentTrim)&&image?contentRegion(image):null,[contained,fitted.contentTrim,image]);
  // 0.2.21: contained size, but the photo SLIDES along the frame's
  // long axis and stays where Hilal puts it («شد الصوره للاسفل في
  // العمودي واليسار او اليمين للأفقي لايعمل») — draw it at its
  // stored position clamped to the slack, not re-centred. Only a
  // migrating cover design starts centred.
  const pos=contained&&region?(()=>{const r=containRectInFrame(region.width,region.height,900,canvasHeight,PHOTO_INSET);const migrating=!!(item.coverFrame||item.coverTrim||item.coverBg);if(migrating)return r;const p=clampImageWithinFrame(fitted.x,fitted.y,r.width,r.height,900,canvasHeight,PHOTO_INSET);return{x:p.x,y:p.y,width:r.width,height:r.height};})()
    :{x:fitted.x,y:fitted.y,width:fitted.width,height:fitted.height};
  const shown=geom||pos;
  const crop=region?{cropX:region.x,cropY:region.y,cropWidth:region.width,cropHeight:region.height}:null;
  // Record the migration silently (no undo step): trimmed content
  // box as fractions of the source, contain geometry, cover flags
  // dropped — so export/print show exactly this, and reopening the
  // design keeps the photo at its own shape in both orientations.
  useEffect(()=>{
    if(!region||!image)return;
    const trim={x:region.x/image.naturalWidth,y:region.y/image.naturalHeight,width:region.width/image.naturalWidth,height:region.height/image.naturalHeight};
    const old=item.contentTrim;
    const trimChanged=!old||Math.abs(old.x-trim.x)>.002||Math.abs(old.y-trim.y)>.002||Math.abs(old.width-trim.width)>.002||Math.abs(old.height-trim.height)>.002;
    if(contained&&(trimChanged||item.coverFrame||item.coverTrim||item.coverBg||!item.frameContain))
      onPatch({contentTrim:trim,frameContain:true,coverFrame:undefined,coverTrim:undefined,coverBg:undefined,x:pos.x,y:pos.y,width:pos.width,height:pos.height},{silent:true});
  },[region]);
  // 0.2.22, Hilal: «وايضا الشد لم ينجح للعمودي والافقي» — Konva's
  // draggable never moved the photo under his finger on the phone,
  // although every geometry simulation passed. The photo therefore
  // drags by its own one-finger touch path: touchstart on the photo
  // records the finger's screen point, window touchmove (passive:
  // false, preventDefault so neither page scroll nor the wrap can
  // steal the gesture) moves the node through touchDragPosition
  // clamped inside the frame, touchend commits the place. Mouse
  // uses the same path. Transformer anchors still resize via Konva.
  const startTouchDrag=e=>{
    if(!canDrag||item.locked)return;
    onPick();
    const node=e.target,stage=node.getStage();
    const t0=e.evt?.touches?.[0];
    const start={x:t0?t0.clientX:e.evt.clientX,y:t0?t0.clientY:e.evt.clientY};
    const orig={x:shown.x,y:shown.y};
    const rect=stage?.container()?.getBoundingClientRect();
    const displayScale=rect&&rect.width>0?rect.width/900:scale;
    let moved=false,last=orig;
    const point=ev=>{const t=ev.touches?.[0]||ev.changedTouches?.[0];return t?{x:t.clientX,y:t.clientY}:{x:ev.clientX,y:ev.clientY};};
    const move=ev=>{
      if(ev.cancelable)ev.preventDefault();
      last=touchDragPosition(start,point(ev),orig,shown.width,shown.height,canvasHeight,displayScale,PHOTO_INSET);
      if(Math.abs(last.x-orig.x)+Math.abs(last.y-orig.y)>0.5)moved=true;
      node.x(last.x);node.y(last.y);node.getLayer()?.batchDraw();
      // 0.2.25, Hilal: «الصوره تخرج من إطار المقابض وترجع اليه».
      // Proven on the rendered surface, tracing every intermediate
      // touchmove: a grab that lands on the photo beside a handle
      // (the visible square is ~4px/2px on his phone, the invisible
      // hit area only ±18px/±13px around it) starts this slide —
      // the node moved imperatively while the handle frame stayed
      // at the stored geometry, so the photo exited the frame step
      // by step and the frame jumped back to it on touchend. The
      // frame and handles now follow the same live geometry in
      // every intermediate step, so photo bounds = frame bounds
      // throughout, wherever the finger lands.
      onLiveGeom&&onLiveGeom({x:last.x,y:last.y,width:shown.width,height:shown.height});
    };
    const end=ev=>{
      window.removeEventListener('touchmove',move);window.removeEventListener('touchend',end);
      window.removeEventListener('touchcancel',end);window.removeEventListener('mousemove',move);
      window.removeEventListener('mouseup',end);
      if(moved)onPatch({x:last.x,y:last.y});
      onLiveGeom&&onLiveGeom(null);
    };
    window.addEventListener('touchmove',move,{passive:false});
    window.addEventListener('touchend',end);window.addEventListener('touchcancel',end);
    window.addEventListener('mousemove',move);window.addEventListener('mouseup',end);
    if(e.evt?.cancelable)e.evt.preventDefault();
  };
  const handlers={onClick:onPick,onTap:onPick,onTouchStart:startTouchDrag,onMouseDown:startTouchDrag,
    onTransformEnd:e=>{const n=e.target,f=fitImageWithinFrame(n.x(),n.y(),Math.max(20,n.width()*n.scaleX()),Math.max(20,n.height()*n.scaleY()),900,canvasHeight);onPatch({x:f.x,y:f.y,width:f.width,height:f.height,rotation:n.rotation()});n.scaleX(1);n.scaleY(1);}};
  if(!image)return null;
  return <KImage id={item.id} image={image} x={shown.x} y={shown.y} width={shown.width} height={shown.height} cropX={crop?crop.cropX:undefined} cropY={crop?crop.cropY:undefined} cropWidth={crop?crop.cropWidth:undefined} cropHeight={crop?crop.cropHeight:undefined} opacity={item.opacity??1} stroke={item.stroke||undefined} strokeWidth={item.strokeWidth||0} shadowColor={item.shadowColor||'#000000'} shadowBlur={item.shadowBlur||0} shadowOffsetX={0} shadowOffsetY={Math.round((item.shadowBlur||0)/2)} shadowEnabled={(item.shadowBlur||0)>0} rotation={item.rotation||0} locked={!!item.locked} draggable={false} {...handlers}/>;
}
export default function DesignCanvas({items,onCommit,selected,setSelected,background='#171411',canvasHeight=300,onNotice}) {
 const stageRef=useRef(null),trRef=useRef(null),wrapRef=useRef(null),panRef=useRef(null),[frame,setFrame]=useState({w:900,h:520}),[zoom,setZoom]=useState(1),[mode,setMode]=useState('move'),[liveGeom,setLiveGeom]=useState(null);
 useEffect(()=>{window.__lawhatiStage=stageRef.current;return()=>{if(window.__lawhatiStage===stageRef.current)delete window.__lawhatiStage};},[]);
 // Measure the wrap's real width (0.2.22): guessing innerWidth-78
 // made the horizontal stage wider than its container, so in RTL
 // flex-centring its left edge overflowed out of the wrap and the
 // photo's left edge was clipped outside the gold frame (Hilal's
 // horizontal screenshot), while the narrow vertical board fit.
 useEffect(()=>{const resize=()=>{const wrapW=wrapRef.current?.clientWidth||0;setFrame({w:Math.max(200,Math.min(900,wrapW||(window.innerWidth<700?window.innerWidth-78:window.innerWidth-470))),h:Math.max(260,Math.min(660,window.innerHeight*.55))});};resize();window.addEventListener('resize',resize);const ro=typeof ResizeObserver!=='undefined'&&wrapRef.current?new ResizeObserver(resize):null;if(ro)ro.observe(wrapRef.current);return()=>{window.removeEventListener('resize',resize);ro?.disconnect();};},[]);
 useEffect(()=>{setZoom(1);},[canvasHeight]);
 // Two clearly separated gestures (0.2.13). Hilal, zoomed in, dragged to
 // reach the bottom of the frame and the image element itself was
 // dragged down with him, so the remaining bottom never appeared:
 // «عند تريد ان تصل الى أسفل الإطار الصوره تتحرك معك للاسفل ولا ترى
 // الجزء السفلي الباقي». Zooming in therefore switches to view-pan
 // mode («تحريك العرض»): dragging anywhere — including on the image —
 // moves the viewport over the enlarged board and reveals the rest,
 // while every element stays exactly where it is inside the board.
 // «تحريك العنصر» is the explicit other mode for moving/resizing an
 // element, bounded at the frame edges. Back at 100% the whole board
 // is visible, so element-move is the mode again.
 useEffect(()=>{setMode(zoom>1?'pan':'move');},[zoom]);
 // 0.2.14: while zoomed there is no element-move at all — Hilal's spec
 // is that the image stays fixed inside the frame, grows with the
 // frame zoom, and returns to exactly its pre-zoom place on zoom-out.
 // (In 0.2.13 «تحريك العنصر» stayed tappable while zoomed, and anchor
 // resizing could grow the image past the frame edges.) Zoom only
 // scales the stage; stored item geometry is never touched by it.
 const panMode=zoom>1;
 useEffect(()=>{const stage=stageRef.current;if(!stage||!trRef.current)return;const selItem=items.find(it=>it.id===selected);const node=panMode||selItem?.type==='image'?null:stage.findOne('#'+selected);trRef.current.nodes(node&&!node.attrs.locked?[node]:[]);trRef.current.getLayer()?.batchDraw();},[selected,items,panMode]);
 // Fit the whole board inside the preview frame in both directions
 // (0.2.11): a vertical board used to scale to screen width and stretch
 // far beyond the screen. Zoom enlarges from that fitted size.
 const fit=fitCanvas(frame.w,frame.h,canvasHeight), scale=fit.scale*zoom;
 const patch=(id,p,opts)=>{const next=items.map(x=>{if(x.id!==id)return x;let merged={...x,...p};if(merged.type==='image'){// Dragging a frame-contained photo slides it along the frame and keeps frameContain, so its place survives save/reopen and orientation change re-contains it clamped (0.2.21). Resizing makes it an ordinary placed image at that size (still clamped inside the frame); the silent migration patch is exempt.
 if(!opts?.silent&&('width' in p||'height' in p))merged={...merged,frameContain:undefined,containFrameHeight:undefined,coverFrame:undefined,coverTrim:undefined,coverBg:undefined,contentTrim:merged.contentTrim||x.coverTrim};
 merged=clampImageItem(merged,canvasHeight);}return merged;});if(next.some((x,i)=>JSON.stringify(x)!==JSON.stringify(items[i])))onCommit(next,undefined,opts);};
 // Grab-pan the viewport: dragging moves the board WITH the finger
 // (native scrolling moved it against the finger), clamped at the
 // frame edges so over-drag stops exactly at the edge and the bottom
 // of the board can be reached and seen whole. In pan mode the press
 // may land on any element — elements are not draggable then, so the
 // image cannot be pulled out of place while revealing the rest.
 const evtPoint=e=>{const t=e.evt?.touches?.[0]||e.evt?.changedTouches?.[0];return t?{x:t.clientX,y:t.clientY}:{x:e.evt?.clientX??0,y:e.evt?.clientY??0};};
 const startPan=e=>{const onStage=e.target===e.target.getStage();if(!panMode){if(onStage)setSelected(null);return;}const p=evtPoint(e),w=wrapRef.current;panRef.current={startX:p.x,startY:p.y,left:w?w.scrollLeft:0,top:w?w.scrollTop:0,moved:false,onStage};};
 const movePan=e=>{const pan=panRef.current,w=wrapRef.current;if(!pan||!w)return;const dx=e.clientX-pan.startX,dy=e.clientY-pan.startY;if(Math.abs(dx)+Math.abs(dy)>4)pan.moved=true;const next=dragCanvasScroll(pan,dx,dy,{maxLeft:w.scrollWidth-w.clientWidth,maxTop:w.scrollHeight-w.clientHeight,rtl:getComputedStyle(w).direction==='rtl'});w.scrollLeft=next.left;w.scrollTop=next.top;};
 const endPan=()=>{const pan=panRef.current;panRef.current=null;if(pan&&!pan.moved&&pan.onStage)setSelected(null);};
 const selectedItem=items.find(it=>it.id===selected);
 const selectedAspect=selectedItem?.type==='image'?(()=>{const a=imageContentAspect(selectedItem);return a?a.width/a.height:(selectedItem.height?selectedItem.width/selectedItem.height:undefined);})():undefined;
 // touchAction:'none' at every zoom: with 'auto' the browser's
 // native scroll steals the touch drag on the photo itself
 // (vertical pull = page scroll, horizontal pull = wrap scroll),
 // so the element never slides on the phone (0.2.21). The page
 // still scrolls from outside the canvas.

 // 0.2.23, Hilal: «تحريك المقابض لايعمل في الافقي والعمودي».
 // Konva Transformer anchors are 10 logical units; at the fitted
 // stage scale (~0.38 horizontal, ~0.16 vertical) that is a
 // 4px/2px touch target no finger can grab. Image handles get
 // the photo's own touch path (0.2.22): large invisible hit
 // rects with a visible square, window touchmove passive:false,
 // geometry through handleTouchResizePosition (aspect-locked,
 // opposite edge anchored, capped inside the gold frame).
 const selectedGeom=selectedItem?.type==='image'?(liveGeom||(()=>{const c=clampImageItem(selectedItem,canvasHeight);return{x:c.x,y:c.y,width:c.width,height:c.height};})()):null;
 const startHandleDrag=(handle)=>(e)=>{
   if(panMode||selectedItem?.locked)return;
   e.cancelBubble=true;
   const stage=stageRef.current;
   const t0=e.evt?.touches?.[0];
   const start={x:t0?t0.clientX:e.evt.clientX,y:t0?t0.clientY:e.evt.clientY};
   const orig={...selectedGeom};
   const rect=stage?.container()?.getBoundingClientRect();
   const displayScale=rect&&rect.width>0?rect.width/900:scale;
   const aspect=selectedAspect||orig.width/orig.height;
   let last=orig,moved=false,noticed=false;
   const point=ev=>{const t=ev.touches?.[0]||ev.changedTouches?.[0];return t?{x:t.clientX,y:t.clientY}:{x:ev.clientX,y:ev.clientY};};
   const move=ev=>{
     if(ev.cancelable)ev.preventDefault();
     last=handleTouchResizePosition(start,point(ev),orig,handle,aspect,canvasHeight,displayScale,PHOTO_INSET);
     if(Math.abs(last.width-orig.width)+Math.abs(last.height-orig.height)>0.5)moved=true;
     // 0.2.24 proven root (real bundle, touch at the visible handle,
     // both orientations): shrink works, but a contained photo is
     // already at the largest size inside the gold frame, so an
     // outward pull was capped back to exactly the original size —
     // zero response, read as «المقابض لايعمل». Say so instead of
     // silence; shrinking, then enlarging back to the frame, works.
     const sx=handle.includes('left')?-1:handle.includes('right')?1:0;
     const sy=handle.includes('top')?-1:handle.includes('bottom')?1:0;
     const outward=sx*(point(ev).x-start.x)+sy*(point(ev).y-start.y);
     if(!noticed&&outward>10&&Math.abs(last.width-orig.width)+Math.abs(last.height-orig.height)<=0.5){noticed=true;onNotice&&onNotice('الصورة في أكبر مقاس داخل الإطار؛ اسحب المقبض للداخل لتصغيرها',3500);}
     setLiveGeom(last);
   };
   const end=()=>{
     window.removeEventListener('touchmove',move);window.removeEventListener('touchend',end);
     window.removeEventListener('touchcancel',end);window.removeEventListener('mousemove',move);
     window.removeEventListener('mouseup',end);
     // Commit first, then clear the live geometry, so no frame is
     // ever drawn back at the pre-drag geometry (no rebound).
     if(moved)patch(selectedItem.id,{x:last.x,y:last.y,width:last.width,height:last.height});
     setLiveGeom(null);
   };
   window.addEventListener('touchmove',move,{passive:false});
   window.addEventListener('touchend',end);window.addEventListener('touchcancel',end);
   window.addEventListener('mousemove',move);window.addEventListener('mouseup',end);
   if(e.evt?.cancelable)e.evt.preventDefault();
 };
 const handleDefs=selectedGeom&&!panMode?[
   ['top-left',selectedGeom.x,selectedGeom.y],['top-right',selectedGeom.x+selectedGeom.width,selectedGeom.y],
   ['bottom-left',selectedGeom.x,selectedGeom.y+selectedGeom.height],['bottom-right',selectedGeom.x+selectedGeom.width,selectedGeom.y+selectedGeom.height],
   ['top-center',selectedGeom.x+selectedGeom.width/2,selectedGeom.y],['bottom-center',selectedGeom.x+selectedGeom.width/2,selectedGeom.y+selectedGeom.height],
   ['middle-left',selectedGeom.x,selectedGeom.y+selectedGeom.height/2],['middle-right',selectedGeom.x+selectedGeom.width,selectedGeom.y+selectedGeom.height/2],
 ]:[];
 // Invisible hit area only (visible square stays the previous size
 // Hilal ordered back): 48 screen px, uncapped by orientation, so a
 // finger aiming at the tiny visible square lands on the handle —
 // at 36px capped to 160 logical the vertical half-area was ~13px
 // and his grabs fell on the photo beside the handle (0.2.25).
 const hitSize=Math.max(90,48/scale);
 const anchorVisual=10; // Hilal 0.2.24: «ارجاع المقابض الى الحجم السابق» — visible square back to the pre-0.2.23 size (Transformer default anchorSize 10); only the invisible hit area stays finger-sized.
 const modeBtn=(value,label,disabled)=><button type="button" className="secondary" aria-pressed={mode===value} disabled={disabled} onClick={()=>setMode(value)} style={{minWidth:44,fontSize:12,lineHeight:1.4,padding:'6px 10px',...(mode===value?{background:'#e9b94f',color:'#171411',fontWeight:'bold'}:{})}}>{label}</button>;
 return <div><div style={{display:'flex',justifyContent:'center',alignItems:'center',gap:12,marginBottom:8,flexWrap:'wrap'}}><button type="button" className="secondary" aria-label="تصغير اللوحة" disabled={zoom<=1} onClick={()=>setZoom(z=>Math.max(1,Math.round((z-.25)*100)/100))} style={{minWidth:44,fontSize:20,lineHeight:1}}>−</button><b style={{minWidth:52,textAlign:'center',fontSize:12}}>{Math.round(zoom*100)}٪</b><button type="button" className="secondary" aria-label="تكبير اللوحة" disabled={zoom>=4} onClick={()=>setZoom(z=>Math.min(4,Math.round((z+.25)*100)/100))} style={{minWidth:44,fontSize:20,lineHeight:1}}>+</button>{modeBtn('pan','تحريك العرض',zoom<=1)}{modeBtn('move','تحريك العنصر',zoom>1)}</div><div ref={wrapRef} className="konva-wrap" onPointerMove={movePan} onPointerUp={endPan} onPointerCancel={endPan} style={{overflow:'auto',justifyContent:zoom>1?'flex-start':'center',maxHeight:frame.h+16,touchAction:'none',cursor:panMode?'grab':'default'}}><Stage ref={stageRef} width={Math.round(900*scale)} height={Math.round(canvasHeight*scale)} scaleX={scale} scaleY={scale} onMouseDown={startPan} onTouchStart={startPan}>
 {/* Items are clipped to the board frame: nothing renders outside it,
     whatever a stored position says. The gold frame lives on the layer
     above the items, so a moving image can never cover/hide it
     (Hilal: «الصوره تتحرك والاطار يختفي»). */}
 <Layer clipX={0} clipY={0} clipWidth={900} clipHeight={canvasHeight}><Rect width={900} height={canvasHeight} fill={background} listening={false}/>
 {orderFrameFillBehind(items,canvasHeight).filter(it=>!it.hidden).map(it=>it.type==='image'?<Picture key={it.id} item={it} selected={selected===it.id} canvasHeight={canvasHeight} scale={scale} canDrag={!panMode} geom={selected===it.id?liveGeom:null} onLiveGeom={setLiveGeom} onPick={()=>setSelected(it.id)} onPatch={(p,opts)=>patch(it.id,p,opts)}/>:it.type==='shape'?<VectorShape key={it.id} item={it} canDrag={!panMode} onPick={()=>setSelected(it.id)} onPatch={p=>patch(it.id,p)}/>:<Text key={it.id} id={it.id} x={it.x} y={it.y} width={it.width} text={it.text} fontSize={it.fontSize} fontFamily={it.fontFamily||'Tahoma'} fontStyle={it.bold?'bold':'normal'} lineHeight={it.lineHeight||1.2} letterSpacing={it.letterSpacing||0} fill={it.fill} opacity={it.opacity??1} stroke={it.stroke||undefined} strokeWidth={it.strokeWidth||0} shadowColor={it.shadowColor||'#000000'} shadowBlur={it.shadowBlur||0} shadowOffsetX={0} shadowOffsetY={Math.round((it.shadowBlur||0)/2)} shadowEnabled={(it.shadowBlur||0)>0} rotation={it.rotation||0} locked={!!it.locked} align={it.align||'center'} draggable={!panMode&&!it.locked} onClick={()=>setSelected(it.id)} onTap={()=>setSelected(it.id)} onDragEnd={e=>patch(it.id,{x:e.target.x(),y:e.target.y()})} onTransformEnd={e=>{const n=e.target;patch(it.id,{x:n.x(),y:n.y(),width:Math.max(50,n.width()*n.scaleX()),fontSize:Math.max(12,n.fontSize()*n.scaleY()),rotation:n.rotation()});n.scaleX(1);n.scaleY(1);}}/>)}
 </Layer>
 <Layer><Rect x={FRAME_INSET} y={FRAME_INSET} width={900-2*FRAME_INSET} height={canvasHeight-2*FRAME_INSET} stroke="#e9b94f" strokeWidth={5} cornerRadius={15} listening={false}/>
 <Transformer ref={trRef} rotateEnabled={selectedItem?.type!=='image'} enabledAnchors={selectedItem?.type==='image'?[]:undefined} anchorSize={10} keepRatio={selectedItem?.type==='image'} borderStroke="#e9b94f" anchorStroke="#e9b94f" anchorFill="#171411" boundBoxFunc={(oldBox,newBox)=>boundTransformBox(oldBox,newBox,scale,canvasHeight,selectedAspect)}/>
 {selectedGeom&&!panMode&&<Rect x={selectedGeom.x} y={selectedGeom.y} width={selectedGeom.width} height={selectedGeom.height} stroke="#e9b94f" strokeWidth={Math.max(2,2/scale)} listening={false}/>}
 {handleDefs.map(([name,hx,hy])=><Rect key={name} x={hx-hitSize/2} y={hy-hitSize/2} width={hitSize} height={hitSize} fill="rgba(0,0,0,0)" onTouchStart={startHandleDrag(name)} onMouseDown={startHandleDrag(name)}/>)}
 {handleDefs.map(([name,hx,hy])=><Rect key={name+'-v'} x={hx-anchorVisual/2} y={hy-anchorVisual/2} width={anchorVisual} height={anchorVisual} fill="#171411" stroke="#e9b94f" strokeWidth={Math.max(2,3/scale)} listening={false}/>)}
 </Layer></Stage></div></div>;
}
