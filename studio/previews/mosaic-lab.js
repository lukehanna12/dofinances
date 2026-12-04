// Standalone Canvas material editor. All controls write one independent
// specimen, never a landing-page target, timing state or shared preference.
import {resolvedState,interpolateState} from "./mosaic-states.js";
import {MATERIAL_DEFAULTS,MATERIAL_CURVES,materialCurve} from "./mosaic-shader-tools.js";
import {mountCanvasStudy} from "./mosaic-canvas-study.js";
export const CANVAS_MATERIAL_KEY="dofinances.studio.canvas.material.v2";
export const DEFAULT_TEXT=Object.freeze({text:"Mosaic",size:96,font:"system-ui",weight:"700",scale:1,gain:1,bold:false});
const el=(tag,props={},...children)=>{const e=document.createElement(tag);Object.assign(e,props);e.append(...children);return e;};
export const freshSpecimen=()=>({fields:{...DEFAULT_TEXT},tint:{enabled:false,hex:"#ffffff",alpha:1},material:{...MATERIAL_DEFAULTS,...Object.fromEntries(MATERIAL_CURVES.map(k=>[k,[1,1,1,1,1]]))}});
export function readSpecimen(){const d=freshSpecimen();let v={};try{v=JSON.parse(localStorage.getItem(CANVAS_MATERIAL_KEY)||"{}")||{};}catch{}return {fields:{...d.fields,...v.fields},tint:{...d.tint,...v.tint},material:{...d.material,...v.material}};}
function mount(){
 const drawer=document.getElementById("studio-mosaic-drawer"),toggle=document.getElementById("studio-mosaic-toggle");
 const specimen=document.querySelector("[data-studio-projects-clock]");
 if(!drawer||!toggle||!specimen)return;
 const popped=new URLSearchParams(location.search).has("mosaic-popout");
 document.body.dataset.canvasStudy="specimen";document.body.dataset.canvasTarget="specimen";
 if(popped)document.body.dataset.mosaicPopout="true";
 specimen.setAttribute("data-canvas-specimen","");specimen.setAttribute("aria-hidden","true");specimen.tabIndex=-1;
 specimen.removeAttribute("data-public-target");
 let model=readSpecimen(),pending=0;
 function apply(){
  const v=resolvedState({action:{rest:model}},"action","rest",{});
  const paint=interpolateState(v,v,1);
  if(specimen.textContent!==v.fields.text)specimen.textContent=v.fields.text;
  for(const [key,value] of Object.entries({"font-size":v.fields.size+"px","font-family":v.fields.font,"font-weight":v.fields.weight,transform:"scale("+v.fields.scale+")","--studio-clock-glow":v.fields.gain,"--studio-embolden":v.fields.bold?"1":"0"}))specimen.style.setProperty(key,String(value),"important");
  specimen.dataset.mosaicState="rest";specimen.__studioMosaic=paint;
  if(paint.rgba[3]>0)specimen.dataset.clockTint=paint.rgba.join(" ");else delete specimen.dataset.clockTint;
  window.dispatchEvent(new CustomEvent("dofinances:studio-mosaic-change",{detail:{urgent:true}}));
 }
 function commit(){if(!pending)pending=requestAnimationFrame(()=>{pending=0;try{localStorage.setItem(CANVAS_MATERIAL_KEY,JSON.stringify(model));}catch{}apply();});}
 const panel=el("section",{id:"studio-mosaic-lab"}),heading=el("h2",{textContent:"Material"}),status=el("p",{role:"status",textContent:"Changes apply directly to the specimen."});
 const openKey="dofinances.studio.canvas.simple.drawer.v1";
 function setOpen(value){const open=popped||value;if(!open&&drawer.contains(document.activeElement))toggle.focus({preventScroll:true});drawer.dataset.open=String(open);drawer.inert=!open;toggle.setAttribute("aria-expanded",String(open));toggle.querySelector("span").textContent=open?"Hide controls":"Material controls";if(!popped)try{sessionStorage.setItem(openKey,String(open));}catch{}}
 let initiallyOpen=true;try{initiallyOpen=sessionStorage.getItem(openKey)!=="false";}catch{}setOpen(initiallyOpen);
 toggle.onclick=()=>setOpen(drawer.dataset.open!=="true");
 drawer.addEventListener("keydown",e=>{if(e.key==="Escape"&&!popped){e.preventDefault();setOpen(false);}});
 const reset=el("button",{type:"button",textContent:"Reset all",className:"mosaic-reset-all"}),close=el("button",{type:"button",textContent:popped?"Close window":"Close"}),pop=el("button",{type:"button",textContent:"Pop out"});
 close.onclick=()=>popped?window.close():setOpen(false);
 pop.onclick=()=>{const win=window.open(new URL("/canvas?mosaic-popout=1",location.origin),"dofinances-mosaic-controls","popup,width=540,height=760,resizable=yes,scrollbars=yes");if(win){win.focus();setOpen(false);}else status.textContent="Allow pop-ups to detach controls.";};
 reset.onclick=()=>{model=freshSpecimen();sync();commit();};
 const toolbar=el("header",{className:"mosaic-toolbar"},heading,el("div",{className:"mosaic-actions"},reset,...(popped?[]:[pop]),close));
 const tabs=el("div",{className:"mosaic-simple-tabs",role:"group",ariaLabel:"Material settings"});
 const content=el("div",{className:"mosaic-simple-content"}),groups=[],painters=[];
 panel.append(toolbar,tabs,content,status);drawer.replaceChildren(panel);
 let current="text";
 function activate(key){current=key;for(const g of groups){g.page.hidden=g.key!==key;g.button.setAttribute("aria-pressed",String(g.key===key));}}
 function group(key,title,description){const page=el("section",{className:"mosaic-simple-page"}),button=el("button",{type:"button",textContent:title});page.dataset.section=key;button.onclick=()=>activate(key);tabs.append(button);content.append(page);const grid=el("div",{className:"mosaic-simple-grid"});page.append(el("p",{className:"mosaic-description",textContent:description}),grid);groups.push({key,page,button});return grid;}
 function row(grid,label,description,control){const wrap=el("label",{className:"mosaic-simple-control"},el("span",{className:"mosaic-control-title",textContent:label}),control);if(description)wrap.append(el("small",{textContent:description}));grid.append(wrap);return wrap;}
 function textField(grid,label,key,type,options){const input=type==="select"?el("select"):el("input",{type});input.setAttribute("aria-label",label);if(type==="select")for(const s of options)input.append(el("option",{value:s,textContent:s}));row(grid,label,"",input);painters.push(()=>{if(type==="checkbox")input.checked=Boolean(model.fields[key]);else input.value=model.fields[key];});input.addEventListener(type==="text"?"input":"change",()=>{model.fields[key]=type==="checkbox"?input.checked:input.value;commit();});}
 function slider(grid,label,key,min,max,step,description,bucket="material",index=null){
  const range=el("input",{type:"range",min:String(min),max:String(max),step:String(step)}),number=el("input",{type:"number",min:String(min),max:String(max),step:String(step)});
  range.setAttribute("aria-label",label);number.setAttribute("aria-label",label+" value");number.dataset.materialKey=key;
  const get=()=>index===null?model[bucket][key]:materialCurve(model.material,key)[index];
  const set=n=>{if(!Number.isFinite(n))return;n=Math.min(max,Math.max(min,n));if(index===null)model[bucket][key]=n;else model.material[key]=materialCurve(model.material,key).map((v,i)=>i===index?n:v);range.value=number.value=String(n);commit();};
  const box=el("div",{className:"mosaic-slider-pair"},range,number);
  const wrap=el("div",{className:"mosaic-simple-control"},el("span",{className:"mosaic-control-title",textContent:label}),box);if(description)wrap.append(el("small",{textContent:description}));grid.append(wrap);
  range.oninput=()=>set(Number(range.value));number.onchange=()=>{if(number.value.trim()===""){number.value=get();return;}set(Number(number.value));};painters.push(()=>{range.value=number.value=String(get());});
 }
 const text=group("text","Text","Change the specimen itself. These settings are independent of the website.");
 textField(text,"Text","text","text");slider(text,"Font size (px)","size",8,240,1,"Logical glyph size.","fields");
 textField(text,"Font family","font","select",["system-ui","-apple-system","Helvetica Neue","Arial","Avenir Next","SF Pro Display","SF Pro Text","Georgia","Times New Roman","Menlo","Monaco","Courier New","serif","sans-serif","monospace"]);
 textField(text,"Font weight","weight","select",["100","200","300","400","500","600","700","800","900","950"]);
 textField(text,"Embolden contour","bold","checkbox");slider(text,"Scale","scale",.25,3,.01,"Geometry scale multiplier.","fields");
 const tint=group("tint","Tint","Color and transparency of the glass text.");
 const tintOn=el("input",{type:"checkbox"}),color=el("input",{type:"color"});row(tint,"Enable tint","",tintOn);row(tint,"Tint color","",color);
 tintOn.onchange=()=>{model.tint.enabled=tintOn.checked;commit();};color.oninput=()=>{model.tint.hex=color.value;model.tint.enabled=true;tintOn.checked=true;commit();};painters.push(()=>{tintOn.checked=model.tint.enabled;color.value=model.tint.hex;});
 slider(tint,"Tint opacity","alpha",0,1,.01,"0 is clear; 1 is full tint.","tint");slider(tint,"Tint strength","tintStrength",0,2,.01,"Effective tint alpha multiplier.");slider(tint,"Edge color","colorPreservation",0,2,.01,"Retention of the colored optical edge.");
 const edge=group("edge","Edges","Tune the highlights along the glyph contour.");
 slider(edge,"Intensity","intensity",0,2,.01,"Brightness of the highlight.");slider(edge,"Thickness","thickness",.05,4,.01,"Width of the highlight band.");slider(edge,"Falloff","falloff",.1,4,.01,"How sharply the highlight fades.");slider(edge,"Light gain","gain",0,1.8,.01,"Fixed illumination strength.","fields");
 const optics=group("optics","Optics","Adjust refraction and the sampled backdrop.");
 slider(optics,"Refraction","refractionStrength",0,3,.01,"Displacement of the backdrop.");slider(optics,"Depth","refractionDepth",.05,4,.01,"Depth of the refractive envelope.");slider(optics,"Blur offset","blur",-8,8,.1,"Changes the source mip level.");slider(optics,"Exposure","exposure",0,4,.01,"Brightness of sampled background.");
 const adaptive=group("adaptive","Adaptive","Fine-tune how Mosaic responds to different conditions. Each point is a multiplier; 1 preserves the native behavior.");
 for(const [key,title,axis] of [["edge","Edge profile","Outer → inner"],["brightness","Backdrop brightness","Dark → bright"],["busyness","Backdrop variation","Flat → busy"],["darkness","Tint darkness","Light → dark"],["scale","Size adaptation","10 → 96 px"]]){
  const details=el("details",{className:"mosaic-advanced-curve"},el("summary",{textContent:title+" | "+axis}));const grid=el("div",{className:"mosaic-simple-grid"});details.append(grid);adaptive.append(details);for(let i=0;i<5;i++)slider(grid,title+" "+i*25+"%",key,0,2,.01,"","material",i);
 }
 function sync(){for(const paint of painters)paint();}
 sync();activate("text");apply();
 panel.dataset.mounted="true";
 if(!popped)mountCanvasStudy();
 window.addEventListener("storage",e=>{if(e.key===CANVAS_MATERIAL_KEY){model=readSpecimen();sync();apply();}});
}
if(typeof document!=="undefined"&&document.body.dataset.studioCanvas==="true")mount();
