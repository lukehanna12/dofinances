import {cpSync,mkdirSync,writeFileSync,readFileSync,existsSync} from "node:fs";
import {join,resolve,dirname} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
import {verifyInstalledLP26} from "./verify-lp26-dependency.mjs";
export async function packageLP26(output){
 const {dir,...release}=await verifyInstalledLP26();
 const destination=join(resolve(output),"assets/lp26",release.version);
 mkdirSync(destination,{recursive:true});
 cpSync(join(dir,"browser"),destination,{recursive:true});
 writeFileSync(join(destination,"release.json"),JSON.stringify(release,null,2)+"\n");
 const themes=join(resolve(output),"themes.html");
 if(existsSync(themes)){
  const dash=join(resolve(output),"assets/home-dashboard");
  const studio=resolve(dirname(fileURLToPath(import.meta.url)),"../studio/previews");
  cpSync(join(studio,"themes-lp26-link.mjs"),join(dash,"themes-lp26-link.mjs"));
  cpSync(join(studio,"studio-lp26-profile.js"),join(dash,"dashboard-renderer-profile.js"));
  const packageApi=await import(pathToFileURL(join(dir,"web/index.mjs")));
  // Preserve the package's eight captured native window endpoints verbatim.
  const windowProfiles=api=>["clear","regular"].flatMap(style=>[false,true].flatMap(active=>["dark","light"].map(scheme=>{
   const {uniforms,bleed,size}=api.nativeWindowCapturedBinding({style,active,scheme});
   const surface=api.glassEffect({rect:[0,0,...size],glass:new api.Glass({style,scheme}),shape:"capsule",windowActive:active});
   if(surface.geometry.width!==240||surface.geometry.height!==48||surface.geometry.renderMode!==6)throw Error("Canvas window capsule geometry changed");
   return {style,active,scheme,uniforms,bleed,geometry:surface.geometry};
  })));
  const windows=windowProfiles(packageApi);
  // Package-owned shell endpoint captures; activity selects the admitted
  // subdued Widget/Notification variants. Dock has no subdued capture.
  for(const style of ["widget","dock","notification"])for(const active of [false,true])for(const scheme of ["dark","light"]){
   const kind=style!=="dock"&&!active?style+"-subdued":style;
   const {uniforms,bleed,geometry}=packageApi.nativeShellCapturedBinding(kind,scheme);
   windows.push({style,active,scheme,uniforms,bleed,geometry:null,shellGeometry:geometry,binding:"nativeShellCapturedBinding",kind});
  }
  // Canvas Window denotes the Dock-launched macOS Apps panel, not
  // an ordinary app window or an alias for SwiftUI Regular glass.
  // The package admits only one Apps profile per appearance (no subdued).
  for(const active of [false,true])for(const scheme of ["dark","light"]){
   const kind="apps";
   const {uniforms,bleed,geometry}=packageApi.nativeShellCapturedBinding(kind,scheme);
   windows.push({style:"window",active,scheme,uniforms,bleed,geometry:null,shellGeometry:geometry,binding:"nativeShellCapturedBinding",kind});
  }
  const prelinked=typeof packageApi.linkPortableFragmentKernels==="function";
  const receipt={version:release.version,sourceCommit:release.sourceCommit};
  const header="export const release="+JSON.stringify(receipt)+";\nexport const prelinked="+JSON.stringify(prelinked)+";\nexport const windowGeometry="+JSON.stringify(windows.map(w=>w.geometry))+";\nexport const shellKinds="+JSON.stringify(windows.map(w=>w.kind??null))+";\n";
  let module;
  if(prelinked){
    const kernels=packageApi.linkPortableFragmentKernels(readFileSync(join(dir,"browser/air-optics.wgsl"),"utf8"),readFileSync(join(dir,"browser/native-appearance.wgsl"),"utf8"),{optimize:true});
    const data={air:kernels.air,appearance:kernels.appearance,clock:packageApi.nativeClockGlassProfile("settled"),windows};
    // All Studio routes load this verified kernel bundle before showing glass.
    // It remains separate from the unchanged apex renderer.
    writeFileSync(join(dash,"studio-lp26-data.js"),"export default "+JSON.stringify(data)+";\n");
    module=header+'let pending;export function loadKernels(){return pending??=import("./studio-lp26-data.js").then(m=>m.default);}\n';
  }else{
    const url="../lp26/"+release.version+"/";
    module=header+'let pending;export function loadKernels(){return pending??=Promise.all([import("'+url+'index.mjs"),...["air-optics.wgsl","native-appearance.wgsl"].map(async name=>{const response=await fetch(new URL("'+url+'"+name,import.meta.url));if(!response.ok)throw Error("LP26 asset unavailable: "+name);return response.text();})]).then(([api,air,appearance])=>({air,appearance,clock:api.nativeClockGlassProfile("settled"),windows:'+JSON.stringify(windows)+'}));}\n';
  }
  writeFileSync(join(dash,"studio-lp26-kernels.js"),module);
  function once(s,a,b){if(s.split(a).length!==2)throw Error("Themes packaging contract changed: "+a);return s.replace(a,b);}
  writeFileSync(join(resolve(output),"assets/studio-notification.mjs"),'export {notificationState,advanceNotification,notificationDuration,notificationPose,nativePublicPath,createLP26UI,LP26_CONTROL_KINDS,Glass,glassEffect,ContinuousScene,renderReference,decodeSRGB,encodeSRGB,nativeControlLayout,renderNativeControlFrame,presentationRGBA8} from "./lp26/'+release.version+'/index.mjs";\n');
  writeFileSync(join(dash,"themes-lp26-loader.js"),'import "./dashboard-home-loader.js";\n');
  for(const page of ["landing-page","canvas","project-template","themes"]){
    const path=join(resolve(output),page+".html");
    let html=once(readFileSync(path,"utf8"),"/assets/home-dashboard/dashboard-home-loader.js","/assets/home-dashboard/themes-lp26-loader.js");
    if(page==="themes")html=once(html,'<a href="/themes">Themes</a>','<a href="/themes">Themes</a>\n    <a href="https://github.com/lukehanna12/dofinances/actions/workflows/update-lp26.yml" target="_blank" rel="noopener noreferrer" title="Open the authenticated manual GitHub update workflow">Update LP26 ↗</a>');
    writeFileSync(path,html);
  }
 }
 return release;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 console.log(JSON.stringify(await packageLP26(process.argv[2]||"dist")));
}
