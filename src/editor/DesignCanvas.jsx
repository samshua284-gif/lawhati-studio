import { useEffect, useMemo, useRef, useState } from 'react';
import { Stage, Layer, Rect, Text, Image as KImage, Transformer, Ellipse, RegularPolygon, Star, Line, Arrow } from 'react-konva';
import { fitCanvas } from './canvasFit.js';
import { dragCanvasScroll, clampImageWithinFrame, fitImageWithinFrame, dragBoundPosition, boundTransformBox, clampImageItem, frameFillLayout, trimWhiteMargins, edgeBackgroundColor, isFrameFillingGeometry, orderFrameFillBehind } from './canvasPan.js';

// 0.2.17: near-white margin bands baked into the photo's own edges
// (Hilal's horizontal board: white strips above/below the gold
// frame, none at the sides) survive a plain cover crop, because the
// crop only trims the excess axis. Analyse a downscaled copy once
// per image and return the content box in natural pixels, so the
// cover crop starts inside the white margin. Any failure (tainted
// canvas, decode error) falls back to the whole image.
// 0.2.19: also sample the photo's own edge/background colour from
// just inside that content box — when the cover crop would eat
// more than a small crop (Hilal: «خطأ وكذلك في العمودي», only the
// lower face left), the whole photo is contained and the rest of
// the frame is filled with this colour.
function contentRegion(image) {
  const whole={x:0,y:0,width:image.naturalWidth,height:image.naturalHeight};
  try{
    const k=Math.min(1,256/Math.max(image.naturalWidth,image.naturalHeight));
    const w=Math.max(2,Math.round(image.naturalWidth*k)),h=Math.max(2,Math.round(image.naturalHeight*k));
    const c=document.createElement('canvas');c.width=w;c.height=h;
    const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,0,0,w,h);
    const data=ctx.getImageData(0,0,w,h).data;
    const t=trimWhiteMargins(data,w,h);
    const region=(t.x===0&&t.y===0&&t.width===w&&t.height===h)?whole:{x:t.x/k,y:t.y/k,width:t.width/k,height:t.height/k};
    return {region,bg:edgeBackgroundColor(data,w,h,t)};
  }catch{return {region:whole,bg:null};}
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
function Picture({item,selected,onPick,onPatch,canvasHeight=300,scale=1,canDrag}) {
  const image=useImage(item.src);
  // Display position is clamped into the board frame, so even a design
  // saved by an older version with the image outside the frame shows it
  // back inside immediately (Hilal 0.2.12: «الصوره تخرج من حواف الإطار
  // وتبتعد خارجا»).
  const fitted=clampImageItem(item,canvasHeight);
  const pos={x:fitted.x,y:fitted.y,width:fitted.width,height:fitted.height};
  // 0.2.15 cover fill: a frame-filling image fills the frame edge to
  // edge with a symmetric crop of the excess (one scale both axes, no
  // stretch), so no white strip of the photo's own edge remains.
  const analysis=useMemo(()=>fitted.coverFrame&&image?contentRegion(image):null,[fitted.coverFrame,image]);
  const region=analysis?analysis.region:null;
  // 0.2.19 crop cap: a cover crop over ~15% of the photo is not the
  // small crop Hilal chose — it ate most of his face. Then the whole
  // trimmed photo is contained in the frame and the remainder is
  // filled with the photo's own edge colour (no white, no black).
  const layout=region?frameFillLayout(region,900,canvasHeight):null;
  const crop=layout?layout.crop:null;
  const contain=layout&&layout.mode==='contain'?layout:null;
  // Remember the trimmed content box (as fractions of the source) and
  // the edge colour on the item so SVG/PDF export makes the same
  // cover/contain decision and fill as the editor.
  useEffect(()=>{
    if(!region||!image)return;
    const trim={x:region.x/image.naturalWidth,y:region.y/image.naturalHeight,width:region.width/image.naturalWidth,height:region.height/image.naturalHeight};
    const old=item.coverTrim;
    const trimChanged=!old||Math.abs(old.x-trim.x)>.002||Math.abs(old.y-trim.y)>.002||Math.abs(old.width-trim.width)>.002||Math.abs(old.height-trim.height)>.002;
    const bg=analysis.bg||undefined;
    if(trimChanged||item.coverBg!==bg)onPatch({coverTrim:trim,coverBg:bg},{silent:true});
  },[analysis]);
  // Konva-native bound: applied before the position is set, in absolute
  // stage pixels, so the image stops at every frame edge mid-drag and
  // an oversized image slides only until its far edge meets the frame
  // edge — no gap, no white strip.
  const bound=absPos=>dragBoundPosition(absPos,scale,pos.width,pos.height,canvasHeight);
  const clampDrag=e=>{const n=e.target,p=clampImageWithinFrame(n.x(),n.y(),pos.width,pos.height,900,canvasHeight);n.x(p.x);n.y(p.y);};
  const handlers={onClick:onPick,onTap:onPick,onDragMove:clampDrag,onDragEnd:e=>{clampDrag(e);onPatch({x:e.target.x(),y:e.target.y()});},
    onTransformEnd:e=>{const n=e.target,f=fitImageWithinFrame(n.x(),n.y(),Math.max(20,n.width()*n.scaleX()),Math.max(20,n.height()*n.scaleY()),900,canvasHeight);onPatch({x:f.x,y:f.y,width:f.width,height:f.height,rotation:n.rotation()});n.scaleX(1);n.scaleY(1);}};
  if(!image)return null;
  // Contain: the full-frame node is the edge-colour fill (it carries
  // selection/drag/transform at the stored full-frame geometry, so
  // resizing still releases cover exactly as before), and the whole
  // trimmed photo sits centred on it, uncropped.
  if(contain)return <><Rect id={item.id} x={pos.x} y={pos.y} width={pos.width} height={pos.height} fill={analysis.bg||item.coverBg||'#171411'} opacity={item.opacity??1} stroke={item.stroke||undefined} strokeWidth={item.strokeWidth||0} rotation={item.rotation||0} locked={!!item.locked} draggable={canDrag&&!item.locked} dragBoundFunc={bound} {...handlers}/>
    <KImage image={image} x={contain.rect.x} y={contain.rect.y} width={contain.rect.width} height={contain.rect.height} cropX={crop.cropX} cropY={crop.cropY} cropWidth={crop.cropWidth} cropHeight={crop.cropHeight} opacity={item.opacity??1} rotation={item.rotation||0} listening={false}/></>;
  return <KImage id={item.id} image={image} x={pos.x} y={pos.y} width={pos.width} height={pos.height} cropX={crop?crop.cropX:undefined} cropY={crop?crop.cropY:undefined} cropWidth={crop?crop.cropWidth:undefined} cropHeight={crop?crop.cropHeight:undefined} opacity={item.opacity??1} stroke={item.stroke||undefined} strokeWidth={item.strokeWidth||0} shadowColor={item.shadowColor||'#000000'} shadowBlur={item.shadowBlur||0} shadowOffsetX={0} shadowOffsetY={Math.round((item.shadowBlur||0)/2)} shadowEnabled={(item.shadowBlur||0)>0} rotation={item.rotation||0} locked={!!item.locked} draggable={canDrag&&!item.locked} dragBoundFunc={bound} {...handlers}/>;
}
export default function DesignCanvas({items,onCommit,selected,setSelected,background='#171411',canvasHeight=300}) {
 const stageRef=useRef(null),trRef=useRef(null),wrapRef=useRef(null),panRef=useRef(null),[frame,setFrame]=useState({w:900,h:520}),[zoom,setZoom]=useState(1),[mode,setMode]=useState('move');
 useEffect(()=>{window.__lawhatiStage=stageRef.current;return()=>{if(window.__lawhatiStage===stageRef.current)delete window.__lawhatiStage};},[]);
 useEffect(()=>{const resize=()=>setFrame({w:Math.max(280,Math.min(900,window.innerWidth<700?window.innerWidth-78:window.innerWidth-470)),h:Math.max(260,Math.min(660,window.innerHeight*.55))});resize();window.addEventListener('resize',resize);return()=>window.removeEventListener('resize',resize);},[]);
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
 useEffect(()=>{const stage=stageRef.current;if(!stage||!trRef.current)return;const node=panMode?null:stage.findOne('#'+selected);trRef.current.nodes(node&&!node.attrs.locked?[node]:[]);trRef.current.getLayer()?.batchDraw();},[selected,items,panMode]);
 // Fit the whole board inside the preview frame in both directions
 // (0.2.11): a vertical board used to scale to screen width and stretch
 // far beyond the screen. Zoom enlarges from that fitted size.
 const fit=fitCanvas(frame.w,frame.h,canvasHeight), scale=fit.scale*zoom;
 const patch=(id,p,opts)=>{const next=items.map(x=>{if(x.id!==id)return x;let merged={...x,...p};if(merged.type==='image'){// Explicitly resizing below frame-filling releases the cover fill, so a cover image can still be shrunk deliberately at 100%.
 if(('width' in p||'height' in p)&&!isFrameFillingGeometry(merged.width,merged.height,canvasHeight))merged={...merged,coverFrame:false,coverTrim:undefined,coverBg:undefined};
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
 const modeBtn=(value,label,disabled)=><button type="button" className="secondary" aria-pressed={mode===value} disabled={disabled} onClick={()=>setMode(value)} style={{minWidth:44,fontSize:12,lineHeight:1.4,padding:'6px 10px',...(mode===value?{background:'#e9b94f',color:'#171411',fontWeight:'bold'}:{})}}>{label}</button>;
 return <div><div style={{display:'flex',justifyContent:'center',alignItems:'center',gap:12,marginBottom:8,flexWrap:'wrap'}}><button type="button" className="secondary" aria-label="تصغير اللوحة" disabled={zoom<=1} onClick={()=>setZoom(z=>Math.max(1,Math.round((z-.25)*100)/100))} style={{minWidth:44,fontSize:20,lineHeight:1}}>−</button><b style={{minWidth:52,textAlign:'center',fontSize:12}}>{Math.round(zoom*100)}٪</b><button type="button" className="secondary" aria-label="تكبير اللوحة" disabled={zoom>=4} onClick={()=>setZoom(z=>Math.min(4,Math.round((z+.25)*100)/100))} style={{minWidth:44,fontSize:20,lineHeight:1}}>+</button>{modeBtn('pan','تحريك العرض',zoom<=1)}{modeBtn('move','تحريك العنصر',zoom>1)}</div><div ref={wrapRef} className="konva-wrap" onPointerMove={movePan} onPointerUp={endPan} onPointerCancel={endPan} style={{overflow:'auto',justifyContent:zoom>1?'flex-start':'center',maxHeight:frame.h+16,touchAction:zoom>1?'none':'auto',cursor:panMode?'grab':'default'}}><Stage ref={stageRef} width={Math.round(900*scale)} height={Math.round(canvasHeight*scale)} scaleX={scale} scaleY={scale} onMouseDown={startPan} onTouchStart={startPan}>
 {/* Items are clipped to the board frame: nothing renders outside it,
     whatever a stored position says. The gold frame lives on the layer
     above the items, so a moving image can never cover/hide it
     (Hilal: «الصوره تتحرك والاطار يختفي»). */}
 <Layer clipX={0} clipY={0} clipWidth={900} clipHeight={canvasHeight}><Rect width={900} height={canvasHeight} fill={background} listening={false}/>
 {orderFrameFillBehind(items,canvasHeight).filter(it=>!it.hidden).map(it=>it.type==='image'?<Picture key={it.id} item={it} selected={selected===it.id} canvasHeight={canvasHeight} scale={scale} canDrag={!panMode} onPick={()=>setSelected(it.id)} onPatch={(p,opts)=>patch(it.id,p,opts)}/>:it.type==='shape'?<VectorShape key={it.id} item={it} canDrag={!panMode} onPick={()=>setSelected(it.id)} onPatch={p=>patch(it.id,p)}/>:<Text key={it.id} id={it.id} x={it.x} y={it.y} width={it.width} text={it.text} fontSize={it.fontSize} fontFamily={it.fontFamily||'Tahoma'} fontStyle={it.bold?'bold':'normal'} lineHeight={it.lineHeight||1.2} letterSpacing={it.letterSpacing||0} fill={it.fill} opacity={it.opacity??1} stroke={it.stroke||undefined} strokeWidth={it.strokeWidth||0} shadowColor={it.shadowColor||'#000000'} shadowBlur={it.shadowBlur||0} shadowOffsetX={0} shadowOffsetY={Math.round((it.shadowBlur||0)/2)} shadowEnabled={(it.shadowBlur||0)>0} rotation={it.rotation||0} locked={!!it.locked} align={it.align||'center'} draggable={!panMode&&!it.locked} onClick={()=>setSelected(it.id)} onTap={()=>setSelected(it.id)} onDragEnd={e=>patch(it.id,{x:e.target.x(),y:e.target.y()})} onTransformEnd={e=>{const n=e.target;patch(it.id,{x:n.x(),y:n.y(),width:Math.max(50,n.width()*n.scaleX()),fontSize:Math.max(12,n.fontSize()*n.scaleY()),rotation:n.rotation()});n.scaleX(1);n.scaleY(1);}}/>)}
 </Layer>
 <Layer><Rect x={10} y={10} width={880} height={canvasHeight-20} stroke="#e9b94f" strokeWidth={5} cornerRadius={15} listening={false}/>
 <Transformer ref={trRef} rotateEnabled borderStroke="#e9b94f" anchorStroke="#e9b94f" anchorFill="#171411" boundBoxFunc={(oldBox,newBox)=>boundTransformBox(oldBox,newBox,scale,canvasHeight)}/>
 </Layer></Stage></div></div>;
}
