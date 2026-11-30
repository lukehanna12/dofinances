import test from "node:test";
import assert from "node:assert/strict";
import {createChangedFloatWriter} from "../sites/_apex/assets/home-dashboard/dashboard-gpu-uploads.js";

test("GPU upload suppression preserves the exact original float bit patterns",()=>{
 const calls=[],gpu=new WeakMap();
 const queue={writeBuffer(buffer,offset,data,start,count){
  const copy=new Uint32Array(data.buffer,data.byteOffset,data.length).slice(start,start+count);
  let dest=gpu.get(buffer);if(!dest){dest=new Uint32Array(data.length);gpu.set(buffer,dest);}
  dest.set(copy,offset/4);calls.push([offset,start,count]);
 }};
 const writer=createChangedFloatWriter(queue),buffer={},replacement={};
 const data=new Float32Array([1,2,3,4,5,6]);
 writer.write(buffer,data);writer.write(buffer,data);
 assert.deepEqual(calls,[[0,0,6]]);
 data[2]=-0;data[3]=Math.fround(.1);writer.write(buffer,data);
 assert.deepEqual(calls[1],[8,2,2]);
 assert.deepEqual(gpu.get(buffer),new Uint32Array(data.buffer));
 data[2]=0;writer.write(buffer,data);
 assert.deepEqual(calls[2],[8,2,1]);
 const bits=new Uint32Array(data.buffer);bits[4]=0x7fc00001;writer.write(buffer,data);
 bits[4]=0x7fc00002;writer.write(buffer,data);
 assert.deepEqual(gpu.get(buffer),bits);
 writer.write(replacement,data);
 assert.deepEqual(calls.at(-1),[0,0,6]);
 assert.equal(writer.stats().skipped,1);
 assert.ok(writer.stats().avoidedBytes>0);
});

import {createGlassArtworkAtlas,ART_SIZE} from "../sites/_apex/assets/home-dashboard/dashboard-glass-artwork.js";

test("Artwork atlas allocates only decoded projects and preserves every mip across growth",async t=>{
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
 atlas.prepare([]);assert.equal(textures.length,0);
 atlas.prepare([first]);assert.equal(textures[0].desc.size[2],1);
 atlas.sync(first,false,false);await new Promise(resolve=>setImmediate(resolve));
 assert.equal(atlas.sync(first,false,false).layer,0);
 const single=atlas.stats().opticalBytes,old=atlas.view;
 atlas.prepare([second,third,first]);assert.equal(textures[1].desc.size[2],4);
 assert.notEqual(atlas.view,old);assert.equal(textures[0].destroyed,true);
 assert.equal(copies.length,10);
 for(let level=0;level<copies.length;level++){const c=copies[level],side=Math.max(1,ART_SIZE>>level);
  assert.equal(c.src.mipLevel,level);assert.equal(c.dst.mipLevel,level);assert.deepEqual(c.size,[side,side,1]);}
 atlas.sync(second,false,false);atlas.sync(third,false,false);await new Promise(resolve=>setImmediate(resolve));
 assert.equal(atlas.sync(first,false,false).layer,0);
 assert.equal(atlas.sync(second,false,false).layer,1);
 assert.equal(atlas.sync(third,false,false).layer,2);
 assert.equal(uploads.length,3);
 assert.equal(atlas.stats().opticalBytes,4*single);
 assert.equal(atlas.stats().assigned,3);
 atlas.dispose();assert.equal(textures[1].destroyed,true);
});

import {createCurveBoundsCache} from "../sites/_apex/assets/home-dashboard/dashboard-glass-continuous.js";

test("Exact bounds are cached for original icons and later locally recovered title curves",()=>{
 const bounds=createCurveBoundsCache();
 const icon=[0,2,1,-5,3,6,-2,4,0,0,0,0],title=[10,20,11,22,12,21,13,17,0,0,0,0];
 assert.deepEqual(bounds(icon),[-2,-5,3,6]);assert.strictEqual(bounds(icon),bounds(icon));
 assert.deepEqual(bounds(title),[10,17,13,22]);assert.strictEqual(bounds(title),bounds(title));
});
