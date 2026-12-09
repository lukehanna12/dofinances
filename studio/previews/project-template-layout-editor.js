// Project Template layout-study mode. Save locally by CSS viewport width,
// and export reproducible geometry, never mutate the deployed layout.
import {paddedObjectBounds,objectDragBounds,containsPoint,cornerResize} from "./canvas-object-geometry.js";
const KEY="dofinances.studio.template-layout.v1";
const round=n=>Math.round(n*100)/100;
const clone=x=>JSON.parse(JSON.stringify(x));
const el=(tag,props={})=>Object.assign(document.createElement(tag),props);
const selectors=[
 ["Navigation labels","#global-menu .global-menu-links .global-menu-control"],
 ["Navigation controls","#global-menu .global-menu-actions > :not(.studio-template-search)"],
 ["Search button",".studio-template-search .public-projects-search-button"],
 ["Search field",".studio-template-search .public-projects-search-field"],
 ["GitHub","#studio-custom-github-position"],
 ["Back button","[data-project-detail-back]"],
 ["Title",".project-showcase-title-line"],
 ["Project icon",".project-detail-hero .project-showcase-number"],
 ["Status",".project-detail-hero .project-showcase-top > *"],
 ["Badge",".project-detail-badges > *"],
 ["Badge group",".project-detail-badges"],
 ["Artwork",".project-showcase-artwork"],
 ["Section navigation",".project-detail-nav-button"],
 ["Section panel",".project-detail-section .framecn-panel"],
 ["Section heading",".project-detail-section h2,.project-detail-section h3"],
 ["Text",".project-detail-section p,.project-detail-section dt,.project-detail-section dd,.project-detail-section th,.project-detail-section td"],
 ["Frame",".project-detail-section [data-slot=frame]"],
 ["Section control",".project-detail-section button,.project-detail-section a,.project-detail-section [role=tab]"],
 ["Watermark",".studio-template-watermark"]
];
export function mountTemplateLayoutEditor(host){
 const root=host.querySelector('[data-project-detail="project-template"]');if(!root)return {dispose(){}};
 const abort=new AbortController(),signal=abort.signal,route=document.getElementById("public-route-content");
 let saved={};try{saved=JSON.parse(localStorage.getItem(KEY)||"{}")||{};}catch{}
 let active=false,selected=null,drag=null,frame=0,draft={},currentWidth=innerWidth,objects=new Map(),originals=new Map(),drafts=new Map();
 const toolbar=el("div",{className:"template-layout-toolbar"});toolbar.setAttribute("aria-label","Project Template layout editor");
 const toggle=el("button",{type:"button",textContent:"Edit layout"}),picker=el("select",{className:"template-layout-picker"});picker.setAttribute("aria-label","Select page object");
 const width=el("output"),status=el("output",{className:"template-layout-status"});
 status.setAttribute("aria-live","polite");
 const profiles=el("select");profiles.setAttribute("aria-label","Saved viewport widths");
 const save=el("button",{type:"button",textContent:"Save"}),reset=el("button",{type:"button",textContent:"Reset object"}),resetAll=el("button",{type:"button",textContent:"Reset width"}),download=el("button",{type:"button",textContent:"Export layouts"});
 const extras=el("div",{className:"template-layout-tools"});extras.hidden=true;extras.append(width,picker,profiles,save,reset,resetAll,download,status);toolbar.append(toggle,extras);document.body.append(toolbar);
 const overlay=el("div",{className:"template-layout-overlay"}),box=el("div",{className:"canvas-object-box"});overlay.hidden=true;box.hidden=true;
 for(const corner of ["nw","ne","sw","se"]){const n=el("span",{className:"canvas-corner-thumb"});n.dataset.corner=corner;box.append(n);}
 const label=el("span",{className:"template-layout-label"});box.append(label);overlay.append(box);document.body.append(overlay);
 const wake=()=>window.dispatchEvent(new Event("dofinances:glass-dropdown-change"));
 const propNames=["translate","scale","transform-origin","font-size","transition"];
 const rect=n=>{const r=n.getBoundingClientRect();return {x:round(r.x),y:round(r.y),width:round(r.width),height:round(r.height)};};
 function inventory(){
  const next=new Map(),seen=new Set();
  for(const [kind,selector] of selectors){
   [...document.querySelectorAll(selector)].forEach((node,index)=>{
    if(seen.has(node)||(!root.contains(node)&&!node.closest("#global-menu,#studio-custom-github-position")))return;
    seen.add(node);const name=(node.getAttribute("aria-label")||node.textContent.trim()||kind).replace(/\s+/g," ").slice(0,70);
    next.set(kind.toLowerCase().replace(/\s+/g,"-")+":"+index,{node,label:kind+" · "+name});
   });
  }
  objects=next;
  picker.replaceChildren(el("option",{value:"",textContent:"Select an object…"}),...[...objects].map(([id,o])=>el("option",{value:id,textContent:o.label})));
  picker.value=selected||"";
 }
 function restore(node){
  const old=originals.get(node);if(!old)return;
  for(const name of propNames){const v=old.inline[name];if(v.value)node.style.setProperty(name,v.value,v.priority);else node.style.removeProperty(name);}
  originals.delete(node);
 }
 function clearApplied(){for(const node of [...originals.keys()])restore(node);}
 function baseline(node){
  if(originals.has(node))return originals.get(node);
  const s=getComputedStyle(node),t=s.translate==="none"?["0px","0px"]:s.translate.split(" "),base={inline:Object.fromEntries(propNames.map(n=>[n,{value:node.style.getPropertyValue(n),priority:node.style.getPropertyPriority(n)}])),x:parseFloat(t[0])||0,y:parseFloat(t[1])||0,scale:parseFloat(s.scale)||1,font:parseFloat(s.fontSize)||16,title:node.classList.contains("project-showcase-title-line")};
  originals.set(node,base);return base;
 }
 function apply(id){
  const obj=objects.get(id),v=draft[id];if(!obj)return;
  const n=obj.node;if(!v){restore(n);return;}
  const b=baseline(n);n.style.setProperty("transition","none","important");n.style.setProperty("translate",(b.x+v.x)+"px "+(b.y+v.y)+"px","important");
  if(b.title)n.style.setProperty("font-size",(b.font*v.scale)+"px","important");
  else{n.style.setProperty("transform-origin","top left","important");n.style.setProperty("scale",String(b.scale*v.scale),"important");}
 }
 function updateBox(){
  frame=0;if(!active)return;
  const o=objects.get(selected);if(!o||!o.node.getClientRects().length){box.hidden=true;return;}
  const r=o.node.getBoundingClientRect();if(r.width<.5||r.height<.5){box.hidden=true;return;}
  const b=paddedObjectBounds(r);box.hidden=false;
  Object.assign(box.style,{left:b.left+"px",top:b.top+"px",width:b.width+"px",height:b.height+"px"});label.textContent=o.label;
 }
 function refresh(){if(!frame)frame=requestAnimationFrame(updateBox);}
 function choose(id){selected=objects.has(id)?id:null;picker.value=selected||"";refresh();}
 function fillProfiles(){profiles.replaceChildren(el("option",{value:"",textContent:"Saved widths…"}),...Object.keys(saved).sort((a,b)=>Number(a)-Number(b)).map(w=>el("option",{value:w,textContent:w+"px"})));profiles.value=saved[currentWidth]?String(currentWidth):"";}
 function viewport(){
  clearApplied();currentWidth=innerWidth;draft=clone(drafts.get(currentWidth)||saved[currentWidth]?.edits||{});inventory();
  for(const id of Object.keys(draft))apply(id);
  width.textContent=currentWidth+" × "+innerHeight;fillProfiles();refresh();wake();
 }
 function start(){
  active=true;toggle.textContent="Done";extras.hidden=false;overlay.hidden=false;document.body.dataset.templateLayoutEditing="";
  viewport();status.textContent="Select or drag an object";
 }
 function stop(){if(active)drafts.set(currentWidth,clone(draft));active=false;drag=null;clearApplied();choose(null);overlay.hidden=true;extras.hidden=true;toggle.textContent="Edit layout";delete document.body.dataset.templateLayoutEditing;wake();}
 function snapshot(){
  const page=root.getBoundingClientRect();
  return {width:currentWidth,height:innerHeight,dpr:devicePixelRatio,scrollTop:route.scrollTop,edits:clone(draft),objects:[...objects].map(([id,{node,label}])=>({id,label,visible:!!node.getClientRects().length,viewportRect:rect(node),pageRect:{x:round(node.getBoundingClientRect().left-page.left),y:round(node.getBoundingClientRect().top-page.top),width:round(node.getBoundingClientRect().width),height:round(node.getBoundingClientRect().height)},fontSize:getComputedStyle(node).fontSize,position:getComputedStyle(node).position})),savedAt:new Date().toISOString()};
 }
 toggle.onclick=()=>active?stop():start();picker.onchange=()=>choose(picker.value);
 profiles.onchange=()=>{if(!saved[profiles.value])return;clearApplied();draft=clone(saved[profiles.value].edits);for(const id of Object.keys(draft))apply(id);status.textContent="Loaded "+profiles.value+"px study; Save stores current width";refresh();wake();};
 save.onclick=()=>{saved[currentWidth]=snapshot();try{localStorage.setItem(KEY,JSON.stringify(saved));status.textContent="Saved "+currentWidth+"px layout";}catch{status.textContent="Storage unavailable; use Export layouts";}fillProfiles();};
 reset.onclick=()=>{if(selected){delete draft[selected];apply(selected);refresh();wake();}};
 resetAll.onclick=()=>{clearApplied();draft={};refresh();wake();status.textContent="Width reset; Save to replace study";};
 download.onclick=()=>{const data={schema:1,route:"/project-template",widths:saved,unsaved:active?snapshot():null};const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:"application/json"})),a=el("a",{href:url,download:"project-template-layouts.json"});a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
 function pointTarget(e){
  if(e.target.closest?.(".template-layout-toolbar"))return null;
  const chosen=objects.get(selected)?.node;
  if(chosen&&chosen.getClientRects().length&&containsPoint(objectDragBounds(paddedObjectBounds(chosen.getBoundingClientRect())),{x:e.clientX,y:e.clientY}))return selected;
  for(const node of document.elementsFromPoint(e.clientX,e.clientY)){
   for(const [id,o] of objects)if(node===o.node)return id;
  }
  // Glass-painted title text is clipped in DOM; geometry still owns hit testing.
  const hits=[...objects].filter(([,o])=>{const r=o.node.getBoundingClientRect();return r.width>0&&r.height>0&&e.clientX>=r.left&&e.clientX<=r.right&&e.clientY>=r.top&&e.clientY<=r.bottom;});
  hits.sort((a,b)=>{const x=a[1].node.getBoundingClientRect(),y=b[1].node.getBoundingClientRect();return x.width*x.height-y.width*y.height;});
  return hits[0]?.[0]||null;
 }
 document.addEventListener("pointerdown",e=>{
  if(!active||e.button!==0||e.target.closest?.(".template-layout-toolbar"))return;
  const corner=e.target.closest?.("[data-corner]")?.dataset.corner,id=corner?selected:pointTarget(e);
  if(!id){choose(null);return;}e.preventDefault();e.stopImmediatePropagation();choose(id);
  const r=objects.get(id).node.getBoundingClientRect(),v=clone(draft[id]||{x:0,y:0,scale:1});
  drag={id,corner,start:{x:e.clientX,y:e.clientY},rect:r,origin:{x:r.left,y:r.top},v,pointer:e.pointerId};
 },{capture:true,signal});
 document.addEventListener("pointermove",e=>{
  if(!drag||e.pointerId!==drag.pointer)return;e.preventDefault();e.stopImmediatePropagation();
  const end={x:e.clientX,y:e.clientY},v=drag.v;
  if(drag.corner){const next=cornerResize(drag.rect,drag.origin,drag.corner,drag.start,end,v.scale);draft[drag.id]={x:v.x+next.x,y:v.y+next.y,scale:next.scale};}
  else draft[drag.id]={x:v.x+end.x-drag.start.x,y:v.y+end.y-drag.start.y,scale:v.scale};
  apply(drag.id);refresh();wake();
 },{capture:true,signal});
 for(const type of ["pointerup","pointercancel"])document.addEventListener(type,e=>{if(drag?.pointer===e.pointerId){drag=null;e.preventDefault();e.stopImmediatePropagation();}},{capture:true,signal});
 document.addEventListener("click",e=>{if(active&&!e.target.closest?.(".template-layout-toolbar")){e.preventDefault();e.stopImmediatePropagation();}},{capture:true,signal});
 document.addEventListener("keydown",e=>{if(!active||e.target.closest?.(".template-layout-toolbar"))return;if(e.key==="Escape"){choose(null);return;}if(!selected||!["ArrowLeft","ArrowRight","ArrowUp","ArrowDown"].includes(e.key))return;e.preventDefault();const v=draft[selected]||{x:0,y:0,scale:1},d=e.shiftKey?10:1;draft[selected]={...v,x:v.x+(e.key==="ArrowRight"?d:e.key==="ArrowLeft"?-d:0),y:v.y+(e.key==="ArrowDown"?d:e.key==="ArrowUp"?-d:0)};apply(selected);refresh();wake();},{signal});
 window.addEventListener("resize",()=>{if(!active)return;if(innerWidth!==currentWidth){drafts.set(currentWidth,clone(draft));viewport();status.textContent="Editing "+currentWidth+"px";}else{width.textContent=currentWidth+" × "+innerHeight;refresh();}},{signal});
 route.addEventListener("scroll",refresh,{passive:true,signal});route.addEventListener("project-scroll-presented",refresh,{signal});
 const observer=new MutationObserver(()=>{if(active){inventory();refresh();}});observer.observe(root,{childList:true,subtree:true});
 return {dispose(){stop();abort.abort();observer.disconnect();if(frame)cancelAnimationFrame(frame);toolbar.remove();overlay.remove();}};
}
