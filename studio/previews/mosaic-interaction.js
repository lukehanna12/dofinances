import {readStates,stateDefaults,resolvedState,interpolateState,timing,TARGETS,STATES,STATE_KEY,shaderSignature} from "./mosaic-states.js";
const selectors={action:"[data-studio-projects-clock]",brand:"#dashboard-title",signin:'[data-studio-extra-clock="signin"]',downloads:'[data-studio-extra-clock="downloads"]',settings:'[data-studio-extra-clock="settings"]'};
export const mosaicOwners=()=>Object.fromEntries(TARGETS.map(k=>[k,document.querySelector(selectors[k])]).filter(([,n])=>n));
let config=readStates(),defaults=stateDefaults();
const records=new Map();let frame=0;
const reduced=()=>matchMedia("(prefers-reduced-motion: reduce)").matches;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const ease=t=>t*t*(3-2*t);
export const middleEase=t=>1-(1-t)**3;
export const middlePressScale=(current,target,multiplier=.97)=>Math.min(target,current*multiplier);
const middle=r=>r.name!=="brand";
function duration(name,state,key){return reduced()?0:clamp(Number(timing(config,name,state)[key])||0,0,60000);}
function css(node,k,v){if(v==null){if(node.style.getPropertyValue(k))node.style.removeProperty(k);}else if(node.style.getPropertyValue(k)!==String(v))node.style.setProperty(k,String(v),"important");}
function stateFor(name,state){return resolvedState(config,name,state,defaults);}
function display(record,value){
 const {node,name}=record,f=value.fields;
 if(node.textContent!==String(f.text))node.textContent=String(f.text);
 css(node,"font-size",record.studySize!=null?record.studySize+"px":f.size==null?null:f.size+"px");css(node,"font-family",f.font==="Default"?null:f.font);
 css(node,"font-weight",f.weight==="Default"?null:f.weight);css(node,"--studio-embolden",f.bold?"1":null);
 css(node,"transform","scale("+Math.max(.000001,Number(f.scale)||1)+")");css(node,"--studio-clock-glow",clamp(Number(f.gain)||0,0,1.8));
 const visualMode=record.studyState||record.mode;
 if(node.dataset.mosaicState!==visualMode)node.dataset.mosaicState=visualMode;
 if(!node.hasAttribute("data-mosaic-interaction"))node.dataset.mosaicInteraction="";
 const rgba=value.rgba||interpolateState(value,value,1).rgba;
 if(rgba[3]>0){const tint=rgba.join(" ");if(node.dataset.clockTint!==tint)node.dataset.clockTint=tint;}
 else if(node.hasAttribute("data-clock-tint"))delete node.dataset.clockTint;
 node.__studioMosaic=value;
}
function tick(now){
 frame=0;if(document.body.dataset.studioCanvas==="true")return;let moving=false,changed=false,urgent=false;
 for(const r of records.values()){
  if(!r.transition)continue;
  const {from,to,at,ms}=r.transition,t=ms?clamp((now-at)/ms,0,1):1;
  // Prioritize each short, local CTA transition frame, not idle pointer motion.
  // The shared renderer still enforces its single in-flight GPU submission.
  if(r.transition.first||middle(r)&&r.node.getClientRects().length)urgent=true;
  r.transition.first=false;
  r.value=interpolateState(from,to,middle(r)?middleEase(t):ease(t));display(r,r.value);changed=true;
  if(t>=1){r.transition=null;if(r.mode==="click"&&r.clickPulse){r.clickPulse=false;r.pressedScale=null;choose(r,r.hover?"hover":"rest",duration(r.name,"click","end"));}}
  if(r.transition)moving=true;
 }
 if(changed)window.dispatchEvent(new CustomEvent("dofinances:studio-mosaic-change",{detail:{urgent}}));
 if(moving&&!frame)frame=requestAnimationFrame(tick);
}
function choose(r,mode,explicitDuration){
 if(document.body.dataset.studioCanvas==="true"||r.studyState)return;
 if(mode!=="rest"&&!timing(config,r.name,mode).enabled)mode=r.hover&&timing(config,r.name,"hover").enabled?"hover":"rest";
 if(mode===r.mode)return;
 const from=r.value||stateFor(r.name,"rest"),to=stateFor(r.name,mode);
 if((mode==="hold"&&r.touch||mode==="click"&&r.name!=="brand"&&(r.touch||!r.hover))&&!Object.hasOwn(config[r.name]?.[mode]?.fields||{},"scale"))to.fields.scale=stateFor(r.name,"rest").fields.scale*(defaults.legacy[r.name]?.press===false?1:defaults.legacy[r.name]?.pressScale??.97);
 // A fast press can precede completion of the hover. Compress from the
 // currently displayed scale rather than growing toward a hovered target.
 if(middle(r)&&(mode==="hold"||mode==="click")&&!Object.hasOwn(config[r.name]?.[mode]?.fields||{},"scale")){
  const legacy=defaults.legacy[r.name]||{},multiplier=legacy.press===false?1:legacy.pressScale??.97;
  if(mode==="hold"||r.pressedScale==null)r.pressedScale=middlePressScale(from.fields.scale,to.fields.scale,multiplier);
  to.fields.scale=r.pressedScale;
 }
 const ms=explicitDuration??(mode==="rest"?duration(r.name,r.mode,"end"):duration(r.name,mode,"start"));
 r.mode=mode;r.transition={from,to,at:performance.now(),ms,first:true};
 if(ms===0&&!r.clickPulse){r.transition=null;r.value=to;display(r,to);window.dispatchEvent(new CustomEvent("dofinances:studio-mosaic-change",{detail:{urgent:true}}));return;}
 if(!frame)frame=requestAnimationFrame(tick);
}
function cancel(r){r.pointer=null;r.clickPulse=false;r.pressedScale=null;r.heldComplete=false;choose(r,r.hover?"hover":"rest",duration(r.name,"hold","end"));}
function beginPress(r){r.clickPulse=false;r.pressedScale=null;r.heldComplete=false;choose(r,"hold");}
function releasePress(r){r.heldComplete=r.mode==="hold"&&!r.transition;choose(r,r.hover?"hover":"rest",duration(r.name,"hold","end"));}
function bind(name,node){
 const r={name,node,mode:"rest",hover:false,pointer:null,clickPulse:false,value:stateFor(name,"rest")};records.set(name,r);display(r,r.value);
 node.addEventListener("pointerenter",e=>{if(e.pointerType==="touch")return;r.hover=true;if(!r.pointer&&r.mode!=="click")choose(r,"hover");});
 node.addEventListener("pointerleave",e=>{if(e.pointerType==="touch")return;r.hover=false;if(!r.pointer&&r.mode!=="click")choose(r,"rest");});
 node.addEventListener("focus",()=>{if(node.matches(":focus-visible")){r.hover=true;choose(r,"hover");}});
 node.addEventListener("blur",()=>{r.hover=false;cancel(r);});
 node.addEventListener("pointerdown",e=>{if(!e.isPrimary||e.button!==0)return;r.pointer=e.pointerId;r.touch=e.pointerType==="touch";beginPress(r);if(e.pointerType==="touch")node.dataset.studioClockTouchPressed="";},{passive:true});
 window.addEventListener("pointermove",e=>{if(e.pointerId!==r.pointer)return;const q=node.getBoundingClientRect();if(e.clientX<q.left||e.clientX>q.right||e.clientY<q.top||e.clientY>q.bottom){delete node.dataset.studioClockTouchPressed;cancel(r);}},{passive:true});
 for(const type of ["pointerup","pointercancel","lostpointercapture"])window.addEventListener(type,e=>{if(r.pointer!==e.pointerId)return;delete node.dataset.studioClockTouchPressed;r.pointer=null;if(type!=="pointerup")cancel(r);else releasePress(r);},{passive:true});
 node.addEventListener("keydown",e=>{if(e.repeat||![" ","Enter"].includes(e.key))return;r.touch=false;beginPress(r);});
 node.addEventListener("keyup",e=>{if([" ","Enter"].includes(e.key)&&r.mode==="hold")releasePress(r);});
 node.addEventListener("click",()=>{
  if(!timing(config,name,"click").enabled)return;
  // A completed hold has already delivered the default click feedback.
  // A short tap gets one brief compression; authored click states still run.
  const custom=Object.keys(config[name]?.click||{}).length||config[name]?.timings?.click;
  if(middle(r)&&!custom&&(r.heldComplete||r.mode==="hold"&&!r.transition)){
   if(r.mode==="hold")releasePress(r);
   r.heldComplete=false;r.pressedScale=null;return;
  }
  r.heldComplete=false;r.clickPulse=true;choose(r,"click");
 });
 window.addEventListener("blur",()=>{r.hover=false;delete node.dataset.studioClockTouchPressed;cancel(r);});
}
export function refreshMosaicStates(){
 config=readStates();defaults=stateDefaults();if(document.body.dataset.studioCanvas==="true")return;
 for(const r of records.values()){r.transition=null;r.value=stateFor(r.name,r.studyState||r.mode);display(r,r.value);}
 window.dispatchEvent(new Event("dofinances:studio-mosaic-change"));
}
export function setMosaicStudy(name,size,state){
 for(const r of records.values()){
  const selected=r.name===name;r.studySize=selected&&Number.isFinite(size)?size:null;
  r.studyState=selected&&STATES.includes(state)?state:null;
  r.transition=null;r.pointer=null;r.clickPulse=false;r.pressedScale=null;r.heldComplete=false;r.mode=r.hover?"hover":"rest";
  r.value=stateFor(r.name,r.studyState||r.mode);display(r,r.value);
 }
 window.dispatchEvent(new CustomEvent("dofinances:studio-mosaic-change",{detail:{urgent:true}}));
}
export function previewMosaicState(name,state){
 const r=records.get(name);if(!r)return;
 r.transition=null;r.value=stateFor(name,state);display(r,r.value);
 window.dispatchEvent(new Event("dofinances:studio-mosaic-change"));
}
export function mountMosaicInteraction(){
 if(records.size)return;
 for(const [name,node] of Object.entries(mosaicOwners()))bind(name,node);
 window.addEventListener("storage",e=>{if([STATE_KEY,"dofinances.studio.mosaic.ui.v1","dofinances.studio.clock-tint.v2","dofinances.studio.mosaic.material.v1",null].includes(e.key))refreshMosaicStates();});
 const group=document.querySelector(".cta6-bottom-action");const github=document.getElementById("studio-custom-github");
 const resize=()=>{if(!group||document.body.dataset.studioCanvas==="true")return;const logo=(document.querySelector("#studio-custom-github svg")||github)?.getBoundingClientRect(),tile=document.querySelector(".cta6-tile");if(!logo||!tile)return;const height=parseFloat(getComputedStyle(tile).height)||tile.getBoundingClientRect().height;const curve=document.querySelector("[data-studio-projects-clock]")?.style.getPropertyValue("--studio-clock-size-curve");if(curve)group.style.setProperty("--studio-clock-size-curve",curve);if(height>0)group.style.setProperty("--studio-corner-top",(logo.bottom+1.8*height)+"px");};
 const ro=new ResizeObserver(resize);ro.observe(document.documentElement);if(github)ro.observe(github);
 const root=document.getElementById("cta6-mosaic");if(root)new MutationObserver(()=>{const tile=root.querySelector(".cta6-tile");if(tile)ro.observe(tile);resize();}).observe(root,{childList:true,subtree:false});
 window.addEventListener("resize",resize,{passive:true});
 window.addEventListener("dofinances:studio-surface-changed",()=>{if(document.body.dataset.studioCanvas==="true"){if(frame)cancelAnimationFrame(frame);frame=0;for(const r of records.values()){r.transition=null;r.pointer=null;r.hover=false;r.mode="rest";}}else{refreshMosaicStates();resize();}});resize();requestAnimationFrame(resize);document.fonts?.ready.then(resize);
}

// Landing is a clean preview, but still receives live state edits and
// preview messages from the Canvas editor and its detached window.
if(typeof document!=="undefined"&&document.body?.dataset.studioPreview==="landing-page"&&document.body.dataset.studioCanvas!=="true"){
 mountMosaicInteraction();
 let signature=shaderSignature(readStates());
 const channel=typeof BroadcastChannel==="function"?new BroadcastChannel("dofinances-studio-mosaic-preview"):null;
 if(channel)channel.onmessage=e=>{if(e.data?.stop)refreshMosaicStates();else if(TARGETS.includes(e.data?.target)&&STATES.includes(e.data?.state))previewMosaicState(e.data.target,e.data.state);};
 window.addEventListener("storage",e=>{
  if(e.key===STATE_KEY){const next=shaderSignature(readStates());if(next!==signature){location.reload();return;}signature=next;}
  else if(e.key==="dofinances.studio.mosaic.shader.v1"||e.key===null)location.reload();
 });
 window.addEventListener("pagehide",e=>{if(!e.persisted)channel?.close();});
 window.addEventListener("pageshow",e=>{if(e.persisted){if(shaderSignature(readStates())!==signature)location.reload();else refreshMosaicStates();}});
}
