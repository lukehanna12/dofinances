// DOM-to-optical geometry; no GPU resources, route scheduling or shader compilation.
import {nativePublicBlurRadius,observedBlurWord} from "./sidebar-glass-oracle.js";
import {TILE_FLOATS} from "./dashboard-interaction.js";
import {normalizeGlassCornerRadii,glassPaneNeedsLiveTransform,resolveGlassSurface,selectGlassSdfMode,surfaceContentFromElement} from "./dashboard-glass-model.js";
import {glassMaterialFromElement} from "./dashboard-glass-material.js";
// Canvas-local scene: cover image begins at the visible global-bar bottom.
export function sceneViewportHeight(viewportHeight,headerBottom){
  if(!Number.isFinite(viewportHeight)||viewportHeight<=0)
    throw new TypeError("Positive viewport height required");
  if(!Number.isFinite(headerBottom))
    throw new TypeError("Finite header bottom required");
  const top=Math.min(Math.max(0,headerBottom),viewportHeight-1);
  return {top,height:Math.max(1,viewportHeight-top)};
}
export function actualSceneViewport(){
  const bar=document.getElementById("global-menu");
  const scene=document.querySelector(".dashboard-home")?.getBoundingClientRect();
  const top=bar?.getBoundingClientRect().bottom ?? 44;
  // Dynamic mobile browser chrome can change the CSS dvh scene independently
  // of innerHeight. Match the actual DOM scene used by the wordmark and mask.
  return sceneViewportHeight(scene&&scene.height>0?scene.bottom:window.innerHeight,top);
}
export function projectHeadingScale(node,computed){
  if(node?.hasAttribute("data-studio-extra-clock")||node?.hasAttribute("data-studio-projects-clock")||node?.id==="dashboard-title"&&node.hasAttribute("data-mosaic-interaction")){
    if(node.dataset?.canvasAffine==="true")return Number(node.dataset.canvasBaseScale)||1;
    const transform=(computed||getComputedStyle(node)).transform;
    return transform==="none"?1:Math.abs(new DOMMatrixReadOnly(transform).a)||1;
  }
  return node?.dataset.publicProjectGlass==="title"?
    Math.max(.7,Math.min(1,Number.parseFloat((computed||getComputedStyle(node)).getPropertyValue("--project-heading-scale"))||1)):1;
}
export function makeLayoutData(tile,scale,sceneTop=0,geometry=null){
  // Shared public geometry: one resolver for squares, cards, capsules,
  // rectangles, circles and foreground content.
  const b=geometry?.rect||tile.getBoundingClientRect();
  const style=geometry?.style||getComputedStyle(tile);
  const live=tile.hasAttribute("data-home-cta-glass")||
    glassPaneNeedsLiveTransform(tile.dataset?.publicProjectGlass)||tile.hasAttribute("data-glass-dropdown")||projectHeadingScale(tile,style)<1||tile.id==="dashboard-title"||tile.hasAttribute("data-project-detail-clock")||tile.hasAttribute("data-studio-projects-clock")||tile.hasAttribute("data-studio-extra-clock");
  const mobileSquare=tile.hasAttribute("data-mosaic-mobile-geometry")?Number.parseFloat(tile.style.width):0;
  const layoutW=mobileSquare||Math.max(1,tile.offsetWidth),layoutH=mobileSquare||Math.max(1,tile.offsetHeight);
  const w=live?Math.max(1,b.width):layoutW;
  const h=live?Math.max(1,b.height):layoutH;
  const x=live?b.left:b.left+b.width*.5-w*.5;
  const y=(live?b.top:b.top+b.height*.5-h*.5)-sceneTop;
  // Isotropic min-axis radius scaling of an anisotropic CSS transform
  // is an explicit browser adapter, not an Oracle-proved native route.
  const s=live?Math.min(w/layoutW,h/layoutH):1;
  const corners=normalizeGlassCornerRadii([
    style.borderTopLeftRadius,style.borderTopRightRadius,
    style.borderBottomRightRadius,style.borderBottomLeftRadius
  ],layoutW,layoutH).map(v=>v*s);
  const surface=resolveGlassSurface({
    width:w,height:h,scale,radii:corners,
    content:surfaceContentFromElement(tile),material:glassMaterialFromElement(tile)
  });
  const delay=Number.parseFloat(style.getPropertyValue("--cta6-delay"))||0;
  const radius=nativePublicBlurRadius("clear",w,h);
  const blurWord=observedBlurWord(radius,1,.25);
  return [x*scale,y*scale,surface.width,surface.height,
    surface.radius,delay,blurWord,surface.renderMode,
    ...surface.cornerLanes,
    0,0,surface.width*.5,surface.height*.5,0,0,0,0];
}
// Mirrors the native AArch64 FCMP/FCCMP mode gate; the caller is responsible
// for supplying correctly normalized private lanes. CSS -> private producer
// remains unproved, and is never silently identified with this comparator.
export function selectModeForNormalizedCorners(lanes){
  if(!Array.isArray(lanes)||lanes.length!==4)
    throw new TypeError("Four native corner lanes required");
  return selectGlassSdfMode(lanes);
}
export function makeTileFloatData(elements,dpr,sceneTop=0){
  const out=new Float32Array(elements.length*TILE_FLOATS);
  elements.forEach((tile,i)=>out.set(makeLayoutData(tile,dpr,sceneTop),i*TILE_FLOATS));
  return out;
}
function geometry(width,height,imgWidth,imgHeight){
  const drawScale=Math.max(width/imgWidth,height/imgHeight);
  const drawn=[imgWidth*drawScale,imgHeight*drawScale];
  return [width/drawn[0],height/drawn[1]];
}
export function coverUVScale(width,height,imgWidth,imgHeight){
  return geometry(width,height,imgWidth,imgHeight);
}
