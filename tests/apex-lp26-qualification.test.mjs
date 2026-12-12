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
