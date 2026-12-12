// Compare every bit of both Euclidean fields against the original host.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {performance} from "node:perf_hooks";
import {createHash} from "node:crypto";
const root=resolve(process.env.APEX_PERF_PAIR_DIR),file="assets/home-dashboard/dashboard-glass-silhouette.js";
const from=process.env.APEX_EDT_REFERENCE_DIR?resolve(process.env.APEX_EDT_REFERENCE_DIR):join(root,"baseline");
const baseline=await import(pathToFileURL(join(from,file))),candidate=await import(pathToFileURL(join(root,"candidate",file)));
let seed=0x61706578;const rand=()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/2**32;};
let bytes=0,count=0,baseMs=0,candidateMs=0;const timings=[];
const compare=(alpha,w,h,name)=>{
 for(const inside of [true,false]){
  let t=performance.now();const a=baseline.distanceTo(alpha,w,h,inside),at=performance.now()-t;
  t=performance.now();const b=candidate.distanceTo(alpha,w,h,inside),bt=performance.now()-t;
  const ab=Buffer.from(a.buffer,a.byteOffset,a.byteLength),bb=Buffer.from(b.buffer,b.byteOffset,b.byteLength);
  assert.ok(ab.equals(bb),JSON.stringify({w,h,name,inside}));
  bytes+=ab.length;count++;baseMs+=at;candidateMs+=bt;timings.push({w,h,name,inside,baselineMs:at,candidateMs:bt});
 }
};
// Edge cases, arbitrary byte alpha, sparse and dense glyph-like masks.
for(const [w,h] of [[1,1],[1,8192],[8192,1],[17,23],[63,65],[128,97],[544,544],[384,384],[1180,280],[1536,320]]){
 for(const mode of ["zero","full","single","sparse","dense","random"]){
  const a=new Uint8Array(w*h);
  for(let i=0;i<a.length;i++){
   if(mode==="full")a[i]=255;
   if(mode==="single"&&i===Math.floor(a.length/2))a[i]=128;
   if(mode==="sparse")a[i]=rand()<.025?255:0;
   if(mode==="dense")a[i]=rand()<.975?255:0;
   if(mode==="random")a[i]=Math.floor(rand()*256);
  }
  compare(a,w,h,mode);
 }
}
for(let i=0;i<100;i++){
 const w=1+Math.floor(rand()*80),h=1+Math.floor(rand()*80),a=new Uint8Array(w*h);
 for(let j=0;j<a.length;j++)a[j]=rand()*256;
 compare(a,w,h,"random-size");
}
const hash=p=>createHash("sha256").update(readFileSync(p)).digest("hex");
const receipt={reference:hash(join(from,file)),candidate:hash(join(root,"candidate",file)),count,bytes,baseMs,candidateMs,timings};
writeFileSync(resolve(process.env.APEX_PERF_OUTPUT),JSON.stringify(receipt,null,2)+"\n");
console.log(JSON.stringify({count,bytes,baseMs,candidateMs}));
