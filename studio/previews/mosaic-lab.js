// Standalone Canvas material editor. All controls write one independent
// specimen, never a landing-page target, timing state or shared preference.
import {resolvedState,interpolateState} from "./mosaic-states.js";
import {MATERIAL_DEFAULTS,MATERIAL_CURVES,materialCurve} from "./mosaic-shader-tools.js";
import {mountCanvasControls,mountColorPopover,inspectorPresentation,bindCanvasRanges,iconButton,GRID_COUNTS,FONT_FAMILIES,TYPOGRAPHY_GLYPH,CANVAS_ICON_STROKE} from "./canvas-controls.js";
import {mountCanvasStudy} from "./mosaic-canvas-study.js";
import {CONTROL_CATEGORIES,normalizeControl,normalizeControlSettings,controlCategory,selectControlCategory,selectControlVariant} from "./canvas-control-preview.js";
import {CANVAS_STYLES,CANVAS_SHAPE_CATEGORIES,CANVAS_SHAPE_VARIANTS,canvasShapeCategory,changeCanvasShapeVariant,defaultCanvasShape,normalizeCanvasShape,canvasShapeSize,canvasShapePath,isCapturedCapsule} from "./canvas-shapes.js";
export const CANVAS_MATERIAL_KEY="dofinances.studio.canvas.material.v2";
export const DEFAULT_TEXT=Object.freeze({text:"LP 26",size:96,font:"system-ui",weight:"700",scale:1,stretchX:1,stretchY:1,rotation:0,gain:1,bold:false,italic:false,underline:false,grid:1});
const el=(tag,props={},...children)=>{const e=document.createElement(tag);Object.assign(e,props);e.append(...children);return e;};
// Clock is the original typographic material; the eight window endpoints are
// separate package bindings, never hover states or host tint presets.
export const DEFAULT_GLASS=Object.freeze({style:"clock",active:true,scheme:"dark"});
export function normalizeCanvasGlass(value){
 return {style:CANVAS_STYLES.includes(value?.style)?value.style:DEFAULT_GLASS.style,
  active:typeof value?.active==="boolean"?value.active:DEFAULT_GLASS.active,
  scheme:["dark","light"].includes(value?.scheme)?value.scheme:DEFAULT_GLASS.scheme};
}
export function canvasGlassTag(value){
 const {style,active,scheme}=normalizeCanvasGlass(value);
 if(style==="clock")return 2;
 if(style==="identity")return 27;
 const base={clear:3,regular:7,widget:11,dock:15,notification:19,window:23}[style];
 return base+(active?2:0)+(scheme==="light"?1:0);
}
export const freshSpecimen=()=>({glass:{...DEFAULT_GLASS},shape:defaultCanvasShape(),control:normalizeControl(),controlSettings:normalizeControlSettings(),fields:{...DEFAULT_TEXT},tint:{enabled:false,hex:"#ffffff",alpha:1,dual:false,second:"#61758c",angle:0,strength:1,depth:.5},material:{...MATERIAL_DEFAULTS,...Object.fromEntries(MATERIAL_CURVES.map(k=>[k,[1,1,1,1,1]]))}});
// Reset only the state owned by the selected inspector, including hidden pages.
export function resetInspectorModel(model,section,{includeTint=false}={}){
 const defaults=freshSpecimen();
 switch(section){
  case "tint":
   model.glass.style=defaults.glass.style;
   if(includeTint)model.tint=defaults.tint;
   break;
  case "text":
   model.shape=defaults.shape;
   for(const key of ["size","font","weight","bold","italic","underline"])model.fields[key]=defaults.fields[key];
   break;
  case "optics":
   model.material=defaults.material;model.fields.gain=defaults.fields.gain;
   break;
  case "controls":model.control=defaults.control;model.controlSettings=defaults.controlSettings;break;
 }
 return model;
}
export function readSpecimen(){const d=freshSpecimen();let v={};try{v=JSON.parse(localStorage.getItem(CANVAS_MATERIAL_KEY)||"{}")||{};}catch{}const m={glass:normalizeCanvasGlass(v.glass),shape:normalizeCanvasShape(v.shape,normalizeCanvasGlass(v.glass).style),control:normalizeControl(v.control),controlSettings:normalizeControlSettings(v.controlSettings),fields:{...d.fields,...v.fields},tint:{...d.tint,...v.tint},material:{...d.material,...v.material}};
 const numeric=(n,min,max,fallback)=>Number.isFinite(Number(n))&&n!==null&&n!==""?Math.max(min,Math.min(max,Number(n))):fallback;
 m.fields.text=typeof m.fields.text==="string"?m.fields.text.slice(0,160):d.fields.text;
 m.fields.font=FONT_FAMILIES.includes(m.fields.font)?m.fields.font:d.fields.font;
 m.fields.size=numeric(m.fields.size,8,240,d.fields.size);m.fields.scale=numeric(m.fields.scale,.25,3,1);m.fields.gain=numeric(m.fields.gain,0,1.8,1);m.fields.stretchX=numeric(m.fields.stretchX,.1,8,1);m.fields.stretchY=numeric(m.fields.stretchY,.1,8,1);m.fields.rotation=((numeric(m.fields.rotation,-360,360,0)%360)+360)%360;
 m.fields.weight=["100","200","300","400","500","600","700","800","900","950"].includes(String(m.fields.weight))?String(m.fields.weight):d.fields.weight;
 m.fields.grid=GRID_COUNTS.includes(Number(m.fields.grid))?Number(m.fields.grid):[5,8].includes(Number(m.fields.grid))?3:1;
 for(const k of ["bold","italic","underline"])m.fields[k]=m.fields[k]===true;
 m.tint.enabled=m.tint.enabled===true;m.tint.hex=/^#[0-9a-f]{6}$/i.test(m.tint.hex)?m.tint.hex:d.tint.hex;m.tint.alpha=numeric(m.tint.alpha,0,1,1);m.tint.dual=m.tint.dual===true;m.tint.second=/^#[0-9a-f]{6}$/i.test(m.tint.second)?m.tint.second:d.tint.second;m.tint.angle=Math.round(numeric(m.tint.angle,0,359,0));m.tint.strength=numeric(m.tint.strength,0,1,1);m.tint.depth=numeric(m.tint.depth,0,1,.5);
 const ranges={intensity:[0,2],thickness:[.05,4],falloff:[.1,4],tintStrength:[0,2],colorPreservation:[0,2],refractionStrength:[0,3],refractionDepth:[.05,4],blur:[-8,8],exposure:[0,4]};
 for(const [k,[min,max]] of Object.entries(ranges))m.material[k]=numeric(m.material[k],min,max,d.material[k]);
 m.material.tintStrength=d.material.tintStrength;
 for(const k of MATERIAL_CURVES)m.material[k]=materialCurve(m.material,k);
 return m;}
