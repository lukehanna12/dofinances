// Run from repository root after packaging Studio into dist.
// Headless Mac Chrome, actual Apple GPU; compare the same code with worker on/off.
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFileSync,mkdtempSync,existsSync,rmSync} from "node:fs";
import {spawn} from "node:child_process";
import {tmpdir} from "node:os";
import {join,resolve,extname} from "node:path";
const root=resolve("dist"),sleep=ms=>new Promise(r=>setTimeout(r,ms));
const server=createServer((req,res)=>{
 try{const p=new URL(req.url,"http://localhost").pathname;let f=resolve(root,"."+p);
 if(!f.startsWith(root+"/"))throw Error("path");if(!extname(f))f+=".html";
 const data=readFileSync(f),types={".html":"text/html",".js":"text/javascript",".json":"application/json",".css":"text/css",".wgsl":"text/plain",".svg":"image/svg+xml",".avif":"image/avif",".webp":"image/webp"};
 res.writeHead(200,{"Content-Type":types[extname(f)]||"application/octet-stream","Cache-Control":"no-store"});res.end(data);
 }catch{res.writeHead(404);res.end();}
});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
const url="http://127.0.0.1:"+server.address().port,results=[];
try{
 for(const mode of ["sync","worker","sync","worker"]){
  const profile=mkdtempSync(join(tmpdir(),"dof-clock-resize-proof-")),child=spawn(process.env.LP_BROWSER||"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",["--headless=new","--no-first-run","--enable-unsafe-webgpu","--remote-debugging-port=0","--user-data-dir="+profile,"about:blank"],{stdio:"ignore"});let socket;
  try{
   let port;for(let i=0;i<100;i++){const f=join(profile,"DevToolsActivePort");if(existsSync(f)){port=Number(readFileSync(f,"utf8").split("\n")[0]);break;}await sleep(100);}assert.ok(port);
   const tab=await fetch("http://127.0.0.1:"+port+"/json/new?about:blank",{method:"PUT"}).then(r=>r.json());
   socket=new WebSocket(tab.webSocketDebuggerUrl);await new Promise((r,j)=>{socket.onopen=r;socket.onerror=j;});let seq=0;const pending=new Map();
   socket.onmessage=e=>{const m=JSON.parse(e.data),p=pending.get(m.id);if(p){pending.delete(m.id);m.error?p[1](m.error):p[0](m.result)}};
   const send=(method,params={})=>new Promise((r,j)=>{const id=++seq;pending.set(id,[r,j]);socket.send(JSON.stringify({id,method,params}))});
   const ev=async expression=>{const r=await send("Runtime.evaluate",{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;};
   const size=width=>send("Emulation.setDeviceMetricsOverride",{width,height:844,deviceScaleFactor:1,mobile:false});
   await size(1280);await send("Page.navigate",{url:url+"/landing-page?"+(mode==="sync"?"glass-clock-worker=off":"")});
   const wait=async(code)=>{for(let i=0;i<180;i++){if(await ev(code))return;await sleep(100)}throw Error("timeout "+code)};
   await wait('window.__dashboardWebGPU?.status==="ready"&&window.__dashboardWebGPU?.studioProjectsClock?.coverage>0&&!window.__dashboardWebGPU.studioProjectsClock.geometryPending');
   const adapter=await ev('(async()=>{const a=await navigator.gpu.requestAdapter();return {vendor:a.info.vendor,fallback:a.info.isFallbackAdapter}})()');assert.equal(adapter.vendor,"apple");assert.equal(adapter.fallback,false);
   await sleep(400);
   await ev('(()=>{window.__clockBench={times:[],long:[],active:true,last:0,preps:[],lastSize:null};const q=window.__clockBench;new PerformanceObserver(l=>{for(const e of l.getEntries())if(q.active)q.long.push(e.duration)}).observe({entryTypes:["longtask"]});function tick(t){if(!q.active)return;if(q.last)q.times.push(t-q.last);q.last=t;const a=window.__dashboardWebGPU?.studioProjectsClock;if(a&&a.fontSize!==q.lastSize){q.lastSize=a.fontSize;q.preps.push({size:a.fontSize,ms:a.prepMs,pending:a.geometryPending})}requestAnimationFrame(tick)}requestAnimationFrame(tick);return true})()');
   const widths=[...Array.from({length:22},(_,i)=>720-i*15),...Array.from({length:22},(_,i)=>390+i*15),...Array.from({length:13},(_,i)=>705-i*21)];
   const start=performance.now();
   for(const w of widths){await size(w);await sleep(20)}
   const inputMs=performance.now()-start;
   await wait('(()=>{const c=window.__dashboardWebGPU?.studioProjectsClock,s=getComputedStyle(document.querySelector("[data-studio-projects-clock]"));return innerWidth==='+widths.at(-1)+'&&c?.coverage>0&&!c.geometryPending&&Math.abs(c.fontSize-parseFloat(s.fontSize))<.01&&window.__dashboardWebGPU.resizePending===false})()');
   const elapsedMs=performance.now()-start;
   const receipt=await ev('(()=>{const q=window.__clockBench;q.active=false;const a=window.__dashboardWebGPU;return {times:q.times,long:q.long,preps:q.preps,final:a.studioProjectsClock,worker:a.glassSilhouettes?.continuousSampleCache}})()');
   const percentile=(v,p)=>{const a=[...v].sort((a,b)=>a-b);return a[Math.min(a.length-1,Math.floor(a.length*p))]??0};
   const row={mode,requests:widths.length,inputMs,elapsedMs,frames:receipt.times.length,medianGap:percentile(receipt.times,.5),p95Gap:percentile(receipt.times,.95),maxGap:Math.max(0,...receipt.times),over50:receipt.times.filter(x=>x>50).length,longTasks:receipt.long.length,maxLong:Math.max(0,...receipt.long),maxPrep:Math.max(0,...receipt.preps.map(x=>x.ms)),distinctRenderedSizes:receipt.preps.length,pendingFrames:receipt.preps.filter(x=>x.pending).length,worker:receipt.worker,final:{size:receipt.final.fontSize,referenceSize:receipt.final.referenceSize,fallback:receipt.final.referenceFallback,pending:receipt.final.geometryPending,vector:receipt.final.vector}};
   assert.equal(row.final.pending,false);assert.equal(row.final.fallback,false);assert.equal(row.final.vector,true);
   if(mode==="worker")assert.ok(row.worker?.homeWorkerBuilds>0);
   results.push(row);console.log(JSON.stringify(row));
  }finally{socket?.close();child.kill();await new Promise(r=>child.exitCode!==null?r():child.once("exit",r));rmSync(profile,{recursive:true,force:true,maxRetries:10,retryDelay:200})}
 }
 console.log(JSON.stringify({results}));
}finally{server.close()}
