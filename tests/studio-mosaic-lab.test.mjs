import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync,mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {prepareMosaicShader,EDITABLE_NAMES,functionBody,applyMosaicEdits,applyMosaicMaterial,materialCurve} from "../studio/previews/mosaic-shader-tools.js";
import {packageStudio} from "../scripts/package-studio-previews.mjs";
const source=readFileSync(new URL("../sites/_apex/assets/home-dashboard/dashboard-gpu-glass.wgsl",import.meta.url),"utf8");
test("Studio exposes actual clock material equations while preserving apex shader",()=>{
 const studio=prepareMosaicShader(source);
 assert.notEqual(studio,source);
 assert.equal(EDITABLE_NAMES.length,29);
 for(const name of EDITABLE_NAMES)assert.ok(functionBody(studio,name).length>0,name);
 for(const name of ["clockTintCandidate","clockTintAdd","clockTintAtScale","clockHighlightLobe","clockTextVibrancy","clockBlurDistribution"])
   assert.equal(functionBody(studio,name),functionBody(source,name));
 const edited=applyMosaicEdits(studio,{studioRetention:"return 0.3;",studioExposure:"return c*.5;"});
 assert.equal(functionBody(edited,"studioRetention"),"return 0.3;");
 assert.equal(functionBody(edited,"studioExposure"),"return c*.5;");
 assert.equal(functionBody(edited,"clockTintCandidate"),functionBody(studio,"clockTintCandidate"));
 assert.equal(applyMosaicEdits(studio,{}),studio);
 assert.equal(applyMosaicEdits(studio,{unknown:"return 0.0;"}),studio);
 assert.throws(()=>applyMosaicEdits(studio,{studioRetention:1}),/Invalid function body/);
});
test("Mosaic scripts, adjustable shader, and topbar retirement are isolated to Studio landing",()=>{
 const dir=mkdtempSync(join(tmpdir(),"studio-mosaic-test-"));
 try{
  packageStudio(dir);
  const landing=readFileSync(join(dir,"landing-page.html"),"utf8"),example=readFileSync(join(dir,"project-example.html"),"utf8");
  assert.match(landing,/mosaic-lab\.js\?v=/);assert.match(landing,/mosaic-lab\.css\?v=/);
  assert.doesNotMatch(landing,/studio-topbar-lab|name="studio-topbar"/);
  assert.doesNotMatch(example,/mosaic-lab/);
  assert.equal(readFileSync(join(dir,"assets/home-dashboard/dashboard-gpu-glass.wgsl"),"utf8"),source);
  assert.equal(readFileSync(join(dir,"assets/home-dashboard/studio-mosaic-glass.wgsl"),"utf8"),prepareMosaicShader(source));
  const renderer=readFileSync(join(dir,"assets/home-dashboard/dashboard-gpu-renderer.js"),"utf8");
  assert.match(renderer,/dataset\.studioPreview==="landing-page"\?applyMosaicMaterial\(applyMosaicEdits/);
  assert.match(renderer,/dataset\.studioPreview==="landing-page"\?"studio-mosaic-glass\.wgsl"/);
  assert.match(renderer,/owner===studioClock\?\.owner\?3:2/);
  const shader=readFileSync(join(dir,"assets/home-dashboard/studio-mosaic-glass.wgsl"),"utf8");
  assert.match(shader,/let clockEdgeWidth=select\(nativeWidth,actionFootprint,glassTitle&&silhouettes\[in\.tileIndex\]\.params\.y==3\.0\)/);
  assert.match(shader,/clockTextVibrancy\(base,signed,field\.yz,pointScale,clockEdgeWidth\)/);
  assert.match(readFileSync(join(dir,"assets/home-dashboard/dashboard-glass-continuous.js"),"utf8"),/homeClockField\(title,q,d\),-1\.0/);
  assert.match(readFileSync(join(dir,"_redirects"),"utf8"),/\/landing-screen \/landing-page 302/);
 }finally{rmSync(dir,{recursive:true,force:true})}
});

test("practical controls compose with advanced edits and preserve untouched defaults",()=>{
 const base=prepareMosaicShader(source);
 assert.equal(applyMosaicMaterial(base,{}),base);
 assert.deepEqual(materialCurve({brightness:[0,1,2,8,-2]},"brightness"),[0,1,2,2,0]);
 const edited=applyMosaicEdits(base,{studioRetention:"return .3;"});
 const changed=applyMosaicMaterial(edited,{brightness:[0,1,1,1,1],intensity:.5,refractionStrength:0});
 assert.equal(functionBody(changed,"studioRetention_advanced"),"return .3;");
 assert.match(functionBody(changed,"studioRetention"),/studioControl_brightness/);
 assert.match(functionBody(changed,"clockHighlightLobe"),/0.500000/);
 assert.match(functionBody(changed,"studioRefraction"),/amount\*0.000000/);
 assert.equal(functionBody(changed,"clockTintCandidate"),functionBody(base,"clockTintCandidate"));
});

test("destination glyph region clips extreme scales to the visible optical halo",async()=>{
 const dir=mkdtempSync(join(tmpdir(),"studio-clock-screen-"));
 try{
  packageStudio(dir);
  const {clockScreenRegion,screenClockField}=await import(new URL("file://"+join(dir,"assets/mosaic-screen-clock.js")));
  const r=clockScreenRegion({left:-10000,top:-2000},20000,4000,[-5,-3,20010,4002],2,1.2,44,2560,1800,4096);
  assert.ok(r.width<=2560+110&&r.height<=1800+110);
  assert.deepEqual(r.pixelOrigin,[-55,-55]);assert.equal(r.density,2.4);
  assert.ok(r.offset[0]>10000);
  assert.equal(clockScreenRegion({left:9000,top:0},100,100,[0,0,100,100],1,1,44,1280,900,4096),null);
  const alpha=new Uint8Array([0,0,0,0,128,255,0,255,255]);
  const f=screenClockField(alpha,3,3,2);
  assert.ok(f instanceof Float32Array);assert.ok([...f].every(Number.isFinite));
  assert.equal(f[4*4+3],Math.fround(128/255));
  assert.ok(f[0]>0&&f[8*4]<0);
 }finally{rmSync(dir,{recursive:true,force:true});}
});
