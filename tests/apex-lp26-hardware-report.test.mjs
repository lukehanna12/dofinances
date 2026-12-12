import test from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,writeFileSync,readFileSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {execFileSync} from "node:child_process";
import {fileURLToPath} from "node:url";
const report=fileURLToPath(new URL("../scripts/apex-lp26-hardware-report.mjs",import.meta.url));
test("transition admission requires distinct matched uninstrumented and GPU samples in both traversal phases",()=>{
 const dir=mkdtempSync(join(tmpdir(),"apex-report-"));
 try{
  const files=[];
  const write=(name,obj)=>{const path=join(dir,name);writeFileSync(path,JSON.stringify(obj));files.push(path);return path;};
  const pair=(trial,phase,mode,id,method="home-signin")=>["baseline","candidate"].map(variant=>({
   from:"home",to:"signin",action:"home-signin",method,variant,trial,cachePhase:phase,
   documentIdentity:variant+"-"+id,firstFeedbackMs:1,firstDestinationCompleteMs:2,settledMs:3,frameP95Ms:1,frameP99Ms:1,
   ...(mode==="gpu-diagnostic"?{gpuTiming:{includesCopies:true,truncated:false,renderedFrames:2,totalGpuPassMs:2,passes:[{kind:"beginRenderPass",ms:2}]}}:{})
  }));
  const receipt=(captureMode,records)=>({profile:"phone",transitionClock:"first-destination-submission-fence-v2",cacheProtocol:"fresh-shell-then-same-document-replay-v1",captureMode,records,failures:[]});
  const wall=receipt("wall",[...pair(0,"fresh-traversal","wall","a"),...pair(0,"replay","wall","a")]);
  const path=write("wall.json",wall);files.push(path);
  write("duplicate-different-json.json",{...wall,irrelevant:true});
  write("mixed.json",receipt("wall",pair(1,"fresh-traversal","gpu-diagnostic","b")));
  write("mismatched.json",receipt("wall",pair(2,"fresh-traversal","wall","c").map(r=>r.variant==="candidate"?{...r,method:"other"}:r)));
  write("gpu.json",receipt("gpu-diagnostic",pair(0,"fresh-traversal","gpu-diagnostic","d")));
  const output=join(dir,"output.json");execFileSync(process.execPath,[report,output,...files]);
  const r=JSON.parse(readFileSync(output));
  const cell=(phase,mode)=>r.cacheTransitions.find(c=>c.profile==="phone"&&c.from==="home"&&c.to==="signin"&&c.action==="home-signin"&&c.cachePhase===phase&&c.captureMode===mode);
  assert.equal(cell("fresh-traversal","wall").metrics.firstFeedbackMs.pairs,1);
  assert.equal(cell("replay","wall").metrics.firstFeedbackMs.pairs,1);
  assert.equal(cell("fresh-traversal","gpu-diagnostic").metrics.totalGpuPassMs.pairs,1);
  assert.equal(cell("replay","gpu-diagnostic").metrics.totalGpuPassMs.pairs,0);
  assert.equal(r.summary.cacheTransitionsPass,false);assert.equal(r.summary.admitted,false);
 }finally{rmSync(dir,{recursive:true,force:true});}
});

import {metricDecision,permitRedundantFrameCost,ACCEPTANCE_POLICY} from "../scripts/apex-lp26/acceptance-policy.mjs";
test("user-authorized margins are bounded; unmodified requirements remain strict",()=>{
 const check=(key,a,b,regression)=>assert.equal(metricDecision(key,a,b,3,3).regression,regression,key);
 check("readyMs",100,350,false);check("readyMs",100,350.001,true);
 check("gpuReadyMs",100,350,false);check("validatedGpuReadyBootMs",100,350.01,true);
 check("interactionP95Ms",20,40,false);check("firstFeedbackMs",20,40.001,true);
 check("settledMs",1000,1020.01,true);check("frameP99Ms",10,26.66,false);check("frameP99Ms",10,26.67,true);
 check("scriptMs",10,20,false);check("taskMs",200,220,false);check("taskMs",200,220.01,true);
 check("layoutMs",1,11,false);check("storageAllocatedBytes",100,101,true);
 check("totalGpuPassMs",100,100.001,true);check("gpuPassMsPerFrame",1,1.001,true);
 check("completedFramesPerSecond",60,59.99,true);
 check("pipelineCompilationSpanMs",1,10000,false);
 assert.equal(metricDecision("readyMs",null,null,0,3).complete,false);
 assert.equal(metricDecision("pipelineCompilationSpanMs",null,null,0,3).complete,false);
 assert.equal(ACCEPTANCE_POLICY.frameIntervalAdditionalMs,1000/60);
});
test("a per-frame GPU exception needs total-work improvement, redundancy evidence and passing pacing/latency",()=>{
 const make=()=>({gpuPassMsPerFrame:metricDecision("gpuPassMsPerFrame",2,4,3,3),totalGpuPassMs:metricDecision("totalGpuPassMs",20,18,3,3)});
 const pass=metricDecision("rafP95Ms",16,32,3,3),fail=metricDecision("rafP95Ms",16,33,3,3);
 let m=make();assert.equal(permitRedundantFrameCost(m,{proven:false},[pass]),false);
 m=make();assert.equal(permitRedundantFrameCost(m,{proven:true},[fail]),false);
 m=make();m.totalGpuPassMs.regression=true;assert.equal(permitRedundantFrameCost(m,{proven:true},[pass]),false);
 m=make();assert.equal(permitRedundantFrameCost(m,{proven:true},[pass]),true);assert.equal(m.gpuPassMsPerFrame.regression,false);assert.equal(m.gpuPassMsPerFrame.strictRegression,true);
});

test("one quantized display refresh remains one interval, not a new elapsed-time margin",()=>{
 const pass=metricDecision("rafP95Ms",66.6,83.3,3,3);
 assert.equal(pass.additionalRefreshIntervals,1);
 assert.equal(pass.regression,false);
 assert.equal(metricDecision("rafP99Ms",50.1,83.3,3,3).regression,true);
 assert.equal(metricDecision("rafP99Ms",10,26.7,3,3).regression,true);
 assert.equal(metricDecision("rafP99Ms",50,66.9,3,3).regression,true);
 assert.equal(metricDecision("interactionP95Ms",10,30.1,3,3).regression,true);
});
