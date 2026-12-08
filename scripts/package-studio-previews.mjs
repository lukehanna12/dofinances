// Rebuild Studio from a clean public-only allowlist; never publish the
// authenticated app, retired gallery, or Vite's login bundle.
import {cpSync,mkdirSync,readFileSync,writeFileSync,rmSync,readdirSync,existsSync} from "node:fs";
import {resolve,join,dirname} from "node:path";
import {fileURLToPath} from "node:url";
import {createHash} from "node:crypto";
import {cornerRenderer} from "../studio/previews/studio-corner-renderer.mjs";
import {prepareStudioProjectTemplate} from "../studio/previews/project-template.mjs";
import {landingControls,studioGlowSurface,studioIconGlow} from "../studio/previews/studio-landing-controls.mjs";
import {prepareMosaicShader} from "../studio/previews/mosaic-shader-tools.js";
import {prepareLandingOptics,versionLandingOptics} from "./package-public-home-optics.mjs";
const repo=resolve(dirname(fileURLToPath(import.meta.url)),"..");
const apex=join(repo,"sites/_apex"),src=join(repo,"studio/previews");
const overlay=()=>{
  // Reuse the authenticated site's exact panel symbol, not a substitute
  // hamburger. The collapse chip mirrors it just as workspace-theme does.
  const authenticated=readFileSync(join(apex,"app/index.html"),"utf8");
  const symbol=authenticated.match(/<symbol id="icon-panel"([^>]*)>([\s\S]*?)<\/symbol>/);
  if(!symbol)throw Error("Authenticated sidebar icon missing");
  const svg='<svg'+symbol[1]+' width="18" height="18" aria-hidden="true" focusable="false">'+symbol[2]+'</svg>';
  return readFileSync(join(src,"overlay.html"),"utf8").replaceAll("<!--studio-sidebar-icon-->",svg);
};
const version=file=>createHash("sha256").update(readFileSync(join(src,file))).digest("hex").slice(0,16);
function once(value,from,to){
  if(value.split(from).length!==2)throw Error("Studio preview source changed: "+from.slice(0,100));
  return value.replace(from,to);
}
function decorate(html){
  const projectCss=createHash("sha256").update(readFileSync(join(apex,"assets/public-projects.css"))).digest("hex").slice(0,16);
  const head='<link rel="stylesheet" href="/assets/public-projects.css?v='+projectCss+'">\n<link rel="stylesheet" href="/assets/studio-preview.css?v='+version("studio-preview.css")+'">\n<meta name="robots" content="noindex, nofollow">\n';
  const body=overlay()+'\n<script type="module" src="/assets/studio-preview.js?v='+version("studio-preview.js")+'"></script>\n';
  return once(once(html,"</head>",head+"</head>"),"</body>",body+"</body>");
}
export function packageStudio(output,{utilityRestColor=true}={}){
  const dest=resolve(output);
  if(dest!==join(repo,"dist")&&!dest.startsWith("/tmp/")&&!dest.startsWith("/private/var/")&&!dest.startsWith("/var/folders/"))throw Error("Invalid Studio output directory");
  rmSync(dest,{recursive:true,force:true});mkdirSync(join(dest,"assets"),{recursive:true});
  const assets=join(dest,"assets");
  const copy=(path)=>{const target=join(dest,path);mkdirSync(dirname(target),{recursive:true});cpSync(join(apex,path),target,{recursive:true});};
  copy("favicon.svg");copy("assets/home-dashboard");
  for(const file of readdirSync(join(apex,"assets")))if(!/^public-home-desert\./.test(file)&&(/^public-(?:home|projects).*\.(?:js|css)$/.test(file)||["site-foundation.css","project-artwork-reveal.js","project-icon-revisions.js","public-project-detail-nav.js"].includes(file)))copy("assets/"+file);
  copy("assets/project-art/bootscript-holsoe-still-life.v1.webp");copy("assets/project-icons");
  for(const [file,edit] of [["public-home-glow-surface.js",studioGlowSurface],["public-home-icon-glow.js",studioIconGlow]]){const path=join(assets,file);writeFileSync(path,edit(readFileSync(path,"utf8")));}
  const fadePath=join(assets,"home-dashboard/dashboard-public-icon-fade.js");
  let fade=readFileSync(fadePath,"utf8");
  // Continuous viewport curves: full mobile offset below 480px, zero
  // at 760px; minimum-width wordmark grows 10% relative to the old fit.
  fade=once(fade,'    let size=centered?45*(width/2)/referenceWidth:HOME_DESKTOP_LOGO_SIZE;','    const mobileBoost=studioClock?1+.10*clamp01((760-width)/440):1;\n    let size=centered?45*(width/2*mobileBoost)/referenceWidth:HOME_DESKTOP_LOGO_SIZE;');
  fade=once(fade,'const target=width/2,current=measuredWidth();','const target=width/2*mobileBoost,current=measuredWidth();');
  fade=once(fade,'    const key=JSON.stringify([next,grid.clientHeight]);','    if(studioClock&&centered){const t=clamp01((760-width)/280);next[1]+=.60*(950/11)*t*t*(3-2*t);}\n    const key=JSON.stringify([next,grid.clientHeight]);');
  writeFileSync(fadePath,fade);
  const optics=prepareLandingOptics(assets);
  for(const file of ["studio-preview.css","studio-preview.js","studio-route-navigation.js","studio-route-surfaces.js","studio-topbar.css","studio-topbar.js","mosaic-shader-tools.js","mosaic-lab.js","mosaic-lab.css","mosaic-screen-clock.js","mosaic-states.js","mosaic-interaction.js","mosaic-canvas-study.js","mosaic-canvas-study.css","canvas-controls.js","canvas-controls.css"])cpSync(join(src,file),join(assets,file));
  // Only the landing screen loads the editable material. The shared canonical
  // shader and LP26 are untouched; project-example keeps the original source.
  const dash=join(assets,"home-dashboard");
  const shader=join(dash,"dashboard-gpu-glass.wgsl");
  let mosaicShader=prepareMosaicShader(readFileSync(shader,"utf8"));
  // The three centered landing controls share a single GPU pigment/optics
  // fragment on touch devices. Only change its resting color, not coverage,
  // refraction, tint transition, or the clock-text material.
  if(utilityRestColor)mosaicShader=once(mosaicShader,
    "color=mix(vec3<f32>(0.0),color,clamp(region.optics.w,0.0,1.0));",
    "color=mix(vec3<f32>(25.0,27.0,33.0)/255.0,color,clamp(region.optics.w,0.0,1.0));\n    let utilityStroke=clamp(0.5-(silhouetteSigned+pointScale)/nativeWidth,0.0,1.0);\n    color=mix(color,vec3<f32>(1.0),(1.0-utilityStroke)*(34.0/255.0));");
  writeFileSync(join(dash,"studio-mosaic-glass.wgsl"),mosaicShader);
  const renderer=join(dash,"dashboard-gpu-renderer.js");
  let gpu=readFileSync(renderer,"utf8");
  gpu='import {makeStudioScreenClock,routeScreenLanes} from "../mosaic-screen-clock.js";\nimport {applyMosaicEdits,readMosaicEdits,applyMosaicMaterial,readMosaicMaterial,prepareRouteScreenShader} from "../mosaic-shader-tools.js";\n'+gpu;
  gpu=once(gpu,'    "dashboard-gpu-glass.wgsl"','    document.body.dataset.studioPreview==="landing-page"?"studio-mosaic-glass.wgsl":"dashboard-gpu-glass.wgsl"');
  gpu=once(gpu,'(candidate?specializeContinuousGlass(sources[2],candidate.code):sources[2])','(candidate?specializeContinuousGlass(shaderText,candidate.code):shaderText)');
  gpu=once(gpu,'  mark("compile-wgsl");','  mark("compile-wgsl");\n  const shaderText=document.body.dataset.studioPreview==="landing-page"?applyMosaicMaterial(applyMosaicEdits(sources[2],readMosaicEdits()),readMosaicMaterial()):prepareRouteScreenShader(sources[2]);');
  gpu=once(gpu,'  window.addEventListener("dofinances:glass-dropdown-change",requestRender);','  window.addEventListener("dofinances:studio-mosaic-change",event=>{if(event.detail?.urgent)pointerPressFramePending=true;requestRender();});\n  window.addEventListener("dofinances:glass-dropdown-change",requestRender);');
  gpu=once(gpu,'      if(node.hasAttribute("data-studio-projects-clock")){\n        const gain=', '      if(node.hasAttribute("data-studio-projects-clock")||node.id==="dashboard-title"&&node.hasAttribute("data-mosaic-interaction")){\n        const gain=');
  gpu=once(gpu,'        if(audit.studioProjectsClock){\n          audit.studioProjectsClock.glow=gain;', '        if(node.hasAttribute("data-studio-projects-clock")&&audit.studioProjectsClock){\n          audit.studioProjectsClock.glow=gain;');
  gpu=once(gpu,'  if(node?.hasAttribute("data-studio-projects-clock")){', '  if(node?.hasAttribute("data-studio-projects-clock")||node?.id==="dashboard-title"&&node.hasAttribute("data-mosaic-interaction")){');
  gpu=once(gpu,'const naturalWidth=title.dataset.publicProjectGlass==="title"?parseFloat(style.width):rect.width;', 'const naturalWidth=title.dataset.publicProjectGlass==="title"||title.id==="dashboard-title"&&title.hasAttribute("data-mosaic-interaction")?parseFloat(style.width):rect.width;');
  gpu=once(gpu,'const naturalHeight=title.dataset.publicProjectGlass==="title"?parseFloat(style.height):rect.height;', 'const naturalHeight=title.dataset.publicProjectGlass==="title"||title.id==="dashboard-title"&&title.hasAttribute("data-mosaic-interaction")?parseFloat(style.height):rect.height;');
  gpu=once(gpu,'        tileData[p+2]=glyphMaskDimensions[0];\n        tileData[p+3]=glyphMaskDimensions[1];','        const scale=node.id==="dashboard-title"&&node.hasAttribute("data-mosaic-interaction")?projectHeadingScale(node):1;\n        tileData[p+2]=glyphMaskDimensions[0]*scale;\n        tileData[p+3]=glyphMaskDimensions[1]*scale;');
  gpu=once(gpu,'    if(!(naturalWidth>0&&naturalHeight>0))return;','    if(!(naturalWidth>0&&naturalHeight>0)||!text.trim()){owner.removeAttribute("data-glass-text-ready");if(studioClock)studioClock.owner=null;audit.studioProjectsClock=null;return;}');
  gpu=once(gpu,'    const homeBrand=title.id==="dashboard-title";','    const homeBrand=title.id==="dashboard-title";\n    if(!text.trim()){title.removeAttribute("data-glass-text-ready");return;}');
  // Independent stroke emboldening needs a new glyph mask, not CSS paint over the GPU.
  gpu=gpu.replaceAll('style.fontKerning,document.fonts?.status','style.fontKerning,style.getPropertyValue("--studio-embolden"),document.fonts?.status');
  gpu=once(gpu,'const candidate=continuous?.homeClock(text,style,width,height,dpr)','const candidate=style.getPropertyValue("--studio-embolden")==="1"?null:continuous?.homeClock(text,style,width,height,dpr)');
  gpu=once(gpu,'const homeVector=continuous?.homeClock(text,style,width,height,dpr,detailClock);','const homeVector=style.getPropertyValue("--studio-embolden")==="1"?null:continuous?.homeClock(text,style,width,height,dpr,detailClock);');
  // Destination-sized clock samples. This branch is Studio-only, and
  // the public/project-example renderer retains its qualified behavior.
  gpu=once(gpu,'  function syncStudioProjectsClock(panes){','  let studioScreenBrand=null;\n  function syncStudioScreen(owner,previous){\n    if(!owner)return null;\n    return makeStudioScreenClock(device,owner,previous,{dpr,scale:projectHeadingScale(owner),sceneTop,physicalWidth,physicalHeight,continuous});\n  }\n  function syncStudioProjectsClock(panes){');
  gpu=once(gpu,'    const style=getComputedStyle(owner),naturalWidth=parseFloat(style.width),naturalHeight=parseFloat(style.height);','    if(document.body.dataset.studioPreview==="landing-page"){\n      try{const next=syncStudioScreen(owner,studioClock);if(!next){owner.removeAttribute("data-glass-text-ready");if(studioClock)studioClock.owner=null;audit.studioProjectsClock=null;return;}\n      if(next!==studioClock){const old=studioClock?.texture;studioClock=next;if(old!==next.texture){rebindGlassGroups();old?.destroy();}}\n      owner.dataset.glassTextReady="";audit.studioProjectsClock={...studioClock.receipt};return;\n      }catch(error){owner.removeAttribute("data-glass-text-ready");if(studioClock)studioClock.owner=null;audit.studioProjectsClock=null;console.warn("Studio destination clock:",String(error));return;}\n    }\n    const style=getComputedStyle(owner),naturalWidth=parseFloat(style.width),naturalHeight=parseFloat(style.height);');
  gpu=once(gpu,'    const style=getComputedStyle(title),rect=title.getBoundingClientRect();','    if(document.body.dataset.studioPreview==="landing-page"&&title.id==="dashboard-title"){\n      try{const next=syncStudioScreen(title,studioScreenBrand);if(!next){title.removeAttribute("data-glass-text-ready");return;}\n      if(next!==studioScreenBrand){const old=glyphMaskTexture;studioScreenBrand=next;glyphMaskTexture=next.texture;if(old!==next.texture){rebindGlassGroups();old?.destroy();}}\n      glyphMaskOwner=title;glyphMaskDimensions=[next.width,next.height];glyphVectorIndex=next.vector?.index??0;glyphHomeContinuous=false;title.dataset.glassTextReady="";\n      audit.projectTitleMask={...next.receipt,text:title.textContent,owner:"home-brand",source:"destination-pixel browser coverage",vectorOptics:!!next.vector,sdfBits:32};return;\n      }catch(error){title.removeAttribute("data-glass-text-ready");console.warn("Studio destination title:",String(error));return;}\n    }\n    const style=getComputedStyle(title),rect=title.getBoundingClientRect();');
  // Transport actual region coordinates without changing the authored tile
  // scale or the native optical point scale. Independent of GPU feature tier.
  gpu=once(gpu,'        if(continuous&&owner===glyphMaskOwner&&glyphVectorIndex){','        const screen=document.body.dataset.studioPreview==="landing-page"?(owner===studioClock?.owner?studioClock:owner===studioScreenBrand?.owner?studioScreenBrand:null):null;\n        if(screen?.region){\n          const lanes=iconData.subarray(slot*GLASS_ICON_FLOATS,(slot+1)*GLASS_ICON_FLOATS);\n          lanes.set([0,0,screen.width,screen.height,dpr,owner===studioClock?.owner?3:2],0);lanes.set([...screen.region.pixelOrigin,...screen.region.shift],12);lanes[17]=screen.region.width;lanes[18]=screen.region.height;lanes[19]=screen.vector?.index??0;\n          if(referenceActive&&owner===glyphMaskOwner)referenceIconData.set(lanes,slot*GLASS_ICON_FLOATS);\n        }else if(continuous&&owner===glyphMaskOwner&&glyphVectorIndex){');
  gpu=once(gpu,'        if(continuous&&owner===studioClock?.owner&&studioClock.vector){','        if(!screen?.region&&continuous&&owner===studioClock?.owner&&studioClock.vector){');
  gpu=once(gpu,'        tileData[p+2]=studioClock.width*scale;tileData[p+3]=studioClock.height*scale;','        tileData[p+2]=studioClock.width*scale;tileData[p+3]=studioClock.height*scale;');
  gpu=once(gpu,'      const studioNavPane=node.hasAttribute("data-studio-sidebar-toggle");','      const screenClock=node===studioClock?.owner?studioClock:node===glyphMaskOwner?studioScreenBrand:null;\n      if(document.body.dataset.studioPreview==="landing-page"&&screenClock?.region){tileData[p]+=screenClock.region.shift[0];tileData[p+1]+=screenClock.region.shift[1];}\n      const studioNavPane=node.hasAttribute("data-studio-sidebar-toggle");');
  // Density follows the display above the native 2x source floor. Existing
  // mip LOD normalization preserves optical scale rather than blur pixels.
  gpu=once(gpu,'const sourceScale=continuous?2:dpr;','const sourceScale=continuous?Math.max(2,dpr):dpr;');
  gpu=once(gpu,'scope:"fixed logical base and reference optical attachments"','scope:"display-adaptive optical source"');
  // The Studio shader has a separate coverage path; let the continuous
  // specialization use the original qualified vector geometry for optics
  // when its error remains subpixel. Alpha comes from the destination sample.
  const continuousPath=join(dash,"dashboard-glass-continuous.js");
  let continuousSource=readFileSync(continuousPath,"utf8");
  continuousSource=once(continuousSource,' return s+"\\n"+density+envelope+code+HOME_CLOCK_WGSL;',' if(s.includes("fn studioScreenGlyphField(")){s=s.replace("floor(position-title.coverageRect.xy)","floor(geometryPosition(position)-title.coverageRect.xy)");s=s.replace(" let g=textureLoad(titleGlyphAlpha,p,0);\\n return vec4<f32>(g.x/scale,g.yzw);"," let g=textureLoad(titleGlyphAlpha,p,0);\\n if(title.coverageMeta.w>0.0){let q=(local+title.coverageRect.zw)/scale;if(title.params.y==3.0){var near=false;for(var y=-1;y<=1;y++){for(var x=-1;x<=1;x++){let np=p+vec2<i32>(x,y);if(all(np>=vec2<i32>(0))&&all(np<dims)){near=near||textureLoad(titleGlyphAlpha,np,0).r>0.0;}}}if(!near){return vec4<f32>(1000.0,0.0,0.0,0.0);}let d=homeClockDistance(title,q);if(d*scale>2.0){return vec4<f32>(d,0.0,0.0,0.0);}return vec4<f32>(homeClockField(title,q,d),-1.0);}if(g.r<=0.0){return vec4<f32>(1000.0,0.0,0.0,0.0);}let d=homeClockDistance(title,q);return vec4<f32>(homeClockField(title,q,d),g.r);}\\n return vec4<f32>(g.x/scale,g.yzw);");}\n return s+"\\n"+density+envelope+code+HOME_CLOCK_WGSL;');
  writeFileSync(continuousPath,continuousSource);
  gpu=once(gpu,"homeIcons.push({slug:owner.dataset.homeProjectIcon,bounds:icon.bounds,","homeIcons.push({slug:owner.dataset.homeProjectIcon,squareRect:rect,bounds:icon.bounds,");
  gpu=cornerRenderer(gpu);
  // Route title transport uses the correct origin and independent lattices.
  gpu=once(gpu,'let studioScreenBrand=null;','let studioScreenBrand=null,routeScreen=null,routeReferenceScreen=null;');
  gpu=once(gpu,'    if(document.body.dataset.studioPreview==="landing-page"&&title.id==="dashboard-title"){',`    if(title.id!=="dashboard-title"){
      try{
        const options={dpr,scale:projectHeadingScale(title),sceneTop:authOriginTop(),physicalWidth,physicalHeight:physicalAuthHeight,continuous};
        const next=makeStudioScreenClock(device,title,routeScreen?.texture===glyphMaskTexture?routeScreen:null,options);
        if(!next){title.removeAttribute("data-glass-text-ready");audit.projectTitleMask=null;return;}
        const ref=continuous?makeStudioScreenClock(device,title,routeReferenceScreen,{...options,dpr:sourceDpr,sceneTop,physicalWidth:sourceWidth,physicalHeight:sourceHeight,continuous:null}):null;
        const old=glyphMaskTexture,oldRef=referenceGlyphTexture;
        routeScreen=next;routeReferenceScreen=ref;
        glyphMaskTexture=next.texture;referenceGlyphTexture=ref?.texture??null;
        glyphMaskOwner=title;glyphMaskKey=next.key;glyphMaskGeometryKey="";
        glyphMaskDimensions=[next.width,next.height];glyphVectorIndex=next.vector?.index??0;glyphHomeContinuous=false;
        title.dataset.glassTextReady="";
        audit.projectTitleMask={...next.receipt,text:title.hasAttribute("data-project-detail-clock")?[...title.querySelectorAll(".project-showcase-title-line")].map(n=>n.textContent).join("\\n"):title.textContent,owner:"route-heading",source:"destination-pixel browser coverage",vectorOptics:!!next.vector,sdfBits:32,reference:ref?{...ref.receipt}:null};
        if(old!==next.texture||oldRef!==referenceGlyphTexture){
          rebindGlassGroups();
          if(old!==next.texture){if(studioScreenBrand?.texture===old)studioScreenBrand=null;old?.destroy();}
          if(oldRef&&oldRef!==referenceGlyphTexture)oldRef.destroy();
        }
        return;
      }catch(error){title.removeAttribute("data-glass-text-ready");audit.projectTitleMask=null;console.warn("Public destination title:",String(error));return;}
    }
    if(document.body.dataset.studioPreview==="landing-page"&&title.id==="dashboard-title"){`);
  gpu=once(gpu,'        if(screen?.region){',`        if(owner===glyphMaskOwner&&owner===routeScreen?.owner){
          iconData.set(routeScreenLanes(routeScreen,routeScreen,dpr),slot*GLASS_ICON_FLOATS);
          if(referenceActive&&routeReferenceScreen)referenceIconData.set(routeScreenLanes(routeScreen,routeReferenceScreen,dpr),slot*GLASS_ICON_FLOATS);
        }else if(screen?.region){`);
  gpu=once(gpu,'      if(document.body.dataset.studioPreview==="landing-page"&&screenClock?.region){',`      if(node===glyphMaskOwner&&node===routeScreen?.owner){
        const r=routeScreen.region,z=projectHeadingScale(node);
        tileData[p]+=r.shift[0];tileData[p+1]+=r.shift[1];
        tileData[p+2]=routeScreen.width*z;tileData[p+3]=routeScreen.height*z;
      }
      if(document.body.dataset.studioPreview==="landing-page"&&screenClock?.region&&node!==routeScreen?.owner){`);
  gpu=once(gpu,'      if(sharedReference)referenceIconData.set(iconData);',`      if(sharedReference)referenceIconData.set(iconData);
      if(glyphMaskOwner&&glyphMaskOwner===routeScreen?.owner&&routeReferenceScreen){
        const index=panes.indexOf(glyphMaskOwner);
        if(index>=0)referenceIconData.set(routeScreenLanes(routeScreen,routeReferenceScreen,dpr),(tileCount+index)*GLASS_ICON_FLOATS);
      }`);
  gpu=once(gpu,'const shareGlyph=sharedReference&&glyphVectorIndex>0;','const shareGlyph=sharedReference&&glyphVectorIndex>0&&glyphMaskOwner!==routeScreen?.owner;');
  if(utilityRestColor)gpu=once(gpu,
    'return studioNavAnimating||homeGroupOpacity>.001',
    'return panes.some(node=>node.hasAttribute("data-home-cta-glass")&&node.getAnimations().some(a=>a.playState==="running"))||studioNavAnimating||homeGroupOpacity>.001');
  writeFileSync(renderer,gpu);
  const textPath=join(dash,"dashboard-glass-text.js");
  let text=readFileSync(textPath,"utf8");
  text=once(text,'   ctx.fillText(lines[i],style.direction==="rtl"?width/dpr:0,baseline);','   if(style.getPropertyValue?.("--studio-embolden")==="1"){ctx.strokeStyle="#fff";ctx.lineJoin="round";ctx.lineWidth=parseFloat(style.fontSize)*.035;ctx.strokeText(lines[i],style.direction==="rtl"?width/dpr:0,baseline);}\n   ctx.fillText(lines[i],style.direction==="rtl"?width/dpr:0,baseline);');
  writeFileSync(textPath,text);
  // Permit the landing-only overflow menu at any width. Other studies and
  // the original compact menu retain their existing breakpoint.
  const menuPath=join(assets,"public-home-menu.js");
  writeFileSync(menuPath,once(readFileSync(menuPath,"utf8"),
    'if(!compact.matches)return;','if(!compact.matches&&document.body.dataset.studioTopbar!=="custom")return;'));
  prepareStudioProjectTemplate(assets);
  const atlasPath=join(dash,"dashboard-glass-artwork.js");
  let atlas=readFileSync(atlasPath,"utf8");
  atlas=once(atlas,"PROJECT_SLUGS.has(card.dataset.projectSlug)&&source", "PROJECT_SLUGS.has(card.dataset.studioArtworkOwner||card.dataset.projectSlug)&&source");
  atlas=once(atlas,"slug=card.dataset.projectSlug;","slug=card.dataset.studioArtworkOwner||card.dataset.projectSlug;");
  writeFileSync(atlasPath,atlas);
  const apexShell=readFileSync(join(apex,"index.html"),"utf8");
  const shell=once(apexShell,"</head>",'  <link rel="icon" type="image/svg+xml" href="/favicon.svg">\n</head>');
  for(const page of ["landing-page"]){
    const html=once(shell,'<body class="public-home">','<body class="public-home" data-studio-preview="'+page+'"'+'>');
    let surfaceGroups=null,canvasMarkup=null;
    const preview=versionLandingOptics(html,optics,page==="landing-page");
    let decorated=decorate(preview);
    if(page==="landing-page"){
      decorated=once(decorated,'data-home-cta-glass data-public-target="/projects">See Projects','data-studio-projects-clock data-glass-text="clock-text" data-glass-material="clock-text" data-public-target="/projects">See Projects');
      decorated=landingControls(decorated,{exampleUtilities:utilityRestColor});
      // The glyph-only wrapper keeps the interactive rectangle unchanged.
      // All other studies inherit the original inline text layout.
      decorated=decorated.replace(/(<button class="global-menu-control"[^>]*>)([^<]+)(<\/button>)/g,'$1<span class="studio-custom-text">$2</span>$3');
      decorated=once(decorated,'data-studio-preview="landing-page"','data-studio-preview="landing-page" data-studio-topbar="custom"');
      decorated=once(decorated,"</head>",'<link rel="stylesheet" href="/assets/studio-topbar.css?v='+version("studio-topbar.css")+'">\n</head>');
      decorated=once(decorated,"</body>",'<script type="module" src="/assets/studio-topbar.js?v='+version("studio-topbar.js")+'"></script>\n</body>');
    }
    if(page==="landing-page"){
      // Canvas is the same real preview and GPU pipeline with an independent
      // editor overlay. Landing remains a clean preview with live interactions.
      const canvas=once(once(decorated,'data-studio-preview="landing-page"','data-studio-preview="landing-page" data-studio-canvas="true" data-canvas-study="specimen"'),'<script type="module" src="/assets/studio-topbar.js?v='+version("studio-topbar.js")+'"></script>\n',"");
      const drawer='<aside id="studio-mosaic-drawer" aria-label="Mosaic material controls" data-open="false" inert></aside>\n<button id="studio-mosaic-toggle" type="button" aria-controls="studio-mosaic-drawer" aria-expanded="false"><svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12 5-5 5 5"/></svg><span>Mosaic controls</span></button>\n';
      // The synchronous navigation bootstrap creates the tint controls,
      // so both drawer nodes must precede that script in document order.
      // Do not ship the landing actions into Canvas at all. Retain the shared
      // glyph carrier and parent geometry, not the responsive corner controls.
      const specimenGroup=/<div class="cta6-bottom-action"[^>]*>[\s\S]*?<\/div>/g;
      const groups=[...canvas.matchAll(specimenGroup)];
      if(groups.length!==1)throw Error("Canvas specimen group contract changed");
      const specimen=once(canvas,groups[0][0],'<div class="cta6-bottom-action" role="group" aria-label="Mosaic specimen"><button class="cta6-action" type="button" data-studio-projects-clock data-canvas-specimen data-glass-text="clock-text" data-glass-material="clock-text" tabindex="-1" aria-hidden="true">Mosaic</button></div>');
      const withDrawer=once(specimen,'<aside id="studio-preview-sidebar"',drawer+'<aside id="studio-preview-sidebar"');
      const editor=once(once(withDrawer,"</head>",'<link rel="stylesheet" href="/assets/mosaic-lab.css?v='+version("mosaic-lab.css")+'">\n</head>'),"</body>",'<script type="module" src="/assets/mosaic-lab.js?v='+version("mosaic-lab.js")+'"></script>\n</body>');
      const study=once(once(editor,"</head>",'<link rel="stylesheet" href="/assets/mosaic-canvas-study.css?v='+version("mosaic-canvas-study.css")+'">\n</head>'),"<title>DoFinances</title>","<title>Mosaic Canvas | DoFinances</title>");
      surfaceGroups={home:groups[0][0],canvas:specimen.match(specimenGroup)[0],drawer};
      canvasMarkup=once(study,"</head>",'<link rel="stylesheet" href="/assets/canvas-controls.css?v='+version("canvas-controls.css")+'">\n</head>');
      writeFileSync(join(dest,"canvas.html"),canvasMarkup);
      // Mount after Canvas is generated; production has an independent asset allowlist.
      for(const file of ["studio-topbar-editor.css","studio-topbar-editor.js"])cpSync(join(src,file),join(assets,file));
      decorated=once(decorated,"</head>",'<link rel="stylesheet" href="/assets/studio-topbar-editor.css?v='+version("studio-topbar-editor.css")+'">\n</head>');
      decorated=once(decorated,"</body>",'<script type="module" src="/assets/studio-topbar-editor.js?v='+version("studio-topbar-editor.js")+'"></script>\n</body>');
      decorated=once(decorated,"</body>",'<script type="module" src="/assets/mosaic-interaction.js?v='+version("mosaic-interaction.js")+'"></script>\n</body>');
    }
    if(utilityRestColor){
      const name="studio-utility-rest.css";
      cpSync(join(src,name),join(assets,name));
      decorated=once(decorated,"</head>",'<link rel="stylesheet" href="/assets/'+name+'?v='+version(name)+'">\n</head>');
    }
    // This stylesheet is not part of the production promotion allowlist.
    const templateCss="studio-project-template.css";
    const templateVersion=createHash("sha256").update(readFileSync(join(assets,templateCss))).digest("hex").slice(0,16);
    decorated=once(decorated,"</head>",'<link rel="stylesheet" href="/assets/'+templateCss+'?v='+templateVersion+'">\n</head>');
    if(surfaceGroups){
      const hrefs=(markup,names)=>names.map(name=>{
        const match=[...markup.matchAll(/(?:src|href)="([^"]+)"/g)].find(m=>m[1].split("?")[0]==="/assets/"+name);
        if(!match)throw Error("Missing Studio route asset "+name);return match[1];
      });
      const homeCSS=["studio-topbar.css","studio-topbar-editor.css","studio-project-template.css",...(utilityRestColor?["studio-utility-rest.css"]:[])];
      const homeJS=["studio-topbar.js","studio-topbar-editor.js","mosaic-interaction.js"];
      const canvasCSS=["mosaic-lab.css","mosaic-canvas-study.css","canvas-controls.css"];
      writeFileSync(join(assets,"studio-surface-assets.js"),"export default "+JSON.stringify({...surfaceGroups,homeCSS:hrefs(decorated,homeCSS),homeJS:hrefs(decorated,homeJS),canvasCSS:hrefs(canvasMarkup,canvasCSS),canvasJS:hrefs(canvasMarkup,["mosaic-lab.js"])[0]})+";\n");
    }
    writeFileSync(join(dest,page+".html"),decorated);
    for(const [path,title] of [["project-template","Project Template"],["themes","Themes"]]){
      let detail=once(decorated,'data-studio-preview="landing-page"','data-studio-preview="landing-page" data-studio-detail-route="'+path+'"');
      detail=once(detail,"<title>DoFinances</title>","<title>"+title+" | DoFinances</title>");
      detail=once(detail,"</head>",'<link rel="preload" as="image" href="/assets/project-art/bootscript-holsoe-still-life.v1.webp" fetchpriority="high">\n<style>body[data-studio-detail-route] > #public-route-content[hidden]{display:block!important;background:#262521;pointer-events:none}</style>\n</head>');
      writeFileSync(join(dest,path+".html"),detail);
    }
  }
  writeFileSync(join(dest,"_redirects"),"/ /landing-page 302\n/landing-screen /landing-page 302\n");
  writeFileSync(join(dest,"index.html"),'<!doctype html><html lang="en"><head><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=/landing-page"><title>Studio | DoFinances</title></head><body><a href="/landing-page">Landing Page</a></body></html>');
  writeFileSync(join(dest,"404.html"),decorate('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Not found | Studio</title></head><body style="background:#111;color:white;font:16px system-ui;padding:32px"><h1>Not found</h1><p>This Studio page has been removed.</p></body></html>'));
  writeFileSync(join(dest,"_headers"),"/landing-page\n  Cache-Control: no-store, max-age=0, must-revalidate\n/landing-page.html\n  Cache-Control: no-store, max-age=0, must-revalidate\n/canvas\n  Cache-Control: no-store, max-age=0, must-revalidate\n/canvas.html\n  Cache-Control: no-store, max-age=0, must-revalidate\n/project-template\n  Cache-Control: no-store, max-age=0, must-revalidate\n/project-template.html\n  Cache-Control: no-store, max-age=0, must-revalidate\n/themes\n  Cache-Control: no-store, max-age=0, must-revalidate\n/themes.html\n  Cache-Control: no-store, max-age=0, must-revalidate\n/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n  X-Frame-Options: DENY\n  Permissions-Policy: camera=(), microphone=(), geolocation=()\n  X-Robots-Tag: noindex, nofollow\n  Cache-Control: no-cache\n");
  writeFileSync(join(dest,"_routes.json"),JSON.stringify({version:1,include:["/login","/login/"],exclude:[]}));
  for(const forbidden of ["app","gallery","svg-editor","project-example.html","assets/public-login-manifest.json"])if(existsSync(join(dest,forbidden)))throw Error("Unexpected Studio artifact: "+forbidden);
  return dest;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  console.log("Studio previews packaged at "+packageStudio(process.argv[2]||join(repo,"dist")));
}
