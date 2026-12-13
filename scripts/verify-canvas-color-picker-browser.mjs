import {observeFixtureNetwork} from "./ci/fixture-network.mjs";
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFileSync,mkdtempSync,existsSync,rmSync} from "node:fs";
import {spawn,execFileSync} from "node:child_process";
import {tmpdir} from "node:os";
import {join} from "node:path";
const root=new URL("../studio/previews/",import.meta.url);
const html=`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/canvas-controls.css"><body data-studio-canvas="true" style="background:#242424"><button id="trigger" style="position:fixed;right:12px;bottom:12px">Color</button><script type="module">
import {mountColorPopover} from "/canvas-controls.js";
import {backdropSVG} from "/mosaic-canvas-study.js";
window.model={kind:"tint",first:"#abcdef",second:"#123456",dual:false,alpha:.5,angle:0,strength:1,depth:.5,rainbow:false};
window.controller=mountColorPopover({trigger:document.getElementById("trigger"),read:()=>window.model,write:patch=>Object.assign(window.model,patch),label:"Color",signal:new AbortController().signal});window.backdropSVG=backdropSVG;
</script>`;
const server=createServer((req,res)=>{try{const path=req.url.slice(1);if(!path){res.writeHead(200,{"Content-Type":"text/html"});return res.end(html);}
 if(!/^[a-z0-9-]+\.(?:js|css)$/.test(path)){res.writeHead(404);return res.end();}
 res.writeHead(200,{"Content-Type":path.endsWith(".css")?"text/css":"text/javascript"});res.end(readFileSync(new URL(path,root)));}catch{res.writeHead(404);res.end();}});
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
 await send("Page.enable");await send("Runtime.enable");const finishNetwork=await observeFixtureNetwork(socket,send,"http://127.0.0.1:"+server.address().port);
 await send("Page.navigate",{url:"http://127.0.0.1:"+server.address().port+"/"});
 for(let i=0;i<100&&!await ev("!!window.controller");i++)await delay(50);assert.ok(await ev("!!window.controller"));
 const p='document.querySelector(".canvas-color-popover")',vis='n=>n&&n.getClientRects().length>0';
 const read=()=>ev(`(()=>{const p=${p},r=p.getBoundingClientRect(),visible=${vis};return {bounds:[r.left,r.top,r.right,r.bottom],buttons:[...p.querySelectorAll(".picker-options button")].filter(visible).map(b=>b.textContent),alpha:visible(p.querySelector('[aria-label="Alpha slider"]')),axis:visible(p.querySelector(".picker-axis")),hex:visible(p.querySelector('[aria-label="Hexadecimal color"]')),drop:visible(p.querySelector('[aria-label="Sample color"]')),copy:visible(p.querySelector('[aria-label="Copy hex color"]'))}})()`);
 for(const [width,height] of [[1280,844],[768,900],[390,844],[320,568],[844,390]]){
  await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:false});await ev('document.getElementById("trigger").click()');
  for(const kind of ["flat","gradient","steps","checker","tint"]){
   await ev('Object.assign(model,{kind:'+JSON.stringify(kind)+',dual:false,rainbow:false,angle:0});controller.refresh()');
   const x=await read();assert.ok(x.hex&&x.drop&&x.copy,JSON.stringify(x));assert.equal(x.alpha,kind==="tint");assert.equal(x.axis,false);
   assert.ok(x.bounds[0]>=7&&x.bounds[1]>=7&&x.bounds[2]<=width-7&&x.bounds[3]<=height-7,JSON.stringify(x));
   if(kind==="flat")assert.deepEqual(x.buttons,[]);
   if(kind==="checker")assert.deepEqual(x.buttons,["Color 1","Color 2"]);
   if(kind==="gradient"||kind==="steps"){
    assert.ok(x.buttons.includes("Rainbow"));await ev(`[...${p}.querySelectorAll("button")].find(b=>b.textContent==="Rainbow").click()`);assert.equal(await ev("model.rainbow"),true);assert.equal((await read()).axis,false);
   }
   if(kind==="tint"){
    await ev(`[...${p}.querySelectorAll("button")].find(b=>b.textContent==="Dual").click()`);assert.ok((await read()).axis);
    await ev(`[...${p}.querySelectorAll("button")].find(b=>b.textContent==="Color 2").click();(()=>{const n=${p}.querySelector('[aria-label="Hexadecimal color"]');n.value="#00ff00";n.dispatchEvent(new Event("input"))})()`);assert.equal(await ev("model.second"),"#00ff00");
    await ev(`(()=>{const n=${p}.querySelector('[aria-label="Boundary depth slider"]');n.value=".25";n.dispatchEvent(new Event("input"))})()`);assert.equal(await ev("model.depth"),.25);
    await ev(`(()=>{const n=${p}.querySelector(".picker-compass");n.scrollIntoView({block:"center"});n.focus();})()`);
    const q=await ev(`(()=>{const r=${p}.querySelector(".picker-compass").getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`);
    await send("Input.dispatchMouseEvent",{type:"mousePressed",x:q.x,y:q.y,button:"left",buttons:1,clickCount:1});await send("Input.dispatchMouseEvent",{type:"mouseMoved",x:q.x,y:q.y-15,button:"left",buttons:1});await send("Input.dispatchMouseEvent",{type:"mouseReleased",x:q.x,y:q.y-15,button:"left",buttons:0,clickCount:1});
    assert.equal(await ev("model.angle"),30,"Real pointer drag rotates compass by 2 degrees per pixel");
   }
  }
  await ev('document.querySelector(".canvas-color-popover [aria-label=\\\"Close color selector\\\"]")?.click()');assert.equal(await ev(p+".hidden"),true);
  console.log("PASS: production picker mode/hex/alpha/compass controls "+width+"x"+height);
 }
 await ev('document.body.dataset.mosaicPopout="true";Object.assign(model,{kind:"tint",dual:true});controller.refresh();document.getElementById("trigger").click()');
 const popped=await read();assert.ok(popped.hex&&popped.drop&&popped.copy&&popped.alpha&&popped.axis,"Popped inspector must expose the same color dialog");
 await ev('document.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true}))');assert.equal(await ev(p+".hidden"),true);
 console.log("PASS: popped inspector color dialog and Escape dismissal");
 // Decode the actual production SVG through Chromium, then read the source
 // pixels that the renderer samples. No substitute CSS gradient is tested.
 const pixels=await ev(`(async()=>{
  async function read(name,options,points,flat="#61758c"){
   const svg=backdropSVG(name,flat,390,844,options),img=new Image();
   img.src="data:image/svg+xml;charset=utf-8,"+encodeURIComponent(svg);await img.decode();
   const c=document.createElement("canvas");c.width=img.naturalWidth;c.height=img.naturalHeight;
   const ctx=c.getContext("2d",{willReadFrequently:true});ctx.drawImage(img,0,0);
   return points.map(([x,y])=>Array.from(ctx.getImageData(x,y,1,1).data));
  }
  return {
   flat:await read("color",{},[[0,0],[1599,899]],"#123456"),
   gradient:await read("gradient",{gradientFirst:"#123456",gradientSecond:"#abcdef"},[[0,450],[800,450],[1599,450]]),
   rainbow:await read("gradient",{gradientRainbow:true},Array.from({length:8},(_,i)=>[Math.min(1599,Math.floor(i*1600/7)),450])),
   steps:await read("bands",{stepsColor:"#ff0000"},Array.from({length:8},(_,i)=>[i*200+100,450])),
   rainbowSteps:await read("bands",{stepsRainbow:true},Array.from({length:8},(_,i)=>[i*200+100,450])),
   rainbowBoundaries:await read("bands",{stepsRainbow:true},Array.from({length:7},(_,i)=>[[(i+1)*200-1,450],[(i+1)*200,450]]).flat()),
   checker:await read("checker",{checkerFirst:"#123456",checkerSecond:"#abcdef"},[[25,25],[75,25],[25,75],[75,75]])
  };
 })()`);
 const near=(a,b)=>assert.ok(a.every((v,i)=>Math.abs(v-b[i])<=1),JSON.stringify({a,b}));
 assert.deepEqual(pixels.flat,[[18,52,86,255],[18,52,86,255]]);
 near(pixels.gradient[0],[18,52,86,255]);near(pixels.gradient[1],[95,129,163,255]);near(pixels.gradient[2],[171,205,239,255]);
 const anchors=[[23,19,27,255],[167,42,66,255],[246,188,57,255],[244,243,231,255],[36,125,88,255],[45,115,199,255],[103,68,178,255],[27,26,34,255]];
 pixels.rainbow.forEach((p,i)=>near(p,anchors[i]));
 pixels.steps.forEach((p,i)=>near(p,[Math.round(i*255/7),0,0,255]));
 assert.deepEqual(pixels.rainbowSteps,anchors);
 assert.deepEqual(pixels.rainbowBoundaries,anchors.slice(0,-1).flatMap((p,i)=>[p,anchors[i+1]]));
 assert.deepEqual(pixels.checker,[[171,205,239,255],[18,52,86,255],[18,52,86,255],[171,205,239,255]]);
 console.log("PASS: decoded production backdrop pixels for all six palette variants");

 finishNetwork();
}finally{try{socket?.close();}catch{}if(chrome&&chrome.exitCode===null){chrome.kill("SIGTERM");await delay(200);}server.close();try{rmSync(profile,{recursive:true,force:true,maxRetries:10,retryDelay:100});}catch{}}
