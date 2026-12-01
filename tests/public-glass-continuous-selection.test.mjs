import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {continuousRequested,specializeContinuousGlass} from "../sites/_apex/assets/home-dashboard/dashboard-glass-continuous.js";
const limits={maxComputeInvocationsPerWorkgroup:256,maxComputeWorkgroupSizeZ:64,maxTextureArrayLayers:256,maxTextureDimension2D:8192};
test("continuous public renderer is default for qualified WebGPU, with explicit legacy override",()=>{
 assert.equal(continuousRequested("",true,limits,1400,880),true);
 assert.equal(continuousRequested("?glass-renderer=baseline",true,limits,1400,880),false);
 assert.equal(continuousRequested("",false,limits,1400,880),false);
 assert.equal(continuousRequested("?glass-renderer=continuous",false,limits,1400,880),true);
});
test("automatic continuous selection respects workgroup and logical-source limits",()=>{
 for(const [k,v] of Object.entries({maxComputeInvocationsPerWorkgroup:128,maxComputeWorkgroupSizeZ:4,maxTextureArrayLayers:16,maxTextureDimension2D:2048})){
  assert.equal(continuousRequested("",true,{...limits,[k]:v},1400,880),false,k);
 }
 assert.equal(continuousRequested("",true,limits,5000,1000),false);
});

test("public shapes use the common logical field and vector haze instead of raster distance",()=>{
 const base=new URL("../sites/_apex/assets/home-dashboard/",import.meta.url);
 const original=readFileSync(new URL("dashboard-gpu-glass.wgsl",base),"utf8");
 const vectors=readFileSync(new URL("dashboard-glass-continuous.wgsl",base),"utf8");
 const code=specializeContinuousGlass(original,vectors);
 assert.match(code,/supercircleOffsets\(max\(local\.x-size\.x,-local\.x\)\/density/);
 assert.match(code,/return vec3<f32>\(v\.x\*density,v\.y\*signX,-v\.z\*signY\)/);
 assert.match(code,/return vec3<f32>\(\(magnitude-radius\)\*density,normal\)/);
 assert.match(code,/let radii=outputRadii\/scale/);
 assert.match(code,/signedHaze=continuousIconDistance\(icon,local\)/);
 assert.match(code,/if\(hazeHover>0\.0&&state\.tintMeta\.z>=0\.0\)/);
 assert.doesNotMatch(code,/hazeUV=iconUV|let mask=silhouetteMask\(uv,layer\)/);
 assert.match(original,/hazeUV=iconUV/);
 const body=code.slice(code.indexOf('fn composeGlassSilhouette('),code.indexOf('@fragment\nfn fsGlass'));
 assert.doesNotMatch(body,/silhouetteHazeMask\(/);
 const atlas=readFileSync(new URL("dashboard-glass-silhouette.js",base),"utf8");
 assert.ok(atlas.indexOf("if(vectorOnly){const layer=slots.size;")<atlas.indexOf("const alpha=vectorOnly?null:rasterAlpha"));
});

import {HOME_CYPRESS_ASSETS,homeCypressVectors} from "../sites/_apex/assets/home-dashboard/dashboard-home-cypress-vectors.js";
test("four approved independent cypress outlines are continuous curve fields",()=>{
 const models=homeCypressVectors();
 assert.equal(models.length,4);
 assert.equal(new Set(HOME_CYPRESS_ASSETS.map(a=>a.path)).size,4);
 for(const [i,m] of models.entries()){
   assert.ok(Math.abs(m.viewBox[3]/m.viewBox[2]-5.5)<1e-8);
   assert.ok(m.curves.length>300&&m.curves.length%12===0&&m.curves.every(Number.isFinite));
   assert.equal(m.name,HOME_CYPRESS_ASSETS[i].name);
 }
 const base=new URL("../sites/_apex/assets/home-dashboard/",import.meta.url);
 const original=readFileSync(new URL("dashboard-gpu-glass.wgsl",base),"utf8");
 const vectors=readFileSync(new URL("dashboard-glass-continuous.wgsl",base),"utf8");
 const code=specializeContinuousGlass(original,vectors);
 assert.match(code,/field=continuousCypressField\(silhouettes\[in.tileIndex\],in.local\)/);
 assert.doesNotMatch(code,/filmStrength=0.50|vec3<f32>\(0\.008,0\.035,0\.018\)|let transmission=mix\(0\.38/);
 assert.match(code,/let stemAlpha=smoothstep\(0\.0,0\.085,heightFromBase\)/);
 assert.match(code,/color,coverage\*stemAlpha\*clamp\(tile.motion.z,0.0,1.0\)/);
 const renderer=readFileSync(new URL("dashboard-gpu-renderer.js",base),"utf8");
 assert.match(renderer,/if\(node.hasAttribute\("data-home-cypress"\)\)return tintParameters\("none",0,scheme\)/);
 assert.match(renderer,/pass\.setBindGroup\(0,glassGroup\);\s*for\(const tree of audit.homeCtaGlass.cypresses\)\{if\(tree.opacity>.002\)pass.draw\(6,1,0,tileCount\+tree.slot\);\}/);
 assert.doesNotMatch(renderer,/capsules\.some\([^\n]*\|\|audit.homeCtaGlass.cypresses/);
 assert.match(code,/cypressPathField\(q.p,q.root,q.tol\)/);
});
