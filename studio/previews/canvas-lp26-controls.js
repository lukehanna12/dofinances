// Canvas hosts the published LP26 native-control APIs; no optical equations
// are reimplemented here. The selected object samples the actual Canvas source.
import {mountColorPopover} from "./canvas-controls.js";
const el=(tag,props={},...nodes)=>{const n=document.createElement(tag);Object.assign(n,props);n.append(...nodes);return n;};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const KEY="dofinances.studio.canvas.controls.v1",OBJECT_KEY="dofinances.studio.canvas.object.v1";
const glyphs={
 mosaic:'<path d="M4 19V5l8 10 8-10v14"/>',
 button:'<rect x="3" y="6" width="18" height="12" rx="6"/><path d="M9 12h6"/>',
 segmented:'<rect x="3" y="6" width="18" height="12" rx="3"/><path d="M9 6v12M15 6v12"/>',
 toolbar:'<rect x="2.5" y="6" width="19" height="12" rx="6"/><rect x="5" y="9" width="5" height="6" rx="2"/><path d="M13 12h1m3 0h1"/>',
 slider:'<path d="M3 12h7m5 0h6"/><rect x="9" y="8.5" width="6" height="7" rx="3.5"/>',
 dropdown:'<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M6 10h5m3 1 2 2 2-2"/>',
 toggle:'<rect x="3" y="6" width="18" height="12" rx="6"/><circle cx="15" cy="12" r="4"/>'
};
function glyph(id){const s=el("span",{className:"lp26-object-glyph",ariaHidden:"true"});s.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'+glyphs[id]+'</svg>';return s;}
function chevron(){const s=el("span",{className:"lp26-card-chevron",ariaHidden:"true"});s.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';return s;}
export const CONTROL_CATALOG=Object.freeze([
 {id:"button",title:"Button",kind:"button",width:68.5,height:24,glass:true},
 {id:"segmented",title:"Segmented",kind:"segmented",width:169.5,height:24,glass:false},
 {id:"toolbar",title:"Toolbar",kind:"toolbar-segmented",width:184.5,height:36,glass:true},
 {id:"slider",title:"Slider",kind:"slider",width:240,height:16,glass:true},
 {id:"dropdown",title:"Dropdown",kind:"dropdown",width:94,height:24,glass:true},
 {id:"toggle",title:"Toggle",kind:"toggle",width:54,height:24,glass:false}
].map(Object.freeze));
export const OPTICAL_FIELDS=Object.freeze([
 ["refraction","Inner refraction",0,3,.05],["depth","Inner depth",.1,3,.05],
 ["outer","Outer refraction",0,3,.05],["outerDepth","Outer depth",.1,3,.05],
 ["blur","Blur",0,3,.05],["face","Face opacity",0,1,.01],
 ["shadow","Shadow opacity",0,1,.01],["bleed","Bleed opacity",0,1,.01]
].map(Object.freeze));
export const controlKind=(entry,cfg)=>entry.id==="segmented"&&cfg.glass?"glass-segmented":entry.id==="toggle"&&cfg.glass?"glass-toggle":entry.kind;
const isItems=e=>["segmented","toolbar","dropdown"].includes(e.id);
export function defaultControl(entry){
 return {glass:entry.glass,glassLift:true,enabled:true,style:"regular",scheme:"dark",width:entry.width,height:entry.height,rtl:false,reduceMotion:false,count:3,selected:0,value:entry.id==="toggle"?0:.25,steps:0,increment:0,continuous:false,disabledItems:[],labels:["One","Two","Three"],label:"Button",accent:"#007aff",accentAlpha:1,menuWidth:90,rowHeight:24,menuGap:4,sourceScale:0,edr:1,captured:true,optics:Object.fromEntries(OPTICAL_FIELDS.map(([key])=>[key,1]))};
}
export function normalizeControl(entry,raw={}){
 raw=raw&&typeof raw==="object"?raw:{};const d=defaultControl(entry),v={...d,...raw,optics:{...d.optics,...raw.optics}};
 const n=(k,min,max,step=0)=>{const x=Number(v[k]);v[k]=Number.isFinite(x)?clamp(step?Math.round(x/step)*step:x,min,max):d[k];};
 for(const k of ["glass","glassLift","enabled","rtl","reduceMotion","continuous","captured"])v[k]=typeof v[k]==="boolean"?v[k]:d[k];
 v.scheme=["dark","light"].includes(v.scheme)?v.scheme:d.scheme;v.style=["regular","clear","prominent"].includes(v.style)?v.style:d.style;
 n("width",36,280,.5);n("height",12,48,1);n("count",1,12,1);n("selected",0,v.count-1,1);
 n("value",0,1);if(entry.id==="toggle")v.value=Number(v.value>=.5);
 n("steps",0,1000,1);n("increment",0,1);n("accentAlpha",0,1);n("menuWidth",40,280,1);n("rowHeight",12,48,1);n("menuGap",0,16,1);n("sourceScale",0,1);n("edr",0,2);
 v.accent=/^#[0-9a-f]{6}$/i.test(v.accent)?v.accent:d.accent;
 v.label=typeof v.label==="string"?v.label.slice(0,32):d.label;
 v.labels=Array.from({length:v.count},(_,i)=>typeof raw.labels?.[i]==="string"?raw.labels[i].slice(0,24):d.labels[i]??String(i+1));
 v.disabledItems=Array.isArray(v.disabledItems)?[...new Set(v.disabledItems.filter(i=>Number.isInteger(i)&&i>=0&&i<v.count))]:[];
 for(const [k,,a,b] of OPTICAL_FIELDS){const x=Number(v.optics[k]);v.optics[k]=Number.isFinite(x)?clamp(x,a,b):1;}
 return v;
}
export function controlOptions(entry,cfg,time,reduced=false){
 return {scheme:cfg.scheme,style:entry.id==="button"?cfg.style:"regular",count:isItems(entry)?cfg.count:3,selected:isItems(entry)?cfg.selected:0,value:cfg.value,steps:entry.id==="slider"?cfg.steps:0,increment:entry.id==="slider"?cfg.increment:0,enabled:cfg.enabled,reduceMotion:cfg.reduceMotion||reduced,rtl:cfg.rtl,continuous:entry.id==="toggle"&&cfg.continuous,disabledItems:isItems(entry)?cfg.disabledItems:[],time};
}
const accent=c=>[1,3,5].map(i=>parseInt(c.accent.slice(i,i+2),16)/255).concat(c.accentAlpha);
const keyMap={ArrowLeft:"left",ArrowRight:"right",ArrowUp:"up",ArrowDown:"down",Home:"home",End:"end",Enter:"enter"," ":"space",Escape:"escape"};
const stamp=()=>performance.now()/1000;
const loadDefault=()=>import(new URL("./studio-control-library.mjs",import.meta.url).href);
export function mountLP26Controls(host,{signal,load=loadDefault,popped=false}={}){
 const root=el("div",{className:"lp26-control-library",ariaLabel:"Liquid Plexiglass interactive controls"}),notice=el("p",{className:"lp26-library-status",role:"status",textContent:"Loading Liquid Plexiglass…",hidden:true}),grid=el("div",{className:"lp26-card-grid"});
 root.append(notice,grid);host.append(root);
 const lifetime=new AbortController(),ownSignal=lifetime.signal;
 let active=false,advanced=false,selected=null,object="mosaic",api=null,loading=null,worker=null,raf=0,running=false,serial=0,disposed=false,scene=null,sceneVersion=0,sourceToken=0,sourceKey="",sentScene="",backdrop=null,epoch=0,persistTimer=0;
 const objectRoot=el("div",{id:"lp26-canvas-object",hidden:true});if(!popped)document.body.append(objectRoot);
 try{const v=localStorage.getItem(OBJECT_KEY);if(CONTROL_CATALOG.some(e=>e.id===v))object=v;}catch{}
 let saved={};try{saved=JSON.parse(localStorage.getItem(KEY)||"{}")||{};}catch{}
 const cards=new Map(),pending=new Map();
 const reduced=matchMedia("(prefers-reduced-motion: reduce)");
 function flushPersist(){clearTimeout(persistTimer);persistTimer=0;try{localStorage.setItem(KEY,JSON.stringify(Object.fromEntries([...cards].map(([id,c])=>[id,c.cfg]))));}catch{}}
 function persist(){clearTimeout(persistTimer);persistTimer=setTimeout(flushPersist,140);}
 window.addEventListener("pagehide",flushPersist,{signal:ownSignal});
 function isVisible(c){return !popped&&object===c.entry.id&&!objectRoot.hidden&&!!scene&&!!document.getElementById("canvas-viewport")&&c.stage.getClientRects().length>0;}
 async function captureBackdrop(){
  if(popped||disposed||(!active&&object==="mosaic")||!backdrop)return;
  const {url,fit,veil=0}=backdrop,W=Math.max(1,innerWidth),H=Math.max(1,innerHeight),key=[url,fit,veil,W,H].join("|");
  if(key===sourceKey)return;sourceKey=key;pending.clear();const token=++sourceToken;
  try{
   const img=new Image();img.crossOrigin="anonymous";img.src=url;await img.decode();if(disposed||token!==sourceToken)return;
   // Source pixels from the selected image itself, mapped by the Canvas's
   // fill/cover rule. Limit only source lattice size; control output keeps DPR.
   const scale=Math.min(1,1536/Math.max(W,H)),w=Math.max(1,Math.round(W*scale)),h=Math.max(1,Math.round(H*scale));
   const cv=document.createElement("canvas");cv.width=w;cv.height=h;const ctx=cv.getContext("2d",{willReadFrequently:true});
   if(fit==="cover"){const s=Math.max(w/img.naturalWidth,h/img.naturalHeight),iw=img.naturalWidth*s,ih=img.naturalHeight*s;ctx.drawImage(img,(w-iw)/2,(h-ih)/2,iw,ih);}else ctx.drawImage(img,0,0,w,h);
   scene={key:String(++sceneVersion),width:w,height:h,screenWidth:W,screenHeight:H,veil,bytes:ctx.getImageData(0,0,w,h).data.buffer};
   for(const c of cards.values())c.last="";warmSource();refreshVisible();
  }catch(e){if(token===sourceToken&&!disposed){const c=cards.get(object);if(c){c.error.hidden=false;c.error.textContent="Canvas source unavailable: "+String(e.message||e);}}}
 }
 function warmSource(){
  if(!worker||running||disposed||!scene||sentScene===scene.key||object!=="mosaic"||!active)return;
  worker.postMessage({type:"source",...scene,prepare:true});sentScene=scene.key;
 }
 function pump(){
  if(!worker||running||disposed||popped||object==="mosaic"||!scene)return;
  const item=[...pending.values()].find(x=>isVisible(x.card)&&x.message.sourceKey===scene.key);if(!item)return;
  pending.delete(item.card.entry.id);running=true;
  const m=item.message;if(sentScene!==scene.key){worker.postMessage({type:"source",...scene});sentScene=scene.key;}worker.postMessage(m);
 }
 function queue(c,layout,W,H,view,interactive){
  if(!api||!isVisible(c))return;
  const dpr=Math.max(1,devicePixelRatio||1),ratio=interactive?Math.min(dpr,1,Math.sqrt(16000/Math.max(1,W*H))):dpr,id=++serial;
  const message={id,card:c.entry.id,revision:c.revision,epoch,layout,width:W,height:H,ratio,cfg:c.cfg,view,interactive,sourceKey:scene.key};
  pending.set(c.entry.id,{card:c,message});pump();
 }
 function createWorker(){
  worker=new Worker(new URL("./canvas-lp26-worker.js",import.meta.url),{type:"module"});
  worker.onmessage=({data})=>{
   running=false;if(disposed)return;
   const c=cards.get(data.card);
   if(c&&data.epoch===epoch&&data.card===object&&data.sourceKey===scene?.key){
    if(data.error){c.stage.dataset.error="true";c.error.hidden=false;c.error.textContent=data.error;c.stage.dataset.rendered="false";}
    else{
     // Commit the entire displayed frame together; never stretch an old
     // bitmap to the newest logical geometry or move labels ahead of it.
     const ctx=c.canvas.getContext("2d");
     if(c.canvas.width!==data.width)c.canvas.width=data.width;if(c.canvas.height!==data.height)c.canvas.height=data.height;
     ctx.putImageData(new ImageData(new Uint8ClampedArray(data.bytes),data.width,data.height),0,0);
     const {left,top,width,height}=data.view;c.stage.style.cssText="left:"+left+"px;top:"+top+"px;width:"+width+"px;height:"+height+"px";
     c.presented={layout:data.receipt.layout,view:data.view};paintLabels(c,data.receipt.layout,data.view,data.cfg,data.foreground);
     c.error.hidden=true;delete c.stage.dataset.error;c.stage.dataset.rendered="true";c.stage.dataset.frame=String(data.id);c.stage.dataset.sourceGeneration=data.sourceKey;c.stage.dataset.quality=data.receipt.interactive?"motion":"settled";c.stage.__lp26Receipt=data.receipt;
    }
   }
   pump();
  };
  worker.onerror=e=>{running=false;notice.hidden=false;notice.textContent="Control renderer unavailable: "+(e.message||"worker error");root.dataset.libraryReady="false";worker?.terminate();worker=null;};warmSource();
 }
 function ensure(){
  if(loading)return loading;
  notice.hidden=false;loading=load().then(lib=>{
   if(disposed)return;for(const k of ["nativeControlState","advanceNativeControl","nativeControlLayout","nativeControlHitTest","nativeControlPose","renderNativeControlFrame"])if(typeof lib[k]!=="function")throw Error("Missing LP26 "+k);
   api=lib;root.dataset.libraryReady="true";notice.hidden=true;if(!popped)createWorker();
   for(const c of cards.values()){rebuild(c);paint(c);}
  }).catch(e=>{if(!disposed){notice.hidden=false;notice.textContent="Liquid Plexiglass unavailable: "+String(e.message||e);root.dataset.libraryReady="false";}});
  return loading;
 }
 function rebuild(c){if(!api)return;c.state=api.nativeControlState(controlKind(c.entry,c.cfg),controlOptions(c.entry,c.cfg,stamp(),reduced.matches));c.revision++;paint(c);}
 function layoutFor(c,time=stamp()){
  const body=getComputedStyle(document.body),viewport=document.getElementById("canvas-viewport").getBoundingClientRect();
  const width=c.cfg.width,height=c.cfg.height,menuWidth=c.cfg.menuWidth;
  const camera=Number(body.getPropertyValue("--canvas-view-zoom"))||1,fit=Math.min(1,Math.max(1,viewport.width-24)/Math.max(width,c.entry.id==="dropdown"?menuWidth:width),Math.max(1,viewport.height-24)/(height+(c.entry.id==="dropdown"?c.cfg.rowHeight*c.cfg.count+10+c.cfg.menuGap:0))),zoom=camera*fit;
  const cx=parseFloat(body.getPropertyValue("--canvas-specimen-x"))||viewport.x+viewport.width/2;
  let cy=parseFloat(body.getPropertyValue("--canvas-specimen-y"))||viewport.y+viewport.height/2;
  if(c.entry.id==="dropdown"){const menuH=c.cfg.rowHeight*c.cfg.count+10+c.cfg.menuGap;cy=Math.max(viewport.top+height*zoom/2,Math.min(cy,viewport.bottom-(menuH+height/2)*zoom-4));}
  // Retain the library's logical dimensions and magnify only the output
  // viewport, not its geometry or optical operands.
  const opts={rect:[cx/zoom-width/2,cy/zoom-height/2,width,height],time:Math.max(time,c.state.time),menuWidth,rowHeight:c.cfg.rowHeight,menuGap:c.cfg.menuGap};
  if(c.cfg.accent!=="#007aff"||c.cfg.accentAlpha!==1)opts.accent=accent(c.cfg);
  const layout=api.nativeControlLayout(c.state,opts);
  const all=[layout.rect,...layout.solid.map(l=>l.rect),...layout.glass.map(l=>l.rect),...(layout.backdrop?[layout.backdrop.rect]:[])];
  const pad=12,loX=Math.floor(Math.min(...all.map(r=>r[0]))*zoom-pad*zoom),loY=Math.floor(Math.min(...all.map(r=>r[1]))*zoom-pad*zoom),hiX=Math.ceil(Math.max(...all.map(r=>r[0]+r[2]))*zoom+pad*zoom),hiY=Math.ceil(Math.max(...all.map(r=>r[1]+r[3]))*zoom+pad*zoom);
  // The stage is clipped to unobstructed canvas space, never the inspector.
  const left=Math.max(Math.floor(viewport.left),loX),top=Math.max(Math.floor(viewport.top),loY),right=Math.min(Math.ceil(viewport.right),hiX),bottom=Math.min(Math.ceil(viewport.bottom),hiY);
  const W=Math.max(1,right-left),H=Math.max(1,bottom-top),view={origin:[left/zoom,top/zoom],zoom,left,top};
  view.width=W;view.height=H;
  c.view=view;return {layout,W,H,view};
 }
 function paintLabels(c,layout,view,cfg,foreground){
  const {entry}=c,pose=layout.pose,zoom=view.zoom,selected=pose.selected;
  c.labels.replaceChildren();c.labels.style.color=cfg.scheme==="dark"?"#f4f4f5":"#17171a";
  const label=(box,value,extra="",opacity=1)=>{
   const n=el("span",{className:"lp26-preview-label "+extra,textContent:value});const {origin}=view;
   n.style.cssText="left:"+((box[0]-origin[0])*zoom)+"px;top:"+((box[1]-origin[1])*zoom)+"px;width:"+(box[2]*zoom)+"px;height:"+(box[3]*zoom)+"px;font-size:"+(13*zoom)+"px;opacity:"+opacity;
   c.labels.append(n);return n;
  };
  const symbol=(path)=>{const n=el("span",{className:"lp26-label-symbol",ariaHidden:"true"});n.innerHTML='<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="'+path+'"/></svg>';return n;};
  if(entry.id==="button"){
   const n=label(layout.rect,cfg.label||"Button","",foreground?1:cfg.enabled?1:.5);
   if(foreground)n.style.color="rgba("+foreground.slice(0,3).join(",")+","+foreground[3]/255+")";
  }else if(entry.id==="dropdown"){
   const n=label(layout.rect,cfg.labels[selected]??"","trigger",cfg.enabled?1:.5);n.append(symbol("m5 6 3-3 3 3m-6 4 3 3 3-3"));
   if(layout.regions.popup)layout.regions.items.forEach((box,i)=>{
    const n=label(box,cfg.labels[i],"menu",pose.opacity*(cfg.disabledItems.includes(i)?.35:1));
    const mark=symbol("m3 8 3 3 7-7");mark.style.visibility=i===selected?"visible":"hidden";n.prepend(mark);if(i===pose.highlight)n.style.color="#fff";
   });
  }else if(isItems(entry))layout.regions.items.forEach((box,i)=>{
   const n=label(box,cfg.labels[i],i===selected?"selected":"",cfg.disabledItems.includes(i)?.35:cfg.enabled?1:.5);
   if(i===selected&&entry.id==="segmented")n.style.color="#fff";
  });
 }
 function paintState(c){
  const {entry,cfg,state}=c;c.stage.dataset.kind=state.kind;c.stage.dataset.value=String(state.value);c.stage.dataset.selected=String(state.selected);c.stage.dataset.phase=state.phase;c.stage.dataset.pressed=String(state.pressed);
  c.stage.setAttribute("aria-disabled",String(!cfg.enabled));
  if(entry.id==="toggle")c.stage.setAttribute("aria-checked",String(Boolean(state.value)));
  if(entry.id==="slider")c.stage.setAttribute("aria-valuenow",String(state.value));
  if(entry.id==="dropdown")c.stage.setAttribute("aria-expanded",String(state.phase==="open"));
 }
 function paint(c){
  if(!api||!c.state||!isVisible(c))return;
  try{const {layout,W,H,view}=layoutFor(c);c.layout=layout;paintState(c);
   const interactive=!!(motion(c)||stamp()<(c.hotUntil||0));c.needsSettled=interactive;
   const key=JSON.stringify([W,H,view,scene.key,layout,c.cfg.optics,c.cfg.glass,c.cfg.glassLift,c.cfg.sourceScale,c.cfg.edr,c.cfg.captured,c.cfg.labels,c.cfg.label,interactive,devicePixelRatio]);
   if(key!==c.last){c.last=key;queue(c,layout,W,H,view,interactive);}
  }catch(e){c.error.hidden=false;c.error.textContent=String(e.message||e);}
 }
 function motion(c){const s=c.state;return !!(s&&(s.motion!=="none"||s.phase==="closing"||s.tracking||(["slider","toggle","glass-toggle"].includes(s.kind)&&(s.thumbMaterialFrom>0||s.thumbCarry!==null||s.thumbFrom.some(v=>v!==0))&&stamp()-s.thumbStart<.6)));}
 function tick(){
  raf=0;if(object==="mosaic"||!api||disposed||popped)return;
  let more=false;
  for(const c of cards.values())if((motion(c)||c.needsSettled||stamp()<(c.hotUntil||0))&&isVisible(c)){
   c.state=api.advanceNativeControl(c.state,"tick",Math.max(stamp(),c.state.time));consume(c);paint(c);more||=motion(c)||c.needsSettled;
  }
  if(more)raf=requestAnimationFrame(tick);
 }
 function animate(){if(!raf&&object!=="mosaic"&&!popped)raf=requestAnimationFrame(tick);}
 function consume(c){
  const s=c.state;if(s.changed){c.cfg.value=s.value;c.cfg.selected=s.selected;refreshFields(c);persist();}
  if(s.activate&&c.entry.id==="button"){c.activations++;c.action.textContent="Activated "+c.activations;}
 }
 function dispatch(c,event,options={}){
  if(!api||!c.state)return;
  c.state=api.advanceNativeControl(c.state,event,Math.max(stamp(),c.state.time),options);consume(c);paint(c);animate();
 }
 function update(c,patch,{recreate=true}={}){
  c.cfg=normalizeControl(c.entry,{...c.cfg,...patch});c.hotUntil=stamp()+.10;
  if(recreate)rebuild(c);else{c.revision++;paint(c);}
  refreshFields(c);persist();animate();
 }
 function chooseObject(id,{save=true,expand=true}={}){
  if(id!=="mosaic"&&!cards.has(id))return;
  const previous=cards.get(object);
  if(previous&&previous.entry.id!==id){if(previous.state?.tracking||previous.state?.phase==="open")dispatch(previous,"cancel");previous.revision++;}
  if(object!==id)epoch++;object=id;selected=expand&&id!=="mosaic"?id:null;pending.clear();
  if(save)try{localStorage.setItem(OBJECT_KEY,id);}catch{}
  for(const c of cards.values()){
   const open=c.entry.id===selected;c.card.dataset.expanded=String(open);c.card.dataset.selected=String(c.entry.id===object);c.head.setAttribute("aria-expanded",String(open));c.head.setAttribute("aria-pressed",String(c.entry.id===object));c.disclosure.inert=!open;c.disclosure.setAttribute("aria-hidden",String(!open));c.stage.hidden=c.entry.id!==object;c.last="";if(c.entry.id===object&&previous!==c){c.stage.dataset.rendered="false";c.canvas.getContext("2d").clearRect(0,0,c.canvas.width,c.canvas.height);c.labels.replaceChildren();c.presented=null;}
  }
  mosaicHead.setAttribute("aria-pressed",String(id==="mosaic"));
  if(!popped){
   objectRoot.hidden=id==="mosaic";document.body.dataset.canvasObject=id;
   window.dispatchEvent(new Event("dofinances:canvas-object-change"));
   if(id!=="mosaic"){ensure();captureBackdrop();refreshVisible();animate();}
  }
 }
 function select(c){
  if(object===c.entry.id&&selected===c.entry.id){selected=null;c.card.dataset.expanded="false";c.head.setAttribute("aria-expanded","false");c.disclosure.inert=true;c.disclosure.setAttribute("aria-hidden","true");}
  else chooseObject(c.entry.id);
 }
 let visibleFrame=0;
 function refreshVisible(){if(popped||object==="mosaic"||visibleFrame)return;visibleFrame=requestAnimationFrame(()=>{visibleFrame=0;if(disposed)return;const c=cards.get(object);if(c)paint(c);pump();});}
 function field(c,parent,name,key,type,opts={},isAdvanced=false){
  const label=el("span",{className:"lp26-field-title",textContent:name}),row=el("label",{className:"lp26-field"+(isAdvanced?" lp26-advanced-field":"")},label);
  let input;
  const get=()=>opts.optical?c.cfg.optics[key]:c.cfg[key];
  const set=value=>opts.optical?update(c,{optics:{...c.cfg.optics,[key]:value}},{recreate:false}):update(c,{[key]:value});
  if(type==="select"){input=el("select",{ariaLabel:name});for(const v of opts.values)input.append(el("option",{value:v[0],textContent:v[1]}));input.onchange=()=>set(input.value);}
  else if(type==="checkbox"){input=el("input",{type:"checkbox",ariaLabel:name});input.onchange=()=>set(input.checked);}
  else if(type==="range"){
   const props={min:String(opts.min),max:String(opts.max),step:String(opts.step)},range=el("input",{type:"range",ariaLabel:name,...props}),number=el("input",{type:"number",ariaLabel:name+" value",...props});
   range.oninput=()=>set(Number(range.value));number.onchange=()=>{if(number.value!==""&&Number.isFinite(number.valueAsNumber))set(number.valueAsNumber);else number.value=get();};
   row.append(el("div",{className:"lp26-range-pair"},range,number));c.fields.push(()=>{range.value=get();if(document.activeElement!==number)number.value=String(Number(get().toFixed(3)));});parent.append(row);return row;
  }else{input=el("input",{type:type==="text"?"text":"number",ariaLabel:name,...(type==="text"?{maxLength:32}:{min:String(opts.min),max:String(opts.max),step:String(opts.step??1)})});input.onchange=()=>{if(type==="text")set(input.value);else if(input.value!==""&&Number.isFinite(input.valueAsNumber))set(input.valueAsNumber);};}
  row.append(input);c.fields.push(()=>{if(type==="checkbox")input.checked=!!get();else if(document.activeElement!==input)input.value=get();});parent.append(row);return row;
 }
 const section=(parent,title)=>{const n=el("div",{className:"lp26-config-group"},el("h4",{textContent:title}));parent.append(n);return n;};
 const range=(c,p,name,key,min,max,step,advanced=true,optical=false)=>field(c,p,name,key,"range",{min,max,step,optical},advanced);
 function refreshFields(c){for(const f of c.fields)f();}
 function card(entry){
  const cfg=normalizeControl(entry,saved[entry.id]),c={entry,cfg,fields:[],state:null,revision:0,last:"",activations:0};
  c.card=el("article",{className:"lp26-control-card"});c.card.dataset.control=entry.id;c.card.dataset.expanded="false";
  c.head=el("button",{type:"button",className:"lp26-card-heading",ariaLabel:entry.title+" settings"},glyph(entry.id),el("span",{className:"lp26-card-title",textContent:entry.title}),chevron());c.head.setAttribute("aria-expanded","false");c.head.setAttribute("aria-pressed","false");c.head.onclick=()=>select(c);
  c.canvas=el("canvas",{ariaHidden:"true"});c.labels=el("div",{className:"lp26-preview-labels",ariaHidden:"true"});c.error=el("span",{className:"lp26-preview-error",hidden:true});
  c.stage=el("div",{className:"lp26-preview",hidden:true,tabIndex:0,ariaLabel:entry.title+" Canvas control"},c.canvas,c.labels,c.error);
  c.stage.setAttribute("role",entry.id==="slider"?"slider":entry.id==="toggle"?"switch":entry.id==="dropdown"?"combobox":"button");
  if(entry.id==="slider"){c.stage.setAttribute("aria-valuemin","0");c.stage.setAttribute("aria-valuemax","1");}
  if(entry.id==="dropdown")c.stage.setAttribute("aria-haspopup","listbox");
  c.action=el("span",{className:"lp26-action-status",role:"status"});
  c.settings=el("div",{className:"lp26-card-settings"});c.disclosure=el("div",{className:"lp26-disclosure"},el("div",{className:"lp26-disclosure-clip"},c.settings));c.disclosure.inert=true;c.disclosure.setAttribute("aria-hidden","true");const basic=el("div",{className:"lp26-basic-fields"}),adv=el("div",{className:"lp26-advanced-fields",hidden:true});c.advanced=adv;
  c.settings.append(basic,c.action,adv);c.card.append(c.head,c.disclosure);grid.append(c.card);objectRoot.append(c.stage);
  field(c,basic,entry.id==="slider"?"Glass lift":entry.id==="dropdown"?"Glass popup":"Glass effect","glass","checkbox");
  field(c,basic,"Enabled","enabled","checkbox");
  if(entry.id==="button")field(c,basic,"Style","style","select",{values:[["regular","Regular"],["clear","Clear"],["prominent","Prominent"]]});
  if(entry.id==="toggle"){field(c,basic,"On","value","checkbox");field(c,basic,"Glass lift","glassLift","checkbox");} // normalized to numeric state
  if(entry.id==="slider")range(c,basic,"Value","value",0,1,.01,false);
  const geometry=section(adv,"Geometry");
  field(c,geometry,"Width (pt)","width","number",{min:36,max:280,step:.5},true);field(c,geometry,"Height (pt)","height","number",{min:12,max:48},true);
  const appearance=section(adv,"Appearance");
  field(c,appearance,"Scheme","scheme","select",{values:[["dark","Dark"],["light","Light"]]},true);
  if(entry.id!=="button"){
   const color=el("button",{type:"button",className:"canvas-picker-field-trigger",ariaLabel:entry.title+" accent color"}),row=el("div",{className:"lp26-field lp26-advanced-field"},el("span",{className:"lp26-field-title",textContent:"Accent"}),color);appearance.append(row);
   const picker=mountColorPopover({trigger:color,label:entry.title+" accent",signal:ownSignal,read:()=>({kind:"flat",first:c.cfg.accent}),write:patch=>{if(patch.first)update(c,{accent:patch.first},{recreate:false});}});
   c.fields.push(()=>{color.style.setProperty("--picker-chip",c.cfg.accent);color.textContent=c.cfg.accent.toUpperCase();picker.refresh();});c.picker=picker;
   range(c,appearance,"Accent alpha","accentAlpha",0,1,.01);
  }
  const interaction=section(adv,"Interaction");
  if(entry.id!=="button")field(c,interaction,"Right to left","rtl","checkbox",{},true);
  field(c,interaction,"Reduce motion","reduceMotion","checkbox",{},true);
  if(entry.id==="toggle")field(c,interaction,"Continuous tracking","continuous","checkbox",{},true);
  if(entry.id==="slider"){field(c,interaction,"Tick intervals","steps","number",{min:0,max:1000},true);range(c,interaction,"Key increment","increment",0,1,.01);}
  if(entry.id==="button")field(c,interaction,"Label","label","text",{},true);
  if(isItems(entry)){
   const items=section(adv,"Items");
   field(c,items,"Count","count","number",{min:1,max:12},true);field(c,items,"Selected (0-based)","selected","number",{min:0,max:11},true);
   const list=el("div",{className:"lp26-item-list"});items.append(el("div",{className:"lp26-item-caption"},el("span",{textContent:"Label"}),el("span",{textContent:"Disabled"})),list);
   c.fields.push(()=>{if(list.children.length!==c.cfg.count){list.replaceChildren();for(let i=0;i<c.cfg.count;i++){
    const text=el("input",{type:"text",maxLength:24,ariaLabel:"Item "+(i+1)+" label"}),disabled=el("input",{type:"checkbox",ariaLabel:"Disable item "+(i+1)});text.onchange=()=>{const labels=c.cfg.labels.slice();labels[i]=text.value;update(c,{labels});};disabled.onchange=()=>update(c,{disabledItems:disabled.checked?[...c.cfg.disabledItems,i]:c.cfg.disabledItems.filter(x=>x!==i)});list.append(el("div",{className:"lp26-item-row"},el("span",{textContent:String(i+1)}),text,disabled));}}
    [...list.children].forEach((r,i)=>{const text=r.children[1];if(document.activeElement!==text)text.value=c.cfg.labels[i];r.children[2].checked=c.cfg.disabledItems.includes(i);});});
  }
  if(entry.id==="dropdown"){const menu=section(adv,"Popup");for(const [name,key,min,max] of [["Width","menuWidth",40,280],["Row height","rowHeight",12,48],["Gap","menuGap",0,16]])field(c,menu,name,key,"number",{min,max},true);}
  const optics=section(adv,"Glass optics · multipliers");
  for(const [key,name,min,max,step] of OPTICAL_FIELDS)range(c,optics,name,key,min,max,step,true,true);
  const source=section(adv,"Source & binding");
  range(c,source,"Source scale (0 = native)","sourceScale",0,1,.05);
  range(c,source,"EDR","edr",0,2,.05);if(entry.id==="button")field(c,source,"Captured binding","captured","checkbox",{},true);
  const reset=el("button",{type:"button",className:"lp26-config-reset",textContent:"Reset control"});reset.onclick=()=>{c.cfg=defaultControl(entry);rebuild(c);refreshFields(c);persist();};adv.append(reset);
  let pointer=null;
  function hit(e,displayed=false){const q=displayed&&c.presented?c.presented:c;return api.nativeControlHitTest(q.layout,[e.clientX/q.view.zoom,e.clientY/q.view.zoom]);}
  c.stage.addEventListener("pointerdown",e=>{
   if(!api||!c.state||!c.layout||!c.cfg.enabled||e.button!==0||pointer!==null)return;
   const q=hit(e,true);if(!q.inside)return;pointer=e.pointerId;c.stage.focus({preventScroll:true});c.stage.setPointerCapture(pointer);
   if(entry.id==="dropdown"&&c.state.phase==="open"&&q.index!==null){dispatch(c,"move",q);}
   else if(entry.id==="dropdown"&&c.state.phase==="open")dispatch(c,"dismiss");
   else dispatch(c,"down",q);
  });
  c.stage.addEventListener("pointermove",e=>{if(c.layout&&(pointer===e.pointerId||entry.id==="dropdown"&&c.state?.phase==="open"))dispatch(c,"move",hit(e));});
  c.stage.addEventListener("pointerleave",()=>{if(entry.id==="dropdown"&&c.state?.phase==="open"&&pointer===null)dispatch(c,"move",{inside:false});});
  c.stage.addEventListener("pointerup",e=>{if(pointer!==e.pointerId||!c.layout)return;const q=hit(e);pointer=null;if(c.stage.hasPointerCapture(e.pointerId))c.stage.releasePointerCapture(e.pointerId);if(entry.id!=="dropdown"||q.index!==null)dispatch(c,"up",q);});
  for(const type of ["pointercancel","lostpointercapture"])c.stage.addEventListener(type,e=>{if(pointer===e.pointerId){pointer=null;dispatch(c,"cancel");}});
  c.stage.addEventListener("wheel",e=>{const viewport=document.getElementById("canvas-viewport");if(viewport){e.preventDefault();viewport.dispatchEvent(new WheelEvent("wheel",{deltaY:e.deltaY,deltaMode:e.deltaMode,clientX:e.clientX,clientY:e.clientY,cancelable:true}));}},{passive:false});
  c.stage.onfocus=()=>dispatch(c,"focus",{focused:true});c.stage.onblur=()=>dispatch(c,"focus",{focused:false});
  c.stage.onkeydown=e=>{const key=keyMap[e.key];if(!key||!api)return;e.preventDefault();e.stopPropagation();dispatch(c,"key",{key});};
  cards.set(entry.id,c);refreshFields(c);return c;
 }
 const mosaicHead=el("button",{type:"button",className:"lp26-card-heading lp26-mosaic-choice",ariaLabel:"Restore Mosaic text specimen"},glyph("mosaic"),el("span",{className:"lp26-card-title",textContent:"Mosaic text"}));mosaicHead.onclick=()=>chooseObject("mosaic");grid.append(el("article",{className:"lp26-control-card lp26-mosaic-card"},mosaicHead));
 for(const entry of CONTROL_CATALOG)card(entry);
 window.addEventListener("dofinances:canvas-layout",refreshVisible,{signal:ownSignal});
 window.addEventListener("dofinances:canvas-source",e=>{backdrop=e.detail;captureBackdrop();},{signal:ownSignal});
 window.addEventListener("resize",()=>{captureBackdrop();refreshVisible();},{signal:ownSignal});
 window.addEventListener("storage",e=>{if(e.key===OBJECT_KEY)chooseObject(e.newValue||"mosaic",{save:false});else if(e.key===KEY){try{const data=JSON.parse(e.newValue||"{}");for(const c of cards.values()){c.cfg=normalizeControl(c.entry,data[c.entry.id]);rebuild(c);refreshFields(c);}}catch{}}},{signal:ownSignal});
 const observer=new ResizeObserver(()=>refreshVisible());observer.observe(grid);
 chooseObject(object,{save:false});
 document.addEventListener("pointerdown",e=>{for(const c of cards.values())if(c.state?.phase==="open"&&!c.stage.contains(e.target))dispatch(c,"dismiss");},{signal:ownSignal});
 reduced.addEventListener("change",()=>{for(const c of cards.values())rebuild(c);},{signal:ownSignal});
 const dispose=()=>{if(disposed)return;disposed=true;active=false;flushPersist();lifetime.abort();observer.disconnect();if(raf)cancelAnimationFrame(raf);if(visibleFrame)cancelAnimationFrame(visibleFrame);sourceToken++;worker?.terminate();pending.clear();for(const c of cards.values())c.picker?.dispose();root.remove();objectRoot.remove();if(!popped)delete document.body.dataset.canvasObject;};
 signal?.addEventListener("abort",dispose,{once:true});
 return {setActive(value){active=!!value;if(active){ensure();captureBackdrop();refreshVisible();}},restoreMosaic(){chooseObject("mosaic");},resetObject(){const c=cards.get(object);if(c){c.cfg=defaultControl(c.entry);rebuild(c);refreshFields(c);persist();}},setAdvanced(value){advanced=!!value;root.dataset.advanced=String(advanced);for(const c of cards.values())c.advanced.hidden=!advanced;},dispose};
}
