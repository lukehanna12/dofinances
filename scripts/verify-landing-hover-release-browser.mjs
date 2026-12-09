// Exercise the actual landing renderers in a local source-only browser.
// Account APIs are deliberately mocked on localhost; no real session or
// administrative service is used. Observe the real controller's outgoing
// float32 tile records before the renderer submits them to WebGPU.
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {spawn,execFileSync} from "node:child_process";
import {existsSync,mkdtempSync,readFileSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join,resolve,extname} from "node:path";
import {fileURLToPath} from "node:url";
const root=fileURLToPath(new URL("../sites/_apex/",import.meta.url));
const mime={".html":"text/html",".css":"text/css",".js":"text/javascript",".mjs":"text/javascript",".json":"application/json",".svg":"image/svg+xml",".avif":"image/avif",".webp":"image/webp",".png":"image/png",".jpg":"image/jpeg",".woff2":"font/woff2",".wgsl":"text/plain"};
const server=createServer((req,res)=>{
  const path=new URL(req.url,"http://localhost").pathname;
  if(path.startsWith("/api/")){
    res.writeHead(200,{"Content-Type":"application/json"});
    res.end(JSON.stringify(path==="/api/auth/me"?{user:{email:"fixture@example.invalid",verified:true,mfaEnabled:false}}:{}));return;
  }
  const file=resolve(root,"."+(path==="/"?"/index.html":path==="/app/"?"/app/index.html":path));
  if(!file.startsWith(root)){res.writeHead(403);res.end();return;}
  try{
    let bytes=readFileSync(file);
    if(path.endsWith("/dashboard-interaction.js")){
      // The test wraps writeTo, without changing its computation or data.
      bytes=bytes.toString().replace("export function createInteractionController()","function actualController()")+
        '\nexport function createInteractionController(){const c=actualController(),write=c.writeTo; c.writeTo=data=>{write(data);const copy=Array.from(data.subarray(0,c.count*20));window.__squareProbe={data:copy,focus:c.focusedTile,pressed:c.isPressed,at:performance.now()};if(window.__squareRecording)window.__squareRecording.push(window.__squareProbe);};return c;}';
    }
    res.writeHead(200,{"Content-Type":mime[extname(file)]||"application/octet-stream","Cache-Control":"no-store"});res.end(bytes);
  }catch{res.writeHead(404);res.end();}
});
await new Promise((ok,fail)=>{server.once("error",fail);server.listen(0,"127.0.0.1",ok);});
const origin="http://127.0.0.1:"+server.address().port;
const sleep=ms=>new Promise(ok=>setTimeout(ok,ms));
let binary;
for(const name of ["google-chrome-stable","google-chrome","chromium","chromium-browser"]){
  try{binary=execFileSync("which",[name],{encoding:"utf8"}).trim();break;}catch{}
}
if(!binary&&existsSync("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"))binary="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const profile=mkdtempSync(join(tmpdir(),"dof-hover-release-"));
let chrome,socket;
try{
  assert.ok(binary,"Chrome required");
  chrome=spawn(binary,["--headless=new","--no-sandbox","--disable-dev-shm-usage","--no-first-run","--enable-unsafe-webgpu",...(process.platform==="linux"?["--use-webgpu-adapter=swiftshader","--use-angle=swiftshader","--enable-unsafe-swiftshader"]:[]),"--remote-debugging-port=0","--user-data-dir="+profile,"about:blank"],{stdio:"ignore"});
  const portFile=join(profile,"DevToolsActivePort");
  for(let i=0;i<120&&!existsSync(portFile);i++){if(chrome.exitCode!==null)throw Error("CI_BROWSER_STARTUP: Chrome exited");await sleep(100);}
  assert.ok(existsSync(portFile),"CI_BROWSER_STARTUP: DevTools unavailable");
  const port=Number(readFileSync(portFile,"utf8").split("\n")[0]);
  const tab=await fetch("http://127.0.0.1:"+port+"/json/new?about:blank",{method:"PUT"}).then(r=>r.json());
  socket=new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((ok,fail)=>{socket.onopen=ok;socket.onerror=fail;});
  let seq=0;const pending=new Map();
  socket.onmessage=e=>{const m=JSON.parse(e.data),p=pending.get(m.id);if(!p)return;pending.delete(m.id);m.error?p.reject(Error(JSON.stringify(m.error))):p.resolve(m.result);};
  const cmd=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});socket.send(JSON.stringify({id,method,params}));});
  const evalJS=async expression=>{const r=await cmd("Runtime.evaluate",{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;};
  const until=async(expression,label,ms=45000)=>{const start=Date.now();while(Date.now()-start<ms){const r=await evalJS(expression);if(r)return r;await sleep(60);}throw Error(label+" "+JSON.stringify(await evalJS("window.__dashboardWebGPU||null")));};
  const move=(x,y)=>cmd("Input.dispatchMouseEvent",{type:"mouseMoved",x,y,buttons:0});
  await cmd("Page.enable");await cmd("Runtime.enable");
  await cmd("Emulation.setDeviceMetricsOverride",{width:1100,height:800,deviceScaleFactor:1,mobile:false});
  for(const path of ["/app/","/"]){
    await cmd("Page.navigate",{url:origin+path+"?webgpu-offscreen-ci=1&glass-source-proof=1"});
    await until('window.__dashboardWebGPU?.status==="ready"&&window.__squareProbe?.data.length>0',path+" actual WebGPU startup");
    assert.equal(await evalJS("window.__dashboardWebGPU.offscreenPixelProof[3]"),255,path+" real GPU attachment readback");
    const idx=await until('(()=>{const a=window.__squareProbe?.data,c=document.getElementById("dashboard-webgpu-scene");if(!a||!c)return false;const top=c.getBoundingClientRect().top;for(let i=0;i<Math.min(a.length/20,window.__dashboardWebGPU.tiles);i++){const p=i*20,[x,y,w,h]=a.slice(p,p+4);if(w>25&&h>25&&x>220&&x+w<innerWidth-150&&y+top>170&&y+top+h<innerHeight-150&&a[p+18]>.8)return i+1;}return false})()',path+" visible moving tile")-1;
    const position=()=>evalJS('(()=>{const p='+idx+'*20,a=window.__squareProbe.data,c=document.getElementById("dashboard-webgpu-scene");return [a[p],a[p+1]+c.getBoundingClientRect().top,a[p+2],a[p+3]]})()');
    let rect=await position();
    // Move slowly through the actual moving bounds, with no button held.
    for(let i=0;i<=24;i++){
      const prior=await evalJS("window.__squareProbe.at");
      rect=await position();await move(rect[0]+rect[2]*(.12+.76*i/24),rect[1]+rect[3]*.5);await sleep(35);
      // Software WebGPU can coalesce many physical mouse events into one
      // scene frame. Require intermediate rendered samples of the sweep,
      // rather than silently testing only the final pointer location.
      if(i%4===0)await until("window.__squareProbe.at>"+prior,path+" sweep frame");
    }
    await until('(()=>{const q=window.__squareProbe,p='+idx+'*20;return q.focus==='+idx+'&&q.data[p+12]>.8&&q.data[p+14]>.65*q.data[p+2]})()',path+" original hover peak at exit edge");
    await evalJS("window.__squareRecording=[window.__squareProbe]");
    // Cross the actual right edge by a few pixels and stop. The tile
    // moves vertically, so it cannot legitimately re-enter this pointer.
    rect=await position();
    await move(rect[0]+rect[2]+3,rect[1]+rect[3]*.5);
    // The real controller clamps integration to 50ms per scene frame.
    // CI SwiftShader measured ~1.28s per full submission in run
    // 48400632822; an 18s wall deadline expired before spring extinction.
    // Keep zero extinction and every sample assertion mandatory, while
    // allowing a bounded number of slow actual scene submissions.
    await until('window.__squareProbe.focus!=='+idx+'&&window.__squareProbe.data['+(idx*20+12)+']===0',path+" released light",90000);
    const dark=await evalJS("({at:window.__squareProbe.at,count:window.__squareRecording.length})");
    // A wall-clock sleep alone could observe no frames on a software GPU.
    // Require both the full 650ms observation and three later submissions.
    await until("window.__squareProbe.at>="+(dark.at+650)+"&&window.__squareRecording.length>="+(dark.count+3),path+" post-extinction rendered frames",45000);
    const frames=await evalJS("window.__squareRecording");
    const exit=frames.findIndex(f=>f.focus!==idx);
    assert.ok(exit>0&&frames.length-exit>=5,path+" release and post-extinction frames");
    let previous=null,samples=0;
    for(const [n,f] of frames.slice(exit-1).entries()){
      const p=idx*20,[,,w,h]=f.data.slice(p,p+4),[hover,press,x,y]=f.data.slice(p+12,p+16);
      assert.equal(press,0);if(n)assert.notEqual(f.focus,idx);
      const reach=Math.max(24,Math.min(w,h)*.8),field=[];
      for(let j=0;j<=10;j++)for(let i=0;i<=10;i++)field.push(.075*hover*Math.exp(-((w*i/10-x)**2+(h*j/10-y)**2)/reach**2));
      if(previous)for(let k=0;k<field.length;k++){assert.ok(field[k]<=previous[k]+1e-7,path+" renewed hover contribution");samples++;}
      previous=field;
    }
    assert.ok(previous.every(v=>v===0));
    console.log("PASS "+path+" real WebGPU renderer, "+(frames.length-exit)+" release frames, "+samples+" non-increasing shader light comparisons");
  }
}finally{
  socket?.close();chrome?.kill();if(chrome&&chrome.exitCode===null)await Promise.race([new Promise(ok=>chrome.once("exit",ok)),sleep(2000)]);
  rmSync(profile,{recursive:true,force:true,maxRetries:3});await new Promise(ok=>server.close(ok));
}
