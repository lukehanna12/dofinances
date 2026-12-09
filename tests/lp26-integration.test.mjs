import test from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,readFileSync,readdirSync,rmSync,existsSync} from "node:fs";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {packageStudio} from "../scripts/package-studio-previews.mjs";
import {packageLP26} from "../scripts/package-lp26-browser.mjs";
import {root,verifyInstalledLP26} from "../scripts/verify-lp26-dependency.mjs";
const installed=existsSync(join(root,"node_modules/@lukehanna12/liquid-plexiglass-26/package.json"));
test("qualified package serves both origins; all Studio routes use the qualified optics bridge",{skip:!installed},async()=>{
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
  const topbar=readFileSync(join(studio,"assets/project-template-topbar.svg"),"utf8");
  assert.match(topbar,/viewBox="0 0 1 224"/);
  assert.equal((topbar.match(/<rect /g)||[]).length,224);
  assert.equal(existsSync(join(apex,"assets/project-template-topbar.svg")),false);
  const css=readFileSync(join(studio,"assets/studio-project-template.css"),"utf8");
  assert.match(css,/data-studio-detail-route="project-template"[^\n]+#global-menu::after\{[\s\S]*?top:calc\(100% \+ 2px\);height:2px/);
  assert.match(css,/project-template-topbar\.svg/);
  assert.match(css,/--studio-template-line-scales:\.75 2/);
  assert.match(css,/transform:scaleX\(\.75\)/);
  assert.match(css,/transform:scaleX\(2\)/);
  const {screenClockLineScales}=await import(pathToFileURL(join(studio,"assets/mosaic-screen-clock.js")));
  assert.deepEqual(screenClockLineScales({getPropertyValue:()=>".75 2"},2),[.75,2]);
  assert.deepEqual(screenClockLineScales({getPropertyValue:()=>""},2),[1,1]);
  assert.throws(()=>screenClockLineScales({getPropertyValue:()=>".75"},2),/Invalid per-line/);
  const sizing=readFileSync(join(studio,"assets/public-projects-title.js"),"utf8");
  assert.match(sizing,/Math\.max\(widths\[0\]\*\.75,widths\[1\]\*2\)/);
  const strip=lib.glassEffect({rect:[-2048,0,4096,44],shape:"rectangle",radii:[0,0,0,0],glass:lib.Glass.regular.appearance("dark").tint([0,0,0,1]),windowActive:true});
  for(const y of [1,43])for(const x of [-1024,0,1024]){
   const f=lib.field(strip,x,y),n=f.opticalNormal??f.gradient;
   assert.ok(Math.abs(n[0])<1e-6,"no horizontal corner refraction");
   assert.ok(Math.abs(Math.abs(n[1])-1)<1e-6,"vertical strip optical normal");
  }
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
  const {rendererProfile}=await import(pathToFileURL(join(studio,"assets/home-dashboard/dashboard-renderer-profile.js")));
  for(const path of ["/landing-page","/canvas","/project-template","/themes"]){
   assert.equal(rendererProfile.requiresLinkedOptics({dataset:{}},path,""),true,path);
  }
  const {loadKernels,windowGeometry}=await import(pathToFileURL(join(studio,"assets/home-dashboard/studio-lp26-kernels.js")));
  const {windows}=await loadKernels();
  assert.equal(windows.length,8);
  const {canvasGlassTag,normalizeCanvasGlass,freshSpecimen}=await import("../studio/previews/mosaic-lab.js");
  assert.equal(canvasGlassTag(freshSpecimen().glass),2);
  assert.deepEqual(normalizeCanvasGlass({style:"bad",active:"false",scheme:"bad"}),freshSpecimen().glass);
  for(const [i,{style,scheme,active,uniforms,bleed}] of windows.entries()){
   const native=lib.nativeWindowCapturedBinding({style,scheme,active});
   assert.deepEqual(uniforms,JSON.parse(JSON.stringify(native.uniforms)));
   assert.deepEqual(bleed,JSON.parse(JSON.stringify(native.bleed)));
   assert.equal(canvasGlassTag({style,scheme,active}),i+3);
   const surface=lib.glassEffect({rect:[0,0,...native.size],glass:new lib.Glass({style,scheme}),shape:"capsule",windowActive:active});
   assert.deepEqual(windowGeometry[i],JSON.parse(JSON.stringify(surface.geometry)));
   assert.equal(windowGeometry[i].renderMode,6);
   assert.equal(windowGeometry[i].radius,24);
   assert.deepEqual(rendererProfile.canvasWindowSurface({hasAttribute:k=>k==="data-canvas-specimen",dataset:{canvasGlassTag:String(i+3)}}),windowGeometry[i]);
   assert.equal(rendererProfile.regionTag({hasAttribute:k=>k==="data-canvas-specimen",dataset:{canvasGlassTag:String(i+3)}},{}),i+3);
  }
  const audit={};
  const shader=await rendererProfile.link(readFileSync(join(studio,"assets/home-dashboard/studio-mosaic-glass.wgsl"),"utf8"),{device:{},continuous:false,audit});
  const fragment=shader.slice(shader.indexOf("fn fsGlass("),shader.indexOf("var<private> lpSourceRaw"));
  assert.match(fragment,/base=lpThemeClockBase\(/);
  assert.match(shader,/if\(windowTag>2\.5\)\{q=lpWindowQuery\(/);
  assert.match(fragment,/lpThemeSurface\([^;]+region\.face2\.w,region\.face1\.x\)/);
  assert.match(fragment,/color=lpThemeClockVibrancy\(/);
  assert.match(fragment,/color=lpThemeSurface\(/);
  assert.doesNotMatch(fragment.slice(0,fragment.indexOf("fn studioDensity(")),/\b(?:clockTextBase|clockTextVibrancy|regularFace|clearFace)\s*\(/);
  assert.equal(audit.themesLP26.backend,"linked-package-wgsl");
  const nodes=[{id:"dashboard-title",hasAttribute:()=>false},{hasAttribute:n=>n==="data-canvas-specimen"}];
  const regionData=new Float32Array(4*24);
  nodes.forEach((node,i)=>regionData[(2+i)*24+19]=rendererProfile.regionTag(node,{dataset:{}}));
  rendererProfile.finishRegions({panes:nodes,regions:[],regionData,tileCount:2,regionFloats:24,audit,body:{dataset:{}}});
  assert.deepEqual([regionData[19],regionData[43],regionData[67],regionData[91]],[1,1,1,2]);
  assert.equal(audit.themesLP26.mosaicSurfaces,2);
  assert.deepEqual(audit.themesLP26.activeSurfaces,["wordmark","specimen"]);
  assert.match(profile,/data-project-detail-hero/);
  assert.match(profile,/data-project-detail-clock/);
  assert.match(profile,/data-project-detail-back/);
  assert.doesNotMatch(profile+kernels,/npm\.pkg\.github\.com|api\.github\.com|NODE_AUTH_TOKEN/);
 }finally{rmSync(dir,{recursive:true,force:true});}
});
