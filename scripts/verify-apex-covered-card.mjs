import assert from "node:assert/strict";
import {writeFileSync} from "node:fs";
import {resolve,join} from "node:path";
import {browser,routes,profiles,readyCode} from "./benchmark-apex-performance.mjs";
import {serveApex} from "./apex-performance-fixture.mjs";
const root=resolve(process.env.APEX_PERF_PAIR_DIR),profile=process.env.APEX_PERF_PROFILE||"desktop",route=routes.find(r=>r.id===(process.env.APEX_PERF_ROUTE||"signin"));
const fixture=await serveApex(join(root,"candidate"),join(root,"artwork"));
try{await browser(profile,async({cmd,js})=>{
 const target=new URL(fixture.origin+route.path);const kernel=process.env.APEX_PERF_KERNEL||"rgb-card-cull";target.searchParams.set("apex-lp26-kernel",kernel);target.searchParams.set("apex-card-proof","1");target.searchParams.set("apex-general-reference","1");
 const url=target.href;await cmd("Page.navigate",{url});
 const start=Date.now();while(!await js("location.href==="+JSON.stringify(url)+"&&!!window.__apexBench&&!!document.body")){if(Date.now()-start>30000)throw Error("Navigation timeout");await new Promise(r=>setTimeout(r,50));}
 await js("("+readyCode+")("+JSON.stringify(route)+","+JSON.stringify(profiles[profile])+",\"lp26\",\"visible\")");
 for(let i=0;i<60;i++){
  const point=await js(`(()=>{const inputs=[...document.querySelectorAll("[data-auth-glass-input]")],r=inputs[${i}%inputs.length].getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()`);
  if(profile==="phone"){
   await cmd("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{...point,id:1}]});await new Promise(r=>setTimeout(r,160));await cmd("Input.dispatchTouchEvent",{type:"touchCancel",touchPoints:[]});
  }else{await cmd("Input.dispatchMouseEvent",{type:"mouseMoved",...(i%2===0?point:{x:1,y:1})});}
  await new Promise(r=>setTimeout(r,200));
  const proof=await js("window.__dashboardWebGPU.apexCardProof??null");if(proof?.failed||proof?.receipts.length>=24)break;
 }
 const result=await js(`(async()=>{await window.__apexBench.queue.onSubmittedWorkDone();await new Promise(r=>setTimeout(r,300));const a=window.__dashboardWebGPU;return {packageVersion:a.apexLP26?.version,kernel:a.apexLP26?.kernelVariant,proof:a.apexCardProof??null,cull:a.apexCardCull??null,errors:a.errors,adapter:window.__apexBench.adapter};})()`);
 writeFileSync(resolve(process.env.APEX_PERF_OUTPUT),JSON.stringify({...result,profile,route:route.id},null,2)+"\n");
 console.log(JSON.stringify({cull:result.cull,count:result.proof?.receipts.length,failed:result.proof?.failed,diffs:result.proof?.receipts.reduce((n,r)=>n+(r.differences||0),0),errors:result.errors}));
 assert.equal(result.kernel,kernel);assert.ok(result.adapter?.vendor==="apple"&&!result.adapter.isFallbackAdapter);assert.deepEqual(result.errors,[]);assert.ok(result.proof?.reference==="general"&&!result.proof.failed&&result.proof.receipts.length>=24);assert.ok(result.proof.receipts.every(r=>r.differences===0&&r.nonzero>0));
});}finally{await fixture.close();}
