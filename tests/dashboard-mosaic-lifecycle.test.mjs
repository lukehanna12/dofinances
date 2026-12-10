import test from "node:test";
import assert from "node:assert/strict";
import {createMosaicResourcePool,mosaicViewportLayout,MOSAIC_OPTICAL_GUARD,streamingMosaicEnabled} from "../sites/_apex/assets/home-dashboard/dashboard-mosaic-lifecycle.js";
import {createMosaicArrangement,createMosaicWindow,trackLayout,SQUARE_SIZE,streamFadeCount,streamFadeColumn,streamOpacity} from "../sites/_apex/assets/home-dashboard/dashboard-mosaic-stream.js";
import {createInteractionController,TILE_FLOATS} from "../sites/_apex/assets/home-dashboard/dashboard-interaction.js";
const ids=Array.from({length:15},(_,i)=>"p"+i);
test("Qualified streaming is default with explicit legacy rollback",()=>{
  assert.equal(streamingMosaicEnabled(""),true);
  assert.equal(streamingMosaicEnabled("?release=example"),true);
  assert.equal(streamingMosaicEnabled("?mosaic-stream=1"),true);
  assert.equal(streamingMosaicEnabled("?mosaic-stream=0"),false);
  assert.ok(MOSAIC_OPTICAL_GUARD>SQUARE_SIZE*.15);
});
test("Live pool preserves object identity and never creates a warm-only or empty tile",()=>{
  const a=createMosaicArrangement(ids),window=createMosaicWindow(a);
  const attached=new Set(),retired=new Set();
  const pool=createMosaicResourcePool({create:d=>({key:d.key,icon:d.icon}),attach:r=>attached.add(r),retire:r=>{attached.delete(r);retired.add(r);}});
  const l=trackLayout(390,{opticalGuard:MOSAIC_OPTICAL_GUARD});
  const first=window.update(l,800,.1,{verticalGuard:MOSAIC_OPTICAL_GUARD});
  const initial=pool.reconcile(first.visible);
  const before=new Map(initial.resources.map(r=>[r.key,r]));
  for(let i=0;i<100;i++){
    const frame=window.update(l,800,.1+i*.008,{verticalGuard:MOSAIC_OPTICAL_GUARD});
    const current=pool.reconcile(frame.visible);
    assert.equal(current.changed,false);
    assert.ok(current.resources.every(r=>before.get(r.key)===r));
    assert.equal(attached.size,frame.visible.length);
    assert.ok(frame.warm.cells.every(q=>!current.resources.some(r=>r.key===q.row+":"+q.col)));
  }
  const resize=window.update(trackLayout(1280,{opticalGuard:MOSAIC_OPTICAL_GUARD}),800,.9,{verticalGuard:MOSAIC_OPTICAL_GUARD});
  const expanded=pool.reconcile(resize.visible);
  assert.ok(expanded.changed);
  assert.ok(resize.retained.every(d=>expanded.resources.find(r=>r.key===d.key)===before.get(d.key)));
  const next=window.update(l,800,1.01,{verticalGuard:MOSAIC_OPTICAL_GUARD});
  const recycled=pool.reconcile(next.visible);
  assert.ok(recycled.changed&&retired.size>0);
  assert.equal(attached.size,next.visible.length);
  assert.equal(pool.stats().created-pool.stats().retired,pool.stats().live);
  pool.dispose();assert.equal(attached.size,0);
});
test("Spring state follows logical identity, not recycled index; no hover or press leaks to a new square",()=>{
  const c=createInteractionController();
  c.configure([[0,0,80,80],[100,0,80,80]],["a","b"]);
  c.move(40,40);c.setPressed(true);for(let i=0;i<12;i++)c.advance(.025);
  const before=c.snapshot()[0];assert.ok(before.hover>.9&&before.press>.9);
  c.configure([[100,0,80,80],[0,0,80,80]],["b","a"]);
  assert.equal(c.focusedTile,1);assert.equal(c.isPressed,true);
  assert.deepEqual(c.snapshot()[1],before);
  c.configure([[100,0,80,80],[0,0,80,80]],["b","new"]);
  assert.equal(c.isPressed,false);assert.equal(c.snapshot()[1].hover,0);assert.equal(c.snapshot()[1].press,0);
  assert.throws(()=>c.configure([[0,0,80,80],[100,0,80,80]],["same","same"]),TypeError);
});
test("Identical optical topology can be shared without sharing or changing per-square illumination",async()=>{
 const {createOpticalMeshCache,buildOpticalMesh,renderSurfaceLight,sampleOpticalPresentation}=await import("../sites/_apex/assets/public-home-glow-surface.js");
 const segments=[[.2,.5,.8,.5],[.5,.2,.5,.8]],colors=[[.5,.7,.9],[.9,.4,.7]],field=[50,50,90,80,70,40,75,70,50,60];
 const cache=createOpticalMeshCache(24*1024*1024);
 const first=cache.get("icon.svg?v=1",segments,.17,colors,field);
 const second=cache.get("icon.svg?v=1",segments,.17,colors,field);
 assert.equal(first,second);
 assert.equal(cache.stats().builds,1);assert.equal(cache.stats().hits,1);
 const reference=buildOpticalMesh(segments,.17,colors,field);
 for(const k of ["vertices","triangles","pointIndices","materialData","peak","rimPeak"])assert.deepEqual(first[k],reference[k]);
 const make=mesh=>({...mesh,ready:true,size:43,time:0,maximum:0,uniformStrength:0,values:new Float32Array(mesh.peak.length)});
 const a=make(first),b=make(second),r=make(reference);
 for(const [power,target,now] of [[.6,.6,100],[1,1,200],[.9,0,500],[.4,0,2000]]){
   const focus={sourceX:.7,sourceY:.4,proximity:.8,freeRelease:target===0};
   renderSurfaceLight(a,power,target,focus,now);
   renderSurfaceLight(r,power,target,focus,now);
   assert.deepEqual(sampleOpticalPresentation(a,43,true).rendered,sampleOpticalPresentation(r,43,true).rendered);
   assert.equal(b.maximum,0);assert.ok(b.values.every(v=>v===0));
 }
 assert.notEqual(cache.get("icon.svg?v=1",segments,.18,colors,field),first);
 assert.ok(cache.stats().bytes<=cache.stats().maxBytes);
 const uncached=createOpticalMeshCache(0);
 assert.notEqual(uncached.get("icon.svg?v=1",segments,.17,colors,field),uncached.get("icon.svg?v=1",segments,.17,colors,field));
 assert.equal(uncached.stats().entries,0);
});

