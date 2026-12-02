// Owned browser fixture: actual Mac system font, Apple hardware GPU, no
// source font export or screenshot. Run on the connected Mac with Chrome.
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFileSync,mkdtempSync,existsSync,rmSync} from "node:fs";
import {spawn} from "node:child_process";
import {tmpdir} from "node:os";
import {join,resolve,extname} from "node:path";
import {fileURLToPath} from "node:url";
const root=resolve(fileURLToPath(new URL("../../sites/_apex/",import.meta.url))),research=resolve(fileURLToPath(new URL("./",import.meta.url)));
const html='<!doctype html><html><body data-studio-preview="landing-page"><div id="dashboard-title" style="font-family:system-ui,-apple-system,BlinkMacSystemFont,sans-serif;font-weight:550">DoFinances</div><div class="public-projects-title" style="font-family:system-ui,-apple-system,BlinkMacSystemFont,sans-serif;font-weight:550">Projects</div></body></html>';
const server=createServer((req,res)=>{
 try{
  const path=new URL(req.url,"http://localhost").pathname;
  if(path==="/"){res.writeHead(200,{"Content-Type":"text/html"});res.end(html);return;}
  const file=path.startsWith("/research/")?resolve(research,path.slice(10)):resolve(root,"."+path);
  if(!file.startsWith(root+"/")&&!file.startsWith(research+"/"))throw Error("path");
  const mime={".js":"text/javascript",".mjs":"text/javascript",".json":"application/json",".wgsl":"text/plain"};
  const bytes=readFileSync(file);res.writeHead(200,{"Content-Type":mime[extname(file)]||"application/octet-stream","Cache-Control":"no-store"});res.end(bytes);
 }catch{res.writeHead(404);res.end();}
});
await new Promise(ok=>server.listen(0,"127.0.0.1",ok));
const profile=mkdtempSync(join(tmpdir(),"dof-clock-qual-"));
const chrome=spawn(process.env.LP_BROWSER||"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",["--headless=new","--no-first-run","--no-default-browser-check","--enable-unsafe-webgpu","--remote-debugging-port=0","--user-data-dir="+profile,"about:blank"],{stdio:"ignore"});
let socket;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
try{
 let port;for(let i=0;i<100;i++){const f=join(profile,"DevToolsActivePort");if(existsSync(f)){port=Number(readFileSync(f,"utf8").split("\n")[0]);break;}await sleep(100);}
 assert.ok(port);
 const tab=await fetch("http://127.0.0.1:"+port+"/json/new?about:blank",{method:"PUT"}).then(r=>r.json());
 socket=new WebSocket(tab.webSocketDebuggerUrl);await new Promise((ok,fail)=>{socket.onopen=ok;socket.onerror=fail;});
 let seq=0;const pending=new Map();
 socket.onmessage=e=>{const m=JSON.parse(e.data),p=pending.get(m.id);if(p){pending.delete(m.id);m.error?p.reject(Error(JSON.stringify(m.error))):p.resolve(m.result);}};
 const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});socket.send(JSON.stringify({id,method,params}));});
 await send("Page.navigate",{url:"http://127.0.0.1:"+server.address().port+"/"});
 await sleep(300);
 const ev=async expression=>{const r=await send("Runtime.evaluate",{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;};
 const info=await ev('(async()=>{let a=await navigator.gpu.requestAdapter();return {platform:navigator.platform,vendor:a.info.vendor,architecture:a.info.architecture,isFallbackAdapter:a.info.isFallbackAdapter}})()');
 assert.equal(info.vendor,"apple");assert.equal(info.isFallbackAdapter,false);
 const results={};
 for(const text of process.argv.slice(2).length?process.argv.slice(2):["See Projects","DoFinances","Projects"]){
  results[text]=await ev('(async()=>{const m=await import("/research/home-clock-qualification.mjs");return m.runHomeClockQualification(undefined,'+JSON.stringify(text)+')})()');
  console.log(JSON.stringify({text,...results[text]}));
 }
 const workerParity=await ev('(async()=>{const m=await import("/research/clock-worker-qualification.mjs");return m.qualifyClockWorker()})()');
 assert.ok(workerParity.cases>=12&&workerParity.words>0);
 console.log(JSON.stringify({info,results,workerParity}));
}finally{socket?.close();chrome.kill();await new Promise(r=>{if(chrome.exitCode!==null)r();else chrome.once("exit",r);});server.close();rmSync(profile,{recursive:true,force:true,maxRetries:10,retryDelay:200});}
