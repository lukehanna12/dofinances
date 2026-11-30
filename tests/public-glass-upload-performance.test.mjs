import test from "node:test";
import assert from "node:assert/strict";
import {createGlassArtworkAtlas,ART_SIZE,ART_LAYERS} from "../sites/_apex/assets/home-dashboard/dashboard-glass-artwork.js";

test("Gallery reserves once and never reallocates during hover or expansion; direct detail keeps a compact atlas",async t=>{
 const beforeUsage=globalThis.GPUTextureUsage,beforeBitmap=globalThis.createImageBitmap;
 globalThis.GPUTextureUsage={TEXTURE_BINDING:1,COPY_DST:2,COPY_SRC:4,STORAGE_BINDING:8,RENDER_ATTACHMENT:16};
 globalThis.createImageBitmap=async photo=>({source:photo.currentSrc,close(){}});
 t.after(()=>{if(beforeUsage===undefined)delete globalThis.GPUTextureUsage;else globalThis.GPUTextureUsage=beforeUsage;
  if(beforeBitmap===undefined)delete globalThis.createImageBitmap;else globalThis.createImageBitmap=beforeBitmap;});
 const textures=[],copies=[],uploads=[];
 const device={limits:{maxTextureDimension2D:4096},queue:{
  submit(){},copyExternalImageToTexture(src,dst,size){uploads.push({src:src.source,layer:dst.origin[2],size});}
 },createTexture(desc){const texture={desc,destroyed:false,createView(options){return {texture,options};},destroy(){texture.destroyed=true;}};
  textures.push(texture);return texture;},
 createCommandEncoder(){return {copyTextureToTexture(src,dst,size){copies.push({src,dst,size});},
  beginComputePass(){return {setPipeline(){},setBindGroup(){},dispatchWorkgroups(){},end(){}};},finish(){return {};}};},
 createBindGroup(desc){return desc;}};
 const pipeline={getBindGroupLayout(){return {};}};
 const atlas=createGlassArtworkAtlas(device,pipeline,()=>{},pipeline);
 const makeCard=slug=>{const attrs=new Set(),photo={currentSrc:"/"+slug+".webp",complete:true,naturalWidth:100,naturalHeight:100};
  return {dataset:{projectSlug:slug},querySelector:()=>photo,removeAttribute:n=>attrs.delete(n),setAttribute:n=>attrs.add(n),hasAttribute:n=>attrs.has(n)};};
 const first=makeCard("bootscript"),second=makeCard("colosseum"),third=makeCard("terminal-scalars");
 assert.equal(textures.length,0);
 atlas.sync(first,false,false);await new Promise(resolve=>setImmediate(resolve));
 assert.equal(textures[0].desc.size[2],1);
 assert.equal(atlas.sync(first,false,false).layer,0);
 const single=atlas.stats().opticalBytes,old=atlas.view,firstRevision=atlas.layerRevision(0);
 atlas.reserveGallery();assert.equal(textures[1].desc.size[2],ART_LAYERS);
 assert.notEqual(atlas.view,old);assert.equal(textures[0].destroyed,true);
 assert.equal(copies.length,10);
 for(let level=0;level<copies.length;level++){const c=copies[level],side=Math.max(1,ART_SIZE>>level);
  assert.equal(c.src.mipLevel,level);assert.equal(c.dst.mipLevel,level);assert.deepEqual(c.size,[side,side,1]);}
 atlas.sync(second,false,false);atlas.sync(third,false,false);await new Promise(resolve=>setImmediate(resolve));
 assert.equal(atlas.sync(first,false,false).layer,0);
 assert.equal(atlas.sync(second,false,false).layer,1);
 assert.equal(atlas.sync(third,false,false).layer,2);
 assert.equal(uploads.length,3);
 assert.equal(atlas.stats().opticalBytes,ART_LAYERS*single);
 assert.equal(atlas.stats().assigned,3);
 assert.equal(atlas.layerRevision(0),firstRevision,"Unrelated image uploads must not invalidate a visible capture");
 for(let i=0;i<32;i++){atlas.reserveGallery();atlas.sync([first,second,third][i%3],false,false);}
 assert.equal(atlas.stats().allocations,2);
 assert.equal(textures.length,2);
 assert.equal(copies.length,10,"No additional mip copies during rapid switches");
 atlas.dispose();assert.equal(textures[1].destroyed,true);
 const coldGallery=createGlassArtworkAtlas(device,pipeline,()=>{},pipeline);
 coldGallery.reserveGallery();const view=coldGallery.view;
 coldGallery.sync(first,false,false);coldGallery.sync(second,false,false);
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(coldGallery.stats().allocations,1);
 assert.equal(coldGallery.view,view);
 assert.equal(copies.length,10);
 coldGallery.dispose();
});

