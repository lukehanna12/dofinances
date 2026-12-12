// Independent, signed-out apex benchmark. Never submit credentials or mutations.
// Linux hosted runners use explicit real offscreen GPU attachments when
// their visible software swapchain is unavailable. Native hosts can run
// APEX_PERF_PRESENTATION=visible with precisely the same workload.
import assert from "node:assert/strict";
import {spawn,execFileSync} from "node:child_process";
import {mkdtempSync,readFileSync,existsSync,rmSync,writeFileSync,mkdirSync} from "node:fs";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {createHash} from "node:crypto";
import {PROJECT_SHOWCASE,publicProjectHref} from "../sites/_apex/assets/public-projects-catalog.js";
import {serveApex,assertApexPair,treeDigest} from "./apex-performance-fixture.mjs";
import {gpuTimestampObserver} from "./apex-lp26/gpu-timestamp-observer.mjs";
export const BASELINE="f05ba35119e78004ebae207fee31235879664361";
export const routes=Object.freeze([{id:"home",path:"/",kind:"home"},{id:"projects",path:"/projects",kind:"gallery"},{id:"signin",path:"/login",kind:"auth",inputs:2},{id:"signup",path:"/login?mode=signup",kind:"auth",inputs:3},...PROJECT_SHOWCASE.map(p=>({id:p.slug,path:publicProjectHref(p),kind:"detail"}))]);
export const documentRoutes=Object.freeze([{id:"verify",path:"/verify",kind:"document"},{id:"reset",path:"/reset",kind:"document"}]);
export const profiles=Object.freeze({
 desktop:{width:1280,height:900,deviceScaleFactor:1,mobile:false},
 phone:{width:390,height:844,deviceScaleFactor:3,mobile:true},
 tablet:{width:820,height:1100,deviceScaleFactor:2,mobile:true},
 wide:{width:3840,height:2160,deviceScaleFactor:1,mobile:false}
});
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const digest=b=>createHash("sha256").update(b).digest("hex");
const percentile=(xs,p)=>{const a=[...xs].sort((a,b)=>a-b);return a.length?a[Math.max(0,Math.ceil(a.length*p)-1)]:null;};
const metrics=values=>Object.fromEntries(values.metrics.map(x=>[x.name,x.value]));
const source=String.raw`
(()=>{
 const b={nonce:crypto.randomUUID(),submits:0,queue:null,paints:{},lcp:0,longTasks:[],errors:[],raf:[],cls:0,firstSubmitAfter:null,lastSubmitMs:0};
 Object.defineProperty(window,"__apexBench",{value:b});
 const requestAdapter=GPU.prototype.requestAdapter;
 GPU.prototype.requestAdapter=async function(...args){
   const adapter=await Reflect.apply(requestAdapter,this,args);
   if(adapter){
     const i=adapter.info;b.adapter={vendor:i.vendor,architecture:i.architecture,device:i.device,description:i.description,isFallbackAdapter:i.isFallbackAdapter,features:[...adapter.features]};
   }
   return adapter;
 };
 // Record real async pipeline creation, without modifying the descriptors
 // or waiting on a different promise in the application. Span includes
 // overlap and scheduling, not a claim of isolated compiler CPU time.
 b.pipelineCreations=[];
 for(const name of ["createRenderPipelineAsync","createComputePipelineAsync"]){
   const create=GPUDevice.prototype[name];
   GPUDevice.prototype[name]=function(...args){
     const entry={kind:name,started:performance.now(),finished:null,failed:false};
     b.pipelineCreations.push(entry);
     const promise=Reflect.apply(create,this,args);
     promise.then(()=>{entry.finished=performance.now();},()=>{entry.finished=performance.now();entry.failed=true;});
     return promise;
   };
 }
 const submit=GPUQueue.prototype.submit;
 GPUQueue.prototype.submit=function(...args){const v=Reflect.apply(submit,this,args);b.queue=this;b.submits++;b.lastSubmitMs=performance.now();if(b.firstSubmitAfter===0)b.firstSubmitAfter=b.lastSubmitMs;
   const transition=b.transition;
   if(transition&&transition.observeSubmission)transition.observeSubmission(this,b.lastSubmitMs);
   // Fence the actual first rendered response, not every later command
   // queued while the benchmark's requestAnimationFrame callback waited.
   // Ignore source-only submissions earlier in the same synchronous turn.
   const input=b.interaction;
   if(input&&!input.accepted){
     const submitted=b.lastSubmitMs,serial=b.submits;
     const completion=this.onSubmittedWorkDone().then(()=>performance.now());
     queueMicrotask(()=>{
       if(input!==b.interaction||input.accepted||serial!==b.submits||window.__dashboardWebGPU?.frameCount<=input.frame)return;
       input.accepted=true;input.submitted=submitted;
       completion.then(t=>{input.completed=t;});
     });
   }
   return v;};
 const observe=(type,fn)=>{try{new PerformanceObserver(list=>list.getEntries().forEach(fn)).observe({type,buffered:true});}catch{}};
 observe("paint",e=>b.paints[e.name]=e.startTime);
 observe("largest-contentful-paint",e=>b.lcp=e.startTime);
 observe("longtask",e=>b.longTasks.push(e.duration));
 observe("layout-shift",e=>{if(!e.hadRecentInput)b.cls+=e.value;});
 addEventListener("error",e=>{if(e.message)b.errors.push(e.message);});
 addEventListener("unhandledrejection",e=>b.errors.push(String(e.reason)));
 const ready=()=>{const a=window.__dashboardWebGPU;
   if(a?.status==="ready"&&b.gpuReady===undefined)b.gpuReady=performance.now();
   if(b.gpuReady===undefined&&a?.status!=="unavailable")requestAnimationFrame(ready);
 };
 requestAnimationFrame(ready);
})()
`;
const transportSource="\n// Only replace the unsupported Linux display transport. All real shaders,\n// native route-only/retained paths, material buffers, and scheduling run\n// with the original production flags. No fake WebGPU device or pixels.\n(()=>{\n const contexts=new Map(),get=HTMLCanvasElement.prototype.getContext;\n HTMLCanvasElement.prototype.getContext=function(type,...args){\n   if(type!==\"webgpu\")return Reflect.apply(get,this,[type,...args]);\n   if(contexts.has(this))return contexts.get(this);\n   const canvas=this;let cfg=null,texture=null;\n   const release=()=>{texture?.destroy();texture=null;};\n   const context={\n     canvas,\n     configure(options){release();cfg={...options};},\n     unconfigure(){release();cfg=null;},\n     getCurrentTexture(){\n       if(!cfg)throw Error(\"Unconfigured benchmark GPU transport\");\n       const width=Math.max(1,canvas.width),height=Math.max(1,canvas.height);\n       if(!texture||texture.width!==width||texture.height!==height){\n         release();texture=cfg.device.createTexture({label:\"Benchmark real render attachment \"+canvas.id,\n          size:[width,height,1],format:cfg.format,usage:(cfg.usage??GPUTextureUsage.RENDER_ATTACHMENT)|GPUTextureUsage.COPY_SRC});\n       }\n       return texture;\n     },\n     async proof(){\n       if(!texture||!cfg)throw Error(\"Unrendered transport attachment \"+canvas.id);\n       const t=texture,device=cfg.device,width=t.width,height=t.height,stride=Math.ceil(width*4/256)*256;\n       const read=device.createBuffer({size:stride*height,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});\n       try{\n         const enc=device.createCommandEncoder();enc.copyTextureToBuffer({texture:t},{buffer:read,bytesPerRow:stride,rowsPerImage:height},[width,height,1]);device.queue.submit([enc.finish()]);\n         await read.mapAsync(GPUMapMode.READ);const data=new Uint8Array(read.getMappedRange()),packed=new Uint8Array(width*height*4);let coverage=0,partial=0;\n         for(let y=0;y<height;y++){packed.set(data.subarray(y*stride,y*stride+width*4),y*width*4);for(let x=0;x<width;x++){const a=data[y*stride+x*4+3];coverage+=a>0;partial+=a>0&&a<255;}}\n         const sha=Array.from(new Uint8Array(await crypto.subtle.digest(\"SHA-256\",packed)),v=>v.toString(16).padStart(2,\"0\")).join(\"\");\n         return {width,height,coverage,partial,sha,format:cfg.format};\n       }finally{read.destroy();}\n     }\n   };contexts.set(canvas,context);return context;\n };\n window.__apexBench.transportProof=id=>{\n   const context=contexts.get(document.getElementById(id));if(!context)throw Error(\"Missing real GPU texture \"+id);return context.proof();\n };\n})()\n";
let chromePath=process.env.CHROME_BIN;
for(const name of ["google-chrome-stable","google-chrome","chromium","chromium-browser"]){if(chromePath)break;try{chromePath=execFileSync("which",[name],{encoding:"utf8"}).trim();}catch{}}
if(!chromePath&&existsSync("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"))chromePath="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
export async function browser(profileName,fn){
 assert.ok(chromePath,"Chrome required");
 const dir=mkdtempSync(join(tmpdir(),"apex-perf-")),p=profiles[profileName];
 const chrome=spawn(chromePath,[...(process.env.DISPLAY?[]:["--headless=new"]),"--no-sandbox","--disable-dev-shm-usage","--enable-unsafe-webgpu",...(process.platform==="linux"?["--use-webgpu-adapter=swiftshader","--use-angle=swiftshader","--enable-unsafe-swiftshader"]:[]),"--disable-features=BackForwardCache","--no-first-run","--remote-debugging-port=0","--window-size="+Math.max(1280,p.width)+","+Math.max(940,p.height),"--user-data-dir="+dir,"about:blank"],{stdio:"ignore",detached:process.platform!=="win32"});
 let socket;
 try{
  let port;for(let i=0;i<200;i++){if(existsSync(join(dir,"DevToolsActivePort"))){port=Number(readFileSync(join(dir,"DevToolsActivePort"),"utf8").split("\n")[0]);break;}if(chrome.exitCode!==null)throw Error("CI_BROWSER_STARTUP: Chrome exited");await delay(100);}
  if(!port)throw Error("CI_BROWSER_STARTUP: no DevTools port");
  const tab=await fetch("http://127.0.0.1:"+port+"/json/new?about:blank",{method:"PUT"}).then(r=>r.json());
  socket=new WebSocket(tab.webSocketDebuggerUrl);await new Promise((r,j)=>{socket.onopen=r;socket.onerror=j;});
  let seq=0;const pending=new Map();let bytes=0,requests=0,failed=[];
  socket.onmessage=event=>{const m=JSON.parse(event.data);
   if(m.method==="Network.loadingFinished"){bytes+=m.params.encodedDataLength;requests++;}
   if(m.method==="Network.responseReceived"&&m.params.response.status>=400)failed.push({status:m.params.response.status,url:m.params.response.url});
   const q=pending.get(m.id);if(!q)return;pending.delete(m.id);clearTimeout(q.timer);m.error?q.reject(Error(JSON.stringify(m.error))):q.resolve(m.result);
  };
  const cmd=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;const timer=setTimeout(()=>{pending.delete(id);reject(Error("CDP timeout "+method));},180000);pending.set(id,{resolve,reject,timer});socket.send(JSON.stringify({id,method,params}));});
  const js=async expression=>{const r=await cmd("Runtime.evaluate",{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;};
  await cmd("Page.enable");await cmd("Runtime.enable");await cmd("Network.enable");await cmd("Performance.enable");
  const presentation=process.env.APEX_PERF_PRESENTATION||"offscreen";
  assert.ok(["offscreen","transport","visible"].includes(presentation));
  await cmd("Page.addScriptToEvaluateOnNewDocument",{source:source+(presentation==="transport"?"\n;"+transportSource:"")+(process.env.APEX_PERF_GPU_TIMESTAMPS==="1"?"\n;"+gpuTimestampObserver:"")});
  await cmd("Emulation.setDeviceMetricsOverride",p);
  if(p.mobile){
   await cmd("Emulation.setUserAgentOverride",{userAgent:"Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0.0.0 Mobile Safari/537.36",platform:"Linux armv8l",userAgentMetadata:{brands:[{brand:"Chromium",version:"145"}],fullVersion:"145.0.0.0",platform:"Android",platformVersion:"15",architecture:"arm",model:"Pixel 9",mobile:true}});
   await cmd("Emulation.setTouchEmulationEnabled",{enabled:true,maxTouchPoints:5});
  }
  await cmd("Page.bringToFront");
  const ua=await js("navigator.userAgent");
  return await fn({cmd,js,ua,resetNetwork(){bytes=0;requests=0;failed=[];},network:()=>({encodedBytes:bytes,requests,httpErrors:failed})});
 }finally{
  try{socket?.close();}catch{}
  const terminate=signal=>{try{if(process.platform==="win32")chrome.kill(signal);else process.kill(-chrome.pid,signal);}catch{}};
  terminate("SIGTERM");
  await new Promise(r=>{if(chrome.exitCode!==null)return r();const t=setTimeout(r,2000);chrome.once("exit",()=>{clearTimeout(t);r();});});
  terminate("SIGKILL");await delay(150);
  try{rmSync(dir,{recursive:true,force:true,maxRetries:8,retryDelay:150});}catch(error){console.warn("Isolated profile cleanup: "+error.message);}
 }
}
export const readyCode=String.raw`
async (route,profile,expected,presentation)=>{
 const b=window.__apexBench,start=performance.now(),wait=ms=>new Promise(r=>setTimeout(r,ms));
 if(!b)throw Error("Benchmark observation missing");
 const eligible=()=>{
   const a=window.__dashboardWebGPU;
   if(a?.status==="fallback"||a?.status==="unavailable"||a?.errors?.length)throw Error(JSON.stringify(a));
   const offscreen=presentation==="offscreen";
   if(a?.status!=="ready"||document.body?.dataset.gpuScene!==(offscreen?"offscreen-proof":"ready")||document.querySelector("#cta6-mosaic")?.dataset.gpuPresentation!==(offscreen?"offscreen-ci":"visible-canvas"))return false;
   if(offscreen&&a.offscreenPixelProof?.[3]!==255)return false;
   if(a.activeOptics!==expected)throw Error("Unexpected optics "+a.activeOptics);
   if(innerWidth!==profile.width||devicePixelRatio!==profile.deviceScaleFactor||a.mosaicStream?.mobile!==profile.mobile)throw Error("Wrong device lattice");
   if(document.fonts.status!=="loaded"||!b.queue)return false;
   if(route.kind==="home")return a.track?.introComplete&&a.mosaicStream?.live>0&&a.studioLogoBackdrop?.icons>0&&window.__dofPublicRouter?.state==="home";
   if((offscreen?!(a.offscreenRouteFrames>0):document.body.dataset.authGpuScene!=="ready")||a.tiles!==0||!a.mosaicStream?.suspended)return false;
   if(route.kind==="auth"){const card=document.querySelector("[data-auth-glass-card]");return card&&getComputedStyle(card).opacity==="1"&&document.querySelectorAll("[data-auth-glass-input]").length===route.inputs&&a.authGlass?.count>0;}
   if(route.kind==="gallery")return !!document.querySelector(".public-projects-root.is-settled")&&document.querySelectorAll(".project-showcase-card").length===15&&a.projectGlass?.count>0;
   const hero=document.querySelector("[data-project-detail-hero]"),img=hero?.querySelector(".project-showcase-photo");
   return !!document.querySelector(".public-project-detail.is-settled")&&hero?.dataset.projectSlug===route.id&&img?.naturalWidth>0&&hero.classList.contains("is-photo-ready")&&Number(getComputedStyle(img).opacity)>.99&&a.projectGlass?.regions?.some(r=>r.slug===route.id&&r.artworkLayer>0&&r.artworkOpacity>.999)&&document.querySelector("[data-project-detail-clock]")?.hasAttribute("data-glass-text-ready");
 };
 while(!eligible()){if(performance.now()-start>90000)throw Error("Readiness timeout "+JSON.stringify({route,audit:window.__dashboardWebGPU,errors:b.errors}).slice(0,7000));await wait(30);}
 await b.queue.onSubmittedWorkDone();
 const a=window.__dashboardWebGPU,n=performance.getEntriesByType("navigation")[0],rs=performance.getEntriesByType("resource"),readyMs=performance.now();
 const compiled=b.pipelineCreations.filter(p=>!p.failed&&Number.isFinite(p.finished));
 const pipelineCompilation=compiled.length&&compiled.length===b.pipelineCreations.length?{count:compiled.length,spanMs:Math.max(...compiled.map(p=>p.finished))-Math.min(...compiled.map(p=>p.started)),entries:compiled}:null;
 return {documentIdentity:b.nonce,pipelineCompilation,readyMs,gpuReadyMs:b.gpuReady??readyMs,paints:b.paints,lcpMs:b.lcp,cls:b.cls,domContentLoadedMs:n.domContentLoadedEventEnd,ttfbMs:n.responseStart,loadMs:n.loadEventEnd,resources:rs.length,resourceTransferBytes:rs.reduce((n,r)=>n+r.transferSize,0),resourceDecodedBytes:rs.reduce((n,r)=>n+r.decodedBodySize,0),startup:a.startupTimings,output:a.outputLattice,source:a.sourceLattice,optics:a.activeOptics,lp26:a.apexLP26??null,presentation,glassRenderer:a.glassRenderer,half:a.nativeHalfConversion,tiles:a.tiles,storage:a.streamStorage,optionalPipelineState:{routeFirst:a.apexRouteFirst??false,startupModule:a.apexLP26?.startupModule??null,homeReady:a.apexDeferredHomeReady??false,homeWaits:a.apexDeferredHomeWaits??0,jointReady:a.apexDeferredJointReady??false,jointError:a.apexDeferredJointError??a.apexOptionalJointError??null,routeDeferred:a.apexOptionalRouteDeferred??false,routeReady:a.apexOptionalRouteReady??false,routeError:a.apexOptionalRouteError??null,jointDeferred:a.apexOptionalJointDeferred??false,optionalJointReady:a.apexOptionalJointReady??false},errors:b.errors};
}
`;
const workloadCode=String.raw`
async (route,workload="standard")=>{
 const b=window.__apexBench,a=()=>window.__dashboardWebGPU,intervals=[],wait=ms=>new Promise(r=>setTimeout(r,ms)),raf=()=>new Promise(r=>requestAnimationFrame(r));
 const before={frames:a().frameCount,submits:b.submits,longTasks:b.longTasks.length,duplicateMutations:a().redundantInternalMutations??0,stableCacheSkips:a().apexAuthCache?.skipped??0,t:performance.now()};
 let protocol="standard-v1";
 let last=await raf();while(performance.now()-before.t<1000||(route.kind==="home"&&a().frameCount-before.frames<3&&performance.now()-before.t<30000)){const t=await raf();intervals.push(t-last);last=t;}
 await b.queue.onSubmittedWorkDone();
 const steady={elapsedMs:performance.now()-before.t,frames:a().frameCount-before.frames,submits:b.submits-before.submits,rafMs:intervals,longTasks:b.longTasks.slice(before.longTasks)};
 const events=[];
 async function sample(action,actionName="interaction"){
  await b.queue.onSubmittedWorkDone();const start=performance.now(),frame=a().frameCount,submit=b.submits;
  const input={frame,accepted:false,submitted:null,completed:null};b.interaction=input;b.firstSubmitAfter=0;
  try{
   action();
   while(input.completed===null){if(performance.now()-start>15000)throw Error("No rendered response "+JSON.stringify({route:route.id,frame,submit,current:a(),submits:b.submits}).slice(0,3000));await raf();}
   // Preserve the historical late-fence observation separately. It is
   // diagnostic only; completeMs now measures the first actual frame.
   await b.queue.onSubmittedWorkDone();
   const scroll=document.getElementById("public-route-content"),project=scroll?.querySelector(".public-projects-root");
   const actual=scroll?.scrollTop,authScroll=route.kind==="auth";
   const presented=authScroll?a().authBackdropScrollTopCSS:Number.parseFloat(project?.style.getPropertyValue("--project-presented-scroll"));
   const canvasTop=authScroll?document.getElementById("dashboard-auth-glass-scene")?.getBoundingClientRect().top:null;
   const canvasMatched=!authScroll||(Number.isFinite(canvasTop)&&Number.isFinite(a().authBackdropCanvasTopCSS)&&Math.abs(canvasTop-a().authBackdropCanvasTopCSS)<=1);
   events.push({action:actionName,submitMs:input.submitted-start,completeMs:input.completed-start,lateFenceMs:performance.now()-start,frames:a().frameCount-frame,
     ...(actionName.startsWith("scroll:")?{scrollTop:actual,presentedScroll:presented,synchronized:Number.isFinite(actual)&&Number.isFinite(presented)&&Math.abs(actual-presented)<=1&&canvasMatched,...(authScroll?{canvasTop,submittedCanvasTop:a().authBackdropCanvasTopCSS}: {})}:{})});
  }finally{b.interaction=null;b.firstSubmitAfter=null;}
 }
 if(route.kind==="home"){
  const touch=matchMedia("(pointer:coarse)").matches;
  function position(){const tile=[...document.querySelectorAll("[data-mosaic-key][data-home-project-icon]")].find(n=>{const r=n.getBoundingClientRect();return n.dataset.mosaicInteractive==="true"&&r.left>=0&&r.right<=innerWidth&&r.top>=44&&r.bottom<=innerHeight;});
   if(!tile)throw Error("No visible mosaic icon");const r=tile.getBoundingClientRect();return {clientX:r.x+r.width/2,clientY:r.y+r.height/2};}
  for(let i=0;i<3;i++){
   const p=position();
   await sample(()=>window.dispatchEvent(new PointerEvent(touch?"pointerdown":"pointermove",{...p,pointerId:17,pointerType:touch?"touch":"mouse",isPrimary:true,button:0,bubbles:true})));
   await sample(()=>window.dispatchEvent(new PointerEvent(touch?"pointercancel":"pointermove",{clientX:1,clientY:1,pointerId:17,pointerType:touch?"touch":"mouse",isPrimary:true,bubbles:true})));
  }
 }else{
  const scroll=document.getElementById("public-route-content"),max=Math.max(0,scroll.scrollHeight-scroll.clientHeight);
  if(route.kind==="gallery"&&workload==="gallery-hover"){
   const targets=[...document.querySelectorAll(".project-showcase-card")].map(n=>n.getBoundingClientRect()).filter(r=>r.top>=80&&r.bottom<innerHeight-10);
   if(!targets.length)throw Error("No visible card for hover workload");
   for(let i=0;i<3;i++){
    const r=targets[i%targets.length];
    await sample(()=>window.dispatchEvent(new PointerEvent("pointermove",{clientX:r.x+r.width*.5,clientY:r.y+r.height*.45,pointerType:"mouse",bubbles:true})));
    await sample(()=>window.dispatchEvent(new PointerEvent("pointermove",{clientX:1,clientY:1,pointerType:"mouse",bubbles:true})));
   }
  }else if(max>=12&&!(route.kind==="auth"&&workload==="auth-focus")){protocol=route.kind==="auth"?"native-auth-scroll-v1":"native-scroll-v1";for(const fraction of [.2,.4,.6,.8,.4,0])await sample(()=>{scroll.scrollTop=Math.min(max,Math.round(max*fraction));},"scroll:"+fraction);}
  else if(route.kind==="auth"){
   const inputs=[...document.querySelectorAll("[data-auth-glass-input]")];for(let i=0;i<6;i++)await sample(()=>{const input=inputs[i%inputs.length],r=input.getBoundingClientRect();input.focus({preventScroll:true});window.dispatchEvent(new PointerEvent("pointermove",{clientX:r.x+r.width/2,clientY:r.y+r.height/2,pointerType:"mouse",bubbles:true}));},"focus:"+(i%inputs.length));
  }else{
   const controls=[...document.querySelectorAll("[data-public-project-glass]")].filter(n=>{const r=n.getBoundingClientRect();return r.width&&r.height&&r.bottom>0&&r.top<innerHeight});
   if(!controls.length)throw Error("No visible route controls");
   for(let i=0;i<6;i++)await sample(()=>{const n=controls[i%controls.length],r=n.getBoundingClientRect();window.dispatchEvent(new PointerEvent("pointermove",{clientX:r.x+r.width/2,clientY:r.y+r.height/2,pointerType:"mouse",bubbles:true}));});
  }
 }
 return {protocol,steady,events,errors:b.errors,auditErrors:a().errors,finalFrames:a().frameCount,redundantInternalMutations:(a().redundantInternalMutations??0)-before.duplicateMutations,exactStableCacheSkips:(a().apexAuthCache?.skipped??0)-before.stableCacheSkips,retained:a().projectRetained??null,authCache:a().apexAuthCache??null};
}
`;
export async function runOne(context,origin,route,profileName,trial,cache,expected){
 const {cmd,js}=context,p=profiles[profileName],presentation=process.env.APEX_PERF_PRESENTATION||"offscreen",target=new URL(origin+route.path);
 if(route.kind!=="document"&&presentation==="offscreen"){target.searchParams.set("webgpu-offscreen-ci","1");target.searchParams.set("glass-source-proof","1");target.searchParams.set("mosaic-route-proof","1");}
 if(route.kind!=="document"&&expected==="lp26"&&process.env.APEX_PERF_KERNEL)target.searchParams.set("apex-lp26-kernel",process.env.APEX_PERF_KERNEL);
 const url=target.href,prior=await js("window.__apexBench?.nonce??null");
 context.resetNetwork();
 const start=cache==="warm"?await cmd("Page.reload",{ignoreCache:false}):await cmd("Page.navigate",{url});assert.ok(!start.errorText,start.errorText);
 // Wait for this exact document, not the last page or its GPU state.
 const time=Date.now();while(true){try{if(await js("location.href==="+JSON.stringify(url)+"&&!!window.__apexBench&&window.__apexBench.nonce!=="+JSON.stringify(prior)+"&&!!document.body"))break;}catch{}if(Date.now()-time>30000)throw Error("Navigation failed "+url);await delay(75);}
 const startup=route.kind==="document"?await js(`(async()=>{await new Promise(resolve=>{if(document.readyState==="complete")resolve();else addEventListener("load",resolve,{once:true});});await document.fonts.ready;const b=window.__apexBench,n=performance.getEntriesByType("navigation")[0];return {documentIdentity:b.nonce,readyMs:performance.now(),paints:b.paints,lcpMs:b.lcp,cls:b.cls,domContentLoadedMs:n.domContentLoadedEventEnd,ttfbMs:n.responseStart,loadMs:n.loadEventEnd,errors:b.errors,documentOnly:true,title:document.title};})()`):await js("("+readyCode+")("+JSON.stringify(route)+","+JSON.stringify(p)+","+JSON.stringify(expected)+","+JSON.stringify(presentation)+")");
 console.log("APEX_PERF_STARTUP "+JSON.stringify({route:route.id,profile:profileName,trial,cache,expected,startup}));
 assert.deepEqual(startup.errors,[]);
 if(route.kind!=="document")assert.ok(Number.isFinite(startup.gpuReadyMs)&&startup.readyMs>=startup.gpuReadyMs);
 const network=context.network();
 const adapter=await js("window.__apexBench.adapter");
 if(route.kind!=="document"&&presentation==="visible")assert.ok(adapter&&adapter.isFallbackAdapter!==true&&!/swiftshader|llvmpipe|software/i.test(JSON.stringify(adapter)),"Hardware GPU required: "+JSON.stringify(adapter));
 startup.adapter=adapter;
 if(process.env.APEX_PERF_MODE==="startup"||route.kind==="document"){
   const values={route:route.id,path:route.path,profile:profileName,trial,cache,origin,ua:context.ua,startup,network,measurementScope:"startup-only",summary:{readyMs:startup.readyMs,gpuReadyMs:startup.gpuReadyMs??null,networkBytes:network.encodedBytes}};
   console.log("APEX_PERF "+JSON.stringify(values));return values;
 }
 const pixelProof=presentation==="transport"?await js("window.__apexBench.transportProof("+JSON.stringify(route.kind==="home"?"dashboard-webgpu-scene":"dashboard-auth-glass-scene")+")"):presentation==="offscreen"&&route.kind!=="home"?await js("window.__dashboardGpuControls.mosaicRoutePixelProof()"):null;
 if(pixelProof)assert.ok(pixelProof.coverage>0&&(route.kind==="home"?pixelProof.coverage===pixelProof.width*pixelProof.height:pixelProof.coverage<=pixelProof.width*pixelProof.height),JSON.stringify(pixelProof));
 console.log("APEX_PERF_PIXEL "+JSON.stringify({route:route.id,profile:profileName,trial,cache,expected,pixelProof}));
 const m0=metrics(await cmd("Performance.getMetrics"));
 const work=await js("("+workloadCode+")("+JSON.stringify(route)+","+JSON.stringify(process.env.APEX_PERF_WORKLOAD||"standard")+")"),m1=metrics(await cmd("Performance.getMetrics"));
 let gpuTiming=null,gpuWorkload=null;
 if(process.env.APEX_PERF_GPU_TIMESTAMPS==="1"){
   await js("window.__apexBench.startGpuTiming()");
   const diagnostic=await js("("+workloadCode+")("+JSON.stringify(route)+","+JSON.stringify(process.env.APEX_PERF_WORKLOAD||"standard")+")");
   gpuWorkload={protocol:diagnostic.protocol,events:diagnostic.events,redundantInternalMutations:diagnostic.redundantInternalMutations,exactStableCacheSkips:diagnostic.exactStableCacheSkips,steady:diagnostic.steady};
   gpuTiming=await js("window.__apexBench.finishGpuTiming()");
   assert.ok(diagnostic.finalFrames>work.finalFrames,"Diagnostic must render new frames");
   assert.ok(!gpuTiming.truncated&&gpuTiming.renderedFrames>0&&gpuTiming.totalGpuPassMs>0,JSON.stringify({route:route.id,renderedFrames:gpuTiming.renderedFrames,ms:gpuTiming.totalGpuPassMs,truncated:gpuTiming.truncated}));
 }
 assert.deepEqual(work.auditErrors,[]);assert.ok(work.events.length>=3);
 const pipelineCompilationPostWorkload=await js(`(async()=>{const b=window.__apexBench,deadline=performance.now()+10000;while(b.pipelineCreations.some(p=>!p.failed&&!Number.isFinite(p.finished))&&performance.now()<deadline)await new Promise(r=>setTimeout(r,25));const entries=b.pipelineCreations;const done=entries.filter(p=>!p.failed&&Number.isFinite(p.finished));return done.length&&done.length===entries.length?{count:done.length,spanMs:Math.max(...done.map(p=>p.finished))-Math.min(...done.map(p=>p.started)),entries:done}:null;})()`);
 const values={route:route.id,path:route.path,profile:profileName,trial,cache,origin,ua:context.ua,startup,network,work,pixelProof,gpuTiming,gpuWorkload,pipelineCompilationPostWorkload,
   summary:{readyMs:startup.readyMs,gpuReadyMs:startup.gpuReadyMs,lateFenceP95Ms:percentile(work.events.map(x=>x.lateFenceMs),.95),gpuPassMsPerFrame:gpuTiming?gpuTiming.totalGpuPassMs/gpuTiming.renderedFrames:null,rafP50Ms:percentile(work.steady.rafMs,.5),rafP95Ms:percentile(work.steady.rafMs,.95),completedFramesPerSecond:route.kind==="home"&&work.steady.frames>=3?work.steady.frames*1000/work.steady.elapsedMs:null,interactionP50Ms:percentile(work.events.map(x=>x.completeMs),.5),interactionP95Ms:percentile(work.events.map(x=>x.completeMs),.95),scriptMs:(m1.ScriptDuration-m0.ScriptDuration)*1000,taskMs:(m1.TaskDuration-m0.TaskDuration)*1000,layoutMs:(m1.LayoutDuration-m0.LayoutDuration)*1000,heapBytes:m1.JSHeapUsedSize,networkBytes:network.encodedBytes}};
 console.log("APEX_PERF "+JSON.stringify({...values,work:{...work,steady:{...work.steady,rafMs:undefined}}}));
 return values;
}
async function main(){
 const profile=process.env.APEX_PERF_PROFILE||"desktop",origin=(process.env.APEX_PERF_ORIGIN||"https://dofinances.com").replace(/\/$/,""),expected=process.env.APEX_PERF_OPTICS||"home",lane=Number(process.env.APEX_PERF_LANE||0),lanes=Number(process.env.APEX_PERF_LANES||1),repeats=Number(process.env.APEX_PERF_REPEATS||3);
 assert.ok(profiles[profile]&&Number.isInteger(lane)&&lane>=0&&lane<lanes&&Number.isInteger(repeats)&&repeats>=1);
 assert.ok(origin==="https://dofinances.com"||/^http:\/\/127\.0\.0\.1:\d+$/.test(origin),"Apex only");
 const selected=(process.env.APEX_PERF_MODE==="startup"?[...routes,...documentRoutes]:routes).filter((r,i)=>i%lanes===lane&&(!process.env.APEX_PERF_ROUTE||process.env.APEX_PERF_ROUTE.split(",").includes(r.id)));
 assert.ok(selected.length,"Empty route shard");
 const results=[],failures=[],out=resolve(process.env.APEX_PERF_OUTPUT||"apex-performance.json"),paired=!!process.env.APEX_PERF_PAIR_DIR;
 let fixtures=[],documentSources=null;
 if(paired){
  const root=resolve(process.env.APEX_PERF_PAIR_DIR),pair=assertApexPair(root);
  if(selected.some(r=>r.kind==="document")){
   const records=dir=>Object.fromEntries([...documentRoutes.map(r=>r.id), "assets/site-foundation.css","assets/account-security.css"].map(p=>[p,p.includes("/")?digest(readFileSync(join(dir,p))):treeDigest(join(dir,p))]));
   const baseline=records(pair.baseline),candidate=records(pair.candidate);
   assert.deepEqual(candidate,baseline,"Account-security document inputs changed");
   documentSources={baseline,candidate};
  }
  fixtures=await Promise.all([serveApex(join(root,"baseline"),join(root,"artwork")),serveApex(join(root,"candidate"),join(root,"artwork"))]);
 }
 mkdirSync(resolve(out,".."),{recursive:true});
 const flush=()=>writeFileSync(out,JSON.stringify({baseline:BASELINE,revision:process.env.GITHUB_SHA||null,artifacts:fixtures.map(f=>({sha256:f.artifactSHA256,artwork:f.artworkSHA256})),profile,lane,lanes,repeats,expected,paired,workload:process.env.APEX_PERF_WORKLOAD||"standard",measurementScope:process.env.APEX_PERF_MODE==="startup"?"startup-only":"full",documentSources,interactionClock:"first-rendered-submission-fence-v1",platform:process.platform,chrome:execFileSync(chromePath,["--version"],{encoding:"utf8"}).trim(),results,failures},null,2)+"\n");
 try{
  for(const route of selected)for(let trial=0;trial<repeats;trial++){
   const variants=paired?(trial%2?[1,0]:[0,1]):[0];
   for(const variant of variants){
    const selectedOrigin=paired?fixtures[variant].origin:origin,selectedOptics=paired?(variant?"lp26":"home"):expected;
    try{await browser(profile,async ctx=>{for(const cache of ["cold","warm"]){const result=await runOne(ctx,selectedOrigin,route,profile,trial,cache,selectedOptics);result.variant=paired?(variant?"candidate":"baseline"):selectedOptics;results.push(result);flush();}});}
    catch(error){failures.push({route:route.id,trial,variant:paired?(variant?"candidate":"baseline"):selectedOptics,error:String(error.stack||error)});console.error("APEX_PERF_FAILURE "+JSON.stringify(failures.at(-1)).slice(0,5000));flush();}
   }
  }
 }finally{flush();await Promise.all(fixtures.map(f=>f.close()));}
 assert.equal(failures.length,0,JSON.stringify(failures.map(f=>({...f,error:f.error.slice(0,500)}))));assert.equal(results.length,selected.length*repeats*2*(paired?2:1));
}
if(process.argv[1]?.endsWith("benchmark-apex-performance.mjs"))await main();
