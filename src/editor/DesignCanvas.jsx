import { useEffect, useRef, useState } from 'react';
import { Stage, Layer, Rect, Text, Image as KImage, Transformer } from 'react-konva';

function useImage(src) {
  const [image,setImage]=useState(null);
  useEffect(()=>{if(!src){setImage(null);return;}const img=new window.Image();img.onload=()=>setImage(img);img.src=src;},[src]);
  return image;
}
function Picture({item,selected,onPick,onPatch}) {
  const image=useImage(item.src);
  return image?<KImage id={item.id} image={image} x={item.x} y={item.y} width={item.width} height={item.height} opacity={item.opacity??1} stroke={item.stroke||undefined} strokeWidth={item.strokeWidth||0} shadowColor={item.shadowColor||'#000000'} shadowBlur={item.shadowBlur||0} shadowOffsetX={0} shadowOffsetY={Math.round((item.shadowBlur||0)/2)} shadowEnabled={(item.shadowBlur||0)>0} rotation={item.rotation||0} locked={!!item.locked} draggable={!item.locked}
    onClick={onPick} onTap={onPick} onDragEnd={e=>onPatch({x:e.target.x(),y:e.target.y()})}
    onTransformEnd={e=>{const n=e.target;onPatch({x:n.x(),y:n.y(),width:Math.max(20,n.width()*n.scaleX()),height:Math.max(20,n.height()*n.scaleY()),rotation:n.rotation()});n.scaleX(1);n.scaleY(1);}}/>:null;
}
export default function DesignCanvas({items,setItems,selected,setSelected,background='#171411'}) {
 const stageRef=useRef(null),trRef=useRef(null),[width,setWidth]=useState(900);
 useEffect(()=>{window.__lawhatiStage=stageRef.current;return()=>{if(window.__lawhatiStage===stageRef.current)delete window.__lawhatiStage};},[]);
 useEffect(()=>{const resize=()=>setWidth(Math.max(280,Math.min(900,window.innerWidth<700?window.innerWidth-90:window.innerWidth-470)));resize();window.addEventListener('resize',resize);return()=>window.removeEventListener('resize',resize);},[]);
 useEffect(()=>{const stage=stageRef.current;if(!stage||!trRef.current)return;const node=stage.findOne('#'+selected);trRef.current.nodes(node&&!node.attrs.locked?[node]:[]);trRef.current.getLayer()?.batchDraw();},[selected,items]);
 const scale=width/900, patch=(id,p)=>setItems(old=>old.map(x=>x.id===id?{...x,...p}:x));
 return <div className="konva-wrap"><Stage ref={stageRef} width={width} height={300*scale} scaleX={scale} scaleY={scale} onMouseDown={e=>{if(e.target===e.target.getStage())setSelected(null);}} onTouchStart={e=>{if(e.target===e.target.getStage())setSelected(null);}}>
 <Layer><Rect width={900} height={300} fill={background} listening={false}/><Rect x={10} y={10} width={880} height={280} stroke="#e9b94f" strokeWidth={5} cornerRadius={15} listening={false}/>
 {items.map(it=>it.type==='image'?<Picture key={it.id} item={it} selected={selected===it.id} onPick={()=>setSelected(it.id)} onPatch={p=>patch(it.id,p)}/>:<Text key={it.id} id={it.id} x={it.x} y={it.y} width={it.width} text={it.text} fontSize={it.fontSize} fontFamily={it.fontFamily||'Tahoma'} fontStyle={it.bold?'bold':'normal'} lineHeight={it.lineHeight||1.2} letterSpacing={it.letterSpacing||0} fill={it.fill} opacity={it.opacity??1} stroke={it.stroke||undefined} strokeWidth={it.strokeWidth||0} shadowColor={it.shadowColor||'#000000'} shadowBlur={it.shadowBlur||0} shadowOffsetX={0} shadowOffsetY={Math.round((it.shadowBlur||0)/2)} shadowEnabled={(it.shadowBlur||0)>0} rotation={it.rotation||0} locked={!!it.locked} align={it.align||'center'} draggable={!it.locked} onClick={()=>setSelected(it.id)} onTap={()=>setSelected(it.id)} onDragEnd={e=>patch(it.id,{x:e.target.x(),y:e.target.y()})} onTransformEnd={e=>{const n=e.target;patch(it.id,{x:n.x(),y:n.y(),width:Math.max(50,n.width()*n.scaleX()),fontSize:Math.max(12,n.fontSize()*n.scaleY()),rotation:n.rotation()});n.scaleX(1);n.scaleY(1);}}/>)}
 <Transformer ref={trRef} rotateEnabled borderStroke="#e9b94f" anchorStroke="#e9b94f" anchorFill="#171411"/>
 </Layer></Stage></div>;
}