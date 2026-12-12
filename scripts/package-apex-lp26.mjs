// Build-time consumer of the exact registry pin. Only browser-admitted
// artifacts and the existing host linker are copied. Never copy repository,
// qualification history, npm auth or private package internals.
import assert from "node:assert/strict";
import {cpSync,mkdirSync,readFileSync,writeFileSync,existsSync} from "node:fs";
import {join,resolve,dirname} from "node:path";
import {createHash} from "node:crypto";
import {fileURLToPath,pathToFileURL} from "node:url";
import {specializeApexLink,optimizeApexHost} from "./apex-lp26/optimize-host.mjs";
import {verifyInstalledLP26} from "./verify-lp26-dependency.mjs";
const root=resolve(dirname(fileURLToPath(import.meta.url)),"..");
export async function packageApexLP26(output,{releaseCandidate=false}={}){
 const dest=resolve(output),dash=join(dest,"assets/home-dashboard");
 assert.ok(existsSync(join(dash,"studio-mosaic-glass.wgsl")),"Promote the real apex shell before installing LP26");
 assert.ok(!existsSync(join(dest,"themes.html"))&&!existsSync(join(dest,"landing-page.html")),"Never migrate Studio from apex packaging");
 const {dir,...release}=await verifyInstalledLP26({rootDir:join(root,"apex/lp26")});
 const api=await import(pathToFileURL(join(dir,"web/index.mjs")));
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
     const linked=specializeApexLink(linkThemesLP26(base,kernels.air,kernels.appearance,clock,false,true,name!=="general",windows),name);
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
   const code=anchor+"\n      const variants="+JSON.stringify(prelinked)+";\n      window.__apexLP26Prelinked=deviceReady.then(({nativeF16})=>{const name=new URLSearchParams(location.search).get('apex-lp26-kernel')||"+defaultKernelLiteral+",entry=variants[name+':'+(nativeF16?'f16':'f32')];if(!entry)throw Error('Unrecognized LP26 kernel');return fetch(base+entry.file,{credentials:'same-origin'}).then(r=>{if(!r.ok)throw Error('LP26 shader HTTP '+r.status);return r.text()});});window.__apexLP26Prelinked.catch(()=>{});";
   writeFileSync(path,html.replace(anchor,()=>code));
 }
 cpSync(join(root,"studio/previews/themes-lp26-link.mjs"),join(dash,"themes-lp26-link.mjs"));
 let profile=readFileSync(join(root,"scripts/apex-lp26/profile.js"),"utf8");
 if(releaseCandidate){
   const selector='get("apex-lp26-kernel")||"general"',allowList=/^if\(!\[.*\]\.includes\(kernelVariant\)\)/m;
   assert.equal(profile.split(selector).length,2);assert.ok(allowList.test(profile));
   profile=profile.replace(selector,'get("apex-lp26-kernel")||"rgb-hybrid-cache"').replace(allowList,'if(!["general","rgb-direct","rgb-hybrid-cache"].includes(kernelVariant))');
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
 return receipt;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))console.log(JSON.stringify(await packageApexLP26(process.argv[2],{releaseCandidate:process.env.APEX_LP26_RELEASE_CANDIDATE==="1"})));
