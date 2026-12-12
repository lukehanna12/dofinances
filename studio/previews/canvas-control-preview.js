// Native controls own their state, geometry, interaction and optical rendering.
// This adapter owns only the Canvas host, authored backdrop and selection.
export const CONTROL_CHOICES=Object.freeze([
 {id:"button",label:"Button",kind:"button",style:"regular",icon:'<rect x="3" y="7" width="18" height="10" rx="5"/><path d="M9 12h6"/>'},
 {id:"clear-button",label:"Clear button",kind:"button",style:"clear",icon:'<rect x="3" y="7" width="18" height="10" rx="5"/><path d="m8 15 6-6"/>'},
 {id:"prominent-button",label:"Prominent",kind:"button",style:"prominent",icon:'<rect x="3" y="7" width="18" height="10" rx="5" fill="currentColor" fill-opacity=".35"/><path d="M9 12h6"/>'},
 {id:"segmented",label:"Segmented",kind:"segmented",icon:'<rect x="2" y="7" width="20" height="10" rx="3"/><path d="M8.5 7v10m7-10v10"/><rect x="3.5" y="8.5" width="4" height="7" rx="1" fill="currentColor" stroke="none"/>'},
 {id:"glass-segmented",label:"Glass segments",kind:"glass-segmented",icon:'<rect x="2" y="7" width="20" height="10" rx="5"/><rect x="4" y="9" width="7" height="6" rx="3" fill="currentColor" fill-opacity=".3"/><path d="M16 10v4"/>'},
 {id:"toolbar-segmented",label:"Toolbar",kind:"toolbar-segmented",icon:'<rect x="2" y="5" width="20" height="14" rx="7"/><rect x="4.5" y="7.5" width="6" height="9" rx="3"/><path d="M13 10h2m3 0h2m-7 4h2m3 0h2"/>'},
 {id:"slider",label:"Slider",kind:"slider",icon:'<path d="M3 12h8m4 0h6"/><rect x="10" y="8" width="6" height="8" rx="3" fill="currentColor" fill-opacity=".3"/>'},
 {id:"dropdown",label:"Dropdown",kind:"dropdown",icon:'<rect x="3" y="6" width="18" height="12" rx="4"/><path d="M6 12h6m3-2 2-2 2 2m-4 4 2 2 2-2"/>'},
 {id:"toggle",label:"Toggle",kind:"toggle",icon:'<rect x="2" y="7" width="20" height="10" rx="5"/><circle cx="16.5" cy="12" r="3.2" fill="currentColor" fill-opacity=".35"/>'},
 {id:"glass-toggle",label:"Glass toggle",kind:"glass-toggle",icon:'<rect x="1.5" y="6" width="21" height="12" rx="6"/><rect x="3.5" y="8" width="17" height="8" rx="4"/><circle cx="15.5" cy="12" r="3.8"/>'},
 {id:"command-menu",label:"Command menu",kind:"command-menu",icon:'<rect x="3" y="3" width="18" height="7" rx="3"/><path d="m15 5 2 2 2-2M6 13h12M6 17h8M6 21h10"/>'}
].map(Object.freeze));
// Inspector grouping is independent of the package's concrete control IDs.
export const CONTROL_CATEGORIES=Object.freeze([
 {id:"button",label:"Button",variants:[["button","Regular"],["clear-button","Clear"],["prominent-button","Prominent"]]},
 {id:"segmented",label:"Segmented",variants:[["segmented","Standard"],["glass-segmented","Glass"],["toolbar-segmented","Toolbar"]]},
 {id:"slider",label:"Slider",variants:[["slider","Slider"]]},
 {id:"dropdown",label:"Dropdown",variants:[["dropdown","Dropdown"]]},
 {id:"toggle",label:"Toggle",variants:[["toggle","Standard"],["glass-toggle","Glass"]]},
 {id:"command-menu",label:"Command menu",variants:[["command-menu","Command menu"]]}
].map(c=>Object.freeze({...c,icon:CONTROL_CHOICES.find(v=>v.id===c.id).icon,variants:Object.freeze(c.variants.map(Object.freeze))})));
export function normalizeControl(id){return CONTROL_CHOICES.some(c=>c.id===id)?id:"button";}
export function controlCategory(id){const normalized=normalizeControl(id);return CONTROL_CATEGORIES.find(c=>c.variants.some(([v])=>v===normalized));}
export function selectControlCategory(current,id){const c=CONTROL_CATEGORIES.find(c=>c.id===id);return c?controlCategory(current)===c?normalizeControl(current):c.variants[0][0]:normalizeControl(current);}
export function selectControlVariant(current,id){return controlCategory(current).variants.some(([v])=>v===id)?id:normalizeControl(current);}
export function controlConfig(id,stageWidth=240){
 const c=CONTROL_CHOICES.find(c=>c.id===normalizeControl(id)),config={kind:c.kind,ariaLabel:c.label,scheme:"dark",style:c.style??"regular",controlSize:"regular"};
 if(c.kind==="button")config.label="Button";
 if(c.kind.includes("segmented"))Object.assign(config,{items:["One","Two","Three"],selected:0});
 if(c.kind==="slider")Object.assign(config,{sliderWidth:Math.max(100,Math.min(240,Math.floor(stageWidth-24))),value:.5});
 if(c.kind.includes("toggle"))config.value=true;
 if(c.kind==="dropdown")Object.assign(config,{items:["First","Second","Third"],selected:0});
 if(c.kind==="command-menu")Object.assign(config,{label:"Actions",items:["Copy","Duplicate","Delete"]});
 return config;
}
// Map the original authored source pixel centers onto the same viewport
// rectangle; no screenshot or downscaled intermediate backdrop.
export function sourceGeometry(width,height,viewportWidth,viewportHeight,fit){
 const scale=Math.max(viewportWidth/width,viewportHeight/height);
 const sx=fit==="cover"?scale:viewportWidth/width,sy=fit==="cover"?scale:viewportHeight/height;
 return {origin:[(viewportWidth-width*sx)/2+sx/2,(viewportHeight-height*sy)/2+sy/2],step:[sx,sy]};
}
export function mountControlPreview({surface,source,signal}){
 const host=document.createElement("div");host.id="canvas-native-control-preview";host.hidden=true;
 host.setAttribute("aria-label","Native liquid glass control preview");
 // The stage specimens are interactive demonstrations, not inspector tools.
 // The shared delegated tooltip policy inherits this opt-out through the host.
 host.dataset.studioTooltipDisabled="";
 document.body.append(host);
 let selected=null,ui=null,mounted=null,scene=null,sourcePixels=null,sourceURL=null,sceneKey=null,frame=0,generation=0,loading=null,disposed=false;
 const loadAPI=()=>loading??=import("./studio-notification.mjs");
 function report(error){host.dataset.status="error";host.dataset.error=String(error);console.error("LP26 control preview",error);}
 function clear(){mounted?.dispose();mounted=null;ui?.dispose();ui=null;scene=null;sceneKey=null;sourcePixels=null;sourceURL=null;host.replaceChildren();}
 function position(){
  const r=surface.getBoundingClientRect();host.style.left=(r.left+r.width/2)+"px";host.style.top=(r.top+r.height/2)+"px";
  return r;
 }
 async function render(){
  if(disposed||!selected)return;
  const id=selected,token=++generation,r=position(),src=source();
  const current=()=>!disposed&&token===generation&&selected===id;
  if(!src?.url||!(r.width>0&&r.height>0))return;
  try{
   const api=await loadAPI();if(!current())return;
   if(sourceURL!==src.url||!sourcePixels){
    host.dataset.status="loading";
    const image=new Image();image.crossOrigin="anonymous";image.src=src.url;await image.decode();if(!current())return;
    const width=image.naturalWidth,height=image.naturalHeight,c=document.createElement("canvas");c.width=width;c.height=height;
    try{
     const ctx=c.getContext("2d",{willReadFrequently:true});if(!ctx)throw Error("Backdrop decode context unavailable");
     ctx.drawImage(image,0,0);
     const bytes=ctx.getImageData(0,0,width,height).data,table=Array.from({length:256},(_,i)=>api.decodeSRGB(i/255)),rgba=new Float64Array(bytes.length);
     for(let i=0;i<bytes.length;i+=4){rgba[i]=table[bytes[i]];rgba[i+1]=table[bytes[i+1]];rgba[i+2]=table[bytes[i+2]];rgba[i+3]=bytes[i+3]/255;}
     sourcePixels={width,height,rgba};sourceURL=src.url;sceneKey=null;
    }finally{c.width=c.height=0;}
   }
   if(!current())return;
   const key=JSON.stringify([src.url,src.fit,innerWidth,innerHeight]);
   if(key!==sceneKey){
    const {width,height,rgba}=sourcePixels;
    scene=new api.ContinuousScene(width,height,rgba,sourceGeometry(width,height,innerWidth,innerHeight,src.fit));sceneKey=key;
    if(ui)ui.setScene(scene);
   }
   if(!ui)ui=api.createLP26UI({scene,scheme:"dark",backend:"auto"});
   const config=controlConfig(id,r.width);
   if(host.dataset.mountedChoice!==id||!mounted){
    mounted?.dispose();host.replaceChildren();host.dataset.status="loading";delete host.dataset.error;delete host.dataset.value;host.dataset.actions="0";
    mounted=ui.control(host,{...config,onChange:v=>{host.dataset.value=String(v);},onAction:()=>{host.dataset.actions=String(Number(host.dataset.actions||0)+1);},onError:e=>{if(selected===id&&!disposed)report(e);}});
    host.dataset.mountedChoice=id;
   }else if(config.kind==="slider"&&mounted.layout.rect[2]!==config.sliderWidth)mounted.update({sliderWidth:config.sliderWidth});
   const view=mounted;await view.whenIdle();if(current()&&mounted===view){host.dataset.status="ready";delete host.dataset.error;}
  }catch(error){if(current())report(error);}
 }
 function refresh(){if(!selected||disposed)return;position();if(!frame)frame=requestAnimationFrame(()=>{frame=0;void render();});}
 function select(id){
  const next=id==null?null:normalizeControl(id);
  if(next===selected){refresh();return;}
  selected=next;generation++;if(frame){cancelAnimationFrame(frame);frame=0;}
  if(!next){host.hidden=true;delete host.dataset.mountedChoice;delete host.dataset.status;delete host.dataset.error;clear();return;}
  mounted?.dispose();mounted=null;host.replaceChildren();delete host.dataset.mountedChoice;host.dataset.status="loading";host.hidden=false;refresh();
 }
 window.addEventListener("resize",refresh,{signal});
 return {select,refresh,dispose(){disposed=true;generation++;if(frame)cancelAnimationFrame(frame);clear();host.remove();}};
}
