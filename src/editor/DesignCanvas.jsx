import { useEffect, useRef, useState } from 'react';
import { Stage, Layer, Rect, Text, Image as KImage, Transformer, Ellipse, RegularPolygon, Star, Line, Arrow } from 'react-konva';
import { fitCanvas } from './canvasFit.js';
import { dragCanvasScroll, clampImageWithinFrame } from './canvasPan.js';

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
function VectorShape({item,onPick,onPatch}) {const common={id:item.id,x:item.x,y:item.y,width:item.width,height:item.height,fill:item.fill||'#e9b94f',fillLinearGradientColorStops:item.gradientStops||undefined,fillLinearGradientStartPoint:item.gradientStops?(item.gradientStart||[0,0]):undefined,fillLinearGradientEndPoint:item.gradientStops?(item.gradientEnd||[item.width,item.height]):undefined,stroke:item.stroke||undefined,strokeWidth:item.strokeWidth||0,shadowColor:item.shadowColor||'#000000',shadowBlur:item.shadowBlur||0,shadowOffsetX:0,shadowOffsetY:Math.round((item.shadowBlur||0)/2),shadowEnabled:(item.shadowBlur||0)>0,opacity:item.opacity??1,rotation:item.rotation||0,locked:!!item.locked,draggable:!item.locked,onClick:onPick,onTap:onPick,onDragEnd:e=>onPatch({x:e.target.x(),y:e.target.y()}),onTransformEnd:e=>{const n=e.target;onPatch({x:n.x(),y:n.y(),width:Math.max(8,n.width()*n.scaleX()),height:Math.max(8,n.height()*n.scaleY()),rotation:n.rotation()});n.scaleX(1);n.scaleY(1);}};if(item.shapeKind==='ellipse')return <Ellipse {...common} radiusX={item.width/2} radiusY={item.height/2}/>;if(item.shapeKind==='triangle')return <RegularPolygon {...common} sides={3} radius={Math.min(item.width,item.height)/1.45}/>;if(item.shapeKind==='star')return <Star {...common} numPoints={5} innerRadius={Math.min(item.width,item.height)*.22} outerRadius={Math.min(item.width,item.height)*.48}/>;if(item.shapeKind==='line')return <Line {...common} points={[0,0,item.width,item.height]} fill="none"/>;if(item.shapeKind==='arrow')return <Arrow {...common} points={[0,0,item.width,item.height]} fill={item.fill||'#e9b94f'} pointerLength={14} pointerWidth={14}/>;return <Rect {...common} cornerRadius={item.radius||0}/>;}
function Picture({item,selected,onPick,onPatch,canvasHeight=300}) {
  const image=useImage(item.src);
  // The image stops at the board frame edges while dragging (Hilal:
  // «ضبط الصوره على ان لاتتحرك من بعد حواف الاطار»).
  const clampDrag=e=>{const n=e.target,p=clampImageWithinFrame(n.x(),n.y(),item.width,item.height,900,canvasHeight);n.x(p.x);n.y(p.y);};
  return image?<KImage id={item.id} image={image} x={item.x} y={item.y} width={item.width} height={item.height} opacity={item.opacity??1} stroke={item.stroke||undefined} strokeWidth={item.strokeWidth||0} shadowColor={item.shadowColor||'#000000'} shadowBlur={item.shadowBlur||0} shadowOffsetX={0} shadowOffsetY={Math.round((item.shadowBlur||0)/2)} shadowEnabled={(item.shadowBlur||0)>0} rotation={item.rotation||0} locked={!!item.locked} draggable={!item.locked}
    onClick={onPick} onTap={onPick} onDragMove={clampDrag} onDragEnd={e=>{clampDrag(e);onPatch({x:e.target.x(),y:e.target.y()});}}
    onTransformEnd={e=>{const n=e.target;onPatch({x:n.x(),y:n.y(),width:Math.max(20,n.width()*n.scaleX()),height:Math.max(20,n.height()*n.scaleY()),rotation:n.rotation()});n.scaleX(1);n.scaleY(1);}}/>:null;
}
export default function DesignCanvas({items,onCommit,selected,setSelected,background='#171411',canvasHeight=300}) {
 const stageRef=useRef(null),trRef=useRef(null),wrapRef=useRef(null),panRef=useRef(null),[frame,setFrame]=useState({w:900,h:520}),[zoom,setZoom]=useState(1);
 useEffect(()=>{window.__lawhatiStage=stageRef.current;return()=>{if(window.__lawhatiStage===stageRef.current)delete window.__lawhatiStage};},[]);
 useEffect(()=>{const resize=()=>setFrame({w:Math.max(280,Math.min(900,window.innerWidth<700?window.innerWidth-78:window.innerWidth-470)),h:Math.max(260,Math.min(660,window.innerHeight*.55))});resize();window.addEventListener('resize',resize);return()=>window.removeEventListener('resize',resize);},[]);
 useEffect(()=>{setZoom(1);},[canvasHeight]);
 useEffect(()=>{const stage=stageRef.current;if(!stage||!trRef.current)return;const node=stage.findOne('#'+selected);trRef.current.nodes(node&&!node.attrs.locked?[node]:[]);trRef.current.getLayer()?.batchDraw();},[selected,items]);
 // Fit the whole board inside the preview frame in both directions
 // (0.2.11): a vertical board used to scale to screen width and stretch
 // far beyond the screen. Zoom enlarges from that fitted size.
 const fit=fitCanvas(frame.w,frame.h,canvasHeight), scale=fit.scale*zoom;
 const patch=(id,p)=>{const next=items.map(x=>x.id===id?{...x,...p}:x);if(next.some((x,i)=>JSON.stringify(x)!==JSON.stringify(items[i])))onCommit(next);};
 // Grab-pan (0.2.12): dragging the board frame/background at zoom>1 moves
 // the board WITH the finger (native scrolling moved it against the
 // finger — Hilal: drag down, image went up). Dragging an element still
 // moves that element via Konva; only a press on the stage itself pans.
 const evtPoint=e=>{const t=e.evt?.touches?.[0]||e.evt?.changedTouches?.[0];return t?{x:t.clientX,y:t.clientY}:{x:e.evt?.clientX??0,y:e.evt?.clientY??0};};
 const startPan=e=>{if(e.target!==e.target.getStage())return;if(zoom<=1){setSelected(null);return;}const p=evtPoint(e),w=wrapRef.current;panRef.current={startX:p.x,startY:p.y,left:w?w.scrollLeft:0,top:w?w.scrollTop:0,moved:false};};
 const movePan=e=>{const pan=panRef.current,w=wrapRef.current;if(!pan||!w)return;const dx=e.clientX-pan.startX,dy=e.clientY-pan.startY;if(Math.abs(dx)+Math.abs(dy)>4)pan.moved=true;const next=dragCanvasScroll(pan,dx,dy,{maxLeft:w.scrollWidth-w.clientWidth,maxTop:w.scrollHeight-w.clientHeight,rtl:getComputedStyle(w).direction==='rtl'});w.scrollLeft=next.left;w.scrollTop=next.top;};
 const endPan=()=>{const pan=panRef.current;panRef.current=null;if(pan&&!pan.moved)setSelected(null);};
 return <div><div style={{display:'flex',justifyContent:'center',alignItems:'center',gap:12,marginBottom:8}}><button type="button" className="secondary" aria-label="تصغير اللوحة" disabled={zoom<=1} onClick={()=>setZoom(z=>Math.max(1,Math.round((z-.25)*100)/100))} style={{minWidth:44,fontSize:20,lineHeight:1}}>−</button><b style={{minWidth:52,textAlign:'center',fontSize:12}}>{Math.round(zoom*100)}٪</b><button type="button" className="secondary" aria-label="تكبير اللوحة" disabled={zoom>=4} onClick={()=>setZoom(z=>Math.min(4,Math.round((z+.25)*100)/100))} style={{minWidth:44,fontSize:20,lineHeight:1}}>+</button></div><div ref={wrapRef} className="konva-wrap" onPointerMove={movePan} onPointerUp={endPan} onPointerCancel={endPan} style={{overflow:'auto',justifyContent:zoom>1?'flex-start':'center',maxHeight:frame.h+16,touchAction:zoom>1?'none':'auto',cursor:zoom>1?'grab':'default'}}><Stage ref={stageRef} width={Math.round(900*scale)} height={Math.round(canvasHeight*scale)} scaleX={scale} scaleY={scale} onMouseDown={startPan} onTouchStart={startPan}>
 <Layer><Rect width={900} height={canvasHeight} fill={background} listening={false}/><Rect x={10} y={10} width={880} height={canvasHeight-20} stroke="#e9b94f" strokeWidth={5} cornerRadius={15} listening={false}/>
 {items.filter(it=>!it.hidden).map(it=>it.type==='image'?<Picture key={it.id} item={it} selected={selected===it.id} canvasHeight={canvasHeight} onPick={()=>setSelected(it.id)} onPatch={p=>patch(it.id,p)}/>:it.type==='shape'?<VectorShape key={it.id} item={it} onPick={()=>setSelected(it.id)} onPatch={p=>patch(it.id,p)}/>:<Text key={it.id} id={it.id} x={it.x} y={it.y} width={it.width} text={it.text} fontSize={it.fontSize} fontFamily={it.fontFamily||'Tahoma'} fontStyle={it.bold?'bold':'normal'} lineHeight={it.lineHeight||1.2} letterSpacing={it.letterSpacing||0} fill={it.fill} opacity={it.opacity??1} stroke={it.stroke||undefined} strokeWidth={it.strokeWidth||0} shadowColor={it.shadowColor||'#000000'} shadowBlur={it.shadowBlur||0} shadowOffsetX={0} shadowOffsetY={Math.round((it.shadowBlur||0)/2)} shadowEnabled={(it.shadowBlur||0)>0} rotation={it.rotation||0} locked={!!it.locked} align={it.align||'center'} draggable={!it.locked} onClick={()=>setSelected(it.id)} onTap={()=>setSelected(it.id)} onDragEnd={e=>patch(it.id,{x:e.target.x(),y:e.target.y()})} onTransformEnd={e=>{const n=e.target;patch(it.id,{x:n.x(),y:n.y(),width:Math.max(50,n.width()*n.scaleX()),fontSize:Math.max(12,n.fontSize()*n.scaleY()),rotation:n.rotation()});n.scaleX(1);n.scaleY(1);}}/>)}
 <Transformer ref={trRef} rotateEnabled borderStroke="#e9b94f" anchorStroke="#e9b94f" anchorFill="#171411"/>
 </Layer></Stage></div></div>;
}