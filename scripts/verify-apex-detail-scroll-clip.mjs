// Independent same-frame reference for the bounded detail optical source.
// The candidate must exercise the retained path; an inactive optimization
// is not a passing result. This diagnostic is not a performance sample.
import assert from "node:assert/strict";
import {writeFileSync} from "node:fs";
import {resolve,join} from "node:path";
import {browser,routes,profiles,readyCode} from "./benchmark-apex-performance.mjs";
import {serveApex,assertApexPair} from "./apex-performance-fixture.mjs";
const root=resolve(process.env.APEX_PERF_PAIR_DIR),profile=process.env.APEX_PERF_PROFILE||"desktop";
assertApexPair(root);
const route=routes.find(r=>r.id===(process.env.APEX_PERF_ROUTE||"app-caviar"));
assert.equal(route?.kind,"detail");
const fixture=await serveApex(join(root,"candidate"),join(root,"artwork"));
try{
 await browser(profile,async({cmd,js})=>{
  const kernel=process.env.APEX_PERF_KERNEL||"rgb-hybrid-cache",url=new URL(fixture.origin+route.path);
  for(const [k,v] of [["apex-lp26-kernel",kernel],["apex-detail-clip-proof","1"],["apex-general-reference","1"]])url.searchParams.set(k,v);
  await cmd("Page.navigate",{url:url.href});
  const start=Date.now();
  while(!await js("location.href==="+JSON.stringify(url.href)+"&&!!window.__apexBench&&!!document.body")){
   if(Date.now()-start>30000)throw Error("Navigation timeout");await new Promise(r=>setTimeout(r,50));
  }
  await js("("+readyCode+")("+JSON.stringify(route)+","+JSON.stringify(profiles[profile])+",\"lp26\",\"visible\")");
  const result=await js(`(async()=>{
   const wait=ms=>new Promise(r=>setTimeout(r,ms));
   await wait(800);
   const target=document.querySelector("[data-project-detail-back]"),scroll=document.getElementById("public-route-content");
   if(!target||!scroll)throw Error("Missing detail back or scroll control");
   const max=Math.max(0,scroll.scrollHeight-scroll.clientHeight);
   window.__apexDetailClipProofArmed=true;
   for(let i=0;i<160;i++){
    // Scroll only where the upper back control remains in view. Use real
    // scrollTop and the normal synchronized submission, not fake geometry.
    scroll.scrollTop=Math.min(max,[0,8,16,24,32,16][i%6]);
    const r=target.getBoundingClientRect();
    const x=i%2?r.x+r.width/2:1,y=i%2?r.y+r.height/2:1;
    window.dispatchEvent(new PointerEvent("pointermove",{clientX:x,clientY:y,pointerType:"mouse",bubbles:true}));
    await wait(200);
    const proof=window.__dashboardWebGPU.apexDetailClipProof;
    if(proof?.failed||proof?.receipts?.length>=24)break;
   }
   await window.__apexBench.queue.onSubmittedWorkDone();await wait(300);
   const a=window.__dashboardWebGPU;
   return {packageVersion:a.apexLP26?.version,kernel:a.apexLP26?.kernelVariant,proof:a.apexDetailClipProof??null,stats:a.apexDetailClipFrames,errors:a.errors,adapter:window.__apexBench.adapter};
  })()`);
  writeFileSync(resolve(process.env.APEX_PERF_OUTPUT),JSON.stringify({...result,artifactSHA256:fixture.artifactSHA256,artworkSHA256:fixture.artworkSHA256,profile,route:route.id},null,2)+"\n");
  console.log(JSON.stringify({stats:result.stats,count:result.proof?.receipts.length,failed:result.proof?.failed,first:result.proof?.receipts[0],errors:result.errors}));
  assert.equal(result.kernel,kernel);assert.ok(result.adapter?.vendor==="apple"&&!result.adapter.isFallbackAdapter);
  assert.deepEqual(result.errors,[]);
  assert.ok(result.proof?.reference==="general"&&!result.proof.failed&&new Set(result.proof.receipts.map(r=>r.frame)).size>=24);
  assert.ok(result.proof.receipts.every(r=>r.bytes>0&&r.nonzero>0&&r.differences===0&&r.area>0&&r.area<1&&Math.abs(r.scroll-r.presented)<=1));
  assert.ok(new Set(result.proof.receipts.map(r=>r.scroll)).size>=3,"Scroll proof did not exercise distinct positions");
 });
}finally{await fixture.close();}