test("Mobile optical guard follows scaled geometry; mirrored tracks have identical fades",()=>{
  for(const width of [375,390,414,820,1100,1920,3840])for(const mobile of [true,false]){
    const layout=mosaicViewportLayout(width,mobile);
    assert.equal(layout.guard,layout.square*(1.3*1.085-1)/2+1.15+3);
    if(!mobile)assert.equal(layout.guard,MOSAIC_OPTICAL_GUARD);
    const count=streamFadeCount(layout);
    assert.equal(count%2,mobile?0:1);
    for(let col=layout.contributing.first;col<=layout.contributing.last;col++){
      const a=streamFadeColumn(layout,col,count),b=streamFadeColumn(layout,-col-2*layout.offset,count);
      assert.equal(a+b,count-1);
      for(const slot of [-1,-.5,0,2.5,5,5.5,6])assert.ok(Math.abs(streamOpacity(slot,a,count)-streamOpacity(slot,b,count))<1e-14);
    }
  }
});

test("Stable per-occurrence coverage slots survive reorder, retirement, route reservation and contraction",async()=>{
 const {createMosaicCoverageSlots}=await import("../sites/_apex/assets/home-dashboard/dashboard-mosaic-resources.js");
 const allocator=createMosaicCoverageSlots(),keys=Array.from({length:54},(_,i)=>"cell:"+i);
 const first=allocator.reconcile(keys,new Set(),256);
 assert.equal(new Set(first.values()).size,54);
 const reordered=allocator.reconcile([...keys].reverse(),new Set(),256);
 for(const key of keys)assert.equal(first.get(key),reordered.get(key));
 const reserve=new Set([0,2,4,6]),overlap=allocator.reconcile(keys,reserve,256);
 for(const key of keys){assert.ok(!reserve.has(overlap.get(key)));if(!reserve.has(first.get(key)))assert.equal(first.get(key),overlap.get(key));}
 const remaining=keys.slice(45),small=allocator.reconcile(remaining,new Set(),256);
 assert.ok([...small.values()].every(i=>i<32));assert.equal(new Set(small.values()).size,remaining.length);
 assert.throws(()=>allocator.reconcile(keys,new Set(),32),RangeError);
});
test("Stream dismissal retains original eleven-column transfer, then extends symmetrically to wide and even lattices",async()=>{
 const {tileDismissProgress,tileDismissDrift,streamDismissProgress,streamDismissDrift}=await import("../sites/_apex/assets/home-dashboard/dashboard-public-dismiss.js");
 for(let r=0;r<7;r++)for(let c=-5;c<=5;c++)for(const ms of [0,12,100,200,440]){
  const p=streamDismissProgress(ms,r,c,0,11);
  assert.equal(p,tileDismissProgress(ms,r,c+5));
  assert.deepEqual(streamDismissDrift(p,c,0,11),tileDismissDrift(p,r,c+5,0,80,1080));
 }
 for(const [count,offset] of [[12,.5],[40,.5],[41,0]])for(let c=-Math.floor(count/2);c<Math.floor(count/2);c++){
  const a=streamDismissDrift(.5,c,offset,count),b=streamDismissDrift(.5,-c-2*offset,offset,count);
  assert.ok(Math.abs(a.x+b.x)<1e-12);assert.equal(a.y,b.y);
 }
});

test("Only actually contributing shortcut cores are eligible for keyboard navigation",async()=>{
 const {mosaicCoreContributes}=await import("../sites/_apex/assets/home-dashboard/dashboard-mosaic-resources.js");
 assert.ok(mosaicCoreContributes([10,10,80,80],390,800,.5));
 assert.ok(!mosaicCoreContributes([-80,10,80,80],390,800,.5));
 assert.ok(!mosaicCoreContributes([-65,10,80,80],390,800,.5));
 assert.ok(mosaicCoreContributes([-60,10,80,80],390,800,.5));
 assert.ok(!mosaicCoreContributes([10,10,80,80],390,800,.024));
 assert.ok(!mosaicCoreContributes([10,-80,80,80],390,800,.5));
});
