import test from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,readFileSync,readdirSync,rmSync,existsSync} from "node:fs";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {packageStudio} from "../scripts/package-studio-previews.mjs";
import {packageLP26} from "../scripts/package-lp26-browser.mjs";
import {root,verifyInstalledLP26} from "../scripts/verify-lp26-dependency.mjs";
const installed=existsSync(join(root,"node_modules/@lukehanna12/liquid-plexiglass-26/package.json"));
test("qualified package serves both origins; Studio routes share the gated optics bridge",{skip:!installed},async()=>{
 const dir=mkdtempSync("/tmp/dofinances-lp26-test-");
 try{
  const studio=join(dir,"studio"),apex=join(dir,"apex");
  packageStudio(studio);
  const untouched=["assets/home-dashboard/dashboard-gpu-renderer.js","assets/home-dashboard/dashboard-gpu-glass.wgsl","assets/home-dashboard/studio-mosaic-glass.wgsl","assets/public-projects-entry.js"];
  const originals=new Map(untouched.map(f=>[f,readFileSync(join(studio,f))]));
  const release=await packageLP26(studio);
  assert.deepEqual(release,await packageLP26(apex));
  for(const [f,b] of originals)assert.deepEqual(readFileSync(join(studio,f)),b,f);
  const packagePath=join(studio,"assets/lp26",release.version);
  for(const f of readdirSync(packagePath))assert.deepEqual(readFileSync(join(packagePath,f)),readFileSync(join(apex,"assets/lp26",release.version,f)),f);
  const {dir:source}=await verifyInstalledLP26();
  for(const f of readdirSync(join(source,"browser")))assert.deepEqual(readFileSync(join(packagePath,f)),readFileSync(join(source,"browser",f)),f);
  const html=readFileSync(join(studio,"themes.html"),"utf8");
  for(const page of ["landing-page","canvas","project-template","themes"])assert.match(readFileSync(join(studio,page+".html"),"utf8"),/themes-lp26-loader\.js/);
  assert.match(readFileSync(join(studio,"assets/studio-notification.mjs"),"utf8"),/notificationState,advanceNotification,notificationDuration,notificationPose/);
  assert.match(html,/themes-lp26-loader\.js/);assert.match(html,/actions\/workflows\/update-lp26\.yml/);
  const renderer=readFileSync(join(studio,"assets/home-dashboard/dashboard-gpu-renderer.js"),"utf8");
  const profile=readFileSync(join(studio,"assets/home-dashboard/dashboard-renderer-profile.js"),"utf8");
  const kernels=readFileSync(join(studio,"assets/home-dashboard/studio-lp26-kernels.js"),"utf8");
  assert.equal(existsSync(join(studio,"assets/home-dashboard/themes-lp26-renderer.js")),false);
  const lib=await import(pathToFileURL(join(source,"web/index.mjs")));
  if(typeof lib.linkPortableFragmentKernels==="function"){
   assert.match(kernels,/prelinked=true/);
   const data=readFileSync(join(studio,"assets/home-dashboard/studio-lp26-data.js"),"utf8");
   assert.match(data,/lpAir_evaluateOpaque/);
   assert.match(kernels,/import\("\.\/studio-lp26-data\.js"\)/);
   assert.doesNotMatch(renderer,/lpAir_evaluateOpaque|lpThemeModules/);
  }else assert.ok(kernels.includes(release.version+"/index.mjs"));
  assert.ok(kernels.includes(release.version));
  assert.match(renderer,/createOpticsVariants/);
  assert.match(profile,/activeSurfaces/);
  assert.match(profile,/data-project-detail-hero/);
  assert.match(profile,/data-project-detail-clock/);
  assert.match(profile,/data-project-detail-back/);
  assert.doesNotMatch(profile+kernels,/npm\.pkg\.github\.com|api\.github\.com|NODE_AUTH_TOKEN/);
 }finally{rmSync(dir,{recursive:true,force:true});}
});
