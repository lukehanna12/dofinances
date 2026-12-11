/* Strict paired comparison. Distinguish experimental timing/coverage from
   promotion admission; one sweep is useful evidence, not a release gate. */
import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
import {routes} from "./benchmark-apex-performance.mjs";
const [output,...files]=process.argv.slice(2);
assert.ok(output&&files.length,"Supply output and exact receipt files");
const receipts=files.map(f=>JSON.parse(readFileSync(f,"utf8")));
const perf=receipts.filter(r=>r.paired&&r.measurementScope==="full"),transition=receipts.filter(r=>Array.isArray(r.records)),proof=receipts.filter(r=>Array.isArray(r.variants));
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
const sameKernel=transitionKernels.length===1&&transitionKernels[0]===candidateKernels[0]&&typeof candidateKernels[0]==="string";
const admitted=exactPass&&sameKernel&&complete(pCells)&&complete(tCells)&&!pRegression.length&&!tRegression.length&&!failures.length;
const summary={admitted,package:perf.flatMap(r=>r.results).find(r=>r.variant==="candidate")?.startup.lp26?.version,candidateKernels,transitionKernels,sameKernel,performanceSamples:perf.reduce((s,r)=>s+r.results.length,0),transitionSamples:transition.reduce((s,r)=>s+r.records.length,0),performanceCells:pCells.length,transitionCells:tCells.length,completePerformance:complete(pCells),completeTransitions:complete(tCells),performanceRegressions:pRegression.length,transitionRegressions:tRegression.length,parity,exactPass,failures};
writeFileSync(output,JSON.stringify({summary,performance:pCells,transitions:tCells,performanceRegressions:pRegression,transitionRegressions:tRegression},null,2)+"\n");
console.log(JSON.stringify(summary,null,2));
if(process.env.APEX_REQUIRE_ADMISSION==="1")assert.ok(admitted,"Apex LP26 release not admitted");