import {createCurveBoundsCache} from "../sites/_apex/assets/home-dashboard/dashboard-glass-continuous.js";

test("Exact bounds are cached for original icons and later locally recovered title curves",()=>{
 const bounds=createCurveBoundsCache();
 const icon=[0,2,1,-5,3,6,-2,4,0,0,0,0],title=[10,20,11,22,12,21,13,17,0,0,0,0];
 assert.deepEqual(bounds(icon),[-2,-5,3,6]);assert.strictEqual(bounds(icon),bounds(icon));
 assert.deepEqual(bounds(title),[10,17,13,22]);assert.strictEqual(bounds(title),bounds(title));
});

import {readFileSync} from "node:fs";
test("Changing project geometry reuses exact hits but does not rebuild discarded sample fields",()=>{
 const renderer=readFileSync(new URL("../sites/_apex/assets/home-dashboard/dashboard-gpu-renderer.js",import.meta.url),"utf8");
 const continuous=readFileSync(new URL("../sites/_apex/assets/home-dashboard/dashboard-glass-continuous.js",import.meta.url),"utf8");
 assert.match(renderer,/if\(projectReflow\|\|tileData\[p\+19\]>0\)movingSlots\.add\(slot\)/);
 assert.match(renderer,/cacheField\(lanes,silhouetteAtlas\.coverageView,"display",!movingSlots\.has\(slot\)\)/);
 assert.match(renderer,/cacheField\(q,referenceCoverage\.view,"reference",!movingSlots\.has\(slot\)\)/);
 assert.ok(continuous.indexOf("if(keys.get(cacheSlot)===key)")<continuous.indexOf("if(!allowBuild"));
 assert.ok(continuous.indexOf("if(!allowBuild")<continuous.indexOf("if(cacheBatch?.slots.has(cacheSlot))"));
 assert.match(continuous,/return evaluateContinuousIconField\(icon,local\)/);
});

import {closeUnderlayClip} from "../sites/_apex/assets/home-dashboard/dashboard-glass-close-clip.js";
test("Close-only underlay bounds retain every possible mip and displacement sample",()=>{
 const input={rect:[900,360,40,40],dismiss:1,motion:[-2,2],blurWord:4,dpr:1,viewport:[1200,2000],source:[2400,4000],offset:0};
 const clip=closeUnderlayClip(input);
 assert.ok(clip&&clip[2]*clip[3]<2400*4000*.12);
 // Exhaustively probe the conservative refracted UV box at every possible
 // mip level. Both bilinear neighbors must have their whole source block.
 const covers=(c,x,y,w,h)=>x>=c[0]&&y>=c[1]&&x+w<=c[0]+c[2]&&y+h<=c[1]+c[3];
 for(const dimensions of [[2400,4000],[2401,3999]]){
  const c=closeUnderlayClip({...input,source:dimensions});
  for(let level=0;level<=4;level++){
   const stride=2**level,dx=Math.max(1,Math.floor(dimensions[0]/stride)),dy=Math.max(1,Math.floor(dimensions[1]/stride));
   for(let x=830;x<=1010;x+=2)for(let y=290;y<=470;y+=2){
    const ix=Math.max(0,Math.min(dx-1,Math.floor(x/1200*dx-.5)));
    const iy=Math.max(0,Math.min(dy-1,Math.floor(y/2000*dy-.5)));
    const ex=Math.min(dimensions[0],(Math.min(dx-1,ix+1)+1)*stride),ey=Math.min(dimensions[1],(Math.min(dy-1,iy+1)+1)*stride);
    assert.ok(covers(c,ix*stride,iy*stride,ex-ix*stride,ey-iy*stride));
   }
  }
 }
 assert.equal(closeUnderlayClip({...input,blurWord:5}),null);
 assert.equal(closeUnderlayClip({...input,motion:[4,0]}),null);
 assert.equal(closeUnderlayClip({...input,source:[1200,2000]}),null);
 const edge=closeUnderlayClip({...input,rect:[1190,1990,40,40]});
 assert.equal(edge[0]+edge[2],2400);assert.equal(edge[1]+edge[3],4000);
});