// Fixed abscissae match the shader's five uniformly spaced linear knots.
export const ADAPTIVE_AXES=Object.freeze([
 ["edge","Edge","Edge profile","Near edge","Far edge"],
 ["brightness","Brightness","Backdrop brightness","Dark","Bright"],
 ["busyness","Variation","Backdrop variation","Flat","Busy"],
 ["darkness","Darkness","Tint darkness","Light","Dark"],
 ["scale","Size","Size adaptation","10 px","96 px"]
]);
export function adaptiveDragValue(start,delta,height){
 return Math.min(2,Math.max(0,Math.round((start-2*delta/Math.max(1,height))*100)/100));
}
function mountAdaptive(grid,read,write){
 const ns="http://www.w3.org/2000/svg";
 const svgEl=(tag,attrs={},text)=>{const n=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);if(text!==undefined)n.textContent=text;return n;};
 const root=el("div",{className:"mosaic-adaptive-editor"}),nav=el("div",{className:"mosaic-adaptive-nav",role:"group",ariaLabel:"Adaptive response functions"});
 const title=el("h3"),reset=el("button",{type:"button",ariaLabel:"Reset curve",className:"mosaic-adaptive-reset"});
 reset.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/></svg>';
 const svg=svgEl("svg",{class:"mosaic-adaptive-graph","aria-label":"Adaptive response curve"});
 const fields=el("div",{className:"mosaic-adaptive-fields"}),plot=el("div",{className:"mosaic-adaptive-plot"},svg,fields);
 const start=el("span"),end=el("span");
 root.append(nav,el("div",{className:"mosaic-adaptive-main"},el("header",{className:"mosaic-adaptive-heading"},title,reset),plot,el("footer",{className:"mosaic-adaptive-axis"},start,end)));
 grid.append(root);
 let selected=0,drag=null,width=480,height=200;
 const buttons=[],inputs=[],handles=[],vertical=[],labels=[],horizontal=[],levels=[];
 const bounds=()=>({l:width<260?24:34,r:width-(width<260?18:25),t:34,b:height-19});
 const X=i=>{const {l,r}=bounds();return l+i*(r-l)/4;};
 const Y=v=>{const {t,b}=bounds();return b-v*(b-t)/2;};
 const key=()=>ADAPTIVE_AXES[selected][0],tick=i=>selected===4?[10,31.5,53,74.5,96][i]:i*25+"%";
 const format=v=>Number(v.toFixed(2))===v?v.toFixed(2):String(v);
 for(let j=0;j<5;j++){
  const level=svgEl("line",{class:j===2?"mosaic-adaptive-neutral":"mosaic-adaptive-gridline"}),label=svgEl("text",{"text-anchor":"end",class:"mosaic-adaptive-label"},(j/2).toFixed(1));
  horizontal.push(level);levels.push(label);svg.append(level,label);
 }
 for(let i=0;i<5;i++){
  const line=svgEl("line",{class:"mosaic-adaptive-tick"}),label=svgEl("text",{"text-anchor":"middle",class:"mosaic-adaptive-label"});
  vertical.push(line);labels.push(label);svg.append(line,label);
 }
 const area=svgEl("path",{class:"mosaic-adaptive-area"}),curve=svgEl("polyline",{class:"mosaic-adaptive-line"});svg.append(area,curve);
 function draw(force=false){
  if(plot.clientWidth>0){width=plot.clientWidth;height=plot.clientHeight;}
  svg.setAttribute("viewBox","0 0 "+width+" "+height);
  const {l,r,t,b}=bounds(),values=read(key());
  for(let j=0;j<5;j++){
   const y=Y(j/2);
   for(const [name,value] of Object.entries({x1:l,x2:r,y1:y,y2:y}))horizontal[j].setAttribute(name,value);
   levels[j].setAttribute("x",l-6);levels[j].setAttribute("y",y+3);
  }
  curve.setAttribute("points",values.map((v,i)=>X(i)+","+Y(v)).join(" "));
  area.setAttribute("d","M "+l+" "+Y(1)+" L "+values.map((v,i)=>X(i)+" "+Y(v)).join(" L ")+" L "+r+" "+Y(1)+" Z");
  values.forEach((v,i)=>{
   const x=X(i);
   for(const [name,value] of Object.entries({x1:x,x2:x,y1:23,y2:b}))vertical[i].setAttribute(name,value);
   labels[i].setAttribute("x",x);labels[i].setAttribute("y",height-5);labels[i].textContent=tick(i);
   handles[i].setAttribute("transform","translate("+x+" "+Y(v)+")");
   handles[i].setAttribute("aria-valuenow",v);
   const label=ADAPTIVE_AXES[selected][2]+" at "+tick(i)+(selected===4?" px":"");
   handles[i].setAttribute("aria-label",label+" multiplier");
   inputs[i].setAttribute("aria-label",label+" multiplier value");
   inputs[i].dataset.materialKey=key();inputs[i].style.left=x+"px";
   if(force||document.activeElement!==inputs[i])inputs[i].value=format(v);
  });
 }
 function set(i,value,force=false){
  if(!Number.isFinite(value))return;
  const a=read(key());a[i]=Math.min(2,Math.max(0,value));write(key(),a);draw(force);
 }
 function localY(e){
  const p=svg.createSVGPoint();p.x=e.clientX;p.y=e.clientY;
  return p.matrixTransform(svg.getScreenCTM().inverse()).y;
 }
 function finish(e){
  if(!drag||(e&&e.pointerId!==drag.id))return;
  const id=drag.id;handles[drag.i].removeAttribute("data-dragging");drag=null;
  if(svg.hasPointerCapture(id))svg.releasePointerCapture(id);
  draw();
 }
 for(let i=0;i<5;i++){
  const h=svgEl("g",{class:"mosaic-adaptive-handle",tabindex:0,role:"slider","aria-orientation":"vertical","aria-valuemin":0,"aria-valuemax":2,"data-point":i});
  h.append(svgEl("circle",{r:14,fill:"transparent"}),svgEl("circle",{r:10,class:"mosaic-adaptive-halo"}),svgEl("circle",{r:5.5,class:"mosaic-adaptive-point"}));
  handles.push(h);svg.append(h);
  h.addEventListener("pointerdown",e=>{
   if(!e.isPrimary||e.button!==0||drag)return;
   e.preventDefault();h.focus({preventScroll:true});drag={i,id:e.pointerId,y:localY(e),value:read(key())[i]};
   h.setAttribute("data-dragging","");svg.setPointerCapture(e.pointerId);
  });
  h.addEventListener("keydown",e=>{
   const v=read(key())[i],step=e.shiftKey?.1:.01;
   const next=e.key==="ArrowUp"?v+step:e.key==="ArrowDown"?v-step:e.key==="Home"?0:e.key==="End"?2:null;
   if(next!==null){e.preventDefault();set(i,Math.round(next*100)/100,true);}
  });
  const input=el("input",{type:"number",min:"0",max:"2",step:".01",inputMode:"decimal"});input.dataset.point=String(i);
  input.addEventListener("input",()=>{if(input.value!==""&&Number.isFinite(input.valueAsNumber))set(i,input.valueAsNumber);});
  input.addEventListener("change",()=>{if(input.value!==""&&Number.isFinite(input.valueAsNumber))set(i,input.valueAsNumber,true);else draw(true);});
  input.addEventListener("blur",()=>draw(true));input.addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();input.blur();}});
  inputs.push(input);fields.append(input);
 }
 svg.addEventListener("pointermove",e=>{
  if(!drag||e.pointerId!==drag.id)return;
  const {t,b}=bounds();set(drag.i,adaptiveDragValue(drag.value,localY(e)-drag.y,b-t),true);
 });
 for(const event of ["pointerup","pointercancel","lostpointercapture"])svg.addEventListener(event,finish);
 function select(i){
  finish();selected=i;const axis=ADAPTIVE_AXES[i];
  root.dataset.curve=axis[0];title.textContent=axis[2];start.textContent=axis[3];end.textContent=axis[4];
  buttons.forEach((b,j)=>b.setAttribute("aria-pressed",String(i===j)));draw(true);
 }
 ADAPTIVE_AXES.forEach((axis,i)=>{const b=el("button",{type:"button",textContent:axis[1]});b.dataset.curve=axis[0];b.onclick=()=>select(i);buttons.push(b);nav.append(b);});
 reset.onclick=()=>{finish();write(key(),[1,1,1,1,1]);draw(true);};
 const observer=new ResizeObserver(()=>{if(plot.clientWidth>0)draw();});observer.observe(plot);
 select(0);
 const paint=()=>{finish();draw(true);};paint.dispose=()=>observer.disconnect();return paint;
}
let disposeLab=null;
export function mountCanvasLab(){
 if(disposeLab)return disposeLab;
 const drawer=document.getElementById("studio-mosaic-drawer"),toggle=document.getElementById("studio-mosaic-toggle");
 const specimen=document.querySelector("[data-studio-projects-clock]");
 if(!drawer||!toggle||!specimen)return;
 const popped=new URLSearchParams(location.search).has("mosaic-popout");
 document.body.dataset.canvasStudy="specimen";document.body.dataset.canvasTarget="specimen";
 if(popped)document.body.dataset.mosaicPopout="true";
 specimen.setAttribute("data-canvas-specimen","");specimen.setAttribute("aria-hidden","true");specimen.tabIndex=-1;
 specimen.removeAttribute("data-public-target");
 const lifetime=new AbortController(),signal=lifetime.signal;
 let model=readSpecimen(),pending=0,persistTimer=0,dirty=false;
 const pointerMode=matchMedia("(pointer:coarse) and (hover:none)");
 const inspectorMode=()=>inspectorPresentation({userAgent:navigator.userAgent,platform:navigator.platform,maxTouchPoints:navigator.maxTouchPoints,mobile:navigator.userAgentData?.mobile===true,coarse:pointerMode.matches});
 function persist(){
  if(persistTimer){clearTimeout(persistTimer);persistTimer=0;}
  if(!dirty)return;
  try{localStorage.setItem(CANVAS_MATERIAL_KEY,JSON.stringify(model));dirty=false;}catch{}
 }
 function deferPersistence(){dirty=true;clearTimeout(persistTimer);persistTimer=setTimeout(persist,180);}
 window.addEventListener("pagehide",persist,{signal});
 document.addEventListener("visibilitychange",()=>{if(document.hidden)persist();},{signal});
 drawer.addEventListener("change",persist);
 drawer.addEventListener("focusout",persist);

 let lastTypography=null,lastLayoutScale=null,lastGlassStyle=null,lastShape=null,nativePath=null;
 const shapeIcons=[];
 // The package is already preloaded by Studio navigation. Import only its
 // admitted native Path producer; a failed load must not invent geometry.
 void import("./studio-notification.mjs").then(m=>{
  nativePath=m.nativePublicPath;
  if(typeof nativePath!=="function")throw Error("LP26 public Path producer unavailable");
  for(const {svg,kind} of shapeIcons)if(kind!=="text"){
   const q={...defaultCanvasShape(kind),width:36,height:kind==="circle"?36:kind.startsWith("capsule")?16:24,radius:8,tl:10,tr:3,br:9,bl:2};
   const path=svg.querySelector("path");path.setAttribute("d",canvasShapePath(nativePath,q));
  }
  apply(true);
 }).catch(error=>console.error("Canvas native shape path",error));
 function apply(layoutChanged=false){
  const v=resolvedState({action:{rest:model}},"action","rest",{});
  const paint=interpolateState(v,v,1);
  const shape=model.shape,isText=shape.kind==="text",affine=model.fields.rotation!==0||model.fields.stretchX!==1||model.fields.stretchY!==1,captured=isCapturedCapsule(shape,model.glass.style)&&!affine;
  const shapeKey=JSON.stringify(shape),shapeChanged=lastGlassStyle!==model.glass.style||lastShape!==shapeKey;
  specimen.dataset.canvasGlassStyle=model.glass.style;specimen.dataset.canvasShape=shape.kind;
  specimen.dataset.canvasCapturedCapsule=String(captured);
  // The existing destination field transports both text and native outlines.
  // Its clock-text marker selects coverage, while the region tag selects optics.
  specimen.setAttribute("data-glass-material",captured?(model.glass.style==="regular"?"regular":"clear"):"clock-text");
  if(captured){specimen.removeAttribute("data-glass-text");specimen.removeAttribute("data-glass-text-ready");}
  else specimen.setAttribute("data-glass-text","clock-text");
  if(isText){delete specimen.dataset.canvasShapePath;specimen.style.removeProperty("--canvas-shape-width");specimen.style.removeProperty("--canvas-shape-height");}
  else {
   const [width,height]=canvasShapeSize(shape);
   specimen.style.setProperty("--canvas-shape-width",width+"px");specimen.style.setProperty("--canvas-shape-height",height+"px");
   if(nativePath&&(shapeChanged||!specimen.dataset.canvasShapePath))specimen.dataset.canvasShapePath=canvasShapePath(nativePath,shape);
  }
  lastGlassStyle=model.glass.style;lastShape=shapeKey;
  const grid=GRID_COUNTS.includes(Number(v.fields.grid))?Number(v.fields.grid):1;
  const text=String(v.fields.text);
  if(specimen.dataset.canvasText!==text||Number(specimen.dataset.canvasGrid)!==grid){
   specimen.dataset.canvasText=text;specimen.dataset.canvasGrid=String(grid);
   specimen.replaceChildren(...Array.from({length:grid*grid},()=>el("span",{textContent:text})));
  }
  const typography=[grid,text,v.fields.size,v.fields.font,v.fields.weight,v.fields.bold,v.fields.italic,v.fields.underline];
  const typographyChanged=!lastTypography||typography.some((value,i)=>!Object.is(value,lastTypography[i]));
  if(typographyChanged){
   specimen.style.setProperty("--canvas-grid",String(grid));
   for(const [key,value] of Object.entries({"font-size":v.fields.size+"px","font-family":v.fields.font,"font-weight":v.fields.bold?Math.min(950,Math.max(700,Number(v.fields.weight)+200)):v.fields.weight,"font-style":v.fields.italic?"italic":"normal","text-decoration-line":v.fields.underline?"underline":"none","--canvas-underline":v.fields.underline?"1":"0","--studio-embolden":"0"}))specimen.style.setProperty(key,String(value),"important");
   lastTypography=typography;
  }
  if(typographyChanged||shapeChanged||layoutChanged||lastLayoutScale!==[v.fields.scale,model.fields.stretchX,model.fields.stretchY,model.fields.rotation].join("|")){
   const bodyStyle=getComputedStyle(document.body);
   const stageWidth=parseFloat(bodyStyle.getPropertyValue("--canvas-stage-width"))||innerWidth;
   const stageHeight=parseFloat(bodyStyle.getPropertyValue("--canvas-stage-height"))||innerHeight;
   const fit=Math.min(1,stageWidth/Math.max(1,specimen.offsetWidth),stageHeight/Math.max(1,specimen.offsetHeight));
   const zoom=Number(bodyStyle.getPropertyValue("--canvas-view-zoom"))||1;
   const scale=v.fields.scale*fit*zoom;
   specimen.dataset.canvasAffine=String(affine);specimen.dataset.canvasBaseScale=String(scale);
   specimen.style.setProperty("transform",affine?"rotate("+model.fields.rotation+"deg) scale("+scale*model.fields.stretchX+","+scale*model.fields.stretchY+")":"scale("+scale+")","important");
   lastLayoutScale=[v.fields.scale,model.fields.stretchX,model.fields.stretchY,model.fields.rotation].join("|");
   specimen.dataset.canvasGeometryUpdates=String((Number(specimen.dataset.canvasGeometryUpdates)||0)+1);
  }
  specimen.style.setProperty("--studio-clock-glow",String(v.fields.gain),"important");
  specimen.dataset.mosaicState="rest";specimen.dataset.canvasGlassTag=String(canvasGlassTag(model.glass));specimen.dataset.canvasGlassStyle=model.glass.style;specimen.dataset.canvasGlassActivity=model.glass.active?"active":"inactive";specimen.dataset.canvasGlassScheme=model.glass.scheme;specimen.__studioMosaic={...paint,glass:{...model.glass}};
  if(paint.rgba[3]>0)specimen.dataset.clockTint=paint.rgba.join(" ");else delete specimen.dataset.clockTint;
  window.dispatchEvent(new CustomEvent("dofinances:studio-mosaic-change",{detail:{urgent:true}}));
 }
 function commit(){deferPersistence();if(!pending)pending=requestAnimationFrame(()=>{pending=0;apply();});}
 const panel=el("section",{id:"studio-mosaic-lab",ariaLabel:"Material settings"}),status=el("p",{role:"status",hidden:true});
 const openKey="dofinances.studio.canvas.inspector.v1";
 let pageIndex=0, pages=[], anchor=null, reflowFrame=0, inspectorMotion=null, initialized=false;
 const reduceMotion=matchMedia("(prefers-reduced-motion: reduce)");
 function finishInspectorMotion(){
  if(inspectorMotion){const motion=inspectorMotion;inspectorMotion=null;motion.onfinish=null;motion.cancel();}
  delete drawer.dataset.inspectorAnimating;
  schedulePagination();
  window.dispatchEvent(new Event("dofinances:canvas-panel-moved"));
 }
 function setOpen(value){
  const open=popped||value,changed=drawer.dataset.open!==String(open),animate=initialized&&changed&&!popped&&!reduceMotion.matches;
  const from=animate?drawer.getBoundingClientRect().height:0,hadFocus=panel.contains(document.activeElement);
  if(changed&&inspectorMotion)finishInspectorMotion();
  toggle.hidden=true;drawer.inert=false;
  drawer.dataset.open=String(open);panel.hidden=panel.inert=!open;
  expand.hidden=popped||open;expand.setAttribute("aria-expanded",String(open));collapse.setAttribute("aria-expanded",String(open));
  toggle.setAttribute("aria-expanded",String(open));toggle.setAttribute("aria-pressed",String(open));
  if(!open&&hadFocus)expand.focus({preventScroll:true});
  if(!popped)try{sessionStorage.setItem(openKey,String(open));}catch{}
  if(animate){
   const to=drawer.getBoundingClientRect().height;
   if(Math.abs(from-to)>.5){
    drawer.dataset.inspectorAnimating="";
    // Each direction starts a fresh forward ease, including interrupted toggles.
    const motion=drawer.animate([{height:from+"px"},{height:to+"px"}],{duration:240,easing:"cubic-bezier(.22,.75,.25,1)"});
    inspectorMotion=motion;motion.onfinish=()=>{if(inspectorMotion===motion)finishInspectorMotion();};
   }
  }
  initialized=true;
  window.dispatchEvent(new Event("dofinances:canvas-panel-moved"));
 }
 let initiallyOpen=false;try{initiallyOpen=sessionStorage.getItem(openKey)==="true";}catch{}

 drawer.addEventListener("keydown",e=>{if(e.key==="Escape"&&!popped){e.preventDefault();setOpen(false);syncNav();}});
 const reset=iconButton(popped?"reset":"refresh","Reset specimen settings"),close=iconButton("x",popped?"Close window":"Close"),pop=iconButton(inspectorMode().icon,inspectorMode().label);
 function syncInspectorIcon(){const mode=inspectorMode();if(pop.dataset.canvasIcon===mode.icon)return;pop.replaceChildren(...iconButton(mode.icon,mode.label).childNodes);pop.dataset.canvasIcon=mode.icon;pop.title=mode.label;pop.setAttribute("aria-label",mode.label);}
 pointerMode.addEventListener("change",syncInspectorIcon,{signal});
 reset.classList.add("mosaic-reset-all");
 close.onclick=()=>{if(popped)window.close();else{setOpen(false);syncNav();}};
 toggle.replaceChildren(...iconButton("panel","Toggle inspector").childNodes);toggle.title="Toggle inspector";toggle.setAttribute("aria-label","Toggle inspector");
 toggle.onclick=()=>{setOpen(drawer.dataset.open!=="true");syncNav();};
 pop.onclick=()=>{persist();const win=window.open(new URL("/canvas?mosaic-popout=1",location.origin),"dofinances-mosaic-controls","popup,width=540,height=760,resizable=yes,scrollbars=no");if(win){win.focus();setOpen(false);syncNav();}else {status.hidden=false;status.textContent="Allow pop-ups to detach controls.";}};
 reset.onclick=()=>{model=freshSpecimen();sync();updateControlMode();commit();window.dispatchEvent(new Event("dofinances:canvas-reset-view"));};
 pop.classList.add("canvas-inspector-popout");
 const collapse=iconButton("collapseInspector","Collapse inspector"),expand=iconButton("expandInspector","Expand collapsed inspector");
 collapse.classList.add("canvas-inspector-collapse");expand.classList.add("canvas-inspector-expand");
 collapse.setAttribute("aria-controls",panel.id);expand.setAttribute("aria-controls",panel.id);
 collapse.onclick=()=>{setOpen(false);syncNav();};
 expand.onclick=()=>{setOpen(true);syncNav();collapse.focus({preventScroll:true});};
 reduceMotion.addEventListener("change",()=>{if(reduceMotion.matches)finishInspectorMotion();},{signal});
 const advanced=el("input",{type:"checkbox",ariaLabel:"Show advanced"});
 const advancedLabel=el("label",{className:"canvas-advanced-toggle"},el("span",{textContent:"Show advanced"}),advanced);
 try{advanced.checked=sessionStorage.getItem("dofinances.studio.canvas.advanced")==="true";}catch{}
 function syncAdvanced(){panel.dataset.showAdvanced=String(advanced.checked);try{sessionStorage.setItem("dofinances.studio.canvas.advanced",String(advanced.checked));}catch{}}
 advanced.onchange=syncAdvanced;syncAdvanced();
 const inspectorReset=iconButton("reset","Reset active inspector");
 inspectorReset.classList.add("canvas-inspector-reset");
 inspectorReset.onclick=()=>{
  if(current==="backdrop"){panel.querySelector('[data-section=backdrop] button[aria-label="Reset backdrop"]')?.click();return;}
  resetInspectorModel(model,current,{includeTint:popped});sync();showPages();commit();
 };
 const inspectorActions=el("div",{className:"canvas-inspector-actions"},inspectorReset,popped?close:pop);
 const toolbar=el("header",{className:"mosaic-toolbar"},el("div",{className:"mosaic-actions"},popped?reset:collapse,inspectorActions));
 const tabs=el("div",{className:"mosaic-simple-tabs",role:"group",ariaLabel:"Material settings"});
 const content=el("div",{className:"mosaic-simple-content"}),groups=[],painters=[];
 const pageButton=(label,path)=>{
  const b=el("button",{type:"button",ariaLabel:label});
  b.setAttribute("data-studio-tooltip-disabled","");
  b.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+path+'"/></svg>';
  return b;
 };
 const previous=pageButton("Previous control page","m15 6-6 6 6 6"),next=pageButton("Next control page","m9 6 6 6-6 6"),pageLabel=el("output",{ariaLive:"polite"}),pager=el("nav",{className:"canvas-control-pages",ariaLabel:"Control pages",hidden:true},previous,pageLabel,next);
 const footer=el("footer",{className:"canvas-inspector-footer"},pager,advancedLabel);
 panel.append(toolbar,...(popped?[tabs]:[]),content,status,footer);drawer.replaceChildren(panel,...(popped?[]:[expand]));
 const rail=el("nav",{id:"canvas-tool-rail",ariaLabel:"Canvas tools"});
 if(!popped){rail.append(tabs);document.body.append(rail);}
 let current="text",railSelected=true,backdropReturn=null;
 function updateControlMode(){window.dispatchEvent(new CustomEvent("dofinances:canvas-control-mode",{detail:current==="controls"?{id:model.control,settings:{...model.controlSettings}}:null}));}
 function syncNav(){for(const g of groups)g.button.setAttribute("aria-pressed",String(g.key===current&&railSelected));}
 function showPages(){
  drawer.dataset.section=current;
  advancedLabel.hidden=["backdrop","controls","coe","shine","tint"].includes(current);
  panel.setAttribute("aria-label",groups.find(g=>g.key===current)?.title||"Material settings");
  inspectorReset.disabled=["coe","shine"].includes(current);
  for(const g of groups)g.page.hidden=g.key!==current;
  paginate();syncNav();updateControlMode();window.dispatchEvent(new Event("dofinances:canvas-panel-moved"));
 }
 function activate(key,open=true){
  if(current!==key){
   if(key==="backdrop")backdropReturn={key:current,pageIndex,anchor};
   current=key;pageIndex=0;anchor=null;
  }
  railSelected=true;if(open)setOpen(true);showPages();
 }
 function returnFromBackdrop(){
  const previous=backdropReturn||{key:"text",pageIndex:0,anchor:null};
  backdropReturn=null;current=previous.key;pageIndex=previous.pageIndex;anchor=previous.anchor;pages=[];
  railSelected=true;setOpen(true);showPages();
 }
 // Pages hold existing DOM controls, not cloned inputs. An atomic row is
 // never split, and resizing preserves the current row whenever possible.
 function pageItems(grid){
  const wrappers=new Set(["canvas-scale-panel","canvas-weight-panel","canvas-text-specific","canvas-theme-panel","canvas-shape-specific"]);
  const classes=["canvas-mobile-details","canvas-choice-rows"];
  const rows=[];
  function walk(n){
   if(n.hidden||n.hasAttribute("data-canvas-persistent"))return;
   if(wrappers.has(n.id)||classes.some(c=>n.classList.contains(c))){for(const child of n.children)walk(child);}
   else if(n.getClientRects().length)rows.push(n);
  }
  for(const n of grid.children)walk(n);
  return rows;
 }
 function showControlPage(index){
  pageIndex=Math.max(0,Math.min(index,pages.length-1));
  const selected=pages[pageIndex]||[];
  for(const item of pages.flat())item.toggleAttribute("data-canvas-page-hidden",!selected.includes(item));
  anchor=selected[0]||null;
  pager.hidden=pages.length<=1;
  pageLabel.textContent=(pageIndex+1)+" / "+Math.max(1,pages.length);
  previous.disabled=pageIndex===0;
  next.disabled=pageIndex>=pages.length-1;
  drawer.dataset.controlPage=String(pageIndex+1);drawer.dataset.controlPages=String(Math.max(1,pages.length));
 }
 function paginate(){
  const group=groups.find(g=>g.key===current);
  if(!group||!drawer.clientHeight||panel.hidden||drawer.hasAttribute("data-inspector-animating"))return;
  const focus=document.activeElement;
  const preferred=pages.flat().find(n=>n.contains(focus))||anchor;
  delete panel.dataset.paginated;
  for(const n of panel.querySelectorAll("[data-canvas-page-item]")){delete n.dataset.canvasPageItem;n.removeAttribute("data-canvas-page-hidden");}
  const rows=pageItems(group.page.querySelector(".mosaic-simple-grid"));
  // Compact category/variant inspectors are one atomic page.
  if(current==="text"||current==="controls"){pages=[rows];showControlPage(0);return;}
  for(const n of rows)n.dataset.canvasPageItem="";
  panel.dataset.paginated="true";
  if(current==="optics"){
   // Stable semantic pages: Edges, Refraction and Adaptive. No nested pager.
   pages=opticalPages;
   const found=pages.findIndex(a=>a.includes(preferred));
   showControlPage(found>=0?found:pageIndex);
   return;
  }
  pager.hidden=true;
  const fits=()=>panel.getBoundingClientRect().height<=drawer.clientHeight+.5;
  if(fits()){pages=[rows];showControlPage(0);return;}
  pager.hidden=false;
  for(const n of rows)n.setAttribute("data-canvas-page-hidden","");
  pages=[];let batch=[];
  for(const n of rows){
   n.removeAttribute("data-canvas-page-hidden");
   if(batch.length&&!fits()){
    n.setAttribute("data-canvas-page-hidden","");
    pages.push(batch);for(const item of batch)item.setAttribute("data-canvas-page-hidden","");
    batch=[];n.removeAttribute("data-canvas-page-hidden");
   }
   batch.push(n);
  }
  if(batch.length)pages.push(batch);
  const found=pages.findIndex(a=>a.includes(preferred));
  showControlPage(found>=0?found:pageIndex);
 }
 function stepPage(delta){
  const target=pageIndex+delta;
  if(target>=0&&target<pages.length)showControlPage(target);
 }
 previous.onclick=()=>stepPage(-1);next.onclick=()=>stepPage(1);
 function schedulePagination(){if(!reflowFrame)reflowFrame=requestAnimationFrame(()=>{reflowFrame=0;paginate();});}
 function group(key,title){
  const page=el("section",{className:"mosaic-simple-page"}),button=popped?el("button",{type:"button",textContent:title}):iconButton(({text:"shapes",tint:"opacity",controls:"controls",optics:"lens",coe:"box-dashed",shine:"lamp",backdrop:"image"})[key],title);
  page.dataset.section=key;button.dataset.section=key;
  button.onclick=()=>{if(!popped&&current===key&&railSelected&&drawer.dataset.open==="true"){railSelected=false;syncNav();}else activate(key);};
  tabs.append(button);content.append(page);

  const grid=el("div",{className:"mosaic-simple-grid"});page.append(grid);groups.push({key,title,page,button});return grid;
 }
 function row(grid,label,description,control){const wrap=el("label",{className:"mosaic-simple-control"},el("span",{className:"mosaic-control-title",textContent:label}),control);if(description){wrap.title=description;wrap.append(el("small",{textContent:description}));control.setAttribute("aria-description",description);}grid.append(wrap);return wrap;}
 function textField(grid,label,key,type,options){const input=type==="select"?el("select"):el("input",{type});input.setAttribute("aria-label",label);if(type==="select")for(const s of options)input.append(el("option",{value:s,textContent:s}));row(grid,label,"",input);painters.push(()=>{if(type==="checkbox")input.checked=Boolean(model.fields[key]);else input.value=model.fields[key];});input.addEventListener(type==="text"?"input":"change",()=>{model.fields[key]=type==="checkbox"?input.checked:input.value;commit();});}
 function slider(grid,label,key,min,max,step,description,bucket="material"){
  const range=el("input",{type:"range",min:String(min),max:String(max),step:String(step)}),number=el("input",{type:"number",min:String(min),max:String(max),step:String(step)});
  range.setAttribute("aria-label",label);number.setAttribute("aria-label",label+" value");number.dataset.materialKey=key;
  const get=()=>model[bucket][key];
  const set=n=>{if(!Number.isFinite(n))return;n=Math.min(max,Math.max(min,n));model[bucket][key]=n;range.value=number.value=String(n);commit();};
  const box=el("div",{className:"mosaic-slider-pair"},range,number);
  const wrap=el("div",{className:"mosaic-simple-control"},el("span",{className:"mosaic-control-title",textContent:label}),box);if(description){wrap.title=description;wrap.append(el("small",{textContent:description}));for(const input of [range,number])input.setAttribute("aria-description",description);}grid.append(wrap);
  range.oninput=()=>set(Number(range.value));number.onchange=()=>{if(number.value.trim()===""){number.value=get();return;}set(Number(number.value));};painters.push(()=>{range.value=number.value=String(get());});
 }
 // Style and Shape are independent axes; keep internal route keys for
 // existing keyboard shortcuts and persistent inspector navigation.
 const glass=group("tint","Style");
 const glassPanel=el("section",{id:"canvas-theme-panel",className:"canvas-control-panel canvas-glass-panel",ariaLabel:"Glass style"});
 const glyphs={
  clock:'<circle cx="12" cy="12" r="8"/><path d="M12 7v5l3 2"/>',
  clear:'<rect x="4" y="4" width="16" height="16" rx="5"/>',
  regular:'<rect x="4" y="4" width="16" height="16" rx="5" fill="#fff" fill-opacity=".2"/>',
  identity:'<rect x="4" y="4" width="16" height="16" rx="5" stroke-dasharray="9 6"/>',
  widget:'<rect x="3" y="3" width="8" height="8" rx="2"/><rect x="13" y="3" width="8" height="8" rx="2"/><rect x="3" y="13" width="8" height="8" rx="2"/><rect x="13" y="13" width="8" height="8" rx="2"/>',
  dock:'<rect x="2" y="7" width="20" height="10" rx="4"/><path d="M7 10v4m5-4v4m5-4v4"/>',
  window:'<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M3 9h18M6 6.5h.5m2 0h.5"/>',
  notification:'<rect x="3" y="5" width="18" height="14" rx="3"/><circle cx="7.5" cy="10" r="1.5"/><path d="M11 10h7m-7 4h5"/>',
  dark:'<path d="M20 14a8.5 8.5 0 0 1-10-10A8.5 8.5 0 1 0 20 14Z"/>',
  light:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
  active:'<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3" fill="currentColor"/>',
  inactive:'<circle cx="12" cy="12" r="8"/><path d="M8 12h8"/>'
 };
 const choice=(label,icon,subtitle=true)=>{
  const b=el("button",{type:"button",className:"canvas-choice",ariaLabel:label,title:label});
  b.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+icon+'</svg>';
  if(subtitle)b.append(el("span",{className:"canvas-choice-label",textContent:label}));return b;
 };
 const glassButtons=[],materialRows=el("div",{className:"canvas-choice-rows",role:"group",ariaLabel:"Material"});
 const materialChoices=CANVAS_STYLES.map(value=>{
  const label=value[0].toUpperCase()+value.slice(1),b=choice(label,glyphs[value],false);b.dataset.glassChoice="style";b.dataset.glassValue=value;
  b.querySelector("svg").setAttribute("stroke-width","2");
  const caption=el("span",{className:"canvas-choice-label",textContent:label,ariaHidden:"true"});
  b.onclick=()=>{model.glass.style=value;sync();commit();};glassButtons.push({b,key:"style",value});
  return el("div",{className:"canvas-material-choice"},b,caption);
 });
 for(let i=0;i<materialChoices.length;i+=4)materialRows.append(el("div",{className:"canvas-choice-row canvas-material-row"},...materialChoices.slice(i,i+4)));
 glassPanel.append(el("span",{className:"canvas-choice-heading",textContent:"Material"}),materialRows);
 const toggleRow=el("div",{id:"canvas-material-toggles",role:"group",ariaLabel:"Material state"});
 if(!popped)for(const [label,key,options] of [["Appearance","scheme",[["Dark","dark","dark"],["Light","light","light"]]],["Activity","active",[["Active",true,"active"],["Inactive",false,"inactive"]]]]){
  const segments=el("div",{className:"canvas-glass-segments canvas-grid-segments",role:"group",ariaLabel:label,ariaOrientation:"vertical"});
  for(const [name,value,icon] of options){
   const b=choice(name,glyphs[icon],false);b.dataset.glassChoice=key;b.dataset.glassValue=String(value);
   b.onclick=()=>{model.glass[key]=value;sync();commit();};glassButtons.push({b,key,value});segments.append(b);
  }
  toggleRow.append(segments);
 }
 glass.append(glassPanel);
 painters.push(()=>{for(const {b,key,value} of glassButtons){b.setAttribute("aria-pressed",String(model.glass[key]===value));b.disabled=key!=="style"&&model.glass.style==="clock";}});
 const text=group("text","Shape");
 const shapeRows=el("div",{className:"canvas-choice-rows",role:"group",ariaLabel:"Shape"});
 const shapeButtons=CANVAS_SHAPE_CATEGORIES.map(([kind,label])=>{
  const b=choice(label,kind==="text"?TYPOGRAPHY_GLYPH:'<path d=""/>');
  b.dataset.shapeChoice=kind;
  const svg=b.querySelector("svg");
  if(kind!=="text"){svg.setAttribute("viewBox",kind==="circle"?"-3 -3 42 42":kind==="capsule"?"-3 -13 42 42":"-3 -9 42 42");shapeIcons.push({svg,kind});}
  svg.setAttribute("stroke-width",String(CANVAS_ICON_STROKE*svg.viewBox.baseVal.width/24));
  b.onclick=()=>{if(canvasShapeCategory(model.shape.kind)!==kind){model.shape=defaultCanvasShape(kind);sync();showPages();commit();}};return b;
 });
 shapeRows.append(el("div",{className:"canvas-choice-row canvas-shape-row"},...shapeButtons));
 text.append(shapeRows);
 const scaleHost=el("div",{className:"canvas-style-scale"});
 const divider=el("hr",{className:"canvas-shape-divider"});text.append(divider);
 const textSpecific=el("div",{id:"canvas-text-specific",role:"group",ariaLabel:"Text customization"}),shapeSpecific=el("div",{id:"canvas-shape-specific",role:"group",ariaLabel:"Shape customization"});
 text.append(textSpecific,shapeSpecific);
 const variant=el("select",{ariaLabel:"Shape variant"});
 const variantField=el("label",{className:"canvas-compact-field canvas-shape-variant"},el("span",{textContent:"Variant"}),variant);
 shapeSpecific.append(variantField);
 let variantCategory=null;
 variant.onchange=()=>{model.shape=changeCanvasShapeVariant(model.shape,variant.value);sync();showPages();commit();};
 function compactNumber(host,label,short,key,min,max,bucket){
  const input=el("input",{type:"number",min:String(min),max:String(max),step:"1",ariaLabel:label,inputMode:"numeric",title:label});
  input.dataset.materialKey=key;
  const caption=el("span",{textContent:short,ariaHidden:"true"});
  const field=el("label",{className:"canvas-compact-field",title:label},caption,input);
  field.dataset.compactKey=key;host.append(field);
  input.onchange=()=>{if(input.value.trim()!==""&&Number.isFinite(input.valueAsNumber)){model[bucket][key]=Math.min(max,Math.max(min,Math.round(input.valueAsNumber)));commit();}input.value=String(model[bucket][key]);};
  painters.push(()=>{if(document.activeElement!==input)input.value=String(model[bucket][key]);});
  return {field,input,caption,key};
 }
 const shapeControls=[["Width","W","width",8,800],["Height","H","height",8,800],["Corner radius","R","radius",0,400],["Top left","TL","tl",0,400],["Top right","TR","tr",0,400],["Bottom right","BR","br",0,400],["Bottom left","BL","bl",0,400]].map(([label,short,key,min,max])=>compactNumber(shapeSpecific,label,short,key,min,max,"shape"));
 if(popped){
  const format=el("div",{id:"canvas-text-panel"},el("div",{id:"canvas-format-panel",role:"group",ariaLabel:"Text formatting"}));
  for(const key of ["bold","italic","underline"]){
   const b=iconButton(key,key[0].toUpperCase()+key.slice(1));b.onclick=()=>{model.fields[key]=!model.fields[key];sync();commit();};format.firstElementChild.append(b);painters.push(()=>b.setAttribute("aria-pressed",String(Boolean(model.fields[key]))));
  }
  textSpecific.append(format);
  compactNumber(textSpecific,"Font size (px)","Size","size",8,240,"fields");
  for(const [label,key,options] of [["Weight","weight",["100","200","300","400","500","600","700","800","900","950"]],["Font family","font",FONT_FAMILIES]]){
   textField(textSpecific,label,key,"select",options);textSpecific.lastElementChild.dataset.compactKey=key;
  }
 }
 painters.push(()=>{
  const kind=model.shape.kind,category=canvasShapeCategory(kind),variants=CANVAS_SHAPE_VARIANTS[category];
  for(const b of shapeButtons)b.setAttribute("aria-pressed",String(b.dataset.shapeChoice===category));
  textSpecific.hidden=category!=="text";shapeSpecific.hidden=category==="text";
  variantField.hidden=!variants;
  if(variants&&variantCategory!==category){variant.replaceChildren(...variants.map(([value,label])=>el("option",{value,textContent:label})));variantCategory=category;}
  if(variants)variant.value=kind;
  for(const {field,input,caption,key} of shapeControls){
   field.hidden=key==="height"?kind==="circle":key==="radius"?!["continuous","circular","equalUneven"].includes(kind):["tl","tr","br","bl"].includes(key)?!kind.startsWith("uneven-"):false;
   if(key==="width"){const label=kind==="circle"?"Diameter":"Width";caption.textContent=kind==="circle"?"D":"W";field.title=input.title=label;input.setAttribute("aria-label",label);}
  }
  shapeSpecific.dataset.shapeCategory=category;shapeSpecific.dataset.uneven=String(kind.startsWith("uneven-"));
 });
 // The detached inspector has no Canvas perimeter; retain its tint access.
 if(popped){
  const trigger=el("button",{type:"button",textContent:"Tint and color",ariaLabel:"Choose canvas tint color"});
  glass.append(trigger);
  const picker=mountColorPopover({trigger,label:"Tint and color",signal,read:()=>{const t=model.tint;return {kind:"tint",first:t.hex,...t};},write:patch=>{for(const [k,v] of Object.entries(patch))model.tint[k==="first"?"hex":k]=v;if(!Object.hasOwn(patch,"enabled"))model.tint.enabled=true;sync();commit();}});
  const paint=()=>picker.refresh();paint.dispose=()=>picker.dispose();painters.push(paint);
 }
 const optics=group("optics","Optics");
 const heading=label=>el("span",{className:"canvas-choice-heading",textContent:label});
 optics.append(heading("Edges"));
 slider(optics,"Edge color","colorPreservation",0,2,.01,"Retention of the colored optical edge.");
 slider(optics,"Intensity","intensity",0,2,.01,"Brightness of the highlight.");slider(optics,"Thickness","thickness",.05,4,.01,"Width of the highlight band.");slider(optics,"Falloff","falloff",.1,4,.01,"How sharply the highlight fades.");slider(optics,"Light gain","gain",0,1.8,.01,"Fixed illumination strength.","fields");
 const edgePage=[...optics.children];
 optics.append(heading("Refraction and backdrop"));
 slider(optics,"Refraction","refractionStrength",0,3,.01,"Displacement of the backdrop.");slider(optics,"Depth","refractionDepth",.05,4,.01,"Depth of the refractive envelope.");slider(optics,"Blur offset","blur",-8,8,.1,"Changes the source mip level.");slider(optics,"Exposure","exposure",0,4,.01,"Brightness of sampled background.");
 const controls=group("controls","Controls");
 const controlRows=el("div",{className:"canvas-choice-rows",role:"group",ariaLabel:"Native control categories"});
 const selectControl=id=>{if(model.control!==id){model.control=id;sync();updateControlMode();deferPersistence();}};
 const controlButtons=[];
 const controlTiles=CONTROL_CATEGORIES.map(c=>{
  const b=choice(c.label,c.icon,false);b.dataset.controlChoice=c.id;
  b.querySelector("svg").setAttribute("stroke-width",String(CANVAS_ICON_STROKE));
  b.onclick=()=>selectControl(selectControlCategory(model.control,c.id));controlButtons.push(b);
  const caption=el("span",{className:"canvas-choice-label",textContent:c.label,ariaHidden:"true"});
  return el("div",{className:"canvas-control-category"},b,caption);
 });
 controlRows.append(el("div",{className:"canvas-choice-row canvas-control-category-row"},...controlTiles));
 const controlDivider=el("hr",{className:"canvas-shape-divider canvas-control-divider"});
 const controlVariants=el("div",{id:"canvas-control-specific",role:"group",ariaLabel:"Control variant"});
 controls.append(controlRows,controlDivider,controlVariants);
 const controlState=el("div",{className:"canvas-native-control-settings"});
 const stateButtons=[];
 for(const [label,key,choices] of [["Appearance","scheme",[["Dark","dark"],["Light","light"]]],["Activity","windowActive",[["Active",true],["Inactive",false]]]]){
  const group=el("div",{className:"canvas-native-control-state",role:"group",ariaLabel:"Control "+label.toLowerCase()});
  group.append(el("span",{className:"canvas-choice-heading",textContent:label}));
  const row=el("div",{className:"canvas-native-control-state-options"});
  for(const [name,value] of choices){
   const b=el("button",{type:"button",textContent:name,ariaLabel:"Control "+name});
   b.dataset.controlSetting=key;b.dataset.controlSettingValue=String(value);
   b.onclick=()=>{if(model.controlSettings[key]===value)return;model.controlSettings[key]=value;sync();updateControlMode();deferPersistence();};
   stateButtons.push({b,key,value});row.append(b);
  }
  group.append(row);controlState.append(group);
 }
 controls.append(controlState);
 painters.push(()=>{for(const {b,key,value} of stateButtons)b.setAttribute("aria-pressed",String(model.controlSettings[key]===value));});
 let variantControlCategory=null;
 painters.push(()=>{
  const category=controlCategory(model.control);
  for(const b of controlButtons)b.setAttribute("aria-pressed",String(b.dataset.controlChoice===category.id));
  const multiple=category.variants.length>1;
  controlDivider.hidden=controlVariants.hidden=!multiple;
  if(variantControlCategory!==category){
   controlVariants.replaceChildren(...(multiple?category.variants.map(([id,label])=>{
    const b=el("button",{type:"button",textContent:label,ariaLabel:label,title:label});b.dataset.controlVariant=id;
    b.onclick=()=>selectControl(selectControlVariant(model.control,id));return b;
   }):[]));
   variantControlCategory=category;
  }
  for(const b of controlVariants.children)b.setAttribute("aria-pressed",String(b.dataset.controlVariant===model.control));
 });
 const refractionPage=[...optics.children].slice(edgePage.length);
 painters.push(mountAdaptive(optics,key=>materialCurve(model.material,key),(key,values)=>{model.material[key]=values;commit();}));
 const opticalPages=[edgePage,refractionPage,[optics.lastElementChild]];
 // Reserved inspector views intentionally contain no property controls.
 group("coe","COE");group("shine","Shine");
 let backdropHost=null;if(!popped)backdropHost=group("backdrop","Backdrop");
 const tab=key=>groups.find(g=>g.key===key).button;
 // Primary rail: object settings, separator, scene settings; Controls is
 // its own top-level surface, rather than a member of the material panel.
 if(popped){tabs.replaceChildren(...["tint","text","optics","coe","shine","controls"].map(tab));}
 else {
  tabs.replaceChildren(tab("tint"),tab("text"),el("hr"),tab("optics"),tab("coe"),tab("shine"));
  const controlPanel=el("div",{className:"canvas-independent-controls",role:"group",ariaLabel:"Native control inspector"},tab("controls"));
  rail.append(controlPanel);
 }
 function sync(){for(const paint of painters)paint();}
 if(!popped){
  painters.push(mountCanvasControls({read:()=>model,write:(bucket,key,value)=>{model[bucket][key]=value;commit();},textHost:textSpecific,scaleHost}));
  [...rail.querySelectorAll("button")].forEach((button,i)=>button.setAttribute("aria-keyshortcuts","Meta+Shift+"+(i+1)));
  window.addEventListener("dofinances:canvas-layout",()=>apply(true),{signal});
  document.fonts?.addEventListener("loadingdone",()=>apply(true),{signal});
 }
 bindCanvasRanges(drawer);sync();setOpen(initiallyOpen);activate("text",false);apply();
 panel.dataset.mounted="true";
 const disposeStudy=!popped?mountCanvasStudy({toggle,resetButton:reset,backdropHost,scaleHost,materialToggles:toggleRow,showBackdrop:()=>activate("backdrop"),returnFromBackdrop,readText:()=>model.fields.text,writeText:value=>{model.fields.text=value;commit();},readScale:()=>model.fields.scale,writeScale:value=>{model.fields.scale=value;sync();commit();},readTransform:()=>({scale:model.fields.scale,stretchX:model.fields.stretchX,stretchY:model.fields.stretchY,rotation:model.fields.rotation}),writeTransform:value=>{for(const key of ["scale","stretchX","stretchY","rotation"])model.fields[key]=value[key];sync();commit();},resetScale:()=>{Object.assign(model.fields,{scale:1,stretchX:1,stretchY:1,rotation:0});sync();commit();}}):null;
 const paginationObserver=new ResizeObserver(schedulePagination);paginationObserver.observe(drawer);
 window.addEventListener("resize",()=>{if(inspectorMotion)finishInspectorMotion();else schedulePagination();},{passive:true,signal});
 window.addEventListener("dofinances:canvas-panel-moved",schedulePagination,{signal});
 document.addEventListener("change",e=>{if(e.target.matches("#mosaic-canvas-study select,[data-section=backdrop] select"))schedulePagination();},{signal});
 const statusObserver=new MutationObserver(schedulePagination);
 for(const node of [status,panel.querySelector(".canvas-color-status")].filter(Boolean))statusObserver.observe(node,{childList:true,characterData:true,subtree:true,attributes:true,attributeFilter:["hidden"]});
 paginate();
 window.addEventListener("storage",e=>{if(e.key===CANVAS_MATERIAL_KEY&&!dirty){model=readSpecimen();sync();updateControlMode();apply();}},{signal});
 disposeLab=()=>{
  persist();lifetime.abort();inspectorMotion?.cancel();paginationObserver.disconnect();statusObserver.disconnect();
  for(const paint of painters)paint.dispose?.();
  if(pending)cancelAnimationFrame(pending);if(reflowFrame)cancelAnimationFrame(reflowFrame);
  disposeStudy?.();rail.remove();drawer.remove();toggle.remove();
  delete document.body.dataset.canvasStudy;delete document.body.dataset.canvasTarget;delete document.body.dataset.mosaicPopout;
  disposeLab=null;
 };
 return disposeLab;
}
export function unmountCanvasLab(){disposeLab?.();}
if(typeof document!=="undefined"&&document.body.dataset.studioCanvas==="true")mountCanvasLab();
