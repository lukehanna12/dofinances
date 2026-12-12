import test from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,readFileSync,writeFileSync,mkdirSync,cpSync,existsSync,rmSync,symlinkSync} from "node:fs";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {pathToFileURL} from "node:url";
import {fileURLToPath} from "node:url";
import {createHash} from "node:crypto";
const root=fileURLToPath(new URL("../apex/lp26",import.meta.url));
import {promoteLanding} from "../scripts/promote-studio-landing.mjs";
import {packageApexLP26} from "../scripts/package-apex-lp26.mjs";
import {RELEASE_FILES} from "../scripts/apex-lp26/authorized-release.mjs";
import {routes} from "../scripts/benchmark-apex-performance.mjs";
import {assertApexPair} from "../scripts/apex-performance-fixture.mjs";
test("Every catalog detail and both auth modes are independently benchmarked",()=>{
 assert.equal(routes.length,19);assert.equal(new Set(routes.map(r=>r.path)).size,19);
 assert.equal(routes.filter(r=>r.kind==="detail").length,15);
 assert.ok(routes.some(r=>r.path==="/login?mode=signup"));
 assert.ok(routes.every(r=>!r.path.startsWith("/app")&&!r.path.includes("stu.dofinances")));
});
test("Apex package linkage does not modify the authenticated or Studio sources",{skip:!existsSync(join(root,"node_modules/@lukehanna12/liquid-plexiglass-26/package.json"))},async()=>{
 const dir=mkdtempSync(join(tmpdir(),"apex-lp26-test-"));
 try{
  cpSync(new URL("../sites/_apex",import.meta.url),dir,{recursive:true});promoteLanding(dir);
  for(const name of ["login","projects"]){mkdirSync(join(dir,name),{recursive:true});writeFileSync(join(dir,name,"index.html"),readFileSync(join(dir,"index.html"),"utf8"));}
  writeFileSync(join(dir,"package.json"),'{"type":"module"}');
  const shader=readFileSync(join(dir,"assets/home-dashboard/studio-mosaic-glass.wgsl"),"utf8"),app=readFileSync(join(dir,"app/assets/dashboard-gpu-renderer.js"));
  const receipt=await packageApexLP26(dir);
  assert.deepEqual(readFileSync(join(dir,"app/assets/dashboard-gpu-renderer.js")),app);
  assert.equal(existsSync(join(dir,"assets/project-template-topbar.mjs")),false);
  const {rendererProfile}=await import(pathToFileURL(join(dir,"assets/home-dashboard/dashboard-renderer-profile.js")));
  for(const route of routes)assert.equal(rendererProfile.requiresLinkedOptics({dataset:{}},route.path,""),true);
  const dash=join(dir,"assets/home-dashboard"),manifest=JSON.parse(readFileSync(join(dash,"apex-lp26-release.json"),"utf8"));
  const {liveMosaicShader}=await import(pathToFileURL(join(dir,"assets/mosaic-states.js")));
  const base=liveMosaicShader(shader).replaceAll("__ORACLE_HALF_BODY__","return v;");
  const entry=manifest.prelinked["general:f32"],audit={};
  globalThis.__apexLP26Prelinked=Promise.resolve(readFileSync(join(dash,entry.file),"utf8"));
  const linked=await rendererProfile.link(base,{device:{},continuous:false,audit});
  assert.equal(createHash("sha256").update(linked).digest("hex"),entry.linkedSHA256);
  for(const [key,p] of Object.entries(manifest.prelinked)){
   const bytes=readFileSync(join(dash,p.file));
   assert.equal(createHash("sha256").update(bytes).digest("hex"),p.linkedSHA256,key);
  }
  const packageHelper=join(root,"node_modules/@lukehanna12/liquid-plexiglass-26/browser/portable-fragment-host.mjs");
  assert.deepEqual(readFileSync(join(dash,"apex-lp26-portable-host.mjs")),readFileSync(packageHelper));
  const helper=await import(pathToFileURL(packageHelper));
  const {specializeApexLink}=await import(pathToFileURL(join(dash,"apex-lp26-specialize.js")));
  const {linkThemesLP26}=await import(pathToFileURL(join(dash,"themes-lp26-link.mjs")));
  const {loadKernels}=await import(pathToFileURL(join(dash,"apex-lp26-kernels.js")));
  for(const variant of ["rgb-direct","rgb-hybrid-cache"]){
   const {air,appearance,clock,windows}=await loadKernels(variant);
   const expected=specializeApexLink(linkThemesLP26(base,air,appearance,clock,true,true,true,windows),variant,helper);
   const runtimeAudit={};
   const actual=await rendererProfile.linkVariant(base,{device:{},continuous:true,audit:runtimeAudit},variant);
   assert.equal(actual,expected);
   assert.equal(runtimeAudit.apexLP26.sourceCommit,receipt.sourceCommit);
   assert.equal(runtimeAudit.apexLP26.backend,"linked-package-wgsl");
  }
  delete globalThis.__apexLP26Prelinked;
  assert.equal(audit.apexLP26.sourceCommit,receipt.sourceCommit);
  assert.match(linked,/color=lpThemeSurface\(/);
  assert.match(linked,/color=lpThemeClockVibrancy\(/);
  assert.match(linked,/let refracted=lpAir_evaluate\(q\)/);
  assert.doesNotMatch(readFileSync(join(dir,"assets/home-dashboard/dashboard-renderer-profile.js"),"utf8"),/project-template-topbar|NODE_AUTH_TOKEN|npm\.pkg\.github\.com/);
 }finally{delete globalThis.__apexLP26Prelinked;rmSync(dir,{recursive:true,force:true});}
});

test("Apex qualification rejects aliased or altered baseline trees",()=>{
 const dir=mkdtempSync(join(tmpdir(),"apex-pair-test-"));
 try{
  const base=join(dir,"baseline"),candidate=join(dir,"candidate");
  mkdirSync(base);writeFileSync(join(base,"sentinel"),"baseline");
  symlinkSync(base,candidate,"dir");
  assert.throws(()=>assertApexPair(dir),/alias the same artifact/);
  rmSync(candidate);mkdirSync(candidate);
  writeFileSync(join(dir,"baseline.sha256"),"0".repeat(64));
  assert.throws(()=>assertApexPair(dir),/Immutable baseline artifact changed/);
 }finally{rmSync(dir,{recursive:true,force:true});}
});
test("Apex packager rejects symbolic links before mutating source files",async()=>{
 const dir=mkdtempSync(join(tmpdir(),"apex-package-link-test-"));
 try{
  const owned=join(dir,"owned"),linked=join(dir,"linked");
  mkdirSync(owned);writeFileSync(join(owned,"sentinel"),"unchanged");
  symlinkSync(owned,linked,"dir");
  await assert.rejects(packageApexLP26(linked),/Refusing linked apex artifact path/);
  assert.equal(readFileSync(join(owned,"sentinel"),"utf8"),"unchanged");
  symlinkSync(join(owned,"sentinel"),join(owned,"nested-link"));
  await assert.rejects(packageApexLP26(owned),/Refusing linked apex artifact path/);
  assert.equal(readFileSync(join(owned,"sentinel"),"utf8"),"unchanged");
 }finally{rmSync(dir,{recursive:true,force:true});}
});

test("Detail optimizations require isolated opt-in packaging and reject mixed experiments",async()=>{
 await assert.rejects(packageApexLP26("unused",{detailClip:true}),/explicit release-candidate experiment/);
 await assert.rejects(packageApexLP26("unused",{releaseCandidate:true,detailOcclusion:true}),/requires the qualified experimental clipping host/);
 await assert.rejects(packageApexLP26("unused",{releaseCandidate:true,detailClip:true,routePreload:true}),/Do not mix unqualified host experiments/);
});
test("Detail clipping and artwork occlusion reproduce the exact tested host and shader payloads",{skip:!existsSync(join(root,"node_modules/@lukehanna12/liquid-plexiglass-26/package.json"))},async()=>{
 const dir=mkdtempSync(join(tmpdir(),"apex-detail-experiment-"));
 try{
  cpSync(new URL("../sites/_apex",import.meta.url),dir,{recursive:true});promoteLanding(dir);
  for(const name of ["login","projects"]){mkdirSync(join(dir,name),{recursive:true});writeFileSync(join(dir,name,"index.html"),readFileSync(join(dir,"index.html"),"utf8"));}
  writeFileSync(join(dir,"package.json"),'{"type":"module"}');
  const app=readFileSync(join(dir,"app/assets/dashboard-gpu-renderer.js"));
  await packageApexLP26(dir,{releaseCandidate:true,detailClip:true,detailOcclusion:true});
  assert.deepEqual(readFileSync(join(dir,"app/assets/dashboard-gpu-renderer.js")),app);
  const dash=join(dir,"assets/home-dashboard"),manifest=JSON.parse(readFileSync(join(dash,"apex-lp26-release.json"),"utf8"));
  const hash=p=>createHash("sha256").update(readFileSync(p)).digest("hex");
  assert.equal(hash(join(dash,"dashboard-gpu-renderer.js")),"dd77ce1815b9b26d6881f197d719401a7d74c07e474741c34307767d3557be14");
  for(const [key,expected] of Object.entries({"rgb-direct:f16": "d8ce6fba627b47be7ed651544b18b93f31aba8f1ef600fd0c6e445e770bc3127", "rgb-direct:f32": "17b1ba368c5b17d35c7c4c8f677e29d35341c2adcbe2f34c29eaf9536c12a0f3"})){
   assert.equal(manifest.prelinked[key].linkedSHA256,expected);
   assert.equal(hash(join(dash,manifest.prelinked[key].file)),expected);
  }
 }finally{rmSync(dir,{recursive:true,force:true});}
});

test("Rejected revised host experiment cannot enter default packaging",async()=>{
 await assert.rejects(packageApexLP26("unused",{revisedHost:true}),/Revised host requires its exact opt-in detail base/);
});

test("The consolidated completion host remains explicitly isolated from production packaging",async()=>{
 await assert.rejects(packageApexLP26("unused",{completionHost:true}),/Completion host requires its exact isolated lean detail base/);
 await assert.rejects(packageApexLP26("unused",{releaseCandidate:true,detailClip:true,detailOcclusion:true,completionHost:true}),/Completion host requires its exact isolated lean detail base/);
});

test("Authorized split release cannot be mixed with unqualified experiments",async()=>{
 await assert.rejects(packageApexLP26("unused",{authorizedRelease:true}),/Authorized split release requires its exact lean detail base/);
 await assert.rejects(packageApexLP26("unused",{releaseCandidate:true,detailClip:true,completionHost:true,authorizedRelease:true}),/Authorized split release requires its exact lean detail base/);
});

test("Studio-only changes never enter the sealed apex navigation or optics inputs",()=>{
 const nav=readFileSync(new URL("../sites/_apex/assets/public-project-detail-nav.js",import.meta.url));
 const entry=RELEASE_FILES.find(r=>r.file==="assets/public-project-detail-nav.js");
 assert.equal(createHash("sha256").update(nav).digest("hex"),entry.baseSHA256);
 const linker=readFileSync(new URL("../studio/previews/themes-lp26-link.mjs",import.meta.url),"utf8");
 assert.doesNotMatch(linker,/templateTopOnly|templateOpticalHost/);
});
