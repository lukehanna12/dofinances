// Build-time consumer of the exact registry pin. Only browser-admitted
// artifacts and the existing host linker are copied. Never copy repository,
// qualification history, npm auth or private package internals.
import assert from "node:assert/strict";
import {cpSync,mkdirSync,readFileSync,writeFileSync,existsSync} from "node:fs";
import {join,resolve,dirname} from "node:path";
import {createHash} from "node:crypto";
import {fileURLToPath,pathToFileURL} from "node:url";
import {verifyInstalledLP26} from "./verify-lp26-dependency.mjs";
const root=resolve(dirname(fileURLToPath(import.meta.url)),"..");
export async function packageApexLP26(output){
 const dest=resolve(output),dash=join(dest,"assets/home-dashboard");
 assert.ok(existsSync(join(dash,"studio-mosaic-glass.wgsl")),"Promote the real apex shell before installing LP26");
 assert.ok(!existsSync(join(dest,"themes.html"))&&!existsSync(join(dest,"landing-page.html")),"Never migrate Studio from apex packaging");
 const {dir,...release}=await verifyInstalledLP26();
 const api=await import(pathToFileURL(join(dir,"web/index.mjs")));
 assert.equal(typeof api.linkPortableFragmentKernels,"function","Qualified prelinker required");
 const air=readFileSync(join(dir,"browser/air-optics.wgsl"),"utf8"),appearance=readFileSync(join(dir,"browser/native-appearance.wgsl"),"utf8");
 const windows=["clear","regular"].flatMap(style=>[false,true].flatMap(active=>["dark","light"].map(scheme=>{
   const {uniforms,bleed}=api.nativeWindowCapturedBinding({style,active,scheme});
   return {style,active,scheme,uniforms,bleed};
 })));
 const clock=api.nativeClockGlassProfile("settled");
 const variants={general:api.linkPortableFragmentKernels(air,appearance,{optimize:true}),opaque:api.linkPortableFragmentKernels(air,appearance,{optimize:true,opaqueOnly:true})};
 const paths={};
 for(const [name,kernels] of Object.entries(variants)){
   const bytes="export default "+JSON.stringify({...kernels,clock,windows})+";\n",hash=createHash("sha256").update(bytes).digest("hex").slice(0,16);
   paths[name]="apex-lp26-"+name+"."+hash+".js";writeFileSync(join(dash,paths[name]),bytes);
 }
 const receipt={version:release.version,sourceCommit:release.sourceCommit,workflowRun:release.workflowRun};
 const imports=Object.entries(paths).map(([key,file])=>JSON.stringify(key)+":()=>import(\"./"+file+"\").then(m=>m.default)").join(",");
 writeFileSync(join(dash,"apex-lp26-kernels.js"),"export const release="+JSON.stringify(receipt)+";\nconst loaders={"+imports+"},cache=new Map();export function loadKernels(name){if(!loaders[name])throw Error(\"Unknown LP26 kernel\");if(!cache.has(name))cache.set(name,loaders[name]());return cache.get(name);}\n");
 cpSync(join(root,"studio/previews/themes-lp26-link.mjs"),join(dash,"themes-lp26-link.mjs"));
 cpSync(join(root,"scripts/apex-lp26/profile.js"),join(dash,"dashboard-renderer-profile.js"));
 writeFileSync(join(dash,"apex-lp26-release.json"),JSON.stringify({...receipt,variants:paths},null,2)+"\n");
 return receipt;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))console.log(JSON.stringify(await packageApexLP26(process.argv[2])));
