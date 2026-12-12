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
