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
