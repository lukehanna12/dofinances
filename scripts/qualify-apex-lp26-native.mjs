// One foreground, sequential, restartable native qualification invocation.
// Never deploys or changes source/artifacts; the final report must admit.
// All receipt reuse is bound to the exact immutable input identity.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,existsSync,mkdirSync,renameSync} from "node:fs";
import {resolve,join} from "node:path";
import {spawnSync} from "node:child_process";
import {createHash} from "node:crypto";
import {assertApexPair,treeDigest} from "./apex-performance-fixture.mjs";
import {routes,documentRoutes} from "./benchmark-apex-performance.mjs";
import {ACCEPTANCE_POLICY} from "./apex-lp26/acceptance-policy.mjs";

const [pairArg,outputArg]=process.argv.slice(2);
assert.ok(pairArg&&outputArg,"Usage: node scripts/qualify-apex-lp26-native.mjs PAIR OUTPUT");
assert.equal(process.platform,"darwin","Native Apple GPU qualification requires macOS");
const pair=resolve(pairArg),out=resolve(outputArg),kernel="rgb-hybrid-cache";
const artifactIdentity=()=>{
 const roots=assertApexPair(pair),artwork=treeDigest(join(pair,"artwork"));
 return {baseline:treeDigest(roots.baseline),candidate:treeDigest(roots.candidate),artwork};
};
const identity=artifactIdentity();
mkdirSync(out,{recursive:true});
const indexPath=join(out,"qualification-index.json"),reportPath=join(out,"hardware-report.json");
const sha=b=>createHash("sha256").update(b).digest("hex");
const env=Object.fromEntries(Object.entries(process.env).filter(([key])=>!key.startsWith("APEX_")));
Object.assign(env,{APEX_PERF_PAIR_DIR:pair,APEX_PERF_PRESENTATION:"visible",APEX_PERF_KERNEL:kernel,APEX_PERF_REPEATS:"3"});
const implementationFiles=["scripts/benchmark-apex-performance.mjs","scripts/benchmark-apex-transitions.mjs","scripts/apex-lp26-hardware-report.mjs","scripts/apex-lp26/acceptance-policy.mjs","scripts/apex-lp26/gpu-timestamp-observer.mjs","scripts/verify-apex-lp26-parity.mjs","scripts/verify-apex-covered-card.mjs","scripts/verify-apex-joint-emission.mjs","scripts/verify-apex-retained-route.mjs","scripts/verify-apex-auth-cache-skip.mjs"];
const implementations=Object.fromEntries(implementationFiles.map(f=>[f,sha(readFileSync(f))]));
let index={identity,policy:ACCEPTANCE_POLICY,implementations,kernel,completed:{}};
if(existsSync(indexPath)){
 const old=JSON.parse(readFileSync(indexPath));
 assert.deepEqual(old.identity,identity,"Different artifact in existing qualification directory");
 assert.deepEqual(old.policy,ACCEPTANCE_POLICY,"Different acceptance policy");
 assert.deepEqual(old.implementations,implementations,"Different measurement implementation; use a new output directory");
 assert.equal(old.kernel,kernel);index=old;
}
const save=()=>writeFileSync(indexPath,JSON.stringify(index,null,2)+"\n");
save();
const samePair=d=>d.artifacts?.length===2&&d.artifacts[0].sha256===identity.baseline&&d.artifacts[1].sha256===identity.candidate&&d.artifacts.every(x=>x.artwork===identity.artwork);
const sameProof=d=>d.artifactSHA256===identity.candidate&&d.artworkSHA256===identity.artwork;
const rendererSource=readFileSync(join(pair,"candidate/assets/home-dashboard/dashboard-gpu-renderer.js"),"utf8");
const exactIdleRetention=rendererSource.includes("lastPresentedCache===cacheDisplay");
const desktopOnlyRetention=rendererSource.includes('matchMedia("(hover: hover) and (pointer: fine)").matches&&!matchMedia("(any-pointer: coarse)").matches&&navigator.maxTouchPoints===0');
const stages=[];
function add(id,script,settings,validate){
 stages.push({id,script,settings,validate});
}
const ids=routes.map(r=>r.id);
for(const profile of ["desktop","phone"]){
 const common={APEX_PERF_PROFILE:profile};
 add(profile+"-stationary","verify-apex-lp26-parity.mjs",{...common,APEX_PARITY_VARIANTS:kernel},d=>sameProof(d)&&d.profile===profile&&d.results?.length===ids.length&&d.results.every(r=>r.ok)&&!d.failures?.length);
 for(const route of ["home","projects","signin","signup"]){
  const script=route==="home"?"verify-apex-joint-emission.mjs":route==="projects"?"verify-apex-retained-route.mjs":"verify-apex-covered-card.mjs";
  add(profile+"-dynamic-"+route,script,{...common,APEX_PERF_ROUTE:route,...(route==="signup"&&profile==="phone"?{APEX_AUTH_CACHE_PROOF:"idle"}:{})},d=>sameProof(d)&&d.profile===profile&&d.route===route&&d.kernel===kernel&&d.proof?.reference==="general"&&!d.proof.failed&&d.proof.receipts?.length>=24&&d.proof.receipts.every(x=>x.nonzero>0&&x.differences===0)&&!d.errors?.length);
 }
 if(exactIdleRetention&&(!desktopOnlyRetention||profile==="desktop"))for(const route of ["signin","signup"])
  add(profile+"-visible-retention-"+route,"verify-apex-auth-cache-skip.mjs",{...common,APEX_PERF_ROUTE:route},d=>sameProof(d)&&d.profile===profile&&d.route===route&&d.kernel===kernel&&d.skipProof?.length===24&&d.skipProof.every(x=>x.equal&&x.skipped>0&&x.frames===0&&x.submissions===0)&&!d.errors?.length);
 add(profile+"-documents","benchmark-apex-performance.mjs",{...common,APEX_PERF_MODE:"startup",APEX_PERF_ROUTE:documentRoutes.map(r=>r.id).join(",")},d=>samePair(d)&&d.profile===profile&&d.results?.length===documentRoutes.length*12&&!d.failures?.length&&d.documentSources);
 // Independently sealed route receipts survive interrupted long sweeps.
 for(const route of ids)add(profile+"-screen-"+route,"benchmark-apex-performance.mjs",{...common,APEX_PERF_GPU_TIMESTAMPS:"1",APEX_PERF_ROUTE:route},d=>samePair(d)&&d.profile===profile&&d.results?.length===12&&d.results.every(r=>r.route===route&&r.gpuWorkload&&r.gpuTiming&&!r.gpuTiming.truncated)&&!d.failures?.length);
 for(const gpu of ["0","1"])for(const section of ["auth","gallery","shortcuts"]){
  const edges=section==="auth"?6:section==="gallery"?2+2*(ids.length-4):2*(ids.length-4);
  add(profile+"-transition-"+section+"-"+(gpu==="1"?"gpu":"wall"),"benchmark-apex-transitions.mjs",{...common,APEX_TRANSITION_CASE:section,APEX_TRANSITION_HOME_DETAIL_METHOD:"link-only",APEX_PERF_GPU_TIMESTAMPS:gpu},d=>samePair(d)&&d.profile===profile&&d.select===section&&d.records?.length===12*edges&&d.captureMode===(gpu==="1"?"gpu-diagnostic":"wall")&&!d.failures?.length);
 }
}
const receipts=[];
for(const stage of stages){
 const file=join(out,stage.id+".json"),entry=index.completed[stage.id];
 const valid=()=>{
  if(!entry||!existsSync(file))return false;
  const bytes=readFileSync(file);
  return sha(bytes)===entry.sha256&&stage.validate(JSON.parse(bytes));
 };
 if(valid()){console.log("VERIFIED "+stage.id);receipts.push(file);continue;}
 assert.deepEqual(artifactIdentity(),identity,"Qualification artifacts changed before "+stage.id);
 if(existsSync(file)){
   const prior=file+".partial-"+Date.now();
   renameSync(file,prior);console.log("Preserved incomplete receipt: "+prior);
 }
 delete index.completed[stage.id];save();
 console.log("RUN "+stage.id);
 const r=spawnSync(process.execPath,["scripts/"+stage.script],{env:{...env,...stage.settings,APEX_PERF_OUTPUT:file},stdio:"inherit"});
 assert.equal(r.status,0,"Stage failed: "+stage.id+" "+(r.error??r.signal??""));
 assert.deepEqual(artifactIdentity(),identity,"Qualification artifacts changed during "+stage.id);
 const bytes=readFileSync(file);assert.ok(stage.validate(JSON.parse(bytes)),"Incomplete or invalid receipt: "+stage.id);
 index.completed[stage.id]={sha256:sha(bytes),bytes:bytes.length};save();receipts.push(file);
}
const result=spawnSync(process.execPath,["scripts/apex-lp26-hardware-report.mjs",reportPath,...receipts],{env:{...env,APEX_REQUIRE_ADMISSION:"1"},stdio:"inherit"});
assert.equal(result.status,0,"Native release not admitted; report retained at "+reportPath);
assert.deepEqual(artifactIdentity(),identity);
console.log("NATIVE QUALIFICATION ADMITTED: "+identity.candidate);
