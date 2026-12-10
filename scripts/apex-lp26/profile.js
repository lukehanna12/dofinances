// Public apex host only. The package owns optics; the site retains geometry,
// text masks, input, motion, route ownership, and all source compositing.
import {linkThemesLP26} from "./themes-lp26-link.mjs";
import {release,loadKernels} from "./apex-lp26-kernels.js";
const kernelVariant=new URLSearchParams(globalThis.location?.search||"").get("apex-lp26-kernel")||"general";
if(!["general","opaque"].includes(kernelVariant))throw Error("Unknown apex LP26 kernel variant");
export const rendererProfile=Object.freeze({
 enabled:true,
 requiresLinkedOptics:()=>true,
 routeActive:()=>false, // Preserve the apex's own login/Projects route contract.
 suspendHomeTrack:()=>false,
 regionTag:()=>1,
 finishRegions({panes,regionData,tileCount,regionFloats,audit}){
   for(let i=0;i<tileCount;i++)regionData[i*regionFloats+19]=1;
   if(audit.apexLP26){
     audit.apexLP26.mosaicSurfaces=tileCount;
     audit.apexLP26.paneRoles=panes.map(node=>node.dataset?.publicProjectGlass||
       (node.hasAttribute("data-auth-glass-card")?"auth-card":node.hasAttribute("data-auth-glass-input")?"auth-input":
        node.hasAttribute("data-auth-glass-submit")?"auth-submit":node.hasAttribute("data-auth-glass-provider")?"auth-provider":
        node.id==="dashboard-title"?"wordmark":node.hasAttribute("data-glass-text")?"glass-text":"pane"));
   }
 },
 async link(source,{device,continuous,audit}){
   const {air,appearance,clock,windows}=await loadKernels(kernelVariant);
   const opaque=kernelVariant==="opaque";
   const linked=linkThemesLP26(source,air,appearance,clock,continuous,true,opaque,windows);
   audit.apexLP26={...release,backend:"linked-package-wgsl",kernelVariant,qualifiedPackage:true,scope:"All signed-out apex glass routes",opaque};
   return linked;
 }
});
