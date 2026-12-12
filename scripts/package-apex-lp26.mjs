// Build-time consumer of the exact registry pin. Only browser-admitted
// artifacts and the existing host linker are copied. Never copy repository,
// qualification history, npm auth or private package internals.
import assert from "node:assert/strict";
import {cpSync,mkdirSync,readFileSync,writeFileSync,existsSync,lstatSync,readdirSync} from "node:fs";
import {join,resolve,dirname} from "node:path";
import {createHash} from "node:crypto";
import {fileURLToPath,pathToFileURL} from "node:url";
import {applyAuthorizedRelease} from "./apex-lp26/authorized-release.mjs";
import {applyCompletionHostExperiment} from "./apex-lp26/completion-host-experiment.mjs";
import {applyRevisedHostExperiment} from "./apex-lp26/revised-host-experiment.mjs";
import {applyDetailClipExperiment,applyDetailOcclusionExperiment} from "./apex-lp26/detail-clip-experiment.mjs";
import {specializeApexLink,optimizeApexHost} from "./apex-lp26/optimize-host.mjs";
import {verifyInstalledLP26} from "./verify-lp26-dependency.mjs";
const root=resolve(dirname(fileURLToPath(import.meta.url)),"..");
export async function packageApexLP26(output,{releaseCandidate=false,routePreload=false,routeFrameGate=false,stableFrameSkip=false,routeBindCache=false,detailClip=false,detailOcclusion=false,revisedHost=false,completionHost=false,authorizedRelease=false}={}){
 assert.ok((!routePreload&&!routeFrameGate&&!stableFrameSkip&&!routeBindCache)||releaseCandidate,"Route preload and frame gate are release-candidate experiments");
 assert.ok(!detailClip||releaseCandidate,"Detail clipping is an explicit release-candidate experiment");
 assert.ok(!detailOcclusion||detailClip,"Artwork occlusion requires the qualified experimental clipping host");
 assert.ok(!revisedHost||(releaseCandidate&&detailClip&&detailOcclusion),"Revised host requires its exact opt-in detail base");
 assert.ok(!completionHost||(releaseCandidate&&detailClip&&!detailOcclusion&&!revisedHost),"Completion host requires its exact isolated lean detail base");
 assert.ok(!detailClip||!routePreload&&!routeFrameGate&&!stableFrameSkip&&!routeBindCache,"Do not mix unqualified host experiments");
 assert.ok(!authorizedRelease||(releaseCandidate&&detailClip&&!detailOcclusion&&!revisedHost&&!completionHost),"Authorized split release requires its exact lean detail base");
 const dest=resolve(output),dash=join(dest,"assets/home-dashboard");
 // Never follow a symlink while mutating an independently qualified tree.
 // Walk the complete apex artifact before the first write; fail closed.
 function checkOwnedTree(path){
   const st=lstatSync(path);
   assert.ok(!st.isSymbolicLink(),"Refusing linked apex artifact path: "+path);
   if(st.isDirectory())for(const name of readdirSync(path))checkOwnedTree(join(path,name));
 }
 checkOwnedTree(dest);
 assert.ok(existsSync(join(dash,"studio-mosaic-glass.wgsl")),"Promote the real apex shell before installing LP26");
 assert.ok(!existsSync(join(dest,"themes.html"))&&!existsSync(join(dest,"landing-page.html")),"Never migrate Studio from apex packaging");
 const {dir,...release}=await verifyInstalledLP26({rootDir:join(root,"apex/lp26")});
 const api=await import(pathToFileURL(join(dir,"web/index.mjs")));
 const portableHostPath=join(dir,"browser/portable-fragment-host.mjs");
 const portableHost=await import(pathToFileURL(portableHostPath));
 assert.equal(typeof portableHost.specializePortableFragmentSources,"function");
 assert.equal(typeof portableHost.sharePortableFragmentOutputs,"function");
 cpSync(portableHostPath,join(dash,"apex-lp26-portable-host.mjs"));
 assert.equal(typeof api.linkPortableFragmentKernels,"function","Qualified prelinker required");
 const air=readFileSync(join(dir,"browser/air-optics.wgsl"),"utf8"),appearance=readFileSync(join(dir,"browser/native-appearance.wgsl"),"utf8");
 const windows=["clear","regular"].flatMap(style=>[false,true].flatMap(active=>["dark","light"].map(scheme=>{
   const {uniforms,bleed}=api.nativeWindowCapturedBinding({style,active,scheme});
   return {style,active,scheme,uniforms,bleed};
 })));
 const clock=api.nativeClockGlassProfile("settled");
 const variants={general:api.linkPortableFragmentKernels(air,appearance,{optimize:true}),opaque:api.linkPortableFragmentKernels(air,appearance,{optimize:true,opaqueOnly:true}),"rgb-packed":api.linkPortableFragmentKernels(air,appearance,{optimize:true,opaqueOnly:true,opaqueRgbSource:true,packedAppearance:true})};
 for(const name of ["rgb-hybrid-form","rgb-form-stencil","rgb-hybrid-stencil","rgb-direct-stencil","rgb-hybrid","rgb-hybrid-cache","rgb-joint-route-direct","rgb-joint-emission","rgb-joint-retain-card","rgb-card-cull","rgb-dims","rgb-endpoints","rgb-dims-endpoints","rgb-direct","rgb-matrix","rgb-direct-matrix"])variants[name]=variants["rgb-packed"];
 variants["rgb-unroll"]=variants["rgb-packed"];
 variants["rgb-clip-retain"]=variants["rgb-packed"];
 variants["rgb-retain"]=variants["rgb-packed"];
 variants["rgb-apex-only"]=variants["rgb-packed"];
 variants["rgb-fetch"]=variants["rgb-packed"];
 variants["rgb-fetch-occlusion"]=variants["rgb-packed"];
 variants["rgb-specialized"]=variants["rgb-packed"];
 variants["rgb-joint"]=variants["rgb-packed"];
 variants["rgb-joint-exact"]=variants["rgb-packed"];
 variants["rgb-specialized-stable"]=variants["rgb-packed"];
 variants["rgb-joint-stable"]=variants["rgb-packed"];
 variants["rgb-occlusion"]=variants["rgb-packed"];
 variants["rgb-joint-occlusion"]=variants["rgb-packed"];
 variants["rgb-split"]=variants["rgb-packed"];
 const defaultKernelLiteral=releaseCandidate?'"rgb-hybrid-cache"':"'general'";
 if(releaseCandidate)for(const name of Object.keys(variants))if(!["general","rgb-direct","rgb-hybrid-cache"].includes(name))delete variants[name];
 const paths={},prelinked={};
 cpSync(join(root,"studio/previews/themes-lp26-link.mjs"),join(dash,"themes-lp26-link.mjs"));
 const {linkThemesLP26}=await import(pathToFileURL(join(dash,"themes-lp26-link.mjs")));
 const {liveMosaicShader}=await import(pathToFileURL(join(dest,"assets/mosaic-states.js")));
 const host=liveMosaicShader(readFileSync(join(dash,"studio-mosaic-glass.wgsl"),"utf8"));
 for(const [name,kernels] of Object.entries(variants)){
   const bytes="export default "+JSON.stringify({...kernels,clock,windows})+";\n",hash=createHash("sha256").update(bytes).digest("hex").slice(0,16);
   paths[name]="apex-lp26-"+name+"."+hash+".js";writeFileSync(join(dash,paths[name]),bytes);
   for(const nativeF16 of [true,false]){
     const base=(nativeF16?"enable f16;\n":"")+host.replaceAll("__ORACLE_HALF_BODY__",nativeF16?"return vec3<f32>(vec3<f16>(v));":"return v;");
     let linked=specializeApexLink(linkThemesLP26(base,kernels.air,kernels.appearance,clock,false,true,name!=="general",windows),name,portableHost);
     if(detailOcclusion&&name==="rgb-direct")linked=applyDetailOcclusionExperiment(linked);
     const sha=createHash("sha256").update(linked).digest("hex"),key=name+":"+(nativeF16?"f16":"f32");
     const file="apex-lp26-"+name+"."+sha.slice(0,16)+".wgsl";writeFileSync(join(dash,file),linked);
     prelinked[key]={file,sourceSHA256:createHash("sha256").update(base).digest("hex"),linkedSHA256:sha};
   }
 }
 const receipt={version:release.version,sourceCommit:release.sourceCommit,workflowRun:release.workflowRun};
 const imports=Object.entries(paths).map(([key,file])=>JSON.stringify(key)+":()=>import(\"./"+file+"\").then(m=>m.default)").join(",");
 writeFileSync(join(dash,"apex-lp26-kernels.js"),"export const release="+JSON.stringify(receipt)+";\nconst loaders={"+imports+"},cache=new Map();export function loadKernels(name){if(!loaders[name])throw Error(\"Unknown LP26 kernel\");if(!cache.has(name))cache.set(name,loaders[name]());return cache.get(name);}\n");
 writeFileSync(join(dash,"apex-lp26-prelinked.js"),"export const prelinked="+JSON.stringify(prelinked)+";\n");
 // Preload the exact native-half variant while adapter negotiation, image
 // decode and the ESM graph complete. The original host remains available
 // for continuous mode and byte-level equivalence verification.
 for(const file of ["index.html","login/index.html","projects/index.html"]){
   const path=join(dest,file),html=readFileSync(path,"utf8"),anchor="window.__dofGlassStartupSources=sources;";
   assert.equal(html.split(anchor).length,2,file);
   let code=anchor+"\n      const variants="+JSON.stringify(prelinked)+";\n      window.__apexLP26Prelinked=deviceReady.then(({nativeF16})=>{const name=new URLSearchParams(location.search).get('apex-lp26-kernel')||"+defaultKernelLiteral+",entry=variants[name+':'+(nativeF16?'f16':'f32')];if(!entry)throw Error('Unrecognized LP26 kernel');return fetch(base+entry.file,{credentials:'same-origin'}).then(r=>{if(!r.ok)throw Error('LP26 shader HTTP '+r.status);return r.text()});});window.__apexLP26Prelinked.catch(()=>{});";
   if(routePreload)code+="\n      window.__apexLP26RoutePrelinked=deviceReady.then(({nativeF16})=>{const entry=variants['rgb-direct:'+(nativeF16?'f16':'f32')];return fetch(base+entry.file,{credentials:'same-origin'}).then(r=>{if(!r.ok)throw Error('LP26 route shader HTTP '+r.status);return r.text()});});window.__apexLP26RoutePrelinked.catch(()=>{});";
   writeFileSync(path,html.replace(anchor,()=>code));
 }
 cpSync(join(root,"studio/previews/themes-lp26-link.mjs"),join(dash,"themes-lp26-link.mjs"));
 let profile=readFileSync(join(root,"scripts/apex-lp26/profile.js"),"utf8");
 if(releaseCandidate){
   const selector='get("apex-lp26-kernel")||"general"',allowList=/^if\(!\[.*\]\.includes\(kernelVariant\)\)/m;
   assert.equal(profile.split(selector).length,2);assert.ok(allowList.test(profile));
   profile=profile.replace(selector,'get("apex-lp26-kernel")||"rgb-hybrid-cache"').replace(allowList,'if(!["general","rgb-direct","rgb-hybrid-cache"].includes(kernelVariant))');
 }
 if(routePreload){
   const pending="const pending=variant===kernelVariant&&globalThis.__apexLP26Prelinked;";
   assert.equal(profile.split(pending).length,2);
   profile=profile.replace(pending,"const pending=variant===kernelVariant?globalThis.__apexLP26Prelinked:variant===\"rgb-direct\"?globalThis.__apexLP26RoutePrelinked:null;");
 }
 writeFileSync(join(dash,"dashboard-renderer-profile.js"),profile);
 // The runtime transform module exports the same exact linker adapter.
 const optimizer=readFileSync(join(root,"scripts/apex-lp26/optimize-host.mjs"),"utf8");
 const start=optimizer.indexOf("const once="),end=optimizer.indexOf("export function optimizeApexHost");
 assert.ok(start>=0&&end>start);
 writeFileSync(join(dash,"apex-lp26-specialize.js"),optimizer.slice(start,end));
 writeFileSync(join(dash,"apex-lp26-release.json"),JSON.stringify({...receipt,variants:paths,prelinked},null,2)+"\n");
 optimizeApexHost(dest);
 if(releaseCandidate){
   for(const file of ["dashboard-gpu-renderer.js","dashboard-studio-logo-emission.js"]){
     const path=join(dash,file),source=readFileSync(path,"utf8"),needle='new URLSearchParams(location.search).get("apex-lp26-kernel")';
     assert.equal(source.split(needle).length,2,"Expected one captured kernel selector in "+file);
     writeFileSync(path,source.replace(needle,'('+needle+'||"rgb-hybrid-cache")'));
   }
 }
 if(routeFrameGate){
   // Coalesce obsolete scheduled animation frames while an earlier frame
   // is executing. Keep synchronous scroll, authored clocks and geometry
   // untouched. This is a separate candidate pending native qualification.
   const path=join(dash,"dashboard-gpu-renderer.js"),source=readFileSync(path,"utf8");
   const gate="const gateHomeFrame=()=>!opticalAuditPaused&&(routeOutlet?.hidden||studioDetailActive());";
   assert.equal(source.split(gate).length,2);
   writeFileSync(path,source.replace(gate,"const gateHomeFrame=()=>!opticalAuditPaused&&(routeOutlet?.hidden||studioDetailActive()||(rendererProfile.enabled&&routeOpticsTransition()&&performance.now()>=authScrollRefreshUntil));"));
 }
 if(stableFrameSkip){
   // Scroll events still submit the matching frame immediately. Only
   // redundant scheduler refreshes may retain an identical presentation.
   const path=join(dash,"dashboard-gpu-renderer.js");let source=readFileSync(path,"utf8");
   const replace=(a,b)=>{assert.equal(source.split(a).length,2,a);source=source.replace(a,b);};
   replace("function renderAuthOnly(){","function renderAuthOnly(forcePresent=false){");
   replace("if(cachePlan){if(!cachePlan.stable)","const skipStable=cachePlan?.stable&&!forcePresent&&!sourceDiagnostics.has(\"apex-card-proof\");\n    if(skipStable){cacheStats.skipped=(cacheStats.skipped||0)+1;audit.apexAuthCache={...cacheStats};}else if(cachePlan){if(!cachePlan.stable)");
   replace('drawTemplateSearch(encoder,"route-only");\n    device.queue.submit([encoder.finish()]);\n    audit.storageUploads=storageWriter.stats();\n    audit.frameCount++;\n    audit.authOnlyFrames=(audit.authOnlyFrames||0)+1;', 'if(!skipStable){drawTemplateSearch(encoder,"route-only");device.queue.submit([encoder.finish()]);audit.frameCount++;audit.authOnlyFrames=(audit.authOnlyFrames||0)+1;}\n    audit.storageUploads=storageWriter.stats();');
   replace("function render(){\n    if(window.__dofPublicRouter", "function render(){\n    cacheSnapshot=null;\n    if(window.__dofPublicRouter");
   replace('engine.renderAuthOnly();\n        audit.authSynchronousScrollFrames', 'engine.renderAuthOnly(true);\n        audit.authSynchronousScrollFrames');
   writeFileSync(path,source);
 }
 if(routeBindCache){
   // Reuse layer-source bind groups only while the source texture and
   // every bound resource remain identical. The existing rebind path
   // clears the map on resource replacement; evicted detail views are
   // explicitly removed. No optical source pixels are cached here.
   const path=join(dash,"dashboard-gpu-renderer.js");let source=readFileSync(path,"utf8");
   const replace=(a,b)=>{assert.equal(source.split(a).length,2,a);source=source.replace(a,b);};
   replace("    routeLayerSources.clear();\n    if(!routeActiveLayers.length)return;", "    for(const layer of routeLayerSources.keys())if(!routeActiveLayers.includes(layer))routeLayerSources.delete(layer);\n    if(!routeActiveLayers.length)return;");
   replace("    const source=view=>({view,underlayGroups:new Map(),displayGroups:new Map()});\n    routeLayerSources.set(routeActiveLayers[0],source(compositeSceneView));", "    const source=(layer,texture,view)=>{const old=routeLayerSources.get(layer);if(old?.texture===texture)return old;const next={texture,view:view||texture.createView(),underlayGroups:new Map(),displayGroups:new Map()};routeLayerSources.set(layer,next);return next;};\n    source(routeActiveLayers[0],compositeScene,compositeSceneView);");
   replace("      routeLayerSources.set(routeActiveLayers[1],source(secondRouteScene.createView()));","      source(routeActiveLayers[1],secondRouteScene);");
   replace("for(const view of artworkAtlas.trimDetails(usedDetails)){detailGroups.delete(view);routeCompositeDetailGroups.delete(view);}","for(const view of artworkAtlas.trimDetails(usedDetails)){detailGroups.delete(view);routeCompositeDetailGroups.delete(view);for(const s of routeLayerSources.values()){s.underlayGroups.delete(view);s.displayGroups.delete(view);}}");
   writeFileSync(path,source);
 }
 if(detailClip){const path=join(dash,"dashboard-gpu-renderer.js");writeFileSync(path,applyDetailClipExperiment(readFileSync(path,"utf8")));}
 if(revisedHost)applyRevisedHostExperiment(dest);
 if(completionHost)applyCompletionHostExperiment(dest);
 if(authorizedRelease)applyAuthorizedRelease(dest);
 return receipt;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))console.log(JSON.stringify(await packageApexLP26(process.argv[2],{releaseCandidate:process.env.APEX_LP26_RELEASE_CANDIDATE==="1",routePreload:process.env.APEX_LP26_ROUTE_PRELOAD==="1",routeFrameGate:process.env.APEX_LP26_ROUTE_FRAME_GATE==="1",stableFrameSkip:process.env.APEX_LP26_STABLE_FRAME_SKIP==="1",routeBindCache:process.env.APEX_LP26_ROUTE_BIND_CACHE==="1",detailClip:process.env.APEX_LP26_DETAIL_CLIP==="1",detailOcclusion:process.env.APEX_LP26_DETAIL_OCCLUSION==="1",revisedHost:process.env.APEX_LP26_REVISED_HOST==="1",completionHost:process.env.APEX_LP26_COMPLETION_HOST==="1",authorizedRelease:process.env.APEX_LP26_AUTHORIZED_RELEASE==="1"})));
