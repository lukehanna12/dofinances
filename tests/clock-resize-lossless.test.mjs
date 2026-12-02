import test from "node:test";
import assert from "node:assert/strict";
import {alphaContours,contourDeviation} from "../sites/_apex/assets/home-dashboard/dashboard-glass-local-title.js";
import {clockGridCandidates} from "../sites/_apex/assets/home-dashboard/dashboard-home-clock-vector.js";
import {originalAlphaContours,originalContourDeviation,originalGridCandidates} from "./fixtures/clock-resize-baseline.mjs";
test("same alpha contours and topology in scalar and interleaved RGBA paths",()=>{
 for(const [w,h] of [[32,31],[113,89],[512,256]])for(const variant of [0,1,2]){
  const a=new Uint8Array(w*h),rgba=new Uint8ClampedArray(w*h*4);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const d=Math.min(Math.hypot(x-w*.33,y-h*.45)-h*.22,Math.hypot(x-w*.72,y-h*.55)-h*.13);
   const hole=h*.09-Math.hypot(x-w*.33,y-h*.45);
   const v=Math.round(Math.max(0,Math.min(255,127.5-180*Math.max(d,hole)+variant*.25)));
   a[y*w+x]=v;rgba[(y*w+x)*4+3]=v;
  }
  const ref=originalAlphaContours(a,w,h,8,.025,[4,4]);
  assert.deepEqual(alphaContours(a,w,h,8,.025,[4,4]),ref);
  assert.deepEqual(alphaContours(rgba,w,h,8,.025,[4,4],4),ref);
  const other=ref.contours.map(c=>c.map(s=>s.map(([x,y])=>[x+.017,y-.023])));
  assert.equal(contourDeviation(ref.contours,other),originalContourDeviation(ref.contours,other));
  assert.equal(contourDeviation(other,ref.contours),originalContourDeviation(other,ref.contours));
 }
 const saddle=Uint8Array.of(255,0,0,255);
 assert.throws(()=>alphaContours(saddle,2,2,1),/saddle/);
});
test("same grid candidate IDs and order, including degenerate and reversed segments",()=>{
 let seed=1234567;const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 for(const count of [1,4,50,256,1024]){
  const items=Array.from({length:count},(_,i)=>{const x=rand()-.5,y=rand()-.5,u=i%11===0?x:rand()-.5,v=i%11===0?y:rand()-.5;return [x,y,0,0,0,0,u,v,1,0,0,0];});
  const g={lo:[-.5,-.5],hi:[.5,.5],items};
  assert.deepEqual(clockGridCandidates(g),originalGridCandidates(g));
 }
});
