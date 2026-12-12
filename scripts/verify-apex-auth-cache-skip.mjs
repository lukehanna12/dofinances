// Independently verify that an exact no-op scheduler refresh keeps the
// previously presented visible browser frame, without another GPU submit.
// The separate covered-card proof establishes the cached texture's exact
// general-LP26 optical equivalence; this checks actual presentation retention.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {writeFileSync} from "node:fs";
import {resolve,join} from "node:path";
import {browser,routes,profiles,readyCode} from "./benchmark-apex-performance.mjs";
import {serveApex,assertApexPair} from "./apex-performance-fixture.mjs";
const root=resolve(process.env.APEX_PERF_PAIR_DIR),profile=process.env.APEX_PERF_PROFILE||"phone",route=routes.find(r=>r.id===(process.env.APEX_PERF_ROUTE||"signup"));
assert.ok(route?.kind==="auth");assertApexPair(root);
const fixture=await serveApex(join(root,"candidate"),join(root,"artwork"));
const kernel=process.env.APEX_PERF_KERNEL||"rgb-hybrid-cache",out=resolve(process.env.APEX_PERF_OUTPUT);
const wait=ms=>new Promise(r=>setTimeout(r,ms)),receipts=[];
try{
 await browser(profile,async({cmd,js})=>{
  const url=fixture.origin+route.path+(route.path.includes("?")?"&":"?")+"apex-lp26-kernel="+kernel;
  await cmd("Page.navigate",{url});
  const start=Date.now();while(!await js("location.href==="+JSON.stringify(url)+"&&!!window.__apexBench&&!!document.body")){
   if(Date.now()-start>30000)throw Error("Navigation timeout");await wait(50);
  }
  await js("("+readyCode+")("+JSON.stringify(route)+","+JSON.stringify(profiles[profile])+",\"lp26\",\"visible\")");
  const state=()=>js(`(()=>{const a=window.__dashboardWebGPU;return {frames:a.frameCount,submits:window.__apexBench.submits,skips:a.apexAuthCache?.skipped??0,stable:a.apexAuthCache?.stable??0,errors:a.errors,adapter:window.__apexBench.adapter,kernel:a.apexLP26?.kernelVariant,packageVersion:a.apexLP26?.version}})()`);
  const wake=()=>js('window.dispatchEvent(new Event("dofinances:glass-dropdown-change"))');
  const capture=async()=>{const x=await cmd("Page.captureScreenshot",{format:"png",fromSurface:true});return createHash("sha256").update(Buffer.from(x.data,"base64")).digest("hex");};
  let exercised=false;
  for(const fraction of [0,.5,1]){
   await js(`(()=>{const s=document.getElementById("public-route-content");s.scrollTop=Math.round((s.scrollHeight-s.clientHeight)*${fraction});})()`);
   await wait(1200);
   for(let i=0;i<8;i++){await wake();await wait(180);}
   if((await state()).skips>0){exercised=true;break;}
  }
  assert.ok(exercised,"Exact idle retention path not exercised");
  for(let i=0;i<24;i++){
   await js("window.__apexBench.queue.onSubmittedWorkDone()");
   const before=await state(),a=await capture();
   await wake();const deadline=Date.now()+4000;
   let after;
   do{await wait(60);after=await state();}while(after.skips===before.skips&&Date.now()<deadline);
   const b=await capture();
   receipts.push({attempt:i,skipped:after.skips-before.skips,frames:after.frames-before.frames,submissions:after.submits-before.submits,priorSHA256:a,presentedSHA256:b,equal:a===b});
   writeFileSync(out,JSON.stringify({artifactSHA256:fixture.artifactSHA256,artworkSHA256:fixture.artworkSHA256,profile,route:route.id,kernel,packageVersion:after.packageVersion,adapter:after.adapter,skipProof:receipts,errors:after.errors},null,2)+"\n");
   assert.ok(after.skips>before.skips&&after.frames===before.frames&&after.submits===before.submits&&a===b,"Idle retention changed the visible presentation or submitted a duplicate: "+JSON.stringify(receipts.at(-1)));
   assert.deepEqual(after.errors,[]);
  }
  const final=await state();
  assert.equal(final.adapter?.vendor,"apple");assert.equal(final.adapter?.isFallbackAdapter,false);
  writeFileSync(out,JSON.stringify({artifactSHA256:fixture.artifactSHA256,artworkSHA256:fixture.artworkSHA256,profile,route:route.id,kernel,packageVersion:final.packageVersion,adapter:final.adapter,skipProof:receipts,errors:final.errors},null,2)+"\n");
 });
}finally{await fixture.close();}
console.log("Verified "+receipts.length+" exact no-op visible-frame retentions");
