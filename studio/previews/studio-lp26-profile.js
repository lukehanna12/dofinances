// Studio-only host contract. The package remains the source of optical math.
import {linkThemesLP26} from "./themes-lp26-link.mjs";
import {release,prelinked,loadKernels} from "./studio-lp26-kernels.js";
const detailState=state=>state==="themes"||state==="project-template";
export const rendererProfile=Object.freeze({
 enabled:true,
 requiresLinkedOptics:(body,path,state)=>body.dataset.studioCanvas==="true"||!!body.dataset.studioDetailRoute||detailState(state)||(path.replace(/^\/|\/$/g,"")==="canvas"||detailState(path.replace(/^\/|\/$/g,""))),
 routeActive:detailState,
 suspendHomeTrack:body=>Boolean(body.dataset.studioDetailRoute),
 regionTag(node,body){
  if(node.hasAttribute("data-canvas-specimen"))return 2;
  if((body.dataset.studioCanvas==="true"&&node.hasAttribute("data-studio-sidebar-toggle"))||(node.closest(".public-project-detail[data-project-detail]")&&(node.hasAttribute("data-project-detail-hero")||node.hasAttribute("data-project-detail-clock")||node.hasAttribute("data-project-detail-back"))))return 1;
  return 0;
 },
 finishRegions({panes,regions,regionData,tileCount,regionFloats,audit,sceneTop,geometry,body}){
  if(!audit.themesLP26)return;
  const hero=panes.find(node=>node.hasAttribute("data-studio-artwork-owner"));
  if(hero){
   const ready=hero.hasAttribute("data-project-art-gpu-ready")&&regions.some(r=>r.slug===hero.dataset.projectSlug&&r.artworkLayer>0&&r.artworkOpacity>.999)&&panes.some(node=>node.hasAttribute("data-project-detail-clock")&&node.hasAttribute("data-glass-text-ready"));
   const rect=geometry.get(hero)?.rect||hero.getBoundingClientRect();
   const visible=rect.bottom>sceneTop&&rect.top<innerHeight;
   if(ready||!visible){if(!body.hasAttribute("data-studio-detail-source-ready"))body.dataset.studioDetailSourceReady="";}
   else delete body.dataset.studioDetailSourceReady;
   audit.themesLP26.detailSource={owner:hero.dataset.studioArtworkOwner,ready,source:hero.querySelector("img.project-showcase-photo")?.currentSrc||null};
  }else{delete body.dataset.studioDetailSourceReady;delete audit.themesLP26.detailSource;}
  audit.themesLP26.activeSurfaces=panes.filter((node,i)=>regionData[(tileCount+i)*regionFloats+19]>0.5).map(node=>node.hasAttribute("data-canvas-specimen")?"specimen":node.hasAttribute("data-project-detail-hero")?"hero-and-icon":node.hasAttribute("data-project-detail-clock")?"clock":"back");
 },
 async link(source,{device,continuous,audit}){
  const opaque=prelinked&&device.adapterInfo?.vendor==="apple"&&device.adapterInfo?.architecture==="metal-3"&&!device.adapterInfo?.isFallbackAdapter;
  const {air,appearance,clock}=await loadKernels();
  const linked=linkThemesLP26(source,air,appearance,clock,continuous,prelinked,opaque);
  audit.themesLP26={...release,qualified:true,backend:"linked-package-wgsl",prelinked,opaque,scope:"Studio detail hero, clock, icon and back; Canvas specimen and sidebar chip"};
  return linked;
 }
});
