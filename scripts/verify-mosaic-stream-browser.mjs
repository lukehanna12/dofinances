/* Real promoted landing attachment. No fake GPU readiness or optical pixels. */
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {spawn,execFileSync} from "node:child_process";
import {cpSync,readFileSync,existsSync,mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join,resolve,extname} from "node:path";
import {fileURLToPath} from "node:url";
import {promoteLanding} from "./promote-studio-landing.mjs";
import {createMosaicArrangement,createMosaicWindow,trackLayout} from "../sites/_apex/assets/home-dashboard/dashboard-mosaic-stream.js";
import {MOSAIC_OPTICAL_GUARD} from "../sites/_apex/assets/home-dashboard/dashboard-mosaic-lifecycle.js";
import {PROJECT_SHOWCASE,sortHomeProjectShowcase,publicProjectIconSource} from "../sites/_apex/assets/public-projects-catalog.js";
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const work=mkdtempSync(join(tmpdir(),"dof-mosaic-proof-"));
const root=join(work,"apex"),profile=join(work,"profile");
let chrome,socket,server;
const mime={".html":"text/html; charset=utf-8",".css":"text/css",".js":"text/javascript",".mjs":"text/javascript",".json":"application/json",".wgsl":"text/plain",".svg":"image/svg+xml",".avif":"image/avif",".webp":"image/webp",".woff2":"font/woff2"};
try{
 cpSync(fileURLToPath(new URL("../sites/_apex",import.meta.url)),root,{recursive:true});
 promoteLanding(root);
 server=createServer((req,res)=>{
  const path=new URL(req.url,"http://127.0.0.1").pathname;
  if(path==="/favicon.ico"){res.writeHead(204);res.end();return;}
  const file=resolve(root,"."+(path==="/"?"/index.html":path));
  if(!file.startsWith(root+"/")){res.writeHead(403);res.end();return;}
  try{const bytes=readFileSync(file);res.writeHead(200,{"Content-Type":mime[extname(file)]||"application/octet-stream","Cache-Control":"no-store"});res.end(bytes);}
  catch{res.writeHead(404);res.end("Not found");}
 });
 await new Promise((r,j)=>{server.once("error",j);server.listen(0,"127.0.0.1",r);});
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
 assert.ok(port,"CI_BROWSER_STARTUP: no DevTools port");
 const tab=await fetch("http://127.0.0.1:"+port+"/json/new?about:blank",{method:"PUT"}).then(r=>r.json());
 socket=new WebSocket(tab.webSocketDebuggerUrl);
 await new Promise((r,j)=>{socket.onopen=r;socket.onerror=j;});
 let seq=0;const pending=new Map();
 socket.onmessage=e=>{const m=JSON.parse(e.data),p=pending.get(m.id);if(!p)return;pending.delete(m.id);m.error?p.reject(Error(JSON.stringify(m.error))):p.resolve(m.result);};
 const cmd=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});socket.send(JSON.stringify({id,method,params}));});
 const js=async expression=>{const r=await cmd("Runtime.evaluate",{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;};
 const until=async(expr,label,timeout=90000)=>{const start=Date.now();while(Date.now()-start<timeout){try{if(await js(expr))return;}catch{}await wait(120);}throw Error("Timeout "+label+" "+JSON.stringify(await js('({url:location.href,audit:window.__dashboardWebGPU,root:document.querySelector("#cta6-mosaic")?.dataset})')).slice(0,9000));};
 const resize=async(width,height)=>{
   await cmd("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:false});
   await until('window.__dashboardWebGPU?.outputLattice?.width==='+width+'&&window.__dashboardWebGPU?.resizePending!==true&&window.__dashboardWebGPU?.mosaicStream?.tracks>0',"resize "+width);
 };
 const snap=()=>js(`(()=>{
   const a=window.__dashboardWebGPU,r=document.querySelector("#cta6-mosaic");
   return {width:innerWidth,height:a.sceneCSSHeight,audit:a.mosaicStream,tiles:a.tiles,draw:a.homeDrawCull,storage:a.storageBufferAllocations,
     build:a.streamMembershipBuilds||0,measurements:a.streamLayoutMeasurements||0,geometryReuse:a.streamGeometryReuses||0,ready:a.status,errors:a.errors,phase:a.track.elapsed,render:a.homeGpuCompletionMs,
     startup:a.startupTimings,coverage:a.glassSilhouettes?.coverageCapacity,
     cells:[...r.querySelectorAll(".cta6-tile")].map(n=>({key:n.dataset.mosaicKey,icon:n.dataset.homeProjectIcon||null,identity:n.__streamTestIdentity??=(++window.__streamTestSequence),surface:!!n.querySelector(".studio-surface-light")}))};
 })()`);
 const ids=sortHomeProjectShowcase(PROJECT_SHOWCASE).filter(p=>publicProjectIconSource(p.slug)).map(p=>p.slug);
 const planner=createMosaicWindow(createMosaicArrangement(ids));
 function verify(s){
   assert.equal(s.ready,"ready",JSON.stringify(s.errors));
   assert.deepEqual(s.errors,[]);
   assert.ok(s.audit&&s.draw);
   const l=trackLayout(s.width,{opticalGuard:MOSAIC_OPTICAL_GUARD}),f=planner.update(l,s.height,s.audit.phase,{verticalGuard:MOSAIC_OPTICAL_GUARD});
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
 await cmd("Page.enable");await cmd("Runtime.enable");
 await cmd("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"reduce"}]});
 await cmd("Emulation.setDeviceMetricsOverride",{width:390,height:800,deviceScaleFactor:1,mobile:false});
 await cmd("Page.navigate",{url:"http://127.0.0.1:"+server.address().port+"/?webgpu-offscreen-ci=1&glass-source-proof=1&mosaic-stream=1"});
 await until('window.__dashboardWebGPU?.status==="ready"&&window.__dashboardWebGPU?.mosaicStream',"startup");
 assert.equal(await js("window.__dashboardWebGPU.offscreenPixelProof[3]"),255);
 await js("window.__streamTestSequence=0");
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
 await until('window.__dashboardWebGPU?.mosaicStream?.phase>1.05',"actual motion crossed first wrap",150000);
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
 assert.equal(dormant.audit.assetCache,moved.audit.assetCache);
 const oldBuilds=dormant.audit.descriptorBuilds;
 await js('window.dispatchEvent(new Event("resize"))');
 await wait(300);
 assert.equal((await snap()).audit.descriptorBuilds,oldBuilds,"No generation in dormant Home");
 await js('window.dispatchEvent(new CustomEvent("dofinances:home-restore",{detail:{durationMs:0}}))');
 await until('window.__dashboardWebGPU?.mosaicStream?.live>0&&!window.__dashboardWebGPU?.mosaicStream?.suspended',"reverse dismissal restores stream");
 verify(await snap());
 console.log("PASS: real promoted GPU, dynamic narrow/desktop/wide membership, retained identities, continuous logical rows, dormant release and restoration");
}finally{
 try{socket?.close();}catch{}
 if(chrome?.pid){try{process.kill(-chrome.pid,"SIGTERM");}catch(e){if(e.code!=="ESRCH")throw e;}await wait(300);try{process.kill(-chrome.pid,"SIGKILL");}catch(e){if(e.code!=="ESRCH")throw e;}}
 if(server)await new Promise(r=>server.close(r));
 rmSync(work,{recursive:true,force:true,maxRetries:15,retryDelay:200});
}
