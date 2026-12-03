import test from "node:test";
import assert from "node:assert/strict";
import {distanceTo} from "../sites/_apex/assets/home-dashboard/dashboard-glass-silhouette.js";

// Independent brute-force oracle retains the original separable Float32
// intermediate and finite background cost, including empty/full masks.
function reference(alpha,w,h,inside){
 const row=new Float32Array(w*h),out=new Float32Array(w*h);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  let best=1e9;
  for(let q=0;q<w;q++)best=Math.min(best,((alpha[y*w+q]>=128)===inside?0:1e9)+(x-q)**2);
  row[y*w+x]=best;
 }
 for(let x=0;x<w;x++)for(let y=0;y<h;y++){
  let best=Infinity;
  for(let q=0;q<h;q++)best=Math.min(best,row[q*w+x]+(y-q)**2);
  out[y*w+x]=best;
 }
 return out;
}
test("Binary row sweeps preserve exact squared distances for both seed polarities",()=>{
 let seed=123;
 const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed>>>24;};
 for(const [w,h] of [[1,1],[1,23],[23,1],[2,7],[7,2],[19,13],[64,37],[127,11]]){
  for(const pattern of [()=>0,()=>255,random,i=>i%7===0?127:128,i=>i%w===0?255:0]){
   const alpha=Uint8Array.from({length:w*h},(_,i)=>pattern(i));
   for(const inside of [true,false])assert.deepEqual(distanceTo(alpha,w,h,inside),reference(alpha,w,h,inside));
  }
 }
});
test("Wide sparse rows retain Float32 rounding and the finite background cost",()=>{
 const w=32000,alpha=new Uint8Array(w);alpha[0]=255;
 const got=distanceTo(alpha,w,1,true);
 for(let x=0;x<w;x++)assert.equal(got[x],Math.fround(Math.min(1e9,x*x)));
});
