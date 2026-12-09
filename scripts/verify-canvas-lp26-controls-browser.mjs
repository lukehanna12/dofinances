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
const html=`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/assets/mosaic-lab.css"><link rel="stylesheet" href="/assets/canvas-controls.css"><body data-studio-canvas="true" style="background:#242424"><aside id="studio-mosaic-drawer" data-open="true" data-section="tint" style="height:540px;width:min(320px,calc(100vw - 24px));visibility:visible;opacity:1"><section id="studio-mosaic-lab"><header class="mosaic-toolbar">Controls</header><div class="mosaic-simple-content"><section class="mosaic-simple-page"><div class="mosaic-simple-grid" id="host"></div></section></div><footer class="canvas-inspector-footer"><label class="canvas-advanced-toggle">Show advanced <input id="advanced" type="checkbox"></label></footer></section></aside><script type="module">
import {mountLP26Controls} from "/assets/canvas-lp26-controls.js";
window.controller=mountLP26Controls(document.getElementById("host"),{signal:new AbortController().signal});
document.getElementById("advanced").onchange=e=>controller.setAdvanced(e.target.checked);
controller.setActive(true);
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
 await until('document.querySelector(".lp26-control-library").dataset.libraryReady==="true"',"pinned package import");
 const select=id=>'document.querySelector(\'.lp26-control-card[data-control="'+id+'"]\')';
 const preview=id=>select(id)+'.querySelector(".lp26-preview")';
 const click=async(x,y)=>{await send("Input.dispatchMouseEvent",{type:"mousePressed",x,y,button:"left",buttons:1,clickCount:1});await send("Input.dispatchMouseEvent",{type:"mouseReleased",x,y,button:"left",buttons:0,clickCount:1});};
 const scroll=async id=>{await ev(select(id)+'.scrollIntoView({block:"center"})');await until(preview(id)+'.dataset.rendered==="true"',id+" rendered pixels");};
 for(const id of ["button","segmented","toolbar","slider","dropdown","toggle"]){
  await scroll(id);const receipt=await ev('(()=>{const p='+preview(id)+',c=p.querySelector("canvas"),d=c.getContext("2d").getImageData(0,0,c.width,c.height).data;return {kind:p.dataset.kind,w:c.width,h:c.height,colors:new Set(Array.from({length:d.length/4},(_,i)=>[...d.slice(i*4,i*4+3)].join(","))).size}})()');
  assert.ok(receipt.w>0&&receipt.h>0&&receipt.colors>10,JSON.stringify({id,receipt}));console.log("PASS: LP26 actual rendered preview",id,receipt.kind);
 }
 await scroll("button");const button=await ev('(()=>{const r='+preview("button")+'.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+24}})()');await click(button.x,button.y);await until(select("button")+'.querySelector(".lp26-action-status").textContent==="Activated 1"',"button activation");
 await scroll("toggle");const old=await ev(preview("toggle")+".dataset.value");await ev(preview("toggle")+'.focus();'+preview("toggle")+'.dispatchEvent(new KeyboardEvent("keydown",{key:" ",bubbles:true}))');await until(preview("toggle")+'.dataset.value!=='+JSON.stringify(old),"native toggle keyboard change");
 await scroll("slider");await ev(preview("slider")+'.focus()');const initial=await ev('Number('+preview("slider")+'.dataset.value)');await ev(preview("slider")+'.dispatchEvent(new KeyboardEvent("keydown",{key:"ArrowRight",bubbles:true}))');assert.ok(await ev('Number('+preview("slider")+'.dataset.value)>'+initial));
 await scroll("dropdown");await ev(preview("dropdown")+'.focus();'+preview("dropdown")+'.dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",bubbles:true}))');await until(preview("dropdown")+'.dataset.phase==="open"',"dropdown opens");await ev(preview("dropdown")+'.dispatchEvent(new KeyboardEvent("keydown",{key:"ArrowDown",bubbles:true}));'+preview("dropdown")+'.dispatchEvent(new KeyboardEvent("keydown",{key:"ArrowDown",bubbles:true}));'+preview("dropdown")+'.dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",bubbles:true}))');await until(preview("dropdown")+'.dataset.selected==="1"&&'+preview("dropdown")+'.dataset.phase==="idle"',"dropdown deferred commit");
 await scroll("segmented");await ev(select("segmented")+'.querySelector(".lp26-card-heading").click()');await ev('document.getElementById("advanced").click()');await until(select("segmented")+'.dataset.expanded==="true"',"selected advanced");
 const settings=await ev('(()=>{const c='+select("segmented")+',g=document.querySelector(".lp26-card-grid"),p=document.querySelector(".lp26-control-library"),n=c.querySelector(".lp26-advanced-field .lp26-field-title");return {full:Math.abs(c.getBoundingClientRect().width-g.getBoundingClientRect().width)<1,scroll:p.scrollHeight>p.clientHeight,green:getComputedStyle(n).color,number:c.querySelector(".lp26-advanced-fields input[type=number]").getBoundingClientRect().width}})()');
 assert.ok(settings.full&&settings.scroll&&settings.number<=46&&settings.green==="rgb(176, 227, 180)",JSON.stringify(settings));
 await ev(select("segmented")+'.querySelector(\'input[aria-label="Glass effect"]\').click()');await until(preview("segmented")+'.dataset.kind==="segmented"',"glass wrapper toggle changes actual library kind");
 await ev(select("segmented")+'.querySelector(\'input[aria-label="Glass effect"]\').click()');await until(preview("segmented")+'.dataset.kind==="glass-segmented"',"glass wrapper restored");
 for(const [width,height] of [[390,844],[320,568],[844,390],[1600,900]]){
  await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:false});await delay(150);
  assert.ok(await ev('(()=>{const p=document.querySelector(".lp26-control-library"),c=document.querySelector(".lp26-control-card[data-expanded=true]"),g=document.querySelector(".lp26-card-grid"),d=document.getElementById("studio-mosaic-drawer"),r=p.getBoundingClientRect();return p.scrollWidth<=p.clientWidth+1&&Math.abs(c.getBoundingClientRect().width-g.getBoundingClientRect().width)<1&&r.bottom<=d.getBoundingClientRect().bottom+1})()'),"Advanced controls fit "+width+"x"+height);
 }
 await ev('controller.dispose()');assert.equal(await ev('!!document.querySelector(".lp26-control-library")'),false);
 console.log("PASS: real LP26 interactions, compact green advanced fields, glass wrapper variants and scroll containment");
}finally{try{socket?.close();}catch{}if(chrome&&chrome.exitCode===null){chrome.kill("SIGTERM");await delay(200);}server.close();try{rmSync(profile,{recursive:true,force:true,maxRetries:10,retryDelay:100});}catch{}rmSync(dist,{recursive:true,force:true});}
