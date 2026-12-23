import { useEffect, useMemo, useRef, useState } from 'react';
import { Stage, Layer, Rect, Text, Image as KImage, Transformer, Ellipse, RegularPolygon, Star, Line, Arrow } from 'react-konva';
import { fitCanvas, grownCanvasHeight, grownCanvasWidth } from './canvasFit.js';
import { dragCanvasScroll, clampImageWithinFrame, dragImageBody, boundTransformBox, clampImageItem, containRectInFrame, imageContentAspect, trimWhiteMargins, orderFrameFillBehind, rotateAnchorOffsetForBody, proxyBoxForVisible, autoAlignGeometry, canTransformItem, imageCropFractions, virtualFromBody, fitRotatedBody, FRAME_INSET, PHOTO_INSET } from './canvasPan.js';
import {tr} from '../i18n.js';
import {startTextTransform,boundTextBox,commitTextTransform,TEXT_ANCHOR_SIZE,TEXT_ANCHOR_HIT} from './textTransform.js';
import {effectiveLetterSpacing} from './letterSpacing.js';
import {frozenActive,thawForMode} from './imageFreeze.js';
import {pressModeButton} from './handlesToggle.js';
import {boundShapeBox,commitShapeTransform,SHAPE_ANCHOR_SIZE,SHAPE_ANCHOR_HIT,shapePoints} from './shapeTransform.js';
import {konvaGradientProps,gradientSignature} from './shapeGradient.js';
import {konvaShadowProps,shadowSignature} from './shadow.js';
import {pickShapeDragTarget,dragShapePosition,boardCoverPanTarget,pointInShape,isBoardCoverShape} from './shapeDrag.js';
import {TEXT_BODY_DRAGGABLE,canMoveTextByBody,pickTextAtPoint,dragTextPosition} from './textFixed.js';
import {pickExactElement,pointOnExactElement,anchorPressAction,pointInElementBox} from './exactHit.js';
import {handlesBoxForBody,bodyForProxyCentre} from './imageDragSync.js';
import {createPressGate,scrollMomentumTravel} from './scrollGesture.js';
import {arabicLineHeightFloor} from './fieldTemplates.js';

// 0.6.0: after a page-scroll swipe over the board, a flick keeps
// travelling briefly like native scrolling; a slow release stops.
function applyScrollMomentum(velocityY){
 const travel=scrollMomentumTravel(velocityY);
 if(!travel||typeof window==='undefined'||!window.scrollTo)return;
 const from=window.scrollY||0,to=Math.max(0,from+travel),t0=performance.now();
 const step=now=>{const k=Math.min(1,(now-t0)/260);const e=1-Math.pow(1-k,3);window.scrollTo(0,from+(to-from)*e);if(k<1)requestAnimationFrame(step);};
 requestAnimationFrame(step);
}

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

