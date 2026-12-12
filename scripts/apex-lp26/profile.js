// Public apex host only. The package owns optics; the site retains geometry,
// text masks, input, motion, route ownership, and all source compositing.
import {linkThemesLP26} from "./themes-lp26-link.mjs";
import {prelinked} from "./apex-lp26-prelinked.js";
import {specializeApexLink} from "./apex-lp26-specialize.js";
import {release,loadKernels} from "./apex-lp26-kernels.js";
const kernelVariant=new URLSearchParams(globalThis.location?.search||"").get("apex-lp26-kernel")||"general";
if(!["general","opaque","rgb-hybrid-form","rgb-form-stencil","rgb-hybrid-stencil","rgb-direct-stencil","rgb-hybrid","rgb-hybrid-cache","rgb-joint-route-direct","rgb-joint-emission","rgb-joint-retain-card","rgb-card-cull","rgb-dims","rgb-endpoints","rgb-dims-endpoints","rgb-direct","rgb-matrix","rgb-direct-matrix","rgb-unroll","rgb-clip-retain","rgb-retain","rgb-apex-only","rgb-fetch","rgb-fetch-occlusion","rgb-packed","rgb-specialized","rgb-joint","rgb-joint-exact","rgb-specialized-stable","rgb-joint-stable","rgb-occlusion","rgb-joint-occlusion","rgb-split"].includes(kernelVariant))throw Error("Unknown apex LP26 kernel variant");
const sha=async s=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s))),v=>v.toString(16).padStart(2,"0")).join("");
async function linkVariant(source,{device,continuous,audit},variant){
  if(!continuous){
    const entry=prelinked[variant+":"+(source.startsWith("enable f16;")?"f16":"f32")];
    if(!entry||await sha(source)!==entry.sourceSHA256)throw Error("Apex prelinked host digest mismatch");
    const pending=variant===kernelVariant&&globalThis.__apexLP26Prelinked;
    const linked=await (pending||fetch("/assets/home-dashboard/"+entry.file).then(r=>{if(!r.ok)throw Error("LP26 shader HTTP "+r.status);return r.text()}));
    if(await sha(linked)!==entry.linkedSHA256)throw Error("Apex prelinked LP26 digest mismatch");
    audit.apexLP26={...release,backend:"prelinked-package-wgsl",kernelVariant:variant,qualifiedPackage:true,scope:"All signed-out apex glass routes",opaque:variant!=="general"};
    return linked;
  }
  // The standalone package helper is only requested for runtime linking;
  // normal apex startup continues to use the digest-verified prelinked shader.
  const [{air,appearance,clock,windows},portableHost]=await Promise.all([
    loadKernels(variant),import("./apex-lp26-portable-host.mjs")
  ]);
  const linked=specializeApexLink(linkThemesLP26(source,air,appearance,clock,true,true,variant!=="general",windows),variant,portableHost);
  audit.apexLP26={...release,backend:"linked-package-wgsl",kernelVariant:variant,qualifiedPackage:true,scope:"All signed-out apex glass routes",opaque:variant!=="general"};
  return linked;
}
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
 linkVariant,
 link(source,options){return linkVariant(source,options,kernelVariant);}
});
