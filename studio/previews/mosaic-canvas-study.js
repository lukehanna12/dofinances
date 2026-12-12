import {iconButton,mountColorPopover} from "./canvas-controls.js";
import {CANVAS_WALLPAPERS} from "./canvas-wallpapers.js";
import {mountControlPreview} from "./canvas-control-preview.js";
import {paddedObjectBounds,objectDragBounds,containsPoint,resizeObject,rotatePoint,snapRotation,normalizeRotation,measureObjectInk,projectObjectInk,unionObjectInk} from "./canvas-object-geometry.js";
// Canvas-only visual qualification. The source image is registered in the
// actual WebGPU scene, never painted over a finished glass result.
const KEY="dofinances.studio.canvas.backdrop.v2";
export const BACKDROPS=Object.freeze(["photo","color","gradient","bands","checker"]);
const W=1600,H=900;
const hex=value=>/^#[0-9a-f]{6}$/i.test(value)?value:"#61758c";
// The former Color Boundaries source is the single palette for both Rainbow modes.
export const RAINBOW=Object.freeze(["#17131b","#a72a42","#f6bc39","#f4f3e7","#247d58","#2d73c7","#6744b2","#1b1a22"]);
export function migrateCanvasBackdrop(saved){return saved.backdrop==="spectrum"?{...saved,backdrop:"bands",stepsRainbow:true}:saved;}
function rainbowSwatch(steps){return "linear-gradient(90deg,"+(steps?RAINBOW.map((c,i)=>c+" "+(i*100/RAINBOW.length)+"% "+((i+1)*100/RAINBOW.length)+"%"):RAINBOW).join(",")+")";}
const validColor=(v,fallback)=>/^#[0-9a-f]{6}$/i.test(v)?v:fallback;
const rgb=c=>[1,3,5].map(i=>parseInt(c.slice(i,i+2),16));
const mixColor=(a,b,t)=>"#"+rgb(a).map((v,i)=>Math.round(v+(rgb(b)[i]-v)*t).toString(16).padStart(2,"0")).join("");
export function backdropSVG(name,color="#61758c",width=W,height=H,options={}){
 const w=name==="checker"?Math.max(1,Math.round(width)):W,h=name==="checker"?Math.max(1,Math.round(height)):H;
 const solid={black:"#000000",charcoal:"#202020",gray:"#808080",white:"#ffffff",color:hex(color)};
 const rect=(x,y,w,h,fill)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>`;
 let body="";
 if(Object.hasOwn(solid,name))body=rect(0,0,W,H,solid[name]);
 else if(name==="gradient"){
  const colors=options.gradientRainbow?RAINBOW:[validColor(options.gradientFirst,"#000000"),validColor(options.gradientSecond,"#ffffff")];
  body='<defs><linearGradient id="g" color-interpolation="sRGB">'+colors.map((c,i)=>'<stop offset="'+i/(colors.length-1)+'" stop-color="'+c+'"/>').join("")+'</linearGradient></defs>'+rect(0,0,W,H,"url(#g)");
 }else if(name==="bands"){
  const c=validColor(options.stepsColor,"#ffffff");
  body=RAINBOW.map((anchor,i)=>rect(i*W/RAINBOW.length,0,W/RAINBOW.length,H,options.stepsRainbow?anchor:mixColor("#000000",c,i/(RAINBOW.length-1)))).join("");
 }
 else if(name==="checker"){
  const n=50;
  body='<defs><pattern id="p" width="'+(2*n)+'" height="'+(2*n)+'" patternUnits="userSpaceOnUse">'+rect(0,0,2*n,2*n,validColor(options.checkerFirst,"#eeeeee"))+rect(0,0,n,n,validColor(options.checkerSecond,"#202020"))+rect(n,n,n,n,validColor(options.checkerSecond,"#202020"))+'</pattern></defs>'+rect(0,0,w,h,"url(#p)");
 }
 else return null;
 return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">${body}</svg>`;
}
// Keep the optical specimen centered in the unobstructed rectangle, not
// in the full viewport and not beneath a hidden inspector.
export function canvasStageBounds({width,height,headerBottom,footerTop,railRight,inspector,mobile}){
 const left=railRight+12,top=headerBottom+10;
 const right=Math.max(left+40,inspector&&!mobile?inspector.left-12:width-12);
 const bottom=Math.max(top+40,Math.min(height,footerTop,inspector&&mobile?inspector.top:height)-10);
 return {width:right-left,height:bottom-top,x:(left+right)/2,y:(top+bottom)/2};
}
// Camera coordinates are CSS pixels relative to the available stage center.
export const VIEW_MIN=.25,VIEW_MAX=4;
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
export function zoomCanvasView(view,center,anchor,factor){
 const zoom=clamp(view.zoom*factor,VIEW_MIN,VIEW_MAX),ratio=zoom/view.zoom;
 return {zoom,x:anchor.x-center.x-(anchor.x-center.x-view.x)*ratio,y:anchor.y-center.y-(anchor.y-center.y-view.y)*ratio};
}
export function limitCanvasView(view,stage){
 return {zoom:clamp(view.zoom,VIEW_MIN,VIEW_MAX),x:clamp(view.x,-stage.width/2,stage.width/2),y:clamp(view.y,-stage.height/2,stage.height/2)};
}
const make=(tag,props={})=>Object.assign(document.createElement(tag),props);
export function mountCanvasStudy({toggle,resetButton,backdropHost,scaleHost,materialToggles,resetScale,showBackdrop,returnFromBackdrop,readText,writeText,readScale,writeScale,readTransform,writeTransform}={}){
 if(document.getElementById("mosaic-canvas-study"))return;
 const defaults={backdrop:"gradient",color:"#61758c",wallpaper:CANVAS_WALLPAPERS[0].url,gradientFirst:"#000000",gradientSecond:"#ffffff",gradientRainbow:false,stepsColor:"#ffffff",stepsRainbow:false,checkerFirst:"#eeeeee",checkerSecond:"#202020"};
 let saved={};try{saved=JSON.parse(sessionStorage.getItem(KEY)||"{}")||{};}catch{}
 const cfg={...defaults,...migrateCanvasBackdrop(saved)};
 if(!BACKDROPS.includes(cfg.backdrop)){const old={black:"#000000",charcoal:"#202020",gray:"#808080",white:"#ffffff"};if(old[cfg.backdrop]){cfg.color=old[cfg.backdrop];cfg.backdrop="color";}else cfg.backdrop=defaults.backdrop;}
 cfg.color=hex(cfg.color);for(const k of ["gradientFirst","gradientSecond","stepsColor","checkerFirst","checkerSecond"])cfg[k]=validColor(cfg[k],defaults[k]);for(const k of ["gradientRainbow","stepsRainbow"])cfg[k]=cfg[k]===true;if(!CANVAS_WALLPAPERS.some(w=>w.url===cfg.wallpaper))cfg.wallpaper=defaults.wallpaper;
 const root=make("section",{id:"mosaic-canvas-study"});root.setAttribute("aria-label","Mosaic evaluation backdrop");
 const backdrop=make("select");backdrop.setAttribute("aria-label","Backdrop");
 for(const k of BACKDROPS)backdrop.append(make("option",{value:k,textContent:({photo:"Image",black:"Pure black",charcoal:"Charcoal",gray:"Mid gray",white:"Pure white",color:"Flat",gradient:"Luminance",bands:"Steps",checker:"Grid"})[k]}));
 const label=make("div",{className:"canvas-backdrop-segments"});label.setAttribute("role","group");label.setAttribute("aria-label","Backdrop");
 const segments=BACKDROPS.map((k,i)=>{const b=iconButton(({photo:"image",color:"color",gradient:"gradient",bands:"bands",checker:"checker"})[k],backdrop.options[i].textContent);b.dataset.backdrop=k;b.onclick=()=>{cfg.backdrop=k;sync();if(k==="photo")showBackdrop?.();};label.append(b);return b;});
 const color=make("input",{type:"color",value:cfg.color});color.setAttribute("aria-label","Custom backdrop color");
 const colorSwatch=make("div",{className:"canvas-tint-swatch",title:"Backdrop fill color"}),colorChip=make("span"),colorTrigger=make("button",{type:"button",className:"canvas-picker-trigger",ariaLabel:"Backdrop fill color",title:"Backdrop fill color"});
 color.hidden=true;color.tabIndex=-1;color.setAttribute("aria-hidden","true");colorSwatch.append(colorChip,color,colorTrigger);
 const colorGroup=make("div",{id:"canvas-backdrop-color"});
 const divider=make("hr",{className:"canvas-backdrop-divider",ariaHidden:"true"});
 colorGroup.append(colorSwatch,divider);label.prepend(colorGroup);
 const actions=make("div",{className:"canvas-header-actions"});if(toggle)actions.append(toggle);
 root.append(label,actions);
 // Both selectors operate on the same authored backdrop state and actual
 // GPU scene source. The inspector is not a separate preview.
 const inspectorSelect=backdrop.cloneNode(true),inspectorColor=color.cloneNode(true),inspectorTrigger=make("button",{type:"button",className:"canvas-picker-field-trigger",ariaLabel:"Choose backdrop colors"},);
 const lifetime=new AbortController(),signal=lifetime.signal;
 const compact=matchMedia("(max-width:720px)");
 const shortLabels={photo:"Image",color:"Flat",gradient:"Luminance",bands:"Steps",checker:"Grid"};
 function syncHeaderLabels(){for(const option of backdrop.options)option.textContent=compact.matches?shortLabels[option.value]:Array.from(inspectorSelect.options).find(o=>o.value===option.value).textContent;}
 compact.addEventListener("change",syncHeaderLabels,{signal});syncHeaderLabels();
 const inspectorLabel=make("label",{className:"canvas-inspector-field"}),inspectorColorLabel=make("div",{className:"canvas-inspector-field"});
 inspectorLabel.append(make("span",{textContent:"Backdrop"}),inspectorSelect);
 inspectorColorLabel.append(make("span",{textContent:"Backdrop colors"}),inspectorColor,inspectorTrigger);
 const reset=make("button",{type:"button",textContent:"Reset backdrop",ariaLabel:"Reset backdrop"});
 const gallery=make("div",{className:"canvas-wallpaper-gallery"});gallery.setAttribute("role","group");gallery.setAttribute("aria-label","Wallpaper images");
 const wallpaperButtons=CANVAS_WALLPAPERS.map(w=>{const b=make("button",{type:"button",title:w.name,ariaLabel:w.name,className:"canvas-wallpaper-card"});const thumbnail=make("img",{crossOrigin:"anonymous",src:w.url,alt:"",loading:"lazy",decoding:"async",draggable:false});b.append(thumbnail);b.onclick=()=>{cfg.backdrop="photo";cfg.wallpaper=w.url;sync();};gallery.append(b);return b;});
 // Translate a conventional wheel only when the bottom drawer actually
 // has horizontal overflow. Side inspectors retain native vertical scroll.
 gallery.addEventListener("wheel",e=>{
  if(e.ctrlKey||e.metaKey||e.shiftKey||gallery.scrollWidth<=gallery.clientWidth+1||Math.abs(e.deltaY)<=Math.abs(e.deltaX))return;
  const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?gallery.clientWidth:1);
  if(delta<0&&gallery.scrollLeft<=0||delta>0&&gallery.scrollLeft>=gallery.scrollWidth-gallery.clientWidth-1)return;
  e.preventDefault();gallery.scrollLeft+=delta;
 },{passive:false});
 const galleryViewport=make("div",{className:"canvas-wallpaper-viewport"});galleryViewport.append(gallery);
 if(backdropHost)backdropHost.append(inspectorLabel,inspectorColorLabel,galleryViewport,reset);
 const image=make("img",{id:"mosaic-canvas-backdrop",alt:"",draggable:false,crossOrigin:"anonymous"});image.setAttribute("aria-hidden","true");image.hidden=true;
 document.body.prepend(image);document.body.append(root);
 let revision=0,sourceKey=undefined,controlPreview=null,sourceFailure=null;
 const readColors=()=>cfg.backdrop==="gradient"?{kind:"gradient",first:cfg.gradientFirst,second:cfg.gradientSecond,rainbow:cfg.gradientRainbow}:cfg.backdrop==="bands"?{kind:"steps",first:cfg.stepsColor,rainbow:cfg.stepsRainbow}:cfg.backdrop==="checker"?{kind:"checker",first:cfg.checkerFirst,second:cfg.checkerSecond}:{kind:"flat",first:cfg.color};
 const writeColors=patch=>{const keys=cfg.backdrop==="gradient"?{first:"gradientFirst",second:"gradientSecond",rainbow:"gradientRainbow"}:cfg.backdrop==="bands"?{first:"stepsColor",rainbow:"stepsRainbow"}:cfg.backdrop==="checker"?{first:"checkerFirst",second:"checkerSecond"}:{first:"color"};for(const [k,v] of Object.entries(patch))if(keys[k])cfg[keys[k]]=v;sync();};
 const pickers=[colorTrigger,inspectorTrigger].map(trigger=>mountColorPopover({trigger,read:readColors,write:writeColors,label:"Backdrop colors",signal}));
 function sync(){
  backdrop.value=inspectorSelect.value=cfg.backdrop;segments.forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.backdrop===cfg.backdrop)));const paletteState=readColors();color.value=inspectorColor.value=paletteState.first;colorGroup.hidden=color.disabled=inspectorColorLabel.hidden=!["color","gradient","bands","checker"].includes(cfg.backdrop);inspectorTrigger.disabled=colorTrigger.disabled=inspectorColor.disabled=color.disabled;colorChip.style.background=paletteState.rainbow?rainbowSwatch(paletteState.kind==="steps"):paletteState.second?"linear-gradient(90deg,"+paletteState.first+","+paletteState.second+")":paletteState.first;inspectorTrigger.style.setProperty("--picker-chip",colorChip.style.background);inspectorTrigger.textContent=paletteState.rainbow?"Rainbow":paletteState.second?"Two colors":paletteState.first.toUpperCase();for(const p of pickers)p.refresh();
  document.body.dataset.canvasBackdrop=cfg.backdrop;
  gallery.hidden=galleryViewport.hidden=cfg.backdrop!=="photo";inspectorLabel.hidden=cfg.backdrop==="photo";reset.hidden=cfg.backdrop==="photo";
  wallpaperButtons.forEach((b,i)=>b.setAttribute("aria-pressed",String(CANVAS_WALLPAPERS[i].url===cfg.wallpaper)));
  const photo=cfg.backdrop==="photo";
  const next=photo?(cfg.wallpaper===defaults.wallpaper?null:cfg.wallpaper):backdropSVG(cfg.backdrop,cfg.color,innerWidth,innerHeight,cfg);
  if(next!==sourceKey){sourceKey=next;const token=++revision;
   sourceFailure=null;delete document.body.__studioCanvasBackdropError;
   document.body.dataset.canvasBackdropRevision=String(token);
   delete document.body.dataset.canvasBackdropReadyRevision;
   controlPreview?.refresh();
   const ready=()=>{
    if(token!==revision)return;
    document.body.dataset.canvasBackdropReadyRevision=String(token);
    window.__dashboardGpuControls?.invalidateBackdrop();controlPreview?.refresh();
   };
   const failed=()=>{
    if(token!==revision)return;sourceKey=undefined;sourceFailure="The selected backdrop could not be decoded. Choose it again.";
    gallery.dataset.loadError="true";gallery.setAttribute("aria-label","Wallpaper images. Selected image could not be loaded; choose again.");controlPreview?.refresh();
   };
   if(next){
    const candidate=new Image();candidate.crossOrigin="anonymous";
    candidate.onload=()=>{if(token!==revision)return;image.onload=()=>{if(token!==revision)return;image.hidden=false;image.setAttribute("data-glass-paint","scene");ready();};image.onerror=failed;image.src=candidate.src;};
    candidate.onerror=failed;
    delete gallery.dataset.loadError;gallery.setAttribute("aria-label","Wallpaper images");
    candidate.src=photo?next:"data:image/svg+xml;charset=utf-8,"+encodeURIComponent(next);
   }else{image.onload=null;image.onerror=null;image.removeAttribute("data-glass-paint");image.hidden=true;image.removeAttribute("src");ready();}
  }
  try{sessionStorage.setItem(KEY,JSON.stringify(cfg));}catch{}
  controlPreview?.refresh();window.dispatchEvent(new Event("dofinances:canvas-panel-moved"));
 }
 for(const n of [backdrop,inspectorSelect])n.onchange=()=>{cfg.backdrop=n.value;sync();};
 for(const n of [color,inspectorColor])n.oninput=n.onchange=()=>{writeColors({first:n.value});};
 reset.onclick=()=>{Object.assign(cfg,defaults);sync();};sync();
 const drawer=document.getElementById("studio-mosaic-drawer"),rail=document.getElementById("canvas-tool-rail");
 // A transparent input surface sits above the GPU specimen, but below
 // every control. Camera transforms affect the actual glyph geometry.
 const surface=make("div",{id:"canvas-viewport",tabIndex:0});
 surface.setAttribute("role","region");surface.setAttribute("aria-label","Canvas object. Select to edit text; drag inside the bounds to move; drag edges or corners to resize; Shift-drag corners to preserve proportions; drag the rotation control to rotate; scroll inside to zoom.");
 const tools=make("div",{id:"canvas-view-tools",className:"canvas-control-panel"});
 tools.setAttribute("role","group");tools.setAttribute("aria-label","Canvas view controls");
 const icon=(name,label,path)=>{const b=make("button",{type:"button",id:name,title:label,ariaLabel:label});b.dataset.canvasIcon=name;b.innerHTML='<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+path+'</svg>';return b;};
 const minus=icon("canvas-zoom-out","Zoom out",'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4M7.5 10.5h6"/>');
 const plus=icon("canvas-zoom-in","Zoom in",'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4M7.5 10.5h6m-3-3v6"/>');
 const resetView=icon("canvas-reset-view","Reset view",'<path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5"/><circle cx="12" cy="12" r="3"/>');
 const zoomLabel=make("output",{textContent:"100%"});zoomLabel.setAttribute("aria-label","Canvas zoom");
 minus.setAttribute("aria-keyshortcuts","Meta+Minus");plus.setAttribute("aria-keyshortcuts","Meta+Plus");const zoomPanel=make("div",{id:"canvas-zoom-panel",className:"canvas-control-panel"});zoomPanel.append(minus,zoomLabel,plus,resetView);tools.append(zoomPanel);if(resetButton){
  resetButton.id="canvas-header-reset";actions.append(resetButton);
  const glyph=resetButton.querySelector("svg"),reducedMotion=matchMedia("(prefers-reduced-motion: reduce)");
  // The dedicated refresh glyph is authored in canvas-controls: the
  // conventional Lucide rotate-ccw shape normalized to a 16-unit height.
  // Occasional pointer feedback. Retarget a CSS transition from its current
  // angle rather than restarting a keyframe on rapid consecutive clicks.
  // Keyboard and reduced-motion resets stay immediate.
  let turn=0;
  reducedMotion.addEventListener("change",()=>{turn=0;glyph?.style.removeProperty("transform");},{signal});
  resetButton.addEventListener("click",e=>{
   if(e.detail===0||reducedMotion.matches||!glyph)return;
   glyph.style.transform="rotate("+(turn-=360)+"deg)";
  },{signal});
 }document.body.append(surface,tools);if(scaleHost)tools.append(scaleHost);if(materialToggles)document.body.append(materialToggles);
 const bottomTint=document.getElementById("canvas-bottom-tint");if(bottomTint)tools.append(bottomTint);
 const box=make("div",{className:"canvas-object-box"});box.hidden=true;
 ["nw","n","ne","e","se","s","sw","w"].forEach(c=>{const n=make("span",{className:"canvas-corner-thumb"});n.dataset.corner=c;box.append(n);});
 const rotation=make("div",{className:"canvas-object-rotation"}),rotateButton=icon("canvas-rotate-object","Rotate object",'<path d="M20 11a8 8 0 1 0-2.4 5.7M20 4v7h-7"/>'),angleLabel=make("output",{textContent:"0°"});rotateButton.dataset.rotateObject="";angleLabel.setAttribute("aria-label","Object rotation");rotation.append(rotateButton,angleLabel);box.append(rotation);
 const editor=make("input",{type:"text",className:"canvas-inline-text-editor",ariaLabel:"Edit canvas text",maxLength:160,autocomplete:"off",spellcheck:false});editor.hidden=true;
 surface.append(box,editor);const specimen=document.querySelector("[data-canvas-specimen]");
 let selected=false,drag=null,lastPointer=null,editCell=0,inkCache=null,inkKey="";
 const metrics=document.createElement("canvas").getContext("2d");
 function transform(){return readTransform?.()||{scale:Number(readScale?.()??1),stretchX:1,stretchY:1,rotation:0};}
 function origin(){const r=specimen.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2};}
 function layoutRect(){const t=getComputedStyle(specimen),m=new DOMMatrix(t.transform),o=origin(),width=parseFloat(t.width)*Math.hypot(m.a,m.b),height=parseFloat(t.height)*Math.hypot(m.c,m.d);return {left:o.x-width/2,top:o.y-height/2,right:o.x+width/2,bottom:o.y+height/2,width,height};}
 function localPoint(q){return rotatePoint(q,origin(),-transform().rotation);}
 function worldPoint(q){return rotatePoint(q,origin(),transform().rotation);}
 function inkRects(){
  if(specimen.dataset.canvasShape!=="text")return [layoutRect()];
  const r=layoutRect(),t=getComputedStyle(specimen),width=parseFloat(t.width),height=parseFloat(t.height),grid=Number(specimen.dataset.canvasGrid)||1,text=specimen.dataset.canvasText??specimen.textContent;
  if(!metrics||!(width>0&&height>0))return [r];
  const key=JSON.stringify([text,width,height,grid,t.fontFamily,t.fontSize,t.fontWeight,t.fontStyle,t.direction,t.fontKerning,t.letterSpacing,t.columnGap,t.rowGap,t.getPropertyValue("--canvas-underline"),document.fonts?.status]);
  if(key!==inkKey){inkKey=key;inkCache=measureObjectInk(metrics,text,t,width,height,grid);}
  return projectObjectInk(r,width,height,inkCache);
 }
 function objectRect(){return unionObjectInk(inkRects());}
 function bounds(){return paddedObjectBounds(objectRect());}
 function dragBounds(){return objectDragBounds(bounds());}
 function textAt(q){if(specimen.dataset.canvasShape!=="text")return -1;return inkRects().findIndex(r=>containsPoint(r,localPoint(q)));}
 function editorRect(){const r=layoutRect(),t=getComputedStyle(specimen),m=new DOMMatrix(t.transform),sx=Math.hypot(m.a,m.b),sy=Math.hypot(m.c,m.d),grid=Number(specimen.dataset.canvasGrid)||1,gx=(parseFloat(t.columnGap)||0)*sx,gy=(parseFloat(t.rowGap)||0)*sy,w=(r.width-gx*(grid-1))/grid,h=(r.height-gy*(grid-1))/grid;return {left:r.left+(editCell%grid)*(w+gx),top:r.top+Math.floor(editCell/grid)*(h+gy),width:w,height:h};}

 function updateBox(){
  const r=editorRect(),b=bounds(),s=surface.getBoundingClientRect();
  const a=transform().rotation,bc=worldPoint({x:b.left+b.width/2,y:b.top+b.height/2});
  box.style.cssText="left:"+(bc.x-b.width/2-s.left)+"px;top:"+(bc.y-b.height/2-s.top)+"px;width:"+b.width+"px;height:"+b.height+"px;transform:rotate("+a+"deg)";
  angleLabel.value=String(Math.round(normalizeRotation(a))%360)+"°";rotation.style.setProperty("--counter-angle",-a+"deg");
  const t=getComputedStyle(specimen);
  const ec=worldPoint({x:r.left+r.width/2,y:r.top+r.height/2}),matrix=new DOMMatrix(t.transform),sx=Math.hypot(matrix.a,matrix.b)||1,sy=Math.hypot(matrix.c,matrix.d)||1;
  editor.style.left=(ec.x-r.width/(sx/sy)/2-s.left)+"px";editor.style.top=(ec.y-r.height/2-s.top)+"px";editor.style.width=Math.max(12,r.width/(sx/sy)+2)+"px";editor.style.height=Math.max(1,r.height)+"px";editor.style.transform="rotate("+a+"deg) scaleX("+sx/sy+")";
  editor.style.fontFamily=t.fontFamily;editor.style.fontWeight=t.fontWeight;editor.style.fontStyle=t.fontStyle;const scale=sy;editor.style.fontSize=(parseFloat(t.fontSize)*scale)+"px";editor.style.letterSpacing=t.letterSpacing==="normal"?"normal":(parseFloat(t.letterSpacing)*scale)+"px";editor.style.textAlign="center";
  if(lastPointer)cursorAt(lastPointer);
 }
 function select(value){selected=value;box.hidden=!value;surface.dataset.selected=String(value);if(!value){editor.blur();editor.hidden=true;}updateBox();}
 function cursorAt(e){const q={x:e.clientX,y:e.clientY};surface.dataset.objectCursor=!containsPoint(dragBounds(),localPoint(q))?"default":textAt(q)>=0?(selected?"text":"pointer"):"grab";}
 function openEditor(e){
  if(specimen.dataset.canvasShape!=="text")return;
  editor.value=String(readText?.()??"");editCell=e?Math.max(0,textAt({x:e.clientX,y:e.clientY})):0;editor.hidden=false;updateBox();editor.focus({preventScroll:true});
  let index=editor.value.length;
  if(e&&metrics){
   const r=editor.getBoundingClientRect(),t=getComputedStyle(editor);
   metrics.font=t.fontStyle+" "+t.fontWeight+" "+t.fontSize+" "+t.fontFamily;
   if("letterSpacing" in metrics)metrics.letterSpacing=t.letterSpacing==="normal"?"0px":t.letterSpacing;
   const full=metrics.measureText(editor.value).width,localPointInEditor=localPoint({x:e.clientX,y:e.clientY}),cell=editorRect(),ratio=cell.width/Math.max(1,editor.offsetWidth),local=(localPointInEditor.x-cell.left)/ratio-(editor.offsetWidth-full)/2;
   let best=Infinity;
   for(const i of [...new Intl.Segmenter(undefined,{granularity:"grapheme"}).segment(editor.value)].map(x=>x.index).concat(editor.value.length)){
    const distance=Math.abs(metrics.measureText(editor.value.slice(0,i)).width-local);if(distance<best){best=distance;index=i;}
   }
  }
  editor.setSelectionRange(index,index);
 }
 editor.addEventListener("input",()=>{writeText?.(editor.value);});
 editor.addEventListener("blur",()=>{editor.hidden=true;});
 editor.addEventListener("keydown",e=>{if(e.key==="Escape"||e.key==="Enter"){e.preventDefault();editor.blur();surface.focus({preventScroll:true});}});

 let stage=null,view={x:0,y:0,zoom:1},last="",frame=0;
 const pointers=new Map();
 function renderView(){
  if(!stage)return;
  view=limitCanvasView(view,stage);
  const values={"--canvas-stage-width":stage.width+"px","--canvas-stage-height":stage.height+"px","--canvas-live-center":stage.y+"px","--canvas-specimen-x":(stage.x+view.x)+"px","--canvas-specimen-y":(stage.y+view.y)+"px","--canvas-view-zoom":String(view.zoom)};
  for(const [key,value] of Object.entries(values))document.body.style.setProperty(key,value);
  zoomLabel.textContent=Math.round(view.zoom*100)+"%";minus.disabled=view.zoom<=VIEW_MIN;plus.disabled=view.zoom>=VIEW_MAX;
  surface.dataset.zoom=String(view.zoom);surface.dataset.panX=String(view.x);surface.dataset.panY=String(view.y);
  window.dispatchEvent(new Event("dofinances:canvas-layout"));updateBox();controlPreview?.refresh();
 }
 function scheduleView(){if(!frame)frame=requestAnimationFrame(()=>{frame=0;renderView();});}
 function zoomAt(factor,anchor){if(!stage)return;view=limitCanvasView(zoomCanvasView(view,stage,anchor||stage,factor),stage);scheduleView();}
 function resetCamera(){select(false);view={x:0,y:0,zoom:1};resetScale?.();scheduleView();}
 window.addEventListener("dofinances:canvas-reset-view",resetCamera,{signal});
 minus.onclick=()=>zoomAt(1/1.25);plus.onclick=()=>zoomAt(1.25);resetView.onclick=resetCamera;
 surface.addEventListener("wheel",e=>{if(!stage||!containsPoint(bounds(),localPoint({x:e.clientX,y:e.clientY})))return;e.preventDefault();const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?stage.height:1);zoomAt(Math.exp(-clamp(delta,-400,400)*.0025),{x:e.clientX,y:e.clientY});},{passive:false});
 function geometry(){const p=[...pointers.values()];return p.length===2?{x:(p[0].x+p[1].x)/2,y:(p[0].y+p[1].y)/2,d:Math.max(1,Math.hypot(p[0].x-p[1].x,p[0].y-p[1].y))}:p[0];}
 surface.addEventListener("pointerdown",e=>{
  if(e.button!==0||pointers.size>=2||e.target===editor)return;
  const q={x:e.clientX,y:e.clientY},corner=e.target.closest("[data-corner]")?.dataset.corner,rotating=!!e.target.closest("[data-rotate-object]");
  if(!corner&&!rotating&&!containsPoint(dragBounds(),localPoint(q))){select(false);return;}
  select(true);e.preventDefault();surface.dataset.pointerFocus="true";surface.focus({preventScroll:true});
  pointers.set(e.pointerId,q);surface.setPointerCapture(e.pointerId);
  if(pointers.size===1){const o=origin();drag={start:q,corner,rotating,rect:objectRect(),origin:o,view:{...view},transform:transform(),edit:!corner&&!rotating&&textAt(q)>=0,moved:false};}else if(drag)drag.pinch=true;
 });
 surface.addEventListener("pointermove",e=>{
  lastPointer=e;cursorAt(e);if(!pointers.has(e.pointerId)||!stage)return;
  const before=geometry();pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});const after=geometry();
  if(drag&&!drag.moved&&Math.hypot(e.clientX-drag.start.x,e.clientY-drag.start.y)<3&&pointers.size===1)return;
  if(drag)drag.moved=true;surface.dataset.grabbing="true";editor.blur();
  if(pointers.size===2){view=zoomCanvasView(view,stage,before,after.d/before.d);view=limitCanvasView({...view,x:view.x+after.x-before.x,y:view.y+after.y-before.y},stage);}
  else if(drag?.rotating&&!drag.pinch){const angle=p=>Math.atan2(p.y-drag.origin.y,p.x-drag.origin.x)*180/Math.PI;writeTransform?.({...drag.transform,rotation:snapRotation(drag.transform.rotation+angle(after)-angle(drag.start))});}
  else if(drag?.corner&&!drag.pinch){const next=resizeObject(drag.rect,drag.origin,drag.corner,drag.start,after,drag.transform,e.shiftKey);writeTransform?.(next);view=limitCanvasView({...drag.view,x:drag.view.x+next.x,y:drag.view.y+next.y},stage);}
  else if(drag&&!drag.pinch)view=limitCanvasView({...drag.view,x:drag.view.x+after.x-drag.start.x,y:drag.view.y+after.y-drag.start.y},stage);
  else view=limitCanvasView({...view,x:view.x+after.x-before.x,y:view.y+after.y-before.y},stage);
  scheduleView();
 });
 function finish(e){if(!pointers.delete(e.pointerId))return;if(surface.hasPointerCapture(e.pointerId))surface.releasePointerCapture(e.pointerId);if(!pointers.size){delete surface.dataset.grabbing;if(e.type==="pointerup"&&drag?.edit&&!drag.moved&&!drag.pinch)openEditor(e);drag=null;}}
 for(const type of ["pointerup","pointercancel","lostpointercapture"])surface.addEventListener(type,finish);
 window.addEventListener("blur",()=>{for(const id of [...pointers.keys()])finish({pointerId:id});},{signal});
 surface.addEventListener("blur",()=>{delete surface.dataset.pointerFocus;});
 rotateButton.addEventListener("keydown",e=>{if(!["ArrowLeft","ArrowRight","ArrowUp","ArrowDown","Home"].includes(e.key))return;e.preventDefault();e.stopPropagation();const t=transform();writeTransform?.({...t,rotation:e.key==="Home"?0:normalizeRotation(t.rotation+ (["ArrowRight","ArrowUp"].includes(e.key)?1:-1)*(e.shiftKey?90:1))});});
 surface.addEventListener("keydown",e=>{if(e.target===editor||e.target===rotateButton)return;if(e.key==="Escape"){select(false);return;}if(e.key==="Enter"){e.preventDefault();select(true);openEditor();return;}if(selected&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&(e.key.length===1||e.key==="Backspace")){e.preventDefault();openEditor();if(e.key==="Backspace")editor.value=editor.value.slice(0,-1);else editor.value+=e.key;writeText?.(editor.value);editor.setSelectionRange(editor.value.length,editor.value.length);}});
 window.addEventListener("keydown",e=>{if(!e.metaKey||e.altKey||e.ctrlKey||e.shiftKey&&!["+" ,"="].includes(e.key))return;if(["+","=","-"].includes(e.key)){e.preventDefault();zoomAt(e.key==="-"?1/1.25:1.25);}}, {signal});
 controlPreview=mountControlPreview({surface,signal,source:()=>{
  if(sourceFailure||document.body.__studioCanvasBackdropError)return {ready:false,error:sourceFailure??document.body.__studioCanvasBackdropError};
  const receipt=document.body.__studioCanvasBackdropReceipt;
  const viewport=[innerWidth,innerHeight,devicePixelRatio,visualViewport?.width??innerWidth,visualViewport?.height??innerHeight];
  if(!receipt||receipt.revision!==String(revision)||receipt.viewport.some((v,i)=>v!==viewport[i]))return {ready:false};
  if(!image.hidden){
   const r=image.getBoundingClientRect();
   if(receipt.visibleRect.some((v,i)=>v!==[r.left,r.top,r.width,r.height][i])||receipt.url!==image.currentSrc)return {ready:false};
  }
  return {...receipt,ready:true,pixels:document.body.__studioCanvasBackdropPixels};
 }});
 window.addEventListener("dofinances:canvas-control-mode",e=>{
  const active=e.detail!=null,was=document.body.dataset.canvasTarget==="control";
  if(active!==was){select(false);surface.inert=active;document.body.dataset.canvasTarget=active?"control":"specimen";delete document.body.__studioCanvasBackdropReceipt;delete document.body.__studioCanvasBackdropPixels;delete document.body.__studioCanvasBackdropError;window.__dashboardGpuControls?.invalidateBackdrop();window.dispatchEvent(new Event("dofinances:canvas-layout"));window.dispatchEvent(new CustomEvent("dofinances:studio-mosaic-change",{detail:{urgent:true}}));}
  controlPreview.select(typeof e.detail==="object"?e.detail?.id:e.detail,typeof e.detail==="object"?e.detail?.settings:undefined);
 },{signal});
 const specimenObserver=new ResizeObserver(updateBox);specimenObserver.observe(specimen);
 window.addEventListener("dofinances:studio-mosaic-change",updateBox,{signal});
 function positionSpecimen(){
  const headerRect=root.getBoundingClientRect();
  document.body.style.setProperty("--studio-nav-center",(headerRect.top+headerRect.height/2)+"px");
  document.body.style.setProperty("--canvas-header-bottom",headerRect.bottom+"px");
  const mobile=matchMedia("(max-width:840px) and (min-height:451px), (max-width:599px)").matches;
  const inspector=drawer?.getBoundingClientRect(),expanded=drawer?.dataset.open==="true"||drawer?.hasAttribute("data-inspector-animating");
  const bottom=mobile&&inspector?inspector.top-8:innerHeight-8;
  // One measured axis owns the refresh, appearance, activity and tint centers.
  // The four bottom panels share a single layout container and equal edge gaps.
  const resetRect=resetButton?.getBoundingClientRect(),axis=resetRect?resetRect.left+resetRect.width/2:innerWidth-26;
  tools.style.left="8px";tools.style.bottom=(innerHeight-bottom)+"px";
  tools.style.right="calc("+(innerWidth-axis)+"px - var(--canvas-dock-size) / 2)";
  if(materialToggles&&resetRect){materialToggles.style.left=axis+"px";materialToggles.style.top=(resetRect.bottom+8)+"px";}
  const railAvailable=Math.max(0,bottom-tools.offsetHeight-headerRect.bottom-16);rail.style.maxHeight=railAvailable+"px";rail.style.setProperty("--canvas-rail-button",Math.max(20,Math.min(36,Math.floor((railAvailable-40)/6)))+"px");
  // Measure after updating the rail's responsive button size and dock.
  // Reading the previous rail width here leaves the specimen one layout
  // behind until a later ResizeObserver or backdrop selection.
  const railRect=rail.getBoundingClientRect();
  const footerTop=Math.min(tools.getBoundingClientRect().top,!mobile&&!expanded&&inspector?inspector.top:Infinity);
  document.body.style.setProperty("--canvas-footer-height","0px");
  const outer=canvasStageBounds({width:innerWidth,height:innerHeight,headerBottom:headerRect.bottom,footerTop,railRight:railRect.right,inspector:mobile||expanded?inspector:null,mobile});
  stage=outer;
  const values=[stage.width,stage.height,stage.y,stage.x];
  const next=values.join(",");if(last===next)return;last=next;
  surface.style.cssText="left:"+(stage.x-stage.width/2)+"px;top:"+(stage.y-stage.height/2)+"px;width:"+stage.width+"px;height:"+stage.height+"px";
  renderView();
 }
 const observer=new ResizeObserver(positionSpecimen);for(const n of [root,drawer,rail,tools])if(n)observer.observe(n);
 const attributes=new MutationObserver(positionSpecimen);if(drawer)attributes.observe(drawer,{attributes:true,attributeFilter:["data-open","data-review","data-inspector-animating"]});
 window.addEventListener("dofinances:canvas-panel-moved",positionSpecimen,{signal});
 window.addEventListener("resize",()=>{positionSpecimen();if(cfg.backdrop==="checker")sync();},{passive:true,signal});positionSpecimen();
 return ()=>{
  lifetime.abort();controlPreview?.dispose();for(const p of pickers)p.dispose();observer.disconnect();attributes.disconnect();specimenObserver.disconnect();if(frame)cancelAnimationFrame(frame);
  revision++;image.onload=null;image.onerror=null;for(const node of [image,root,surface,tools,bottomTint,materialToggles].filter(Boolean))node.remove();
  for(const key of ["--studio-nav-center","--canvas-header-bottom","--canvas-footer-height","--canvas-stage-width","--canvas-stage-height","--canvas-live-center","--canvas-specimen-x","--canvas-specimen-y","--canvas-view-zoom"])document.body.style.removeProperty(key);
  delete document.body.dataset.canvasBackdrop;delete document.body.dataset.canvasBackdropRevision;delete document.body.dataset.canvasBackdropReadyRevision;delete document.body.__studioCanvasBackdropReceipt;delete document.body.__studioCanvasBackdropPixels;delete document.body.__studioCanvasBackdropError;
 };
}
