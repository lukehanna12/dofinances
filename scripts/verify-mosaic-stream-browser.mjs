/* Real promoted landing attachment. No fake GPU readiness or optical pixels. */
import assert from "node:assert/strict";
import {createCommandTransport,observeUntil,pageEvaluationError,browserDiagnostics} from "./ci/browser-observation.mjs";
import {createServer} from "node:http";
import {spawn,execFileSync} from "node:child_process";
import {cpSync,readFileSync,existsSync,mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join,resolve,extname} from "node:path";
import {fileURLToPath} from "node:url";
import {promoteLanding} from "./promote-studio-landing.mjs";
import {createMosaicArrangement,createMosaicWindow,streamFadeCount,streamFadeColumn,streamOpacity} from "../sites/_apex/assets/home-dashboard/dashboard-mosaic-stream.js";
import {mosaicViewportLayout} from "../sites/_apex/assets/home-dashboard/dashboard-mosaic-lifecycle.js";
import {PROJECT_SHOWCASE,sortHomeProjectShowcase,publicProjectIconSource} from "../sites/_apex/assets/public-projects-catalog.js";
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const scenario=process.env.DOFINANCES_MOSAIC_CASE||"all";
const externalOrigin=process.env.DOFINANCES_MOSAIC_ORIGIN||"";
const studio=scenario==="studio";
assert.ok(["all","lifecycle","wide","desktop","iphone","android","tablet","routes","login","studio","default-optics"].includes(scenario),"Unknown mosaic scenario");
const covers=name=>scenario==="all"||scenario===name;
const built=resolve(fileURLToPath(new URL("../dist/",import.meta.url)));
const work=mkdtempSync(join(tmpdir(),"dof-mosaic-proof-"));
const root=join(work,"apex"),profile=join(work,"profile");
let chrome,socket,server;
const mime={".html":"text/html; charset=utf-8",".css":"text/css",".js":"text/javascript",".mjs":"text/javascript",".json":"application/json",".wgsl":"text/plain",".svg":"image/svg+xml",".avif":"image/avif",".webp":"image/webp",".woff2":"font/woff2",".png":"image/png",".jpg":"image/jpeg",".wasm":"application/wasm"};
try{
 if(!externalOrigin){
 if(!studio){cpSync(fileURLToPath(new URL("../sites/_apex",import.meta.url)),root,{recursive:true});promoteLanding(root);}
 else assert.ok(existsSync(join(built,"landing-page.html")),"Exact Studio package required");
 server=createServer((req,res)=>{
  const path=new URL(req.url,"http://127.0.0.1").pathname;
  if(path==="/favicon.ico"){res.writeHead(204);res.end();return;}
  // The source fixture serves the real persistent shell for registered
  // routes and the exact built login assets only in the built scenario.
  const direct=path==="/login"||path==="/projects"||/^\/projects\/[a-z0-9-]+$/.test(path);
  let file=studio?resolve(built,"."+(["/landing-page","/canvas","/project-template","/themes"].includes(path)?path+".html":path)):resolve(root,"."+((path==="/"||direct)?"/index.html":path));
  if(!studio&&path.startsWith("/project-artwork/"))file=join(root,"assets/project-art/terminal-scalars-liquid-symmetry.v3.webp");
  if(!existsSync(file)&&scenario==="login"&&path.startsWith("/assets/"))file=resolve(built,"."+path);
  if(!file.startsWith(root+"/")&&!file.startsWith(built+"/")){res.writeHead(403);res.end();return;}
  try{
    let bytes=readFileSync(file);
    if(direct&&!studio)bytes=Buffer.from(bytes.toString("utf8").replace('<body class="public-home"','<body data-public-route="leaving" data-direct-login="true" class="public-home"'));
    res.writeHead(200,{"Content-Type":mime[extname(file)]||"application/octet-stream","Cache-Control":"no-store"});res.end(bytes);
  }
  catch{res.writeHead(404);res.end("Not found");}
 });
 await new Promise((r,j)=>{server.once("error",j);server.listen(0,"127.0.0.1",r);});
 }
 let binary=process.env.CHROME_BIN;
 for(const name of ["google-chrome-stable","google-chrome","chromium","chromium-browser"]){
   if(binary)break;try{binary=execFileSync("which",[name],{encoding:"utf8"}).trim();}catch{}
 }
 const mac="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
 if(!binary&&existsSync(mac))binary=mac;
 assert.ok(binary,"Chrome required");
 chrome=spawn(binary,["--headless=new","--no-sandbox","--disable-dev-shm-usage","--enable-unsafe-webgpu",...(process.platform==="linux"?["--use-webgpu-adapter=swiftshader","--use-angle=swiftshader","--enable-unsafe-swiftshader"]:[]),"--no-first-run","--remote-debugging-port=0","--window-size=1280,900","--user-data-dir="+profile,"about:blank"],{stdio:"ignore",detached:true});
 let port;
 for(let i=0;i<150;i++){if(existsSync(join(profile,"DevToolsActivePort"))){port=+readFileSync(join(profile,"DevToolsActivePort"),"utf8").split("\n")[0];break;}if(chrome.exitCode!==null)throw Error("CI_BROWSER_STARTUP: Chrome exited");await wait(100);}
 if(!port)throw Error("CI_BROWSER_STARTUP: no DevTools port");
 const tab=await fetch("http://127.0.0.1:"+port+"/json/new?about:blank",{method:"PUT"}).then(r=>r.json());
 socket=new WebSocket(tab.webSocketDebuggerUrl);
 await new Promise((r,j)=>{socket.onopen=r;socket.onerror=j;});
 const {command:cmd}=createCommandTransport(socket);
 const diagnostics=browserDiagnostics(socket);
 const js=async expression=>{const r=await cmd("Runtime.evaluate",{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw pageEvaluationError(r.exceptionDetails);return r.result.value;};
 const until=async(expr,label,timeout=90000)=>{
   try{return await observeUntil(()=>js(expr),label,{attempts:Math.ceil(timeout/120)+1,interval:120,deadlineMs:timeout,onFailure:evidence=>console.error("CI_OBSERVATION "+JSON.stringify(evidence))});}
   catch(error){console.error("CI_BROWSER_DIAGNOSTICS "+JSON.stringify(diagnostics.snapshot()));try{console.error("Mosaic observation diagnostic "+JSON.stringify(await js('({url:location.href,ready:document.readyState,body:document.body?.dataset,bootSources:!!window.__dofGlassStartupSources,audit:window.__dashboardWebGPU,root:document.querySelector("#cta6-mosaic")?.dataset})')).slice(0,9000));}catch(diagnostic){console.error("Mosaic diagnostic unavailable",diagnostic.message);}throw error;}
 };
 const resize=async(width,height,{mobile=false,dpr=1}={})=>{
   await cmd("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:dpr,mobile});
   await until('innerWidth==='+width+'&&window.__dashboardWebGPU?.outputLattice?.width==='+Math.floor(width*dpr)+'&&window.__dashboardWebGPU?.resizePending!==true&&window.__dashboardWebGPU?.mosaicStream?.tracks>0',"resize "+width);
 };
 const snap=()=>js(`(()=>{
   const a=window.__dashboardWebGPU,r=document.querySelector("#cta6-mosaic");
   return {width:innerWidth,height:a.sceneCSSHeight,audit:a.mosaicStream,tiles:a.tiles,draw:a.homeDrawCull,storage:a.storageBufferAllocations,storageBytes:a.streamStorage,emission:a.streamEmission,
     build:a.streamMembershipBuilds||0,measurements:a.streamLayoutMeasurements||0,geometryReuse:a.streamGeometryReuses||0,ready:a.status,errors:a.errors,phase:a.track.elapsed,render:a.homeGpuCompletionMs,
     startup:a.startupTimings,coverage:a.glassSilhouettes?.coverageCapacity,
     cells:[...r.querySelectorAll(".cta6-tile")].map(n=>({key:n.dataset.mosaicKey,icon:n.dataset.homeProjectIcon||null,identity:n.__streamTestIdentity??=(++window.__streamTestSequence),surface:!!n.querySelector(".studio-surface-light"),rect:(()=>{const r=n.getBoundingClientRect();return [r.x,r.y,r.width,r.height]})(),size:parseFloat(n.style.width),radius:parseFloat(getComputedStyle(n).borderTopLeftRadius),linkRadius:n.querySelector("[data-home-project-link]")?parseFloat(getComputedStyle(n.querySelector("[data-home-project-link]")).borderTopLeftRadius):null}))};
 })()`);
 const ids=sortHomeProjectShowcase(PROJECT_SHOWCASE).filter(p=>publicProjectIconSource(p.slug)).map(p=>p.slug);
 const planner=createMosaicWindow(createMosaicArrangement(ids));
 function verify(s){
   assert.equal(s.ready,"ready",JSON.stringify(s.errors));
   assert.deepEqual(s.errors,[]);
   assert.ok(s.audit&&s.draw);
   const l=mosaicViewportLayout(s.width,s.audit.mobile),f=planner.update(l,s.height,s.audit.phase,{verticalGuard:l.guard});
   assert.equal(s.audit.tracks,l.visible.count);
   assert.equal(s.audit.contributingTracks,l.contributing.count);
   assert.equal(s.tiles,f.visible.length,JSON.stringify(s));
   assert.equal(s.cells.length,s.tiles);
   assert.ok(s.draw.submitted<=s.tiles);
   assert.equal(s.audit.created-s.audit.retired,s.tiles);
   assert.equal(new Set(s.cells.map(c=>c.key)).size,s.tiles);
   assert.deepEqual(s.cells.map(c=>[c.key,c.icon]).sort(),f.visible.map(d=>[d.key,d.icon]).sort());
   assert.ok(s.cells.every(c=>c.icon!==null||!c.surface));
 }
 await cmd("Page.enable");await cmd("Runtime.enable");await cmd("Network.enable");await cmd("Network.setCacheDisabled",{cacheDisabled:true});
 const origin=externalOrigin||"http://127.0.0.1:"+server.address().port;
 const query="?webgpu-offscreen-ci=1&glass-source-proof=1&mosaic-clock-proof=1&mosaic-route-proof=1"+(externalOrigin&&process.env.GITHUB_SHA?"&release="+encodeURIComponent(process.env.GITHUB_SHA):"");
 async function homeStart(path="/",width=390,height=800){
   await cmd("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"reduce"}]});
   await cmd("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:false});
   diagnostics.reset();
   await cmd("Page.navigate",{url:origin+path+query});
   await until('location.href==='+JSON.stringify(origin+path+query)+'&&window.__dashboardWebGPU?.status==="ready"&&window.__dashboardWebGPU?.mosaicStream',"startup "+path);
   assert.equal(await js("window.__dashboardWebGPU.offscreenPixelProof[3]"),255);
   assert.equal(await js('document.querySelector("#cta6-mosaic").dataset.mosaicStreaming'),"true","Default path must stream without query opt-in");
   await js("window.__streamTestSequence=0");
 }
 if(covers("lifecycle")){
 await homeStart();
 const narrow=await snap();verify(narrow);
 assert.ok(narrow.tiles<53&&narrow.draw.submitted<=narrow.tiles);
 console.log("NARROW "+JSON.stringify({...narrow,cells:undefined}));
 await resize(1280,900);
 const desktop=await snap();verify(desktop);
 assert.ok(desktop.tiles>narrow.tiles);
 const before=new Map(narrow.cells.map(c=>[c.key,c]));
 for(const c of desktop.cells)if(before.has(c.key))assert.equal(c.identity,before.get(c.key).identity,"retained DOM identity");
 console.log("DESKTOP "+JSON.stringify({...desktop,cells:undefined}));
 // Exercise >11 physical tracks, without creating all the logical tracks.
 await resize(1920,900);
 const wide=await snap();verify(wide);
 assert.ok(wide.audit.tracks>11&&wide.tiles>desktop.tiles);
 console.log("WIDE "+JSON.stringify({...wide,cells:undefined}));
 await resize(390,800);
 const back=await snap();verify(back);
 assert.equal(back.tiles,narrow.tiles);
 const original=new Map(narrow.cells.map(c=>[c.key,c]));
 for(const c of back.cells)assert.equal(c.identity,original.get(c.key).identity,"shrink/grow retained the same node");
 await cmd("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"no-preference"}]});
 await js('window.dispatchEvent(new Event("resize"))');
 // Exercise ordinary real motion first, then seek close to the row
 // boundary in explicit proof mode. The actual clock must carry both
 // sides of the wrap; never change the production track speed.
 await until('window.__dashboardWebGPU?.mosaicStream?.phase>.015',"ordinary actual motion",90000);
 const motionBefore=await snap();assert.ok(motionBefore.audit.phase>0&&motionBefore.audit.phase<1);
 await js("window.__dashboardGpuControls.seekMosaicPhaseForProof(.94)");
 await until('window.__dashboardWebGPU?.mosaicStream?.phase>=.94&&window.__dashboardWebGPU?.mosaicStream?.phase<1',"pre-wrap actual frame",90000);
 const preWrap=await snap();verify(preWrap);
 await until('window.__dashboardWebGPU?.mosaicStream?.phase>1.05',"actual motion crossed first wrap",90000);
 const moved=await snap();verify(moved);
 assert.ok(moved.cells.some(c=>Number(c.key.split(":")[0])>=7));
 assert.ok(moved.audit.created>back.audit.created&&moved.audit.retired>back.audit.retired);
 assert.equal(moved.storage,back.storage,"Row turnover must reuse reserved GPU storage");
 assert.ok(moved.geometryReuse>back.geometryReuse,"Retained square geometry is reused");
 assert.ok(moved.measurements-back.measurements<moved.geometryReuse-back.geometryReuse,"Do not remeasure every retained node at each turnover");
 console.log("WRAP "+JSON.stringify({...moved,cells:undefined}));
 // Real dismissal events use the original renderer and worker state
 // transitions. The fixture does not substitute a fake route or GPU.
 await js('window.dispatchEvent(new CustomEvent("dofinances:home-dismiss",{detail:{durationMs:0}}))');
 await until('window.__dashboardWebGPU?.mosaicStream?.suspended===true&&window.__dashboardWebGPU?.tiles===0&&document.querySelectorAll("#cta6-mosaic .cta6-tile").length===0',"settled dismissal releases tile resources");
 const dormant=await snap();
 assert.equal(dormant.audit.live,0);assert.equal(dormant.draw.submitted,0);
 assert.equal(dormant.audit.created,dormant.audit.retired);
 assert.equal(dormant.storageBytes.active,dormant.storageBytes.allocated,"Dormant buffers contain route lanes only");
 assert.equal(dormant.emission?.allocated??0,0);
 assert.equal(dormant.audit.assetCache,moved.audit.assetCache);
 const oldBuilds=dormant.audit.descriptorBuilds;
 await js('window.dispatchEvent(new Event("resize"))');
 await wait(300);
 assert.equal((await snap()).audit.descriptorBuilds,oldBuilds,"No generation in dormant Home");
 await js('window.dispatchEvent(new CustomEvent("dofinances:home-restore",{detail:{durationMs:0}}))');
 await until('window.__dashboardWebGPU?.mosaicStream?.live>0&&!window.__dashboardWebGPU?.mosaicStream?.suspended',"reverse dismissal restores stream");
 verify(await snap());
 console.log("PASS: real promoted GPU, dynamic narrow/desktop/wide membership, retained identities, continuous logical rows, dormant release and restoration");
 }

 if(covers("wide")){
   await homeStart("/",390,800);
   await until('window.__dashboardWebGPU?.track?.introComplete',"stationary narrow optics");
   const narrow=await snap();verify(narrow);
   const initial=await js("window.__dashboardGpuControls.mosaicCoverageProof()");
   await resize(1280,900);
   await until('window.__dashboardWebGPU?.homeDrawCull?.transparent>0',"guard-only draw candidates");
   const cull=await js("window.__dashboardGpuControls.mosaicCullProof()");
   assert.ok(cull.instances>cull.submitted&&cull.submitted>0);
   for(const receipt of [cull.display,cull.reference]){assert.ok(receipt.nonzero>0);assert.equal(receipt.differences,0,JSON.stringify(cull));}
   console.log("CULL "+JSON.stringify(cull));
   await resize(3840,900);
   await until('window.__dashboardWebGPU?.glassSilhouettes?.coverageCapacity>=64&&window.__dashboardWebGPU?.glassSilhouettes?.homeIcons?.length>32',"expanded coverage");
   const expanded=await snap();verify(expanded);
   const coverage=await js("window.__dashboardGpuControls.mosaicCoverageProof()");
   assert.ok(coverage.capacity>=64&&coverage.cells.length>32);
   assert.equal(new Set(coverage.cells.map(c=>c.layer)).size,coverage.cells.length);
   assert.ok(coverage.high.length>0);
   const identities=new Map(expanded.cells.map(c=>[c.key,c]));
   for(const c of coverage.cells){assert.ok(identities.get(c.key)?.icon);assert.ok(c.layer<coverage.capacity);}
   for(const c of coverage.high){assert.ok(c.covered>0&&c.partial>0&&c.covered<c.width*c.height,JSON.stringify(c));}
   await resize(390,800);
   await until('window.__dashboardWebGPU?.glassSilhouettes?.coverageCapacity===32',"atlas contraction");
   const after=await snap();verify(after);
   const restored=await js("window.__dashboardGpuControls.mosaicCoverageProof()");
   assert.equal(restored.capacity,32);
   const byKey=cells=>Object.fromEntries(cells.map(c=>[c.key,[c.width,c.height,c.digest]]));
   assert.deepEqual(byKey(restored.cells),byKey(initial.cells),"Narrow native SVG coverage bytes must survive growth and contraction");
   console.log("EXPANDED "+JSON.stringify({width:expanded.width,instances:expanded.tiles,capacity:coverage.capacity,iconLayers:coverage.cells.length,highLayers:coverage.high.length,contracted:restored.capacity}));
 }
 if(covers("routes")){
   await homeStart("/",390,800);
   await until('window.__dashboardWebGPU?.track?.introComplete',"stationary navigation");
   const documentId=await js('window.__mosaicDocumentIdentity=crypto.randomUUID()');
   await js('document.querySelector(\'[data-public-target="/projects"]\').click()');
   await until('location.pathname==="/projects"&&window.__dofPublicRouter?.state==="projects"&&document.querySelector(".public-projects-root.is-settled")&&window.__dashboardWebGPU?.mosaicStream?.suspended===true&&window.__dashboardWebGPU?.tiles===0',"real Projects route");
   await until('window.__dashboardWebGPU?.offscreenRouteFrames>0',"actual gallery attachment");
   const gallery=await js("window.__dashboardGpuControls.mosaicRoutePixelProof()");
   assert.ok(gallery.coverage>0&&gallery.partial>0,JSON.stringify(gallery));
   const dormant=await snap();assert.equal(dormant.cells.length,0);assert.equal(dormant.storageBytes.active,dormant.storageBytes.allocated);assert.equal(dormant.emission?.allocated??0,0);
   await js('document.querySelector(".public-projects-back").click()');
   await until('location.pathname==="/"&&window.__dofPublicRouter?.state==="home"&&window.__dashboardWebGPU?.mosaicStream?.live>0&&!window.__dashboardWebGPU?.mosaicStream?.suspended',"real Projects return");
   verify(await snap());
   assert.equal(await js("window.__mosaicDocumentIdentity"),documentId);
   // Allow the real return barrier, post-popstate mutation delivery and
   // restored icon/link preparation to complete. Use a wider viewport for
   // the shortcut detail so the title proof has a meaningful attachment.
   await resize(900,720);
   const visibleShortcut=`(()=>[...document.querySelectorAll("[data-home-project-link]")].find(n=>{
     const r=n.getBoundingClientRect(),s=getComputedStyle(n.parentElement);
     return !n.inert&&n.tabIndex===0&&r.width>0&&r.height>0&&r.left>=0&&r.right<=innerWidth&&r.top>=44&&r.bottom<=innerHeight&&Number(s.opacity)*Number(s.getPropertyValue("--public-icon-spatial-alpha")||1)>=.025;
   }))()`;
   await until(visibleShortcut+"!=null","restored visible accessible project shortcut");
   assert.ok(await js(`[...document.querySelectorAll("[data-home-project-link]")].every(n=>n.parentElement.dataset.mosaicInteractive==="true"||n.inert&&n.tabIndex===-1)`),"Invisible cores must not be keyboard focusable");
   // Actual accessible shortcut routes through the original link listener.
   const href=await js(`(()=>{const a=${visibleShortcut};const href=a.dataset.projectHref;a.click();return href;})()`);
   await until('location.pathname==='+JSON.stringify(href)+'&&document.querySelector(".public-project-detail.is-settled")&&window.__dashboardWebGPU?.tiles===0&&window.__dashboardWebGPU?.projectTitleMask?.owner==="route-heading"&&window.__dashboardWebGPU?.projectTitleMask?.coverage>0',"actual shortcut detail");
   await until('window.__dashboardWebGPU?.offscreenRouteFrames>0',"detail GPU attachment");
   const title=await js("window.__dashboardGpuControls.routeTitlePixelProof()");
   assert.ok(title.coverage>0&&title.partial>0,JSON.stringify(title));
   await js('document.querySelector("[data-project-detail-back]").click()');
   await until('location.pathname==="/"&&window.__dofPublicRouter?.state==="home"&&window.__dashboardWebGPU?.mosaicStream?.live>0',"shortcut returns directly home");
   verify(await snap());assert.equal(await js("window.__mosaicDocumentIdentity"),documentId);
   // Browser history must retain the same shell across repeated handoff.
   await js("history.forward()");
   await until('location.pathname==='+JSON.stringify(href)+'&&document.querySelector(".public-project-detail.is-settled")&&window.__dashboardWebGPU?.tiles===0',"browser forward");
   await js("history.back()");
   await until('location.pathname==="/"&&window.__dofPublicRouter?.state==="home"&&window.__dashboardWebGPU?.mosaicStream?.live>0',"browser back");
   verify(await snap());assert.equal(await js("window.__mosaicDocumentIdentity"),documentId);
   await homeStart("/projects",390,800);
   await until('window.__dofPublicRouter?.state==="projects"&&window.__dashboardWebGPU?.mosaicStream?.suspended===true',"cold Projects entry");
   const cold=await snap();assert.equal(cold.audit.created,0);assert.equal(cold.tiles,0);
   console.log("ROUTES "+JSON.stringify({gallery,title,shortcut:href,coldTiles:cold.tiles}));
 }
 if(scenario==="login"){
   if(!externalOrigin)assert.ok(existsSync(join(built,"assets/public-login-manifest.json")),"Exact login artifact required");
   await homeStart("/",390,800);
   await until('window.__dashboardWebGPU?.track?.introComplete',"stationary login navigation");
   await js('document.querySelector(\'[data-public-target="/login"]\').click()');
   await until('location.pathname==="/login"&&window.__dofPublicRouter?.state==="login"&&window.__dashboardWebGPU?.mosaicStream?.suspended===true&&window.__dashboardWebGPU?.tiles===0',"real built login");
   await until('window.__dashboardWebGPU?.offscreenRouteFrames>0',"actual login attachment");
   const login=await js("window.__dashboardGpuControls.mosaicRoutePixelProof()");
   assert.ok(login.coverage>0&&login.partial>0,JSON.stringify(login));
   await js("history.back()");
   await until('location.pathname==="/"&&window.__dofPublicRouter?.state==="home"&&window.__dashboardWebGPU?.mosaicStream?.live>0',"real login return");
   verify(await snap());
   await homeStart("/login",390,800);
   await until('window.__dofPublicRouter?.state==="login"&&window.__dashboardWebGPU?.mosaicStream?.suspended===true',"cold login");
   const cold=await snap();assert.equal(cold.audit.created,0);assert.equal(cold.tiles,0);
   console.log("LOGIN "+JSON.stringify({login,coldTiles:cold.tiles}));
 }

 // Check actual default optical workers and independent input/decay, not
 // just arrangement receipts. The original complete catalog tests remain.
 if(covers("default-optics")||studio){
   await homeStart(studio?"/landing-page":"/",1280,900);
   await until('window.__dashboardWebGPU?.track?.introComplete&&window.__dashboardWebGPU?.studioLogoBackdrop?.icons>0',"stationary default optical source");
   await until('(()=>{const t=[...document.querySelectorAll(".cta6-tile--icon")];return t.length>1&&t.every(n=>n.dataset.studioSurfaceReady==="true"&&n.querySelector(".studio-surface-light")&&n.querySelector("img").complete)})()',"all current optical workers");
   verify(await snap());
   const points=await js(`(()=>[...document.querySelectorAll(".cta6-tile--icon")].map(t=>{
     const r=t.getBoundingClientRect(),s=getComputedStyle(t);const x=r.x+r.width/2,y=r.y+r.height/2,hit=document.elementFromPoint(x,y);
     return {key:t.dataset.mosaicKey,x,y,width:r.width,eligible:r.left>20&&r.right<innerWidth-20&&r.top>75&&r.bottom<innerHeight-100&&Number(s.opacity)*Number(s.getPropertyValue("--public-icon-spatial-alpha")||1)>.2&&hit?.closest(".dashboard-home")&&!hit?.closest("#studio-preview-sidebar,#studio-preview-toggle,#global-menu,.cta6-bottom-action,button,a:not([data-home-project-link])")};
   }).filter(t=>t.eligible))()`);
   assert.ok(points.length>=2,JSON.stringify(points));
   const p=points[0],state=()=>js(`(()=>{const t=document.querySelector('[data-mosaic-key='+JSON.stringify(${JSON.stringify(p.key)})+']');return {power:Number(t.style.getPropertyValue("--studio-icon-glow")),target:Number(t.style.getPropertyValue("--studio-glow-target")),time:t.__dofGlowSampleTime,others:[...document.querySelectorAll(".cta6-tile--icon")].filter(n=>n!==t&&Number(n.style.getPropertyValue("--studio-glow-target"))>0).length}})()`);
   await cmd("Input.dispatchMouseEvent",{type:"mouseMoved",x:p.x,y:p.y});
   await until(`Number(document.querySelector('[data-mosaic-key='+JSON.stringify(${JSON.stringify(p.key)})+']').style.getPropertyValue("--studio-icon-glow"))>.8`,"default icon illuminated");
   const lit=await state();assert.equal(lit.others,0);
   await until('window.__dashboardWebGPU?.studioLogoBackdrop?.activeEmission>0',"actual GPU emission contribution");
   await cmd("Input.dispatchMouseEvent",{type:"mouseMoved",x:4,y:4});
   await until(`Number(document.querySelector('[data-mosaic-key='+JSON.stringify(${JSON.stringify(p.key)})+']').style.getPropertyValue("--studio-glow-target"))===0`,"released default source");
   const release=await state();await wait(250);const later=await state();
   assert.ok(later.power<=release.power+.001&&later.target===0&&later.others===0,JSON.stringify({release,later}));
   await until(`Number(document.querySelector('[data-mosaic-key='+JSON.stringify(${JSON.stringify(p.key)})+']').style.getPropertyValue("--studio-icon-glow"))===0`,"complete default optical release");
   console.log("DEFAULT OPTICS "+JSON.stringify({surface:studio?"studio":"apex",points:points.length,lit,release,later}));
 }
 if(studio){
   const identity=await js('window.__studioMosaicDocument=crypto.randomUUID()');
   const assertDormant=async()=>{
     const result=await js('({tiles:document.querySelectorAll("#cta6-mosaic .cta6-tile").length,rendered:window.__dashboardWebGPU?.tiles,errors:window.__dashboardWebGPU?.errors})');
     assert.equal(result.tiles,0);assert.equal(result.rendered,0);assert.deepEqual(result.errors,[]);
   };
   await js('document.querySelector(\'#studio-preview-sidebar a[href="/canvas"]\').click()');
   await until('location.pathname==="/canvas"&&document.body.dataset.studioCanvas==="true"&&document.body.dataset.studioSurfaceSwitching===undefined&&window.__dashboardWebGPU?.tiles===0&&!!document.querySelector("#canvas-viewport")',"Studio Canvas releases stream");
   await assertDormant();
   await js('document.querySelector(\'#studio-preview-sidebar a[href="/landing-page"]\').click()');
   await until('location.pathname==="/landing-page"&&!document.body.dataset.studioCanvas&&document.body.dataset.studioSurfaceSwitching===undefined&&window.__dashboardWebGPU?.mosaicStream?.live>0&&window.__dashboardWebGPU?.tiles>0',"Studio restores stream");
   verify(await snap());assert.equal(await js("window.__studioMosaicDocument"),identity);
   await js('document.querySelector(\'#studio-preview-sidebar a[href="/project-template"]\').click()');
   await until('location.pathname==="/project-template"&&window.__dofPublicRouter?.state==="project-template"&&window.__dashboardWebGPU?.tiles===0&&window.__dashboardWebGPU?.themesLP26?.detailSource?.ready===true',"Studio detail route retires stream");
   await assertDormant();
   await js('document.querySelector(\'#studio-preview-sidebar a[href="/landing-page"]\').click()');
   await until('location.pathname==="/landing-page"&&window.__dashboardWebGPU?.mosaicStream?.live>0&&window.__dashboardWebGPU?.tiles>0',"Studio detail restores stream");
   verify(await snap());assert.equal(await js("window.__studioMosaicDocument"),identity);
   console.log("PASS: default Studio streaming, existing linked optics, Canvas and detail transitions, same document");
 }
 // Device identity is deliberately independent of responsive/CDP mode.
 // Validate real uploaded WebGPU storage, not just the planner or CSS.
 const baseline=950/11,gap=13,pitch=baseline+gap;
 const near=(actual,expected,tolerance=.035)=>assert.ok(Math.abs(actual-expected)<=tolerance,JSON.stringify({actual,expected,tolerance}));
 async function geometry(width,expectedMobile,expectedSnap,{first=false}={}){
   const s=await snap();verify(s);
   assert.equal(s.width,width);assert.equal(s.audit.mobile,expectedMobile);
   assert.equal(s.audit.snapped,expectedSnap);
   const n=Math.round(width/(2*pitch)),scale=expectedSnap?width/(2*n*pitch+.5*gap):1;
   const square=baseline*scale,p= pitch*scale;
   near(s.audit.square,square,1e-9);near(s.audit.pitch,p,1e-9);
   near(s.audit.gap,gap*scale,1e-9);
   if(expectedSnap){
     assert.equal(s.audit.tracks,2*n);
     near(width/2-((n-.5)*p+square/2),.75*gap*scale,1e-9);
   }
   const proof=await js("window.__dashboardGpuControls.mosaicGeometryProof()");
   assert.equal(proof.cells.length,s.tiles);
   assert.equal(proof.layout.mobile,expectedMobile);
   function verifyGPU(frame){
     for(const cell of frame.cells){
       const [row,col]=cell.key.split(":").map(Number),[x,y,w,h]=cell.rect.map(v=>v/frame.dpr);
       const centerX=width/2+(col+(expectedMobile?.5:0))*p;
       near(x+w/2,centerX,.04);near(w,expectedMobile?square:Math.round(square),.04);near(h,w,.001);
       near(y+h/2,s.height/2+(row-frame.layout.phase-2.5)*p,.045);
       if(cell.alpha!==undefined){
         const l=mosaicViewportLayout(width,expectedMobile),count=streamFadeCount(l);
         near(cell.alpha,streamOpacity(row-frame.layout.phase,streamFadeColumn(l,col,count),count),1e-6);
       }
     }
   }
   verifyGPU(proof);
   if(first){
     const initial=await js("window.__dashboardWebGPU.firstMosaicGeometry");
     assert.ok(initial,"First submitted geometry receipt");
     assert.equal(initial.layout.mobile,expectedMobile);assert.equal(initial.layout.snapped,expectedSnap);
     verifyGPU(initial);
   }
   for(const c of s.cells){
     const [row,col]=c.key.split(":").map(Number);
     near(c.size,square,.001);
     near(c.rect[0]+c.rect[2]/2,width/2+(col+(expectedMobile?.5:0))*p,.04);
     near(c.rect[2],square,.04);near(c.rect[3],square,.04);
     if(expectedMobile){near(c.radius,17*scale,.001);if(c.linkRadius!==null)near(c.linkRadius,17*scale*.60,.001);}
   }
   const result={width,mobile:expectedMobile,snapped:expectedSnap,scale,square,gap:s.audit.gap,tracks:s.audit.tracks,first,dpr:proof.dpr,instances:s.tiles};
   console.log("GEOMETRY "+JSON.stringify(result));
   return s;
 }
 const desktopUA=await js("navigator.userAgent");
 const applePlatform=await js("navigator.platform");
 async function cold({width,height,dpr=1,ua,platform,touch=0,emulatedMobile=true,mobile,snap:snapped,metadata}){
   await cmd("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"reduce"}]});
   await cmd("Network.setUserAgentOverride",{userAgent:ua,platform,...(metadata?{userAgentMetadata:metadata}:{})});
   await cmd("Emulation.setTouchEmulationEnabled",{enabled:touch>0,...(touch?{maxTouchPoints:touch}:{})});
   await cmd("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:dpr,mobile:emulatedMobile});
   const url=origin+"/?webgpu-offscreen-ci=1&glass-source-proof=1&cold="+encodeURIComponent(platform+width);
   await cmd("Page.navigate",{url});
   await until('location.href==='+JSON.stringify(url)+'&&window.__dashboardWebGPU?.status==="ready"&&!!window.__dashboardWebGPU.firstMosaicGeometry',"cold device "+platform+width);
   assert.equal(await js("window.__dashboardWebGPU.offscreenPixelProof[3]"),255);
   await js("window.__streamTestSequence=0");
   return geometry(width,mobile,snapped,{first:true});
 }
 // A desktop Chrome with a narrow viewport AND touch emulation must
 // still retain center-track geometry. Explicit platform CH is provided.
 const isMac=/Mac/i.test(applePlatform);
 if(covers("desktop"))await cold({width:375,height:800,ua:desktopUA,platform:applePlatform,touch:5,mobile:false,snap:false,
   metadata:{platform:isMac?"macOS":"Linux",platformVersion:"1",architecture:"arm",model:"",mobile:false,bitness:"64",brands:[{brand:"Chromium",version:"158"}]}});
 if(covers("iphone")){
 const phone=await cold({width:375,height:812,dpr:2,ua:"Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1",platform:"iPhone",touch:5,mobile:true,snap:true});
 await resize(414,896,{mobile:true,dpr:2});const grow=await geometry(414,true,true);
 const beforeResize=new Map(phone.cells.map(c=>[c.key,c.identity]));
 for(const c of grow.cells)if(beforeResize.has(c.key))assert.equal(c.identity,beforeResize.get(c.key));
 await resize(390,844,{mobile:true,dpr:2});await geometry(390,true,false);
 await resize(375,812,{mobile:true,dpr:2});await geometry(375,true,true);
 }
 if(covers("android"))await cold({width:414,height:896,dpr:3,ua:"Mozilla/5.0 (Linux; Android 16; Pixel 10) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Mobile Safari/537.36",platform:"Linux armv8l",touch:5,mobile:true,snap:true});
 if(covers("tablet")){
 await cold({width:820,height:1100,ua:"Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15",platform:"MacIntel",touch:5,mobile:true,snap:true,emulatedMobile:false});
 await resize(1100,820,{mobile:false});await geometry(1100,true,false);
 }
 console.log("PASS: mosaic scenario "+scenario);

}finally{
 try{socket?.close();}catch{}
 if(chrome?.pid){try{process.kill(-chrome.pid,"SIGTERM");}catch(e){if(e.code!=="ESRCH")throw e;}await wait(300);try{process.kill(-chrome.pid,"SIGKILL");}catch(e){if(e.code!=="ESRCH")throw e;}}
 if(server)await new Promise(r=>server.close(r));
 rmSync(work,{recursive:true,force:true,maxRetries:15,retryDelay:200});
}
