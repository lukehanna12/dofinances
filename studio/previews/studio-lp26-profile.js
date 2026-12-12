// Studio-only host contract. The package remains the source of optical math.
import {linkThemesLP26} from "./themes-lp26-link.mjs";
import {createProjectTemplateTopbar} from "../project-template-topbar.mjs";
import {release,prelinked,loadKernels,windowGeometry,shellKinds} from "./studio-lp26-kernels.js";
function templateOpticalHost(host,continuous){
 const once=(s,a,b)=>{if(s.split(a).length!==2)throw Error("Studio Template optics contract changed: "+a);return s.replace(a,b);};
 // The Template hero's top-only optical boundary is a host geometry choice.
 // Preserve full silhouette coverage and the package's Clear lens evaluator.
 // The user-authored lens height spans the entire title band; this is a
 // custom input to native-derived dynamics, not a captured native preset.
 host=once(host,"  let silhouetteSigned=signed;","  let silhouetteSigned=signed;\n  let templateTopOnly=split && region.face0.w>0.5;");
 host=once(host,"if(topDistance>signed){signed=topDistance;field=vec3<f32>(signed,0.0,-1.0);}",
 "if(templateTopOnly || topDistance>signed){signed=topDistance;field=vec3<f32>(signed,0.0,-1.0);}");
 // The band height is already in the shader's device-coordinate space.
 // Extend the top lens envelope, leaving the amplitude, blur and face intact.
 host=once(host,"let clearInnerHeight=min(20.0,0.36*clearD)*pointScale;",
 "let clearInnerHeight=select(min(20.0,0.36*clearD)*pointScale,region.params.x,templateTopOnly);");
 // Preserve the continuous specialization's reference-density conversion.
 const rimExpression=continuous?"exp(-abs(silhouetteSigned)/referenceDensity()*1.16)":"exp(-abs(silhouetteSigned)*1.16)";
 host=once(host,"let rim="+rimExpression+";","let rim=select("+rimExpression+",0.0,templateTopOnly);");
 return host;
}
const detailState=state=>state==="themes"||state==="project-template";
export const rendererProfile=Object.freeze({
 enabled:true,
 templateTopbarActive:body=>body.dataset.studioDetailRoute==="project-template"&&body.dataset.studioCanvas!=="true",
 createTemplateTopbar:createProjectTemplateTopbar,
 // This module is installed only in the public Studio package. Never
 // select the historical Home shader, including during route transitions.
 requiresLinkedOptics:()=>true,
 routeActive:detailState,
 suspendHomeTrack:body=>Boolean(body.dataset.studioDetailRoute),
 regionTag(node,body){
  if(node.hasAttribute("data-canvas-specimen")){
   const tag=Number(node.dataset?.canvasGlassTag);return Number.isInteger(tag)&&tag>=2&&tag<=27?tag:2;
  }
  return 1;
 },
 canvasWindowSurface(node){
  const tag=Number(node?.dataset?.canvasGlassTag);
  return node?.hasAttribute("data-canvas-specimen")&&Number.isInteger(tag)&&(tag>=3&&tag<=10)&&(node.dataset.canvasCapturedCapsule==="true"||node.dataset.canvasCapturedCapsule===undefined)?windowGeometry[tag-3]:null;
 },
 finishRegions({panes,regions,regionData,tileCount,regionFloats,audit,sceneTop,geometry,body}){
  // The lower-layer mosaic occupies the slots before the DOM panes.
  // Tag these too, including both their display and optical underlay draws.
  for(let i=0;i<tileCount;i++)regionData[i*regionFloats+19]=1;
  // Reserve face0.w only on the Template hero region for its top-only
  // optical boundary. Window specimen tint uses this lane on different panes.
  for(let i=0;i<panes.length;i++){
   const node=panes[i],at=(tileCount+i)*regionFloats;
   if(node.hasAttribute("data-project-detail-hero")&&node.dataset?.projectSlug==="project-template"&&regionData[at]>0)regionData[at+11]=1;
  }
  if(!audit.themesLP26)return;
  audit.themesLP26.mosaicSurfaces=tileCount;
  const specimenIndex=panes.findIndex(node=>node.hasAttribute("data-canvas-specimen"));
  if(specimenIndex>=0){const node=panes[specimenIndex],tag=regionData[(tileCount+specimenIndex)*regionFloats+19];
   audit.themesLP26.canvasMaterial={tag,style:node.dataset?.canvasGlassStyle??"clock",active:node.dataset?.canvasGlassActivity!=="inactive",scheme:node.dataset?.canvasGlassScheme??"dark",binding:tag===2?"nativeClockGlassProfile":tag===27?"Glass.identity":tag>=11&&tag<=26?"nativeShellCapturedBinding":"nativeWindowCapturedBinding"};
   if(shellKinds[tag-3])audit.themesLP26.canvasMaterial.nativeProfile=shellKinds[tag-3];
   const shape=rendererProfile.canvasWindowSurface(node);
   if(shape){
    const rect=geometry?.get(node)?.rect??node.getBoundingClientRect(),scale=rect.width/shape.width;
    regionData[(tileCount+specimenIndex)*regionFloats+12]=scale;
    audit.themesLP26.canvasGeometry={shape:shape.shape,width:shape.width,height:shape.height,renderMode:shape.renderMode,source:"LP26 glassEffect",glyphMask:false,scale};
   }else if(node.dataset?.canvasShape){
    const rect=geometry?.get(node)?.rect??node.getBoundingClientRect(),width=node.offsetWidth,height=node.offsetHeight,scale=node.dataset.canvasAffine==="true"?Number(node.dataset.canvasBaseScale)||1:rect.width/Math.max(1,width);
    if(tag>2)regionData[(tileCount+specimenIndex)*regionFloats+12]=scale;
    audit.themesLP26.canvasGeometry={shape:node.dataset.canvasShape,width,height,glyphMask:true,source:node.dataset.canvasShape==="text"?"browser destination glyph field":"LP26 native public Path",scale};
   }else delete audit.themesLP26.canvasGeometry;
  }else {delete audit.themesLP26.canvasMaterial;delete audit.themesLP26.canvasGeometry;}
  const hero=panes.find(node=>node.hasAttribute("data-studio-artwork-owner"));
  if(hero){
   const ready=hero.hasAttribute("data-project-art-gpu-ready")&&regions.some(r=>r.slug===hero.dataset.projectSlug&&r.artworkLayer>0&&r.artworkOpacity>.999)&&panes.some(node=>node.hasAttribute("data-project-detail-clock")&&node.hasAttribute("data-glass-text-ready"));
   const rect=geometry.get(hero)?.rect||hero.getBoundingClientRect();
   const visible=rect.bottom>sceneTop&&rect.top<innerHeight;
   if(ready||!visible){if(!body.hasAttribute("data-studio-detail-source-ready"))body.dataset.studioDetailSourceReady="";}
   else delete body.dataset.studioDetailSourceReady;
   audit.themesLP26.detailSource={owner:hero.dataset.studioArtworkOwner,ready,source:hero.querySelector("img.project-showcase-photo")?.currentSrc||null};
  }else{delete body.dataset.studioDetailSourceReady;delete audit.themesLP26.detailSource;}
  audit.themesLP26.activeSurfaces=panes.filter((node,i)=>regionData[(tileCount+i)*regionFloats+19]>0.5).map(node=>
   node.hasAttribute("data-canvas-specimen")?"specimen":
   node.hasAttribute("data-project-detail-hero")?"hero-and-icon":
   node.hasAttribute("data-project-detail-clock")?"clock":
   node.hasAttribute("data-project-detail-back")?"back":
   node.hasAttribute("data-studio-sidebar-toggle")?"sidebar":
   node.id==="dashboard-title"?"wordmark":
   node.hasAttribute("data-studio-projects-clock")?"action-clock":
   node.hasAttribute("data-studio-extra-clock")?"corner-clock":
   node.hasAttribute("data-home-cta-glass")?"utility":
   node.hasAttribute("data-glass-dropdown")?"dropdown":
   node.hasAttribute("data-glass-text")?"glass-text":"pane");
 },
 async link(source,{device,continuous,audit}){
  const opaque=prelinked&&device.adapterInfo?.vendor==="apple"&&device.adapterInfo?.architecture==="metal-3"&&!device.adapterInfo?.isFallbackAdapter;
  const {air,appearance,clock,windows}=await loadKernels();
  let linked=linkThemesLP26(templateOpticalHost(source,continuous),air,appearance,clock,continuous,prelinked,opaque,windows);
  // A destination field is a coverage transport, not a material choice.
  // Route Clear/Regular (and their temporary aliases) through the existing
  // package window evaluator even when the field comes from a glyph/path.
  const base="let base=lpThemeClockBase(signed,field.yz,baseUV,backdropExtent,pointScale,profile,region.face2.w>1.5,region.optics.z>0.5);";
  if(linked.split(base).length!==2)throw Error("Canvas material/shape shader contract");
  linked=linked.replace(base,"var base:vec3<f32>;if(region.face2.w>2.5){base=lpThemeSurface(signed,field.yz,baseUV,backdropExtent,pointScale,innerAmount,1.0/max(innerInvHeight,.000001),outerAmount,1.0/max(outerInvHeight,.000001),tile.properties.z,d,profile,false,darkFace,false,0.0,region.face2.w,region.face1.x);}else{"+base.replace("let base=","base=")+"}");
  linked=linked.replace("if(clockTint.w>0.0){","if(clockTint.w>0.0 && region.face2.w<2.5){").replace("!split && !dropdown && !clockText){","!split && !dropdown && (!clockText||region.face2.w>2.5)){");
  // Identity is the package's zero-alpha/no-optical-material contract.
  // Mask the fragment output without changing derivative control flow.
  const identityStart=linked.indexOf("fn fsGlass("),identityEnd=linked.indexOf("\n}",identityStart);
  if(identityStart<0||identityEnd<0)throw Error("Identity fragment contract");
  let returns=0;
  const fragment=linked.slice(identityStart,identityEnd).replace(/return (vec4<f32>\([^;]+\));/g,(_,value)=>{returns++;return "return select("+value+",vec4<f32>(0.0),region.face2.w==27.0);";});
  if(!returns)throw Error("Identity fragment outputs missing");
  linked=linked.slice(0,identityStart)+fragment+linked.slice(identityEnd);
  audit.themesLP26={...release,qualified:true,backend:"linked-package-wgsl",prelinked,opaque,scope:"All four Studio routes; mosaic, glyphs, silhouettes, controls and detail surfaces"};
  return linked;
 }
});
