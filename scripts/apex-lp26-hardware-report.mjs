/* Strict paired comparison. Distinguish experimental timing/coverage from
   promotion admission; one sweep is useful evidence, not a release gate. */
import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
import {routes} from "./benchmark-apex-performance.mjs";
const [output,...files]=process.argv.slice(2);
assert.ok(output&&files.length,"Supply output and exact receipt files");
const receipts=files.map(f=>JSON.parse(readFileSync(f,"utf8")));
const perf=receipts.filter(r=>r.paired&&r.measurementScope==="full"&&(!r.workload||r.workload==="standard")),transition=receipts.filter(r=>Array.isArray(r.records)&&r.records.some(s=>typeof s.from==="string"&&typeof s.to==="string"&&typeof s.action==="string")),proof=receipts.filter(r=>Array.isArray(r.variants));
const metrics=["readyMs","gpuReadyMs","gpuPassMsPerFrame","rafP95Ms","interactionP50Ms","interactionP95Ms","completedFramesPerSecond"];
const tMetrics=["firstFeedbackMs","firstDestinationCompleteMs","settledMs","frameP95Ms","frameP99Ms"];
const median=a=>{const b=[...a].sort((x,y)=>x-y);return b.length?(b[Math.floor((b.length-1)/2)]+b[Math.ceil((b.length-1)/2)])/2:null;};
const compare=(pairs,keys,get,required)=>{
 const out={};
 for(const key of keys){
  const valid=pairs.map(([a,b])=>[get(a,key),get(b,key)]).filter(([a,b])=>Number.isFinite(a)&&Number.isFinite(b)&&a>=0&&b>=0);
  const base=median(valid.map(a=>a[0])),candidate=median(valid.map(a=>a[1]));
  out[key]={pairs:valid.length,baseline:base,candidate,ratio:base>0?candidate/base:null,regression:valid.length>0&&(key==="completedFramesPerSecond"?candidate<base:candidate>base),complete:valid.length>=required};
 }
 return out;
};
const pCells=[],tCells=[];
for(const profile of ["desktop","phone"])for(const route of routes)for(const cache of ["cold","warm"]){
 const pairs=[];
 for(const receipt of perf.filter(r=>r.profile===profile)){
  const cells=receipt.results.filter(r=>r.route===route.id&&r.cache===cache);
  for(const a of cells.filter(r=>r.variant==="baseline")){const b=cells.find(r=>r.variant==="candidate"&&r.trial===a.trial);if(b)pairs.push([a,b]);}
 }
 pCells.push({profile,route:route.id,cache,metrics:compare(pairs,metrics.filter(k=>k!=="completedFramesPerSecond"||route.id==="home"),(r,k)=>r.summary[k],3)});
}
const expectedEdges=[["home","signin","home-signin"],["signin","signup","auth-switch"],["signup","signin","auth-switch"],["signin","home","auth-back"],["home","signin","history-forward"],["signin","home","history-back"],["home","projects","home-projects"],["projects","home","gallery-back"]];
for(const r of routes.filter(r=>r.kind==="detail"))expectedEdges.push(["projects",r.id,"gallery-detail"],[r.id,"projects","detail-back"],["home",r.id,"home-detail"],[r.id,"home","detail-back"]);
for(const profile of ["desktop","phone"])for(const [from,to,action] of expectedEdges){
 const pairs=[];
 for(const receipt of transition.filter(r=>r.profile===profile)){
  const cells=receipt.records.filter(r=>r.from===from&&r.to===to&&r.action===action);
  for(const a of cells.filter(r=>r.variant==="baseline")){const b=cells.find(r=>r.variant==="candidate"&&r.trial===a.trial);if(b)pairs.push([a,b]);}
 }
 tCells.push({profile,from,to,action,metrics:compare(pairs,tMetrics,(r,k)=>r[k],3),methods:pairs.map(([a,b])=>[a.method,b.method])});
}
const regression=cells=>cells.flatMap(c=>Object.entries(c.metrics).filter(([,v])=>v.regression).map(([metric,v])=>({...Object.fromEntries(Object.entries(c).filter(([k])=>k!=="metrics")),metric,...v})));
const complete=cells=>cells.every(c=>Object.values(c.metrics).every(m=>m.complete));
const pRegression=regression(pCells),tRegression=regression(tCells);
const parityCells=proof.flatMap(r=>r.results);
const parity={cells:parityCells.length,passed:parityCells.filter(r=>r.ok).length,bytes:parityCells.reduce((s,r)=>s+Object.values(r.proof.optimized).reduce((n,v)=>n+v.bytes,0),0),failures:proof.flatMap(r=>r.failures)};
const candidateKernels=[...new Set(perf.flatMap(r=>r.results.filter(s=>s.variant==="candidate").map(s=>s.startup.lp26?.kernelVariant)))];
const exactCoverage=parityCells.filter(r=>r.variant===candidateKernels[0]&&r.ok);
const exactPass=candidateKernels.length===1&&["desktop","phone"].every(p=>routes.every(r=>exactCoverage.some(c=>c.profile===p&&c.route===r.id)));
const failures=receipts.flatMap(r=>r.failures||[]);
const transitionKernels=[...new Set(transition.flatMap(r=>r.records.filter(s=>s.variant==="candidate").map(s=>s.kernel)))];
const matchedTransitionMethods=transition.length>0&&tCells.every(c=>c.methods.every(([a,b])=>a===b));
const transitionClocks=[...new Set(transition.map(r=>r.transitionClock||"legacy-observation"))];
const sameTransitionClock=transitionClocks.length===1&&transitionClocks[0]==="first-destination-submission-fence-v2";
const sameKernel=transitionKernels.length===1&&transitionKernels[0]===candidateKernels[0]&&typeof candidateKernels[0]==="string";
const candidatePackages=[...new Set(perf.flatMap(r=>r.results.filter(s=>s.variant==="candidate").map(s=>s.startup.lp26?.version)))];
const transitionPackages=[...new Set(transition.flatMap(r=>r.records.filter(s=>s.variant==="candidate").map(s=>s.packageVersion)))];
const samePackage=candidatePackages.length===1&&typeof candidatePackages[0]==="string"&&transitionPackages.length===1&&transitionPackages[0]===candidatePackages[0];
const native=adapter=>adapter?.vendor==="apple"&&adapter?.isFallbackAdapter===false;
const nativePerformance=perf.length>0&&perf.every(r=>r.results.every(s=>native(s.startup.adapter)&&s.startup.presentation==="visible"));
const nativeTransitions=transition.length>0&&transition.every(r=>r.records.every(s=>native(s.adapter)));
const dynamic=receipts.filter(r=>r.proof&&Array.isArray(r.proof.receipts));
const dynamicCells=["desktop","phone"].flatMap(profile=>["home","projects","signin","signup"].map(route=>({
 profile,route,passed:candidateKernels.length===1&&dynamic.some(r=>r.profile===profile&&r.route===route&&r.kernel===candidateKernels[0]&&r.packageVersion===candidatePackages[0]&&native(r.adapter)&&!r.errors?.length&&r.proof.reference==="general"&&!r.proof.failed&&new Set(r.proof.receipts.map(p=>p.frame)).size>=24&&r.proof.receipts.every(p=>p.bytes>0&&p.differences===0&&p.nonzero>0&&(route==="home"?p.active>0:route==="projects"?p.rects>0:p.removed>0)))
})));
const dynamicPass=dynamicCells.every(c=>c.passed);
const pairIdentity=r=>JSON.stringify(r.artifacts||[]);
const identities=[...new Set([...perf,...transition].map(pairIdentity))];
const validSha=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const candidateArtifact=perf[0]?.artifacts?.[1]?.sha256,baselineArtifact=perf[0]?.artifacts?.[0]?.sha256,artworkArtifact=perf[0]?.artifacts?.[1]?.artwork;
const sameArtifact=identities.length===1&&validSha(candidateArtifact)&&validSha(baselineArtifact)&&validSha(artworkArtifact)&&perf[0].artifacts[0].artwork===artworkArtifact&&proof.length>0&&proof.every(r=>r.artifactSHA256===candidateArtifact&&r.artworkSHA256===artworkArtifact)&&dynamic.length>0&&dynamic.every(r=>r.artifactSHA256===candidateArtifact&&r.artworkSHA256===artworkArtifact);
const copyTiming=perf.length>0&&perf.every(r=>r.results.every(s=>s.gpuTiming?.includesCopies===true&&s.gpuTiming.passes.filter(p=>p.kind.startsWith("copy")).every(p=>p.ms>0)));
const firstFrameTiming=perf.length>0&&perf.every(r=>r.interactionClock==="first-rendered-submission-fence-v1");
const admitted=matchedTransitionMethods&&sameTransitionClock&&sameArtifact&&copyTiming&&firstFrameTiming&&exactPass&&sameKernel&&samePackage&&nativePerformance&&nativeTransitions&&dynamicPass&&complete(pCells)&&complete(tCells)&&!pRegression.length&&!tRegression.length&&!failures.length;
const summary={admitted,package:perf.flatMap(r=>r.results).find(r=>r.variant==="candidate")?.startup.lp26?.version,candidateKernels,transitionKernels,sameKernel,matchedTransitionMethods,transitionClocks,sameTransitionClock,candidatePackages,transitionPackages,samePackage,sameArtifact,copyTiming,firstFrameTiming,candidateArtifact,baselineArtifact,artworkArtifact,nativePerformance,nativeTransitions,dynamicPass,dynamicCells,performanceSamples:perf.reduce((s,r)=>s+r.results.length,0),transitionSamples:transition.reduce((s,r)=>s+r.records.length,0),performanceCells:pCells.length,transitionCells:tCells.length,completePerformance:complete(pCells),completeTransitions:complete(tCells),performanceRegressions:pRegression.length,transitionRegressions:tRegression.length,parity,exactPass,failures};
writeFileSync(output,JSON.stringify({summary,performance:pCells,transitions:tCells,performanceRegressions:pRegression,transitionRegressions:tRegression},null,2)+"\n");
console.log(JSON.stringify(summary,null,2));
if(process.env.APEX_REQUIRE_ADMISSION==="1")assert.ok(admitted,"Apex LP26 release not admitted");
