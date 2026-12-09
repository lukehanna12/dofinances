// Canvas-only compact specimen controls. The material editor owns persistence.
export const FONT_FAMILIES=Object.freeze(["system-ui","-apple-system","Helvetica Neue","Arial","Avenir Next","SF Pro Display","SF Pro Text","Georgia","Times New Roman","Menlo","Monaco","Courier New","serif","sans-serif","monospace"]);
export const GRID_COUNTS=Object.freeze([1,2,3]);
export const FONT_WEIGHTS=Object.freeze([100,200,300,400,500,600,700,800,900,950]);
const clamp=(v,min,max)=>Math.max(min,Math.min(max,Number(v)));
const el=(tag,props={},...children)=>{const e=Object.assign(document.createElement(tag),props);e.append(...children);return e;};
const icons={cube:'<path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" /> <path d="m3.3 7 8.7 5 8.7-5" /> <path d="M12 22V12" />',lamp:'<path d="m14 5-3 3 2 7 8-8-7-2Z" /> <path d="m14 5-3 3-3-3 3-3 3 3Z" /> <path d="M9.5 6.5 4 12l3 6" /> <path d="M3 22v-2c0-1.1.9-2 2-2h4a2 2 0 0 1 2 2v2H3Z" />',spectrum:'<circle cx="13.5" cy="6.5" r=".5" fill="currentColor" /> <circle cx="17.5" cy="10.5" r=".5" fill="currentColor" /> <circle cx="8.5" cy="7.5" r=".5" fill="currentColor" /> <circle cx="6.5" cy="12.5" r=".5" fill="currentColor" /> <path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z" />',checker:'<rect width="18" height="18" x="3" y="3" rx="2" /> <path d="M3 9h18" /> <path d="M3 15h18" /> <path d="M9 3v18" /> <path d="M15 3v18" />',bands:'<rect width="18" height="18" x="3" y="3" rx="2" /> <path d="M9 3v18" /> <path d="M15 3v18" />',gradient:'<circle cx="9" cy="9" r="7" /> <circle cx="15" cy="15" r="7" />',color:'<rect width="18" height="18" x="3" y="3" rx="2" />',panel:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M15 4v16"/>',drop:'<path d="M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5C6 11.1 5 13 5 15a7 7 0 0 0 7 7z" />',sun:'<circle cx="12" cy="12" r="4" /> <path d="M12 2v2" /> <path d="M12 20v2" /> <path d="m4.93 4.93 1.41 1.41" /> <path d="m17.66 17.66 1.41 1.41" /> <path d="M2 12h2" /> <path d="M20 12h2" /> <path d="m6.34 17.66-1.41 1.41" /> <path d="m19.07 4.93-1.41 1.41" />',lens:'<circle cx="12" cy="12" r="10" /> <path d="m14.31 8 5.74 9.94" /> <path d="M9.69 8h11.48" /> <path d="m7.38 12 5.74-9.94" /> <path d="M9.69 16 3.95 6.06" /> <path d="M14.31 16H2.83" /> <path d="m16.62 12-5.74 9.94" />',graph:'<path d="M12 16v5" /> <path d="M16 14v7" /> <path d="M20 10v11" /> <path d="m22 3-8.646 8.646a.5.5 0 0 1-.708 0L9.354 8.354a.5.5 0 0 0-.707 0L2 15" /> <path d="M4 18v3" /> <path d="M8 14v7" />',image:'<rect width="18" height="18" x="3" y="3" rx="2" ry="2" /> <circle cx="9" cy="9" r="2" /> <path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" />',expand:'<path d="M14 3h7v7M21 3l-7 7M10 21H3v-7m0 7 7-7"/>',collapseInspector:'<path d="m5 9 7 7 7-7"/>',expandInspector:'<path d="m2 15 10-7 10 7"/>',popout:'<path d="M15 3h6v6m0-6-9 9"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',x:'<path d="m6 6 12 12M18 6 6 18"/>',font:'<polyline points="4 7 4 4 20 4 20 7" /> <line x1="9" x2="15" y1="20" y2="20" /> <line x1="12" x2="12" y1="4" y2="20" />',copy:'<rect width="14" height="14" x="8" y="8" rx="2" ry="2" /> <path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" />',pipette:'<path d="m2 22 1-1h3l9-9" /> <path d="M3 21v-3l9-9" /> <path d="m15 6 3.4-3.4a2.1 2.1 0 1 1 3 3L18 9l.4.4a2.1 2.1 0 1 1-3 3l-3.8-3.8a2.1 2.1 0 1 1 3-3l.4.4Z" />',reset:'<path d="M3 11a9 9 0 1 1 2 7M3 4v7h7"/>',refresh:'<path d="M4.39154787 14.47213595A8 8 0 1 0 12 4a8.66666667 8.66666667 0 0 0-5.99111111 2.43555556L4 8.44444444"/><path d="M4 4v4.44444444h4.44444444"/>',bold:'<path d="M6 12h9a4 4 0 0 1 0 8H7a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h7a4 4 0 0 1 0 8" />',italic:'<line x1="19" x2="10" y1="4" y2="4" /> <line x1="14" x2="5" y1="20" y2="20" /> <line x1="15" x2="9" y1="4" y2="20" />',underline:'<path d="M6 4v6a6 6 0 0 0 12 0V4" /> <line x1="4" x2="20" y1="20" y2="20" />'};
export const iconButton=(name,label)=>{const b=el("button",{type:"button",title:label,ariaLabel:label});b.dataset.canvasIcon=name;b.innerHTML='<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+icons[name]+'</svg>';return b;};
const parseHex=value=>{let h=String(value).trim().replace(/^#/,"");if(/^[a-f0-9]{3}$/i.test(h))h=[...h].map(x=>x+x).join("");return /^[a-f0-9]{6}$/i.test(h)?[0,2,4].map(i=>parseInt(h.slice(i,i+2),16)):null;};
const hex=rgb=>"#"+rgb.map(n=>Math.round(clamp(n,0,255)).toString(16).padStart(2,"0")).join("");
export function rgbToHSV(rgb){const [r,g,b]=rgb.map(n=>n/255),max=Math.max(r,g,b),min=Math.min(r,g,b),d=max-min;return [d?(max===r?(g-b)/d+(g<b?6:0):max===g?(b-r)/d+2:(r-g)/d+4)*60:0,max?d/max:0,max];}
export function hsvToRGB(h,s,v){h=((h%360)+360)%360/60;const i=Math.floor(h),f=h-i,p=v*(1-s),q=v*(1-f*s),t=v*(1-(1-f)*s);return [[v,t,p],[q,v,p],[p,v,t],[p,q,v],[t,p,v],[v,p,q]][i].map(x=>Math.round(255*x));}
// Native range semantics are retained for keyboard, assistive technology and
// mouse. Touch/pen gestures use an explicit captured horizontal drag, so
// scrolling a mobile inspector cannot steal the slider's active pointer.
export function rangeValueAt(clientX,left,width,min,max,step){
 const inset=Math.min(9,width/2),fraction=clamp((clientX-left-inset)/Math.max(1,width-2*inset),0,1);
 const raw=min+(max-min)*fraction;
 return clamp(Number((min+Math.round((raw-min)/step)*step).toFixed(8)),min,max);
}
export function bindCanvasRanges(root){
 for(const range of root.querySelectorAll('input[type="range"]')){
  let pointer=null,changed=false;
  const update=e=>{
   const r=range.getBoundingClientRect(),next=rangeValueAt(e.clientX,r.left,r.width,Number(range.min),Number(range.max),Number(range.step)||1);
   if(Number(range.value)===next)return;
   range.value=String(next);changed=true;range.dispatchEvent(new Event("input",{bubbles:true}));
  };
  range.addEventListener("pointerdown",e=>{
   if(!e.isPrimary||e.button!==0||range.disabled||pointer!==null)return;
   e.preventDefault();range.focus({preventScroll:true});pointer=e.pointerId;changed=false;
   range.setPointerCapture(pointer);update(e);
  });
  range.addEventListener("pointermove",e=>{if(e.pointerId===pointer){e.preventDefault();update(e);}});
  const finish=e=>{
   if(e.pointerId!==pointer)return;
   const id=pointer;pointer=null;
   if(e.type==="pointerup")update(e);
   if(range.hasPointerCapture(id))range.releasePointerCapture(id);
   if(changed)range.dispatchEvent(new Event("change",{bubbles:true}));
   changed=false;
  };
  for(const type of ["pointerup","pointercancel","lostpointercapture"])range.addEventListener(type,finish);
 }
}

/* Shared Canvas color dropdown: custom DOM controls, no native color dialog. */
export function mountColorPopover({trigger,read,write,label="Color",signal}){
 const pop=el("section",{className:"canvas-color-popover canvas-control-panel",hidden:true,ariaLabel:label,tabIndex:-1});
 pop.setAttribute("role","dialog");
 const closeBtn=iconButton("x","Close color selector"),options=el("div",{className:"picker-options"}),ends=el("div",{className:"picker-options"});
 const map=el("div",{className:"picker-map"},el("div",{className:"canvas-color-white"}),el("div",{className:"canvas-color-black"}),el("span",{className:"canvas-color-marker"}));
 const hue=el("input",{type:"range",min:"0",max:"360",step:"1",className:"picker-hue",ariaLabel:"Hue"});
 const hexField=el("input",{type:"text",maxLength:7,spellcheck:false,autocomplete:"off",ariaLabel:"Hexadecimal color"});
 const drop=iconButton("pipette","Sample color"),copy=iconButton("copy","Copy hex color"),status=el("span",{className:"picker-status",role:"status"});
 const editor=el("div",{className:"picker-editor"},map,hue),rows=el("div",{className:"picker-rows"});
 let index=0,h=0,s=0,v=1,last="",kind="",opened=false,drag=null;
 const active=()=>index===1?read().second:read().first;
 const setColor=value=>{write(index===1?{second:value}:{first:value});refresh();};
 const field=(name,min,max,step,change)=>{
  const p={min:String(min),max:String(max),step:String(step)},range=el("input",{...p,type:"range",ariaLabel:name+" slider"}),number=el("input",{...p,type:"number",ariaLabel:name+" value"});
  const row=el("label",{className:"picker-row"},el("span",{textContent:name}),range,number);
  const set=value=>{if(value!==""&&Number.isFinite(Number(value))){change(clamp(Number(value),min,max));refresh();}};
  range.oninput=()=>set(range.value);number.oninput=()=>set(number.value);number.onblur=()=>{number.value=range.value;};
  return {row,range,number,paint(value){range.value=value;if(document.activeElement!==number)number.value=value;}};
 };
 const rgbFields=["R","G","B"].map((name,i)=>field(name,0,255,1,value=>{const a=parseHex(active())||[255,255,255];a[i]=value;setColor(hex(a));}));
 rows.append(...rgbFields.map(x=>x.row));editor.append(rows,el("div",{className:"picker-hex"},el("span",{textContent:"Hex"}),hexField,drop,copy));
 const alpha=field("Alpha",0,1,.01,value=>write({alpha:value})),strength=field("Blend strength",0,1,.01,value=>write({strength:value})),depth=field("Boundary depth",0,1,.01,value=>write({depth:value}));
 const compass=el("button",{type:"button",className:"picker-compass",ariaLabel:"Tint axis angle"}),axisValue=el("output");
 compass.setAttribute("role","slider");compass.setAttribute("aria-valuemin","0");compass.setAttribute("aria-valuemax","359");
 compass.innerHTML='<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="26"/><path d="M32 32H58"/><circle cx="32" cy="32" r="2" fill="currentColor"/></svg>';
 const axis=el("div",{className:"picker-axis"},el("span",{textContent:"Axis"}),compass,axisValue);
 pop.append(el("div",{className:"picker-heading"},el("strong",{textContent:label}),closeBtn),options,ends,editor,alpha.row,axis,depth.row,strength.row,status);document.body.append(pop);
 const angle=value=>{write({angle:((Math.round(value)%360)+360)%360});refresh();};
 compass.onpointerdown=e=>{if(e.button!==0)return;e.preventDefault();compass.focus();compass.setPointerCapture(e.pointerId);drag={y:e.clientY,a:read().angle};};
 compass.onpointermove=e=>{if(drag&&compass.hasPointerCapture(e.pointerId))angle(drag.a+(drag.y-e.clientY)*2);};
 for(const type of ["pointerup","pointercancel","lostpointercapture"])compass.addEventListener(type,()=>drag=null);
 compass.onkeydown=e=>{const d={ArrowUp:1,ArrowRight:1,ArrowDown:-1,ArrowLeft:-1}[e.key];if(d){e.preventDefault();angle(read().angle+d*(e.shiftKey?15:1));}};
 function move(e){const r=map.getBoundingClientRect();s=clamp((e.clientX-r.left)/r.width,0,1);v=1-clamp((e.clientY-r.top)/r.height,0,1);setColor(hex(hsvToRGB(h,s,v)));}
 map.onpointerdown=e=>{if(e.button!==0)return;e.preventDefault();map.setPointerCapture(e.pointerId);move(e);};
 map.onpointermove=e=>{if(map.hasPointerCapture(e.pointerId))move(e);};
 hue.oninput=()=>{h=Number(hue.value);if(read().kind==="steps"||s===0){s=1;v=1;}setColor(hex(hsvToRGB(h,s,v)));};
 hexField.oninput=()=>{if(/^#?[a-f0-9]{6}$/i.test(hexField.value))setColor(hex(parseHex(hexField.value)));};
 hexField.onblur=()=>{const rgb=parseHex(hexField.value);if(rgb&&hex(rgb)!==active())setColor(hex(rgb));hexField.value=active();};hexField.onkeydown=e=>{if(e.key==="Enter")hexField.blur();};
 drop.disabled=!("EyeDropper" in window);if(drop.disabled)drop.title="Screen color sampling is unavailable in this browser";drop.onclick=async()=>{try{const {sRGBHex}=await new EyeDropper().open();setColor(sRGBHex);}catch(e){if(e.name!=="AbortError")status.textContent="Color sampling unavailable";}};
 copy.onclick=async()=>{try{await navigator.clipboard.writeText(active());status.textContent="Copied";}catch{hexField.select();status.textContent="Select and copy the hex value";}};
 function position(){if(!opened)return;const r=trigger.getBoundingClientRect(),w=pop.offsetWidth,h=pop.offsetHeight;pop.style.left=Math.max(8,Math.min(innerWidth-w-8,r.right-w))+"px";pop.style.top=Math.max(8,Math.min(innerHeight-h-8,r.top>h+8?r.top-h-6:r.bottom+6))+"px";}
 function refresh(){
  const d=read(),dual=d.kind==="checker"||d.kind==="gradient"&&!d.rainbow||d.kind==="tint"&&d.dual;
  if(kind!==d.kind){index=0;kind=d.kind;last="";}if(!dual)index=0;
  const rgb=parseHex(active())||[255,255,255],key=hex(rgb);
  if(key!==last){const hsv=rgbToHSV(rgb);if(hsv[1]>0)h=hsv[0];s=hsv[1];v=hsv[2];last=key;}
  map.style.backgroundColor="hsl("+h+" 100% 50%)";map.lastElementChild.style.cssText="left:"+s*100+"%;top:"+(1-v)*100+"%";hue.value=h;rgbFields.forEach((x,i)=>x.paint(rgb[i]));if(document.activeElement!==hexField)hexField.value=key;
  const specs=[],endpointSpecs=[];
  if(kind==="tint"){specs.push(["Single",!d.dual,()=>write({dual:false})],["Dual",d.dual,()=>write({dual:true})]);}
  if(kind==="gradient"||kind==="steps"){specs.push([kind==="gradient"?"Two colors":"Color steps",!d.rainbow,()=>write({rainbow:false})],["Rainbow",d.rainbow,()=>write({rainbow:true})]);}
  if(dual)for(let i=0;i<2;i++)endpointSpecs.push(["Color "+(i+1),index===i,()=>{index=i;last="";},i?d.second:d.first]);
  function buttons(root,list){while(root.children.length>list.length)root.lastElementChild.remove();list.forEach(([name,pressed,fn,color],i)=>{let b=root.children[i];if(!b){b=el("button",{type:"button"});root.append(b);}if(b.dataset.label!==name){b.textContent=name;b.dataset.label=name;}b.setAttribute("aria-pressed",String(pressed));if(color){let chip=b.querySelector("span");if(!chip){chip=el("span");b.prepend(chip);}chip.style.background=color;}b.onclick=()=>{fn();refresh();};});root.hidden=!list.length;}
  buttons(options,specs);buttons(ends,endpointSpecs);editor.hidden=!!d.rainbow&&(kind==="gradient"||kind==="steps");
  alpha.row.hidden=kind!=="tint";axis.hidden=strength.row.hidden=depth.row.hidden=kind!=="tint"||!d.dual;
  if(!alpha.row.hidden)alpha.paint(d.alpha);
  if(!axis.hidden){strength.paint(d.strength);depth.paint(d.depth);compass.querySelector("path").setAttribute("transform","rotate("+d.angle+" 32 32)");compass.setAttribute("aria-valuenow",String(d.angle));axisValue.value=d.angle+"°";}
  position();
 }
 function close(restore=false){if(!opened)return;opened=false;pop.hidden=true;trigger.setAttribute("aria-expanded","false");if(restore)trigger.focus({preventScroll:true});}
 function show(){if(opened){close(true);return;}document.dispatchEvent(new CustomEvent("dofinances:color-picker-open",{detail:pop}));opened=true;pop.hidden=false;trigger.setAttribute("aria-expanded","true");refresh();pop.focus({preventScroll:true});}
 trigger.setAttribute("aria-haspopup","dialog");trigger.setAttribute("aria-expanded","false");
 trigger.addEventListener("click",e=>{e.preventDefault();show();},{signal});trigger.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();show();}},{signal});
 closeBtn.onclick=()=>close(true);document.addEventListener("pointerdown",e=>{if(opened&&!pop.contains(e.target)&&!trigger.parentElement.contains(e.target))close();},{signal});
 document.addEventListener("dofinances:color-picker-open",e=>{if(e.detail!==pop)close();},{signal});
 document.addEventListener("keydown",e=>{if(opened&&e.key==="Escape"){e.preventDefault();e.stopPropagation();close(true);}},{capture:true,signal});
 window.addEventListener("resize",position,{signal});window.addEventListener("dofinances:canvas-panel-moved",()=>{if(opened){if(!trigger.getClientRects().length||trigger.disabled)close();else position();}},{signal});
 bindCanvasRanges(pop);refresh();return {refresh,dispose(){close();pop.remove();}};
}

export function mountCanvasControls({read,write,textHost,tintHost}){
 const lifetime=new AbortController();
 const panel=el("section",{id:"canvas-theme-panel",className:"canvas-control-panel",ariaLabel:"Theme color control"});
 const tintEnabled=el("button",{type:"button",ariaLabel:"Tint",className:"canvas-tint-toggle"},el("span",{className:"canvas-toggle-thumb"}));tintEnabled.setAttribute("role","switch");tintEnabled.setAttribute("aria-checked","false");
 const header=el("div",{className:"canvas-theme-header"},el("strong",{textContent:"Tint color"}),tintEnabled);
 tintEnabled.onclick=()=>{write("tint","enabled",!read().tint.enabled);sync();};
 const body=el("div",{className:"canvas-theme-body"}),family=el("select",{ariaLabel:"Font family"});for(const font of FONT_FAMILIES)family.append(el("option",{value:font,textContent:font}));
 textHost.append(el("label",{className:"canvas-inspector-field"},el("span",{textContent:"Font family"}),family));
 const map=el("div",{id:"canvas-color-map",role:"presentation"},el("div",{className:"canvas-color-white"}),el("div",{className:"canvas-color-black"}),el("span",{className:"canvas-color-marker"}));
 const hue=el("input",{type:"range",min:"0",max:"360",step:"1",ariaLabel:"Hue",id:"canvas-color-hue"});
 const channelsGrid=el("div",{className:"canvas-color-channels"});
 body.append(map,hue,channelsGrid);
 const channels=["R","G","B","A"].map((c,i)=>{
  const props={min:"0",max:i===3?"1":"255",step:i===3?".01":"1"};
  const number=el("input",{type:"number",...props,ariaLabel:c+" value"}),slider=el("input",{type:"range",...props,ariaLabel:c+" slider"});
  channelsGrid.append(el("div",{className:"canvas-color-row"},el("span",{textContent:c}),number,slider));return {number,slider};
 });
 const dropper=iconButton("pipette","Sample color"),copy=iconButton("copy","Copy hex color"),hexField=el("input",{type:"text",ariaLabel:"Hexadecimal color",maxLength:7,spellcheck:false,autocomplete:"off"});
 const reset=iconButton("reset","Reset tint");
 body.append(el("div",{className:"canvas-hex-row"},el("span",{textContent:"Hex"}),hexField,dropper,copy,reset));
 const status=el("span",{role:"status",className:"canvas-color-status"});body.append(status);
 panel.append(header,body);
 const toolbar=el("section",{id:"canvas-text-panel",className:"canvas-control-panel",ariaLabel:"Canvas text controls"});
 const size=el("input",{type:"number",min:"8",max:"240",step:"1",ariaLabel:"Font size (px)"});size.dataset.materialKey="size";
 const grid=el("div",{className:"canvas-grid-segments",role:"group",ariaLabel:"Specimen grid"});
 const gridButtons=GRID_COUNTS.map(n=>{const b=el("button",{type:"button",textContent:n===1?"1":n+"×"+n});b.dataset.grid=String(n);b.dataset.studioTooltipDisabled="";b.onclick=()=>{write("fields","grid",n);sync();};grid.append(b);return b;});
 const styles=el("section",{id:"canvas-format-panel",className:"canvas-control-panel",ariaLabel:"Text formatting"});
 const formatButtons=["bold","italic","underline"].map(k=>{const b=iconButton(k,k[0].toUpperCase()+k.slice(1));b.onclick=()=>{write("fields",k,!read().fields[k]);sync();};styles.append(b);return b;});
 const vertical=el("section",{id:"canvas-scale-panel",className:"canvas-control-panel",ariaLabel:"Scale and weight"});
 function precisionSlider(label,min,max,step,editor){
  const input=el("input",{type:"range",min:String(min),max:String(max),step:String(step),ariaLabel:label});
  input.setAttribute("aria-orientation","horizontal");vertical.append(el("div",{className:"canvas-vertical-control"},el("span",{textContent:label}),editor,input));return {editor,input};
 }
 const scaleNumber=el("input",{type:"number",min:".25",max:"3",step:".01",ariaLabel:"Scale value"});
 const weightSelect=el("select",{ariaLabel:"Font weight"});for(const value of FONT_WEIGHTS)weightSelect.append(el("option",{value:String(value),textContent:String(value)}));
 const scale=precisionSlider("Scale",.25,3,.01,scaleNumber),weight=precisionSlider("Weight",0,FONT_WEIGHTS.length-1,1,weightSelect);
 const bottomPicker=el("input",{type:"color",hidden:true,tabIndex:-1});bottomPicker.setAttribute("aria-hidden","true");
 const bottomTrigger=el("button",{type:"button",className:"canvas-picker-trigger",ariaLabel:"Choose canvas tint color",title:"Tint and color"});
 const bottomSwatch=el("div",{title:"Tint and color",className:"canvas-tint-swatch"},el("span"),bottomPicker,bottomTrigger);
 const bottomQuick=el("div",{id:"canvas-bottom-tint",className:"canvas-control-panel"},bottomSwatch);
 document.body.append(bottomQuick);
 const tintPopover=mountColorPopover({trigger:bottomTrigger,label:"Tint and color",signal:lifetime.signal,read:()=>{const t=read().tint;return {kind:"tint",first:t.hex,second:t.second,dual:t.dual,alpha:t.alpha,angle:t.angle,strength:t.strength,depth:t.depth};},write:patch=>{for(const [k,v] of Object.entries(patch))write("tint",k==="first"?"hex":k,v);write("tint","enabled",true);sync();}});
 // Keep the live inputs and their handlers; only change their layout ownership.
 toolbar.append(styles);
 tintHost.prepend(panel);textHost.append(vertical);
 const mobileDetails=el("div",{className:"canvas-mobile-details"}),sizeField=el("label",{className:"canvas-inspector-field"},el("span",{textContent:"Font size (px)"})),gridField=el("div",{className:"canvas-inspector-field"},el("span",{textContent:"Grid"}));
 sizeField.append(size);gridField.append(grid);mobileDetails.append(sizeField,gridField);
 textHost.prepend(toolbar,mobileDetails);
 let h=0,s=0,v=1,previous="";
 function sync(){
  const m=read(),f=m.fields,t=m.tint,rgb=parseHex(t.hex)||[255,255,255];
  if(t.hex!==previous){const hsv=rgbToHSV(rgb);if(hsv[1]>0)h=hsv[0];s=hsv[1];v=hsv[2];previous=t.hex;}
  map.style.backgroundColor="hsl("+h+" 100% 50%)";map.querySelector(".canvas-color-marker").style.cssText="left:"+(100*s)+"%;top:"+(100*(1-v))+"%";
  hue.value=h;const values=[...rgb,t.alpha];
  tintEnabled.setAttribute("aria-checked",String(t.enabled));tintEnabled.title=t.enabled?"Turn tint off":"Turn tint on";bottomSwatch.firstElementChild.style.background=t.dual?"linear-gradient("+((t.angle+90)%360)+"deg,"+t.hex+","+t.second+")":t.hex;bottomSwatch.setAttribute("aria-pressed",String(t.enabled));bottomPicker.value=hex(rgb);
  channels.forEach(({number,slider},i)=>{if(document.activeElement!==number)number.value=values[i];slider.value=values[i];});
  if(document.activeElement!==hexField)hexField.value=hex(rgb);
  family.value=f.font;
  if(document.activeElement!==size)size.value=f.size;
  gridButtons.forEach((b,i)=>b.setAttribute("aria-pressed",String(GRID_COUNTS[i]===Number(f.grid))));
  formatButtons.forEach((b,i)=>b.setAttribute("aria-pressed",String(Boolean(f[["bold","italic","underline"][i]]))));
  scale.input.value=f.scale;if(document.activeElement!==scale.editor)scale.editor.value=Number(f.scale).toFixed(2);
  const wi=FONT_WEIGHTS.indexOf(Number(f.weight));weight.input.value=wi<0?6:wi;weight.editor.value=String(f.weight);tintPopover.refresh();
 }
 function color(rgb){previous=hex(rgb);write("tint","hex",previous);if(!read().tint.enabled){write("tint","enabled",true);if(read().tint.alpha===0)write("tint","alpha",1);}sync();}
 function rgbColor(rgb){const next=rgbToHSV(rgb);if(next[1]>0)h=next[0];s=next[1];v=next[2];color(rgb);}
 function moveMap(e){const r=map.getBoundingClientRect();s=clamp((e.clientX-r.left)/r.width,0,1);v=1-clamp((e.clientY-r.top)/r.height,0,1);color(hsvToRGB(h,s,v));}
 map.addEventListener("pointerdown",e=>{if(!e.isPrimary||e.button!==0)return;e.preventDefault();map.setPointerCapture(e.pointerId);moveMap(e);});map.addEventListener("pointermove",e=>{if(map.hasPointerCapture(e.pointerId))moveMap(e);});
 hue.oninput=()=>{h=Number(hue.value);color(hsvToRGB(h,s,v));};
 channels.forEach(({number,slider},i)=>{
  const change=x=>{if(x===""||!Number.isFinite(Number(x)))return;if(i===3){const a=clamp(x,0,1);write("tint","enabled",true);write("tint","alpha",a);sync();}else{const rgb=parseHex(read().tint.hex)||[255,255,255];rgb[i]=Math.round(clamp(x,0,255));rgbColor(rgb);}};
  slider.oninput=()=>change(slider.value);number.oninput=()=>change(number.value);number.onblur=()=>{number.value=i===3?read().tint.alpha:(parseHex(read().tint.hex)||[255,255,255])[i];sync();};
 });
 bottomPicker.oninput=()=>{const rgb=parseHex(bottomPicker.value);if(rgb)rgbColor(rgb);};
 hexField.oninput=()=>{const rgb=/^#?[a-f0-9]{6}$/i.test(hexField.value)?parseHex(hexField.value):null;if(rgb)rgbColor(rgb);};
 hexField.onblur=()=>{const rgb=parseHex(hexField.value);if(rgb)rgbColor(rgb);hexField.value=read().tint.hex;};
 hexField.onkeydown=e=>{if(e.key==="Enter")hexField.blur();};
 dropper.disabled=!("EyeDropper" in window);dropper.onclick=async()=>{try{const {sRGBHex}=await new EyeDropper().open();const rgb=parseHex(sRGBHex);if(rgb)rgbColor(rgb);}catch(e){if(e.name!=="AbortError")status.textContent="Color sampling unavailable";}};
 copy.onclick=async()=>{const t=read().tint;try{await navigator.clipboard.writeText(t.hex+(t.enabled&&t.alpha<1?Math.round(t.alpha*255).toString(16).padStart(2,"0"):""));status.textContent="Copied";}catch{hexField.select();status.textContent="Select and copy the hex value";}};

 reset.onclick=()=>{write("tint","hex","#ffffff");write("tint","alpha",1);write("tint","enabled",false);write("tint","dual",false);write("tint","second","#61758c");write("tint","angle",0);write("tint","strength",1);write("tint","depth",.5);sync();status.textContent="Tint reset";};
 family.onchange=()=>{write("fields","font",family.value);sync();};
 size.oninput=size.onchange=()=>{if(size.value!==""&&Number.isFinite(size.valueAsNumber))write("fields","size",clamp(size.valueAsNumber,8,240));};size.onblur=()=>{size.value=read().fields.size;};
 scale.input.oninput=()=>{write("fields","scale",Number(scale.input.value));sync();};
 scale.editor.onchange=()=>{if(scale.editor.value!==""&&Number.isFinite(scale.editor.valueAsNumber))write("fields","scale",clamp(scale.editor.valueAsNumber,.25,3));scale.editor.value=Number(read().fields.scale).toFixed(2);sync();};
 weight.input.oninput=()=>{write("fields","weight",String(FONT_WEIGHTS[Number(weight.input.value)]));sync();};
 weight.editor.onchange=()=>{if(FONT_WEIGHTS.includes(Number(weight.editor.value)))write("fields","weight",weight.editor.value);sync();};
 sync();sync.dispose=()=>{lifetime.abort();tintPopover.dispose();};return sync;
}

// Device class, not window width: a narrow desktop still has a popup window.
export function inspectorPresentation({userAgent="",platform="",maxTouchPoints=0,mobile=false,coarse=false}={}){
 const touchDevice=mobile||/Android|iPhone|iPad|iPod|Mobile/i.test(userAgent)||(platform==="MacIntel"&&maxTouchPoints>1)||coarse;
 return touchDevice?{icon:"expand",label:"Expand inspector"}:{icon:"popout",label:"Pop out inspector"};
}
