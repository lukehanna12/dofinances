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
  renderer=once(renderer,'  if(glassSource.includes("__ORACLE_HALF_BODY__"))', '  const lpOpaque='+JSON.stringify(prelinked)+'&&device.adapterInfo?.vendor==="apple"&&device.adapterInfo?.architecture==="metal-3"&&!device.adapterInfo?.isFallbackAdapter;const [air,appearance]=await lpThemeModules;glassSource=linkThemesLP26(glassSource,air,appearance,nativeClockGlassProfile("settled"),Boolean(candidate),'+JSON.stringify(prelinked)+',lpOpaque);\n  audit.themesLP26={version:'+JSON.stringify(release.version)+',sourceCommit:'+JSON.stringify(release.sourceCommit)+',qualified:true,backend:"linked-package-wgsl",prelinked:'+JSON.stringify(prelinked)+',opaque:lpOpaque,scope:"Studio detail hero, clock, icon and back; Canvas specimen and sidebar chip"};\n  if(glassSource.includes("__ORACLE_HALF_BODY__"))');
  renderer=once(renderer,"      const clockSlot=tileCount+i;","      const clockSlot=tileCount+i;\n      if(node.hasAttribute('data-canvas-specimen'))regionData[clockSlot*REGION_FLOATS+19]=2;else if((document.body.dataset.studioCanvas==='true'&&node.hasAttribute('data-studio-sidebar-toggle'))||(node.closest('.public-project-detail[data-project-detail]')&&(node.hasAttribute('data-project-detail-hero')||node.hasAttribute('data-project-detail-clock')||node.hasAttribute('data-project-detail-back'))))regionData[clockSlot*REGION_FLOATS+19]=1;");
  renderer=once(renderer,"    device.queue.writeBuffer(regionBuffer,0,regionData);\n    if(audit.projectGlass){","    const studioHero=panes.find(node=>node.hasAttribute(\"data-studio-artwork-owner\"));\n    if(studioHero){\n      const ready=studioHero.hasAttribute(\"data-project-art-gpu-ready\")&&regions.some(r=>r.slug===studioHero.dataset.projectSlug&&r.artworkLayer>0&&r.artworkOpacity>.999)&&panes.some(node=>node.hasAttribute(\"data-project-detail-clock\")&&node.hasAttribute(\"data-glass-text-ready\"));\n      const heroRect=studioHero.getBoundingClientRect();const heroVisible=heroRect.bottom>sceneTop&&heroRect.top<innerHeight;\n      if(ready||!heroVisible){if(!document.body.hasAttribute(\"data-studio-detail-source-ready\"))document.body.dataset.studioDetailSourceReady=\"\";}else if(document.body.hasAttribute(\"data-studio-detail-source-ready\"))delete document.body.dataset.studioDetailSourceReady;\n      audit.themesLP26.detailSource={owner:studioHero.dataset.studioArtworkOwner,ready,source:studioHero.querySelector(\"img.project-showcase-photo\")?.currentSrc||null};\n    }else if(document.body.hasAttribute(\"data-studio-detail-source-ready\"))delete document.body.dataset.studioDetailSourceReady;\n    if(audit.themesLP26)audit.themesLP26.activeSurfaces=panes.filter((node,i)=>regionData[(tileCount+i)*REGION_FLOATS+19]>0.5).map(node=>node.hasAttribute('data-canvas-specimen')?'specimen':node.hasAttribute('data-project-detail-hero')?'hero-and-icon':node.hasAttribute('data-project-detail-clock')?'clock':'back');\n    device.queue.writeBuffer(regionBuffer,0,regionData);\n    if(audit.projectGlass){");
  renderer=once(renderer,'["exiting","login","projects"].includes(window.__dofPublicRouter?.state)','["exiting","login","projects","themes","project-template"].includes(window.__dofPublicRouter?.state)&&!OFFSCREEN_CI');
  renderer=once(renderer,'}else if(["login","projects"].includes(window.__dofPublicRouter?.state)','}else if(["login","projects","themes","project-template"].includes(window.__dofPublicRouter?.state)&&!OFFSCREEN_CI');
  renderer=renderer.replaceAll('["login","projects"].includes(window.__dofPublicRouter?.state)','["login","projects","themes","project-template"].includes(window.__dofPublicRouter?.state)');
  renderer=once(renderer,'const allowTrack=!canvasStudy&&homeActive()&&','const allowTrack=!canvasStudy&&!document.querySelector(".public-project-detail")&&homeActive()&&');
  writeFileSync(join(dash,"themes-lp26-renderer.js"),renderer);
  writeFileSync(join(resolve(output),"assets/studio-notification.mjs"),'export {notificationState,advanceNotification,notificationDuration,notificationPose} from "./lp26/'+release.version+'/index.mjs";\n');
  const loader=once(readFileSync(join(dash,"dashboard-home-loader.js"),"utf8"),"./dashboard-gpu-renderer.js","./themes-lp26-renderer.js");
  writeFileSync(join(dash,"themes-lp26-loader.js"),loader);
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
