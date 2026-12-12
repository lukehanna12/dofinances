import assert from "node:assert/strict";
import {writeFileSync} from "node:fs";
import {resolve,join} from "node:path";
import {browser,routes,profiles,readyCode} from "./benchmark-apex-performance.mjs";
import {serveApex} from "./apex-performance-fixture.mjs";
const root=resolve(process.env.APEX_PERF_PAIR_DIR),profile=process.env.APEX_PERF_PROFILE||"desktop";
const fixture=await serveApex(join(root,"candidate"),join(root,"artwork"));
const out=resolve(process.env.APEX_PERF_OUTPUT);
try{
 await browser(profile,async({cmd,js})=>{
  const kernel=process.env.APEX_PERF_KERNEL||"rgb-retain",route=routes.find(r=>r.id==="projects"),url=fixture.origin+"/projects?apex-lp26-kernel="+kernel+"&apex-retain-proof=1&apex-general-reference=1";
  await cmd("Page.navigate",{url});
  const start=Date.now();
  while(!await js("location.href==="+JSON.stringify(url)+"&&!!window.__apexBench&&!!document.body")){
   if(Date.now()-start>30000)throw Error("Navigation timeout");await new Promise(r=>setTimeout(r,50));
  }
  await js("("+readyCode+")("+JSON.stringify(route)+","+JSON.stringify(profiles[profile])+",\"lp26\",\"visible\")");
  const result=await js(`(async()=>{
   const wait=ms=>new Promise(r=>setTimeout(r,ms));
   await wait(800);
   const pick=()=>[...document.querySelectorAll(".project-showcase-card")].map(n=>n.getBoundingClientRect()).filter(r=>r.top>=80&&r.bottom<innerHeight-10);
   const points=pick();if(!points.length)throw Error("No visible card");
   for(let i=0;i<8;i++){
    const r=points[i%points.length];
    window.dispatchEvent(new PointerEvent("pointermove",{clientX:r.x+r.width*.5,clientY:r.y+r.height*.45,pointerType:"mouse",bubbles:true}));
    await wait(420);
    window.dispatchEvent(new PointerEvent("pointermove",{clientX:1,clientY:1,pointerType:"mouse",bubbles:true}));
    await wait(420);
   }
   await window.__apexBench.queue.onSubmittedWorkDone();await wait(300);
   const a=window.__dashboardWebGPU;
   return {packageVersion:a.apexLP26?.version,kernel:a.apexLP26?.kernelVariant,proof:a.apexRetainedProof,stats:a.projectRetained,admission:a.apexRetainAdmission,authOnlyFrames:a.authOnlyFrames,projectGlass:a.projectGlass?.scrollGeometry,errors:a.errors,adapter:window.__apexBench.adapter};
  })()`);
  writeFileSync(out,JSON.stringify({...result,artifactSHA256:fixture.artifactSHA256,artworkSHA256:fixture.artworkSHA256,profile,route:"projects"},null,2)+"\n");
  console.log(JSON.stringify(result));
  assert.equal(result.kernel,kernel);
  assert.ok(result.adapter?.vendor==="apple"&&!result.adapter.isFallbackAdapter);
  assert.deepEqual(result.errors,[]);
  assert.ok(result.proof?.reference==="general"&&!result.proof.failed&&new Set(result.proof.receipts.map(r=>r.frame)).size>=24&&result.proof.receipts.every(r=>r.rects>0&&r.nonzero>0));
  assert.ok(result.proof.receipts.every(r=>r.differences===0));
 });
}finally{await fixture.close();}