// Transparency checkerboard (0.2.65): a transparent logo in the
// editor shows these squares through its clear areas instead of a
// white rectangle. Editor-only: PNG export hides nodes with this
// class, and print rendering never includes it.
let checkerPattern=null;
function transparencyChecker(){
  if(checkerPattern)return checkerPattern;
  try{
    const c=document.createElement('canvas');c.width=32;c.height=32;
    const ctx=c.getContext('2d');ctx.fillStyle='#3a3a3a';ctx.fillRect(0,0,32,32);
    ctx.fillStyle='#2a2a2a';ctx.fillRect(0,0,16,16);ctx.fillRect(16,16,16,16);
    checkerPattern=c;return c;
  }catch{return null;}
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
function VectorShape({item,onPick,onPatch,canDrag,canvasHeight=300,canvasWidth=900,frozen=false}) {const common={id:item.id,x:item.x,y:item.y,width:item.width,height:item.height,fill:item.fill||'#e9b94f',...konvaGradientProps(item),stroke:item.stroke||undefined,strokeWidth:(item.shapeKind==='line'&&item.gradientStops&&!(item.strokeWidth>0))?4:(item.strokeWidth||0),...konvaShadowProps(item),opacity:item.opacity??1,rotation:item.rotation||0,locked:!!item.locked,frozen:!!item.frozen,listening:!frozen,draggable:false,onClick:onPick,onTap:onPick,onTransformEnd:e=>{const n=e.target;onPatch(commitShapeTransform(item,n));n.scaleX(1);n.scaleY(1);}};if(item.shapeKind==='ellipse')return <Ellipse {...common} radiusX={item.width/2} radiusY={item.height/2}/>;if(item.shapeKind==='triangle')return <Line {...common} points={shapePoints(item)} closed/>;if(item.shapeKind==='star')return <Line {...common} points={shapePoints(item)} closed/>;if(item.shapeKind==='line')return <Line {...common} points={[0,0,item.width,item.height]} fill="none"/>;if(item.shapeKind==='arrow')return <Arrow {...common} points={[0,0,item.width,item.height]} pointerLength={14} pointerWidth={14}/>;return <Rect {...common} cornerRadius={item.radius||0}/>;}
function Picture({item,selected,onPick,onPatch,canvasHeight=300,baseCanvasHeight,canvasWidth=900,scale=1,canDrag,frozen=false,onBodyDragStart,onBodyDrag,onBodyDragMove}) {
  const image=useImage(item.src);const suppressPickRef=useRef(0);
  // Display position is clamped into the board frame, so even a design
  // saved by an older version with the image outside the frame shows it
  // back inside immediately (Hilal 0.2.12: «الصوره تخرج من حواف الإطار
  // وتبتعد خارجا»).
  const containedFlag=!!(item.frameContain||item.coverFrame||item.coverTrim);
  const fitted=clampImageItem(item,containedFlag?(item.containFrameHeight||baseCanvasHeight||canvasHeight):canvasHeight,containedFlag?900:canvasWidth);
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
  const geom=contained&&region&&!(item.rotation)?(()=>{const r=containRectInFrame(region.width,region.height,900,baseCanvasHeight||canvasHeight,PHOTO_INSET);const migrating=!!(item.coverFrame||item.coverTrim||item.coverBg);if(migrating)return r;const p=clampImageWithinFrame(fitted.x,fitted.y,r.width,r.height,canvasWidth,canvasHeight,PHOTO_INSET);return{x:p.x,y:p.y,width:r.width,height:r.height};})()
    :{x:fitted.x,y:fitted.y,width:fitted.width,height:fitted.height};
  // 0.2.37: geom IS the body, wholly inside the gold frame in
  // every state (expansion, drag, flip, zoom, saved design).
  // Filling the frame crops inside the photo by these
  // fractions; the body itself never leaves the frame, so no
  // clip is covering an outside body any more.
  const pos=geom;
  const frac=contained?{fx0:0,fy0:0,fx1:1,fy1:1}:imageCropFractions(fitted);
  const fullRegion=region||(image?{x:0,y:0,width:image.naturalWidth,height:image.naturalHeight}:null);
  const crop=fullRegion?{cropX:fullRegion.x+frac.fx0*fullRegion.width,cropY:fullRegion.y+frac.fy0*fullRegion.height,cropWidth:(frac.fx1-frac.fx0)*fullRegion.width,cropHeight:(frac.fy1-frac.fy0)*fullRegion.height}:null;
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
      onPatch({contentTrim:trim,frameContain:true,coverFrame:undefined,coverTrim:undefined,coverBg:undefined,cropOffset:undefined,cropAspect:undefined,x:pos.x,y:pos.y,width:pos.width,height:pos.height},{silent:true});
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
    if(!canDrag||item.locked||frozen)return;
    // Body drag never rotates (0.2.29): keep the touch from reaching
    // the Transformer and lock the node's angle for the whole drag;
    // only the long top handle rotates, by how much it is dragged.
    e.cancelBubble=true;
    const node=e.target,stage=node.getStage();
    const t0=e.evt?.touches?.[0];
    const start={x:t0?t0.clientX:e.evt.clientX,y:t0?t0.clientY:e.evt.clientY};
    const orig={...geom};const origRotation=item.rotation||0;const origCrop=fitted.cropOffset;const origAspect=fitted.cropAspect;
    const rect=stage?.container()?.getBoundingClientRect();
    const displayScale=rect&&rect.width>0?rect.width/canvasWidth:scale;
    let moved=false,last={body:orig,cropOffset:origCrop};
    const point=ev=>{const t=ev.touches?.[0]||ev.changedTouches?.[0];return t?{x:t.clientX,y:t.clientY}:{x:ev.clientX,y:ev.clientY};};
    // 0.6.0: vertical swipe on an unselected photo/signature
    // scrolls the page; tap selects; selected drags any direction.
    const gate=createPressGate({wasSelected:selected,isTouch:!!t0,start,startScrollY:window.scrollY||0});
    let dragBegan=gate.kind==='drag';
    if(dragBegan){onPick();if(onBodyDragStart)onBodyDragStart();}
    const move=ev=>{
      const kind=gate.move(point(ev),performance.now());
      if(kind==='pending')return;
      if(kind==='scroll'){suppressPickRef.current=performance.now()+500;if(ev.cancelable)ev.preventDefault();window.scrollTo(0,gate.scrollTop(point(ev)));return;}
      if(!dragBegan){dragBegan=true;onPick();if(onBodyDragStart)onBodyDragStart();}
      if(ev.cancelable)ev.preventDefault();
      // 0.2.48, Hilal corrected: «إطار المحرر لا يبقى في
      // المنتصف عليه ان يتحرك يمينًا ويسارًا مع تحريك الصورة»
      // — report the finger's horizontal travel so the editor
      // frame itself shifts right/left with the photo.
      if(onBodyDrag)onBodyDrag(point(ev).x-start.x);
      // 0.2.37: sliding moves the BODY inside the frame; on an
      // axis it fills, dragging shifts the crop inside the
      // photo instead. The body never passes a frame edge.
      last=dragImageBody(start,point(ev),orig,origCrop,origAspect,canvasHeight,displayScale,canvasWidth);
      if(Math.abs(last.body.x-orig.x)+Math.abs(last.body.y-orig.y)>0.5
        ||Math.abs((last.cropOffset?.x||0)-(origCrop?.x||0))>1e-6
        ||Math.abs((last.cropOffset?.y||0)-(origCrop?.y||0))>1e-6)moved=true;
      const v=last.body;
      node.x(v.x+v.width/2);node.y(v.y+v.height/2);node.width(v.width);node.height(v.height);node.offsetX(v.width/2);node.offsetY(v.height/2);
      const f=imageCropFractions({...v,cropOffset:last.cropOffset,cropAspect:origAspect,sourceWidth:item.sourceWidth,sourceHeight:item.sourceHeight,contentTrim:item.contentTrim});
      if(fullRegion){node.cropX(fullRegion.x+f.fx0*fullRegion.width);node.cropY(fullRegion.y+f.fy0*fullRegion.height);node.cropWidth((f.fx1-f.fx0)*fullRegion.width);node.cropHeight((f.fy1-f.fy0)*fullRegion.height);}
      node.rotation(origRotation);
      // 0.5.9: checkerboard and handles box follow the body in
      // the same frame — never left behind empty (Hilal's video).
      const checker=typeof stage?.findOne==='function'?stage.findOne('#'+item.id+'-checker'):null;
      if(checker){checker.x(v.x+v.width/2);checker.y(v.y+v.height/2);checker.width(v.width);checker.height(v.height);checker.offsetX(v.width/2);checker.offsetY(v.height/2);}
      const hit=typeof stage?.findOne==='function'?stage.findOne('#'+item.id+'-hit'):null;
      if(hit){hit.x(v.x+v.width/2);hit.y(v.y+v.height/2);hit.width(v.width);hit.height(v.height);hit.offsetX(v.width/2);hit.offsetY(v.height/2);}
      if(onBodyDragMove)onBodyDragMove(v,origRotation);
      node.getLayer()?.batchDraw();
    };
    const end=ev=>{
      window.removeEventListener('touchmove',move);window.removeEventListener('touchend',end);
      window.removeEventListener('touchcancel',end);window.removeEventListener('mousemove',move);
      window.removeEventListener('mouseup',end);
      const done=gate.end(performance.now());
      if(done.kind==='pending')onPick();
      else if(done.kind==='scroll')applyScrollMomentum(done.velocityY);
      else if(moved)onPatch({x:last.body.x,y:last.body.y,cropOffset:last.cropOffset,cropAspect:origAspect});
    };
    window.addEventListener('touchmove',move,{passive:false});
    window.addEventListener('touchend',end);window.addEventListener('touchcancel',end);
    window.addEventListener('mousemove',move);window.addEventListener('mouseup',end);
    if(e.evt?.cancelable)e.evt.preventDefault();
  };
  // Resizing/rotation run through the transformer's proxy box
  // (the body) in DesignCanvas below, so the handles stay glued
  // to the body inside the frame (0.2.37).
  // 0.2.35: centre origin (x/y = centre, offset = half size) so
  // the long top handle flips/rotates the photo about its centre,
  // the same centre the Transformer rotates its handles box
  // about. Corner origin left the flipped photo a full height
  // away from its handles (Hilal's screenshot).
  const pickUnlessScrolled=()=>{if(performance.now()<suppressPickRef.current)return;onPick();};
  const handlers={onClick:pickUnlessScrolled,onTap:pickUnlessScrolled,onTouchStart:startTouchDrag,onMouseDown:startTouchDrag};
  if(!image)return null;
  // 0.3.6, Hilal: «التوقيع يظهر في صوره شفافه» — the signature
  // is a transparent PNG, so the logo checkerboard aid drew a
  // checker box behind the ink. Signature renders ink only,
  // in the editor and (already) in export.
  // 0.5.9, Hilal: «التوقيع نفس الحاله يخرج من مربع المقابض ولا
  // يمكن تحريكه بضغط داخله وسحبه» — signature ink is sparse on
  // transparency, so a press inside its box missed the image node.
  // An invisible hit rect fills the box: press inside and drag
  // moves it all directions; handles follow via onBodyDragMove.
  const checkerPatternImage=!item.signature&&/^data:image\/png/i.test(item.src||'')?transparencyChecker():null;
  return <>{item.signature&&<Rect id={item.id+'-hit'} x={pos.x+pos.width/2} y={pos.y+pos.height/2} offsetX={pos.width/2} offsetY={pos.height/2} width={pos.width} height={pos.height} rotation={item.rotation||0} fill="rgba(0,0,0,0)" listening={!frozen} {...handlers}/>}{checkerPatternImage&&<Rect id={item.id+'-checker'} name="lawhati-transparency-checker" x={pos.x+pos.width/2} y={pos.y+pos.height/2} offsetX={pos.width/2} offsetY={pos.height/2} width={pos.width} height={pos.height} rotation={item.rotation||0} fillPatternImage={checkerPatternImage} listening={false}/>}<KImage id={item.id} image={image} x={pos.x+pos.width/2} y={pos.y+pos.height/2} offsetX={pos.width/2} offsetY={pos.height/2} width={pos.width} height={pos.height} cropX={crop?crop.cropX:undefined} cropY={crop?crop.cropY:undefined} cropWidth={crop?crop.cropWidth:undefined} cropHeight={crop?crop.cropHeight:undefined} opacity={item.opacity??1} stroke={item.stroke||undefined} strokeWidth={item.strokeWidth||0} {...konvaShadowProps(item)} rotation={item.rotation||0} locked={!!item.locked} frozen={!!item.frozen} listening={!frozen} draggable={false} {...handlers}/></>;
}
export default function DesignCanvas({items,onCommit,selected,setSelected,onTapItem,background='#171411',canvasHeight=300,baseCanvasHeight,canvasWidth,frameGrow,onFrameGrow}) {
 const stageRef=useRef(null),trRef=useRef(null),textTransformRef=useRef(null),wrapRef=useRef(null),panRef=useRef(null),expandRef=useRef(null),suppressPickRef=useRef(0),[frame,setFrame]=useState({w:900,h:520}),[localGrow,setLocalGrow]=useState(1),[localGrowW,setLocalGrowW]=useState(900),[mode,setMode]=useState('move'),[thawed,setThawed]=useState(()=>new Set());const lastSelectedRef=useRef(null);
 useEffect(()=>{window.__lawhatiStage=stageRef.current;return()=>{if(window.__lawhatiStage===stageRef.current)delete window.__lawhatiStage};},[]);
 // Measure the wrap's real width (0.2.22): guessing innerWidth-78
 // made the horizontal stage wider than its container, so in RTL
 // flex-centring its left edge overflowed out of the wrap and the
 // photo's left edge was clipped outside the gold frame (Hilal's
 // horizontal screenshot), while the narrow vertical board fit.
 useEffect(()=>{const resize=()=>{const wrapW=wrapRef.current?.clientWidth||0;setFrame({w:Math.max(200,Math.min(900,wrapW||(window.innerWidth<700?window.innerWidth-78:window.innerWidth-470))),h:Math.max(260,Math.min(660,window.innerHeight*.55))});};resize();window.addEventListener('resize',resize);const ro=typeof ResizeObserver!=='undefined'&&wrapRef.current?new ResizeObserver(resize):null;if(ro)ro.observe(wrapRef.current);return()=>{window.removeEventListener('resize',resize);ro?.disconnect();};},[]);
 useEffect(()=>{setLocalGrow(1);setLocalGrowW(900);},[baseCanvasHeight]);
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
 useEffect(()=>{setMode((onFrameGrow?(Number(frameGrow)||1):localGrow)>1?'pan':'move');},[frameGrow,localGrow]); // onFrameGrow identity changes each App render; depending on it would force pan mode back after «تحريك العنصر»
 // 0.2.29, Hilal's order: «اجعلى تحريك العنصر متاح بعد تكبير إطار
 // المحرر» — element-move must be available after zooming the editor
 // frame, to place the selected element precisely while enlarged.
 // Zooming still lands in view-pan (reveal the rest of the board),
 // but «تحريك العنصر» is now tappable while zoomed and switches the
 // gesture to the element: drags move it inside the frame (clamped
 // at the edges, transformer bound as before), «تحريك العرض» switches
 // back to revealing the board, and zooming out to 100% keeps the
 // element exactly where he put it. Zoom itself only scales the
 // stage; stored geometry changes only by his element drag.
 const zoom=onFrameGrow?Math.min(4,Math.max(1,Number(frameGrow)||1)):localGrow;
 const baseH=baseCanvasHeight||canvasHeight;
 const effH=onFrameGrow?canvasHeight:grownCanvasHeight(baseH,zoom);
 // 0.2.47: the frame also extends horizontally (see
 // grownCanvasWidth) — side area inside the gold frame is real
 // workspace, first photo's screen size unchanged.
 const effW=onFrameGrow?Math.min(3600,Math.max(900,Number(canvasWidth)||900)):localGrowW;
 const fit=fitCanvas(frame.w,frame.h,baseH);
 const scale=fit.scale;
 const setZoom=fn=>{const next=Math.min(4,Math.max(1,Math.round(fn(zoom)*100)/100));
  const nextW=grownCanvasWidth(frame.w,scale,next);
  if(next>zoom&&items.some(it=>it.type==='image'&&it.frameContain))
   onCommit(items.map(it=>{if(!(it.type==='image'&&it.frameContain))return it;const g=clampImageItem(it,it.containFrameHeight||baseH);return{...it,x:g.x,y:g.y,width:g.width,height:g.height,frameContain:undefined,containFrameHeight:undefined};}),undefined,{silent:true});
  if(onFrameGrow)onFrameGrow(next,nextW);else{setLocalGrow(next);setLocalGrowW(nextW);}};
 const panMode=mode==='pan'; // 0.2.94: pan press hides handles at any zoom; button never disabled/greyed
 // 0.2.48, Hilal corrected: «إطار المحرر لا يبقى في المنتصف
 // عليه ان يتحرك يمينًا ويسارًا مع تحريك الصورة» and clarified
 // «الان الاطار يتحرك مع الصوره في تحريك العرض فقط» — the
 // frame already moves with the photo in view-pan; it must
 // also move right/left with her in element-move. Dragging
 // the photo shifts the wrap scroll against the finger travel
 // so the whole editor frame travels the same direction on
 // screen. A frame that fits the screen (the confirmed
 // vertical) has no scroll range, so nothing changes there.
 const frameDragRef=useRef(null);
 const frameDragStart=()=>{const w=wrapRef.current;frameDragRef.current=w?w.scrollLeft:0;};
 const frameDragMove=dx=>{if(mode!=='move')return;const w=wrapRef.current;if(!w)return;const max=Math.max(0,(w.scrollWidth||0)-(w.clientWidth||0));w.scrollLeft=Math.max(0,Math.min(max,(frameDragRef.current||0)-dx));};
 // 0.2.31: for a photo the transformer rides an invisible proxy
 // box equal to the photo's VISIBLE part inside the frame, with
 // the same Konva anchors as before (0.2.26) at the visible
 // edges; expanding scales the real rect past the frame clipped.
 useEffect(()=>{const stage=stageRef.current;if(!stage||!trRef.current)return;
// 0.3.4: rendered text size is fontSize alone. A leftover node
// scale from an interrupted drag must never survive a render,
// selection change or reset (react-konva skips unchanged props,
// so scaleX={1} alone cannot clear a mutated node).
if(!textTransformRef.current){let dirty=false;for(const it of items){if(it.type!=='text')continue;const n=stage.findOne('#'+it.id);if(n&&(Math.abs(n.scaleX()-1)>0.001||Math.abs(n.scaleY()-1)>0.001)){n.scaleX(1);n.scaleY(1);dirty=true;}}if(dirty)stage.batchDraw();}
const sel=items.find(it=>it.id===selected);const node=panMode?null:stage.findOne('#'+selected+(sel?.type==='image'?'-proxy':''));trRef.current.nodes(node&&canTransformItem(sel)&&!frozenActive(sel,thawed)?[node]:[]);const back=trRef.current.findOne('.back');if(back)back.draggable(false); // 0.7.44: press beside the element inside its long handles box never drags/selects it
 trRef.current.getLayer()?.batchDraw();},[selected,items,panMode,mode,zoom,effW,effH,scale,thawed]);
 // Fit the whole board inside the preview frame in both directions
 // (0.2.11): a vertical board used to scale to screen width and stretch
 // far beyond the screen. Zoom enlarges from that fitted size.
 // 0.2.46, Hilal: «أنا أريد إطار الصورة يكبر» — the view
 // percentage grows the golden photo frame itself (the board
 // height), and the extra area inside it is real workspace for
 // more images. The stage scale stays at the base fit, so the
 // first photo's screen size is unchanged; only its handles
 // change it. 0.2.45 grew a dashed container behind the frame
 // and he could not put images in it.
 const frameHeight=Math.round(effH*scale);
 const patch=(id,p,opts)=>{if(items.find(x=>x.id===id)?.locked)return;if(frozenActive(items.find(x=>x.id===id),thawed))return;const next=items.map(x=>{if(x.id!==id)return x;let merged={...x,...p};if(merged.type==='image'){// Dragging a frame-contained photo slides it along the frame and keeps frameContain, so its place survives save/reopen and orientation change re-contains it clamped (0.2.21). Resizing makes it an ordinary placed image at that size (still clamped inside the frame); the silent migration patch is exempt.
 if(!opts?.silent&&(('width' in p&&p.width!==x.width)||('height' in p&&p.height!==x.height)))merged={...merged,frameContain:undefined,containFrameHeight:undefined,coverFrame:undefined,coverTrim:undefined,coverBg:undefined,contentTrim:merged.contentTrim||x.coverTrim};
 if(zoom>1&&merged.frameContain)merged={...merged,frameContain:undefined,containFrameHeight:undefined};merged=clampImageItem(merged,effH,effW);}return merged;});if(next.some((x,i)=>JSON.stringify(x)!==JSON.stringify(items[i])))onCommit(next,undefined,opts);};
 // Grab-pan the viewport: dragging moves the board WITH the finger
 // (native scrolling moved it against the finger), clamped at the
 // frame edges so over-drag stops exactly at the edge and the bottom
 // of the board can be reached and seen whole. In pan mode the press
 // may land on any element — elements are not draggable then, so the
 // image cannot be pulled out of place while revealing the rest.
 const evtPoint=e=>{const t=e.evt?.touches?.[0]||e.evt?.changedTouches?.[0];return t?{x:t.clientX,y:t.clientY}:{x:e.evt?.clientX??0,y:e.evt?.clientY??0};};
 // 0.2.49, Hilal's two screenshots (vertical 150%, horizontal
 // 200%, both in «تحريك العنصر»): «لا استطيع تحريك الاطار
 // للأعلى ليتضح الاطار السفلي الفارغ في العمودي لكي امرر
 // التمديد وكذلك في الافقي لليسار لااستطيع التمرير لتمديد
 // الا بعد وضع تحريك العرض» — scrolling the frame must work
 // in element-move too, without switching mode, so he can
 // reach the empty bottom of the vertical frame and the side
 // of the horizontal frame and extend by the handles. In
 // element-move a drag that starts on the EMPTY frame (stage
 // background, not on an element or a handle) therefore pans
 // the frame exactly as view-pan does; element and handle
 // drags are untouched, and a tap on the empty frame without
 // moving still just deselects (endPan). The vertical frame
 // is taller than the screen and its wrap has no internal
 // vertical scroll range, so the vertical half scrolls the
 // page itself: drag up, the frame moves up and its empty
 // bottom comes into view.
 const measuredWidthsFor=it=>{if(it?.type!=='text')return null;const n=stageRef.current?.findOne?.('#'+it.id);return Array.isArray(n?.textArr)&&n.textArr.length?n.textArr.map(l=>l.width):null;};
 const exactPick=(point,displayScale)=>pickExactElement(items,point,{canvasWidth:effW,canvasHeight:effH,displayScale,isFrozen:it=>frozenActive(it,thawed),measuredWidthsFor});
 const startPan=(e,tapSelectId=null,tapDeselect=false)=>{const onStage=e.target===e.target.getStage();if(!panMode&&!onStage&&!tapSelectId&&!tapDeselect)return; // 0.6.0: empty-board swipe scrolls/pans in move mode too; tap still deselects (endPan). 0.7.32: a board-cover surface drag pans the project in move mode too, tap selects the cover
 const p=evtPoint(e),w=wrapRef.current;panRef.current={startX:p.x,startY:p.y,left:w?w.scrollLeft:0,top:w?w.scrollTop:0,pageTop:window.scrollY||0,moved:false,onStage,tapSelectId,tapDeselect};};
 // A press in the enlarged frame area around the board also
 // starts the view-pan; a press on the stage refines onStage.
 // 0.4.6, Hilal: «عند وضع مستطيل تتحرك الكتابه خلفه ولايمكن تحريكه
 // كاملا في اي اتجاه فقط بالمقابظ» — texts render above shapes, so
 // his finger on the rectangle grabbed the writing behind it. A press
 // inside a shape placed over the writing (or the selected shape)
 // now drags the whole shape body any direction with the photo's
 // custom touch path, for every shape kind/orientation/gradient; the
 // text behind stays put and handles still resize/rotate. Frozen or
 // locked shapes are tap-through (pickShapeDragTarget skips them).
 const startShapeDrag=(e,fromAnchorMove=false,forceItem=null)=>{
  if(panMode)return false;
  const target=e.target;
  if(!target||target===target.getStage())return false;
  if(!fromAnchorMove&&target.getParent()?.className==='Transformer'&&(target.name?.()||'')!=='back')return false; // 0.7.33: selected small element drags from inside its handles box too; anchors still resize. 0.7.45: a body press in the anchor band moves, never stretches
  const stage=target.getStage();const rect=stage?.container()?.getBoundingClientRect();
  const p0=evtPoint(e);if(!rect||!(rect.width>0))return false;
  const displayScale=rect.width/effW;
  const point={x:(p0.x-rect.left)/displayScale,y:(p0.y-rect.top)/displayScale};
  const shape=forceItem||pickShapeDragTarget(items,point,{selectedId:selected,targetId:target.id(),canvasWidth:effW,canvasHeight:effH,displayScale,isFrozen:it=>frozenActive(it,thawed)});
  if(!shape||shape.fixed)return false;
  if(!forceItem&&exactPick(point,displayScale)?.id!==shape.id)return false; // 0.7.44: beside the shape inside its box is not the shape (unselected); 0.7.49: the selected shape drags from inside its shown box
  e.cancelBubble=true;if(e.evt?.cancelable)e.evt.preventDefault();
  const node=stage.findOne('#'+shape.id);if(!node)return true;
  // The writing above may already hold a pending Konva drag from this
  // same press; disabling it drops that pending drag so only the
  // shape moves. Restored when the gesture ends.
  const victim=target!==node&&target.draggable?.()?target:null;
  if(victim)victim.draggable(false);
  const orig={x:node.x(),y:node.y()};let moved=false,last=orig;
  const pt=ev=>{const t=ev.touches?.[0]||ev.changedTouches?.[0];return t?{x:t.clientX,y:t.clientY}:{x:ev.clientX,y:ev.clientY};};
  const gate=createPressGate({wasSelected:selected===shape.id,isTouch:!!e.evt?.touches?.[0],start:p0,startScrollY:window.scrollY||0});
  let dragBegan=gate.kind==='drag';if(dragBegan)setSelected(shape.id);
  const move=ev=>{
   const kind=gate.move(pt(ev),performance.now());
   if(kind==='pending')return;
   if(kind==='scroll'){suppressPickRef.current=performance.now()+500;if(ev.cancelable)ev.preventDefault();window.scrollTo(0,gate.scrollTop(pt(ev)));return;}
   if(!dragBegan){dragBegan=true;setSelected(shape.id);}
   if(ev.cancelable)ev.preventDefault();
   last=dragShapePosition(p0,pt(ev),orig,shape,effW,effH,displayScale);
   if(Math.abs(last.x-orig.x)+Math.abs(last.y-orig.y)>0.5)moved=true;
   node.x(last.x);node.y(last.y);node.getLayer()?.batchDraw();
   trRef.current?.forceUpdate?.();trRef.current?.getLayer()?.batchDraw();
  };
  const end=()=>{
   window.removeEventListener('touchmove',move);window.removeEventListener('touchend',end);
   window.removeEventListener('touchcancel',end);window.removeEventListener('mousemove',move);
   window.removeEventListener('mouseup',end);
   if(victim)victim.draggable(true);
   const done=gate.end(performance.now());
   // 0.7.3, Hilal: «عند الضغط في مربع المقابض يعيدك الى مربع
   // النص» — a tap inside the already-selected handles box must
   // stay on the canvas for dragging/resizing, never jump to the
   // text editor. Only a direct tap on an unselected text/pill
   // opens the editor (0.6.8 preserved).
   suppressPickRef.current=performance.now()+600;
   if(done.kind==='pending'){setSelected(shape.id);if(selected!==shape.id)onTapItem?.(shape.id);}
   else if(done.kind==='scroll')applyScrollMomentum(done.velocityY);
   else if(moved)patch(shape.id,{x:last.x,y:last.y});
  };
  window.addEventListener('touchmove',move,{passive:false});
  window.addEventListener('touchend',end);window.addEventListener('touchcancel',end);
  window.addEventListener('mousemove',move);window.addEventListener('mouseup',end);
  return true;
 };
 // 0.5.8, Hilal: «مربع المقابض في الكلمات بعض احيان لايحرك
 // الكلمه من موضعها الا بتكبير وتصغير ارجو تطبيقه على كل
 // الاوضاع ان تتحرك الجمله بضغط داخل مربع الكلمات وسحبه في
 // كل الاتجاهات» — pressing anywhere INSIDE the words box
 // (centre included, selected or not) and dragging moves the
 // sentence in every direction, orientation and zoom, no zoom
 // change first; the same gesture selects it. Custom touch
 // path clamped inside the board; handles still resize/rotate
 // via Konva (anchors excluded here), Transformer back proxy
 // drag stays off for text so only this path moves it.
 const startTextDrag=(e,forcedItem,fromAnchorMove=false,forceBox=false)=>{
  if(panMode)return false;
  const target=e.target;
  if(!target||target===target.getStage())return false;
  const tname=target.name?.()||'';
  if(!fromAnchorMove&&target.getParent()?.className==='Transformer'&&tname!=='back')return false; // 0.7.45: body press in the anchor band moves the word, never stretches it
  const stage=target.getStage();const rect=stage?.container()?.getBoundingClientRect();
  const p0=evtPoint(e);if(!rect||!(rect.width>0))return false;
  const displayScale=rect.width/effW;
  const point={x:(p0.x-rect.left)/displayScale,y:(p0.y-rect.top)/displayScale};
  const item=forcedItem||pickTextAtPoint(items,point,{panMode,pad:4/displayScale,isFrozen:it=>frozenActive(it,thawed)});
  if(!item||item.type!=='text')return false;
  if(!forceBox&&exactPick(point,displayScale)?.id!==item.id)return false; // 0.7.44: beside the word inside its long box is not the word (unselected); 0.7.49: the selected word drags from inside its shown box
  const node=stage.findOne('#'+item.id);if(!node)return false;
  const height=node.height();
  if(!canMoveTextByBody(item,point,{panMode,pad:4/displayScale,height,isFrozen:it=>frozenActive(it,thawed)}))return false;
  e.cancelBubble=true;if(e.evt?.cancelable)e.evt.preventDefault();
  const victim=target!==node&&target.draggable?.()?target:null; // 0.7.45: anchor band press moves; anchor must not transform meanwhile
  if(victim)victim.draggable(false);
  const orig={x:node.x(),y:node.y()};let moved=false,last=orig;
  const pt=ev=>{const t=ev.touches?.[0]||ev.changedTouches?.[0];return t?{x:t.clientX,y:t.clientY}:{x:ev.clientX,y:ev.clientY};};
  // 0.6.0: vertical swipe on unselected words scrolls the page
  // (Hilal's video); tap selects, then drag moves any direction.
  const gate=createPressGate({wasSelected:selected===item.id,isTouch:!!e.evt?.touches?.[0],start:p0,startScrollY:window.scrollY||0});
  let dragBegan=gate.kind==='drag';if(dragBegan)setSelected(item.id);
  const move=ev=>{
   const kind=gate.move(pt(ev),performance.now());
   if(kind==='pending')return;
   if(kind==='scroll'){suppressPickRef.current=performance.now()+500;if(ev.cancelable)ev.preventDefault();window.scrollTo(0,gate.scrollTop(pt(ev)));return;}
   if(!dragBegan){dragBegan=true;setSelected(item.id);}
   if(ev.cancelable)ev.preventDefault();
   last=dragTextPosition(p0,pt(ev),orig,item,effW,effH,displayScale,height);
   if(Math.abs(last.x-orig.x)+Math.abs(last.y-orig.y)>0.5)moved=true;
   node.x(last.x);node.y(last.y);node.getLayer()?.batchDraw();
   trRef.current?.forceUpdate?.();trRef.current?.getLayer()?.batchDraw();
  };
  const end=()=>{
   window.removeEventListener('touchmove',move);window.removeEventListener('touchend',end);
   window.removeEventListener('touchcancel',end);window.removeEventListener('mousemove',move);
   window.removeEventListener('mouseup',end);
   if(victim)victim.draggable(true);
   const done=gate.end(performance.now());
   suppressPickRef.current=performance.now()+600;
   if(done.kind==='pending'){setSelected(item.id);if(selected!==item.id)onTapItem?.(item.id);}
   else if(done.kind==='scroll')applyScrollMomentum(done.velocityY);
   else if(moved)patch(item.id,{x:last.x,y:last.y});
  };
  window.addEventListener('touchmove',move,{passive:false});
  window.addEventListener('touchend',end);window.addEventListener('touchcancel',end);
  window.addEventListener('mousemove',move);window.addEventListener('mouseup',end);
  return true;
 };
 // 0.6.0: a touch press no element drag claims (locked/frozen
 // element) still scrolls the page vertically; a tap runs the
 // deferred selection action.
 const startScrollFallback=(e,onTap)=>{
  if(!e.evt?.touches?.[0])return false;
  const p0=evtPoint(e);
  const gate=createPressGate({wasSelected:false,isTouch:true,start:p0,startScrollY:window.scrollY||0});
  const pt=ev=>{const t=ev.touches?.[0]||ev.changedTouches?.[0];return t?{x:t.clientX,y:t.clientY}:{x:ev.clientX,y:ev.clientY};};
  const move=ev=>{const kind=gate.move(pt(ev),performance.now());if(kind==='scroll'){suppressPickRef.current=performance.now()+500;if(ev.cancelable)ev.preventDefault();window.scrollTo(0,gate.scrollTop(pt(ev)));}};
  const end=()=>{window.removeEventListener('touchmove',move);window.removeEventListener('touchend',end);window.removeEventListener('touchcancel',end);
   const done=gate.end(performance.now());
   if(done.kind==='pending'&&onTap)onTap();
   else if(done.kind==='scroll')applyScrollMomentum(done.velocityY);};
  window.addEventListener('touchmove',move,{passive:false});
  window.addEventListener('touchend',end);window.addEventListener('touchcancel',end);
  return true;
 };
 const startStagePress=e=>{
  // 0.7.44, Hilal: handles appear only on pressing the word/element
  // itself, not beside it inside its long box — every field,
  // template and orientation. The exact element under the finger
  // owns the press; a beside press is a board press (drag pans /
  // scrolls, tap deselects) and never moves an element in the frame.
  if(panMode){
   const stage=e.target?.getStage?.();const rect=typeof stage?.container==='function'?stage.container()?.getBoundingClientRect():null;
   if(rect&&rect.width>0){const p0=evtPoint(e);const ds=rect.width/effW;const exact=exactPick({x:(p0.x-rect.left)/ds,y:(p0.y-rect.top)/ds},ds);e.cancelBubble=true;startPan(e,exact?exact.id:null,!exact);return;}
  }
  if(!panMode){
   const target=e.target;const tname=target?.name?.()||'';
   const isAnchor=target?.getParent?.()?.className==='Transformer'&&tname!=='back';
   if(isAnchor){
    suppressPickRef.current=performance.now()+600;
    // 0.7.45, Hilal: «هذا العنصر عند تحريكه لتبديل موضعه يتمدد» —
    // the anchors' invisible hit band lies on the element body
    // (on a thin rule every anchor row sits on the line), so a
    // press meant to move grabbed an anchor and stretched the
    // element. The visible square resizes; the body moves; the
    // band off the body still resizes. Stop any transform Konva
    // already started from this press, then run the element's
    // own body-drag path (x/y only, size never changes).
    const stageA=target?.getStage?.();const rectA=typeof stageA?.container==='function'?stageA.container()?.getBoundingClientRect():null;
    if(rectA?.width>0){
     const p0=evtPoint(e);const dsA=rectA.width/effW;
     const exactA=exactPick({x:(p0.x-rectA.left)/dsA,y:(p0.y-rectA.top)/dsA},dsA);
     if(exactA&&exactA.id===selected&&!exactA.locked){
      if(anchorPressAction(tname,{x:p0.x-rectA.left,y:p0.y-rectA.top},target.getAbsolutePosition?.(),exactA.type==='text'?TEXT_ANCHOR_SIZE:SHAPE_ANCHOR_SIZE,exactA,dsA)){
       trRef.current?.stopTransform?.();
       // 0.7.49: a stopped transform must not leave stale
       // text-transform state/scale behind — it locked the
       // next resize to the old anchor and froze moving.
       textTransformRef.current=null;
       const stoppedNode=stageA.findOne('#'+exactA.id);
       if(stoppedNode&&(Math.abs(stoppedNode.scaleX()-1)>0.001||Math.abs(stoppedNode.scaleY()-1)>0.001)){stoppedNode.scaleX(1);stoppedNode.scaleY(1);stoppedNode.getLayer()?.batchDraw();}
       if(isBoardCoverShape(exactA,effW,effH)){e.cancelBubble=true;startPan(e,exactA.id);return;}
       if(exactA.type!=='image'&&(exactA.type==='text'?startTextDrag(e,exactA,true):startShapeDrag(e,true)))return;
       if(exactA.type==='image'){
        const nodeA=stageA.findOne('#'+exactA.id);
        if(nodeA){nodeA.fire(e.evt?.touches?.[0]?'touchstart':'mousedown',{evt:e.evt});return;}
       }
      }
     }
    }
    return;
   }
   const stage=target?.getStage?.();const rect=typeof stage?.container==='function'?stage.container()?.getBoundingClientRect():null;
   if(rect&&rect.width>0){
    const p0=evtPoint(e);const displayScale=rect.width/effW;
    const point={x:(p0.x-rect.left)/displayScale,y:(p0.y-rect.top)/displayScale};
    const exact=exactPick(point,displayScale);
    // 0.7.49, Hilal «تحريك العناصر لايعمل»: the selected
    // element (handles shown) drags from anywhere inside
    // its shown box, beside its glyphs/body included —
    // 0.5.8 restored for the selected element only. Beside
    // an unselected element stays a board press (0.7.44),
    // and an exact element above the selected one wins.
    const selItem=items.find(it=>it.id===selected);
    const dragSelectedBox=()=>{
     if(!selItem||selItem.fixed||selItem.locked||frozenActive(selItem,thawed))return false;
     if(exact&&exact.id===selItem.id)return false;
     if(!pointInElementBox(selItem,point,6/displayScale))return false;
     if(isBoardCoverShape(selItem,effW,effH)){e.cancelBubble=true;startPan(e,selItem.id);return true;}
     if(selItem.type==='text')return startTextDrag(e,selItem,false,true);
     if(selItem.type==='shape')return startShapeDrag(e,false,selItem);
     if(selItem.type==='image'){const n=stage.findOne('#'+selItem.id);if(n){e.cancelBubble=true;n.fire(e.evt?.touches?.[0]?'touchstart':'mousedown',{evt:e.evt});return true;}}
     return false;
    };
    if((!exact||/-panel$/.test(exact.id||''))&&dragSelectedBox())return;
    if(exact){
     const cover=boardCoverPanTarget(items,{selectedId:selected,targetId:exact.id,targetKind:'element',canvasWidth:effW,canvasHeight:effH,isFrozen:it=>frozenActive(it,thawed)});
     if(cover){e.cancelBubble=true;startPan(e,cover.id);return;}
     if(exact.type==='text'&&startTextDrag(e,exact))return;
     if(exact.type==='shape'&&startShapeDrag(e))return;
     if(exact.locked||frozenActive(exact,thawed)){
      if(e.evt?.touches?.[0]&&startScrollFallback(e,()=>{setSelected(exact.id);if(selected!==exact.id)onTapItem?.(exact.id);}))return;
      e.cancelBubble=true;setSelected(exact.id);if(selected!==exact.id)onTapItem?.(exact.id);return;
     }
     if(exact.type==='image')return; // Picture's own exact-body touch path selects/drags it
     e.cancelBubble=true;setSelected(exact.id);if(selected!==exact.id)onTapItem?.(exact.id);return;
    }
    // Beside every element (or empty board): board press only.
    e.cancelBubble=true;suppressPickRef.current=performance.now()+600;startPan(e,null,true);return;
   }
  }
  if(startTextDrag(e))return;if(startShapeDrag(e))return;const ti2=items.find(it=>it.id===e.target?.id?.());if(!panMode&&ti2&&(ti2.locked||frozenActive(ti2,thawed))&&startScrollFallback(e,null))return;startPan(e);};
 const startWrapPan=e=>{if(!panMode&&e.target!==wrapRef.current)return; // 0.6.0: wrap-margin swipe scrolls the page in move mode too; canvas presses belong to elements
 const w=wrapRef.current;panRef.current={startX:e.clientX,startY:e.clientY,left:w?w.scrollLeft:0,top:w?w.scrollTop:0,pageTop:window.scrollY||0,moved:false,onStage:false};};
 const movePan=e=>{const pan=panRef.current,w=wrapRef.current;if(!pan||!w)return;const dx=e.clientX-pan.startX,dy=e.clientY-pan.startY;if(Math.abs(dx)+Math.abs(dy)>4)pan.moved=true;const maxTop=w.scrollHeight-w.clientHeight;const next=dragCanvasScroll(pan,dx,dy,{maxLeft:w.scrollWidth-w.clientWidth,maxTop,rtl:getComputedStyle(w).direction==='rtl'});w.scrollLeft=next.left;w.scrollTop=next.top;if(maxTop<=0&&window.scrollTo)window.scrollTo(0,Math.max(0,(pan.pageTop||0)-dy));};
 const endPan=()=>{const pan=panRef.current;panRef.current=null;if(!pan)return;if(pan.tapSelectId){suppressPickRef.current=performance.now()+600;if(!pan.moved){setSelected(pan.tapSelectId);if(selected!==pan.tapSelectId)onTapItem?.(pan.tapSelectId);}}else if(!pan.moved&&(pan.onStage||pan.tapDeselect))setSelected(null);}; // 0.5.7: empty tap deselects in every mode (a moved drag still pans and keeps selection); 0.7.32: cover tap selects, cover drag pans only
 const selectedItem=items.find(it=>it.id===selected);
 const selectedAspect=selectedItem?.type==='image'?(()=>{if(selectedItem.cropAspect>0)return selectedItem.cropAspect;const a=imageContentAspect(selectedItem);return a?a.width/a.height:(selectedItem.height?selectedItem.width/selectedItem.height:undefined);})():undefined;
 const selectedGeom=selectedItem?.type==='image'?clampImageItem(selectedItem,selectedItem.frameContain?(selectedItem.containFrameHeight||baseH):effH,selectedItem.frameContain?900:effW):null;
 const selectedVisible=selectedGeom?{x:selectedGeom.x,y:selectedGeom.y,width:selectedGeom.width,height:selectedGeom.height}:null; // 0.2.37 body inside frame
 // 0.2.28: the long top (rotate/flip) handle stays inside the
 // frame too — its stem shortens only when the photo's top edge
 // is near the frame top, otherwise it keeps its long stem.
 // 0.2.31: measured from the VISIBLE top edge, so an expanded
 // photo filling the frame keeps the handle inside it.
 const selectedProxy=selectedVisible?proxyBoxForVisible(selectedVisible,scale,effH,selectedItem.rotation||0,effW):null;
 const rotateOffset=selectedProxy?rotateAnchorOffsetForBody(selectedVisible,selectedProxy,scale,effH,selectedItem.rotation||0,effW):50;
 // 0.5.9: move the Transformer proxy (and redraw the handles
 // layer) to the live drag body in the same frame.
 const syncImageHandles=(id,body,rotation=0)=>{
  const stage=stageRef.current;if(!stage)return;
  const proxyNode=stage.findOne('#'+id+'-proxy');if(!proxyNode)return;
  const box=handlesBoxForBody(body,scale,effH,rotation,effW);
  proxyNode.x(box.centreX);proxyNode.y(box.centreY);
  proxyNode.width(box.width);proxyNode.height(box.height);
  proxyNode.offsetX(box.width/2);proxyNode.offsetY(box.height/2);
  proxyNode.rotation(rotation);
  trRef.current?.forceUpdate?.();trRef.current?.getLayer()?.batchDraw();
 };
 const proxyHandlers={
  onTransformStart:()=>{
   if(!selectedGeom||selectedItem.locked)return;
   const node=stageRef.current?.findOne('#'+selectedItem.id);
   const v={x:selectedGeom.x,y:selectedGeom.y,width:selectedGeom.width,height:selectedGeom.height,...imageCropFractions(selectedGeom)};
   let region=null;
   if(node&&node.cropWidth()>0&&node.cropHeight()>0&&(v.fx1-v.fx0)>0&&(v.fy1-v.fy0)>0){
    const rw=node.cropWidth()/(v.fx1-v.fx0),rh=node.cropHeight()/(v.fy1-v.fy0);
    region={x:node.cropX()-v.fx0*rw,y:node.cropY()-v.fy0*rh,width:rw,height:rh};
   }
   expandRef.current={id:selectedItem.id,startBody:{x:selectedGeom.x,y:selectedGeom.y,width:selectedGeom.width,height:selectedGeom.height},startGeom:virtualFromBody(selectedGeom,selectedGeom.cropOffset,selectedAspect),cropAspect:selectedAspect,cropOffset:selectedGeom.cropOffset,region,pending:null,rotation:selectedItem.rotation||0,proxyInsets:proxyBoxForVisible(v,scale,effH,selectedItem.rotation||0,effW).insets};
  },
  onDragMove:e=>{
   // 0.5.9: dragging the handles box itself (Transformer back
   // rect) carries the photo with it in the same frame.
   if(!selectedGeom||selectedItem.locked)return;
   const body=bodyForProxyCentre(e.target.x(),e.target.y(),selectedGeom.width,selectedGeom.height,effW,effH);
   const node=stageRef.current?.findOne('#'+selectedItem.id);
   if(node){node.x(body.x+body.width/2);node.y(body.y+body.height/2);node.getLayer()?.batchDraw();}
   const checker=stageRef.current?.findOne('#'+selectedItem.id+'-checker');
   if(checker){checker.x(body.x+body.width/2);checker.y(body.y+body.height/2);}
   syncImageHandles(selectedItem.id,body,selectedItem.rotation||0);
   expandRef.current={...(expandRef.current||{}),dragBody:body};
  },
  onDragEnd:()=>{
   const body=expandRef.current?.dragBody;
   if(expandRef.current)expandRef.current.dragBody=undefined;
   if(body)patch(selectedItem.id,{x:body.x,y:body.y});
  },
  onTransformEnd:e=>{
   const ctx=expandRef.current;expandRef.current=null;
   e.target.scaleX(1);e.target.scaleY(1);
   if(!ctx)return;
   const g=ctx.pending||{...ctx.startBody,cropOffset:ctx.cropOffset,cropAspect:ctx.cropAspect};
   patch(ctx.id,{x:g.x,y:g.y,width:g.width,height:g.height,cropOffset:g.cropOffset,cropAspect:g.cropAspect,rotation:ctx.rotation});
  },
 };
 const expandCtx=selectedItem?.type==='image'?{
  get proxyInsets(){return expandRef.current?.proxyInsets||selectedProxy?.insets;},
  set proxyInsets(v){if(expandRef.current)expandRef.current.proxyInsets=v;},
  get startGeom(){return expandRef.current?.startGeom||(selectedGeom?virtualFromBody(selectedGeom,selectedGeom.cropOffset,selectedAspect):null);},
  get startBody(){return expandRef.current?.startBody||(selectedGeom?{x:selectedGeom.x,y:selectedGeom.y,width:selectedGeom.width,height:selectedGeom.height}:null);},
  get cropAspect(){return expandRef.current?.cropAspect||selectedAspect;},
  // 0.2.48 handle stability locks live in expandRef so they
  // survive re-renders for the whole drag.
  get rotating(){return expandRef.current?.rotating;},
  set rotating(v){if(expandRef.current)expandRef.current.rotating=v;},
  get stretchAxis(){return expandRef.current?.stretchAxis;},
  set stretchAxis(v){if(expandRef.current)expandRef.current.stretchAxis=v;},
  get lastBody(){return expandRef.current?.lastBody;},
  set lastBody(v){if(expandRef.current)expandRef.current.lastBody=v;},
  onExpand:(body,converted)=>{
   const ctx=expandRef.current;if(ctx)ctx.pending={...body,cropOffset:converted.cropOffset,cropAspect:converted.cropAspect};
   const node=stageRef.current?.findOne('#'+selectedItem.id);if(!node)return;
   node.x(body.x+body.width/2);node.y(body.y+body.height/2);node.width(body.width);node.height(body.height);node.offsetX(body.width/2);node.offsetY(body.height/2);
   // 0.2.42: while stretching vertically the body grows to the
   // frame top, so the long top handle's stem must shorten live
   // or its square exits above the frame mid-drag. Resize drags
   // only — onRotate still never touches the stem (0.2.39).
   if(trRef.current)trRef.current.rotateAnchorOffset(rotateAnchorOffsetForBody(body,proxyBoxForVisible(body,scale,effH,ctx?.rotation||selectedItem.rotation||0,effW),scale,effH,ctx?.rotation||selectedItem.rotation||0,effW));
   const region=ctx?.region;const f=converted.fractions;
   if(region){node.cropX(region.x+f.fx0*region.width);node.cropY(region.y+f.fy0*region.height);node.cropWidth((f.fx1-f.fx0)*region.width);node.cropHeight((f.fy1-f.fy0)*region.height);}
   node.getLayer()?.batchDraw();
  },
  onRotate:(rotation,body)=>{
   // 0.2.39: do NOT change rotateAnchorOffset mid-drag. Changing
   // the stem length makes the anchor jump away from the finger
   // and Konva computes the next step from the jumped anchor, so
   // rotation lags the drag (41.2deg on a 45deg drag, expanded).
   // The stem is capped inside the frame at render/commit time
   // (rotateOffset prop) for the committed angle.
   const ctx=expandRef.current;if(ctx){ctx.rotation=rotation;if(body)ctx.pending={...body,cropOffset:ctx.cropOffset,cropAspect:ctx.cropAspect};}
   const node=stageRef.current?.findOne('#'+selectedItem.id);
   if(node){if(body){node.x(body.x+body.width/2);node.y(body.y+body.height/2);node.width(body.width);node.height(body.height);node.offsetX(body.width/2);node.offsetY(body.height/2);
}
    node.rotation(rotation);node.getLayer()?.batchDraw();}
  },
 }:undefined;
 // touchAction:'none' at every zoom: with 'auto' the browser's
 // native scroll steals the touch drag on the photo itself
 // (vertical pull = page scroll, horizontal pull = wrap scroll),
 // so the element never slides on the phone (0.2.21). The page
 // still scrolls from outside the canvas.

 // 0.2.26, Hilal's explicit order after 0.2.23-0.2.25 failed on
 // his phone: «كان التصميم السابق جيد تستطيع عكس الصوره من المقبض
 // العلوي الطويل» — «أرجعي المقابض كما كانت قبل، واتركي عكس الصورة
 // من المقبض العلوي». Handles are therefore the previous Konva
 // Transformer anchors exactly as in 0.2.22 (same size/shape,
 // rotate anchor on its long stem above the photo, dragging it
 // flips/rotates the photo), with NO custom handle touch path, NO
 // enlarged invisible hit areas and NO max-size notice. Only the
 // field-confirmed successes stay: photo contained inside the gold
 // frame edges in both orientations, natural aspect, photo slide,
 // texts above images.
 const modeBtn=(value,label,disabled)=><button type="button" className="secondary" aria-pressed={mode===value} disabled={disabled} onClick={()=>{const next=pressModeButton({mode,selected,lastSelected:lastSelectedRef.current},value,items);lastSelectedRef.current=next.lastSelected;setMode(next.mode);setSelected(next.selected);setThawed(thawForMode(items,next.mode));}} style={{minWidth:44,fontSize:12,lineHeight:1.4,padding:'6px 10px',...(mode===value?{background:'#e9b94f',color:'#171411',fontWeight:'bold'}:{})}}>{label}</button>;
 return <div><div style={{display:'flex',justifyContent:'center',alignItems:'center',gap:12,marginBottom:8,flexWrap:'wrap'}}><button type="button" className="secondary" aria-label={tr("تصغير اللوحة")} disabled={zoom<=1} onClick={()=>setZoom(z=>Math.max(1,Math.round((z-.25)*100)/100))} style={{minWidth:44,fontSize:20,lineHeight:1}}>−</button><b style={{minWidth:52,textAlign:'center',fontSize:12}}>{Math.round(zoom*100)}{tr("٪")}</b><button type="button" className="secondary" aria-label={tr("تكبير اللوحة")} disabled={zoom>=4} onClick={()=>setZoom(z=>Math.min(4,Math.round((z+.25)*100)/100))} style={{minWidth:44,fontSize:20,lineHeight:1}}>+</button>{modeBtn('pan',tr("تحريك العرض"),false)}{modeBtn('move',tr("تحريك العنصر"),false)}<button type="button" className="secondary" disabled={!selectedItem||!!selectedItem.locked||frozenActive(selectedItem,thawed)} onClick={()=>{const a=autoAlignGeometry(selectedItem,effH,effW);if(a)patch(selectedItem.id,a);}} style={{minWidth:44,fontSize:12,lineHeight:1.4,padding:'6px 10px'}}>{tr("محاذاة تلقائيًا")}</button></div><div ref={wrapRef} className="konva-wrap" dir="ltr" onPointerDown={startWrapPan} onPointerMove={movePan} onPointerUp={endPan} onPointerCancel={endPan} style={{overflow:'hidden',justifyContent:effW*scale>frame.w?'flex-start':'center',alignItems:'center',height:frameHeight,touchAction:'none',cursor:panMode?'grab':'default'}}><Stage ref={stageRef} width={Math.round(effW*scale)} height={Math.round(effH*scale)} scaleX={scale} scaleY={scale} onMouseDown={startStagePress} onTouchStart={startStagePress}>
 {/* 0.2.33: items and handles clip at the GOLD editor frame itself
     (inset FRAME_INSET), not merely the board edges — Hilal: «نجح
     التوسيع لكن الصوره تخرج خارج إطار المحرر». The background alone
     fills the whole board. Nothing renders outside the gold frame,
     whatever a stored position says. The gold frame lives on the layer
     above the items, so a moving image can never cover/hide it
     (Hilal: «الصوره تتحرك والاطار يختفي»). */}
 <Layer><Rect width={effW} height={effH} fill={background} listening={false}/>{/* 0.7.17: transparent band extends to both board edges unclipped (clip inset stopped it short); other items stay clipped in gold frame */}{orderFrameFillBehind(items,effH).filter(it=>!it.hidden&&it.type==='shape'&&/-panel$/.test(it.id)).map(it=><VectorShape key={it.id+'|'+gradientSignature(it)+'|'+shadowSignature(it)} item={it} canvasHeight={effH} canvasWidth={effW} canDrag={!panMode} frozen={frozenActive(it,thawed)} onPick={e=>{if(performance.now()<suppressPickRef.current)return;const st=e?.target?.getStage?.();const r=st?.container?.()?.getBoundingClientRect?.();if(r&&r.width>0){const p0=evtPoint(e);const ds=r.width/effW;const pt={x:(p0.x-r.left)/ds,y:(p0.y-r.top)/ds};if(exactPick(pt,ds)?.id!==it.id)return;}setSelected(it.id);if(selected!==it.id)onTapItem?.(it.id);}} onPatch={p=>patch(it.id,p)}/>)}</Layer>
 <Layer clipX={FRAME_INSET} clipY={FRAME_INSET} clipWidth={effW-2*FRAME_INSET} clipHeight={effH-2*FRAME_INSET}>
 {orderFrameFillBehind(items,effH).filter(it=>!it.hidden&&!(it.type==='shape'&&/-panel$/.test(it.id))).map(it=>it.type==='image'?<Picture key={it.id+'|'+shadowSignature(it)} item={it} selected={selected===it.id} canvasHeight={effH} baseCanvasHeight={baseH} canvasWidth={effW} scale={scale} canDrag={!panMode} frozen={frozenActive(it,thawed)} onBodyDragStart={frameDragStart} onBodyDrag={frameDragMove} onBodyDragMove={(body,rotation)=>syncImageHandles(it.id,body,rotation)} onPick={()=>setSelected(it.id)} onPatch={(p,opts)=>patch(it.id,p,opts)}/>:it.type==='shape'?<VectorShape key={it.id+'|'+gradientSignature(it)+'|'+shadowSignature(it)} item={it} canvasHeight={effH} canvasWidth={effW} canDrag={!panMode} frozen={frozenActive(it,thawed)} onPick={e=>{if(performance.now()<suppressPickRef.current)return;const st=e?.target?.getStage?.();const r=st?.container?.()?.getBoundingClientRect?.();if(r&&r.width>0){const p0=evtPoint(e);const ds=r.width/effW;const pt={x:(p0.x-r.left)/ds,y:(p0.y-r.top)/ds};if(exactPick(pt,ds)?.id!==it.id)return;}setSelected(it.id);if(selected!==it.id)onTapItem?.(it.id);}} onPatch={p=>patch(it.id,p)}/>:<Text key={it.id+'|'+shadowSignature(it)} id={it.id} x={it.x} y={it.y} width={it.width} scaleX={1} scaleY={1} text={it.text} fontSize={it.fontSize} fontFamily={it.fontFamily||'Tahoma'} fontStyle={it.bold?'bold':'normal'} lineHeight={Math.max(it.lineHeight||1.2,arabicLineHeightFloor(it))} letterSpacing={effectiveLetterSpacing(it)} fill={it.fill} opacity={it.opacity??1} stroke={it.stroke||undefined} strokeWidth={it.strokeWidth||0} {...konvaShadowProps(it)} rotation={it.rotation||0} locked={!!it.locked} align={it.align||'center'} draggable={TEXT_BODY_DRAGGABLE} onClick={e=>{if(performance.now()<suppressPickRef.current)return;const st=e?.target?.getStage?.();const r=st?.container?.()?.getBoundingClientRect?.();if(r&&r.width>0){const p0=evtPoint(e);const ds=r.width/effW;const pt={x:(p0.x-r.left)/ds,y:(p0.y-r.top)/ds};if(exactPick(pt,ds)?.id!==it.id)return;}setSelected(it.id);if(selected!==it.id)onTapItem?.(it.id);}} onTap={e=>{if(performance.now()<suppressPickRef.current)return;const st=e?.target?.getStage?.();const r=st?.container?.()?.getBoundingClientRect?.();if(r&&r.width>0){const p0=evtPoint(e);const ds=r.width/effW;const pt={x:(p0.x-r.left)/ds,y:(p0.y-r.top)/ds};if(exactPick(pt,ds)?.id!==it.id)return;}setSelected(it.id);if(selected!==it.id)onTapItem?.(it.id);}} onTransformStart={e=>{const n=e.target;textTransformRef.current=startTextTransform(it,{x:it.x*scale,y:it.y*scale,width:(it.width||340)*scale,height:Math.max(1,n.height())*scale,rotation:(it.rotation||0)*Math.PI/180},scale,{x:n.scaleX(),y:n.scaleY()});}} onTransform={()=>{const st=textTransformRef.current;if(st&&st.id===it.id)st.anchor=st.anchor||trRef.current?.getActiveAnchor?.();}} onTransformEnd={e=>{const n=e.target;const st=textTransformRef.current&&textTransformRef.current.id===it.id?textTransformRef.current:startTextTransform(it,null,scale);const anchor=st.anchor||trRef.current?.getActiveAnchor?.();textTransformRef.current=null;const p=commitTextTransform(st,anchor,n.scaleX(),n.scaleY(),{x:n.x(),y:n.y(),rotation:n.rotation()});n.scaleX(1);n.scaleY(1);patch(it.id,p);}}/>)}
 </Layer>
 <Layer><Rect id="lawhati-editor-frame" x={FRAME_INSET} y={FRAME_INSET} width={effW-2*FRAME_INSET} height={effH-2*FRAME_INSET} stroke="#e9b94f" strokeWidth={5} cornerRadius={15} listening={false}/></Layer>
 <Layer>
 {selectedProxy&&!panMode&&canTransformItem(selectedItem)&&!frozenActive(selectedItem,thawed)&&<Rect locked={!!selectedItem.locked} id={selectedItem.id+'-proxy'} x={selectedProxy.x+selectedProxy.width/2} y={selectedProxy.y+selectedProxy.height/2} offsetX={selectedProxy.width/2} offsetY={selectedProxy.height/2} width={selectedProxy.width} height={selectedProxy.height} rotation={selectedItem.rotation||0} fill="rgba(0,0,0,0)" listening={false} {...proxyHandlers}/>}
 {/* 0.5.5: transparent handle fill, gold border only, so the image underneath stays visible; hitStrokeWidth unchanged. */}<Transformer ref={trRef} onTransformStart={()=>{suppressPickRef.current=performance.now()+600;}} onTransformEnd={()=>{suppressPickRef.current=performance.now()+600;}} rotateEnabled={!/-rule-(top|bottom)$/.test(selectedItem?.id||'')} rotateAnchorOffset={rotateOffset} keepRatio={false} flipEnabled={selectedItem?.type!=='text'} anchorSize={selectedItem?.type==='text'?TEXT_ANCHOR_SIZE:SHAPE_ANCHOR_SIZE} anchorCornerRadius={selectedItem?.type==='image'?0:2} anchorStrokeWidth={selectedItem?.type==='image'?1:1.5} anchorStyleFunc={node=>node.hitStrokeWidth(selectedItem?.type==='text'?TEXT_ANCHOR_HIT:SHAPE_ANCHOR_HIT)} borderStroke="#e9b94f" anchorStroke="#e9b94f" anchorFill="rgba(0,0,0,0)" boundBoxFunc={(oldBox,newBox)=>selectedItem?.type==='text'&&textTransformRef.current?.id===selectedItem.id?boundTextBox(oldBox,newBox,trRef.current?.getActiveAnchor?.()||textTransformRef.current.anchor,textTransformRef.current,{x:FRAME_INSET*scale,y:FRAME_INSET*scale,width:(effW-2*FRAME_INSET)*scale,height:(effH-2*FRAME_INSET)*scale}):selectedItem?.type==='shape'?boundShapeBox(oldBox,newBox,scale,effW,effH,{bandExtension:/-panel$/.test(selectedItem.id||''),bandMaxHeight:selectedItem.bandMaxHeight,minHeight:(selectedItem.shapeKind==='line'||selectedItem.shapeKind==='arrow')?Math.max(1,selectedItem.height||1):undefined,fixedHeight:/-rule-(top|bottom)$/.test(selectedItem.id||'')?Math.max(1,selectedItem.height||1):undefined}):boundTransformBox(oldBox,newBox,scale,effH,selectedAspect,expandCtx,effW)}/>
 </Layer></Stage></div></div>;
}
