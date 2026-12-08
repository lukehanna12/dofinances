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
  const source=resolve(dirname(fileURLToPath(import.meta.url)),"../studio/previews/themes-lp26-link.mjs");
  cpSync(source,join(dash,"themes-lp26-link.mjs"));
  function once(s,a,b){if(s.split(a).length!==2)throw Error("Themes packaging contract changed: "+a);return s.replace(a,b);}
  const url="../lp26/"+release.version+"/";
  let renderer=readFileSync(join(dash,"dashboard-gpu-renderer.js"),"utf8");
  const packageApi=await import(pathToFileURL(join(dir,"web/index.mjs")));
  const prelinked=typeof packageApi.linkPortableFragmentKernels==="function";
  if(prelinked){
    const kernels=packageApi.linkPortableFragmentKernels(readFileSync(join(dir,"browser/air-optics.wgsl"),"utf8"),readFileSync(join(dir,"browser/native-appearance.wgsl"),"utf8"),{optimize:true});
    const profile=packageApi.nativeClockGlassProfile("settled");
    renderer='import {linkThemesLP26} from "./themes-lp26-link.mjs";\nconst lpThemeModules=Promise.resolve('+JSON.stringify([kernels.air,kernels.appearance])+');\nconst nativeClockGlassProfile=()=>('+JSON.stringify(profile)+');\nconst lp26SourceVersion='+JSON.stringify(release.version)+';\n'+renderer;
  }else renderer='import {linkThemesLP26} from "./themes-lp26-link.mjs";\nimport {nativeClockGlassProfile} from "'+url+'index.mjs";\nconst lpThemeModules=Promise.all(["air-optics.wgsl","native-appearance.wgsl"].map(async name=>{const response=await fetch(new URL("'+url+'"+name,import.meta.url));if(!response.ok)throw Error("LP26 asset unavailable: "+name);return response.text();}));lpThemeModules.catch(()=>{});\n'+renderer;
  renderer=once(renderer,"const glassSource=(nativeF16?", "let glassSource=(nativeF16?");
  renderer=once(renderer,'  if(glassSource.includes("__ORACLE_HALF_BODY__"))', '  const lpOpaque='+JSON.stringify(prelinked)+'&&device.adapterInfo?.vendor==="apple"&&device.adapterInfo?.architecture==="metal-3"&&!device.adapterInfo?.isFallbackAdapter;const [air,appearance]=await lpThemeModules;glassSource=linkThemesLP26(glassSource,air,appearance,nativeClockGlassProfile("settled"),Boolean(candidate),'+JSON.stringify(prelinked)+',lpOpaque);\n  audit.themesLP26={version:'+JSON.stringify(release.version)+',sourceCommit:'+JSON.stringify(release.sourceCommit)+',qualified:true,backend:"linked-package-wgsl",prelinked:'+JSON.stringify(prelinked)+',opaque:lpOpaque,scope:"Themes detail hero, clock, icon and back"};\n  if(glassSource.includes("__ORACLE_HALF_BODY__"))');
  renderer=once(renderer,"      const clockSlot=tileCount+i;","      const clockSlot=tileCount+i;\n      if((location.pathname==='/themes'||location.pathname==='/themes/')&&(node.hasAttribute('data-project-detail-hero')||node.hasAttribute('data-project-detail-clock')||node.hasAttribute('data-project-detail-back')))regionData[clockSlot*REGION_FLOATS+19]=1;");
  renderer=once(renderer,"    device.queue.writeBuffer(regionBuffer,0,regionData);\n    if(audit.projectGlass){","    if(audit.themesLP26)audit.themesLP26.activeSurfaces=panes.filter((node,i)=>regionData[(tileCount+i)*REGION_FLOATS+19]>0.5).map(node=>node.hasAttribute('data-project-detail-hero')?'hero-and-icon':node.hasAttribute('data-project-detail-clock')?'clock':'back');\n    device.queue.writeBuffer(regionBuffer,0,regionData);\n    if(audit.projectGlass){");
  writeFileSync(join(dash,"themes-lp26-renderer.js"),renderer);
  const loader=once(readFileSync(join(dash,"dashboard-home-loader.js"),"utf8"),"./dashboard-gpu-renderer.js","./themes-lp26-renderer.js");
  writeFileSync(join(dash,"themes-lp26-loader.js"),loader);
  let html=once(readFileSync(themes,"utf8"),"/assets/home-dashboard/dashboard-home-loader.js","/assets/home-dashboard/themes-lp26-loader.js");
  html=once(html,'<a href="/themes">Themes</a>','<a href="/themes">Themes</a>\n    <a href="https://github.com/lukehanna12/dofinances/actions/workflows/update-lp26.yml" target="_blank" rel="noopener noreferrer" title="Open the authenticated manual GitHub update workflow">Update LP26 ↗</a>');
  writeFileSync(themes,html);
 }
 return release;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 console.log(JSON.stringify(await packageLP26(process.argv[2]||"dist")));
}
