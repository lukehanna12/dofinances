// Per-cell paired report; no pooled acceptance or missing samples.
import assert from "node:assert/strict";
import {readFileSync,readdirSync,writeFileSync} from "node:fs";
import {resolve,join} from "node:path";
import {routes} from "./benchmark-apex-performance.mjs";
const dir=resolve(process.argv[2]),files=readdirSync(dir,{recursive:true}).filter(f=>f.endsWith(".json")).map(f=>JSON.parse(readFileSync(join(dir,f),"utf8"))).filter(x=>x.paired&&x.measurementScope!=="startup-only");
assert.ok(files.length>0);
const samples=files.flatMap(f=>f.results),errors=files.flatMap(f=>f.failures),cells=[];
const median=xs=>{const a=[...xs].sort((x,y)=>x-y);return a.length?a[Math.floor(a.length/2)]:null;};
const keys=["readyMs","gpuReadyMs","rafP95Ms","interactionP50Ms","interactionP95Ms","taskMs","scriptMs","layoutMs","heapBytes","networkBytes","completedFramesPerSecond"];
for(const route of routes)for(const profile of ["desktop","phone"])for(const cache of ["cold","warm"]){
 const subset=samples.filter(s=>s.route===route.id&&s.profile===profile&&s.cache===cache);
 const a=subset.filter(s=>s.variant==="baseline"),b=subset.filter(s=>s.variant==="candidate");
 const pairs=a.map(x=>[x,b.find(y=>y.trial===x.trial)]).filter(p=>p[1]);
 const result={route:route.id,profile,cache,pairs:pairs.length,metrics:{}};
 for(const k of keys){
  const values=pairs.filter(([x,y])=>Number.isFinite(x.summary[k])&&Number.isFinite(y.summary[k]));
  if(!values.length)continue;
  const base=median(values.map(([x])=>x.summary[k])),candidate=median(values.map(([,y])=>y.summary[k]));
  const ratios=values.filter(([x,y])=>x.summary[k]>0&&y.summary[k]>0).map(([x,y])=>y.summary[k]/x.summary[k]);
  result.metrics[k]={baseline:base,candidate,ratio:base>0?candidate/base:null,pairedMedianRatio:median(ratios),allRatios:ratios};
 }
 cells.push(result);
}
const primary=["readyMs","gpuReadyMs","rafP95Ms","interactionP50Ms","interactionP95Ms","completedFramesPerSecond"];
const incomplete=cells.filter(c=>c.pairs<3||primary.filter(k=>k!=="completedFramesPerSecond"||c.route==="home").some(k=>!c.metrics[k]||c.metrics[k].allRatios.length<3)),regressions=cells.flatMap(c=>Object.entries(c.metrics).filter(([k,v])=>primary.includes(k)&&v.ratio!==null&&(k==="completedFramesPerSecond"?v.ratio<1:v.ratio>1)).map(([metric,v])=>({route:c.route,profile:c.profile,cache:c.cache,metric,...v})));
const output={files:files.length,samples:samples.length,errors,incomplete,regressions,cells};
writeFileSync("apex-paired-report.json",JSON.stringify(output,null,2)+"\n");
console.log(JSON.stringify({samples:samples.length,cells:cells.length,incomplete:incomplete.length,errors:errors.length,regressions:regressions.length,worst:regressions.sort((a,b)=>Math.abs(Math.log(b.ratio))-Math.abs(Math.log(a.ratio))).slice(0,15)},null,2));
// Qualification is fail-closed: not enough evidence or a measured primary
// regression is not a release pass. Noise investigation uses more pairs.
assert.equal(errors.length,0);assert.equal(incomplete.length,0);assert.equal(regressions.length,0);
