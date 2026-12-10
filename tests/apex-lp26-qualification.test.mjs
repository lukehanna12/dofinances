import test from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,readFileSync,cpSync,existsSync,rmSync} from "node:fs";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {pathToFileURL} from "node:url";
import {root} from "../scripts/verify-lp26-dependency.mjs";
import {promoteLanding} from "../scripts/promote-studio-landing.mjs";
import {packageApexLP26} from "../scripts/package-apex-lp26.mjs";
import {routes} from "../scripts/benchmark-apex-performance.mjs";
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
  const shader=readFileSync(join(dir,"assets/home-dashboard/studio-mosaic-glass.wgsl"),"utf8"),app=readFileSync(join(dir,"app/assets/dashboard-gpu-renderer.js"));
  const receipt=await packageApexLP26(dir);
  assert.deepEqual(readFileSync(join(dir,"app/assets/dashboard-gpu-renderer.js")),app);
  assert.equal(existsSync(join(dir,"assets/project-template-topbar.mjs")),false);
  const {rendererProfile}=await import(pathToFileURL(join(dir,"assets/home-dashboard/dashboard-renderer-profile.js")));
  for(const route of routes)assert.equal(rendererProfile.requiresLinkedOptics({dataset:{}},route.path,""),true);
  const audit={},linked=await rendererProfile.link(shader,{device:{},continuous:false,audit});
  assert.equal(audit.apexLP26.sourceCommit,receipt.sourceCommit);
  assert.match(linked,/color=lpThemeSurface\(/);
  assert.match(linked,/color=lpThemeClockVibrancy\(/);
  assert.match(linked,/let refracted=lpAir_evaluate\(q\)/);
  assert.doesNotMatch(readFileSync(join(dir,"assets/home-dashboard/dashboard-renderer-profile.js"),"utf8"),/project-template-topbar|NODE_AUTH_TOKEN|npm\.pkg\.github\.com/);
 }finally{rmSync(dir,{recursive:true,force:true});}
});
