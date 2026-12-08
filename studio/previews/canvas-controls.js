// Canvas-only compact specimen controls. The material editor owns persistence.
export const FONT_FAMILIES=Object.freeze(["system-ui","-apple-system","Helvetica Neue","Arial","Avenir Next","SF Pro Display","SF Pro Text","Georgia","Times New Roman","Menlo","Monaco","Courier New","serif","sans-serif","monospace"]);
export const GRID_COUNTS=Object.freeze([1,3,5,8]);
export const FONT_WEIGHTS=Object.freeze([100,200,300,400,500,600,700,800,900,950]);
const clamp=(v,min,max)=>Math.max(min,Math.min(max,Number(v)));
const el=(tag,props={},...children)=>{const e=Object.assign(document.createElement(tag),props);e.append(...children);return e;};
const icons={panel:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M15 4v16"/>',drop:'<path d="M12 3c-3 5-7 8-7 12a7 7 0 0 0 14 0c0-4-4-7-7-12Z"/>',sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M19 5l-2 2M7 17l-2 2"/>',lens:'<circle cx="12" cy="12" r="9"/><path d="m8 4 4 8m8-4-8 4m4 8-4-8m-8 4 8-4"/>',graph:'<path d="M3 4v17h18M5 16l5-5 4 3 6-8"/>',image:'<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="9" cy="9" r="2"/><path d="m3 17 5-5 4 4 4-6 5 7"/>',expand:'<path d="M14 3h7v7M21 3l-7 7M10 21H3v-7m0 7 7-7"/>',x:'<path d="m6 6 12 12M18 6 6 18"/>',font:'<path d="M4 19 11 5l7 14M7 14h8M18 9h3m-1.5 0v10"/>',copy:'<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>',pipette:'<path d="m14 5 5 5M4 20l2-5L17 4a2 2 0 0 1 3 3L9 18l-5 2Z"/>',reset:'<path d="M3 11a9 9 0 1 1 2 7M3 4v7h7"/>',bold:'<path d="M6 4h8a4 4 0 0 1 0 8H6zm0 8h9a4 4 0 0 1 0 8H6z"/>',italic:'<path d="M11 4h8M5 20h8M15 4 9 20"/>',underline:'<path d="M5 4v9a7 7 0 0 0 14 0V4M4 21h16"/>'};
export const iconButton=(name,label)=>{const b=el("button",{type:"button",title:label,ariaLabel:label});b.innerHTML='<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+icons[name]+'</svg>';return b;};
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
export function mountCanvasControls({read,write,save,textHost,tintHost,openTint}){
 const panel=el("section",{id:"canvas-theme-panel",className:"canvas-control-panel",ariaLabel:"Theme color control"});
 const tintEnabled=el("button",{type:"button",ariaLabel:"Enable tint"});
 const header=el("div",{className:"canvas-theme-header"},el("strong",{textContent:"Tint color"}),tintEnabled);
 tintEnabled.onclick=()=>{write("tint","enabled",!read().tint.enabled);sync();};
 const body=el("div",{className:"canvas-theme-body"}),family=el("select",{ariaLabel:"Font family"});for(const font of FONT_FAMILIES)family.append(el("option",{value:font,textContent:font}));
 textHost.append(el("label",{className:"canvas-inspector-field"},el("span",{textContent:"Font family"}),family));
 const map=el("div",{id:"canvas-color-map",role:"presentation"},el("div",{className:"canvas-color-white"}),el("div",{className:"canvas-color-black"}),el("span",{className:"canvas-color-marker"}));
 const hue=el("input",{type:"range",min:"0",max:"360",step:"1",ariaLabel:"Hue",id:"canvas-color-hue"});
 body.append(map,hue);
 const channels=["R","G","B","A"].map((c,i)=>{
  const props={min:"0",max:i===3?"1":"255",step:i===3?".01":"1"};
  const number=el("input",{type:"number",...props,ariaLabel:c+" value"}),slider=el("input",{type:"range",...props,ariaLabel:c+" slider"});
  body.append(el("div",{className:"canvas-color-row"},el("span",{textContent:c}),number,slider));return {number,slider};
 });
 const dropper=iconButton("pipette","Sample color"),copy=iconButton("copy","Copy hex color"),hexField=el("input",{type:"text",ariaLabel:"Hexadecimal color",maxLength:7,spellcheck:false,autocomplete:"off"});
 const tintPicker=el("input",{type:"color",ariaLabel:"Choose tint color"});
 body.append(el("div",{className:"canvas-hex-row"},el("span",{textContent:"Hex"}),tintPicker,hexField,dropper,copy));
 const saveButton=el("button",{type:"button",textContent:"Save"}),reset=iconButton("reset","Reset tint");
 body.append(el("div",{className:"canvas-color-actions"},saveButton,reset));
 const status=el("span",{role:"status",className:"canvas-color-status"});body.append(status);
 panel.append(header,body);
 const toolbar=el("section",{id:"canvas-text-panel",className:"canvas-control-panel",ariaLabel:"Canvas text controls"});
 const fontWrap=el("div",{className:"canvas-font-wrap"}),fontButton=iconButton("font","Choose font family"),fontMenu=el("div",{className:"canvas-font-menu",hidden:true,role:"group",ariaLabel:"Font families"});
 fontButton.setAttribute("aria-expanded","false");fontButton.setAttribute("aria-controls","canvas-font-menu");fontMenu.id="canvas-font-menu";
 const fontOptions=FONT_FAMILIES.map(font=>{const b=el("button",{type:"button",textContent:font});b.onclick=()=>{write("fields","font",font);setMenu(false);fontButton.focus();sync();};fontMenu.append(b);return b;});
 function setMenu(open){fontMenu.hidden=!open;fontButton.setAttribute("aria-expanded",String(open));if(open)fontMenu.querySelector('[aria-pressed="true"]')?.focus();}
 fontButton.onclick=()=>setMenu(fontMenu.hidden);fontWrap.append(fontButton,fontMenu);
 document.addEventListener("pointerdown",e=>{if(!fontWrap.contains(e.target))setMenu(false);});
 fontWrap.addEventListener("keydown",e=>{if(e.key==="Escape"){setMenu(false);fontButton.focus();}});
 const size=el("input",{type:"number",min:"8",max:"240",step:"1",ariaLabel:"Font size (px)"});size.dataset.materialKey="size";
 const text=el("input",{type:"text",ariaLabel:"Text",placeholder:"Enter text",maxLength:160});
 const grid=el("div",{className:"canvas-grid-segments",role:"group",ariaLabel:"Specimen grid"});
 const gridButtons=GRID_COUNTS.map(n=>{const b=el("button",{type:"button",textContent:n===1?"1":n+"×"+n});b.dataset.grid=String(n);b.onclick=()=>{write("fields","grid",n);sync();};grid.append(b);return b;});
 toolbar.append(fontWrap,size,text,grid);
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
 const swatch=el("button",{type:"button",ariaLabel:"Tint and color",title:"Tint and color",className:"canvas-tint-swatch"},el("span"));
 swatch.onclick=openTint;
 // Keep the live inputs and their handlers; only change their layout ownership.
 toolbar.prepend(swatch);toolbar.append(styles);
 tintHost.prepend(panel);textHost.append(vertical);
 const mobileDetails=el("div",{className:"canvas-mobile-details"}),sizeField=el("label",{className:"canvas-inspector-field"},el("span",{textContent:"Font size (px)"})),gridField=el("div",{className:"canvas-inspector-field"},el("span",{textContent:"Grid"}));
 mobileDetails.append(sizeField,gridField);textHost.prepend(mobileDetails);
 const narrow=matchMedia("(max-width:840px), (max-height:450px)");
 function placeQuickControls(){
  if(narrow.matches){sizeField.append(size);gridField.append(grid);mobileDetails.hidden=false;}
  else{toolbar.insertBefore(size,text);toolbar.insertBefore(grid,styles);mobileDetails.hidden=true;}
  window.dispatchEvent(new Event("dofinances:canvas-panel-moved"));
 }
 narrow.addEventListener("change",placeQuickControls);
 document.body.append(toolbar);placeQuickControls();
 let h=0,s=0,v=1,previous="";
 function sync(){
  const m=read(),f=m.fields,t=m.tint,rgb=parseHex(t.hex)||[255,255,255];
  if(t.hex!==previous){const hsv=rgbToHSV(rgb);if(hsv[1]>0)h=hsv[0];s=hsv[1];v=hsv[2];previous=t.hex;}
  map.style.backgroundColor="hsl("+h+" 100% 50%)";map.querySelector(".canvas-color-marker").style.cssText="left:"+(100*s)+"%;top:"+(100*(1-v))+"%";
  hue.value=h;const values=[...rgb,t.alpha];
  tintEnabled.textContent=t.enabled?"On":"Off";tintEnabled.setAttribute("aria-label",t.enabled?"Disable tint":"Enable tint");tintEnabled.setAttribute("aria-pressed",String(t.enabled));swatch.firstElementChild.style.background=t.hex;swatch.setAttribute("aria-pressed",String(t.enabled));
  channels.forEach(({number,slider},i)=>{if(document.activeElement!==number)number.value=values[i];slider.value=values[i];});
  if(document.activeElement!==hexField)hexField.value=hex(rgb);tintPicker.value=hex(rgb);
  family.value=f.font;fontOptions.forEach((b,i)=>b.setAttribute("aria-pressed",String(FONT_FAMILIES[i]===f.font)));
  fontButton.title="Font family: "+f.font;
  if(document.activeElement!==size)size.value=f.size;if(document.activeElement!==text)text.value=f.text;
  gridButtons.forEach((b,i)=>b.setAttribute("aria-pressed",String(GRID_COUNTS[i]===Number(f.grid))));
  formatButtons.forEach((b,i)=>b.setAttribute("aria-pressed",String(Boolean(f[["bold","italic","underline"][i]]))));
  scale.input.value=f.scale;if(document.activeElement!==scale.editor)scale.editor.value=Number(f.scale).toFixed(2);
  const wi=FONT_WEIGHTS.indexOf(Number(f.weight));weight.input.value=wi<0?6:wi;weight.editor.value=String(f.weight);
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
 tintPicker.oninput=()=>{const rgb=parseHex(tintPicker.value);if(rgb)rgbColor(rgb);};
 hexField.oninput=()=>{const rgb=/^#?[a-f0-9]{6}$/i.test(hexField.value)?parseHex(hexField.value):null;if(rgb)rgbColor(rgb);};
 hexField.onblur=()=>{const rgb=parseHex(hexField.value);if(rgb)rgbColor(rgb);hexField.value=read().tint.hex;};
 hexField.onkeydown=e=>{if(e.key==="Enter")hexField.blur();};
 dropper.disabled=!("EyeDropper" in window);dropper.onclick=async()=>{try{const {sRGBHex}=await new EyeDropper().open();const rgb=parseHex(sRGBHex);if(rgb)rgbColor(rgb);}catch(e){if(e.name!=="AbortError")status.textContent="Color sampling unavailable";}};
 copy.onclick=async()=>{const t=read().tint;try{await navigator.clipboard.writeText(t.hex+(t.enabled&&t.alpha<1?Math.round(t.alpha*255).toString(16).padStart(2,"0"):""));status.textContent="Copied";}catch{hexField.select();status.textContent="Select and copy the hex value";}};
 saveButton.onclick=()=>{save();status.textContent="Saved";};
 reset.onclick=()=>{write("tint","hex","#ffffff");write("tint","alpha",1);write("tint","enabled",false);sync();status.textContent="Tint reset";};
 family.onchange=()=>{write("fields","font",family.value);sync();};
 size.oninput=size.onchange=()=>{if(size.value!==""&&Number.isFinite(size.valueAsNumber))write("fields","size",clamp(size.valueAsNumber,8,240));};size.onblur=()=>{size.value=read().fields.size;};
 text.oninput=()=>write("fields","text",text.value);
 scale.input.oninput=()=>{write("fields","scale",Number(scale.input.value));sync();};
 scale.editor.onchange=()=>{if(scale.editor.value!==""&&Number.isFinite(scale.editor.valueAsNumber))write("fields","scale",clamp(scale.editor.valueAsNumber,.25,3));scale.editor.value=Number(read().fields.scale).toFixed(2);sync();};
 weight.input.oninput=()=>{write("fields","weight",String(FONT_WEIGHTS[Number(weight.input.value)]));sync();};
 weight.editor.onchange=()=>{if(FONT_WEIGHTS.includes(Number(weight.editor.value)))write("fields","weight",weight.editor.value);sync();};
 sync();return sync;
}
