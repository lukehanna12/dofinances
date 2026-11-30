import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {CLOCK_TEXT_PROFILE as p,clockTextMaterialLanes,encodeClockDistance,decodeClockDistance,floatToHalf,clockTextField,registerGlassText,clockInkWidth} from "../sites/_apex/assets/home-dashboard/dashboard-glass-text.js";
import {validateGlassMaterial} from "../sites/_apex/assets/home-dashboard/dashboard-glass-material.js";
test("clock profile carries finite native scalar and matrix witness",()=>{
 assert.equal(validateGlassMaterial("clock-text"),"clock-text");
 assert.deepEqual(clockTextMaterialLanes().slice(0,4),[3,-60,6,2]);
 assert.equal(clockTextMaterialLanes().length,16);
 assert.equal(p.blurWord,Math.fround(1.2));assert.equal(p.bleedWord,8);
 assert.equal(p.sdfBits,10);assert.equal(p.holdingWhite,.97021484375);
 assert.equal(p.keyHeight,.75);assert.equal(p.fillHeight,.75);
 assert.equal(p.gradientBias,.25);assert.equal(p.curvature,.7);
});
test("ten-bit distance codes survive half storage exactly; coverage is independent",()=>{
 assert.equal(encodeClockDistance(1),0);assert.equal(encodeClockDistance(-24),1023);
 assert.equal(decodeClockDistance(0),1);assert.equal(decodeClockDistance(1023),-24);
 assert.equal(floatToHalf(1023),0x63fe);assert.equal(floatToHalf(1),0x3c00);
 assert.equal(floatToHalf(-1),0xbc00);assert.equal(floatToHalf(.5),0x3800);
 const a=new Uint8Array(25);a[12]=255;a[11]=128;
 const field=clockTextField(a,5,5,2);
 assert.equal(field.length,100);
 assert.equal(field[12*4+3],0x3c00);assert.equal(field[11*4+3],floatToHalf(128/255));
 assert.equal(field[3],0);assert.ok(field[12*4]>0);assert.equal(field[0]&0x8000,0);
 assert.ok(Array.from(field).every(v=>(v&0x7c00)!==0x7c00));
});
test("registration is independent of route and text content",()=>{
 const node={dataset:{},textContent:"Å字 مرحبا 🧪"};
 assert.equal(registerGlassText(node),node);
 assert.deepEqual(node.dataset,{glassText:"clock-text",glassMaterial:"clock-text"});
});

test("clock glyphs use the coordinate space of their draw target, not their material tag",()=>{
 const shader=readFileSync(new URL("../sites/_apex/assets/home-dashboard/dashboard-gpu-glass.wgsl",import.meta.url),"utf8");
 const renderer=readFileSync(new URL("../sites/_apex/assets/home-dashboard/dashboard-gpu-renderer.js",import.meta.url),"utf8");
 assert.match(shader,/let routePane=authPane && state\.fit\.w>0\.0;/);
 assert.match(shader,/if\(routePane\)\{\s*backdropExtent\.y=max\(1\.0,state\.fit\.w\);\s*backdropPosition\.y-=state\.pointer\.w;/);
 assert.match(renderer,/uniform\[7\]=-currentPublicLogoOvalRadius\(\);/);
 assert.match(renderer,/authUniform\[7\]=physicalHeight;/);
 assert.match(renderer,/pass\.setBindGroup\(0,glassGroup\);\s*pass\.draw\(6,1,0,tileCount\+audit\.homeCtaGlass\.brandSlot\)/);
});

test("disconnected glyphs preserve exterior distance and one shared dissolve coordinate system",()=>{
 const width=31,height=11,a=new Uint8Array(width*height);
 for(let y=3;y<=7;y++)for(const x of [3,4,5,25,26,27])a[y*width+x]=255;
 const field=clockTextField(a,width,height,1);
 const code=(x,y)=>field[(y*width+x)*4];
 const coverage=(x,y)=>field[(y*width+x)*4+3];
 assert.equal(coverage(15,5),0);
 assert.equal(coverage(4,5),0x3c00);
 assert.ok((code(15,5)&0x8000)!==0);
 assert.ok((code(15,5)&0x7fff)>(code(8,5)&0x7fff),"Distance increases into the gap between glyphs");
 const shader=readFileSync(new URL("../sites/_apex/assets/home-dashboard/dashboard-gpu-glass.wgsl",import.meta.url),"utf8");
 const continuous=readFileSync(new URL("../sites/_apex/assets/home-dashboard/dashboard-glass-continuous.js",import.meta.url),"utf8");
 assert.match(shader,/glyph=titleDismissField\(in.local,dimensions,in.tileIndex,glyph\)/);
 assert.match(shader,/let dissolveExtent=select\(tile.rect.zw,vec2<f32>\(min\(tile.rect.z,tile.rect.w\)\),glassTitle\)/);
 assert.match(shader,/smoothstep\(5.0,8.0,max\(signed,0.0\)\/pointScale\)/);
 assert.match(continuous,/let d=pathDistance\(q.p,q.root,q.tol\)\*q.px/);
});

test("Home clock ink overhang survives negative tracking and fractional layout rounding",()=>{
 // Mac Chromium measured 157.5px DoFinances: layout advance 760.21875,
 // actual rightmost ink 761.208740234375. Include an AA guard at any DPR.
 for(const dpr of [1,2,3,4]){
  const width=clockInkWidth(760.21875,761.208740234375,dpr);
  assert.equal(width,Math.ceil(761.208740234375*dpr)+1);
  assert.ok(width>Math.ceil(760.21875*dpr));
 }
 assert.equal(clockInkWidth(100.2,98,2),201);
 assert.equal(clockInkWidth(100.2,NaN,2),201);
 const renderer=readFileSync(new URL("../sites/_apex/assets/home-dashboard/dashboard-gpu-renderer.js",import.meta.url),"utf8");
 assert.match(renderer,/if\(homeBrand\|\|detailClock\)width=clockInkWidth\(naturalWidth,measureClockInkRight\(text,style\),dpr\)/);
 assert.match(renderer,/if\(\(node.id==="dashboard-title"\|\|node.hasAttribute\("data-project-detail-clock"\)\)&&node===glyphMaskOwner\)\{\s*tileData\[p\+2\]=glyphMaskDimensions\[0\];/);
});

test("detail clock and icon read the raw artwork capture without inactive glass",()=>{
 const base=new URL("../sites/_apex/assets/home-dashboard/",import.meta.url);
 const shader=readFileSync(new URL("dashboard-gpu-glass.wgsl",base),"utf8");
 const renderer=readFileSync(new URL("dashboard-gpu-renderer.js",base),"utf8");
 assert.match(shader,/if\(rawArtwork\)\{return projectRegionCaptureSample\(uv,lod-1.0\).rgb;\}/);
 assert.match(shader,/clockTextBase\(signed,field.yz,baseUV,backdropExtent,pointScale,profile,region.optics.z>0.5\)/);
 assert.match(shader,/let rawUV=nativeHalf2\(baseUV\+nativeHalf2\(displacement\/backdropExtent\)\)/);
 assert.match(shader,/source=clearFace\(projectRegionCaptureSample\(rawUV,lod-1.0\).rgb,darkFace\)/);
 assert.match(renderer,/if\(node.hasAttribute\("data-project-detail-clock"\)\)\{[\s\S]*?regionData\[\(tileCount\+i\)\*REGION_FLOATS\+6\]=1/);
});
