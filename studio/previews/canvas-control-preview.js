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
export function normalizeControlSettings(settings){return {scheme:settings?.scheme==="light"?"light":"dark",windowActive:settings?.windowActive!==false};}
export function controlSettingsFromGlass(glass){return normalizeControlSettings({scheme:glass?.scheme,windowActive:glass?.active});}
export function controlConfig(id,stageWidth=240,settings){
 const c=CONTROL_CHOICES.find(c=>c.id===normalizeControl(id)),config={kind:c.kind,ariaLabel:c.label,scheme:normalizeControlSettings(settings).scheme,layout:{windowActive:normalizeControlSettings(settings).windowActive},style:c.style??"regular",controlSize:"regular"};
 if(c.kind==="button")config.label="Button";
 if(c.kind.includes("segmented"))Object.assign(config,{items:["One","Two","Three"],selected:0});
 if(c.kind==="glass-segmented"){const width=Math.max(120,Math.min(300,Math.floor(stageWidth-24)));Object.assign(config,{segmentLensProfile:"uikit-motion-preview",size:[width,48]});}
 if(c.kind==="slider")Object.assign(config,{sliderWidth:Math.max(100,Math.min(240,Math.floor(stageWidth-24))),value:.5});
 if(c.kind.includes("toggle"))config.value=true;
 if(c.kind==="dropdown")Object.assign(config,{items:["First","Second","Third"],selected:0});
 if(c.kind==="command-menu")Object.assign(config,{label:"Actions",items:["Copy","Duplicate","Delete"]});
 return config;
}
// Map the original authored source pixel centers onto the same viewport
// rectangle; no screenshot or downscaled intermediate backdrop.
export function sourceGeometry(width,height,viewportWidth,viewportHeight,fit,left=0,top=0){
 const scale=Math.max(viewportWidth/width,viewportHeight/height);
 const sx=fit==="cover"?scale:viewportWidth/width,sy=fit==="cover"?scale:viewportHeight/height;
 return {origin:fit==="cover"?[left+(viewportWidth-width*sx)/2+sx/2,top+(viewportHeight-height*sy)/2+sy/2]:[left+sx/2,top+sy/2],step:[sx,sy]};
}
// The currently published LP26 shell source admission is stricter than
// ContinuousScene. Report unsupported originals before a giant allocation;
// never silently downsample the user's source or substitute a different one.
export function controlSourceSupported(width,height){
 return Number.isSafeInteger(width)&&Number.isSafeInteger(height)&&width>0&&height>0&&width<=4096&&height<=4096&&width*height<=12_582_912;
}
export function decodeControlBackdrop(bytes,decode,veil=null,requireOpaque=false){
 const tables=[0,1,2].map(k=>Array.from({length:256},(_,i)=>decode(veil?(i/255)*(1-veil.opacity)+(veil.rgb[k]/255)*veil.opacity:i/255)));
 const rgba=new Float64Array(bytes.length);
 for(let i=0;i<bytes.length;i+=4){if(requireOpaque&&bytes[i+3]!==255)throw RangeError("Controls requires an opaque authored backdrop");rgba[i]=tables[0][bytes[i]];rgba[i+1]=tables[1][bytes[i+1]];rgba[i+2]=tables[2][bytes[i+2]];rgba[i+3]=bytes[i+3]/255;}
 return rgba;
}
export function mountControlPreview({surface,source,signal}){
 const host=document.createElement("div");host.id="canvas-native-control-preview";host.hidden=true;
 host.setAttribute("aria-label","Native liquid glass control preview");host.dataset.studioTooltipDisabled="";
 const notice=document.createElement("div");notice.className="canvas-control-preview-notice";notice.hidden=true;notice.setAttribute("role","status");
 const content=document.createElement("div");content.className="canvas-control-preview-content";
 host.append(content,notice);document.body.append(host);
 let selected=null,settings=normalizeControlSettings(),ui=null,mounted=null,scene=null,pixelKey=null,pixelStorage=null,sceneKey=null,frame=0,generation=0,loading=null,disposed=false,configured=null,committedKey=null;
 const loadAPI=()=>loading??=import("./studio-notification.mjs");
 const sourceKey=src=>src?.ready?JSON.stringify([src.revision,src.url,src.fit,src.rect,src.veil,src.viewport]):null;
 function pending(){host.dataset.status="loading";content.style.visibility="hidden";content.inert=true;notice.hidden=true;}
 function report(error){
  host.dataset.status=error.name==="UnsupportedControlBackdrop"?"unsupported":"error";host.dataset.error=String(error);content.style.visibility="hidden";content.inert=true;
  notice.textContent=String(error.message??error);notice.hidden=false;if(error.name!=="UnsupportedControlBackdrop")console.error("LP26 control preview",error);
 }
 function clear(){mounted?.dispose();mounted=null;ui?.dispose();ui=null;scene=null;sceneKey=null;pixelKey=null;pixelStorage=null;configured=null;committedKey=null;content.replaceChildren();}
 function position(){
  const r=surface.getBoundingClientRect();host.style.left=(r.left+r.width/2)+"px";host.style.top=(r.top+r.height/2)+"px";return r;
 }
 async function render(){
  if(disposed||!selected)return;
  const id=selected,token=++generation,r=position(),src=source(),key=sourceKey(src),stateKey=JSON.stringify(settings);
  const current=()=>!disposed&&token===generation&&selected===id&&sourceKey(source())===key&&JSON.stringify(settings)===stateKey;
  if(src?.error){report(Error(src.error));return;}
  if(!key||!(r.width>0&&r.height>0)){pending();return;}
  if(key!==committedKey)pending();
  try{
   const api=await loadAPI();if(!current())return;
   const nextPixelKey=JSON.stringify([src.url,src.veil]);
   if(pixelKey!==nextPixelKey||pixelStorage!==src.pixels||!scene){
    // The compositor owns the sole original-size RGBA8 decode and
    // publishes these exact immutable operands after GPU completion.
    const {width,height,bytes}=src.pixels??{};
    if(!Number.isSafeInteger(width)||!Number.isSafeInteger(height)||!(bytes instanceof Uint8ClampedArray)||bytes.length!==width*height*4)throw Error("Committed original backdrop bytes unavailable");
    if(!controlSourceSupported(width,height)){
     const error=Error("This full-resolution wallpaper exceeds the installed LP26 source budget ("+width+" × "+height+"). Choose another backdrop for Controls; the original wallpaper remains unchanged.");
     error.name="UnsupportedControlBackdrop";throw error;
    }
    const rgba=decodeControlBackdrop(bytes,api.decodeSRGB,src.veil,true);
    const [left,top,w,h]=src.rect;
    scene=new api.ContinuousScene(width,height,rgba,sourceGeometry(width,height,w,h,src.fit,left,top));
    // Do not retain a second decoded binary64 array outside the immutable
    // package scene. Only the one shared RGBA8 source remains in the host.
    pixelKey=nextPixelKey;pixelStorage=src.pixels;sceneKey=key;
    if(ui)ui.setScene(scene);
   }else if(sceneKey!==key){
    const [left,top,w,h]=src.rect,g=sourceGeometry(scene.width,scene.height,w,h,src.fit,left,top);
    if(scene.step[0]===g.step[0]&&scene.step[1]===g.step[1]){if(scene.origin[0]!==g.origin[0]||scene.origin[1]!==g.origin[1])scene=scene.withOrigin(g.origin);}
    else scene=new api.ContinuousScene(scene.width,scene.height,scene.rgba,g);
    sceneKey=key;if(ui)ui.setScene(scene);
   }
   if(!current())return;
   if(!ui)ui=api.createLP26UI({scene,scheme:settings.scheme,backend:"auto"});
   const config=controlConfig(id,r.width,settings);
   if(host.dataset.mountedChoice!==id||!mounted){
    mounted?.dispose();content.replaceChildren();pending();delete host.dataset.error;delete host.dataset.value;host.dataset.actions="0";
    mounted=ui.control(content,{...config,onChange:v=>{host.dataset.value=String(v);},onAction:()=>{host.dataset.actions=String(Number(host.dataset.actions||0)+1);},onError:e=>{if(selected===id&&!disposed&&host.dataset.mountedChoice===id)report(e);}});
    host.dataset.mountedChoice=id;configured=config;
   }else{
    const patch={};
    if(config.scheme!==configured.scheme)patch.scheme=config.scheme;
    if(config.layout.windowActive!==configured.layout.windowActive)patch.layout=config.layout;
    if(config.kind==="slider"&&config.sliderWidth!==configured.sliderWidth)patch.sliderWidth=config.sliderWidth;
    if(config.segmentLensProfile&&config.size[0]!==configured.size[0])patch.size=config.size;
    if(Object.keys(patch).length){pending();mounted.update(patch);configured=config;}
   }
   const view=mounted;await view.whenIdle();
   if(current()&&mounted===view){
    committedKey=key;host.dataset.status="ready";host.dataset.sourceRevision=String(src.revision);host.dataset.sourceSize=scene.width+"x"+scene.height;host.dataset.sourceGeometry=JSON.stringify({origin:scene.origin,step:scene.step});
    host.dataset.scheme=settings.scheme;host.dataset.windowActive=String(settings.windowActive);
    delete host.dataset.error;notice.hidden=true;content.style.visibility="visible";content.inert=false;
   }
  }catch(error){if(current())report(error);}
 }
 function refresh(){
  if(!selected||disposed)return;position();
  // Invalidate the old visible optical result as soon as the source
  // producer marks a new generation pending, not after image decoding.
  if(sourceKey(source())!==committedKey)pending();
  if(!frame)frame=requestAnimationFrame(()=>{frame=0;void render();});
 }
 function select(id,nextSettings=settings){
  const next=id==null?null:normalizeControl(id),normalized=normalizeControlSettings(nextSettings);
  const changed=JSON.stringify(settings)!==JSON.stringify(normalized);settings=normalized;
  if(next===selected){if(changed){generation++;pending();}refresh();return;}
  selected=next;generation++;if(frame){cancelAnimationFrame(frame);frame=0;}
  if(!next){host.hidden=true;delete host.dataset.mountedChoice;delete host.dataset.status;delete host.dataset.error;clear();return;}
  mounted?.dispose();mounted=null;content.replaceChildren();delete host.dataset.mountedChoice;pending();host.hidden=false;refresh();
 }
 if(new URLSearchParams(location.search).get("canvas-control-proof")==="1"){
  Object.defineProperty(host,"__controlProof",{value:async({compare=false,sourceProbe=false}={})=>{
   const view=mounted,original=scene,receipt=source(),id=selected;
   if(!view||!original||host.dataset.status!=="ready")throw Error("No committed control proof");
   const api=await loadAPI(),plan=await view.whenIdle(),state=view.state,l=view.layout,box=view.element.getBoundingClientRect();
   if(view!==mounted||original!==scene||id!==selected||sourceKey(source())!==committedKey)throw Error("Control changed during proof");
   const thumb=l.regions.thumb;
   const result={id,scheme:state.scheme,windowActive:l.windowActive,phase:state.phase,value:state.value,pressed:state.pressed,tracking:state.tracking,
    thumb:thumb?[box.left+thumb[0]+thumb[2]/2,box.top+thumb[1]+thumb[3]/2]:null,
    rect:[box.left,box.top,box.width,box.height],sourceRevision:receipt.revision,sourceSize:[original.width,original.height],sourceOrigin:[...original.origin],sourceStep:[...original.step],pixelRatio:plan.pixelRatio,
    profiles:l.glass.map(g=>g.profile),pose:l.pose,segmentLensProfile:view.element.dataset.lp26Profile??null,selected:state.selected,lensPose:view.lensPose??null};
   if(sourceProbe){
    const audit=window.__dashboardWebGPU,lattice=audit.outputLattice,scale=audit.sourceLattice?.density??lattice.dpr;
    const w=lattice.sourceWidth,h=lattice.sourceHeight,top=audit.sceneTopCSS,cssHeight=audit.sceneCSSHeight;
    const points=[[0,0],[w-1,h-1],[Math.floor(w*.17),Math.floor(h*.19)],[Math.floor(w*.5),Math.floor(h*.5)],[Math.floor(w*.73),Math.floor(h*.61)],
     [Math.min(w-1,Math.floor(50*scale)-1),Math.min(h-1,Math.floor(50*scale)-1)],[Math.min(w-1,Math.floor(50*scale)),Math.min(h-1,Math.floor(50*scale))]];
    let maxDelta=0,channels=0;const samples=[];
    for(const [x,y] of points){
     const read=await window.__dashboardGpuControls.sourceRegionDigest("base",[(x+.25)/scale,top+(y+.25)/scale,.5/scale,.5/scale],"numeric");
     const color=original.box((x+.5)*innerWidth/w,top+(y+.5)*cssHeight/h);
     const expected=color.map((c,k)=>k===3?c:api.encodeSRGB(c));samples.push({x,y,expected,observed:read.values.slice(0,4)});for(let k=0;k<4;k++){maxDelta=Math.max(maxDelta,Math.abs(read.values[k]-expected[k]));channels++;}
    }
    result.sourceProbe={channels,maxDelta,sampling:receipt.sampling,samples,lattice,scale,top,cssHeight,rect:receipt.rect,origin:original.origin,step:original.step,validation:document.body.__studioCanvasBackdropError,build:audit.canvasControlSource,sceneBuilds:audit.sceneBuilds,sourceComposition:audit.sourceComposition,sceneNodes:[...document.querySelectorAll('[data-glass-paint="scene"]')].map(n=>({id:n.id,tag:n.localName,src:n.currentSrc?.slice(0,180),hidden:n.hidden}))};
   }
   if(!compare)return result;
   if(!["slider","toggle","glass-toggle"].includes(id))throw Error("Direct proof is scoped to slider and toggle controls");
   const opts={...configured.layout,rect:[box.left,box.top,l.rect[2],l.rect[3]],time:state.time};
   if(id==="slider"&&[12,14,16,20].includes(l.rect[3])&&l.rect[2]>=199&&l.rect[2]<=263.5&&Number.isInteger(2*l.rect[2])&&state.phase==="idle"&&!state.tracking&&state.motion==="none"&&l.pose.thumbProgress.every(v=>v===0)&&l.pose.thumbMaterial===0)
    opts.appKitGeometry={kind:"slider-rest",displayScale:2};
   const world=api.nativeControlLayout(state,opts),canvases=[...view.element.querySelectorAll("canvas")];
   if(canvases.length!==plan.tiles.length)throw Error("Proof tile count mismatch");
   let words=0,mismatches=0,maxDelta=0;
   for(let i=0;i<plan.tiles.length;i++){
    const v=plan.tiles[i].viewport,c=canvases[i],ref=document.createElement("canvas");ref.width=v.width;ref.height=v.height;
    const actual=c.getContext("2d").getImageData(0,0,c.width,c.height).data;
    const rgba=await api.renderNativeControlFrame(world,original,{...v,origin:[v.origin[0]+box.left,v.origin[1]+box.top]},{backend:"gpu"});
    const ctx=ref.getContext("2d");ctx.putImageData(new ImageData(api.presentationRGBA8(rgba,v.width,v.height),v.width,v.height),0,0);
    const expected=ctx.getImageData(0,0,v.width,v.height).data;
    if(expected.length!==actual.length)throw Error("Proof tile extent mismatch");
    for(let j=0;j<expected.length;j++){const d=Math.abs(expected[j]-actual[j]);if(d)mismatches++;maxDelta=Math.max(maxDelta,d);}words+=expected.length;
    ref.width=ref.height=0;
   }
   if(view!==mounted||original!==scene||state!==view.state||sourceKey(source())!==committedKey)throw Error("Control changed during direct render");
   return {...result,words,mismatches,maxDelta};
  }});
 }
 window.addEventListener("resize",refresh,{signal});window.visualViewport?.addEventListener("resize",refresh,{signal});
 window.addEventListener("dofinances:canvas-backdrop-committed",refresh,{signal});
 return {select,refresh,dispose(){disposed=true;generation++;if(frame)cancelAnimationFrame(frame);clear();host.remove();}};
}
