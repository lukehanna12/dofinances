import assert from "node:assert/strict";
import {writeFileSync} from "node:fs";
import {resolve,join} from "node:path";
import {browser,routes,profiles,readyCode} from "./benchmark-apex-performance.mjs";
import {serveApex} from "./apex-performance-fixture.mjs";
const root=resolve(process.env.APEX_PERF_PAIR_DIR),profile=process.env.APEX_PERF_PROFILE||"desktop";
const fixture=await serveApex(join(root,"candidate"),join(root,"artwork"));
try{
 await browser(profile,async({cmd,js})=>{
  const route=routes.find(r=>r.id==="home"),url=fixture.origin+"/?apex-lp26-kernel=rgb-clip-retain&apex-clip-proof=1";
  await cmd("Page.navigate",{url});
  const start=Date.now();
  while(!await js("location.href==="+JSON.stringify(url)+"&&!!window.__apexBench&&!!document.body")){
   if(Date.now()-start>30000)throw Error("Navigation timeout");await new Promise(r=>setTimeout(r,50));
  }
  await js("("+readyCode+")("+JSON.stringify(route)+","+JSON.stringify(profiles[profile])+",\"lp26\",\"visible\")");
  const result=await js(`(async()=>{
   const wait=ms=>new Promise(r=>setTimeout(r,ms));
   const t=performance.now();
   while(performance.now()-t<4000){
     const a=window.__dashboardWebGPU;
     if(a.apexClipProof?.failed||a.apexClipProof?.receipts?.length>=24)break;
     await wait(100);
   }
   await window.__apexBench.queue.onSubmittedWorkDone();await wait(300);
   const a=window.__dashboardWebGPU;
   return {packageVersion:a.apexLP26?.version,kernel:a.apexLP26?.kernelVariant,proof:a.apexClipProof??null,admission:a.apexClipAdmission,frames:a.apexNativeClipFrames??0,track:a.track,backdrop:a.studioLogoBackdrop,errors:a.errors,adapter:window.__apexBench.adapter};
  })()`);
  writeFileSync(resolve(process.env.APEX_PERF_OUTPUT),JSON.stringify({...result,profile,route:"home"},null,2)+"\n");
  console.log(JSON.stringify(result));
  assert.equal(result.kernel,"rgb-clip-retain");
  assert.ok(result.adapter?.vendor==="apple"&&!result.adapter.isFallbackAdapter);
  assert.deepEqual(result.errors,[]);
  assert.ok(result.proof&&!result.proof.failed&&result.proof.receipts.length>=12);
  assert.ok(result.proof.receipts.every(r=>r.differences===0&&r.nonzero>0));
 });
}finally{await fixture.close();}
