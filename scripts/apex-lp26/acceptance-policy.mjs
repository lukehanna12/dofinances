// User-approved performance policy, 2026-12-11. All non-performance gates
// remain unchanged. 60 Hz is the tested benchmark display cadence.
export const ACCEPTANCE_POLICY=Object.freeze({
 id:"apex-lp26-2026-12-11-revised-v1",
 startupAdditionalMs:250,
 interactionAdditionalMs:20,
 frameIntervalAdditionalMs:1000/60,
 cpuAdditionalFraction:0.10,
 cpuAdditionalMinimumMs:10,
 gpuTotalAdditionalMs:0,
 asynchronousCompilation:"diagnostic-only",
 gpuPerFrame:"strict-unless-proven-redundant-submissions-eliminated",
 homeCompletedFramesPerSecond:"non-regression",
 storageAllocatedBytes:"non-regression"
});
const startup=new Set(["readyMs","gpuReadyMs","validatedGpuReadyBootMs"]);
const interaction=new Set(["interactionP50Ms","interactionP95Ms","firstFeedbackMs","firstDestinationCompleteMs","settledMs"]);
const pacing=new Set(["rafP95Ms","rafP99Ms","frameP95Ms","frameP99Ms"]);
const cpu=new Set(["scriptMs","taskMs","layoutMs"]);
export function metricDecision(key,baseline,candidate,pairs,required){
 const available=pairs>0&&Number.isFinite(baseline)&&Number.isFinite(candidate);
 const strictRegression=available&&(key==="completedFramesPerSecond"?candidate<baseline:candidate>baseline);
 const diagnostic=key==="pipelineCompilationSpanMs";
 let allowance=startup.has(key)?ACCEPTANCE_POLICY.startupAdditionalMs:
 interaction.has(key)?ACCEPTANCE_POLICY.interactionAdditionalMs:
 pacing.has(key)?ACCEPTANCE_POLICY.frameIntervalAdditionalMs:
 cpu.has(key)?Math.max(baseline*ACCEPTANCE_POLICY.cpuAdditionalFraction,ACCEPTANCE_POLICY.cpuAdditionalMinimumMs):0;
 if(!available)allowance=0;
 const delta=available?(key==="completedFramesPerSecond"?baseline-candidate:candidate-baseline):null;
 // RAF timestamps in the native Chrome fixture are reported in 0.1 ms
 // increments. A difference between two such timestamps can be rounded
 // by up to 0.1 ms. When BOTH durations lie on the measured 60 Hz lattice,
 // count discrete refresh intervals rather than treating 16.7 as more
 // than one refresh. No tolerance is added for off-lattice measurements.
 let refreshIntervals=null;
 if(available&&pacing.has(key)){
   const period=ACCEPTANCE_POLICY.frameIntervalAdditionalMs;
   const a=Math.round(baseline/period),b=Math.round(candidate/period);
   if(Math.abs(baseline-a*period)<=0.100000001&&Math.abs(candidate-b*period)<=0.100000001)
     refreshIntervals=b-a;
 }
 const regression=available&&!diagnostic&&(refreshIntervals===null?delta>allowance:refreshIntervals>1);
 return {strictRegression,regression,
   delta,allowance:diagnostic?null:allowance,diagnostic,
   ...(refreshIntervals===null?{}:{additionalRefreshIntervals:refreshIntervals}),
   complete:pairs>=required,
   decision:!available?(diagnostic?"not-measured-diagnostic":"missing"):diagnostic?"diagnostic":regression?"regression":strictRegression?"within-authorized-margin":"non-regression"};
}
export function permitRedundantFrameCost(metrics,evidence,pacingMetrics){
 const per=metrics.gpuPassMsPerFrame,total=metrics.totalGpuPassMs;
 if(!per?.regression||!per.complete||!total?.complete||total.regression||
    !evidence?.proven||!pacingMetrics.length||pacingMetrics.some(m=>!m?.complete||m.regression))return false;
 per.regression=false;
 per.decision="authorized-redundant-frame-exception";
 per.redundancyEvidence=evidence;
 return true;
}
