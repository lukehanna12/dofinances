import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFileSync,mkdtempSync,existsSync,rmSync} from "node:fs";
import {spawn,execFileSync} from "node:child_process";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {packageStudio} from "./package-studio-previews.mjs";
import {packageLP26} from "./package-lp26-browser.mjs";
const dist=mkdtempSync(join(tmpdir(),"dof-lp26-cards-"));
packageStudio(dist);await packageLP26(dist);
const html=`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/assets/mosaic-lab.css"><link rel="stylesheet" href="/assets/canvas-controls.css"><body data-studio-canvas="true" style="background:#6789ab"><div id="canvas-viewport" style="left:60px;top:60px;width:calc(100vw - 420px);height:calc(100vh - 120px)"></div><aside id="studio-mosaic-drawer" data-open="true" data-section="tint" style="height:540px;width:min(320px,calc(100vw - 24px));visibility:visible;opacity:1"><section id="studio-mosaic-lab"><header class="mosaic-toolbar">Controls</header><div class="mosaic-simple-content"><section class="mosaic-simple-page"><div class="mosaic-simple-grid" id="host"></div></section></div><footer class="canvas-inspector-footer"><label class="canvas-advanced-toggle">Show advanced <input id="advanced" type="checkbox"></label></footer></section></aside><script type="module">
import {mountLP26Controls} from "/assets/canvas-lp26-controls.js";
window.controller=mountLP26Controls(document.getElementById("host"),{signal:new AbortController().signal});
document.getElementById("advanced").onchange=e=>controller.setAdvanced(e.target.checked);
controller.setActive(true);
window.setSource=hex=>window.dispatchEvent(new CustomEvent("dofinances:canvas-source",{detail:{url:"data:image/svg+xml;charset=utf-8,"+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><rect width="32" height="32" fill="'+hex+'"/></svg>'),fit:"fill"}}));
setSource("#6789ab");
</script>`;
const server=createServer((req,res)=>{try{const path=new URL(req.url,"http://localhost").pathname;if(path==="/"){res.writeHead(200,{"Content-Type":"text/html"});return res.end(html);}
 if(!path.startsWith("/assets/")||path.includes("..")){res.writeHead(404);return res.end();}
 const mime=path.endsWith(".css")?"text/css":path.endsWith(".js")||path.endsWith(".mjs")?"text/javascript":"application/octet-stream";
 const bytes=readFileSync(join(dist,path));res.writeHead(200,{"Content-Type":mime});res.end(bytes);}catch{res.writeHead(404);res.end();}});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
