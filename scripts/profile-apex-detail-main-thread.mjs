// Separate sampled CPU profile, never used as a performance admission receipt.
// Uses the same native WebGPU browser and signed-out fixture as the benchmark.
import assert from "node:assert/strict";
import {writeFileSync} from "node:fs";
import {resolve,join} from "node:path";
import {browser,routes,profiles,readyCode} from "./benchmark-apex-performance.mjs";
import {serveApex,assertApexPair} from "./apex-performance-fixture.mjs";
const root=resolve(process.env.APEX_PERF_PAIR_DIR),profile=process.env.APEX_PERF_PROFILE||"desktop",route=routes.find(r=>r.id===(process.env.APEX_PERF_ROUTE||"app-caviar"));
assert.equal(route?.kind,"detail");assertApexPair(root);
const results=[];
for(const variant of ["baseline","candidate"]){
 const fixture=await serveApex(join(root,variant),join(root,"artwork"));
 try{await browser(profile,async({cmd,js})=>{
  const url=new URL(fixture.origin+route.path);
  if(variant==="candidate")url.searchParams.set("apex-lp26-kernel",process.env.APEX_PERF_KERNEL||"rgb-hybrid-cache");
  await cmd("Page.navigate",{url:url.href});
  const start=Date.now();
  while(!await js("location.href==="+JSON.stringify(url.href)+"&&!!window.__apexBench&&!!document.body")){
   if(Date.now()-start>30000)throw Error("Navigation timeout");await new Promise(r=>setTimeout(r,50));
  }
  const startup=await js("("+readyCode+")("+JSON.stringify(route)+","+JSON.stringify(profiles[profile])+","+JSON.stringify(variant==="candidate"?"lp26":"home")+",\"visible\")");
  assert.ok((await js("window.__apexBench.adapter"))?.vendor==="apple");
  await cmd("Profiler.enable");await cmd("Profiler.setSamplingInterval",{interval:1000});
  await cmd("Profiler.start");
  const work=await js(`(async()=>{
    const a=()=>window.__dashboardWebGPU,b=window.__apexBench,scroll=document.getElementById("public-route-content"),max=scroll.scrollHeight-scroll.clientHeight;
    if(max<12)throw Error("Insufficient scroll extent");
    const wait=ms=>new Promise(r=>setTimeout(r,ms)),start=a().frameCount;
    for(let i=0;i<4;i++)for(const f of [.2,.4,.6,.8,.4,0]){
      await b.queue.onSubmittedWorkDone();
      const frame=a().frameCount;scroll.scrollTop=Math.round(max*f);
      const t=performance.now();
      while(a().frameCount<=frame){if(performance.now()-t>10000)throw Error("Missing scroll frame");await wait(10);}
      await b.queue.onSubmittedWorkDone();
    }
    return {frames:a().frameCount-start,errors:a().errors,mutations:a().redundantInternalMutations??0,title:a().projectTitleMask,storage:a().storageUploads};
  })()`);
  const {profile:cpu}=await cmd("Profiler.stop");await cmd("Profiler.disable");assert.deepEqual(work.errors,[]);
  const nodes=new Map(cpu.nodes.map(n=>[n.id,n])),self=new Map();
  for(let i=0;i<cpu.samples.length;i++)self.set(cpu.samples[i],(self.get(cpu.samples[i])||0)+(cpu.timeDeltas[i]||0));
  const hot=[...self].map(([id,us])=>({fn:nodes.get(id)?.callFrame?.functionName,url:nodes.get(id)?.callFrame?.url,line:nodes.get(id)?.callFrame?.lineNumber,ms:us/1000})).sort((a,b)=>b.ms-a.ms);
  results.push({variant,profile,route:route.id,artifact:fixture.artifactSHA256,startup,work,hot,cpu});
  console.log(JSON.stringify({variant,work,hot:hot.slice(0,25)}));
 });}finally{await fixture.close();}
}
writeFileSync(resolve(process.env.APEX_PERF_OUTPUT),JSON.stringify({scope:"sampled-main-thread-diagnostic",profile,route:route.id,results},null,2)+"\n");
