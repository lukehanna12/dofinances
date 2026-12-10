// The document, sidebar and GPU device belong to the Studio shell. Only
// the route-owned action group, controls and active optical variant change.
import assets from "./studio-surface-assets.js";
import {suspendStreamingMosaic} from "./home-dashboard/dashboard-mosaic-lifecycle.js";
let homeGroup=null,homeTiles=null,github=null,topbarEditor=null;
const css=new Map();
const url=href=>new URL(href,location.href).href;
function stylesheet(href){
 const key=url(href);
 let link=[...document.querySelectorAll('link[rel="stylesheet"]')].find(n=>n.href===key);
 if(link?.sheet)return Promise.resolve(link);
 if(css.has(key))return css.get(key);
 const pending=new Promise((resolve,reject)=>{
  link??=document.createElement("link");
  link.rel="stylesheet";link.href=href;link.media="not all";link.disabled=false;
  link.addEventListener("load",()=>resolve(link),{once:true});
  link.addEventListener("error",()=>reject(Error("Studio route stylesheet "+href)),{once:true});
  if(!link.isConnected)document.head.append(link);
 });
 css.set(key,pending);pending.catch(()=>css.delete(key));return pending;
}
function setStyles(hrefs,active){for(const href of hrefs){const key=url(href);for(const n of document.querySelectorAll('link[rel="stylesheet"]'))if(n.href===key){n.disabled=false;n.media=active?"all":"not all";}}}
function fragment(markup){const t=document.createElement("template");t.innerHTML=markup;return t.content;}
function group(markup){return fragment(markup).firstElementChild;}
export async function prepareStudioSurface(canvas){
 await Promise.all((canvas?assets.canvasCSS:assets.homeCSS).map(stylesheet));
 // Imports that auto-mount are intentionally deferred to the commit phase.
}
export async function changeStudioSurface(canvas){
 const body=document.body,root=document.getElementById("cta6-mosaic");
 const old=document.querySelector(".cta6-bottom-action");
 if(!old||!root)throw Error("Missing Studio shell");
 if(canvas){
  if(body.dataset.studioCanvas==="true")return;
  homeGroup=old;
  if(suspendStreamingMosaic(root))homeTiles=null;
  else {homeTiles=document.createDocumentFragment();homeTiles.append(...root.childNodes);}
  github=document.getElementById("studio-custom-github-position");github?.remove();
  topbarEditor=document.getElementById("studio-topbar-editor");topbarEditor?.remove();
  setStyles(assets.homeCSS,false);setStyles(assets.canvasCSS,true);
  body.dataset.studioCanvas="true";body.dataset.canvasStudy="specimen";
  old.replaceWith(group(assets.canvas));
  document.body.insertBefore(fragment(assets.drawer),document.getElementById("studio-preview-sidebar"));
  const lab=await import(assets.canvasJS);lab.mountCanvasLab();
 }else{
  if(body.dataset.studioCanvas!=="true")return;
  const lab=await import(assets.canvasJS);lab.unmountCanvasLab();
  delete body.dataset.studioCanvas;
  setStyles(assets.canvasCSS,false);setStyles(assets.homeCSS,true);
  old.replaceWith(homeGroup||group(assets.home));
  if(homeTiles){root.append(homeTiles);homeTiles=null;}
  else (await import("./home-dashboard/dashboard-mosaic.js")).mountDashboardMosaic(root);
  if(github)body.append(github);
  if(topbarEditor)document.getElementById("studio-preview-sidebar").append(topbarEditor);
  // Same versioned ESM URLs as direct Home; a revisited surface never adds a
  // second copy of its interaction runtime or global listeners.
  for(const href of assets.homeJS)await import(href);
 }
 dispatchEvent(new Event("dofinances:studio-surface-changed"));
}