let binary;for(const n of ["google-chrome-stable","google-chrome","chromium","chromium-browser"]){try{binary=execFileSync("which",[n],{encoding:"utf8"}).trim();break;}catch{}}
const delay=ms=>new Promise(r=>setTimeout(r,ms)),profile=mkdtempSync(join(tmpdir(),"dof-color-"));let chrome,socket;
try{
 assert.ok(binary,"Chromium required");
 chrome=spawn(binary,["--headless=new","--no-sandbox","--disable-dev-shm-usage","--no-first-run","--no-default-browser-check","--window-size=1400,900","--remote-debugging-port=0","--user-data-dir="+profile,"about:blank"],{stdio:"ignore"});
 let port;for(let i=0;i<120;i++){const file=join(profile,"DevToolsActivePort");if(existsSync(file)){port=Number(readFileSync(file,"utf8").split("\n")[0]);break;}if(chrome.exitCode!==null)throw Error("Chromium exited before starting");await delay(100);}assert.ok(port,"Chromium failed to expose DevTools");
 const tab=await fetch("http://127.0.0.1:"+port+"/json/new?about:blank",{method:"PUT"}).then(r=>r.json());socket=new WebSocket(tab.webSocketDebuggerUrl);
 await new Promise((resolve,reject)=>{socket.onopen=resolve;socket.onerror=reject;});let id=0;const pending=new Map();
 socket.onmessage=e=>{const m=JSON.parse(e.data),p=pending.get(m.id);if(p){pending.delete(m.id);m.error?p.reject(Error(JSON.stringify(m.error))):p.resolve(m.result);}};
 const send=(method,params={})=>new Promise((resolve,reject)=>{const n=++id;pending.set(n,{resolve,reject});socket.send(JSON.stringify({id:n,method,params}));});
 const ev=async expression=>{const r=await send("Runtime.evaluate",{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;};
 await send("Page.enable");await send("Runtime.enable");await send("Page.navigate",{url:"http://127.0.0.1:"+server.address().port+"/"});
 for(let i=0;i<100&&!await ev("!!window.controller");i++)await delay(50);assert.ok(await ev("!!window.controller"));
 const until=async(expr,label)=>{for(let i=0;i<240;i++){if(await ev(expr))return;const err=await ev('document.querySelector(".lp26-preview-error:not([hidden])")?.textContent||document.querySelector(".lp26-control-library[data-library-ready=false]")?.textContent||""');if(err)throw Error(label+": "+err);await delay(100);}throw Error("Timeout "+label);};
 const select=id=>'document.querySelector(\'.lp26-control-card[data-control="'+id+'"]\')';
 const preview=()=> 'document.querySelector("#lp26-canvas-object .lp26-preview:not([hidden])")';
 const click=async(x,y)=>{await send("Input.dispatchMouseEvent",{type:"mousePressed",x,y,button:"left",buttons:1,clickCount:1});await send("Input.dispatchMouseEvent",{type:"mouseReleased",x,y,button:"left",buttons:0,clickCount:1});};
 const choose=async id=>{if(await ev('document.body.dataset.canvasObject')!==id)await ev(select(id)+'.querySelector(".lp26-card-heading").click()');await until('document.body.dataset.canvasObject==='+JSON.stringify(id)+'&&'+preview()+'?.dataset.rendered==="true"',id+" Canvas frame");};
 assert.equal(await ev('document.querySelectorAll(".lp26-control-library canvas").length'),0);
 for(const id of ["button","segmented","toolbar","slider","dropdown","toggle"]){
  await choose(id);const receipt=await ev('(()=>{const p='+preview()+',c=p.querySelector("canvas"),d=c.getContext("2d").getImageData(0,0,c.width,c.height).data,r=p.__lp26Receipt;return {kind:p.dataset.kind,w:c.width,h:c.height,hasAlpha:d.some((v,i)=>i%4===3&&v>0),hasTranslucency:d.some((v,i)=>i%4===3&&v<255),defaultBindings:r.defaultBindings,rect:r.layout.rect.slice(2),active:document.querySelectorAll("#lp26-canvas-object .lp26-preview:not([hidden])").length}})()');
  assert.ok(receipt.w>0&&receipt.h>0&&receipt.hasAlpha&&receipt.hasTranslucency&&receipt.defaultBindings&&receipt.active===1,JSON.stringify({id,receipt}));console.log("PASS: actual Canvas control, native defaults and alpha output",id,receipt.kind,receipt.rect);
 }
 // Independently call the package on precisely the same source and viewport,
 // and compare all presented bytes after the same Canvas 2D round trip.
 await choose("button");
 const direct=await ev(`(async()=>{const p=${preview()},c=p.querySelector("canvas"),r=p.__lp26Receipt,lib=await import("/assets/studio-control-library.mjs"),s=r.source,z=r.viewport.density/devicePixelRatio,step=[s.screenWidth/s.width/z,s.screenHeight/s.height/z],rgba=new Float64Array(s.width*s.height*4),rgb=[103,137,171].map(v=>lib.decodeSRGB(v/255));
 for(let i=0;i<rgba.length;i+=4)rgba.set([...rgb,1],i);
 const scene=new lib.ContinuousScene(s.width,s.height,rgba,{origin:step.map(v=>v/2),step}),raw=await lib.renderNativeControlFrame(r.layout,scene,r.viewport,{backend:"cpu"}),bytes=lib.presentationRGBA8(raw,c.width,c.height),copy=document.createElement("canvas");copy.width=c.width;copy.height=c.height;const ctx=copy.getContext("2d");ctx.putImageData(new ImageData(bytes,c.width,c.height),0,0);
 const a=c.getContext("2d").getImageData(0,0,c.width,c.height).data,b=ctx.getImageData(0,0,c.width,c.height).data;let diff=0;for(let i=0;i<a.length;i++)diff+=a[i]!==b[i];return {diff,n:a.length};})()`);
 assert.equal(direct.diff,0,JSON.stringify(direct));console.log("PASS: byte-exact direct package control output",direct.n);
 const perf=await ev(preview()+'.__lp26Receipt');console.log("LP26 settled frame milliseconds",perf.renderMs,"source builds",perf.sourceBuilds);
 const before=await ev(preview()+'.dataset.sourceGeneration');const pixels=await ev(preview()+'.querySelector("canvas").toDataURL()');await ev('setSource("#dc3718")');
 await until(preview()+'.dataset.sourceGeneration!=='+JSON.stringify(before),"source generation changes");
 const builds=await ev(preview()+'.__lp26Receipt.sourceBuilds');
 await ev('document.body.style.setProperty("--canvas-view-zoom","1.5");window.dispatchEvent(new Event("dofinances:canvas-layout"))');
 await until(preview()+'.__lp26Receipt?.viewport.density===1.5*devicePixelRatio',"zoomed frame");
 assert.equal(await ev(preview()+'.__lp26Receipt.sourceBuilds'),builds,"camera zoom must not rebuild backdrop mip source");
 await ev('document.body.style.setProperty("--canvas-view-zoom","1");window.dispatchEvent(new Event("dofinances:canvas-layout"))');
 await until(preview()+'.__lp26Receipt?.viewport.density===devicePixelRatio',"restored zoom");
 assert.notEqual(await ev(preview()+'.querySelector("canvas").toDataURL()'),pixels,"Actual glass pixels must react to backdrop");
 const button=await ev('(()=>{const r='+preview()+'.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()');await click(button.x,button.y);await until(select("button")+'.querySelector(".lp26-action-status").textContent==="Activated 1"',"Canvas pointer button activation");
 await choose("toggle");const old=await ev(preview()+".dataset.value");await ev(preview()+'.focus();'+preview()+'.dispatchEvent(new KeyboardEvent("keydown",{key:" ",bubbles:true}))');await until(preview()+'.dataset.value!=='+JSON.stringify(old),"native toggle keyboard change");
 await until(preview()+'.dataset.quality==="motion"',"lower-cost native motion frame");
 const motion=await ev(preview()+'.__lp26Receipt');assert.equal(motion.viewport.samples,1);console.log("LP26 motion frame milliseconds",motion.renderMs,motion.backend);
 await until(preview()+'.dataset.quality==="settled"&&'+preview()+'.__lp26Receipt.layout.pose.value===Number('+preview()+'.dataset.value)',"final native settled frame");
 assert.equal(await ev(preview()+'.__lp26Receipt.viewport.samples'),2);
 await choose("slider");await ev(preview()+'.focus()');const initial=await ev('Number('+preview()+'.dataset.value)');await ev(preview()+'.dispatchEvent(new KeyboardEvent("keydown",{key:"ArrowRight",bubbles:true}))');assert.ok(await ev('Number('+preview()+'.dataset.value)>'+initial));
 await choose("dropdown");await ev(preview()+'.focus();'+preview()+'.dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",bubbles:true}))');await until(preview()+'.dataset.phase==="open"',"dropdown opens");await ev(preview()+'.dispatchEvent(new KeyboardEvent("keydown",{key:"ArrowDown",bubbles:true}));'+preview()+'.dispatchEvent(new KeyboardEvent("keydown",{key:"ArrowDown",bubbles:true}));'+preview()+'.dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",bubbles:true}))');await until(preview()+'.dataset.selected==="1"&&'+preview()+'.dataset.phase==="idle"',"dropdown deferred commit");
 await choose("segmented");await ev('document.getElementById("advanced").click()');await delay(550);
 const settings=await ev('(()=>{const c='+select("segmented")+',g=document.querySelector(".lp26-card-grid"),p=document.querySelector(".lp26-control-library"),n=c.querySelector(".lp26-advanced-field .lp26-field-title"),d=c.querySelector(".lp26-disclosure");return {full:Math.abs(c.getBoundingClientRect().width-g.getBoundingClientRect().width)<1,scroll:p.scrollHeight>p.clientHeight,green:getComputedStyle(n).color,number:c.querySelector(".lp26-advanced-fields input[type=number]").getBoundingClientRect().width,duration:getComputedStyle(d).transitionDuration,chevron:!!c.querySelector(".lp26-card-chevron svg")}})()');
 assert.ok(settings.full&&settings.scroll&&settings.number<=46&&settings.green==="rgb(176, 227, 180)"&&settings.duration.includes("0.45s")&&settings.chevron,JSON.stringify(settings));
 await ev(select("segmented")+'.querySelector(\'input[aria-label="Glass effect"]\').click()');await until(preview()+'.dataset.kind==="glass-segmented"',"native wrapped kind");
 await ev(select("segmented")+'.querySelector(\'input[aria-label="Glass effect"]\').click()');await until(preview()+'.dataset.kind==="segmented"',"native unwrapped kind");
 await ev(select("segmented")+'.querySelector(".lp26-card-heading").click()');await delay(500);
 assert.ok(await ev('document.body.dataset.canvasObject==="segmented"&&'+select("segmented")+'.querySelector(".lp26-disclosure").inert'),"Closing settings preserves selected object");
 await ev(select("segmented")+'.querySelector(".lp26-card-heading").click()');await delay(500);
 for(const [width,height] of [[390,844],[320,568],[844,390],[1600,900]]){
  await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:false});await delay(180);
  assert.ok(await ev('(()=>{const p=document.querySelector(".lp26-control-library"),c=document.querySelector(".lp26-control-card[data-expanded=true]"),g=document.querySelector(".lp26-card-grid"),d=document.getElementById("studio-mosaic-drawer"),r=p.getBoundingClientRect();return p.scrollWidth<=p.clientWidth+1&&Math.abs(c.getBoundingClientRect().width-g.getBoundingClientRect().width)<1&&r.bottom<=d.getBoundingClientRect().bottom+1&&!p.querySelector("canvas")})()'),"Icon-only inspector and compact settings fit "+width+"x"+height);
 }
 await ev('document.querySelector(".lp26-mosaic-choice").click()');assert.ok(await ev('document.body.dataset.canvasObject==="mosaic"&&document.getElementById("lp26-canvas-object").hidden'));
 await ev('controller.dispose()');assert.equal(await ev('!!document.querySelector(".lp26-control-library,#lp26-canvas-object")'),false);
 console.log("PASS: native Canvas object replacement, source-dependent pixels, click disclosure, live interactions, restored Mosaic");
}finally{try{socket?.close();}catch{}if(chrome&&chrome.exitCode===null){chrome.kill("SIGTERM");await delay(200);}server.close();try{rmSync(profile,{recursive:true,force:true,maxRetries:10,retryDelay:100});}catch{}rmSync(dist,{recursive:true,force:true});}
