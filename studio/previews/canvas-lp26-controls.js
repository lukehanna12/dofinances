// Canvas hosts the published LP26 native-control APIs; no optical equations
// are reimplemented here. The card's source is a local authored test scene.
import {mountColorPopover} from "./canvas-controls.js";
const el=(tag,props={},...nodes)=>{const n=document.createElement(tag);Object.assign(n,props);n.append(...nodes);return n;};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const KEY="dofinances.studio.canvas.controls.v1";
export const CONTROL_CATALOG=Object.freeze([
 {id:"button",title:"Button",kind:"button",width:96,height:24,glass:true},
 {id:"segmented",title:"Segmented",kind:"segmented",width:152,height:24,glass:true},
 {id:"toolbar",title:"Toolbar",kind:"toolbar-segmented",width:184,height:36,glass:true},
 {id:"slider",title:"Slider",kind:"slider",width:210,height:16,glass:true},
 {id:"dropdown",title:"Dropdown",kind:"dropdown",width:116,height:24,glass:true},
 {id:"toggle",title:"Toggle",kind:"toggle",width:54,height:24,glass:true}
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
 return {glass:entry.glass,glassLift:true,enabled:true,style:"regular",scheme:"dark",width:entry.width,height:entry.height,rtl:false,reduceMotion:false,count:3,selected:0,value:entry.id==="toggle"?0:.35,steps:0,increment:0,continuous:false,disabledItems:[],labels:["One","Two","Three"],label:"Button",accent:"#007aff",accentAlpha:1,menuWidth:116,rowHeight:24,menuGap:4,sourceScale:0,edr:1,captured:true,optics:Object.fromEntries(OPTICAL_FIELDS.map(([key])=>[key,1]))};
}
export function normalizeControl(entry,raw={}){
 raw=raw&&typeof raw==="object"?raw:{};const d=defaultControl(entry),v={...d,...raw,optics:{...d.optics,...raw.optics}};
 const n=(k,min,max,step=0)=>{const x=Number(v[k]);v[k]=Number.isFinite(x)?clamp(step?Math.round(x/step)*step:x,min,max):d[k];};
 for(const k of ["glass","glassLift","enabled","rtl","reduceMotion","continuous","captured"])v[k]=typeof v[k]==="boolean"?v[k]:d[k];
 v.scheme=["dark","light"].includes(v.scheme)?v.scheme:d.scheme;v.style=["regular","clear","prominent"].includes(v.style)?v.style:d.style;
 n("width",36,280,1);n("height",12,48,1);n("count",1,12,1);n("selected",0,v.count-1,1);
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
export function mountLP26Controls(host,{signal,load=loadDefault}={}){
 const root=el("div",{className:"lp26-control-library",ariaLabel:"Liquid Plexiglass interactive controls"}),notice=el("p",{className:"lp26-library-status",role:"status",textContent:"Loading Liquid Plexiglass…"}),grid=el("div",{className:"lp26-card-grid"});
 root.append(notice,grid);host.append(root);
 const lifetime=new AbortController(),ownSignal=lifetime.signal;
 let active=false,advanced=false,selected=null,api=null,loading=null,worker=null,raf=0,running=false,serial=0,disposed=false;
 let saved={};try{saved=JSON.parse(localStorage.getItem(KEY)||"{}")||{};}catch{}
 const cards=new Map(),pending=new Map();
 const reduced=matchMedia("(prefers-reduced-motion: reduce)");
 function persist(){try{localStorage.setItem(KEY,JSON.stringify(Object.fromEntries([...cards].map(([id,c])=>[id,c.cfg]))));}catch{}}
 function isVisible(c){if(!active||!c.stage.getClientRects().length)return false;const r=c.stage.getBoundingClientRect(),p=root.getBoundingClientRect();return r.bottom>=p.top&&r.top<=p.bottom;}
 function pump(){
  if(!worker||running||disposed||!active)return;
  const item=[...pending.values()].find(x=>isVisible(x.card));if(!item)return;
  pending.delete(item.card.entry.id);running=true;
  worker.postMessage(item.message);
 }
 function queue(c,layout,W,H){
  if(!active||!api||!isVisible(c))return;
  const ratio=Math.min(2,Math.max(1,devicePixelRatio||1)),id=++serial;
  const message={id,card:c.entry.id,revision:c.revision,layout,width:W,height:H,ratio,cfg:c.cfg};
  pending.set(c.entry.id,{card:c,message});pump();
 }
 function createWorker(){
  worker=new Worker(new URL("./canvas-lp26-worker.js",import.meta.url),{type:"module"});
  worker.onmessage=({data})=>{
   running=false;if(disposed)return;
   const c=cards.get(data.card);
   if(c&&data.revision===c.revision){
    if(data.error){c.stage.dataset.error="true";c.error.hidden=false;c.error.textContent=data.error;c.stage.dataset.rendered="false";}
    else{const ctx=c.canvas.getContext("2d");c.canvas.width=data.width;c.canvas.height=data.height;ctx.putImageData(new ImageData(new Uint8ClampedArray(data.bytes),data.width,data.height),0,0);c.error.hidden=true;delete c.stage.dataset.error;c.stage.dataset.rendered="true";c.stage.dataset.frame=String(data.id);}
   }
   pump();
  };
  worker.onerror=e=>{running=false;notice.hidden=false;notice.textContent="Control renderer unavailable: "+(e.message||"worker error");worker?.terminate();worker=null;};
 }
 function ensure(){
  if(loading)return loading;
  loading=load().then(lib=>{
   if(disposed)return;for(const k of ["nativeControlState","advanceNativeControl","nativeControlLayout","nativeControlHitTest","nativeControlPose","renderNativeControlFrame"])if(typeof lib[k]!=="function")throw Error("Missing LP26 "+k);
   api=lib;root.dataset.libraryReady="true";notice.hidden=true;createWorker();
   for(const c of cards.values()){rebuild(c);paint(c);}
  }).catch(e=>{if(!disposed){notice.hidden=false;notice.textContent="Liquid Plexiglass unavailable: "+String(e.message||e);root.dataset.libraryReady="false";}});
  return loading;
 }
 function rebuild(c){if(!api)return;c.state=api.nativeControlState(controlKind(c.entry,c.cfg),controlOptions(c.entry,c.cfg,stamp(),reduced.matches));c.revision++;paint(c);}
 function layoutFor(c,time=stamp()){
  const W=Math.max(40,Math.floor(c.stage.clientWidth)),height=c.cfg.height,margin=8;
  const width=Math.min(c.cfg.width,Math.max(24,W-margin*2)),x=(W-width)/2,y=12;
  const opts={rect:[x,y,width,height],time:Math.max(time,c.state.time),accent:accent(c.cfg),menuWidth:Math.min(c.cfg.menuWidth,W-2*margin),rowHeight:c.cfg.rowHeight,menuGap:c.cfg.menuGap};
  if(c.entry.id==="dropdown")opts.rect[0]=c.cfg.rtl?Math.max(x,margin+opts.menuWidth-width):Math.min(x,W-margin-opts.menuWidth);
  const layout=api.nativeControlLayout(c.state,opts);
  const H=Math.max(50,Math.ceil(height+24),layout.regions.popup?Math.ceil(layout.regions.popup[1]+layout.regions.popup[3]+8):0);
  return {layout,W,H};
 }
 function paintLabels(c,layout){
  c.labels.replaceChildren();c.labels.style.color=c.cfg.scheme==="dark"?"#f4f4f5":"#17171a";
  const label=(box,value,extra="",opacity=1)=>{const n=el("span",{className:"lp26-preview-label "+extra,textContent:value});n.style.cssText="left:"+box[0]+"px;top:"+box[1]+"px;width:"+box[2]+"px;height:"+box[3]+"px;opacity:"+opacity;c.labels.append(n);};
  const {entry,cfg,state}=c;
  if(entry.id==="button")label(layout.rect,cfg.label||"Button","",cfg.enabled?1:.5);
  else if(entry.id==="dropdown"){label(layout.rect,(cfg.labels[state.selected]??"")+"  ⌄");if(layout.regions.popup)layout.regions.items.forEach((box,i)=>label(box,(i===state.selected?"✓  ":"")+cfg.labels[i],"menu",layout.pose.opacity*(cfg.disabledItems.includes(i)?.35:1)));}
  else if(isItems(entry))layout.regions.items.forEach((box,i)=>label(box,cfg.labels[i],i===state.selected?"selected":"",cfg.disabledItems.includes(i)?.35:cfg.enabled?1:.5));
  c.stage.dataset.kind=state.kind;c.stage.dataset.value=String(state.value);c.stage.dataset.selected=String(state.selected);c.stage.dataset.phase=state.phase;c.stage.dataset.pressed=String(state.pressed);
  c.stage.setAttribute("aria-disabled",String(!cfg.enabled));
  if(entry.id==="toggle")c.stage.setAttribute("aria-checked",String(Boolean(state.value)));
  if(entry.id==="slider")c.stage.setAttribute("aria-valuenow",String(state.value));
  if(entry.id==="dropdown")c.stage.setAttribute("aria-expanded",String(state.phase==="open"));
 }
 function paint(c){
  if(!api||!c.state||!active||!c.stage.getClientRects().length)return;
  try{const {layout,W,H}=layoutFor(c);c.layout=layout;c.stage.style.height=H+"px";paintLabels(c,layout);
   const key=JSON.stringify([W,H,layout,c.cfg.optics,c.cfg.glass,c.cfg.glassLift,c.cfg.sourceScale,c.cfg.edr,c.cfg.captured]);
   if(key!==c.last&&isVisible(c)){c.last=key;queue(c,layout,W,H);}
  }catch(e){c.error.hidden=false;c.error.textContent=String(e.message||e);}
 }
 function motion(c){const s=c.state;return s&&(s.motion!=="none"||s.phase==="closing"||s.tracking||stamp()-s.thumbStart<.6);}
 function tick(){
  raf=0;if(!active||!api||disposed)return;
  let more=false;
  for(const c of cards.values())if(motion(c)&&isVisible(c)){
   c.state=api.advanceNativeControl(c.state,"tick",Math.max(stamp(),c.state.time));consume(c);paint(c);more||=motion(c);
  }
  if(more)raf=requestAnimationFrame(tick);
 }
 function animate(){if(!raf&&active)raf=requestAnimationFrame(tick);}
 function consume(c){
  const s=c.state;if(s.changed){c.cfg.value=s.value;c.cfg.selected=s.selected;refreshFields(c);persist();}
  if(s.activate&&c.entry.id==="button"){c.activations++;c.action.textContent="Activated "+c.activations;}
 }
 function dispatch(c,event,options={}){
  if(!api||!c.state)return;
  c.state=api.advanceNativeControl(c.state,event,Math.max(stamp(),c.state.time),options);consume(c);paint(c);animate();
 }
 function update(c,patch,{recreate=true}={}){
  c.cfg=normalizeControl(c.entry,{...c.cfg,...patch});
  if(recreate)rebuild(c);else{c.revision++;paint(c);}
  refreshFields(c);persist();
 }
 function select(c){
  selected=selected===c.entry.id?null:c.entry.id;
  for(const x of cards.values()){if(x!==c&&x.state?.phase==="open")dispatch(x,"dismiss");x.card.dataset.expanded=String(x.entry.id===selected);x.head.setAttribute("aria-expanded",String(x.entry.id===selected));x.settings.hidden=x.entry.id!==selected;}
  refreshVisible();
 }
 function refreshVisible(){if(!active)return;requestAnimationFrame(()=>{if(!active||disposed)return;for(const c of cards.values())if(isVisible(c))paint(c);pump();});}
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
  c.head=el("button",{type:"button",className:"lp26-card-heading",ariaLabel:entry.title+" settings"},el("span",{textContent:entry.title}),el("span",{className:"lp26-card-chevron",ariaHidden:"true",textContent:"⌄"}));c.head.setAttribute("aria-expanded","false");c.head.onclick=()=>select(c);c.card.addEventListener("click",e=>{if(!c.head.contains(e.target)&&!c.settings.contains(e.target)&&selected!==entry.id)select(c);});
  c.canvas=el("canvas",{ariaHidden:"true"});c.labels=el("div",{className:"lp26-preview-labels",ariaHidden:"true"});c.error=el("span",{className:"lp26-preview-error",hidden:true});
  c.stage=el("div",{className:"lp26-preview",tabIndex:0,ariaLabel:entry.title+" interactive preview"},c.canvas,c.labels,c.error);
  c.stage.setAttribute("role",entry.id==="slider"?"slider":entry.id==="toggle"?"switch":entry.id==="dropdown"?"combobox":"button");
  if(entry.id==="slider"){c.stage.setAttribute("aria-valuemin","0");c.stage.setAttribute("aria-valuemax","1");}
  if(entry.id==="dropdown")c.stage.setAttribute("aria-haspopup","listbox");
  c.action=el("span",{className:"lp26-action-status",role:"status"});
  c.settings=el("div",{className:"lp26-card-settings",hidden:true});const basic=el("div",{className:"lp26-basic-fields"}),adv=el("div",{className:"lp26-advanced-fields",hidden:true});c.advanced=adv;
  c.settings.append(basic,adv);c.card.append(c.head,c.stage,c.action,c.settings);grid.append(c.card);
  field(c,basic,entry.id==="slider"?"Glass lift":entry.id==="dropdown"?"Glass popup":"Glass effect","glass","checkbox");
  field(c,basic,"Enabled","enabled","checkbox");
  if(entry.id==="button")field(c,basic,"Style","style","select",{values:[["regular","Regular"],["clear","Clear"],["prominent","Prominent"]]});
  if(entry.id==="toggle"){field(c,basic,"On","value","checkbox");field(c,basic,"Glass lift","glassLift","checkbox");} // normalized to numeric state
  if(entry.id==="slider")range(c,basic,"Value","value",0,1,.01,false);
  const geometry=section(adv,"Geometry");
  field(c,geometry,"Width (px)","width","number",{min:36,max:280},true);field(c,geometry,"Height (px)","height","number",{min:12,max:48},true);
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
  function hit(e){const r=c.stage.getBoundingClientRect();return api.nativeControlHitTest(c.layout,[e.clientX-r.left-c.stage.clientLeft,e.clientY-r.top-c.stage.clientTop]);}
  c.stage.addEventListener("pointerdown",e=>{
   if(!api||!c.state||!c.layout||!c.cfg.enabled||e.button!==0||pointer!==null)return;
   const q=hit(e);if(!q.inside)return;pointer=e.pointerId;c.stage.focus({preventScroll:true});c.stage.setPointerCapture(pointer);
   if(entry.id==="dropdown"&&c.state.phase==="open"&&q.index!==null){dispatch(c,"move",q);}
   else if(entry.id==="dropdown"&&c.state.phase==="open")dispatch(c,"dismiss");
   else dispatch(c,"down",q);
  });
  c.stage.addEventListener("pointermove",e=>{if(c.layout&&(pointer===e.pointerId||entry.id==="dropdown"&&c.state?.phase==="open"))dispatch(c,"move",hit(e));});
  c.stage.addEventListener("pointerleave",()=>{if(entry.id==="dropdown"&&c.state?.phase==="open"&&pointer===null)dispatch(c,"move",{inside:false});});
  c.stage.addEventListener("pointerup",e=>{if(pointer!==e.pointerId||!c.layout)return;const q=hit(e);pointer=null;if(c.stage.hasPointerCapture(e.pointerId))c.stage.releasePointerCapture(e.pointerId);if(entry.id!=="dropdown"||q.index!==null)dispatch(c,"up",q);});
  for(const type of ["pointercancel","lostpointercapture"])c.stage.addEventListener(type,e=>{if(pointer===e.pointerId){pointer=null;dispatch(c,"cancel");}});
  c.stage.onfocus=()=>dispatch(c,"focus",{focused:true});c.stage.onblur=()=>dispatch(c,"focus",{focused:false});
  c.stage.onkeydown=e=>{const key=keyMap[e.key];if(!key||!api)return;e.preventDefault();e.stopPropagation();dispatch(c,"key",{key});};
  cards.set(entry.id,c);refreshFields(c);return c;
 }
 for(const entry of CONTROL_CATALOG)card(entry);
 const observer=new ResizeObserver(()=>refreshVisible());observer.observe(grid);
 root.addEventListener("scroll",refreshVisible,{passive:true,signal:ownSignal});
 document.addEventListener("pointerdown",e=>{for(const c of cards.values())if(c.state?.phase==="open"&&!c.stage.contains(e.target))dispatch(c,"dismiss");},{signal:ownSignal});
 reduced.addEventListener("change",()=>{for(const c of cards.values())rebuild(c);},{signal:ownSignal});
 const dispose=()=>{if(disposed)return;disposed=true;active=false;lifetime.abort();observer.disconnect();if(raf)cancelAnimationFrame(raf);worker?.terminate();pending.clear();for(const c of cards.values())c.picker?.dispose();root.remove();};
 signal?.addEventListener("abort",dispose,{once:true});
 return {setActive(value){active=!!value;if(active){ensure();for(const c of cards.values())c.last="";refreshVisible();animate();}else{pending.clear();if(raf){cancelAnimationFrame(raf);raf=0;}for(const c of cards.values())if(c.state?.tracking||c.state?.phase==="open")dispatch(c,"cancel");}},setAdvanced(value){advanced=!!value;root.dataset.advanced=String(advanced);for(const c of cards.values())c.advanced.hidden=!advanced;refreshVisible();},dispose};
}
