import {clockTextField} from "./dashboard-glass-text.js";
import {readGlassSource} from "./dashboard-glass-startup.js";
import {prepareTitleWord,portableTitleAlpha} from "./dashboard-glass-title-geometry.js";
import {HOME_CLOCK_WGSL,HOME_CLOCK_REFERENCE_SIZE,homeClockPlacement,homeClockSupported,clockReferenceSize} from "./dashboard-home-clock-vector.js";
import {prepareClockEntry} from "./dashboard-clock-geometry-pack.js";
// Production selection preserves the prior WebGPU path for unsupported
// devices and an explicit rollback URL. Research opt-in may exercise f32.
export function continuousRequested(search=globalThis.location?.search??"",nativeF16=true,limits=null,width=0,height=0){
 const mode=new URLSearchParams(search).get("glass-renderer");
 if(mode==="baseline")return false;
 if(mode==="continuous")return true;
 if(!nativeF16)return false;
 if(limits&&(limits.maxComputeInvocationsPerWorkgroup<160||
  limits.maxComputeWorkgroupSizeZ<5||limits.maxTextureArrayLayers<32||
  limits.maxTextureDimension2D<Math.max(256,width*2,height*2)))return false;
 return true;
}
export function preloadContinuousSources(base){
 return Promise.all([
  readGlassSource(base+"continuous-icon-vectors.json"),
  readGlassSource(base+"dashboard-glass-continuous.wgsl")
 ]);
}
// A title word can introduce new curves long after icon initialization.
export function createCurveBoundsCache(){
 const boxes=new WeakMap();
 return c=>{
  let box=boxes.get(c);
  if(!box){box=[Math.min(c[0],c[2],c[4],c[6]),Math.min(c[1],c[3],c[5],c[7]),Math.max(c[0],c[2],c[4],c[6]),Math.max(c[1],c[3],c[5],c[7])];boxes.set(c,box);}
  return box;
 };
}
export async function loadContinuousGlass(device,base,sources=preloadContinuousSources(base),onClockReady=null){
 const [asset,code]=await sources;
 if(asset.schema!=="dofinances-vector-controls-v1"||Object.keys(asset.assets).length!==16)throw Error("Invalid continuous icon catalog");
 const entries=Object.entries(asset.assets),n=entries.length,bytes=Uint8Array.from(atob(asset.curves),c=>c.charCodeAt(0));
 if(bytes.length!==asset.curveCount*48)throw Error("Invalid continuous curve buffer");
 const rows=Array.from({length:n},()=>Array(12).fill(0)),index=new Map(),view=new DataView(bytes.buffer);
 const all=Array.from({length:asset.curveCount},(_,i)=>Array.from({length:12},(_,j)=>view.getFloat32((i*12+j)*4,true)));
 // Curve controls never mutate. Reuse their exact bounding boxes during
 // every recursive partition and sort instead of recalculating each axis.
 const bounds=createCurveBoundsCache();
 // Build a hierarchy of vector bounding boxes, not a spatial raster.
 // Every leaf retains the original degree-elevated curve control points.
 function build(items){
  const id=rows.length;rows.push(null);
  const boxes=items.map(bounds),lo=[Math.min(...boxes.map(b=>b[0])),Math.min(...boxes.map(b=>b[1]))],hi=[Math.max(...boxes.map(b=>b[2])),Math.max(...boxes.map(b=>b[3]))];
  if(items.length<=4){const from=rows.length;rows.push(...items);rows[id]=[...lo,...hi,0,0,from,items.length,-2,0,0,0];}
  else{const a=hi[0]-lo[0]>=hi[1]-lo[1]?0:1;items.sort((x,y)=>{const b=bounds(x),c=bounds(y);return (b[a]+b[a+2])-(c[a]+c[a+2]);});const m=items.length>>1,l=build(items.slice(0,m)),r=build(items.slice(m));rows[id]=[...lo,...hi,l,r,0,0,-1,0,0,0];}
  return id;
 }
 entries.forEach(([name,v],i)=>{
  if(v.count<=0||v.start<0||v.start+v.count>asset.curveCount||v.scale<=0)throw Error("Invalid icon range");
  const root=build(all.slice(v.start,v.start+v.count));
  rows[i]=[...v.origin,v.scale,v.count,root,v.viewBox[2],v.viewBox[0],v.viewBox[1],v.viewBox[3],0,0,0];
  index.set(name,i+1);
 });
 const titleSlot=rows.length, titleReserve=4096,homeSlot=titleSlot+titleReserve;
 // Preserve the authored font and make the validated browser-local outline
 // the default title geometry whenever the continuous candidate is selected.
 const titleMode=new URLSearchParams(location.search).get("glass-title-vector")??"local-reuse";
 // Activate only on the measured Mac Chromium backend. Other browser and
 // diagnostic modes retain their existing allocations and rendering path.
 const homeReserve=titleMode==="local-reuse"&&navigator.platform.includes("Mac")&&navigator.userAgent.includes("Chrome/")&&new URLSearchParams(location.search).get("glass-home-clock")!=="legacy"?24576:0;
 const titleAsset=(titleMode==="local"||titleMode==="local-reuse")?{schema:"dofinances-local-projects-word-v1",reuse:titleMode==="local-reuse"}:titleMode==="1"||titleMode==="portable"?await fetch(base+(titleMode==="portable"?"continuous-portable-word.json":"continuous-title-outline.json")).then(r=>r.ok?r.json():null):null;
 function rasterTitle(text,style,width,height,dpr){if(titleMode!=="portable"||!titleAsset)return null;const r=portableTitleAlpha(titleAsset,text,style,width,height,dpr);if(!r||!r.filled)return null;return {pixels:clockTextField(r.alpha,width,height,dpr),filled:r.filled};}
 const data=Float32Array.from(rows.flat());
 const buffer=device.createBuffer({label:"Continuous authored vector controls",size:data.byteLength+(titleAsset?(titleReserve+homeReserve*(document.body.dataset.studioPreview==="landing-page"?6:5))*48:0),usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST});
 device.queue.writeBuffer(buffer,0,data);
 const capacity=32,keys=new Map(),uniforms=new Map(),channels=new Map();
 let titleUniform=null;
 try{
 // Allocate just the needed side, rounded to 32 physical samples, with
 // a bounded per-channel budget. Higher magnifications evaluate directly.
 const makeChannel=(name,side)=>{
  const texture=device.createTexture({label:name+" exact optical sample cache",size:[side,side,capacity],format:"rgba32float",usage:GPUTextureUsage.STORAGE_BINDING|GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_SRC|GPUTextureUsage.COPY_DST});
  return {side,texture,view:texture.createView({dimension:"2d-array"})};
 };
 channels.set("display",makeChannel("display",128));
 function fieldFor(channel){if(!channels.has(channel))channels.set(channel,makeChannel(channel,128));return channels.get(channel).view;}
 function ensureField(channel,size){
  const current=channels.get(channel);if(current&&current.side>=size)return current.view;
  if(!Number.isFinite(size)||size>256)throw RangeError("Optical sample cache extent budget");
  if(cacheBatch?.cmd)throw Error("Grow exact sample cache before recording dispatches");
  const next=makeChannel(channel,Math.max(128,Math.ceil(size/32)*32));
  if(current){const e=device.createCommandEncoder();e.copyTextureToTexture({texture:current.texture},{texture:next.texture},[current.side,current.side,capacity]);device.queue.submit([e.finish()]);current.texture.destroy();}
  channels.set(channel,next);return next.view;
 }
 const cacheModule=device.createShaderModule({code:"struct GlassSilhouette { rect:vec4<f32>, params:vec4<f32>, tint:vec4<f32>, coverageRect:vec4<f32>, coverageMeta:vec4<f32> };\n"+code+"\n@group(0) @binding(0) var<uniform> cacheIcon:GlassSilhouette;\n@group(0) @binding(1) var cacheOutput:texture_storage_2d_array<rgba32float,write>;\n@group(0) @binding(2) var cacheCoverage:texture_2d_array<f32>;\n@compute @workgroup_size(8,8)\nfn cacheMain(@builtin(global_invocation_id) id:vec3<u32>){\n if(any(id.xy>=vec2<u32>(cacheIcon.coverageMeta.yz))){return;}\n let pixel=vec2<i32>(id.xy);let layer=i32(cacheIcon.coverageMeta.x)-1;\n if(textureLoad(cacheCoverage,pixel,layer,0).r<=0.001){textureStore(cacheOutput,pixel,layer,vec4<f32>(0.0));return;}\n let local=cacheIcon.coverageRect.xy+(vec2<f32>(id.xy)+vec2<f32>(0.5))/cacheIcon.coverageRect.zw;\n let field=evaluateContinuousIconField(cacheIcon,local);\n textureStore(cacheOutput,pixel,layer,vec4<f32>(field,1.0));\n}\n"+"\n// Five independent distance solves share a pixel's stencil, not a\n// sampled field. Every invocation reaches the barrier; inactive lanes\n// perform no geometry. Cached and direct evaluation share arithmetic.\nvar<workgroup> stencil:array<f32,160>;\n@compute @workgroup_size(8,4,5)\nfn cacheParallel(@builtin(global_invocation_id) id:vec3<u32>,\n @builtin(local_invocation_id) lid:vec3<u32>){\n let pixel=vec2<i32>(id.xy);let layer=i32(cacheIcon.coverageMeta.x)-1;\n let valid=all(id.xy<vec2<u32>(cacheIcon.coverageMeta.yz));\n var covered=false;\n if(valid){covered=textureLoad(cacheCoverage,pixel,layer,0).r>0.001;}\n let n=(lid.y*8u+lid.x)*5u;\n let local=cacheIcon.coverageRect.xy+(vec2<f32>(id.xy)+vec2<f32>(0.5))/cacheIcon.coverageRect.zw;\n var value=0.0;\n if(covered){value=iconStencil(iconFieldQuery(cacheIcon,local),lid.z);}\n stencil[n+lid.z]=value;\n workgroupBarrier();\n if(lid.z==0u&&valid){\n  if(covered){\n   let q=iconFieldQuery(cacheIcon,local);\n   let f=assembleIconField(q,stencil[n],stencil[n+1u],stencil[n+2u],stencil[n+3u],stencil[n+4u]);\n   textureStore(cacheOutput,pixel,layer,vec4<f32>(f,1.0));\n  }else{textureStore(cacheOutput,pixel,layer,vec4<f32>(0.0));}\n }\n}\n"});
 const parallelCache=new URLSearchParams(location.search).get("glass-cache")!=="serial";
 const cachePipelineReady=device.createComputePipelineAsync({layout:"auto",compute:{module:cacheModule,entryPoint:parallelCache?"cacheParallel":"cacheMain"}});
 cachePipelineReady.catch(()=>{});
 let builds=0,hits=0,misses=0,titleBuilds=0,cacheSubmissions=0,cacheBatch=null,movingBypasses=0;
 const buildMotionCache=new URLSearchParams(location.search).get("glass-motion-cache")==="build";
 function beginCache(){if(cacheBatch)throw Error('Nested vector cache batch');cacheBatch={cmd:null,slots:new Set()};}
 function endCache(){const batch=cacheBatch;cacheBatch=null;if(batch?.cmd){device.queue.submit([batch.cmd.finish()]);cacheSubmissions++;}}
 let titlePipeline=null,titleGeometryKey=null,titleGeometry=null,titleGeometryBuilds=0,titlePipelineReady=Promise.resolve(null);
 if(titleAsset){
  const module=device.createShaderModule({code:"struct GlassSilhouette { rect:vec4<f32>, params:vec4<f32>, tint:vec4<f32>, coverageRect:vec4<f32>, coverageMeta:vec4<f32> };\n"+code+"\n@group(0) @binding(0) var<uniform> titleIcon:GlassSilhouette;\n@group(0) @binding(1) var titleOut:texture_storage_2d<rgba32float,write>;\n@group(0) @binding(2) var titleAlpha:texture_2d<f32>;\nvar<workgroup> titleStencil:array<f32,160>;\n@compute @workgroup_size(8,4,5)\nfn titleMain(@builtin(global_invocation_id) id:vec3<u32>,@builtin(local_invocation_id) lid:vec3<u32>){\n let dims=textureDimensions(titleOut);let valid=all(id.xy<dims);\n let p=vec2<i32>(id.xy);var a=0.0;var near=0.0;\n if(valid){\n  a=textureLoad(titleAlpha,p,0).a;near=a;\n  for(var y=-1;y<=1;y++){for(var x=-1;x<=1;x++){\n   near=max(near,textureLoad(titleAlpha,clamp(p+vec2<i32>(x,y),vec2<i32>(0),vec2<i32>(dims)-1),0).a);\n  }}\n }\n let n=(lid.y*8u+lid.x)*5u;\n let local=vec2<f32>(id.xy)+titleIcon.coverageRect.xy;\n var value=0.0;\n if(near>0.0){value=iconStencil(titleFieldQuery(titleIcon,local),lid.z);}\n titleStencil[n+lid.z]=value;\n workgroupBarrier();\n if(lid.z==0u&&valid){\n  if(near<=0.0){textureStore(titleOut,p,vec4<f32>(1000,0,0,0));}\n  else{let q=titleFieldQuery(titleIcon,local);let f=assembleTitleField(q,titleStencil[n],titleStencil[n+1u],titleStencil[n+2u],titleStencil[n+3u],titleStencil[n+4u]);textureStore(titleOut,p,vec4<f32>(f,a));}\n }\n}\n"});
  titlePipelineReady=device.createComputePipelineAsync({layout:"auto",compute:{module,entryPoint:"titleMain"}});
 }
 // The pipelines use independent modules and identical original entry points.
 const [cachePipeline,resolvedTitlePipeline]=await Promise.all([cachePipelineReady,titlePipelineReady]);
 titlePipeline=resolvedTitlePipeline;
 if(titlePipeline)titleUniform=device.createBuffer({size:80,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});
 function titleField(text,style,width,height,dpr,alphaTexture,phase,reuseTexture=null){
  if(!titlePipeline)return null;
  const key=JSON.stringify([text,width,height,dpr,style.fontFamily,style.fontSize,style.fontWeight,style.fontStyle,style.letterSpacing,style.lineHeight,style.direction,style.fontKerning,document.fonts?.status]);
  if(key!==titleGeometryKey){
   const model=prepareTitleWord(titleAsset,text,style,width,height,dpr);if(!model)return null;
   rows.length=titleSlot;rows.push(null);
   const items=Array.from({length:model.curves.length/12},(_,i)=>Array.from(model.curves.subarray(i*12,(i+1)*12)));
   const root=build(items);
   rows[titleSlot]=[...model.origin,model.scale,items.length,root,width,0,0,height,0,0,0];
   const packed=Float32Array.from(rows.slice(titleSlot).flat());
   if(packed.byteLength>titleReserve*48)throw Error("Title vector storage budget exceeded");
   device.queue.writeBuffer(buffer,titleSlot*48,packed);
   titleGeometryKey=key;titleGeometry={curves:items.length,localEvidence:model.localEvidence};titleGeometryBuilds++;
  }
  const id=titleSlot+1,lanes=Float32Array.of(0,0,width,height,dpr,0,0,0,0,0,0,0,...phase,0,0,0,width,height,id);
  device.queue.writeBuffer(titleUniform,0,lanes);
  const texture=reuseTexture?.width===width&&reuseTexture?.height===height&&reuseTexture?.format==="rgba32float"?reuseTexture:device.createTexture({label:"Exact output-density title optical samples",size:[width,height],format:"rgba32float",usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.STORAGE_BINDING});
  const group=device.createBindGroup({layout:titlePipeline.getBindGroupLayout(0),entries:[{binding:0,resource:{buffer:titleUniform}},{binding:1,resource:texture.createView()},{binding:2,resource:alphaTexture.createView()},{binding:15,resource:{buffer}}]});
  const enc=device.createCommandEncoder(),pass=enc.beginComputePass();pass.setPipeline(titlePipeline);pass.setBindGroup(0,group);pass.dispatchWorkgroups(Math.ceil(width/8),Math.ceil(height/4));pass.end();device.queue.submit([enc.finish()]);
  titleBuilds++;return {texture,index:id,...titleGeometry};
 }
 // Each clock word owns a separate persistent range; navigation cannot
 // evict the other word or overwrite the legacy route-title geometry.
 const clockModels=new Map();let homeGeometryBuilds=0,homePlacementWrites=0,homeWorkerBuilds=0,homeWorkerDiscarded=0;
 // At most one active build and one newest request per independent word.
 // A result never writes GPU storage until the matching size is rendered.
 let clockWorker=null,clockWorkerFailed=false,clockJob=null,clockSequence=0;
 const clockQueue=new Map();
 function remember(state,key,entry){
  state.models.delete(key);state.models.set(key,entry);
  let bytes=0;for(const v of state.models.values())bytes+=v.packed.byteLength;
  while(state.models.size>16||bytes>4*1024*1024){
   const victim=[...state.models].find(([k,v])=>k!==key&&(v.model.currentSize!==undefined||v.model.referenceFallback))?.[0]??[...state.models.keys()].find(k=>k!==key);
   if(victim===undefined)break;
   bytes-=state.models.get(victim).packed.byteLength;state.models.delete(victim);
  }
 }
 function install(state,key,entry,slot){
  if(state.installedKey!==key){
   device.queue.writeBuffer(buffer,slot*48,entry.packed);
   state.installedKey=key;state.placementKey="";
   state.geometryBuilds++;homeGeometryBuilds++;
  }
  state.model=entry.model;
 }
 function failWorker(error){
  console.warn("Clock geometry worker fallback:",String(error));
  clockWorkerFailed=true;clockWorker?.terminate();clockWorker=null;clockJob=null;clockQueue.clear();
  for(const [name,state] of clockModels)if(state.pending){state.key="";state.pending=false;onClockReady?.(name);}
 }
 function pumpClockWorker(){
  if(!clockWorker||clockJob||!clockQueue.size)return;
  const [name,job]=clockQueue.entries().next().value;clockQueue.delete(name);
  clockJob=job;clockWorker.postMessage(job);
 }
 function queueClock(name,job){
  if(clockWorkerFailed||!onClockReady||typeof Worker==="undefined"||typeof OffscreenCanvas==="undefined"||new URLSearchParams(location.search).get("glass-clock-worker")==="off")return false;
  if(!clockWorker){
   try{
    clockWorker=new Worker(new URL("./dashboard-clock-geometry-worker.js",import.meta.url),{type:"module"});
    clockWorker.onmessage=({data})=>{
     const done=clockJob;clockJob=null;
     if(!done||data.id!==done.id){failWorker("Unexpected clock geometry response");return;}
     const state=clockModels.get(done.name);
     if(data.error){failWorker(data.error);return;}
     homeWorkerBuilds++;
     if(state?.pending&&state.key===done.key){
      remember(state,done.key,data.entry);
      state.key="";state.pending=false;onClockReady(done.name);
     }else homeWorkerDiscarded++;
     pumpClockWorker();
    };
    clockWorker.onerror=event=>{event.preventDefault();failWorker(event.message||"worker error");};
    clockWorker.onmessageerror=()=>failWorker("Clock worker response could not be decoded");
   }catch(error){failWorker(error);return false;}
  }
  if(clockJob?.name===name&&clockJob.key===job.key){clockQueue.delete(name);return true;}
  clockQueue.set(name,{...job,name,id:++clockSequence});pumpClockWorker();return true;
 }
 function homeClock(text,style,width,height,dpr,detail=false){
  if(!homeReserve||!homeClockSupported(text,style,navigator.platform,detail))return null;
  const action=text==="See Projects";
  if(action&&document.body.dataset.studioPreview!=="landing-page")return null;
  const slot=action?homeSlot+5*homeReserve:homeSlot+(detail?2*homeReserve:text==="Projects"?homeReserve:0);
  const stateKey=detail?"detail-title-slot":text;
  let state=clockModels.get(stateKey);
  if(!state){state={model:null,key:"",installedKey:"",placementKey:"",pending:false,geometryBuilds:0,placementWrites:0,models:new Map()};clockModels.set(stateKey,state);}
  const referenceSize=clockReferenceSize(style,text);
  const keyFor=size=>JSON.stringify([text,style.fontFamily,style.fontStyle,style.fontWeight,style.fontKerning,size,size===HOME_CLOCK_REFERENCE_SIZE?null:style.letterSpacing,document.fonts?.status]);
  const key=keyFor(referenceSize);
  if(key!==state.key){
   state.key=key;state.model=null;state.pending=false;
   try{
    let entry=state.models.get(key);
    if(entry){clockQueue.delete(stateKey);remember(state,key,entry);install(state,key,entry,slot);}
    else{
     const job={key,text,style:{fontFamily:style.fontFamily,fontStyle:style.fontStyle,fontWeight:style.fontWeight,fontKerning:style.fontKerning,fontSize:style.fontSize,letterSpacing:style.letterSpacing},referenceSize,detail,slot,limit:homeReserve*(detail?3:1)*48};
     // First large-size reference retains the established startup path.
     // Every unseen small size is asynchronous, even on a mobile first load.
     if((referenceSize!==HOME_CLOCK_REFERENCE_SIZE||state.models.size)&&queueClock(stateKey,job)){
      state.pending=true;
      // While the exact size is being prepared, retain the old large-size
      // optical reference and independently rasterized current-size coverage.
      // Never stretch a small-size union, which has different topology.
      const masterKey=keyFor(HOME_CLOCK_REFERENCE_SIZE),master=state.models.get(masterKey);
      if(master)install(state,masterKey,master,slot);
     }else{
      clockQueue.delete(stateKey);entry=prepareClockEntry(job);remember(state,key,entry);install(state,key,entry,slot);
     }
    }
   }catch(error){console.warn("Home clock vector geometry:",String(error));}
  }
  if(!state.model)return state.pending?{index:0,pending:true}:null;
  const placementKey=JSON.stringify([style.fontSize,style.letterSpacing,height,dpr]);
  if(placementKey!==state.placementKey){
   try{
    const placement=homeClockPlacement(state.model,text,style,height,dpr);
    device.queue.writeBuffer(buffer,(slot+1)*48,Float32Array.from(placement));
    state.placementKey=placementKey;state.placementWrites++;homePlacementWrites++;
   }catch(error){console.warn("Home clock placement:",String(error));return null;}
  }
  return {index:slot+1,curves:state.model.segments,deviation:state.model.deviation,geometryBuilds:state.geometryBuilds,placementWrites:state.placementWrites,referenceSize:state.model.currentSize??HOME_CLOCK_REFERENCE_SIZE,referenceFallback:state.pending||!!state.model.referenceFallback,pending:state.pending};
 }
 function cacheField(lanes,coverageView,channel="display",allowBuild=true){
  const slot=lanes[16]-1,w=lanes[17],h=lanes[18],side=channels.get(channel)?.side||128;
  if(slot<0||slot>=capacity||!lanes[19]||w>side||h>side||w<1||h<1){misses++;return false;}
  // Relative icon and exact physical sample lattice only: no appearance,
  // material, pointer, time, or backdrop is cached.
  const key=[...lanes.slice(0,4),...lanes.slice(12,20)].join(","),cacheSlot=channel+":"+slot;
  if(keys.get(cacheSlot)===key){hits++;return true;}
  // Direct continuous evaluation is exact at the changing sample phase.
  // The diagnostic override enables A/B profiling of the original policy.
  if(!allowBuild&&!buildMotionCache){movingBypasses++;return false;}
  // A slot must not be overwritten before its earlier dispatch consumes it.
  if(cacheBatch?.slots.has(cacheSlot))throw Error('Duplicate vector cache slot in batch');
  let u=uniforms.get(cacheSlot);if(!u){u=device.createBuffer({size:80,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});uniforms.set(cacheSlot,u);}
  device.queue.writeBuffer(u,0,Float32Array.from(lanes));
  const bind=device.createBindGroup({layout:cachePipeline.getBindGroupLayout(0),entries:[{binding:0,resource:{buffer:u}},{binding:1,resource:fieldFor(channel)},{binding:2,resource:coverageView},{binding:15,resource:{buffer}}]});
  const cmd=cacheBatch?(cacheBatch.cmd??=device.createCommandEncoder()):device.createCommandEncoder();
  const pass=cmd.beginComputePass();pass.setPipeline(cachePipeline);pass.setBindGroup(0,bind);pass.dispatchWorkgroups(Math.ceil(w/8),Math.ceil(h/(parallelCache?4:8)));pass.end();
  if(cacheBatch)cacheBatch.slots.add(cacheSlot);else{device.queue.submit([cmd.finish()]);cacheSubmissions++;}
  keys.set(cacheSlot,key);builds++;return true;
 }
 return {buffer,code:code+"\n@group(0) @binding(16) var continuousOutputField:texture_2d_array<f32>;\nfn continuousIconField(icon:GlassSilhouette,local:vec2<f32>)->vec3<f32>{\n if(icon.coverageMeta.w<0.0&&icon.coverageMeta.x>0.0){\n  let q=(local-icon.coverageRect.xy)*icon.coverageRect.zw;let p=floor(q);\n  // Only consume a cached evaluation at the SAME framebuffer sample.\n  // Nonmatching phase, large output and changed geometry evaluate directly.\n  if(all(p>=vec2<f32>(0.0))&&all(p<icon.coverageMeta.yz)&&all(abs(q-p-vec2<f32>(0.5))<vec2<f32>(0.001))){\n   let v=textureLoad(continuousOutputField,vec2<i32>(p),i32(icon.coverageMeta.x)-1,0);\n   if(v.w==1.0){return v.xyz;}\n  }\n }\n return evaluateContinuousIconField(icon,local);\n}\n",get fieldView(){return fieldFor("display");},fieldFor,ensureField,cacheField,beginCache,endCache,titleField,homeClock,rasterTitle,titleMode,titleAvailable:Boolean(titleAsset),stats(){return {builds,hits,misses,movingBypasses,titleBuilds,titleGeometryBuilds,homeGeometryBuilds,homePlacementWrites,homeWorkerBuilds,homeWorkerDiscarded,cacheSubmissions,parallelCache,bytes:[...channels.values()].reduce((n,c)=>n+c.side*c.side*capacity*16,0),sides:Object.fromEntries([...channels].map(([n,c])=>[n,c.side]))};},curveCount:asset.curveCount,bytes:data.byteLength,indexFor(img){const name=new URL(img.currentSrc||img.src,location.href).pathname.split("/").at(-1).replace(/\.svg$/,"");return index.get(name)||0;},dispose(){clockWorker?.terminate();clockWorker=null;clockQueue.clear();clockJob=null;clockModels.clear();buffer.destroy();for(const c of channels.values())c.texture.destroy();channels.clear();titleUniform?.destroy();for(const u of uniforms.values())u.destroy();}};
 }catch(error){buffer.destroy();for(const c of channels.values())c.texture.destroy();titleUniform?.destroy();throw error;}
}
function once(s,a,b){if(!s.includes(a)||s.indexOf(a)!==s.lastIndexOf(a))throw Error("Continuous specialization mismatch: "+a.slice(0,100));return s.replace(a,b);}
export function specializeContinuousGlass(s,code){
 // The real-valued geometry and UV transport are the only changes to
 // existing surface optics. Preserve the material and interaction stages.
 s=once(s,"fn titleGlyphField(local:vec2<f32>)->vec4<f32>{","fn titleGlyphField(local:vec2<f32>,tileIndex:u32)->vec4<f32>{");
 s=once(s,"let p=clamp(vec2<i32>(floor(local)),vec2<i32>(0),limit);","let underlay=state.tintMeta.z<0.0;let q=select(local,local*(state.raster.xy/state.viewport.xy),underlay);let p=clamp(vec2<i32>(floor(q)),vec2<i32>(0),limit);");
 s=once(s,"let glyph=textureLoad(titleGlyphAlpha,p,0);","let glyph=textureLoad(titleGlyphAlpha,p,0);\n let title= silhouettes[tileIndex];\n if(title.params.y==1.0&&title.coverageMeta.w>0.0){\n  let inside=all(local>=vec2<f32>(0.0))&&all(local<title.rect.zw);\n  let a=select(0.0,unpack2x16float(pack2x16float(vec2<f32>(glyph.r,0.0))).x,inside);\n  if(a<=0.0){return vec4<f32>(1000.0,0.0,0.0,0.0);}\n  let d=homeClockDistance(title,local);return vec4<f32>(homeClockField(title,local,d),a);\n }\n if(title.coverageMeta.w>0.0){\n  if(underlay&&state.raster.z<0.5){let f=evaluateContinuousTitleField(title,local);return vec4<f32>(f,glyph.a);}\n  if(all(abs(local-vec2<f32>(p)-title.coverageRect.xy)<vec2<f32>(0.001))||glyph.x>=999.0){return glyph;}\n  let f=evaluateContinuousTitleField(title,local);return vec4<f32>(f,glyph.a);\n }");
 s=once(s,"glyph=titleGlyphField(in.local);","glyph=titleGlyphField(in.local,in.tileIndex);");
 // Transform the existing vector union into the live title geometry.
 // The retained mask is only a conservative near-contour acceleration
 // predicate, never the coverage source for the scaled vector glyphs.
 s=once(s,"fn scaledTitleGlyphField(local:vec2<f32>,tileIndex:u32)->vec4<f32>{",`fn scaledTitleGlyphField(local:vec2<f32>,tileIndex:u32)->vec4<f32>{
 let title=silhouettes[tileIndex];
 if(title.params.y==1.0&&title.coverageMeta.w>0.0){
  let d=homeClockDistance(title,local);
  // A conservative footprint bound avoids normal work far outside ink.
  if(d>2.0*max(title.params.x,1.0)){return vec4<f32>(d,0.0,0.0,0.0);}
  return vec4<f32>(homeClockField(title,local,d),-1.0);
 }
 if(title.coverageMeta.w>0.0){
  if(state.tintMeta.z>=0.0||state.raster.z>0.5){
   let dims=vec2<i32>(textureDimensions(titleGlyphAlpha,0));
   let p=clamp(vec2<i32>(floor(local)),vec2<i32>(0),dims-1);
   var near=false;
   for(var y=-1;y<=1;y++){for(var x=-1;x<=1;x++){
    near=near||textureLoad(titleGlyphAlpha,clamp(p+vec2<i32>(x,y),vec2<i32>(0),dims-1),0).x<999.0;
   }}
   if(!near){return vec4<f32>(1000.0,0.0,0.0,0.0);}
  }
  let f=evaluateContinuousTitleField(title,local);
  return vec4<f32>(f,-1.0);
 }`);
 // The cached optical field intentionally skips distant empty pixels.
 // At dismissal, evaluate the true exterior glyph-union distance from
 // the same positioned curves, including counters and the fringe guard.
 s=once(s," let samplePoint=clamp(vec2<i32>(floor(local)),vec2<i32>(0),limit);",` let title= silhouettes[tileIndex];
 if(title.params.y==1.0&&title.coverageMeta.w>0.0){
  if(glyph.w>0.0){return glyph;}
  let d=homeClockDistance(title,local);
  if(d>=8.0*state.viewport.w){return vec4<f32>(d,0.0,0.0,0.0);}
  return vec4<f32>(homeClockField(title,local,d),0.0);
 }
 if(title.coverageMeta.w>0.0){
  let outside=any(local<vec2<f32>(0.0))||any(local>dimensions);
  if(!outside&&glyph.x<999.0){return glyph;}
  let q=titleFieldQuery(title,local);
  let d=pathDistance(q.p,q.root,q.tol)*q.px;
  if(d>=8.0*state.viewport.w){return vec4<f32>(d,0.0,0.0,0.0);}
  let f=evaluateContinuousTitleField(title,local);
  return vec4<f32>(f,select(glyph.w,0.0,outside));
 }
 let samplePoint=clamp(vec2<i32>(floor(local)),vec2<i32>(0),limit);`);
 // Settled route quads have an exact inverse translation. Reconstruct their
 // geometry-local sample from the framebuffer center instead of two
 // independently rounded vertex-interpolation paths. Animated quads retain
 // their original interpolated local coordinates.
 s=once(s,"field=mode5SDF(in.local,dimensions,tile.cornerRadii);","let local=select(in.local,in.position.xy-tile.rect.xy+vec2<f32>(0.0,state.tintMeta.w),authPane&&tile.motion.w<=0.0&&state.tintMeta.z>=0.0);\n    field=mode5SDF(local,dimensions,tile.cornerRadii);");
 s=once(s,"return textureLoad(backdrop,coord,0);","// Reconstruct the fixed logical source at the current output sample.\n  let dims=vec2<f32>(textureDimensions(backdrop,0));\n  if(all(abs(input.uv*dims-input.position.xy)<vec2<f32>(0.001))){return textureLoad(backdrop,coord,0);}\n  return levelBilinear(input.uv,0);");
 s=once(s,"  tintMeta: vec4<f32>, // tint enabled, dark scheme, +1 diagnostic overlay / -1 optical-only underlay / 0 display, vertical offset","  tintMeta: vec4<f32>, // existing material and vertical offset\n  raster: vec4<f32>, // actual target lattice dimensions, independent of geometry extent");
 // Rasterization must invoke the SDF coverage operator for partially
 // covered pixels whose centers lie just outside the logical rectangle.
 // One target-pixel guard is sufficient for the retained fwidth support;
 // no change to the underlying geometry, hit area or dismissal animation.
 s=once(s,"let local=uv*tile.rect.zw+(uv*2.0-vec2<f32>(1.0))*titleGuard;","let guard=titleGuard+select(vec2<f32>(0.0),state.viewport.xy/max(state.raster.xy,vec2<f32>(1.0))/(scale*diffuseScale),tile.properties.y!=-8.0&&dismiss<=0.0);\n  let local=uv*tile.rect.zw+(uv*2.0-vec2<f32>(1.0))*guard;");
 s=once(s,"var backdropPosition=in.position.xy;","var backdropPosition=geometryPosition(in.position.xy);");
 s=once(s,"in.position.xy-tile.rect.xy+vec2<f32>(0.0,state.tintMeta.w)","geometryPosition(in.position.xy)-tile.rect.xy+vec2<f32>(0.0,state.tintMeta.w)");
 s=once(s,"let edgeDistance=min(in.position.x,state.viewport.x-in.position.x);","let px=geometryPosition(in.position.xy).x;let edgeDistance=min(px,state.viewport.x-px);");
 s=once(s,"let aperturePoint=in.position.xy/state.viewport.w;","let aperturePoint=geometryPosition(in.position.xy)/state.viewport.w;");
 const start=s.indexOf("fn supercircleSDF("),end=s.indexOf("/* AIR glass_background_sdf_no_bleed_lph",start);
 if(start<0||end<start)throw Error("Missing geometry range");
 let geometry=s.slice(start,end);
 // Remove the final half conversion, not the original supercircle law.
 geometry=geometry.replaceAll("return nativeHalf3(vec3<f32>(", "return (vec3<f32>(");
 // Mode 5's AIR corner selector compares half distances with strict >.
 // Evaluate in one reference coordinate system, keep that necessary native
 // decision for normals, but return the real maximum (not a half atlas).
 const a5=geometry.indexOf("fn mode5SDF("),b5=geometry.indexOf("/* Analytic CSS",a5);
 let m5=geometry.slice(a5,b5);
 m5=once(m5,"fn mode5SDF(local:vec2<f32>,size:vec2<f32>,radii:vec4<f32>)->vec3<f32>{","fn mode5SDF(outputLocal:vec2<f32>,outputSize:vec2<f32>,outputRadii:vec4<f32>)->vec3<f32>{\n  let scale=referenceDensity();let local=outputLocal/scale;let size=outputSize/scale;let radii=outputRadii/scale;");
 m5=once(m5,"if(topLeft.x>chosen.x)","if(nativeCornerCompare(topLeft.x)>nativeCornerCompare(chosen.x))");
 m5=once(m5,"if(bottomRight.x>chosen.x)","if(nativeCornerCompare(bottomRight.x)>nativeCornerCompare(chosen.x))");
 m5=once(m5,"if(bottomLeft.x>chosen.x)","if(nativeCornerCompare(bottomLeft.x)>nativeCornerCompare(chosen.x))");
 m5=once(m5,"var chosen=supercircleSDF( xy.x, xy.y,hw,hh,r1,f0,f3);","var chosen=supercircleSDF( xy.x, xy.y,hw,hh,r1,f0,f3);let trDistance=chosen.x;");
 m5=once(m5,"return (vec3<f32>(chosen.x,chosen.y,-chosen.z));","return vec3<f32>(max(max(trDistance,topLeft.x),max(bottomRight.x,bottomLeft.x))*scale,chosen.y,-chosen.z);");
 // The AIR cornerAdj is added to BOTH qx and qy. Compare their
 // unshifted offsets instead; this is exactly the same real inequality.
 // Compute face offsets before division so a diagonal tie stays a tie.
 m5=once(m5,"let scale=referenceDensity();let local=outputLocal/scale;let size=outputSize/scale;let radii=outputRadii/scale;","let scale=referenceDensity();let local=outputLocal/scale;let size=outputSize/scale;let radii=outputRadii/scale;\n  let right=(outputLocal.x-outputSize.x)/scale;let left=-outputLocal.x/scale;\n  let top=-outputLocal.y/scale;let bottom=(outputLocal.y-outputSize.y)/scale;");
 m5=once(m5,"supercircleSDF( xy.x, xy.y,hw,hh,r1,f0,f3)","supercircleOffsets(right,top,r1,f0,f3)");
 m5=once(m5,"supercircleSDF(-xy.x, xy.y,hw,hh,r0,f0,f1)","supercircleOffsets(left,top,r0,f0,f1)");
 m5=once(m5,"supercircleSDF( xy.x,-xy.y,hw,hh,r2,f2,f3)","supercircleOffsets(right,bottom,r2,f2,f3)");
 m5=once(m5,"supercircleSDF(-xy.x,-xy.y,hw,hh,r3,f2,f1)","supercircleOffsets(left,bottom,r3,f2,f1)");
 geometry=geometry.slice(0,a5)+m5+geometry.slice(b5);
 geometry=once(geometry,"fn supercircleSDF(ax:f32,ay:f32,hw:f32,hh:f32,\n                  r:f32,bx:f32,by:f32)->vec3<f32>{","fn supercircleOffsets(qx:f32,qy:f32,r:f32,bx:f32,by:f32)->vec3<f32>{");
 geometry=once(geometry,"let d=max(ax-hw,ay-hh);","let d=max(qx,qy);");
 geometry=once(geometry,"ax>=hw","qx>=0.0");
 geometry=once(geometry,"ay>=hh","qy>=0.0");
 geometry=once(geometry,"  let qx=ax-hw;\n  let qy=ay-hh;\n","");
 geometry=geometry.replaceAll("hx>hy","qx>qy");
 geometry=once(geometry,"supercircleSDF(abs(xy.x),abs(xy.y),size.x*.5,size.y*.5,\n                       max(0.0,radius),0.0,0.0)","supercircleOffsets(max(local.x-size.x,-local.x),max(local.y-size.y,-local.y),max(0.0,radius),0.0,0.0)");
 // LP26 web/continuous.wgsl @ c025b0911f8c3b91e9a65e98903b3f36b3a24b54:
 // its continuous logical-space geometry uses the original face offsets,
 // independent of the output lattice. Normalize all three surface families
 // into the same Retina-reference coordinate system before evaluation.
 geometry=once(geometry,"fn mode4SDF(local:vec2<f32>,size:vec2<f32>,radius:f32)->vec3<f32>{\n  let xy=vec2<f32>(local.x-size.x*.5,size.y*.5-local.y);\n  let v=supercircleOffsets(max(local.x-size.x,-local.x),max(local.y-size.y,-local.y),max(0.0,radius),0.0,0.0);",`fn mode4SDF(local:vec2<f32>,size:vec2<f32>,radius:f32)->vec3<f32>{
  let density=referenceDensity();
  let xy=vec2<f32>(local.x-size.x*.5,size.y*.5-local.y);
  let v=supercircleOffsets(max(local.x-size.x,-local.x)/density,max(local.y-size.y,-local.y)/density,max(0.0,radius)/density,0.0,0.0);`);
 geometry=once(geometry,"return (vec3<f32>(v.x,v.y*signX,-v.z*signY));","return vec3<f32>(v.x*density,v.y*signX,-v.z*signY);");
 geometry=once(geometry,"fn cssCapsuleSDF(local:vec2<f32>,size:vec2<f32>)->vec3<f32>{","fn cssCapsuleSDF(outputLocal:vec2<f32>,outputSize:vec2<f32>)->vec3<f32>{\n  let density=referenceDensity();let local=outputLocal/density;let size=outputSize/density;");
 geometry=once(geometry,"return (vec3<f32>(magnitude-radius,normal));","return vec3<f32>((magnitude-radius)*density,normal);");
 s=s.slice(0,start)+geometry+s.slice(end);
 s=once(s,"let nativeWidth=max(nativeHalf1(fwidth(signed)),nativeHalf1(0.0001));","let nativeWidth=max(fwidth(signed),0.0001);");
 s=once(s,"let signedRatio=nativeHalf1(-signed/nativeWidth);","let signedRatio=-signed/nativeWidth;");
 s=once(s,"nativeHalf1(clamp(0.5+signedRatio,0.0,1.0))","clamp(0.5+signedRatio,0.0,1.0)");
 // Exact area integral for the axis-aligned zero-radius rectangle. A
 // fwidth ramp is retained for the recovered curved-material coverage.
 s=once(s,"let coverage=select(clamp(0.5+signedRatio,0.0,1.0),\n    glyphCoverage,glassTitle);","let baseCoverage=select(clamp(0.5+signedRatio,0.0,1.0),glyphCoverage,glassTitle);\n  let footprint=max(fwidth(in.local),vec2<f32>(0.0001));\n  let coverageMin=max(in.local-footprint*.5,vec2<f32>(0.0));let coverageMax=min(in.local+footprint*.5,dimensions);\n  let covered=clamp((coverageMax-coverageMin)/footprint,vec2<f32>(0.0),vec2<f32>(1.0));\n  let coverage=select(baseCoverage,covered.x*covered.y,!glassTitle&&tile.properties.w==4.0&&tile.properties.x==0.0&&tile.motion.w<=0.0);");
 s=once(s,"let baseUV=nativeHalf2(backdropPosition/backdropExtent);","let baseUV=backdropPosition/backdropExtent;");
 s=once(s,"let innerUV=nativeHalf2(baseUV+nativeHalf2(\n    field.yz*inner*displacementFactor/backdropExtent));","let innerUV=baseUV+field.yz*inner*displacementFactor/backdropExtent;");
 s=once(s,"let outerUV=nativeHalf2(baseUV+nativeHalf2(\n    field.yz*outer*displacementFactor/backdropExtent));","let outerUV=baseUV+field.yz*outer*displacementFactor/backdropExtent;");
 // The original authored vector controls already drive icon refraction.
 // Use that same signed field for display haze and glow, not an 8-bit
 // distance image. The cached field is usable only at its exact sample.
 // Exterior work is one distance solve, and only for active hover within
 // the finite support; inactive and optical-only passes pay no haze cost.
 const iconStart=s.indexOf("  let iconUV=(local-icon.rect.xy)/icon.rect.zw;"),iconEnd=s.indexOf("  let d=min(icon.rect.z,icon.rect.w);",iconStart);
 if(iconStart<0||iconEnd<iconStart)throw Error("Missing legacy icon optical block");
 s=s.slice(0,iconStart)+`  let iconCoverage=finalSilhouetteCoverage(icon,local,0.0);
  if(icon.coverageMeta.w==0.0){return color;}
  let hover=clamp(icon.params.y,0.0,1.0)*icon.params.w;
  let hazeHover=clamp(abs(icon.params.y),0.0,1.0)*icon.params.w;
  var vectorField=vec3<f32>(0.0);
  if(iconCoverage>0.001){vectorField=continuousIconField(icon,local);}
  var shaded=color;
  if(hazeHover>0.0&&state.tintMeta.z>=0.0){
    let outside=max(max(icon.rect.xy-local,local-icon.rect.xy-icon.rect.zw),vec2<f32>(0.0));
    if(length(outside)<=16.0*pointScale){
      var signedHaze=vectorField.x;
      if(iconCoverage<=0.001){signedHaze=continuousIconDistance(icon,local);}
      let hazeDistance=signedHaze/pointScale;
      let luminance=dot(color,vec3<f32>(0.2126,0.7152,0.0722));
      let haze=silhouetteHaze(luminance,hazeDistance,hazeHover);
      let glowDistance=max(hazeDistance,0.0)/1.8;
      shaded=clamp(color*(1.0-haze)+vec3<f32>(0.018*hover*exp(-0.5*glowDistance*glowDistance)),
        vec3<f32>(0.0),vec3<f32>(1.0));
    }
  }
  if(iconCoverage<=0.001){return shaded;}
  let signed=vectorField.x;
  let normal=vectorField.yz;
`+s.slice(iconEnd);
 s=once(s,"let sampleUV=nativeHalf2(parentInnerUV+nativeHalf2(displacement/backdropExtent));","let sampleUV=parentInnerUV+displacement/backdropExtent;");
 s=once(s,"let rawUV=nativeHalf2(baseUV+nativeHalf2(displacement/backdropExtent));","let rawUV=baseUV+displacement/backdropExtent;");
 // Continuous source lattice mapping already accounts for the half-size
 // artwork capture; do not apply the legacy mip-origin shift twice.
 s=s.replaceAll("projectRegionCaptureSample(uv,lod-1.0)","projectRegionCaptureSample(uv,lod)").replaceAll("projectRegionCaptureSample(rawUV,lod-1.0)","projectRegionCaptureSample(rawUV,lod)");
 // LP26 web/reference.mjs: cancellation-stable real extension;
 // same amount/height parameters with the site's inverse-height ABI.
 const envelope="fn continuousEnvelope(d:f32,amount:f32,invHeight:f32)->f32{let t=clamp(-d*invHeight,0.0,1.0);let q=1.0-t;return amount*q*q/(1.0+sqrt(t*(2.0-t)));}\n";
 s=once(s,"let inner=refractionEnvelope(signed,max(-60.0,-clearD)*pointScale,","let inner=continuousEnvelope(signed,max(-60.0,-clearD)*pointScale,");
 s=once(s,"let inner=refractionEnvelope(signed,innerAmount,innerInvHeight);","let inner=continuousEnvelope(signed,innerAmount,innerInvHeight);");
 s=once(s,"let outer=refractionEnvelope(signed,select(outerAmount,0.0,regular),","let outer=continuousEnvelope(signed,select(outerAmount,0.0,regular),");
 // Keep the site's established 2x Retina appearance as the reference.
 // All authored pixel constants become reference-density lengths; optical
 // LOD is mapped to the actual source lattice separately from geometry.
 s=once(s,"let pointScale=max(state.viewport.w,1.0);","let pointScale=max(state.viewport.w,0.001);");
 s=once(s,"max(-60.0,-0.8*d)","max(-60.0*referenceDensity(),-0.8*d)");
 s=once(s,"min(20.0,0.25*d)","min(20.0*referenceDensity(),0.25*d)");
 s=once(s,"let localRadius=max(24.0,d*.8);","let localRadius=max(24.0*referenceDensity(),d*.8);");
 s=once(s,"let shiftUV=shiftPx/backdropExtent;","let shiftUV=shiftPx*referenceDensity()/backdropExtent;");
 s=once(s,"exp(-abs(signed)*1.16)","exp(-abs(signed)/referenceDensity()*1.16)");
 s=once(s,"exp(-abs(silhouetteSigned)*1.16)","exp(-abs(silhouetteSigned)/referenceDensity()*1.16)");
 s=s.replaceAll("thresholdMix(signed)","thresholdMix(signed/referenceDensity())");
 const mipStart=s.indexOf("fn mipSample("),mipEnd=s.indexOf("// Same explicit bilinear",mipStart);
 s=s.slice(0,mipStart)+once(s.slice(mipStart,mipEnd),"let chosen=clamp(lod,0.0,maxLevel);","let chosen=clamp(lod+log2(max(0.001,f32(textureDimensions(backdrop,0).x)*state.viewport.w/(2.0*state.viewport.x))),0.0,maxLevel);")+s.slice(mipEnd);
 s=once(s,"let chosen=clamp(lod,0.0,maximum);","let chosen=clamp(lod+log2(max(0.001,f32(textureDimensions(projectRegionBackdrop,0).x)*state.viewport.w/state.viewport.x)),0.0,maximum);");
 s=once(s,"max(footprint.x,footprint.y)))+max(0.0,lod)","max(footprint.x,footprint.y)*referenceDensity()))+max(0.0,lod)");
 for(const distance of ["signed+inner","signed+outer"]){
  s=s.replaceAll("blurDistribution(nativeHalf1("+distance+"),d)","blurDistribution(nativeHalf1(("+distance+")/referenceDensity()),d/referenceDensity())");
 }
 s=once(s,"let uv=nativeHalf2(baseUV+nativeHalf2(normal*inner*pointScale/extent));","let uv=baseUV+normal*inner*pointScale/extent;");
 s=once(s,"let buv=nativeHalf2(baseUV+nativeHalf2(normal*bleed*pointScale/extent));","let buv=baseUV+normal*bleed*pointScale/extent;");
 s=once(s,"-signed/11.0","-signed/(11.0*referenceDensity())");
 s=once(s,"exp(-abs(signed)*0.18)","exp(-abs(signed)/referenceDensity()*0.18)");
 if(s.includes("fn publicRouteScreenGlyphField(")){
  s=once(s," let routeGlyph=textureLoad(titleGlyphAlpha,p,0);\n return vec4<f32>(routeGlyph.x/(scale*ratio),routeGlyph.yzw);",` let routeGlyph=textureLoad(titleGlyphAlpha,p,0);
 if(title.coverageMeta.w>0.0){
  let q=(local+title.coverageRect.zw)/scale;
  if(routeGlyph.r<=0.0&&tiles[tileIndex].motion.w<=0.0){return vec4<f32>(1000.0,0.0,0.0,0.0);}
  let d=homeClockDistance(title,q);
  if(d>8.0*state.viewport.w){return vec4<f32>(d,0.0,0.0,0.0);}
  return vec4<f32>(homeClockField(title,q,d),routeGlyph.r);
 }
 return vec4<f32>(routeGlyph.x/(scale*ratio),routeGlyph.yzw);`);
 }
 const density="fn geometryPosition(p:vec2<f32>)->vec2<f32>{return p*(state.viewport.xy/max(state.raster.xy,vec2<f32>(1.0)));}\nfn referenceDensity()->f32{return max(state.viewport.w,0.001)*0.5;}\nfn nativeCornerCompare(x:f32)->f32{return unpack2x16float(pack2x16float(vec2<f32>(x,0.0))).x;}\n";
 if(s.includes("fn studioScreenGlyphField(")){s=s.replace("floor(position-title.coverageRect.xy)","floor(geometryPosition(position)-title.coverageRect.xy)");s=s.replace(" let g=textureLoad(titleGlyphAlpha,p,0);\n return vec4<f32>(g.x/scale,g.yzw);"," let g=textureLoad(titleGlyphAlpha,p,0);\n if(title.coverageMeta.w>0.0){let q=(local+title.coverageRect.zw)/scale;if(title.params.y==3.0){var near=false;for(var y=-1;y<=1;y++){for(var x=-1;x<=1;x++){let np=p+vec2<i32>(x,y);if(all(np>=vec2<i32>(0))&&all(np<dims)){near=near||textureLoad(titleGlyphAlpha,np,0).r>0.0;}}}if(!near){return vec4<f32>(1000.0,0.0,0.0,0.0);}let d=homeClockDistance(title,q);if(d*scale>2.0){return vec4<f32>(d,0.0,0.0,0.0);}return vec4<f32>(homeClockField(title,q,d),-1.0);}if(g.r<=0.0){return vec4<f32>(1000.0,0.0,0.0,0.0);}let d=homeClockDistance(title,q);return vec4<f32>(homeClockField(title,q,d),g.r);}\n return vec4<f32>(g.x/scale,g.yzw);");}
 return s+"\n"+density+envelope+code+HOME_CLOCK_WGSL;
}
