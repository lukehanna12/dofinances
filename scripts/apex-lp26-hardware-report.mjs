/* Strict paired comparison. Distinguish experimental timing/coverage from
   promotion admission; one sweep is useful evidence, not a release gate. */
import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {routes,documentRoutes} from "./benchmark-apex-performance.mjs";
import {ACCEPTANCE_POLICY,metricDecision,permitRedundantFrameCost} from "./apex-lp26/acceptance-policy.mjs";
const [output,...files]=process.argv.slice(2);
assert.ok(output&&files.length,"Supply output and exact receipt files");
const receiptHashes=new Set();
const receipts=files.flatMap(f=>{const bytes=readFileSync(f),hash=createHash("sha256").update(bytes).digest("hex");if(receiptHashes.has(hash))return [];receiptHashes.add(hash);return [JSON.parse(bytes)];});
const perf=receipts.filter(r=>r.paired&&r.measurementScope==="full"&&(!r.workload||r.workload==="standard")),transition=receipts.filter(r=>Array.isArray(r.records)&&r.records.some(s=>typeof s.from==="string"&&typeof s.to==="string"&&typeof s.action==="string")),proof=receipts.filter(r=>Array.isArray(r.variants));
const metrics=["readyMs","gpuReadyMs","totalGpuPassMs","gpuPassMsPerFrame","rafP95Ms","interactionP50Ms","interactionP95Ms","completedFramesPerSecond"];
const tMetrics=["firstFeedbackMs","firstDestinationCompleteMs","settledMs","frameP95Ms","frameP99Ms"];
const extendedMetrics=["validatedGpuReadyBootMs","pipelineCompilationSpanMs","rafP99Ms","scriptMs","taskMs","layoutMs","storageAllocatedBytes"];
const getExtended=(r,k)=>{
 const timings=r.startup?.startup;
 if(k==="validatedGpuReadyBootMs")return timings?.ready;
 if(k==="pipelineCompilationSpanMs")return r.pipelineCompilationPostWorkload?.spanMs??r.startup?.pipelineCompilation?.spanMs;
 if(k==="storageAllocatedBytes")return r.startup?.storage?.allocated;
 if(k==="rafP99Ms"){const a=[...(r.work?.steady?.rafMs||[])].sort((x,y)=>x-y);return a.length?a[Math.ceil(a.length*.99)-1]:null;}
 return r.summary?.[k];
};
const median=a=>{const b=[...a].sort((x,y)=>x-y);return b.length?(b[Math.floor((b.length-1)/2)]+b[Math.ceil((b.length-1)/2)])/2:null;};
const compare=(pairs,keys,get,required)=>{
 const out={};
 for(const key of keys){
  const valid=pairs.map(([a,b])=>[get(a,key),get(b,key)]).filter(([a,b])=>Number.isFinite(a)&&Number.isFinite(b)&&a>=0&&b>=0);
  const base=median(valid.map(a=>a[0])),candidate=median(valid.map(a=>a[1]));
  out[key]={pairs:valid.length,baseline:base,candidate,ratio:base>0?candidate/base:null,...metricDecision(key,base,candidate,valid.length,required)};
 }
 return out;
};
const pCells=[],tCells=[],extendedCells=[];
for(const profile of ["desktop","phone"])for(const route of routes)for(const cache of ["cold","warm"]){
 const pairs=[];
 for(const receipt of perf.filter(r=>r.profile===profile)){
  const cells=receipt.results.filter(r=>r.route===route.id&&r.cache===cache);
  for(const a of cells.filter(r=>r.variant==="baseline")){const b=cells.find(r=>r.variant==="candidate"&&r.trial===a.trial);if(b)pairs.push([a,b]);}
 }
 // Legacy cells remain useful diagnostics. Admission for the extended
 // measurements requires unique browser-document identities, not merely
 // three files that can contain the same run.
 const unique=[],seenDocuments=new Set();
 for(const [a,b] of pairs){
  const ids=[a.startup?.documentIdentity,b.startup?.documentIdentity];
  if(ids.some(id=>typeof id!=="string"||!id||seenDocuments.has(id))||ids[0]===ids[1])continue;
  ids.forEach(id=>seenDocuments.add(id));unique.push([a,b]);
 }
 const extended=compare(unique,extendedMetrics,getExtended,3);
 const core=compare(unique,metrics.filter(k=>k!=="completedFramesPerSecond"||route.id==="home"),(r,k)=>k==="totalGpuPassMs"?r.gpuTiming?.totalGpuPassMs:r.summary[k],3);
 // Fewer frames alone do not prove redundancy. Require an explicit
 // renderer-owned duplicate-mutation count and synchronized scroll events.
 const skipProof=route.kind==="auth"&&receipts.some(r=>
   r.profile===profile&&r.route===route.id&&r.adapter?.vendor==="apple"&&r.adapter?.isFallbackAdapter===false&&!r.errors?.length&&
   r.kernel==="rgb-hybrid-cache"&&r.artifactSHA256===perf[0]?.artifacts?.[1]?.sha256&&r.artworkSHA256===perf[0]?.artifacts?.[1]?.artwork&&
   Array.isArray(r.skipProof)&&new Set(r.skipProof.map(p=>p.attempt)).size>=24&&r.skipProof.every(p=>p.skipped>0&&p.frames===0&&p.submissions===0&&p.equal===true&&typeof p.priorSHA256==="string"&&/^[a-f0-9]{64}$/.test(p.priorSHA256)&&p.priorSHA256===p.presentedSHA256));
 const redundant=unique.filter(([a,b])=>{
   const x=a.gpuWorkload,y=b.gpuWorkload,removed=(a.gpuTiming?.renderedFrames??0)-(b.gpuTiming?.renderedFrames??0);
   if(route.kind==="home"||!x||!y||x.protocol!==y.protocol||removed<=0||x.events?.length!==6||y.events?.length!==6||
    !x.events.every((e,i)=>e.action===y.events[i].action&&e.frames>=1&&y.events[i].frames>=1&&
    (!["native-scroll-v1","native-auth-scroll-v1"].includes(x.protocol)||(e.synchronized===true&&y.events[i].synchronized===true&&e.scrollTop===y.events[i].scrollTop))))return false;
   if(route.kind==="auth")return skipProof&&Number.isFinite(x.exactStableCacheSkips)&&Number.isFinite(y.exactStableCacheSkips)&&y.exactStableCacheSkips-x.exactStableCacheSkips>=removed;
   return x.protocol==="native-scroll-v1"&&Number.isFinite(x.redundantInternalMutations)&&Number.isFinite(y.redundantInternalMutations)&&y.redundantInternalMutations-x.redundantInternalMutations>=removed;
 });
 permitRedundantFrameCost(core,{proven:unique.length>=3&&redundant.length===unique.length,pairs:redundant.length,protocol:route.kind==="auth"?"exact-visible-cache-retention-v1":"native-scroll-v1"},[core.rafP95Ms,extended.rafP99Ms,core.interactionP50Ms,core.interactionP95Ms]);
 extendedCells.push({profile,route:route.id,cache,metrics:extended});
 pCells.push({profile,route:route.id,cache,metrics:core});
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
// New admission protocol: wall times cannot be taken from timestamp-instrumented
// runs. A first traversal of a fresh shell and an in-document replay are
// separate conditions; neither claims all individual edges are independently cold.
const transitionQualified=transition.filter(r=>r.cacheProtocol==="fresh-shell-then-same-document-replay-v1"&&r.transitionClock==="first-destination-submission-fence-v2");
const cacheTransitionCells=[];
for(const profile of ["desktop","phone"])for(const [from,to,action] of expectedEdges)for(const cachePhase of ["fresh-traversal","replay"])for(const captureMode of ["wall","gpu-diagnostic"]){
 const pairs=[],seen=new Set();
 for(const receipt of transitionQualified.filter(r=>r.profile===profile&&r.captureMode===captureMode)){
  const cells=receipt.records.filter(r=>r.from===from&&r.to===to&&r.action===action&&r.cachePhase===cachePhase);
  for(const a of cells.filter(r=>r.variant==="baseline")){
   const b=cells.find(r=>r.variant==="candidate"&&r.trial===a.trial);
   if(!b||!a.documentIdentity||!b.documentIdentity||a.method!==b.method)continue;
   if(action==="home-detail"&&a.method!=="actual-mosaic-link")continue;
   if(captureMode==="wall"&&(a.gpuTiming||b.gpuTiming))continue;
   const validGPU=r=>r.gpuTiming?.includesCopies===true&&!r.gpuTiming.truncated&&r.gpuTiming.renderedFrames>0&&r.gpuTiming.totalGpuPassMs>0&&r.gpuTiming.passes.every(p=>Number.isFinite(p.ms)&&p.ms>=0&&(!p.kind.startsWith("copy")||p.ms>0));
   if(captureMode==="gpu-diagnostic"&&(!validGPU(a)||!validGPU(b)))continue;
   const key=JSON.stringify([a.documentIdentity,b.documentIdentity]);if(seen.has(key))continue;
   seen.add(key);pairs.push([a,b]);
  }
 }
 const keys=captureMode==="wall"?tMetrics:["totalGpuPassMs","gpuPassMsPerFrame"];
 const get=(r,k)=>captureMode==="wall"?r[k]:k==="totalGpuPassMs"?r.gpuTiming.totalGpuPassMs:r.gpuTiming.totalGpuPassMs/r.gpuTiming.renderedFrames;
 cacheTransitionCells.push({profile,from,to,action,cachePhase,captureMode,metrics:compare(pairs,keys,get,3)});
}
const regression=(cells,flag="regression")=>cells.flatMap(c=>Object.entries(c.metrics).filter(([,v])=>v[flag]).map(([metric,v])=>({...Object.fromEntries(Object.entries(c).filter(([k])=>k!=="metrics")),metric,...v})));
const complete=cells=>cells.every(c=>Object.values(c.metrics).every(m=>m.complete));
const pRegression=regression(pCells),tRegression=regression(tCells),extendedRegressions=regression(extendedCells),cacheTransitionRegressions=regression(cacheTransitionCells);
const documentReceipts=receipts.filter(r=>r.paired&&r.measurementScope==="startup-only"&&r.results?.some(x=>x.startup?.documentOnly));
const documentCells=[];
for(const profile of ["desktop","phone"])for(const route of documentRoutes)for(const cache of ["cold","warm"]){
 const pairs=[],seen=new Set();
 for(const receipt of documentReceipts.filter(r=>r.profile===profile)){
  const cells=receipt.results.filter(r=>r.route===route.id&&r.cache===cache&&r.startup?.documentOnly);
  for(const a of cells.filter(r=>r.variant==="baseline")){
   const b=cells.find(r=>r.variant==="candidate"&&r.trial===a.trial);
   const ids=[a.startup?.documentIdentity,b?.startup?.documentIdentity];
   if(!b||ids.some(id=>typeof id!=="string"||!id||seen.has(id))||ids[0]===ids[1])continue;
   ids.forEach(id=>seen.add(id));pairs.push([a,b]);
  }
 }
 documentCells.push({profile,route:route.id,cache,metrics:compare(pairs,["readyMs"],(r,k)=>r.summary[k],3)});
}
const documentRegressions=regression(documentCells);
const unchangedDocumentSources=documentReceipts.length>0&&documentReceipts.every(r=>{
 const a=r.documentSources?.baseline,b=r.documentSources?.candidate;
 const keys=["verify","reset","assets/site-foundation.css","assets/account-security.css"];
 return a&&b&&keys.every(k=>typeof a[k]==="string"&&/^[a-f0-9]{64}$/.test(a[k])&&a[k]===b[k]);
});
const documentPass=unchangedDocumentSources&&complete(documentCells)&&!documentRegressions.length;
const parityCells=proof.flatMap(r=>r.results);
const parity={cells:parityCells.length,passed:parityCells.filter(r=>r.ok).length,bytes:parityCells.reduce((s,r)=>s+Object.values(r.proof.optimized).reduce((n,v)=>n+v.bytes,0),0),failures:proof.flatMap(r=>r.failures)};
const candidateKernels=[...new Set(perf.flatMap(r=>r.results.filter(s=>s.variant==="candidate").map(s=>s.startup.lp26?.kernelVariant)))];
const exactCoverage=parityCells.filter(r=>r.variant===candidateKernels[0]&&r.ok);
const exactPass=candidateKernels.length===1&&["desktop","phone"].every(p=>routes.every(r=>exactCoverage.some(c=>c.profile===p&&c.route===r.id)));
const skipReceipts=receipts.filter(r=>Array.isArray(r.skipProof));
const skipProofValid=r=>r.adapter?.vendor==="apple"&&r.adapter?.isFallbackAdapter===false&&!r.errors?.length&&new Set(r.skipProof.map(p=>p.attempt)).size>=24&&r.skipProof.every(p=>p.skipped>0&&p.frames===0&&p.submissions===0&&p.equal===true&&typeof p.priorSHA256==="string"&&/^[a-f0-9]{64}$/.test(p.priorSHA256)&&p.priorSHA256===p.presentedSHA256);
const failures=[...receipts.flatMap(r=>r.failures||[]),...skipReceipts.filter(r=>!skipProofValid(r)).map(r=>({profile:r.profile,route:r.route,error:"Incomplete or mismatched visible cache-retention proof"}))];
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
const identities=[...new Set([...perf,...transition,...documentReceipts].map(pairIdentity))];
const validSha=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const candidateArtifact=perf[0]?.artifacts?.[1]?.sha256,baselineArtifact=perf[0]?.artifacts?.[0]?.sha256,artworkArtifact=perf[0]?.artifacts?.[1]?.artwork;
const sameArtifact=identities.length===1&&validSha(candidateArtifact)&&validSha(baselineArtifact)&&validSha(artworkArtifact)&&perf[0].artifacts[0].artwork===artworkArtifact&&proof.length>0&&proof.every(r=>r.artifactSHA256===candidateArtifact&&r.artworkSHA256===artworkArtifact)&&dynamic.length>0&&dynamic.every(r=>r.artifactSHA256===candidateArtifact&&r.artworkSHA256===artworkArtifact)&&skipReceipts.every(r=>r.artifactSHA256===candidateArtifact&&r.artworkSHA256===artworkArtifact);
const copyTiming=perf.length>0&&perf.every(r=>r.results.every(s=>s.gpuTiming?.includesCopies===true&&!s.gpuTiming.truncated&&s.gpuTiming.renderedFrames>0&&s.gpuTiming.totalGpuPassMs>0&&s.gpuTiming.passes.every(p=>Number.isFinite(p.ms)&&p.ms>=0&&(!p.kind.startsWith("copy")||p.ms>0))));
// Admission requires the diagnostic run to execute the same six workload
// actions as its counterpart, rather than comparing unrelated GPU samples.
const equivalentWorkload=perf.length>0&&perf.every(r=>r.results.every(a=>{
 if(a.variant!=="baseline")return true;
 const b=r.results.find(b=>b.variant==="candidate"&&b.route===a.route&&b.cache===a.cache&&b.trial===a.trial);
 const x=a.gpuWorkload,y=b?.gpuWorkload;
 return x&&y&&x.protocol===y.protocol&&x.events?.length===6&&y.events?.length===6&&
   x.events.every((e,i)=>e.action===y.events[i].action&&e.frames>=1&&y.events[i].frames>=1&&
     (!["native-scroll-v1","native-auth-scroll-v1"].includes(x.protocol)||(e.synchronized===true&&y.events[i].synchronized===true&&e.scrollTop===y.events[i].scrollTop)));
}));
const firstFrameTiming=perf.length>0&&perf.every(r=>r.interactionClock==="first-rendered-submission-fence-v1");
const extendedPerformancePass=complete(extendedCells)&&!extendedRegressions.length;
const cacheTransitionsPass=complete(cacheTransitionCells)&&!cacheTransitionRegressions.length;
const admitted=documentPass&&extendedPerformancePass&&cacheTransitionsPass&&matchedTransitionMethods&&sameTransitionClock&&sameArtifact&&copyTiming&&equivalentWorkload&&firstFrameTiming&&exactPass&&sameKernel&&samePackage&&nativePerformance&&nativeTransitions&&dynamicPass&&complete(pCells)&&!pRegression.length&&!failures.length;
const summary={admitted,acceptancePolicy:ACCEPTANCE_POLICY,documentPass,unchangedDocumentSources,documentRegressions:documentRegressions.length,documentSamples:documentReceipts.reduce((n,r)=>n+r.results.filter(x=>x.startup?.documentOnly).length,0),strictPerformanceRegressions:regression(pCells,"strictRegression").length,strictExtendedRegressions:regression(extendedCells,"strictRegression").length,strictCacheTransitionRegressions:regression(cacheTransitionCells,"strictRegression").length,extendedPerformancePass,cacheTransitionsPass,extendedRegressions:extendedRegressions.length,cacheTransitionRegressions:cacheTransitionRegressions.length,completeCacheTransitions:complete(cacheTransitionCells),cacheTransitionCells:cacheTransitionCells.length,package:perf.flatMap(r=>r.results).find(r=>r.variant==="candidate")?.startup.lp26?.version,candidateKernels,transitionKernels,sameKernel,matchedTransitionMethods,transitionClocks,sameTransitionClock,candidatePackages,transitionPackages,samePackage,sameArtifact,copyTiming,equivalentWorkload,firstFrameTiming,candidateArtifact,baselineArtifact,artworkArtifact,nativePerformance,nativeTransitions,dynamicPass,dynamicCells,performanceSamples:perf.reduce((s,r)=>s+r.results.length,0),transitionSamples:transition.reduce((s,r)=>s+r.records.length,0),performanceCells:pCells.length,transitionCells:tCells.length,completePerformance:complete(pCells),completeTransitions:complete(tCells),performanceRegressions:pRegression.length,transitionRegressions:tRegression.length,parity,exactPass,failures};
writeFileSync(output,JSON.stringify({summary,performance:pCells,documents:documentCells,documentRegressions,transitions:tCells,extendedPerformance:extendedCells,cacheTransitions:cacheTransitionCells,extendedRegressions,cacheTransitionRegressions,performanceRegressions:pRegression,transitionRegressions:tRegression},null,2)+"\n");
console.log(JSON.stringify(summary,null,2));
if(process.env.APEX_REQUIRE_ADMISSION==="1")assert.ok(admitted,"Apex LP26 release not admitted");
