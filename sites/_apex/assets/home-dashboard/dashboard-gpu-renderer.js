/* WebGPU-owned backdrop and Oracle-constrained Liquid Glass preview.
 * 25F80/M2/G14G reference; all stages are replaceable proof interfaces.
 * No baked-in backdrop samples, DOM screenshot, CPU-side mipmap generator,
 * per-square Canvas2D or precomputed displacement PNG. The photo is uploaded
 * ONCE as a GPU source, composed into a viewport texture, and downsampled
 * into ACTUAL GPU mip levels. Every square reads the same texture pyramid.
 *
 * Re-rendering squares never re-uploads the scene or rebuilds mipmaps.
 * Scene invalidation is separate: resize/source change regenerates the
 * backdrop; pointer motion/animation updates only a tiny uniforms buffer.
 * Future freely moving tiles can update one GPU tile buffer (or vertex
 * shader motion formula) without changing the backdrop.
 *
 * Authored backdrop/foreground primitives are composed at their owner layer.
 * Arbitrary unregistered external HTML remains DOM UI, not captured pixels.
 * GAP R-MIP-KERNEL: authored 2x2 explicit reduction awaits native proof.
 * GAP Q: browser presentation/color/EDR not Apple's output pipeline.
 */
import "./dashboard-mosaic.js";
import {updateStreamingMosaic} from "./dashboard-mosaic-lifecycle.js";
import {createMosaicCoverageSlots,mosaicCoreContributes} from "./dashboard-mosaic-resources.js";
import {streamOpacity,streamFadeCount,streamFadeColumn,streamSideOpacity} from "./dashboard-mosaic-stream.js";
import {rendererProfile} from "./dashboard-renderer-profile.js";
import {rendererDesign} from "./dashboard-renderer-design.js";
const {liveMosaicShader,materialLanes,makeStudioScreenClock,routeScreenLanes,prepareRouteScreenShader}=rendererDesign;
import {createOpticsVariants} from "./dashboard-optics-variants.js";
import {createGlassPipelinePair} from "./dashboard-pipelines.js";
import {sceneViewportHeight,actualSceneViewport,projectHeadingScale,makeLayoutData,makeTileFloatData,selectModeForNormalizedCorners,coverUVScale} from "./dashboard-renderer-layout.js";
export {sceneViewportHeight,makeTileFloatData,selectModeForNormalizedCorners,coverUVScale} from "./dashboard-renderer-layout.js";
import {createHomeFrameGate} from "./dashboard-frame-scheduler.js";
import {createStorageWriter,createCaptureDependencies} from "./dashboard-frame-data.js";
import {nativePublicBlurRadius,observedBlurWord} from "./sidebar-glass-oracle.js";
import {createInteractionController,TILE_FLOATS} from "./dashboard-interaction.js";
import {createAuthGlassHoverController} from "./dashboard-auth-hover.js";
import {authBackdropOffsetCSS} from "./dashboard-scroll-optics.js";
import {
 surfaceContentFromElement,
 planGlassLayers,GLASS_INTERACTION,projectFiniteNativeClearGlass,glassEntrance,glassPaneIntersectsViewport}
 from "./dashboard-glass-model.js";
import {REGION_FLOATS,artworkCoverTransform,fixedArtworkUV,artworkCSSAlignment,createGlassArtworkAtlas} from "./dashboard-glass-artwork.js";
import {MATERIAL_FLOATS,glassMaterialFromElement,resolveRegularMaterial,regularMaterialLanes,validateGlassMaterial,resolveInactiveClearRegion}
 from "./dashboard-glass-material.js";
import {createTintControls,tintForTile,tintParameters,rgbFromHex,SHOWCASE_TINTS,SHOWCASE_OPACITIES} from "./dashboard-tint.js";
import {TRACK_SECONDS,phaseAtSeconds,trackPosition,trackSideOpacity} from "./dashboard-track.js";
import {publicIconSpatialAlpha,currentPublicLogoOvalRadius,currentHomeAperture} from "./dashboard-public-icon-fade.js";
import {resolveDropdownMaterial,dropdownMaterialLanes,dropdownRowBounds} from "./dashboard-glass-dropdown.js";
import {createGlassSourcePainter,sourceNodesForPane} from "./dashboard-glass-source-paint.js";
import {createCanvasControlSource} from "./dashboard-canvas-control-source.js";
import {studioLogoSampling,createStudioLogoEmission} from "./dashboard-studio-logo-emission.js";
import {createNativeForegroundOcclusion} from "./dashboard-glass-native-occlusion.js";
import {createVectorCoverageAtlas,preloadVectorCoverage} from "./dashboard-glass-vector-coverage.js";
import {closeUnderlayClip} from "./dashboard-glass-close-clip.js";
import {localGlassFixture,notifyGlassStartup,reportGlassUnavailable,readGlassSource} from "./dashboard-glass-startup.js";
import {createGlassSilhouetteAtlas,projectIconHazeProgress,GLASS_ICON_FLOATS} from "./dashboard-glass-silhouette.js";
import {continuousRequested,loadContinuousGlass,specializeContinuousGlass,preloadContinuousSources} from "./dashboard-glass-continuous.js";
import {CLOCK_TEXT_PROFILE,clockTextMaterialLanes,resolveClockTint,rasterClockText,rasterClockAlpha,clockInkWidth,measureClockInkRight} from "./dashboard-glass-text.js";
import {DISMISS_MS,clockEntryDismissElapsed,tileDismissProgress,tileDismissIconOpacity,tileDismissScale,tileDismissDrift,tileDismissBlur,streamDismissProgress,streamDismissDrift} from "./dashboard-public-dismiss.js";

// Layer zero is the live mosaic. Layer one samples its completed GPU
// composite. A layer never samples the texture it is writing.
const PUBLIC_HOME_GLASS_LAYERS=planGlassLayers([
 {id:"mosaic",layer:0,backdrop:"scene"},
 {id:"home-cta",layer:1,backdrop:"previous-layer"}
]);
const OFFSCREEN_CI=typeof location!=="undefined" &&
  new URLSearchParams(location.search).get("webgpu-offscreen-ci")==="1";
const root=document.getElementById("cta6-mosaic");
if(root)root.dataset.gpuStatus="module-loaded";
const canvas=document.createElement("canvas");
const authCanvas=document.createElement("canvas");
const authUsesCompositor=()=>document.body.dataset.authGlassMode==="compositor";
const authCanvasFixed=()=>document.body.dataset.authScrollMode==="fixed";
const routeOutlet=document.getElementById("public-route-content");
const routeMount=document.getElementById("public-route-stage");
// Projects uses the SAME fixed glass framebuffer as Sign in. The native
// scrollport remains real; its foreground is held in a sticky viewport and
// presented at the exact scroll offset of the submitted GPU frame.
let projectScrollSpacer=null,projectPresentedRoot=null,projectPresentedScroll=0;
const fixedProjectRoot=()=>authCanvasFixed()&&!authUsesCompositor()&&
  document.body.dataset.authGpuScene==="ready"?
    routeMount?.querySelector(".public-projects-root"):null;
function resetProjectScrollPresentation(){
  projectPresentedRoot?.style.removeProperty("--project-presented-scroll");
  projectPresentedRoot=null;projectPresentedScroll=0;
  routeOutlet?.removeAttribute("data-project-scroll-sync");
  projectScrollSpacer?.remove();projectScrollSpacer=null;
}
function syncProjectScrollPresentation(){
  const project=fixedProjectRoot();
  if(!project||!routeOutlet){
    if(projectPresentedRoot)resetProjectScrollPresentation();
    return;
  }
  if(projectPresentedRoot!==project){
    resetProjectScrollPresentation();
    projectPresentedRoot=project;
    projectScrollSpacer=document.createElement("div");
    projectScrollSpacer.className="project-scroll-spacer";
    projectScrollSpacer.setAttribute("aria-hidden","true");
    routeOutlet.append(projectScrollSpacer);
    projectScrollSpacer.style.height=Math.max(0,project.offsetHeight-routeOutlet.clientHeight)+"px";
    routeOutlet.dataset.projectScrollSync="true";
  }
  const extent=Math.max(0,project.offsetHeight-routeOutlet.clientHeight);
  const height=extent+"px";
  if(projectScrollSpacer.style.height!==height)projectScrollSpacer.style.height=height;
  const y=Math.min(extent,Math.max(0,routeOutlet.scrollTop));
  const offset=y+"px";
  const changed=project.style.getPropertyValue("--project-presented-scroll")!==offset;
  if(changed)project.style.setProperty("--project-presented-scroll",offset);
  projectPresentedScroll=y;
  if(changed)routeOutlet.dispatchEvent(new Event("project-scroll-presented"));
}
// Native (legacy rollback): the canvas scrolls with the document-sized card.
// Fixed (default): the very same WebGPU surface stays fixed to the
// wallpaper; only the live pane rectangles follow the native scroll. This
// prevents a compositor-scrolled stale photo. Pane geometry continues to
// update using native scrolling positions when each WebGPU frame is submitted.
const authOriginTop=()=>OFFSCREEN_CI?actualSceneViewport().top:authCanvasFixed()
  ? (authCanvas.isConnected?authCanvas.getBoundingClientRect().top:44)
  : (routeMount?.getBoundingClientRect().top ?? 44);
const homeActive=()=>!!root&&!root.closest(".dashboard-home")?.hidden;
// A user may navigate away while the AVIF decodes or WGSL compiles.
// Defer first layout measurement until Home is visible again, rather than
// interpreting zero-size hidden geometry as an unrecoverable GPU failure.
async function waitForVisibleHome(){
  if(homeActive())return;
  await new Promise(resolve=>{
    const check=()=>queueMicrotask(()=>{
      if(!homeActive())return;
      window.removeEventListener("hashchange",check);
      window.removeEventListener("popstate",check);
      resolve();
    });
    window.addEventListener("hashchange",check);
    window.addEventListener("popstate",check);
    check();
  });
}

const activeTiles=()=>root?[...root.querySelectorAll(
  ".cta6-tile--plain, .cta6-tile--icon")]:[];
// Login and Projects reuse the exact homepage WebGPU material.
// Up to 16 live cards, 8 header controls, one X, and five temporary
// dissolving rowmates share this EXACT WebGPU glass pipeline.
const AUTH_PANE_CAPACITY=32;
const HOME_CTA_SELECTOR=".cta6-bottom-action > [data-home-cta-glass]";
const touchCtaPaint=matchMedia("(hover:none) and (pointer:coarse)");
function syncHomeCtaPaint(){
  if(touchCtaPaint.matches)document.body.dataset.homeCtaPaint="gpu";
  else delete document.body.dataset.homeCtaPaint;
}
syncHomeCtaPaint();
touchCtaPaint.addEventListener?.("change",()=>{syncHomeCtaPaint();requestRender();});
// The Projects header and individually displaced project cards share the
// homepage squares' actual shader dismissal; login and original tiles stay intact.
const PROJECT_HEADER_DISMISS_ROLES=new Set([
  "back","title","search","search-field","search-cancel",
  "filter","filter-dropdown","github"
]);
function authPaneElements(){
  // Any future route in the persistent public shell may register a dropdown.
  // Existing Projects role selectors are retained for their layout/animation.
  const dropdowns=[...(routeMount?.querySelectorAll("[data-glass-dropdown]")??[])];
  const texts=[...(routeMount?.querySelectorAll("[data-glass-text]")??[])].filter(n=>!n.hidden).slice(0,1);
  const card=document.querySelector(".auth3-root [data-auth-glass-card]");
  if(card)return [card,...card.querySelectorAll(
    '[data-auth-glass-input],[data-auth-glass-submit],[data-auth-glass-provider]'
  ),...texts,...dropdowns].slice(0,AUTH_PANE_CAPACITY);
  const projects=document.querySelector(".public-projects-root");
  if(!projects){
    if(texts.length||dropdowns.length)return [...texts,...dropdowns].slice(0,AUTH_PANE_CAPACITY);
    if(document.body.dataset.studioCanvas==="true")return [...document.querySelectorAll("[data-canvas-specimen],[data-studio-sidebar-toggle]")];
    const ctas=[...document.querySelectorAll(HOME_CTA_SELECTOR)].filter(n=>!rendererDesign.enabled||getComputedStyle(n).display!=="none").slice(0,3);
    const brand=document.querySelector(".cta6-center > #dashboard-title[data-glass-text]");
    // Preserve the Home glyphs through dismissal and its reverse.
    if(brand&&homeActive()&&routeOutlet?.hidden&&!document.body.dataset.directLogin){
      ctas.push(brand);
      const action=document.querySelector(".cta6-bottom-action > [data-studio-projects-clock]");
      if(action)ctas.push(action);
      if(rendererDesign.mosaic(document.body)&&document.body.dataset.studioCanvas!=="true"&&document.body.dataset.homeLayout==="corner")ctas.push(...document.querySelectorAll("[data-studio-extra-clock]"));
    }
    const studioNav=document.querySelector("[data-studio-sidebar-toggle]");
    if(studioNav)ctas.push(studioNav);
    return ctas;
  }
  const all=[...new Set([...projects.querySelectorAll("[data-public-project-glass]"),...texts,...dropdowns])];
  // The dropdown overlays the cards in the route-owned DOM stack; draw its
  // very same glass pane LAST so the GPU material obeys that stacking order.
  const top=all.filter(node=>
    ["filter-dropdown","expand-close"].includes(node.dataset.publicProjectGlass)||node.hasAttribute("data-glass-dropdown")||node.hasAttribute("data-project-detail-back"));
  // The route's CSS z-order cannot reorder instances inside one WebGPU
  // draw call. Disappearing old-row silhouettes must be composited BEHIND
  // the widening selected pane, or their glass looks like it reappears
  // above that pane while the real DOM is already behind it.
  const ghosts=all.filter(node=>
    node.classList.contains("project-showcase-dissolve-ghost"));
  const expanded=all.filter(node=>node.classList.contains("is-expanded"));
  const contracting=all.filter(node=>node.classList.contains("is-contracting"));
  const base=all.filter(node=>
    !["filter-dropdown","expand-close"].includes(node.dataset.publicProjectGlass)&&!node.hasAttribute("data-glass-dropdown")&&
    !node.hasAttribute("data-project-detail-back")&&
    !node.classList.contains("project-showcase-dissolve-ghost")&&
    !node.classList.contains("is-expanded")&&!node.classList.contains("is-contracting"));
  // Detail clock overlays the hero, but precedes its independently layered back chip.
  const detailClocks=base.filter(n=>n.hasAttribute("data-project-detail-clock"));
  return [...ghosts,...base.filter(n=>!detailClocks.includes(n)),...contracting,...expanded,...detailClocks,...top].slice(0,AUTH_PANE_CAPACITY);
}
const authGlassScheme=()=>document.documentElement.dataset.dofTheme==="light"?
  "light":"dark";
// Negative route markers select only route-owned material variants.
// -2 is the untinted card; -7 is the separate untinted back chip,
// -4 primary, -5 social sign-in and -6 text input. Squares are unchanged.
function authPaneMaterialTag(node){
  if(node.hasAttribute("data-home-cta-glass"))return -9;
  if(node.hasAttribute("data-glass-text"))return -8;
  if(node.classList.contains("auth3-back-link")||
     node.dataset.publicProjectGlass==="back"||
     node.dataset.publicProjectGlass==="expand-close")return -7;
  if(node.hasAttribute("data-auth-glass-submit"))return -4;
  if(node.hasAttribute("data-auth-glass-input"))return -6;
  if(node.hasAttribute("data-auth-glass-provider")&&
     !node.classList.contains("auth3-back-link"))return -5;
  return -2;
}
function authPaneTint(node,scheme){
  if(node.hasAttribute("data-glass-text")||rendererProfile.canvasWindowSurface?.(node))return resolveClockTint(node.dataset.clockTint);
  if(node.hasAttribute("data-glass-dropdown"))return tintParameters("none",undefined,scheme);
  if(node.hasAttribute("data-home-cta-glass")){
    // The same computed CSS transition value drives tint and scale timing.
    const raw=Number.parseFloat(getComputedStyle(node).getPropertyValue("--home-cta-tint"));
    const t=Number.isFinite(raw)?Math.max(0,Math.min(1,raw)):0;
    return tintParameters("#061b10",t*.95,scheme);
  }
  if(node.hasAttribute("data-public-project-glass")||
     node.hasAttribute("data-auth-glass-card")||
     node.classList.contains("auth3-back-link"))
    return tintParameters("none",undefined,scheme);
  // Original neutral form palette, never added blue/saturated hues:
  // white primary + dark controls in dark; black primary + light in light.
  const primary=node.hasAttribute("data-auth-glass-submit");
  const name=primary?(scheme==="dark"?"white":"black"):
    (scheme==="dark"?"black":"white");
  return tintParameters(name,.99,scheme);
}
const audit={
  path:"webgpu",status:"initializing",oracleTarget:"25F80/M2/G14G",
  scene:"GPU-owned centered photograph + 12% authored veil",
  sceneCapture:"Owned wallpaper + registered authored glyph/vector/image sources. No DOM/screen capture.",
  backend:"WebGPU",presentation:OFFSCREEN_CI?"offscreen-ci":"GPUCanvasContext",mipKernel:"explicit 2x2 RGBA16Float compute reduction",
  mipSampling:"WGSL manual bilinear + trilinear textureLoad",
  oracleMath:"AIR mode4/mode5 SDF, half-boundary refraction, distribution and LOD; finite scope",
  mipCount:0,sceneBuilds:0,frameCount:0,tiles:0,errors:[],
  authScrollPresentation:authCanvasFixed()?"fixed-viewport":"native-content"
};
Object.defineProperty(window,"__dashboardWebGPU",{
  configurable:true,get:()=>Object.freeze({...audit,errors:[...audit.errors]})
});
// Start the entrance only after the first GPU frame has actually completed.
let introStart=null;
const introActive=()=>introStart!==null&&!reducedMotion.matches&&performance.now()-introStart<900;
const pointer={x:-1e6,y:-1e6,enabled:0};
let stopped=false,raf=0,engine=null,scenePending=false;
let pointerPressFramePending=false;
const interaction=createInteractionController();
// Auth-only nested hover; all homepage square lanes remain owned by interaction.
const authHover=createAuthGlassHoverController(AUTH_PANE_CAPACITY);
const tint=createTintControls(requestRender);
const reducedMotion=typeof window.matchMedia==="function"
  ? window.matchMedia("(prefers-reduced-motion: reduce)")
  : {matches:false};
let activePointerId=null,lastFrameTime=performance.now(),lastAuthFrameTime=lastFrameTime;
let trackSeconds=0,trackRunning=false,lastMotionSubmission=0;
let dismissStart=document.body.dataset.publicRoute==="leaving"||root?.hasAttribute("data-mosaic-streaming")&&document.body.dataset.studioDetailRoute
  ? performance.now()-DISMISS_MS : null;
let restoreStart=null;
// The initial logo entrance is independent of the mosaic's normal entry.
// Route transitions take ownership permanently once navigation begins.
let brandEntryCancelled=dismissStart!==null,brandDismissOffset=0;
// Independent of tile visibility: resume the track clock immediately when
// the route-owned sign-in card begins its reversed exit.
let trackResumeRequested=false;
const TRACK_FRAME_INTERVAL=1000/30;
// Elastic overscroll can continue after the last scrollTop event. Keep
// sampling the actual on-screen glass position through its decay.
let authScrollRefreshUntil=0;
const AUTH_ELASTIC_SETTLE_MS=900;
// A single event starts the transition even while first GPU initialization
// is pending; the CSS-only fallback remains available if GPU never starts.
window.addEventListener("dofinances:home-dismiss",event=>{
  if(dismissStart!==null&&restoreStart===null)return;
  const now=performance.now();
  brandDismissOffset=brandEntryCancelled?0:clockEntryDismissElapsed(introStart===null?null:now-introStart,reducedMotion.matches);
  brandEntryCancelled=true;
  dismissStart=now-(event.detail?.durationMs===0?DISMISS_MS:0);
  restoreStart=null;trackResumeRequested=false;trackRunning=false;
  requestRender();
});
window.addEventListener("dofinances:home-track-resume",()=>{
  // Sent by the shared router before the sign-in card's shortened exit Motion.
  // A pointer event must never be necessary to restart the RAF scheduler.
  trackResumeRequested=true;
  trackRunning=!reducedMotion.matches;
  lastFrameTime=performance.now();
  lastMotionSubmission=0;
  requestRender();
});
window.addEventListener("dofinances:home-restore",event=>{
  if(dismissStart===null&&restoreStart===null)return;
  dismissStart=null;
  brandEntryCancelled=true;brandDismissOffset=0;
  restoreStart=performance.now()-(event.detail?.durationMs===0?DISMISS_MS:0);
  trackResumeRequested=true;
  trackRunning=!reducedMotion.matches;
  lastFrameTime=performance.now();
  lastMotionSubmission=0;
  requestRender();
});
// The explicit offscreen source-proof harness can isolate the real worker
// from SwiftShader's expensive compositor while auditing elapsed-time decay.
// Never pause a visible canvas or change normal rendering/sampling behavior.
let opticalAuditPaused=false;
// Keep one submitted Home frame in flight. Coalesce obsolete resize and
// animation invalidations rather than queuing full-size optical attachments
// faster than the GPU can consume them. Route-owned scrolling is unchanged.
const homeFrameGate=createHomeFrameGate(requestRender);
// Intro/dismiss/restore also submit full Home frames while the route is
// hidden. Do not allow those transient states to bypass GPU backpressure.
// Route-owned scroll/paint remains on its independent original path.
const studioDetailActive=()=>Boolean(document.body.dataset.studioPreview)&&["themes","project-template"].includes(window.__dofPublicRouter?.state);
const routeOpticsActive=()=>["login","projects"].includes(window.__dofPublicRouter?.state)||rendererProfile.routeActive(window.__dofPublicRouter?.state);
const routeOpticsTransition=()=>window.__dofPublicRouter?.state==="exiting"||routeOpticsActive();
const gateHomeFrame=()=>!opticalAuditPaused&&(routeOutlet?.hidden||studioDetailActive());
function submitGatedFrame(){
 audit.homeGpuFramesInFlight=1;
 const detail=studioDetailActive(),submittedAt=performance.now();
 if(detail)audit.studioRouteGpuFramesInFlight=1;
 homeFrameGate.submit(engine.device.queue.onSubmittedWorkDone().then(()=>{
  audit.homeGpuFramesInFlight=0;
  audit.homeGpuCompletionMs=performance.now()-submittedAt;
  if(detail){audit.studioRouteGpuFramesInFlight=0;audit.studioRouteGpuCompletionMs=audit.homeGpuCompletionMs;}
 }),fallback);
}
function requestRender(){
  // The initial frame owns its queue fence and validation/readback scopes.
  // Artwork uploads and route animation can invalidate during that await.
  // Do not enqueue more full frames before startup completes, particularly
  // at mobile DPR on a software GPU. initialize() requests a fresh frame
  // after the actual initial submission, validation and readback succeed.
  if(audit.status!=="ready"||opticalAuditPaused||document.body.dataset.studioSurfaceSwitching!==undefined||!homeActive()||!engine||stopped||raf)return;
  raf=requestAnimationFrame(()=>{
    raf=0;
    if(document.body.dataset.studioSurfaceSwitching!==undefined)return;
    try{if(!engine.ensureOptics())return;}catch(error){void fallback(error);return;}
    const resizing=audit.resizePending===true;
    if(studioDetailActive())trackRunning=false;
    const gated=gateHomeFrame();
    if(gated&&homeFrameGate.defer()){
      audit.homeGpuCoalescedFrames=(audit.homeGpuCoalescedFrames||0)+1;
      return;
    }
    if(!resizing&&trackRunning&&!pointerPressFramePending&&
       performance.now()-lastMotionSubmission<TRACK_FRAME_INTERVAL&&
       performance.now()>=authScrollRefreshUntil){
      // Maintain the original 30fps square track clock, while allowing the
      // exiting sign-in glass to follow Motion between those heavy full-scene
      // submissions. This pass never draws/advances a square.
      if(routeOpticsTransition()&&(!OFFSCREEN_CI||!rendererProfile.enabled)&&
         document.body.dataset.authGpuScene==="ready"){
        try{engine.renderAuthOnly()}catch(error){void fallback(error);return;}
      }
      requestRender();return;
    }
    // A CTA pointer-down/up deserves the next available RAF even when
    // the moving-square scene is throttled to 30fps. This prioritizes
    // only discrete press edges, not every mousemove or full animation.
    pointerPressFramePending=false;
    lastMotionSubmission=performance.now();
    let animating=false;
    try{
      // The native backdrop remains synchronized independently of GPU
      // scroll frames; render only the original local optical response.
      // Resize is a full-resolution, pre-paint submission, not a second
      // independent render loop. A same-size notification can be a no-op.
      const resized=resizing?engine.flushResize():null;
      if(resized!==null){
        animating=resized;
      }else if(routeOpticsActive()&&(!OFFSCREEN_CI||!rendererProfile.enabled)&&
         document.body.dataset.authGpuScene==="ready"&&
         (authUsesCompositor()||fixedProjectRoot()||performance.now()<authScrollRefreshUntil)){
        animating=engine.renderAuthOnly();
      }else{
        animating=engine.render();
      }
    }catch(e){void fallback(e);return;}
    if(gated&&!stopped)submitGatedFrame();
    if(!stopped&&(animating||trackRunning||
      (!authUsesCompositor()&&performance.now()<authScrollRefreshUntil)||
      (dismissStart!==null&&performance.now()-dismissStart<DISMISS_MS+90)||
      (restoreStart!==null&&performance.now()-restoreStart<DISMISS_MS+90)||
      introActive()))
      requestRender();
  });
}
async function fallback(reason){
  if(stopped)return;
  stopped=true;
  if(raf)cancelAnimationFrame(raf);
  trackRunning=false;
  if(root)for(const tile of root.querySelectorAll(".cta6-tile--plain,.cta6-tile--icon")){
    tile.style.transform="";tile.style.opacity="";
  }
  audit.status="fallback";
  audit.resizePending=false;
  audit.errors.push(String(reason));
  if(root){
    root.dataset.gpuStatus="fallback";
    root.dataset.gpuError=String(reason).slice(0,700);
  }
  document.body.dataset.gpuScene="fallback";
  document.body.dataset.authGpuScene="fallback";
  resetProjectScrollPresentation();
  authCanvas.remove();
  canvas.remove();
  document.getElementById("studio-sidebar-glass")?.remove();
  document.querySelector("[data-studio-sidebar-toggle]")?.removeAttribute("data-studio-glass-ready");
  try{engine?.dispose()}catch{}
  // Production never presents the historical approximation as Liquid Glass.
  if(!localGlassFixture()){audit.status="unavailable";reportGlassUnavailable(reason);return;}
  // Local non-GPU layout fixtures still exercise the DOM independently.
  try{await import("./dashboard-optics.js")}catch(error){
    audit.errors.push("SVG fallback: "+String(error));
  }finally{if(root)root.dataset.glassStartup="fallback";notifyGlassStartup();}
}
function compileCheck(module,label){
  return module.getCompilationInfo().then(info=>{
    const problems=info.messages.filter(x=>x.type==="error");
    if(problems.length)throw new Error(label+" WGSL: "+
       problems.map(x=>x.lineNum+":"+x.linePos+" "+x.message).join("; "));
  });
}
function rgba16Texture(device,width,height){
  return device.createTexture({
    label:"One GPU-owned scene with real RGBA16F mip levels",
    size:[width,height,1],
    mipLevelCount:Math.floor(Math.log2(Math.max(width,height)))+1,
    format:"rgba16float",
    usage:GPUTextureUsage.TEXTURE_BINDING|
          GPUTextureUsage.RENDER_ATTACHMENT|
          GPUTextureUsage.STORAGE_BINDING|GPUTextureUsage.COPY_SRC
  });
}

async function initialize(){
  if(!root)return;
  if(root)root.dataset.gpuPhase="request-adapter";
  if(!globalThis.isSecureContext&&!localGlassFixture())throw new Error("WebGPU requires HTTPS");
  if(!navigator.gpu)throw new Error("WebGPU API not available");
  const base="/assets/home-dashboard/";
  const bootStarted=performance.now();
  const mark=(phase)=>{root.dataset.gpuPhase=phase;(audit.startupTimings??={})[phase]=Math.round(performance.now()-bootStarted);};
  // Fetch continuous vector data alongside adapter negotiation and AVIF decode.
  // A rejected optional source is observed immediately; selection handles it.
  const vectorSources=preloadContinuousSources(base);
  vectorSources.catch(()=>{});
  const url="/assets/home-dashboard/dashboard-cloud-veiled-colorful-fields.avif";
  // Start independent cold-cache I/O and decoding before requesting the GPU.
  const img=new Image();
  img.decoding="async";
  const ready=new Promise((resolve,reject)=>{
    img.onload=resolve;
    img.onerror=()=>reject(new Error("Backdrop image load failed"));
  });
  img.src=url;
  const sourcesReady=Promise.all([
    "dashboard-gpu-scene.wgsl",
    "dashboard-gpu-mipmap.wgsl",
    rendererDesign.mosaic(document.body)?"studio-mosaic-glass.wgsl":"dashboard-gpu-glass.wgsl"
  ].map(name=>readGlassSource(base+name)));
  // Decode canonical SVGs before entry, so a late icon cannot pop in.
  const iconImages=[...root.querySelectorAll("img.cta6-icon")];
  const iconsReady=Promise.allSettled(iconImages.map(icon=>icon.decode()));
  const coverageReady=preloadVectorCoverage(iconImages);
  const startupDevice=globalThis.__dofGlassStartupDevice;
  delete globalThis.__dofGlassStartupDevice;
  const deviceReady=startupDevice||(async()=>{
    const adapter=await navigator.gpu.requestAdapter({powerPreference:"high-performance"});
    if(!adapter)throw new Error("No WebGPU adapter available");
    root.dataset.gpuPhase="request-device";
    const nativeF16=adapter.features.has("shader-f16");
    const device=await adapter.requestDevice({requiredFeatures:nativeF16?["shader-f16"]:[]});
    return {device,nativeF16};
  })();
  const [{device,nativeF16},,sources]=await Promise.all([deviceReady,ready,sourcesReady]);
  audit.nativeHalfConversion=nativeF16?"shader-f16 at selected AIR half arithmetic/conversion sites":
    "f32 fallback; native LPH half conversion not matched";
  mark("device-ready");
  const context=OFFSCREEN_CI?null:canvas.getContext("webgpu");
  const authContext=OFFSCREEN_CI?null:authCanvas.getContext("webgpu");
  if(!OFFSCREEN_CI&&!context)throw new Error("No GPUCanvasContext");
  if(!OFFSCREEN_CI&&!authContext)throw new Error("No sign-in GPUCanvasContext");
  const format=navigator.gpu.getPreferredCanvasFormat();
  if(context)context.configure({device,format,alphaMode:"opaque"});
  if(authContext)authContext.configure({device,format,alphaMode:"premultiplied",usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.COPY_DST});
  const studioNavButton=rendererDesign.mosaic(document.body)?document.querySelector("[data-studio-sidebar-toggle]"):null;
  let studioNavCanvas=null,studioNavContext=null,studioNavOffscreen=null;
  if(studioNavButton&&!OFFSCREEN_CI){
    studioNavCanvas=document.createElement("canvas");studioNavCanvas.id="studio-sidebar-glass";
    studioNavCanvas.setAttribute("aria-hidden","true");studioNavCanvas.hidden=true;
    studioNavContext=studioNavCanvas.getContext("webgpu");
    if(studioNavContext){
      studioNavContext.configure({device,format,alphaMode:"premultiplied"});
      document.body.insertBefore(studioNavCanvas,studioNavButton);
    }
  }
  canvas.id="dashboard-webgpu-scene";
  canvas.setAttribute("aria-hidden","true");
  document.body.insertBefore(canvas,document.getElementById("workspace-shell"));
  // The same shader renders auth panes on a transparent upper surface.
  // The opaque wallpaper canvas is BELOW #workspace-shell; without this
  // overlay, DOM compositing can hide every otherwise valid auth GPU pane.
  authCanvas.id="dashboard-auth-glass-scene";
  authCanvas.setAttribute("aria-hidden","true");
  routeOutlet?.insertBefore(authCanvas,routeMount||routeOutlet.firstChild);
  const photoWidth=img.naturalWidth,photoHeight=img.naturalHeight;
  if(!photoWidth||!photoHeight)throw new Error("Empty decoded backdrop");
  // The untouched Colosseum original is decoded at its intrinsic size.
  // AVIF source: cloud-veiled-colorful-fields.avif, 2400×1600,
  // SHA-256 80006c73c633b57a9a2e63d17df9bbf35e8c86bc6d23491a12600eb8911842f2. No image scaling occurs before GPU upload.
  if(photoWidth!==2400||photoHeight!==1600)
    throw new Error("Unexpected source image dimensions: "+photoWidth+"x"+photoHeight);
  audit.sourceImage=url;
  audit.sourcePixels=[photoWidth,photoHeight];
  const photo=device.createTexture({
    size:[photoWidth,photoHeight,1],format:"rgba8unorm",
    usage:GPUTextureUsage.TEXTURE_BINDING|
          GPUTextureUsage.COPY_DST|GPUTextureUsage.RENDER_ATTACHMENT
  });
  mark("upload-scene-image");
  try{
    // Preferred path: browser decodes original AVIF directly into GPU pixels.
    device.queue.copyExternalImageToTexture({source:img},
      {texture:photo},[photoWidth,photoHeight]);
    audit.sourceUpload="direct-image";
  }catch(directError){
    let bitmap=null,bitmapError=null;
    try{
      bitmap=await createImageBitmap(img);
      device.queue.copyExternalImageToTexture({source:bitmap},
        {texture:photo},[photoWidth,photoHeight]);
      audit.sourceUpload="image-bitmap";
    }catch(error){
      bitmapError=error;
    }finally{
      bitmap?.close();
    }
    if(bitmapError){
      // Some Chrome/SwiftShader combinations decode AVIF correctly but
      // reject BOTH external-image GPU imports. Decode the same original
      // pixels, at exactly native dimensions, into a temporary 2D surface
      // and upload uncompressed RGBA8 pixels with correctly padded rows.
      // This is NOT a screenshot of the DOM or a resized/re-encoded image.
      // The AVIF source is still served unchanged, with its full 2400x1600
      // raster preserved; GPU source texture was RGBA8 in either path.
      const staging=document.createElement("canvas");
      staging.width=photoWidth;staging.height=photoHeight;
      const ctx=staging.getContext("2d",{willReadFrequently:true});
      if(!ctx)throw new Error("AVIF GPU import unavailable and 2D staging unsupported: "+
        String(directError)+" / "+String(bitmapError));
      ctx.drawImage(img,0,0,photoWidth,photoHeight);
      const rgba=ctx.getImageData(0,0,photoWidth,photoHeight).data;
      const rowBytes=photoWidth*4;
      const bytesPerRow=Math.ceil(rowBytes/256)*256;
      const pixels=bytesPerRow===rowBytes?rgba:new Uint8Array(bytesPerRow*photoHeight);
      if(bytesPerRow!==rowBytes){
        for(let row=0;row<photoHeight;row++)
          pixels.set(rgba.subarray(row*rowBytes,(row+1)*rowBytes),row*bytesPerRow);
      }
      device.queue.writeTexture({texture:photo},pixels,
        {bytesPerRow,rowsPerImage:photoHeight},
        [photoWidth,photoHeight,1]);
      audit.sourceUpload="native-size-rgba8-staging";
      staging.width=0;staging.height=0;
    }
  }

  // A failed optional vector asset or candidate pipeline must not force a
  // visitor onto a less faithful CSS renderer. The original WebGPU program
  // is still available on the very same device, before any scene is shown.
  const wantsLinkedOptics=()=>rendererProfile.requiresLinkedOptics(document.body,location.pathname,window.__dofPublicRouter?.state);
  let baseGlassSource="",initialOpticsLinked=false;
  async function createPublicPipelines(candidate){
  mark("compile-wgsl");
  const shaderText=rendererDesign.enabled?(rendererDesign.mosaic(document.body)?liveMosaicShader(sources[2]):prepareRouteScreenShader(sources[2])):sources[2];
  baseGlassSource=(nativeF16?"enable f16;\n":"")+(candidate?specializeContinuousGlass(shaderText,candidate.code):shaderText).replaceAll(
    "__ORACLE_HALF_BODY__",
    nativeF16?"return vec3<f32>(vec3<f16>(v));":"return v;");
  initialOpticsLinked=wantsLinkedOptics();
  const glassSource=initialOpticsLinked?await rendererProfile.link(baseGlassSource,{device,continuous:!!candidate,audit}):baseGlassSource;
  if(glassSource.includes("__ORACLE_HALF_BODY__"))
    throw Error("Native half-conversion shader specialization did not apply");
  const modules=[sources[0],sources[1],glassSource].map((code,i)=>device.createShaderModule({
    label:["background","explicit mip reduction","oracle glass"][i],code
  }));
  const compilation=Promise.all(modules.map((x,i)=>compileCheck(x,["scene","mips","glass"][i])));
  compilation.catch(()=>{});
  device.pushErrorScope("validation");
  let result;try{
  const backdropPipeline=device.createRenderPipelineAsync({
    label:"GPU-owned scene -> mip0",
    layout:"auto",
    vertex:{module:modules[0],entryPoint:"vsScene"},
    fragment:{module:modules[0],entryPoint:"fsScene",
      targets:[{format:"rgba16float"}]},
    primitive:{topology:"triangle-list"}
  });
  const mipPipeline=device.createComputePipelineAsync({
    label:"Explicit 2x2 real GPU mip level",
    layout:"auto",compute:{module:modules[1],entryPoint:"mip2x2"}
  });
  // Detail textures preserve original aspect and available display detail;
  // use the same deterministic 2x2 kernel in compact RGBA8 storage.
  const detailMipModule=device.createShaderModule({label:"Artwork detail mip reduction",
    code:sources[1].replace("rgba16float,write","rgba8unorm,write")});
  const detailCompilation=compileCheck(detailMipModule,"artwork detail mips");
  detailCompilation.catch(()=>{});
  const detailMipPipeline=device.createComputePipelineAsync({layout:"auto",
    compute:{module:detailMipModule,entryPoint:"mip2x2"}});
  const copyPipeline=device.createRenderPipelineAsync({
    label:"Mip0 scene -> display canvas",
    layout:"auto",
    vertex:{module:modules[2],entryPoint:"vsCopy"},
    fragment:{module:modules[2],entryPoint:"fsCopy",
      targets:[{format}]},primitive:{topology:"triangle-list"}
  });
  // Same shader and blend law for on-screen squares and their live,
  // GPU-only backdrop surface. No separate color/glass implementation.
  const {glassPipeline,compositeGlassPipeline,glassBlend}=createGlassPipelinePair(device,modules[2],format);
  const compositeBackdropPipeline=device.createRenderPipelineAsync({
    label:"Static backdrop -> live Home glass underlay",
    layout:"auto",
    vertex:{module:modules[2],entryPoint:"vsCopy"},
    fragment:{module:modules[2],entryPoint:"fsCopy",
      targets:[{format:"rgba16float"}]},
    primitive:{topology:"triangle-list"}
  });
  const projectRegionCapturePipeline=device.createRenderPipelineAsync({
    label:"Raw project artwork -> half-resolution Clear backdrop (no glass)",
    layout:"auto",vertex:{module:modules[2],entryPoint:"vsProjectRegionCapture"},
    fragment:{module:modules[2],entryPoint:"fsProjectRegionCapture",
      targets:[{format:"rgba16float",blend:glassBlend}]},
    primitive:{topology:"triangle-list"}
  });
  mark("validate-pipelines");
  const pending={backdropPipeline,mipPipeline,detailMipPipeline,copyPipeline,glassPipeline,compositeBackdropPipeline,compositeGlassPipeline,projectRegionCapturePipeline};
  const [resolved]=await Promise.all([Promise.all(Object.values(pending)),compilation,detailCompilation]);
  result=Object.fromEntries(Object.keys(pending).map((key,i)=>[key,resolved[i]]));
  }finally{
   const pipelineError=await device.popErrorScope();
   if(pipelineError)throw Error("GPU pipeline validation: "+pipelineError.message);
  }
  return result;
  }
  let continuous=null,pipelines;
  const requested=continuousRequested(location.search,nativeF16,device.limits,innerWidth,innerHeight);
  if(requested){
    try{continuous=await loadContinuousGlass(device,base,vectorSources,name=>{
      if(name==="See Projects"){if(studioClock)studioClock.key="";}
      else{glyphMaskKey="";glyphMaskGeometryKey="";}
      requestRender();
    });pipelines=await createPublicPipelines(continuous);}
    catch(error){
      continuous?.dispose();continuous=null;
      audit.continuousStartupFallback=String(error);
      console.warn("Continuous glass startup compatibility fallback:",error);
    }
  }
  if(!pipelines)pipelines=await createPublicPipelines(null);
  audit.glassRenderer=continuous?"continuous-candidate":"baseline";
  if(continuous)audit.continuousVectors={curveCount:continuous.curveCount,bytes:continuous.bytes};
  const {backdropPipeline,mipPipeline,detailMipPipeline,copyPipeline,compositeBackdropPipeline,projectRegionCapturePipeline}=pipelines;
  let {glassPipeline,compositeGlassPipeline}=pipelines;
  const optics=createOpticsVariants({initial:initialOpticsLinked,initialPair:{glassPipeline,compositeGlassPipeline},desired:wantsLinkedOptics,
    build:async linked=>{
      const source=linked?await rendererProfile.link(baseGlassSource,{device,continuous:!!continuous,audit}):baseGlassSource;
      const module=device.createShaderModule({label:linked?"Studio LP26 optics":"Original Home optics",code:source});
      const pair=createGlassPipelinePair(device,module,format);
      const [g,c]=await Promise.all([pair.glassPipeline,pair.compositeGlassPipeline,compileCheck(module,"route optics")]);
      return {glassPipeline:g,compositeGlassPipeline:c};
    },activate:(pair,linked)=>{glassPipeline=pair.glassPipeline;compositeGlassPipeline=pair.compositeGlassPipeline;retainedRouteSnapshot=null;rebindGlassGroups();audit.activeOptics=linked?"lp26":"home";},wake:requestRender,fail:fallback});
  audit.activeOptics=initialOpticsLinked?"lp26":"home";
  const routeClearModule=device.createShaderModule({label:"Exact transparent retained-route clear",code:
    "@vertex fn vs(@builtin(vertex_index) i:u32)->@builtin(position) vec4<f32>{let uv=vec2<f32>(f32((i<<1u)&2u),f32(i&2u));return vec4<f32>(uv.x*2.0-1.0,1.0-2.0*uv.y,0.0,1.0);}@fragment fn fs()->@location(0) vec4<f32>{return vec4<f32>(0.0);}"});
  const routeClearPipeline=await device.createRenderPipelineAsync({label:"Transparent retained-route clear",layout:"auto",
    vertex:{module:routeClearModule,entryPoint:"vs"},fragment:{module:routeClearModule,entryPoint:"fs",targets:[{format}]},
    primitive:{topology:"triangle-list"}});
  const sampler=device.createSampler({
    magFilter:"linear",minFilter:"linear",mipmapFilter:"nearest",
    addressModeU:"clamp-to-edge",addressModeV:"clamp-to-edge"
  });
  const globalsBuffer=device.createBuffer({
    size:continuous?112:96,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST
  });
  const studioNavGlobals=(studioNavContext||OFFSCREEN_CI&&studioNavButton)?device.createBuffer({size:continuous?112:96,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST}):null;
  // The landing top bar is an authored flat color, not wallpaper. A uniform
  // one-texel texture is exact at every mip and avoids any DOM capture.
  const studioNavTopbar=studioNavGlobals?device.createTexture({size:[1,1],format:"rgba8unorm",usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST}):null;
  const studioNavTopbarView=studioNavTopbar?.createView();
  let studioNavGroup=null,studioNavBarGroup=null,studioNavColor="";
  // Optional Studio-only auxiliary pass; apex profiles do not implement it.
  let templateTopbar=null,templateTopbarEntries=null,templateTopbarActive=false;
  const authGlobalsBuffer=device.createBuffer({
    size:continuous?112:96,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST
  });
  const sourcePainter=createGlassSourcePainter(device,format);
  function canvasSourceError(error){
    if(document.body.dataset.canvasTarget!=="control")return;
    const body=document.body,message=String(error.message??error);
    delete body.__studioCanvasBackdropReceipt;delete body.__studioCanvasBackdropPixels;
    if(body.__studioCanvasBackdropError===message)return;
    body.__studioCanvasBackdropError=message;window.dispatchEvent(new Event("dofinances:canvas-backdrop-committed"));
  }
  const canvasControlSource=createCanvasControlSource(device,img,()=>{scenePending=true;requestRender();},canvasSourceError);let canvasOriginal=null;
  let studioEmission=document.body.dataset.studioCanvas!=="true"&&studioLogoSampling(document.body)?await createStudioLogoEmission(device,format):null;
  async function switchStudioSurface(){
    if(stopped)return;
    if(raf)cancelAnimationFrame(raf);raf=0;
    await device.queue.onSubmittedWorkDone();
    if(document.body.dataset.studioCanvas==="true"){
      studioEmission?.dispose();studioEmission=null;trackRunning=false;
    }else if(!studioEmission&&studioLogoSampling(document.body)){
      studioEmission=await createStudioLogoEmission(device,format);
    }
    await optics.prepare();
    dismissStart=null;restoreStart=null;trackResumeRequested=false;
    trackRunning=document.body.dataset.studioCanvas!=="true"&&!reducedMotion.matches;
    lastFrameTime=performance.now();lastMotionSubmission=0;
    rebuild();scenePending=true;retainedRouteSnapshot=null;
    root.dataset.gpuTileCount=String(audit.tiles);
    document.querySelectorAll(".cta6-tile--plain,.cta6-tile--icon").forEach(tile=>tile.classList.add("cta6-tile--webgpu"));
    audit.studioSurfaceSwitches=(audit.studioSurfaceSwitches||0)+1;
  }
  const nativeOcclusion=createNativeForegroundOcclusion(document);
  const silhouetteAtlas=createGlassSilhouetteAtlas(device,requestRender,continuous?{vectorOnly:true,hasVector:img=>Boolean(continuous.indexFor(img))}:{});
  let iconData=new Float32Array(0),iconBuffer=null,referenceIconData=new Float32Array(0),referenceIconBuffer=null;
  let referenceCoverage=null,referenceBindingView=null,referenceFieldBinding=null;
  const mosaicCoverageSlots=createMosaicCoverageSlots();
  // Capture at document startup. Persistent navigation may remove the
  // original query string; diagnostic capability must not change mid-route.
  const mosaicSourceProof=OFFSCREEN_CI&&new URLSearchParams(location.search).has("glass-source-proof");
  const mosaicRouteProof=mosaicSourceProof&&new URLSearchParams(location.search).has("mosaic-route-proof");
  const mosaicClockProof=mosaicSourceProof&&new URLSearchParams(location.search).has("mosaic-clock-proof");
  const routeCompositeGlobalsBuffer=device.createBuffer({size:continuous?112:96,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});
  const homeCompositeGlobalsBuffer=continuous?device.createBuffer({size:112,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST}):globalsBuffer;
  let routeCompositeBaseGroup=null,routeMenuGroup=null,routeCompositeEntries=null;
  const routeCompositeDetailGroups=new Map();
  let dropdownSlots=[],dropdownCompositeFrames=0;
  let routeSourceEntries=[],baseSourceEntries=[];
  let routeLayerSlots=[],routeActiveLayers=[],routeLayerSources=new Map();
  let retainedRoute=null,retainedRouteSnapshot=null,routeGlyphSharesDisplay=false;
  const retainedStats={fullFrames:0,partialFrames:0,unchangedFrames:0,lastDirtyPixels:0};
  const retainRouteEnabled=new URLSearchParams(location.search).get("glass-route-retain")!=="off";
  let secondRouteScene=null,secondRouteMips=[],secondRouteCopyGroup=null;
  let tileBuffer=null,tintTileBuffer=null,materialBuffer=null,scene=null,sceneView=null,mipGroups=[],copyGroup=null,
    glassGroup=null,authGlassGroup=null,backgroundGroup=null,offscreenFrame=null,offscreenRouteFrame=null,
    // Home-only background texture: same GPU-owned photograph + each
    // PRESENTED moving square, composited in the current frame before
    // capsules refract it. Never captures browser/DOM/screen pixels.
    compositeScene=null,compositeSceneView=null,compositeMips=[],
    compositeBackdropGroup=null,compositeGlassGroup=null,homeCapsuleGroup=null,
    homeCompositeFrames=0,
    tileCount=0,instanceCount=0,physicalWidth=0,physicalHeight=0,physicalAuthHeight=0,sourceWidth=0,sourceHeight=0,sourceDpr=1,
    dpr=1,sceneTop=0;
  // A shape-only texture for the *letterforms* of route-owned glass text.
  // It contains font alpha, never photographic pixels, optics or captured DOM.
  // The one shared glassPipeline consumes it only for the title material tag.
  const glyphUsage=GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST;
  let glyphMaskTexture=device.createTexture({
    label:"Placeholder alpha for glyph-shaped WebGPU glass",
    size:[1,1,1],format:"rgba16float",usage:glyphUsage
  });
  let studioClock=null,studioClockBaseGroup=null,studioClockCompositeGroup=null;
  let studioClockBuilds=0,studioClockUploads=0;
  let referenceGlyphTexture=null,referenceGlyphKey="";
  let glyphAlphaTexture=null,glyphAlphaKey="";
  let glyphMaskKey="",glyphMaskGeometryKey="",glyphMaskDimensions=[1,1],glyphMaskOwner=null,glyphVectorIndex=0,glyphVectorPhase=[.5,.5],glyphHomeContinuous=false;
  let tintData=new Float32Array(0),lastTintKey="";
  let materialData=new Float32Array(0);
  let regionData=new Float32Array(0),regionBuffer=null;
  let projectRegionScene=null,projectRegionSceneView=null,projectRegionBaseView=null,projectRegionArtView=null,projectRegionCopyGroup=null,projectRegionCaptureGroup=null,projectRegionAtlasView=null,
    projectRegionMips=[],projectRegionWidth=1,projectRegionHeight=1,projectRegionCaptureFrames=0,projectRegionBaseReuses=0;
  const artworkAtlas=createGlassArtworkAtlas(device,mipPipeline,()=>requestRender(),detailMipPipeline);
  const detailSampler=device.createSampler({magFilter:"linear",minFilter:"linear",
    mipmapFilter:"linear",addressModeU:"clamp-to-edge",addressModeV:"clamp-to-edge"});
  const emptyDetail=device.createTexture({size:[1,1],format:"rgba8unorm",usage:GPUTextureUsage.TEXTURE_BINDING});
  const emptyDetailView=emptyDetail.createView();
  let paneDetailViews=[],detailGroups=new Map(),authDetailEntries=null,routeLayerEntries=null;
  let trackTiles=[],trackIcons=[],trackIconBounds=[],trackRows=[],trackColumns=[],
    baseTileX=new Float32Array(0),baseTileY=new Float32Array(0),
    pitchCSS=0,streamLayout=null,trackWorldRows=[],trackOpacity=new Float32Array(0),
    dismissProgress=new Float32Array(0),cornerInert=new Uint8Array(0);
  const uniform=new Float32Array(continuous?28:24);
  const authUniform=new Float32Array(continuous?28:24);
  let tileData=new Float32Array(0),mosaicLayoutDirty=false,activeRoutePaneCount=0;
  const storageWriter=createStorageWriter(device.queue);
  const writeStorage=document.body.dataset.studioPreview?storageWriter.write:(buffer,data)=>device.queue.writeBuffer(buffer,0,data);
  const captureDependencies=createCaptureDependencies(),baseSourceDependencies=createCaptureDependencies();
  const framePaneGeometry=new Map();
  const mosaicCanDefer=()=>Boolean(audit.track?.dismissed)&&dismissStart!==null&&
    restoreStart===null&&!trackResumeRequested&&routeOpticsActive();
  const streamShouldSleep=()=>dismissStart!==null&&restoreStart===null&&!trackResumeRequested&&performance.now()-dismissStart>=DISMISS_MS;
  function storageBuffer(previous,size){
    // Geometry changes do not change the storage ABI or instance count.
    // Keep buffers and their capacity until the actual byte size changes.
    // Reserve only the viewport's maximum contributing occupancy plus
    // route lanes, not the logical world. Row turnover cannot reallocate
    // buffers; resizing can reclaim excess capacity. Bind active bytes.
    if(streamLayout){
      const maximum=(tileCount===0&&streamShouldSleep()?0:7*streamLayout.contributing.count)+AUTH_PANE_CAPACITY;
      size=Math.ceil(size/instanceCount)*Math.max(instanceCount,maximum);
    }
    if(previous?.size===size)return previous;
    previous?.destroy();
    audit.storageBufferAllocations=(audit.storageBufferAllocations||0)+1;
    return device.createBuffer({size,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST|
      (mosaicSourceProof&&streamLayout?GPUBufferUsage.COPY_SRC:0)});
  }
  let submittedRouteSize=null;
  const routeSizeKey=()=>routeMount?
    [routeMount.clientWidth,routeMount.clientHeight,routeMount.scrollHeight,routeOutlet?.clientHeight||0].join("|"):null;
  function syncAuthCanvasSize(){
    if(OFFSCREEN_CI){physicalAuthHeight=physicalHeight;return;}
    if(!authContext)return;
    // The GLASS framebuffer spans the form's full scrollable height. Its
    // immutable document coordinates cannot be clipped to the viewport when
    // the user scrolls through sign-up, recovery or short-window layouts.
    const cssHeight=authCanvasFixed()
      ? Math.max(1,routeOutlet?.clientHeight||0)
      : Math.max(1,routeMount?.scrollHeight||0,routeOutlet?.clientHeight||0);
    const height=Math.max(1,Math.ceil(cssHeight*dpr));
    if(height>device.limits.maxTextureDimension2D)
      throw Error("Sign-in glass scroll height exceeds GPU limit");
    const desiredTop=authCanvasFixed()?sceneTop+"px":"0px";
    if(authCanvas.style.top!==desiredTop)authCanvas.style.top=desiredTop;
    const cssWidth=window.innerWidth+"px",cssH=cssHeight+"px";
    if(authCanvas.style.width!==cssWidth)authCanvas.style.width=cssWidth;
    if(authCanvas.style.height!==cssH)authCanvas.style.height=cssH;
    if(authCanvas.width!==physicalWidth||authCanvas.height!==height){
      if(authCanvas.width!==physicalWidth)authCanvas.width=physicalWidth;
      if(authCanvas.height!==height)authCanvas.height=height;
    }
    physicalAuthHeight=height;
    audit.authScrollCanvasHeight=cssHeight;
    audit.authPresentationPixelArea=physicalWidth*physicalAuthHeight;
    audit.authScrollPresentation=authCanvasFixed()
      ?"fixed-viewport":"native-content";
    submittedRouteSize=routeSizeKey();
  }
  function writeUniform(){
    uniform[0]=physicalWidth;
    uniform[1]=physicalHeight;
    // The same frame clock drives the GPU quad and authored icon.
    uniform[2]=reducedMotion.matches?1:introStart===null?0:Math.min(1,(performance.now()-introStart)/1000);
    uniform[3]=dpr;
    const fit=coverUVScale(continuous?sourceWidth:physicalWidth,continuous?sourceHeight:physicalHeight,photoWidth,photoHeight);
    // Negative fit.w encodes the Home aperture radius in CSS pixels.
    // Positive fit.w remains reserved for the route backdrop height.
    uniform[4]=fit[0];uniform[5]=fit[1];uniform[6]=.12;uniform[7]=-currentPublicLogoOvalRadius();
    audit.homeLogoOvalRadius=-uniform[7];
    uniform[8]=pointer.x*dpr;uniform[9]=(pointer.y-sceneTop)*dpr;
    uniform[10]=pointer.enabled;uniform[11]=0;
    const t=tint.state;
    // Authored tint RGB; scheme-specific native vibrantColorMatrix is NOT a hue transform.\n    uniform[12]=t.rgb[0];uniform[13]=t.rgb[1];uniform[14]=t.rgb[2];uniform[15]=t.opacity;
    uniform[16]=t.active?1:0;uniform[17]=t.scheme==="dark"?1:0;
    uniform[18]=0;uniform[19]=0;
    if(continuous){uniform[20]=physicalWidth;uniform[21]=physicalHeight;}
    const homeAperture=currentHomeAperture();
    uniform.set(homeAperture,continuous?24:20);
    audit.homeAperture=Array.from(homeAperture);
    device.queue.writeBuffer(globalsBuffer,0,uniform);
    if(authContext||OFFSCREEN_CI){
      authUniform.set(uniform);
      authUniform[1]=physicalAuthHeight;
      if(continuous){authUniform[20]=physicalWidth;authUniform[21]=physicalAuthHeight;}
      // The canvas and wallpaper are in different compositor layers.
      // A scrollTop subtraction can be WRONG during elastic rubberbanding:
      // the compositor can translate the canvas without changing scrollTop.
      // Always project using the actual on-screen canvas bounds.
      const actualCanvasTop=OFFSCREEN_CI?sceneTop:authCanvas.getBoundingClientRect().top;
      const offsetCSS=authBackdropOffsetCSS(sceneTop,actualCanvasTop);
      authUniform[7]=physicalHeight;
      authUniform[9]=(pointer.y-authOriginTop())*dpr;
      authUniform[11]=offsetCSS*dpr;
      authUniform[18]=authUsesCompositor()?1:0;
      audit.authBackdropOffsetCSS=offsetCSS;
      audit.authBackdropCanvasTopCSS=actualCanvasTop;
      audit.authBackdropScrollTopCSS=routeOutlet?.scrollTop||0;
      audit.authBackdropDisplacementCSS=offsetCSS-audit.authBackdropScrollTopCSS;
      device.queue.writeBuffer(authGlobalsBuffer,0,authUniform);
    }
  }
  function syncTileTints(force=false,panes=authPaneElements()){
    const value=tint.state,scheme=authGlassScheme();
    const roles=panes.map(node=>node.hasAttribute("data-home-cta-glass")?
      "home-cta":node.dataset.publicProjectGlass?
      "project-"+node.dataset.publicProjectGlass:node.hasAttribute("data-auth-glass-card")?
      "card":node.hasAttribute("data-auth-glass-submit")?"submit":"neutral");
    const liveTints=panes.map(node=>node.hasAttribute("data-glass-text")||rendererProfile.canvasWindowSurface?.(node)?
      JSON.stringify(node.dataset.clockTint??""):node.hasAttribute("data-home-cta-glass")?
      (framePaneGeometry.get(node)?.style||getComputedStyle(node)).getPropertyValue("--home-cta-tint").trim():"").join(",");
    const key=value.name+"|"+value.opacity+"|"+value.scheme+"|"+tileCount+
      "|"+scheme+"|"+roles.join(",")+"|"+liveTints;
    if(!force&&key===lastTintKey)return;
    lastTintKey=key;
    const counts={};
    for(let i=0;i<tileCount;i++){
      const m=tintForTile(value,i),at=4*i;
      tintData[at]=m.rgb[0];tintData[at+1]=m.rgb[1];
      tintData[at+2]=m.rgb[2];tintData[at+3]=m.active?m.opacity:0;
      counts[m.name]=(counts[m.name]||0)+1;
    }
    for(let i=0;i<AUTH_PANE_CAPACITY;i++){
      const pane=panes[i],at=4*(tileCount+i);
      const m=pane?authPaneTint(pane,scheme):tintParameters("none",0,scheme);
      tintData[at]=m.rgb[0];tintData[at+1]=m.rgb[1];
      tintData[at+2]=m.rgb[2];tintData[at+3]=m.active?m.opacity:0;
    }
    if(tintData.length)writeStorage(tintTileBuffer,tintData);
    audit.tintCounts=counts;
    audit.tintShowcase=value.name==="showcase"?
      {hues:[...SHOWCASE_TINTS],opacityTiers:[...SHOWCASE_OPACITIES]}:null;
  }
  // The material buffer is deliberately independent of route tags and tile
  // animation. Both full-scene and pane-only submissions use it.
  function syncMaterialProfiles(panes){
    const nodes=[...trackTiles,...panes];
    const scheme=tint.state.scheme;
    let changed=false,regularCount=0,clockTextCount=0;
    const roles=[],dropdowns=[];dropdownSlots=[];routeLayerSlots=[];
    for(let i=0;i<instanceCount;i++){
      const node=nodes[i],p=i*TILE_FLOATS,m=i*MATERIAL_FLOATS;
      const selectedMaterial=node&&glassMaterialFromElement(node);
      if(i>=tileCount){
        const requested=Number(node?.dataset.glassBackdropLayer||0);
        routeLayerSlots[i-tileCount]=Number.isInteger(requested)&&requested>=0&&requested<=2?requested:0;
      }
      const regular=selectedMaterial==="regular"&&tileData[p+2]>0&&tileData[p+3]>0;
      const dropdown=selectedMaterial==="dropdown"&&tileData[p+2]>0&&tileData[p+3]>0;
      if(selectedMaterial==="clock-text"&&(node===glyphMaskOwner||node===studioClock?.owner||extraClocks.has(node))){
        const lanes=clockTextMaterialLanes();
        for(let j=0;j<MATERIAL_FLOATS;j++){
          const v=Math.fround(lanes[j]);
          if(materialData[m+j]!==v){materialData[m+j]=v;changed=true;}
        }
        tileData[p+6]=CLOCK_TEXT_PROFILE.blurWord;
        clockTextCount++;
      }else if(dropdown){
        const profile=resolveDropdownMaterial({width:tileData[p+2]/dpr,height:tileData[p+3]/dpr,
          scale:dpr,scheme:node.dataset.glassScheme||scheme,row:dropdownRowBounds(node)});
        const lanes=dropdownMaterialLanes(profile);
        for(let j=0;j<MATERIAL_FLOATS;j++){
          const v=Math.fround(lanes[j]);
          if(materialData[m+j]!==v){materialData[m+j]=v;changed=true;}
        }
        tileData[p+6]=profile.blurWord;
        if(i>=tileCount){
          dropdownSlots[i-tileCount]=true;
          if(tileData[p+18]>.002&&!node.hidden)dropdowns.push({slot:i-tileCount,
            width:tileData[p+2]/dpr,height:tileData[p+3]/dpr,scheme:profile.scheme,
            blurWord:profile.blurWord,activeRow:profile.row.map(v=>v/dpr),faceScope:profile.faceScope});
        }
      }else if(regular){
        const profile=resolveRegularMaterial({width:tileData[p+2]/dpr,
          height:tileData[p+3]/dpr,scale:dpr,scheme});
        const lanes=regularMaterialLanes(profile);
        for(let j=0;j<MATERIAL_FLOATS;j++){
          const v=Math.fround(lanes[j]);
          if(materialData[m+j]!==v){materialData[m+j]=v;changed=true;}
        }
        tileData[p+6]=profile.blurWord;
        regularCount++;
        roles.push({index:i,role:i<tileCount?"mosaic":node.dataset.publicProjectGlass||
          (node.hasAttribute("data-home-cta-glass")?"home-cta":
          node.hasAttribute("data-auth-glass-card")?"card":
          node.hasAttribute("data-auth-glass-input")?"input":
          node.hasAttribute("data-auth-glass-submit")?"submit":"provider-or-back"),
          mode:tileData[p+7],blurWord:tileData[p+6],faceScope:profile.faceScope});
      }else if(materialData[m]!==0){
        materialData.fill(0,m,m+MATERIAL_FLOATS);changed=true;
        if(node)tileData[p+6]=observedBlurWord(nativePublicBlurRadius("clear",
          tileData[p+2]/dpr,tileData[p+3]/dpr),1,.25);
      }
    }
    if(changed)writeStorage(materialBuffer,materialData);
    audit.materials={regular:regularCount,clockText:clockTextCount,clear:nodes.length-regularCount-clockTextCount-dropdownSlots.filter(Boolean).length,
      dropdown:dropdownSlots.filter(Boolean).length,scheme,roles,sharedPipeline:true};
    audit.dropdownGlass={visible:dropdowns,backdrop:"completed GPU route underlay",compositeFrames:dropdownCompositeFrames,sharedPipeline:true};
    routeActiveLayers=[...new Set(routeLayerSlots.filter((layer,i)=>layer>0&&tileData[(tileCount+i)*TILE_FLOATS+18]>.002))].sort((a,b)=>a-b);
  }
  // A material partition belongs to the original card instance, not an
  // overlapping pane. Keep its outer silhouette, hit-test, z-order and
  // dismissal. An independent Regular profile applies below its boundary.
  function syncGlassRegions(panes){
    regionData.fill(0);paneDetailViews=[];
    const regions=[],usedDetails=new Set();
    // Reserve the fixed gallery capacity on entry, not when a new hover
    // completes decoding. Keep the compact dedicated-project allocation.
    if(!artworkAtlas.galleryReserved&&panes.some(node=>node.dataset.publicProjectGlass==="card"&&!node.hasAttribute("data-project-detail-hero")))
      artworkAtlas.reserveGallery();
    let animating=false;
    for(let i=0;i<panes.length;i++){
      const node=panes[i];
      // Clock-only lane: actual untransformed CSS font size, with live
      // transform applied by the shader. No extra style read if untinted.
      const clockSlot=tileCount+i;
      regionData[clockSlot*REGION_FLOATS+19]=rendererProfile.regionTag(node,document.body);
      // Canvas-only spatial pigment inputs in unused clock region lanes.
      const tintGradient=node.hasAttribute("data-canvas-specimen")&&node.__studioMosaic?.tint;
      if(tintGradient?.enabled&&tintGradient.dual){
        const at=clockSlot*REGION_FLOATS,other=resolveClockTint(tintGradient.second);
        regionData.set([...other.rgb,1],at+8);
        regionData.set([tintGradient.angle*Math.PI/180,tintGradient.strength,tintGradient.depth],at+13);
      }
      if(node.hasAttribute("data-glass-text")&&tintData[clockSlot*4+3]>0){
        const size=Number.parseFloat((framePaneGeometry.get(node)?.style||getComputedStyle(node)).fontSize);
        regionData[clockSlot*REGION_FLOATS+12]=Number.isFinite(size)?size:0;
      }
      if(node.hasAttribute("data-studio-extra-clock")||node.hasAttribute("data-studio-projects-clock")||node.id==="dashboard-title"&&node.hasAttribute("data-mosaic-interaction")){
        const gain=Math.max(0,Math.min(1.8,Number.parseFloat((framePaneGeometry.get(node)?.style||getComputedStyle(node)).getPropertyValue("--studio-clock-glow"))||0));
        regionData[(tileCount+i)*REGION_FLOATS+7]=gain;
        if(node.hasAttribute("data-studio-projects-clock")&&audit.studioProjectsClock){
          audit.studioProjectsClock.glow=gain;
          audit.studioProjectsClock.tint=Array.from(tintData.subarray(clockSlot*4,clockSlot*4+4));
          audit.studioProjectsClock.tintFontSize=regionData[clockSlot*REGION_FLOATS+12];
          if(node.hasAttribute("data-canvas-specimen"))audit.studioProjectsClock.tintGradient={enabled:regionData[clockSlot*REGION_FLOATS+11]===1,second:Array.from(regionData.subarray(clockSlot*REGION_FLOATS+8,clockSlot*REGION_FLOATS+11)),axis:Array.from(regionData.subarray(clockSlot*REGION_FLOATS+13,clockSlot*REGION_FLOATS+16))};
        }
        if(extraClocks.has(node)){const receipt=extraClocks.get(node).receipt;receipt.glow=gain;receipt.tint=Array.from(tintData.subarray(clockSlot*4,clockSlot*4+4));if(audit.studioCornerClocks?.[node.dataset.studioExtraClock])Object.assign(audit.studioCornerClocks[node.dataset.studioExtraClock],receipt);}
        continue;
      }
      if(touchCtaPaint.matches&&node.hasAttribute("data-home-cta-glass")){
        const b=(tileCount+i)*REGION_FLOATS;
        // Unused region lanes on the CTA only. The same analytic coverage
        // applies to black pigment and glass, including fractional pixels.
        regionData[b+6]=1;
        regionData[b+7]=Math.max(0,Math.min(1,Number.parseFloat((framePaneGeometry.get(node)?.style||getComputedStyle(node)).getPropertyValue("--home-cta-tint"))||0));
        continue;
      }
      if(node.hasAttribute("data-project-detail-clock")){
        // Mark the clock's optical input as the original artwork capture.
        regionData[(tileCount+i)*REGION_FLOATS+6]=1;
        continue;
      }
      if(node.dataset.publicProjectGlass!=="card"||node.hidden||!node.offsetWidth)continue;
      const boundary=node.querySelector(".project-showcase-regular-boundary");
      if(!boundary)continue;
      const p=(tileCount+i)*TILE_FLOATS,b=(tileCount+i)*REGION_FLOATS;
      const w=tileData[p+2]/dpr,h=tileData[p+3]/dpr;
      const height=Math.min(h,Math.max(0,boundary.getBoundingClientRect().height));
      if(!(height>0))continue;
      // Independent dark, inactive Clear profile for the title-height band.
      const profile=resolveInactiveClearRegion({width:w,height});
      const photo=node.querySelector(".project-showcase-photo");
      const cardRect=framePaneGeometry.get(node)?.rect||node.getBoundingClientRect();
      const warmMobile=(!node.hasAttribute("data-project-detail-hero")||matchMedia("(any-pointer:coarse)").matches)&&
        !node.classList.contains("project-showcase-dissolve-ghost")&&
        cardRect.bottom>sceneTop-80&&cardRect.top<sceneTop+physicalHeight/dpr;
      const photoStyle=photo?getComputedStyle(photo):null;
      const needsDetail=!authUsesCompositor()&&
        (warmMobile||node.matches(":hover,:focus-visible,.is-expanded,:has(>.project-showcase-trigger:focus-visible)")||
          Number.parseFloat(photoStyle?.opacity)>0);
      const artwork=artworkAtlas.sync(node,needsDetail,!authUsesCompositor());
      let opacity=0,layer=0,uv=[1,1,0,0];
      if(artwork){
        const style=artwork.photo===photo?photoStyle:getComputedStyle(artwork.photo);
        opacity=Number.parseFloat(style.opacity)||0;
        layer=artwork.layer+1;
        if(artwork.detailView){
          if(warmMobile||opacity>0)usedDetails.add(artwork.detailView);
          if(opacity>0)paneDetailViews[i]=artwork.detailView;
        }
        const matrix=style.transform==="none"?new DOMMatrixReadOnly():new DOMMatrixReadOnly(style.transform);
        uv=artworkCoverTransform(w,h,photo.naturalWidth,photo.naturalHeight,
          Math.abs(matrix.a)||1,Math.abs(matrix.d)||1,matrix.e,matrix.f,...artworkCSSAlignment(style));
        // Keep artwork in route-viewport coordinates while the optical
        // surface follows the committed hero geometry. No new raster
        // source, capture size, texture or optical equation is introduced.
        if(node.hasAttribute("data-project-detail-hero")&&routeOutlet)
          uv=fixedArtworkUV(uv,h,cardRect.top,routeOutlet.getBoundingClientRect().top);

      }
      // Keep the 24-float region ABI and shared Clear optical path.
      // The previously reserved face0 RGB carries only the detail-page fade color.
      const shadeAlpha=Math.max(0,Math.min(1,Number.parseFloat((framePaneGeometry.get(node)?.style||getComputedStyle(node)).getPropertyValue("--project-regular-progress"))||0));
      regionData.set([height*dpr,profile.blurWord,layer,opacity],b);
      regionData[b+4]=shadeAlpha;
      // Dedicated hero only: finish the raw-backdrop fade at the authored page color.
      regionData[b+5]=node.hasAttribute("data-project-detail-hero")?1:0;
      if(regionData[b+5])regionData.set(rgbFromHex(node.dataset.projectBg),b+8);
      regionData.set(uv,b+20);
      regions.push({slug:node.dataset.projectSlug,width:w,height:h,regularHeight:height,
        regularFraction:height/h,artworkLayer:layer,artworkOpacity:opacity,shadeAlpha,
        artworkDetail:artwork?.detailSize??null,artworkDetailUploadMode:artwork?.detailUploadMode??null,artworkPresentation:"same-fragment",artworkUV:uv,
        canvasLocalTop:tileData[p+1]/dpr,canvasLocalLeft:tileData[p]/dpr,
        canvasLocalBandTop:(tileData[p+1]+tileData[p+3])/dpr-height,
        material:profile.material,scheme:profile.scheme,interactive:profile.interactive,
        blurWord:profile.blurWord,nativeInputLayerScale:profile.nativeInputLayerScale,
        backdrop:"raw-wallpaper-and-artwork-before-glass",clearUnderlay:false});
      animating ||= Boolean(photo?.getAnimations().some(a=>a.playState==="running"));
    }
    // Evict only unused detail sources; the lower refraction atlas is retained.
    for(const view of artworkAtlas.trimDetails(usedDetails)){detailGroups.delete(view);routeCompositeDetailGroups.delete(view);}
    rendererProfile.finishRegions({panes,regions,regionData,tileCount,regionFloats:REGION_FLOATS,audit,sceneTop,geometry:framePaneGeometry,body:document.body});
    writeStorage(regionBuffer,regionData);
    if(audit.projectGlass){
      audit.projectGlass.regions=regions;
      audit.projectGlass.artworkStorage=artworkAtlas.stats();
      audit.projectGlass.scrollGeometry={presentation:fixedProjectRoot()?"fixed-viewport-synchronized":"native-content",
        canvasTop:authOriginTop(),canvasHeight:physicalAuthHeight/dpr,
        requestedScroll:routeOutlet?.scrollTop||0,presentedScroll:projectPresentedScroll};
      audit.projectGlass.projectRegionBackdrop={source:"raw-wallpaper-and-artwork",halfScale:true,coordinateSpace:"fixed-wallpaper",
        glassDrawsInCapture:0,mutuallyExclusiveMaterials:true,dimensions:[projectRegionWidth,projectRegionHeight],
        frames:projectRegionCaptureFrames};
    }
    return animating;
  }
  function sourceViews(){
    return {scene:{width:physicalWidth,height:physicalHeight,top:sceneTop,dpr},
      ...(continuous?{base:{width:sourceWidth,height:sourceHeight,top:sceneTop,dpr:sourceDpr}}:{}),
      route:{width:physicalWidth,height:physicalAuthHeight,top:authOriginTop(),dpr}};
  }
  function syncBaseSources(){
    const views=sourceViews();
    const body=document.body,node=document.getElementById("mosaic-canvas-backdrop"),active=body.dataset.studioCanvas==="true"&&body.dataset.canvasTarget==="control";
    const revision=body.dataset.canvasBackdropRevision;
    let next=null;
    try{next=canvasControlSource.prepare({active,revision,ready:revision===body.dataset.canvasBackdropReadyRevision,node,canvas,
      coverUV:[uniform[4],uniform[5]],veilOpacity:uniform[6],viewport:[innerWidth,innerHeight,devicePixelRatio,window.visualViewport?.width??innerWidth,window.visualViewport?.height??innerHeight]});}
    catch(error){canvasSourceError(error);}
    if(next?.key!==canvasOriginal?.key)scenePending=true;
    canvasOriginal=next;
    if(!active){delete body.__studioCanvasBackdropReceipt;delete body.__studioCanvasBackdropPixels;delete body.__studioCanvasBackdropError;}
    if(canvasOriginal&&node){sourcePainter.forget(node);if(!node.hidden&&node.getAttribute("data-glass-paint-owned")!=="scene")node.setAttribute("data-glass-paint-owned","scene");}
    baseSourceEntries=[...document.querySelectorAll('[data-glass-paint="scene"]')].filter(n=>!canvasOriginal||n!==node).map(n=>sourcePainter.sync(n,"scene",views)).filter(Boolean);
    baseSourceDependencies.begin();
    for(const entry of baseSourceEntries){
      baseSourceDependencies.add(entry.revision);
      baseSourceDependencies.addRange(entry.rect,0,entry.rect.length);
      baseSourceDependencies.add(entry.alpha);
    }
    if(baseSourceDependencies.changed())scenePending=true;
  }
  // The route supplies hover policy; the shared atlas owns alpha and distance.
  function syncGlassIcons(dt,includeHome,panes){
    iconData.fill(0);silhouetteAtlas.begin();referenceIconData.fill(0);
    const homeComposite=includeHome&&Boolean(audit.homeCtaGlass?.count)&&
      (audit.homeCtaGlass.capsules.some(c=>c.opacity>.002&&c.tint>.002)||Boolean(studioEmission&&audit.homeCtaGlass.brandGlyphGlass&&audit.homeCtaGlass.brandSlot>=0));
    const referenceActive=!!(continuous&&(routeActiveLayers.length||homeComposite));
    // At the reference density the fixed route and the optical underlay
    // use precisely the same pixel lattice, origin and icon geometry.
    // Share the actual coverage and analytic sample textures, not a resample.
    const sameHomeLattice=includeHome&&homeComposite&&routeActiveLayers.length===0&&
      sourceWidth===physicalWidth&&sourceHeight===physicalHeight;
    const sameRouteLattice=!includeHome&&authUniform[11]===0&&
      sourceWidth===physicalWidth&&sourceHeight===physicalAuthHeight&&physicalAuthHeight===physicalHeight;
    const sharedReference=referenceActive&&(sameHomeLattice||sameRouteLattice);
    const separateReference=referenceActive&&!sharedReference;
    if(separateReference&&!referenceCoverage)referenceCoverage=createVectorCoverageAtlas(device,requestRender);
    const before=silhouetteAtlas.view,beforeCoverage=silhouetteAtlas.coverageView,beforeField=continuous?.fieldView,icons=[],homeIcons=[];
    const movingSlots=new Set();
    const projectReflow=Boolean(document.querySelector(".public-projects-root.is-project-reflowing"));
    let animating=false;
    if(!authUsesCompositor()){
      const scheme=authGlassScheme();
      for(let i=0;i<panes.length;i++){
        const owner=panes[i],img=owner.querySelector("[data-glass-silhouette-source]");
        const slot=tileCount+i,p=slot*TILE_FLOATS;
        const screen=rendererDesign.mosaic(document.body)?(owner===studioClock?.owner?studioClock:owner===studioScreenBrand?.owner?studioScreenBrand:extraClocks.get(owner)):null;
        if(owner===glyphMaskOwner&&owner===routeScreen?.owner){
          iconData.set(routeScreenLanes(routeScreen,routeScreen,dpr),slot*GLASS_ICON_FLOATS);
          if(referenceActive&&routeReferenceScreen)referenceIconData.set(routeScreenLanes(routeScreen,routeReferenceScreen,dpr),slot*GLASS_ICON_FLOATS);
        }else if(screen?.region){
          const lanes=iconData.subarray(slot*GLASS_ICON_FLOATS,(slot+1)*GLASS_ICON_FLOATS);
          lanes.set([0,0,screen.width,screen.height,dpr,owner===studioClock?.owner?3:owner.hasAttribute("data-studio-extra-clock")?3:2],0);lanes.set([...screen.region.pixelOrigin,...screen.region.shift],12);lanes[17]=screen.region.width;lanes[18]=screen.region.height;lanes[19]=screen.vector?.index??0;
          if(owner.__studioMosaic){const offset=instanceCount*GLASS_ICON_FLOATS+slot*40;const values=materialLanes(owner.__studioMosaic);if(owner.hasAttribute("data-studio-extra-clock")&&audit.studioCornerClocks?.[owner.dataset.studioExtraClock])audit.studioCornerClocks[owner.dataset.studioExtraClock].materialLanes=values;iconData.set(values,offset);if(continuous)referenceIconData.set(values,offset);}
          if(referenceActive&&owner===glyphMaskOwner)referenceIconData.set(lanes,slot*GLASS_ICON_FLOATS);
        }else if(continuous&&owner===glyphMaskOwner&&glyphVectorIndex){
          const lanes=iconData.subarray(slot*GLASS_ICON_FLOATS,(slot+1)*GLASS_ICON_FLOATS);
          lanes.set([0,0,...glyphMaskDimensions,dpr],0);lanes.set(glyphVectorPhase,12);lanes[19]=glyphVectorIndex;
          if(glyphHomeContinuous)lanes[5]=1;
        }
        if(!screen?.region&&continuous&&owner===studioClock?.owner&&studioClock.vector){
          const lanes=iconData.subarray(slot*GLASS_ICON_FLOATS,(slot+1)*GLASS_ICON_FLOATS);
          lanes.set([0,0,studioClock.width,studioClock.height,dpr],0);lanes[19]=studioClock.vector.index;lanes[5]=1;
        }
        if(referenceActive&&owner===glyphMaskOwner&&glyphVectorIndex)referenceIconData.set(iconData.subarray(slot*GLASS_ICON_FLOATS,(slot+1)*GLASS_ICON_FLOATS),slot*GLASS_ICON_FLOATS);
        if(rendererProfile.canvasWindowSurface?.(owner)&&owner.__studioMosaic){
          const offset=instanceCount*GLASS_ICON_FLOATS+slot*40,values=materialLanes(owner.__studioMosaic);
          iconData.set(values,offset);if(continuous)referenceIconData.set(values,offset);
        }
        if(!img)continue;
        if(owner.hidden||tileData[p+18]<=.001){img.removeAttribute("data-glass-icon-owned");continue;}
        // A completely dissolved ghost remains in the DOM only for the
        // exact reverse animation. Its GPU alpha is zero until restoration.
        if(tileData[p+19]>=1)continue;
        // Final SVG coverage is exact at the physical pixel phase. Only
        // request it for a pane that can contribute to a visible attachment.
        // Include the optical underlay's offset and the full dismissal bloom.
        if(!glassPaneIntersectsViewport(Array.from(tileData.subarray(p,p+4)),
          physicalWidth,physicalAuthHeight,authUniform[11],physicalHeight,tileData[p+19]))continue;
        const suppressed=owner.matches(".is-expanded,.project-showcase-dissolve-ghost")||
          owner.classList.contains("is-contracting")||tileData[p+19]>0;
        // The moving icon bounds and haze share the live card geometry clock.
        const hazeTransition=owner.matches(".is-expanded,.is-contracting")&&!owner.matches(".project-showcase-dissolve-ghost")&&tileData[p+19]<=0?
          projectIconHazeProgress(Number(getComputedStyle(owner).getPropertyValue("--project-regular-progress"))):null;
        const icon=silhouetteAtlas.sync(owner,img,{width:tileData[p+2],height:tileData[p+3],dpr,scheme,
          hover:owner.matches(":hover"),suppressHover:suppressed,hazeTransition,dt,reduced:reducedMotion.matches,
          opacity:tileDismissIconOpacity(tileData[p+19]),slot:i,
          ownerRect:Array.from(tileData.subarray(p,p+4)),dismiss:tileData[p+19]});
        if(!icon)continue;
        iconData.set(icon.lanes,slot*GLASS_ICON_FLOATS);
        if(continuous){
          const lanes=iconData.subarray(slot*GLASS_ICON_FLOATS,(slot+1)*GLASS_ICON_FLOATS);
          lanes[19]=continuous.indexFor(img);
          // A changing pixel phase cannot reuse the previous frame field.
          // Use the same analytic evaluator already used by moving Home
          // squares; retain cache hits but never build throwaway samples.
          if(!sharedReference&&(projectReflow||tileData[p+19]>0))movingSlots.add(slot);
          if(separateReference){const b=Array.from(tileData.subarray(p,p+4));b[1]-=authUniform[11];const ref=referenceCoverage.sync(img,i,Array.from(lanes.subarray(0,4)),b,tileData[p+19],[sourceWidth/physicalWidth,sourceHeight/physicalHeight]);if(ref){const q=referenceIconData.subarray(slot*GLASS_ICON_FLOATS,(slot+1)*GLASS_ICON_FLOATS);q.set(lanes);q.set(ref.rect,12);q.set(ref.meta,16);q[19]=lanes[19];}}
        }
        animating ||= icon.animating;
        icons.push({slug:owner.dataset.projectSlug,bounds:icon.bounds,vectorCoverage:icon.vectorCoverage,hover:icon.hover,haze:icon.haze,
          tint:icon.tint,tintOpacity:icon.tintOpacity,suppressHover:suppressed,continuousVector:continuous?Boolean(continuous.indexFor(img)):false});
      }
    }else for(const img of document.querySelectorAll(".public-projects-root [data-glass-icon-owned]"))img.removeAttribute("data-glass-icon-owned");
    // Home uses the SAME silhouette lanes and vector controls as Projects.
    // Assign disjoint coverage slots during the route handoff: all sixteen
    // canonical home shapes fit alongside the sixteen project card shapes.
    const reserved=new Set(panes.map((owner,i)=>owner.querySelector("[data-glass-silhouette-source]")?i:-1));
    let maximumCoverageSlot=Math.max(-1,...reserved);
    if(includeHome&&!mosaicLayoutDirty){
      const free=Array.from({length:32},(_,i)=>31-i).filter(i=>!reserved.has(i));
      const eligible=i=>{
        if(!trackIcons[i]||!trackIconBounds[i]||dismissProgress[i]>=1||trackOpacity[i]<=.001)return false;
        const p=i*TILE_FLOATS;
        return glassPaneIntersectsViewport(Array.from(tileData.subarray(p,p+4)),physicalWidth,physicalHeight,0,physicalHeight,dismissProgress[i]);
      };
      const slots=streamLayout?mosaicCoverageSlots.reconcile(trackTiles.filter((_,i)=>eligible(i)).map(tile=>tile.dataset.mosaicKey),reserved,device.limits.maxTextureArrayLayers):null;
      let j=0;
      for(let i=0;i<trackIcons.length;i++){
        const img=trackIcons[i],owner=trackTiles[i],relative=trackIconBounds[i];
        if(!img||!relative)continue;
        const legacySlot=streamLayout?null:free[j++];
        const p=i*TILE_FLOATS,rect=Array.from(tileData.subarray(p,p+4));
        const dismiss=dismissProgress[i],intro=glassEntrance(uniform[2],tileData[p+5]);
        if(dismiss>=1||trackOpacity[i]<=.001||!glassPaneIntersectsViewport(rect,physicalWidth,physicalHeight,0,physicalHeight,dismiss)){
          img.removeAttribute("data-glass-icon-owned");continue;
        }
        const slot=streamLayout?slots.get(owner.dataset.mosaicKey):legacySlot;
        if(slot===undefined){img.removeAttribute("data-glass-icon-owned");if(streamLayout)throw Error("Visible mosaic coverage capacity exceeded");continue;}
        maximumCoverageSlot=Math.max(maximumCoverageSlot,slot);
        const bounds=relative.map((v,k)=>v*rect[2+(k%2)]);
        // The vertex shader's intro and dismissal scales determine exact
        // framebuffer coverage. Do not resample an old moving icon mask.
        const icon=silhouetteAtlas.sync(owner,img,{width:rect[2],height:rect[3],dpr,scheme:authGlassScheme(),
          suppressHover:true,dt,reduced:reducedMotion.matches,opacity:tileDismissIconOpacity(dismiss),
          slot,ownerRect:rect,dismiss,entranceScale:intro.scale,boundsOverride:bounds});
        if(!icon)continue;
        const lanes=iconData.subarray(i*GLASS_ICON_FLOATS,(i+1)*GLASS_ICON_FLOATS);
        lanes.set(icon.lanes);
        if(continuous){
          lanes[19]=continuous.indexFor(img);
          // Moving geometry changes its sample phase each frame. Direct
          // continuous evaluation avoids rebuilding a large cache every
          // frame; stationary/reduced-motion icons use exact sample reuse.
          if(trackRunning||!audit.track?.introComplete||dismiss>0)movingSlots.add(i);
          if(homeComposite&&separateReference){
            const ref=referenceCoverage.sync(img,slot,bounds,rect,dismiss,[sourceWidth/physicalWidth,sourceHeight/physicalHeight],intro.scale);
            if(ref){const q=referenceIconData.subarray(i*GLASS_ICON_FLOATS,(i+1)*GLASS_ICON_FLOATS);q.set(lanes);q.set(ref.rect,12);q.set(ref.meta,16);q[19]=lanes[19];}
          }
        }
        homeIcons.push({slug:owner.dataset.homeProjectIcon,squareRect:rect,bounds:icon.bounds,tint:icon.tint,tintOpacity:icon.tintOpacity,vectorCoverage:icon.vectorCoverage,continuousVector:continuous?Boolean(lanes[19]):false});
      }
    }
    if(streamLayout){
      if(!includeHome||mosaicLayoutDirty)mosaicCoverageSlots.clear();
      silhouetteAtlas.trimCoverage(maximumCoverageSlot);
      if(separateReference)referenceCoverage.trim(maximumCoverageSlot);
    }
    if(continuous){
      // Grow once, before binding any dispatch to the exact sample cache.
      const extent=lanes=>{let max=0;for(let slot=0;slot<instanceCount;slot++){const i=slot*GLASS_ICON_FLOATS;if(lanes[i+19]>0&&lanes[i+16]>0){const n=Math.max(lanes[i+17],lanes[i+18]);if(n<=256)max=Math.max(max,n);}}return max;};
      continuous.ensureField("display",extent(iconData));if(separateReference)continuous.ensureField("reference",extent(referenceIconData));
      continuous.beginCache();try{for(let slot=0;slot<instanceCount;slot++){const lanes=iconData.subarray(slot*GLASS_ICON_FLOATS,(slot+1)*GLASS_ICON_FLOATS);if((slot>=tileCount||!movingSlots.has(slot))&&lanes[19]>0&&lanes[16]>0&&continuous.cacheField(lanes,silhouetteAtlas.coverageView,"display",!movingSlots.has(slot)))lanes[19]*=-1;
      if(separateReference){const q=referenceIconData.subarray(slot*GLASS_ICON_FLOATS,(slot+1)*GLASS_ICON_FLOATS);if((slot>=tileCount||!movingSlots.has(slot))&&q[19]>0&&q[16]>0&&continuous.cacheField(q,referenceCoverage.view,"reference",!movingSlots.has(slot)))q[19]*=-1;}}}finally{continuous.endCache();}}
    writeStorage(iconBuffer,iconData);
    if(referenceActive){
      if(sharedReference)referenceIconData.set(iconData);
      if(glyphMaskOwner&&glyphMaskOwner===routeScreen?.owner&&routeReferenceScreen){
        const index=panes.indexOf(glyphMaskOwner);
        if(index>=0)referenceIconData.set(routeScreenLanes(routeScreen,routeReferenceScreen,dpr),(tileCount+index)*GLASS_ICON_FLOATS);
      }
      writeStorage(referenceIconBuffer,referenceIconData);
      const a=sharedReference?silhouetteAtlas.coverageView:referenceCoverage.view,
        b=sharedReference?continuous.fieldView:continuous.fieldFor("reference");
      const shareGlyph=sharedReference&&glyphVectorIndex>0&&glyphMaskOwner!==routeScreen?.owner;
      if(a!==referenceBindingView||b!==referenceFieldBinding||shareGlyph!==routeGlyphSharesDisplay){referenceBindingView=a;referenceFieldBinding=b;routeGlyphSharesDisplay=shareGlyph;rebindGlassGroups();}
    }
    audit.sharedReferenceIconLattice=sharedReference;
    if(before!==silhouetteAtlas.view||beforeCoverage!==silhouetteAtlas.coverageView||beforeField!==continuous?.fieldView)rebindGlassGroups();
    audit.glassSilhouettes={icons,homeIcons,...silhouetteAtlas.stats(),...(continuous?{continuousSampleCache:continuous.stats()}:{}),backdrop:"current fragment color + original GPU sources"};
    return animating;
  }
  function syncRouteSources(panes){
    const views=sourceViews();
    routeSourceEntries=authUsesCompositor()?[]:panes.map(p=>sourceNodesForPane(p).map(n=>sourcePainter.sync(n,"route",views)).filter(Boolean));
    // The native HTML foreground is above the entire route canvas. Cut
    // only the overlapping portion out at the same submitted pane opacity
    // and geometry, never re-register it as a GPU paint source.
    const covers=[],projectMotion=document.querySelector(".public-projects-root.is-project-reflowing");
    const retargeting=Boolean(projectMotion?.classList.contains("is-project-retargeting"));
    const rowDissolve=Boolean(projectMotion&&!retargeting);
    const paneOrder=retargeting?new Map(panes.map((node,i)=>[node,i])):null;
    if(!authUsesCompositor())for(let i=0;i<panes.length;i++){
      const node=panes[i],role=node.dataset.publicProjectGlass;
      const dropdown=node.hasAttribute("data-glass-dropdown")&&routeLayerSlots[i]>0;
      // The original-row ghosts are behind the selected GPU pane, but
      // their native titles and badges are above the canvas. Reuse only
      // the selected pane's submitted geometry during ordinary motion.
      const rowCover=rowDissolve&&role==="card"&&node.classList.contains("is-expanded");
      if(!dropdown&&!rowCover&&!(retargeting&&(role==="card"||role==="expand-close")))continue;
      // A dissolving X sits beneath the arriving native badge; its old
      // full rectangle must not continue masking foreground.
      if(role==="expand-close"&&node.hasAttribute("data-project-close-dismissing"))continue;
      const p=(tileCount+i)*TILE_FLOATS,alpha=tileData[p+18];
      if(alpha<=.002||node.hidden)continue;
      covers.push({left:tileData[p]/dpr,top:tileData[p+1]/dpr+authOriginTop(),
        width:tileData[p+2]/dpr,height:tileData[p+3]/dpr,radius:tileData[p+4]/dpr,opacity:alpha,
        order:i,dropdown,rowCover});
    }
    // Ordinary expansion/closure only visits the original-row ghosts.
    // Do not scan the live gallery, change the GPU pass count or schedule
    // another frame. Direct switches and dropdowns retain their own scope.
    const foregroundSelector=retargeting||covers.some(cover=>cover.dropdown)?
      ".public-projects-root .project-showcase-content":
      ".public-projects-root .project-showcase-dissolve-ghost .project-showcase-content";
    const occluded=nativeOcclusion.sync(covers.length?document.querySelectorAll(foregroundSelector):[],covers,
      (cover,node)=>cover.dropdown||(cover.rowCover?
        Boolean(node.closest(".project-showcase-dissolve-ghost"))&&node.style.opacity!=="0":
        cover.order>(paneOrder?.get(node.closest(".project-showcase-card"))??Infinity)));
    sourcePainter.sweep();
    audit.sourceComposition={base:baseSourceEntries.length,mosaic:0,route:routeSourceEntries.flat().length,
      routeLayers:[...routeActiveLayers],nativeOccluded:occluded,...sourcePainter.stats(),source:"authored primitives; no captured page pixels"};
  }
  function rebindGlassGroups(){
    if(!sceneView||!tileBuffer||!tintTileBuffer||!materialBuffer||!regionBuffer||!iconBuffer||!projectRegionSceneView)return;
    detailGroups.clear();routeCompositeDetailGroups.clear();routeLayerSources.clear();
    const entries=(buffer,source=sceneView,detail=emptyDetailView,reference=false,clockTexture=null)=>[
      {binding:0,resource:source},
      {binding:1,resource:{buffer:tileBuffer,size:tileData.byteLength}},
      {binding:2,resource:{buffer}},
      {binding:3,resource:{buffer:tintTileBuffer,size:tintData.byteLength}},
      {binding:4,resource:clockTexture?clockTexture.createView():(reference&&referenceGlyphTexture&&!(buffer===routeCompositeGlobalsBuffer&&routeGlyphSharesDisplay)?referenceGlyphTexture:glyphMaskTexture).createView()},
      {binding:5,resource:{buffer:materialBuffer,size:materialData.byteLength}},
      {binding:6,resource:{buffer:regionBuffer,size:regionData.byteLength}},
      // Source-only artwork binding 7 belongs exclusively to the capture
      // pipeline; the glass pipeline consumes only the composed capture.
      {binding:8,resource:projectRegionSceneView},
      {binding:9,resource:detail},{binding:10,resource:detailSampler},
      // Studio material lanes use arrayLength(silhouettes), so bind the
      // exact active byte range, never the reusable storage capacity.
      {binding:11,resource:{buffer:reference&&referenceIconBuffer?referenceIconBuffer:iconBuffer,size:iconData.byteLength}},...(!continuous?[{binding:12,resource:silhouetteAtlas.view},{binding:13,resource:silhouetteAtlas.hazeView}]:[]),
      {binding:14,resource:reference&&referenceBindingView?referenceBindingView:silhouetteAtlas.coverageView},
      ...(continuous?[{binding:15,resource:{buffer:continuous.buffer}},{binding:16,resource:reference&&referenceFieldBinding?referenceFieldBinding:continuous.fieldView}]:[])
    ];
    if(rendererProfile.createTemplateTopbar){templateTopbarEntries=entries;templateTopbar?.invalidate();}
    if(studioNavGlobals){
      studioNavGroup=device.createBindGroup({layout:glassPipeline.getBindGroupLayout(0),entries:entries(studioNavGlobals,sceneView)});
      studioNavBarGroup=device.createBindGroup({layout:glassPipeline.getBindGroupLayout(0),entries:entries(studioNavGlobals,studioNavTopbarView)});
    }
    authDetailEntries=detail=>entries(authGlobalsBuffer,sceneView,detail);
    routeCompositeEntries=(detail,source=sceneView)=>entries(routeCompositeGlobalsBuffer,source,detail,!!continuous);
    routeLayerEntries=(buffer,source,detail)=>entries(buffer,source,detail,!!continuous&&buffer===routeCompositeGlobalsBuffer);
    projectRegionCaptureGroup=null; // bind only when a region actually renders
    glassGroup=device.createBindGroup({
      layout:glassPipeline.getBindGroupLayout(0),entries:entries(globalsBuffer)
    });
    authGlassGroup=device.createBindGroup({
      layout:glassPipeline.getBindGroupLayout(0),entries:entries(authGlobalsBuffer)
    });
    // Offscreen squares read the existing STATIC wallpaper, as always.
    compositeGlassGroup=device.createBindGroup({
      layout:compositeGlassPipeline.getBindGroupLayout(0),
      entries:entries(homeCompositeGlobalsBuffer,sceneView,emptyDetailView,!!continuous)
    });
    // Only HOME CAPSULES read this frame's composited moving glass.
    homeCapsuleGroup=compositeSceneView?device.createBindGroup({
      layout:glassPipeline.getBindGroupLayout(0),
      entries:entries(globalsBuffer,compositeSceneView)
    }):null;
    studioClockBaseGroup=studioClock?.texture?device.createBindGroup({layout:glassPipeline.getBindGroupLayout(0),entries:entries(globalsBuffer,sceneView,emptyDetailView,false,studioClock.texture)}):null;
    extraGroups=new Map([...extraClocks].map(([owner,clock])=>[owner,{base:device.createBindGroup({layout:glassPipeline.getBindGroupLayout(0),entries:entries(globalsBuffer,sceneView,emptyDetailView,false,clock.texture)}),composite:compositeSceneView?device.createBindGroup({layout:glassPipeline.getBindGroupLayout(0),entries:entries(globalsBuffer,compositeSceneView,emptyDetailView,false,clock.texture)}):null}]));
    studioClockCompositeGroup=studioClock?.texture&&compositeSceneView?device.createBindGroup({layout:glassPipeline.getBindGroupLayout(0),entries:entries(globalsBuffer,compositeSceneView,emptyDetailView,false,studioClock.texture)}):null;
    routeCompositeBaseGroup=device.createBindGroup({layout:compositeGlassPipeline.getBindGroupLayout(0),
      entries:routeCompositeEntries(emptyDetailView)});
    routeMenuGroup=compositeSceneView?device.createBindGroup({layout:glassPipeline.getBindGroupLayout(0),
      entries:entries(authGlobalsBuffer,compositeSceneView)}):null;
  }
  // Paint owner sources immediately after their surface. Upper glass
  // samples completed lower attachments; final display repeats the same order.
  function drawRouteLayer(pass,layer,underlay){
    const pipeline=underlay?compositeGlassPipeline:glassPipeline;
    const source=routeLayerSources.get(layer);
    const dissolved=index=>tileData[(tileCount+index)*TILE_FLOATS+19]>=1;
    let first=0;
    while(first<activeRoutePaneCount){
      const menu=Boolean(dropdownSlots[first]),view=paneDetailViews[first],slotLayer=routeLayerSlots[first]||0;
      if(slotLayer!==layer){first++;continue;}
      const paint=routeSourceEntries[first]||[];
      // fsGlass returns zero alpha for completed dismissal. Keep any
      // independently authored foreground draw, but omit invisible glass.
      if(dissolved(first)){
        sourcePainter.draw(pass,paint,underlay?"scene":"route",underlay?"offscreen":"screen");
        first++;continue;
      }
      let end=first+1;
      while(!paint.length&&end<activeRoutePaneCount&&!dissolved(end)&&(routeLayerSlots[end]||0)===layer&&
        paneDetailViews[end]===view&&Boolean(dropdownSlots[end])===menu&&!routeSourceEntries[end]?.length)end++;
      let group=underlay?routeCompositeBaseGroup:authGlassGroup;
      if(source){
        const maps=underlay?source.underlayGroups:source.displayGroups,key=view||emptyDetailView;
        group=maps.get(key);
        if(!group){
          group=device.createBindGroup({layout:pipeline.getBindGroupLayout(0),
            entries:routeLayerEntries(underlay?routeCompositeGlobalsBuffer:authGlobalsBuffer,source.view,key)});
          maps.set(key,group);
        }
      }else if(view){
        const groups=underlay?routeCompositeDetailGroups:detailGroups;
        group=groups.get(view);
        if(!group){
          group=device.createBindGroup({layout:pipeline.getBindGroupLayout(0),
            entries:(underlay?routeCompositeEntries:authDetailEntries)(view)});
          groups.set(view,group);
        }
      }
      pass.setPipeline(pipeline);pass.setBindGroup(0,group);pass.draw(6,end-first,0,tileCount+first);
      sourcePainter.draw(pass,paint,underlay?"scene":"route",underlay?"offscreen":"screen");
      first=end;
    }
  }
  function drawRoutePanes(pass,underlay=false){
    drawRouteLayer(pass,0,underlay);
    if(!underlay)for(const layer of routeActiveLayers)drawRouteLayer(pass,layer,false);
  }
  function ensureCompositeScene(home=false){
    const fixed=!!continuous;
    const w=fixed?sourceWidth:physicalWidth,h=fixed?sourceHeight:physicalHeight;
    if(compositeScene&&compositeScene.width===w&&compositeScene.height===h)return;
    compositeScene?.destroy();
    compositeScene=rgba16Texture(device,w,h);
    compositeSceneView=compositeScene.createView();
    compositeMips=[];
    for(let level=1;level<compositeScene.mipLevelCount;level++)compositeMips.push(device.createBindGroup({
      layout:mipPipeline.getBindGroupLayout(0),entries:[
        {binding:0,resource:compositeScene.createView({baseMipLevel:level-1,mipLevelCount:1})},
        {binding:1,resource:compositeScene.createView({baseMipLevel:level,mipLevelCount:1})}
      ]}));
    rebindGlassGroups();
  }
  function mipComposite(encoder,texture,groups){
    for(let level=1;level<texture.mipLevelCount;level++){
      const mip=encoder.beginComputePass({label:"Completed authored lower-layer mip "+level});
      mip.setPipeline(mipPipeline);mip.setBindGroup(0,groups[level-1]);
      mip.dispatchWorkgroups(Math.ceil(Math.max(1,texture.width>>level)/8),
        Math.ceil(Math.max(1,texture.height>>level)/8),1);mip.end();
    }
  }
  // In a compute pass, each dispatch has its own WebGPU usage scope.
  // The existing exact 2x2 kernel, source and destination subresources
  // and level ordering are identical; only repeated pass setup is removed.
  function mipStudioLowerLayer(encoder,texture,groups){
    const mip=encoder.beginComputePass({label:"Studio completed optical lower-layer mips"});
    mip.setPipeline(mipPipeline);
    for(let level=1;level<texture.mipLevelCount;level++){
      mip.setBindGroup(0,groups[level-1]);
      mip.dispatchWorkgroups(Math.ceil(Math.max(1,texture.width>>level)/8),
        Math.ceil(Math.max(1,texture.height>>level)/8),1);
    }
    mip.end();
  }
  const sourceDiagnostics=new URLSearchParams(location.search);
  const fullStudioUnderlay=sourceDiagnostics.has("glass-source-proof")||sourceDiagnostics.get("studio-logo-clip")==="off";
  const fullCloseUnderlay=sourceDiagnostics.get("glass-close-underlay")==="full"||sourceDiagnostics.has("glass-source-proof");
  function projectCloseClip(panes){
    if(!continuous||fullCloseUnderlay||!fixedProjectRoot()||!audit.projectGlass||routeActiveLayers.length!==1||authUniform[19]!==0||
      sourceWidth!==physicalWidth||sourceHeight!==physicalAuthHeight)return null;
    const active=routeActiveLayers[0];
    const upper=panes.map((node,i)=>({node,i,slot:tileCount+i})).filter(({i,slot})=>routeLayerSlots[i]===active&&tileData[slot*TILE_FLOATS+18]>0);
    if(upper.length!==1||upper[0].node.dataset.publicProjectGlass!=="expand-close")return null;
    const slot=upper[0].slot,p=slot*TILE_FLOATS;
    if(tileData[p+5]!==-7||materialData[slot*MATERIAL_FLOATS]!==0||regionData[slot*REGION_FLOATS]!==0||iconData[slot*GLASS_ICON_FLOATS+16]!==0||iconData[slot*GLASS_ICON_FLOATS+19]!==0)return null;
    return closeUnderlayClip({rect:Array.from(tileData.subarray(p,p+4)),dismiss:tileData[p+19],motion:Array.from(tileData.subarray(p+16,p+18)),blurWord:tileData[p+6],dpr,viewport:[authUniform[0],authUniform[7]],source:[compositeScene.width,compositeScene.height],offset:authUniform[11]});
  }
  function renderRouteDropdownBackdrop(encoder,panes){
    routeLayerSources.clear();
    if(!routeActiveLayers.length)return;
    ensureCompositeScene();
    if(!routeMenuGroup)return;
    const u=new Float32Array(authUniform);
    // All intermediate attachments are optical inputs, not display surfaces.
    // Exclude icon contrast haze from their mip pyramids, even when a
    // higher glass layer (such as a dropdown) samples this lower layer.
    u[1]=physicalHeight;u[7]=physicalHeight;u[19]=authUniform[11];u[11]=0;u[18]=-1;
    if(continuous){u[20]=compositeScene.width;u[21]=compositeScene.height;u[22]=routeGlyphSharesDisplay?1:0;}
    device.queue.writeBuffer(routeCompositeGlobalsBuffer,0,u);
    const pass=encoder.beginRenderPass({label:"Completed base route glass + authored foreground",
      colorAttachments:[{view:compositeScene.createView({baseMipLevel:0,mipLevelCount:1}),
      loadOp:"clear",clearValue:[0,0,0,1],storeOp:"store"}]});
    pass.setPipeline(compositeBackdropPipeline);pass.setBindGroup(0,compositeBackdropGroup);pass.draw(3);
    const clip=projectCloseClip(panes);
    if(clip)pass.setScissorRect(...clip);
    audit.projectCloseClipFraction=clip?clip[2]*clip[3]/(compositeScene.width*compositeScene.height):1;
    drawRoutePanes(pass,true);pass.end();mipComposite(encoder,compositeScene,compositeMips);
    const source=view=>({view,underlayGroups:new Map(),displayGroups:new Map()});
    routeLayerSources.set(routeActiveLayers[0],source(compositeSceneView));
    if(routeActiveLayers.length>1){
      if(!secondRouteScene){
        secondRouteScene=rgba16Texture(device,compositeScene.width,compositeScene.height);
        secondRouteMips=[];
        for(let level=1;level<secondRouteScene.mipLevelCount;level++)secondRouteMips.push(device.createBindGroup({layout:mipPipeline.getBindGroupLayout(0),entries:[
          {binding:0,resource:secondRouteScene.createView({baseMipLevel:level-1,mipLevelCount:1})},
          {binding:1,resource:secondRouteScene.createView({baseMipLevel:level,mipLevelCount:1})}]}));
        secondRouteCopyGroup=device.createBindGroup({layout:compositeBackdropPipeline.getBindGroupLayout(0),entries:[{binding:0,resource:compositeSceneView}]});
      }
      const upper=encoder.beginRenderPass({label:"Complete intermediate glass + foreground",
        colorAttachments:[{view:secondRouteScene.createView({baseMipLevel:0,mipLevelCount:1}),loadOp:"clear",clearValue:[0,0,0,1],storeOp:"store"}]});
      upper.setPipeline(compositeBackdropPipeline);upper.setBindGroup(0,secondRouteCopyGroup);upper.draw(3);
      drawRouteLayer(upper,routeActiveLayers[0],true);upper.end();mipComposite(encoder,secondRouteScene,secondRouteMips);
      routeLayerSources.set(routeActiveLayers[1],source(secondRouteScene.createView()));
    }else if(secondRouteScene){
      secondRouteScene.destroy();secondRouteScene=null;secondRouteMips=[];secondRouteCopyGroup=null;
    }
    if(audit.dropdownGlass?.visible.length)audit.dropdownGlass.compositeFrames=++dropdownCompositeFrames;
    audit.sourceComposition.completedLayers=[...routeActiveLayers];
    if(continuous)audit.routeCompositeLattice={width:compositeScene.width,height:compositeScene.height,referenceIcons:referenceIconData.filter((_,i)=>i%20===19).filter(v=>v!==0).length,referenceGlyph:!!referenceGlyphTexture};
  }
  // Independent natural-size glyph input, shared clock pipeline and source.
  // Hover/press changes only the geometry scale and one optical gain lane.
  // Never reconstruct contours or upload alpha for an interaction frame.
  let studioScreenBrand=null,routeScreen=null,routeReferenceScreen=null;const extraClocks=new Map();let extraGroups=new Map();
  function syncStudioScreen(owner,previous){
    if(!owner)return null;
    const geometry=framePaneGeometry.get(owner);
    return makeStudioScreenClock(device,owner,previous,{dpr,scale:projectHeadingScale(owner,geometry?.style),sceneTop,physicalWidth,physicalHeight,continuous,geometry});
  }
  function syncExtraClocks(panes){
    if(!rendererDesign.mosaic(document.body))return;
    let changed=false;const retired=[];
    for(const [owner,clock] of extraClocks){if(!panes.includes(owner)){extraClocks.delete(owner);owner.removeAttribute("data-glass-text-ready");retired.push(clock.texture);changed=true;}}
    for(const owner of panes.filter(n=>n.hasAttribute("data-studio-extra-clock"))){
      const previous=extraClocks.get(owner);
      try{const next=syncStudioScreen(owner,previous);if(!next){owner.removeAttribute("data-glass-text-ready");if(previous){extraClocks.delete(owner);retired.push(previous.texture);changed=true;}continue;}
        extraClocks.set(owner,next);owner.dataset.glassTextReady="";
        if(previous?.texture!==next.texture){changed=true;if(previous)retired.push(previous.texture);}
      }catch(error){owner.removeAttribute("data-glass-text-ready");if(previous){extraClocks.delete(owner);retired.push(previous.texture);changed=true;}console.warn("Studio corner clock",String(error));}
    }
    if(changed)rebindGlassGroups();
    for(const texture of retired)texture.destroy();
  }
  function syncStudioProjectsClock(panes){
    const owner=panes.find(node=>node.hasAttribute("data-studio-projects-clock")&&!rendererProfile.canvasWindowSurface?.(node));
    if(!owner){studioClock?.owner?.removeAttribute("data-glass-text-ready");if(studioClock)studioClock.owner=null;audit.studioProjectsClock=null;return;}
    if(rendererDesign.mosaic(document.body)){
      try{const next=syncStudioScreen(owner,studioClock);if(!next){owner.removeAttribute("data-glass-text-ready");if(studioClock)studioClock.owner=null;audit.studioProjectsClock=null;return;}
      if(next!==studioClock){const old=studioClock?.texture;studioClock=next;if(old!==next.texture){rebindGlassGroups();old?.destroy();}}
      owner.dataset.glassTextReady="";audit.studioProjectsClock={...studioClock.receipt};return;
      }catch(error){owner.removeAttribute("data-glass-text-ready");if(studioClock)studioClock.owner=null;audit.studioProjectsClock=null;console.warn("Studio destination clock:",String(error));return;}
    }
    const style=framePaneGeometry.get(owner)?.style||getComputedStyle(owner),naturalWidth=parseFloat(style.width),naturalHeight=parseFloat(style.height);
    const text=owner.textContent;
    if(!(naturalWidth>0&&naturalHeight>0)||!text.trim()){owner.removeAttribute("data-glass-text-ready");if(studioClock)studioClock.owner=null;audit.studioProjectsClock=null;return;}
    const key=JSON.stringify([text,naturalWidth,naturalHeight,dpr,style.fontFamily,style.fontSize,style.fontWeight,style.fontStyle,style.letterSpacing,style.lineHeight,style.direction,style.fontKerning,style.getPropertyValue("--studio-embolden"),document.fonts?.status]);
    if(studioClock?.key===key){
      studioClock.owner=owner;if(!owner.hasAttribute("data-glass-text-ready"))owner.dataset.glassTextReady="";
      if(!audit.studioProjectsClock)audit.studioProjectsClock={...studioClock.receipt};return;
    }
    const start=performance.now();
    try{
      const width=clockInkWidth(naturalWidth,measureClockInkRight(text,style),dpr),height=Math.max(1,Math.ceil(naturalHeight*dpr));
      if(width>device.limits.maxTextureDimension2D||height>device.limits.maxTextureDimension2D)throw Error("Studio clock glyph extent");
      const candidate=style.getPropertyValue("--studio-embolden")==="1"?null:continuous?.homeClock(text,style,width,height,dpr),vector=candidate?.index?candidate:null;
      const reuseCoverage=studioClock?.coverageKey===key&&studioClock.format===(vector?"r8unorm":"rgba16float");
      const raster=reuseCoverage?{filled:studioClock.receipt.coverage}:vector?rasterClockAlpha(text,style,width,height,dpr):rasterClockText(text,style,width,height,dpr);
      if(!raster)throw Error("Studio clock glyph coverage unavailable");
      const format=vector?"r8unorm":"rgba16float",old=studioClock?.texture;
      const reuse=old&&studioClock.format===format&&(vector?old.width>=width&&old.height>=height:old.width===width&&old.height===height);
      const texture=reuse?old:device.createTexture({label:"Studio See Projects clock glyph input",size:[width,height],format,usage:glyphUsage});
      if(!reuseCoverage){device.queue.writeTexture({texture},vector?raster.alpha:raster.pixels,{bytesPerRow:width*(vector?1:8),rowsPerImage:height},[width,height]);studioClockUploads++;}
      studioClock={owner,key,coverageKey:key,texture,format,width,height,vector};
      if(!vector)studioClockBuilds++;else studioClockBuilds=vector.geometryBuilds;
      if(!reuse){rebindGlassGroups();old?.destroy();}
      owner.dataset.glassTextReady="";
      studioClock.receipt={material:"clock-text",pipeline:"shared-webgpu-glassPipeline",vector:!!vector,referenceSize:vector?.referenceSize??null,referenceFallback:vector?.referenceFallback??false,geometryPending:!!candidate?.pending,geometryBuilds:studioClockBuilds,maskUploads:studioClockUploads,width,height,fontSize:parseFloat(style.fontSize),layoutWidth:naturalWidth,layoutHeight:naturalHeight,maskDpr:dpr,coverage:raster.filled,prepMs:performance.now()-start,scale:1,glow:0};
      audit.studioProjectsClock={...studioClock.receipt};
    }catch(error){owner.removeAttribute("data-glass-text-ready");if(studioClock)studioClock.owner=null;audit.studioProjectsClock=null;console.warn("Studio See Projects clock:",String(error));}
  }
  function syncGlassTextMask(panes){
    const title=panes.find(node=>node.hasAttribute("data-glass-text")&&!node.hasAttribute("data-studio-projects-clock"));
    if(glyphMaskOwner&&glyphMaskOwner!==title)glyphMaskOwner.removeAttribute("data-glass-text-ready");
    glyphMaskOwner=null;if(!title)return;
    if(rendererDesign.enabled&&title.id!=="dashboard-title"){
      try{
        const geometry=framePaneGeometry.get(title);
        const options={dpr,scale:projectHeadingScale(title,geometry?.style),sceneTop:authOriginTop(),physicalWidth,physicalHeight:physicalAuthHeight,continuous,geometry};
        const next=makeStudioScreenClock(device,title,routeScreen?.texture===glyphMaskTexture?routeScreen:null,options);
        if(!next){title.removeAttribute("data-glass-text-ready");audit.projectTitleMask=null;return;}
        const ref=continuous?makeStudioScreenClock(device,title,routeReferenceScreen,{...options,dpr:sourceDpr,sceneTop,physicalWidth:sourceWidth,physicalHeight:sourceHeight,continuous:null}):null;
        const old=glyphMaskTexture,oldRef=referenceGlyphTexture;
        routeScreen=next;routeReferenceScreen=ref;
        glyphMaskTexture=next.texture;referenceGlyphTexture=ref?.texture??null;
        glyphMaskOwner=title;glyphMaskKey=next.key;glyphMaskGeometryKey="";
        glyphMaskDimensions=[next.width,next.height];glyphVectorIndex=next.vector?.index??0;glyphHomeContinuous=false;
        title.dataset.glassTextReady="";
        audit.projectTitleMask={...next.receipt,text:title.hasAttribute("data-project-detail-clock")?[...title.querySelectorAll(".project-showcase-title-line")].map(n=>n.textContent).join("\n"):title.textContent,owner:"route-heading",source:"destination-pixel browser coverage",vectorOptics:!!next.vector,sdfBits:32,reference:ref?{...ref.receipt}:null};
        if(old!==next.texture||oldRef!==referenceGlyphTexture){
          rebindGlassGroups();
          if(old!==next.texture){if(studioScreenBrand?.texture===old)studioScreenBrand=null;old?.destroy();}
          if(oldRef&&oldRef!==referenceGlyphTexture)oldRef.destroy();
        }
        return;
      }catch(error){title.removeAttribute("data-glass-text-ready");audit.projectTitleMask=null;console.warn("Public destination title:",String(error));return;}
    }
    if(rendererDesign.mosaic(document.body)&&title.id==="dashboard-title"){
      try{const next=syncStudioScreen(title,studioScreenBrand);if(!next){title.removeAttribute("data-glass-text-ready");return;}
      if(next!==studioScreenBrand){const old=glyphMaskTexture;studioScreenBrand=next;glyphMaskTexture=next.texture;if(old!==next.texture){rebindGlassGroups();old?.destroy();}}
      glyphMaskOwner=title;glyphMaskDimensions=[next.width,next.height];glyphVectorIndex=next.vector?.index??0;glyphHomeContinuous=false;title.dataset.glassTextReady="";
      audit.projectTitleMask={...next.receipt,text:title.textContent,owner:"home-brand",source:"destination-pixel browser coverage",vectorOptics:!!next.vector,sdfBits:32};return;
      }catch(error){title.removeAttribute("data-glass-text-ready");console.warn("Studio destination title:",String(error));return;}
    }
    const measured=framePaneGeometry.get(title),style=measured?.style||getComputedStyle(title),rect=measured?.rect||title.getBoundingClientRect();
    const headingScale=projectHeadingScale(title,style);
    // Read the untransformed CSS box, not a succession of resampled glyphs.
    const naturalWidth=title.dataset.publicProjectGlass==="title"||title.id==="dashboard-title"&&title.hasAttribute("data-mosaic-interaction")?parseFloat(style.width):rect.width;
    const naturalHeight=title.dataset.publicProjectGlass==="title"||title.id==="dashboard-title"&&title.hasAttribute("data-mosaic-interaction")?parseFloat(style.height):rect.height;
    let width=Math.max(1,Math.ceil(naturalWidth*dpr));
    const height=Math.max(1,Math.ceil(naturalHeight*dpr)),detailClock=title.hasAttribute("data-project-detail-clock");
    const text=detailClock?[...title.querySelectorAll(".project-showcase-title-line")].map(n=>n.textContent).join("\n"):title.textContent||"";
    const homeBrand=title.id==="dashboard-title";
    if(!text.trim()){title.removeAttribute("data-glass-text-ready");return;}
    const geometrySignature=JSON.stringify([text,width,height,dpr,style.fontFamily,style.fontSize,
      style.fontWeight,style.fontStyle,style.letterSpacing,style.lineHeight,style.direction,style.fontKerning,style.getPropertyValue("--studio-embolden"),document.fonts?.status]);
    // The finite clock field is entirely title-local: translation and pixel
    // phase do not enter its rasterization. Do not regenerate it or retry
    // an ineligible vector reconstruction just because the window moved.
    if((!glyphVectorIndex||glyphHomeContinuous)&&geometrySignature===glyphMaskGeometryKey){
      glyphMaskOwner=title;if(!title.hasAttribute("data-glass-text-ready"))title.dataset.glassTextReady="";
      audit.titlePositionOnlyReuses=(audit.titlePositionOnlyReuses||0)+1;return;
    }
    const layout=continuous?.titleAvailable?makeLayoutData(title,dpr,homeBrand?sceneTop:authOriginTop(),measured):null;
    const phase=layout&&headingScale===1?layout.slice(0,2).map(v=>{const n=.5-Math.fround(v);return n-Math.floor(n);}):[.5,.5];
    const signature=geometrySignature+JSON.stringify(phase);
    if(signature===glyphMaskKey){
      glyphMaskOwner=title;if(!title.hasAttribute("data-glass-text-ready"))title.dataset.glassTextReady="";return;
    }
    // Measure only when the geometry/phase requires a new mask. Home's
    // large negatively tracked wordmark can overhang its CSS advance.
    if(homeBrand||detailClock)width=clockInkWidth(naturalWidth,measureClockInkRight(text,style),dpr);
    if(width>device.limits.maxTextureDimension2D||height>device.limits.maxTextureDimension2D){
      title.removeAttribute("data-glass-text-ready");return;
    }
    try{
      // Registered clock headings use persistent continuous geometry.
      // The actual-size browser coverage texture is NOT an optical field.
      const homeVector=style.getPropertyValue("--studio-embolden")==="1"?null:continuous?.homeClock(text,style,width,height,dpr,detailClock);
      if(homeVector?.index){
        const raster=rasterClockAlpha(text,style,width,height,dpr);
        if(raster){
          const previous=glyphMaskTexture;
          const texture=glyphHomeContinuous&&previous.width>=width&&previous.height>=height?previous:device.createTexture({
            label:"Clock browser coverage only",size:[width,height],format:"r8unorm",usage:glyphUsage});
          device.queue.writeTexture({texture},raster.alpha,{bytesPerRow:width,rowsPerImage:height},[width,height]);
          // The fixed-density route underlay uses the same vector geometry
          // in display coordinates, with independent browser alpha on its
          // own sample lattice. No distance field is generated for either.
          if(!homeBrand){
            const rw=detailClock?clockInkWidth(naturalWidth,measureClockInkRight(text,style),sourceDpr):Math.max(1,Math.ceil(naturalWidth*sourceDpr)),rh=Math.max(1,Math.ceil(naturalHeight*sourceDpr));
            const rk="clock-alpha:"+JSON.stringify([text,rw,rh,style.fontFamily,style.fontSize,style.fontWeight,style.fontStyle,style.letterSpacing,style.lineHeight,style.direction,style.fontKerning,style.getPropertyValue("--studio-embolden"),document.fonts?.status]);
            if(rk!==referenceGlyphKey){
              const ref=dpr===sourceDpr&&width===rw&&height===rh?raster:rasterClockAlpha(text,style,rw,rh,sourceDpr);
              if(!ref)throw Error("Clock reference alpha unavailable");
              const old=referenceGlyphTexture;
              referenceGlyphTexture=device.createTexture({label:"Clock route reference coverage only",size:[rw,rh],format:"r8unorm",usage:glyphUsage});
              device.queue.writeTexture({texture:referenceGlyphTexture},ref.alpha,{bytesPerRow:rw,rowsPerImage:rh},[rw,rh]);
              referenceGlyphKey=rk;
              rebindGlassGroups();old?.destroy();
            }
          }
          glyphMaskTexture=texture;glyphVectorIndex=homeVector.index;glyphHomeContinuous=true;glyphVectorPhase=phase;
          glyphMaskKey=signature;glyphMaskGeometryKey=geometrySignature;glyphMaskDimensions=[width,height];glyphMaskOwner=title;
          if(previous!==texture){rebindGlassGroups();previous.destroy();}
          if(glyphAlphaTexture&&glyphAlphaTexture!==previous)glyphAlphaTexture.destroy();
          glyphAlphaTexture=null;glyphAlphaKey="";
          if(!title.hasAttribute("data-glass-text-ready"))title.dataset.glassTextReady="";
          audit.projectTitleMask={text,owner:homeBrand?"home-brand":"route-heading",source:"persistent browser-local vector geometry and actual-size coverage",width,height,nonzeroPixels:raster.filled,shaderTag:-8,material:"clock-text",sdfBits:32,distanceRange:null,vectorOptics:true,vectorCurves:homeVector.curves,titleMode:homeBrand?"home-continuous":"clock-continuous",localEvidence:homeVector,pipeline:"shared-webgpu-glassPipeline",nativeEvidence:"2f4217b4530654e6e9fd432c9834528c0fdd2e89"};
          return;
        }
      }
      if(!homeVector?.pending&&glyphVectorIndex&&glyphAlphaTexture&&glyphAlphaKey===geometrySignature&&continuous?.titleAvailable){
        const next=continuous.titleField(text,style,width,height,dpr,glyphAlphaTexture,phase,glyphMaskTexture);
        if(next&&next.texture===glyphMaskTexture){glyphVectorPhase=phase;glyphMaskKey=signature;glyphMaskOwner=title;if(!title.hasAttribute("data-glass-text-ready"))title.dataset.glassTextReady="";return;}
      }
      const raster=continuous?.rasterTitle(text,style,width,height,dpr)||rasterClockText(text,style,width,height,dpr);
      // Home title is never sampled by an upper route layer: the Home
      // composite draws only the moving squares. Build the separate optical
      // reference glyph only for an actual route heading.
      if(continuous&&!homeBrand){const rw=Math.max(1,Math.ceil(naturalWidth*sourceDpr)),rh=Math.max(1,Math.ceil(naturalHeight*sourceDpr));const rk=JSON.stringify([text,rw,rh,style.fontFamily,style.fontSize,style.fontWeight,style.fontStyle,style.letterSpacing,style.lineHeight,style.direction,style.fontKerning,style.getPropertyValue("--studio-embolden"),document.fonts?.status]);if(rk!==referenceGlyphKey){const ref=dpr===sourceDpr&&width===rw&&height===rh?raster:(continuous?.rasterTitle(text,style,rw,rh,sourceDpr)||rasterClockText(text,style,rw,rh,sourceDpr));if(ref){const previous=referenceGlyphTexture;referenceGlyphTexture=device.createTexture({label:"Fixed logical title coverage and fallback field",size:[rw,rh,1],format:"rgba16float",usage:glyphUsage});device.queue.writeTexture({texture:referenceGlyphTexture},ref.pixels,{bytesPerRow:rw*8,rowsPerImage:rh},[rw,rh,1]);referenceGlyphKey=rk;rebindGlassGroups();previous?.destroy();}}}
      if(!raster){title.removeAttribute("data-glass-text-ready");return;}
      const resized=width!==glyphMaskDimensions[0]||height!==glyphMaskDimensions[1]||glyphVectorIndex>0,previous=glyphMaskTexture;
      const texture=resized?device.createTexture({label:"Native clock text: 10-bit SDF, normals and full-pixel glyph coverage",
        size:[width,height,1],format:"rgba16float",usage:glyphUsage}):previous;
      const pixels=raster.pixels;
      device.queue.writeTexture({texture},pixels,{offset:0,bytesPerRow:width*8,rowsPerImage:height},{width,height,depthOrArrayLayers:1});
      let vector=null;
      if(!homeVector?.pending&&continuous?.titleAvailable)vector=continuous.titleField(text,style,width,height,dpr,texture,phase,glyphVectorIndex?previous:null);
      glyphMaskTexture=vector?.texture||texture;glyphVectorIndex=vector?.index||0;glyphVectorPhase=phase;glyphHomeContinuous=false;
      glyphMaskKey=signature;glyphMaskGeometryKey=geometrySignature;glyphMaskDimensions=[width,height];glyphMaskOwner=title;
      audit.titleRasterBuilds=(audit.titleRasterBuilds||0)+1;
      if(glyphMaskTexture!==previous){rebindGlassGroups();if(previous!==texture||!vector)previous.destroy();}
      if(glyphAlphaTexture&&glyphAlphaTexture!==texture)glyphAlphaTexture.destroy();
      glyphAlphaTexture=vector?texture:null;glyphAlphaKey=vector?geometrySignature:"";
      if(!title.hasAttribute("data-glass-text-ready"))title.dataset.glassTextReady="";
      audit.projectTitleMask={text,owner:homeBrand?"home-brand":"route-heading",source:"computed-font contour and alpha only; no DOM or wallpaper capture",
        width,height,nonzeroPixels:raster.filled,shaderTag:-8,material:"clock-text",sdfBits:vector?32:10,distanceRange:vector?null:[-24,1],vectorOptics:!!vector,vectorCurves:vector?.curves||0,titleMode:continuous?.titleMode||"system",localEvidence:vector?.localEvidence,
        pipeline:"shared-webgpu-glassPipeline",nativeEvidence:"2f4217b4530654e6e9fd432c9834528c0fdd2e89"};
    }catch(error){title.removeAttribute("data-glass-text-ready");console.warn("Glass heading contour:",String(error));}
  }
  function paintAuthPanes(panes){
    activeRoutePaneCount=panes.length;
    framePaneGeometry.clear();
    for(const node of panes){
      if(!node||node.hidden)continue;
      const style=getComputedStyle(node);
      if(style.display!=="none")framePaneGeometry.set(node,{style,rect:node.getBoundingClientRect()});
    }
    const scheme=authGlassScheme();
    const projectRoot=document.querySelector(".public-projects-root");
    const projects=Boolean(projectRoot);
    const homeCtas=panes[0]?.hasAttribute("data-home-cta-glass")===true||rendererDesign.mosaic(document.body)&&panes.some(n=>n.id==="dashboard-title"||n.hasAttribute("data-canvas-specimen"));
    const homeGroupOpacity=homeCtas?Math.max(0,Math.min(1,
      Number.parseFloat(getComputedStyle(rendererDesign.enabled?document.querySelector(".cta6-bottom-action"):panes[0].parentElement).opacity)||0)):1;
    syncGlassTextMask(panes);
    syncStudioProjectsClock(panes);syncExtraClocks(panes);
    const dismissAt=Number.parseFloat(projectRoot?.dataset.projectHeaderDismissAt);
    const projectDismissElapsed=Number.isFinite(dismissAt)?
      Math.max(0,performance.now()-dismissAt):-1;
    let projectHeaderDissolve=0;
    const card=panes[0];
    const opacity=card?Math.max(0,Math.min(1,
      Number.parseFloat(getComputedStyle(card).opacity)||0)):0;
    const roles=[];
    // Read the live Framer Motion rect, not an image capture. The shader
    // handles geometry optics, tint and interaction for all instances.
    for(let i=0;i<AUTH_PANE_CAPACITY;i++){
      const slot=tileCount+i,p=slot*TILE_FLOATS,node=panes[i];
      // Filtering uses the genuine HTML hidden state. Skip these panes
      // rather than emitting stray 1px refracting quads at the origin.
      const geometry=framePaneGeometry.get(node),computed=geometry?.style;
      if(!node||node.hidden||!geometry||computed.display==="none"){
        tileData.fill(0,p,p+TILE_FLOATS);
        tileData[p]=-100000;tileData[p+1]=-100000;
        tileData[p+2]=1;tileData[p+3]=1;
        tileData[p+5]=-2;tileData[p+7]=4;
        cornerInert[slot]=1;
        continue;
      }
      tileData.set(makeLayoutData(node,dpr,homeCtas?sceneTop:authOriginTop(),geometry),p);
      const canvasWindow=rendererProfile.canvasWindowSurface?.(node);
      if(canvasWindow){
        // Library-resolved shape descriptor, mapped to actual physical pixels.
        const z=tileData[p+2]/canvasWindow.width;
        tileData[p+4]=canvasWindow.radius*z;tileData[p+7]=canvasWindow.renderMode;
        tileData.set(canvasWindow.cornerLanes.map(r=>r*z),p+8);
      }
      // Per-surface finite Blur/LOD word is owned by makeLayoutData.
      // Never override a capsule/card with the first square's word.
      // A negative delay selects the route pane's Motion-owned geometry.
      // Face color MUST remain the squares' material, controlled by the
      // shared tint state rather than the page's unrelated UI color mode.
      // Only the sign-in controls' neutral pigment film varies by role.
      // Every pane retains the exact shared square glass optics and hover.
      tileData[p+5]=authPaneMaterialTag(node);
      // Clock-text has no rounded-rectangle radius; its unused radius lane
      // transports only the live geometric scale of the heading.
      if(node.hasAttribute("data-glass-text"))tileData[p+4]=projectHeadingScale(node,computed);
      // Preserve the actual DOM left edge; the raster extent, not the
      // rounded CSS advance, owns the Home clock's optical draw bounds.
      if((node.id==="dashboard-title"||node.hasAttribute("data-project-detail-clock"))&&node===glyphMaskOwner){
        const scale=node.id==="dashboard-title"&&node.hasAttribute("data-mosaic-interaction")?projectHeadingScale(node):1;
        tileData[p+2]=glyphMaskDimensions[0]*scale;
        tileData[p+3]=glyphMaskDimensions[1]*scale;
      }
      if(node===studioClock?.owner){
        const scale=projectHeadingScale(node,computed);
        tileData[p+2]=studioClock.width*scale;tileData[p+3]=studioClock.height*scale;
        audit.studioProjectsClock.scale=scale;
        audit.studioProjectsClock.slot=i;
      }
      const screenClock=node===studioClock?.owner?studioClock:node===glyphMaskOwner?studioScreenBrand:extraClocks.get(node);
      if(extraClocks.has(node)){const z=projectHeadingScale(node);tileData[p+2]=screenClock.width*z;tileData[p+3]=screenClock.height*z;screenClock.receipt.slot=i;screenClock.receipt.scale=z;}
      if(node===glyphMaskOwner&&node===routeScreen?.owner){
        const r=routeScreen.region,z=projectHeadingScale(node);
        tileData[p]+=r.shift[0];tileData[p+1]+=r.shift[1];
        tileData[p+2]=routeScreen.width*z;tileData[p+3]=routeScreen.height*z;
      }
      if(rendererDesign.mosaic(document.body)&&screenClock?.region&&node!==routeScreen?.owner){tileData[p]+=screenClock.region.shift[0];tileData[p+1]+=screenClock.region.shift[1];}
      const studioNavPane=node.hasAttribute("data-studio-sidebar-toggle");
      const paneOpacity=studioNavPane?Math.max(0,Math.min(1,Number.parseFloat(computed.opacity)||0)):node.hasAttribute("data-glass-text")&&node!==glyphMaskOwner&&node!==studioClock?.owner&&!extraClocks.has(node)?0:(node.hasAttribute("data-glass-dropdown")||node.hasAttribute("data-glass-text"))?Math.max(0,Math.min(1,
        Number.parseFloat(computed.opacity)||0)):homeCtas?
        homeGroupOpacity*Math.max(0,Math.min(1,
          Number.parseFloat(computed.opacity)||0)):
        projects?Math.max(0,Math.min(1,
          Number.parseFloat(computed.opacity)||0)):opacity;
      const homeBrand=homeCtas&&node.id==="dashboard-title";
      tileData[p+18]=paneOpacity*(homeBrand?Math.max(0,Math.min(1,Number.parseFloat(getComputedStyle(node.parentElement).opacity)||0)):node.hasAttribute("data-project-detail-clock")?Math.max(0,Math.min(1,Number.parseFloat(getComputedStyle(node.closest(".project-detail-hero")).opacity)||0)):node===studioClock?.owner||extraClocks.has(node)?homeGroupOpacity:1);tileData[p+19]=0;
      if(homeCtas&&!homeBrand&&node.hasAttribute("data-home-cta-glass")&&!touchCtaPaint.matches){
        // At rest the black DOM button completely owns its paint. A GPU
        // pane beneath it can leak a subpixel rim where WebKit's compositor
        // rounds the two surfaces differently. Fade that rim in only when
        // the shared tint transition begins; preserve full hover optics.
        const reveal=Math.max(0,Math.min(1,(Number.parseFloat(computed.getPropertyValue("--home-cta-tint"))||0)/.04));
        tileData[p+18]*=reveal;
      }
      if(homeBrand){
        const routeElapsed=audit.track?.dismissElapsed??-1;
        const elapsed=routeElapsed>=0
          ? routeElapsed+(restoreStart===null&&dismissStart!==null?brandDismissOffset:0)
          : brandEntryCancelled?0:clockEntryDismissElapsed(introStart===null?null:performance.now()-introStart,reducedMotion.matches);
        const progress=tileDismissProgress(elapsed,0,5);
        const drift=tileDismissDrift(progress,0,5,tileData[p],tileData[p+2],physicalWidth,dpr);
        tileData[p]+=drift.x*dpr;tileData[p+1]+=drift.y*dpr;
        tileData[p+19]=progress;
      }
      const projectRole=node.dataset.publicProjectGlass;
      const paneDismissElapsed=projectDismissElapsed;
      // Studio notification poses already own the DOM rect and opacity.
      // Only actual project header exits use the old Mosaic dissipation.
      if(projects&&!studioNavPane&&!node.hasAttribute("data-lp26-notification-close")&&paneDismissElapsed>=0&&
         PROJECT_HEADER_DISMISS_ROLES.has(projectRole)){
        // Reuse the HOMEPAGE SQUARES' exact finite optical dissipation
        // progress, local drift, expansion, icon fade and blur. The shader
        // consumes motion.w and its existing SDF/noise/fringe math unchanged.
        const col=i%11;
        const progress=reducedMotion.matches?1:
          tileDismissProgress(paneDismissElapsed,0,col);
        const drift=tileDismissDrift(progress,0,col,
          tileData[p],tileData[p+2],physicalWidth,dpr);
        tileData[p]+=drift.x*dpr;
        tileData[p+1]+=drift.y*dpr;
        tileData[p+19]=progress;
        projectHeaderDissolve=Math.max(projectHeaderDissolve,progress);
        const alpha=tileDismissIconOpacity(progress);
        const blur=tileDismissBlur(progress);
        const scale=tileDismissScale(progress);
        for(const glyph of node.querySelectorAll("svg")){
          if(projectRole==="filter"&&glyph.hasAttribute("data-filter-exit-glyph")){
            // No CSS filter, opacity, transform, or promoted SVG child.
            // Zoom the viewBox about its center and fade the single stroke
            // directly, on the same optical dismissal clock.
            const w=24/scale.x,h=24/scale.y;
            glyph.setAttribute("viewBox",[(24-w)/2,(24-h)/2,w,h].join(" "));
            glyph.querySelector("path")?.setAttribute("stroke-opacity",alpha.toFixed(5));
            continue;
          }
          // A closed filter's up-arrow must STAY hidden. Capture its
          // pre-dismiss base alpha before touching any inline style.
          if(!glyph.hasAttribute("data-project-dismiss-base-alpha")){
            const base=Number.parseFloat(getComputedStyle(glyph).opacity);
            glyph.dataset.projectDismissBaseAlpha=String(Number.isFinite(base)?base:1);
          }
          const base=Number.parseFloat(glyph.dataset.projectDismissBaseAlpha);
          const nextOpacity=(base*alpha).toFixed(5);
          // The filter has three independently transformed SVG paths.
          // WebKit can paint a magenta intermediate filter texture when
          // this nested vector layer is blurred while dissolving. Keep
          // its exact opacity/scale curve, but do not filter the SVG.
          const nextBlur=progress>0&&projectRole!=="filter"?"blur("+blur.toFixed(3)+"px)":"";
          const nextScale="scale("+scale.x.toFixed(5)+","+scale.y.toFixed(5)+")";
          if(glyph.style.opacity!==nextOpacity)glyph.style.opacity=nextOpacity;
          if(glyph.style.filter!==nextBlur)glyph.style.filter=nextBlur;
          if(glyph.style.transform!==nextScale)glyph.style.transform=nextScale;
        }
      }
      if(projects&&projectRole==="expand-close"&&node.hasAttribute("data-project-close-dismissing")){
        const progress=reducedMotion.matches?1:Math.max(0,Math.min(1,
          Number.parseFloat(computed.getPropertyValue("--project-close-dissolve"))||0));
        const drift=tileDismissDrift(progress,0,5,tileData[p],tileData[p+2],physicalWidth,dpr);
        const size=Math.min(tileData[p+2],tileData[p+3])/(120*dpr);
        tileData[p]+=drift.x*dpr*size;
        tileData[p+1]+=drift.y*dpr*size;
        tileData[p+19]=progress;
      }
      if(projects&&projectRole==="card"){
        const cardDismissStart=Number.parseFloat(node.dataset.projectCardDismissAt);
        const cardRestoreStart=Number.parseFloat(node.dataset.projectCardRestoreAt);
        const cardRestoreFrom=Number.parseFloat(node.dataset.projectCardRestoreFrom);
        const opticalColumn=Number.parseInt(node.dataset.projectCardOpticalColumn,10);
        // Paired outgoing and incoming panes MUST use the same slight
        // per-column optical jitter; list-index jitter differs after ghosts
        // are appended and otherwise causes visible reappearance asynchrony.
        const col=Number.isInteger(opticalColumn)&&opticalColumn>=0&&
          opticalColumn<=10?opticalColumn:i%11;
        const now=performance.now();
        // A pending restore remains optically invisible until its clock
        // starts; never expose a solid ghost before the X reversal reaches it.
        const restoring=Number.isFinite(cardRestoreStart);
        const dismissing=!restoring&&Number.isFinite(cardDismissStart)&&now>=cardDismissStart;
        const foreground=node.querySelector(".project-showcase-content");
        if(restoring||dismissing){
          const elapsed=now-(restoring?cardRestoreStart:cardDismissStart);
          const progress=reducedMotion.matches?(restoring?0:1):
            restoring?tileDismissProgress(Math.max(0,
              (Number.isFinite(cardRestoreFrom)?cardRestoreFrom:DISMISS_MS)-
              Math.max(0,elapsed)),0,col):
              tileDismissProgress(elapsed,0,col);
          // Project cards use precisely the square's WGSL decoherence and
          // tile.motion.w, with no copied shader or CSS optical layer.
          const drift=tileDismissDrift(progress,0,col,
            tileData[p],tileData[p+2],physicalWidth,dpr);
          tileData[p]+=drift.x*dpr;
          tileData[p+1]+=drift.y*dpr;
          tileData[p+19]=progress;
          if(foreground){
            const opacity=String(tileDismissIconOpacity(progress));
            const filter=progress>0?"blur("+tileDismissBlur(progress).toFixed(3)+"px)":"";
            if(foreground.style.opacity!==opacity)foreground.style.opacity=opacity;
            if(foreground.style.filter!==filter)foreground.style.filter=filter;
          }
        }else if(foreground){
          // The same DOM card is recycled after every cascade. No inline
          // optical artifacts may survive its arrival or a route exit.
          if(foreground.style.opacity)foreground.style.removeProperty("opacity");
          if(foreground.style.filter)foreground.style.removeProperty("filter");
        }
      }
      cornerInert[slot]=paneOpacity<.025||tileData[p+19]>=1||node.hasAttribute("data-glass-text")||
        (projects&&(node.matches(".project-showcase-dissolve-ghost,.is-contracting")||computed.pointerEvents==="none"))?1:0;
      roles.push(homeCtas?"home-cta-"+i:
        projects?node.dataset.publicProjectGlass:
        node.hasAttribute("data-auth-glass-card")?"card":
        node.classList.contains("auth3-back-link")?"back":
        node.hasAttribute("data-auth-glass-submit")?"submit":"control");
    }
    interaction.retargetRects(tileData,cornerInert);
    if(projects&&pointer.enabled)authHover.reproject(pointer.x*dpr,(pointer.y-authOriginTop())*dpr);
    authHover.retargetRects(tileData,tileCount,cornerInert,
      projects||homeCtas||card?.hasAttribute("data-glass-dropdown")?"independent":"nested",projects?panes:null);
    if(homeCtas){
      audit.homeCtaGlass={renderer:"shared-webgpu-glassPipeline",
        materialTag:-9,face:"shared-per-surface-Clear",count:panes.filter(node=>node.hasAttribute("data-home-cta-glass")).length,roles:roles.slice(0,3),
        brandSlot:panes.findIndex(node=>node.id==="dashboard-title"),
        brandGlyphGlass:glyphMaskOwner?.id==="dashboard-title",
        brandDismiss:panes.some(node=>node.id==="dashboard-title")?tileData[(tileCount+panes.findIndex(node=>node.id==="dashboard-title"))*TILE_FLOATS+19]:null,
        tintModel:"shared-square-film",tintFilmStrength:0.25,
        pressLightGain:GLASS_INTERACTION.pressLight,
        geometry:"oracle-finite-per-surface-min-dimension",
        layers:PUBLIC_HOME_GLASS_LAYERS.map(x=>({...x})),
        backdrop:"GPU-composited-moving-squares",
        compositeFrames:homeCompositeFrames,
        liveGeometry:true,capsules:panes.filter(node=>node.hasAttribute("data-home-cta-glass")).map((node,i)=>{
          const p=(tileCount+i)*TILE_FLOATS;
          return {width:tileData[p+2]/dpr,height:tileData[p+3]/dpr,
            radius:tileData[p+4]/dpr,renderMode:tileData[p+7],
            nativeClear:projectFiniteNativeClearGlass(
              tileData[p+2]/dpr,tileData[p+3]/dpr),
            content:surfaceContentFromElement(node),opacity:tileData[p+18],
            paintOwner:touchCtaPaint.matches?"gpu-single-fragment":"dom-pigment-and-gpu-glass",
            tint:Number.parseFloat((framePaneGeometry.get(node)?.style||getComputedStyle(node)).getPropertyValue("--home-cta-tint"))||0};
        })};
      audit.studioCornerClocks=Object.fromEntries([...extraClocks].map(([owner,clock])=>[owner.dataset.studioExtraClock,{...clock.receipt}]));
      audit.authGlass=null;audit.projectGlass=null;
      const brand=panes.find(node=>node.id==="dashboard-title");
      const brandOpacity=brand?Number.parseFloat(getComputedStyle(brand.parentElement).opacity):1;
      const studioNavIndex=panes.findIndex(n=>n.hasAttribute("data-studio-sidebar-toggle"));
      const studioNavAnimating=studioNavIndex>=0&&panes[studioNavIndex].hasAttribute("data-studio-nav-dismiss-at")&&!panes[studioNavIndex].hidden&&tileData[(tileCount+studioNavIndex)*TILE_FLOATS+19]<1;
      return rendererDesign.utilityRestColor&&panes.some(node=>node.hasAttribute("data-home-cta-glass")&&node.getAnimations().some(a=>a.playState==="running"))||studioNavAnimating||homeGroupOpacity>.001&&homeGroupOpacity<.999||brandOpacity<.999||Boolean(studioClock?.owner?.getAnimations().some(a=>a.playState==="running"));
    }
    audit.homeCtaGlass=null;
    if(projects){
      const searchIndex=panes.findIndex(node=>
        node.dataset.publicProjectGlass==="search-field");
      const searchOffset=searchIndex<0?-1:(tileCount+searchIndex)*TILE_FLOATS;
      const searchGlass=searchOffset<0?null:{
        widthPx:tileData[searchOffset+2]/dpr,
        heightPx:tileData[searchOffset+3]/dpr,
        radiusPx:tileData[searchOffset+4]/dpr,
        opacity:tileData[searchOffset+18],
        // The exact same material tag as the untinted square/card.
        materialTag:tileData[searchOffset+5]
      };
      audit.projectGlass={renderer:"shared-webgpu-glassPipeline",
        count:roles.length,roles,faceScheme:tint.state.scheme,
        materialReference:"shared-per-surface-Clear",tint:"none",searchGlass,
        titleGlyphGlass:roles.includes("title"),
        titleMaskPixels:[...glyphMaskDimensions],
        headerDissolve:projectDismissElapsed>=0?{
          source:"dashboard-public-dismiss.js / shared WGSL optical decoherence",
          elapsedMs:projectDismissElapsed,progress:projectHeaderDissolve
        }:null,
        hovered:authHover.activeControl>=0};
      audit.authGlass=null;
      // The expanded heading is intentionally at 70% opacity at rest.
      // Its route-owned animation clock is already represented by
      // is-settled. Treating its fixed alpha as ongoing motion caused
      // perpetual full-resolution GPU submissions until the X was clicked.
      return Boolean(card&&(!projectRoot.classList.contains("is-settled")||
        panes.some(node=>{
          if(node.dataset.publicProjectGlass==="title")return false;
          const value=Number.parseFloat(getComputedStyle(node).opacity);
          return value>.001&&value<.999;
        })||projectRoot.classList.contains("is-exiting")));
    }
    audit.projectGlass=null;
    audit.authGlass={renderer:authUsesCompositor()?
      "native-backdrop+webgpu-material-highlights":"shared-webgpu-glassPipeline",count:roles.length,
      roles,scheme,cardTint:"none",backTint:"none",faceScheme:tint.state.scheme,
      materialReference:"shared-per-surface-Clear",
      neutralControlTints:scheme==="dark"?"black / white primary":"white / black primary",
      hovered:authHover.cardHovered||authHover.controlHovered,
      cardHovered:authHover.cardHovered,controlHovered:authHover.controlHovered,
      activeControl:authHover.activeControl,opacity};
    return Boolean(card&&opacity<.999);
  }
  function rebuild({deferDismissedMosaic=false}={}){
    if(stopped)return;
    framePaneGeometry.clear();
    const viewport=actualSceneViewport();
    sceneTop=viewport.top;
    dpr=window.devicePixelRatio||1;
    const w=Math.max(1,Math.floor(window.innerWidth*dpr));
    const h=Math.max(1,Math.floor(viewport.height*dpr));
    if(w>device.limits.maxTextureDimension2D||h>device.limits.maxTextureDimension2D)
      throw new Error("Visible image region exceeds GPU maxTextureDimension2D");
    // Keep the authored optical source lattice independent of display density.
    // Dynamic underlays still render at output density; their continuous
    // sampler maps LOD to their own logical source spacing.
    const sourceScale=rendererDesign.sourceScale(continuous,dpr);
    const sw=Math.max(1,Math.floor(innerWidth*sourceScale)),sh=Math.max(1,Math.floor(viewport.height*sourceScale));
    if(sw>device.limits.maxTextureDimension2D||sh>device.limits.maxTextureDimension2D)throw Error("Reference source exceeds GPU limit");
    const sourceSized=sw!==sourceWidth||sh!==sourceHeight||!scene;
    const sized=w!==physicalWidth||h!==physicalHeight||sourceSized;
    physicalWidth=w;physicalHeight=h;sourceWidth=sw;sourceHeight=sh;sourceDpr=sourceScale;
    audit.outputLattice={width:w,height:h,dpr,sourceWidth:sw,sourceHeight:sh};
    if(continuous)audit.sourceLattice={width:sw,height:sh,density:sourceScale,outputWidth:w,outputHeight:h,scope:rendererDesign.sourceScope};
    const sceneTopStyle=sceneTop+"px";
    if(document.body.style.getPropertyValue("--dashboard-scene-top")!==sceneTopStyle)
      document.body.style.setProperty("--dashboard-scene-top",sceneTopStyle);
    audit.sceneTopCSS=sceneTop;
    audit.sceneCSSHeight=viewport.height;
    const sceneWidthStyle=window.innerWidth+"px",sceneHeightStyle=viewport.height+"px";
    if(canvas.style.top!==sceneTopStyle)canvas.style.top=sceneTopStyle;
    if(canvas.style.width!==sceneWidthStyle)canvas.style.width=sceneWidthStyle;
    if(canvas.style.height!==sceneHeightStyle)canvas.style.height=sceneHeightStyle;
    syncAuthCanvasSize();
    if(sized){
      if(canvas.width!==w)canvas.width=w;
      if(canvas.height!==h)canvas.height=h;
      // The scroll-anchored auth canvas has a separate, content-sized height.
      if(sourceSized)scene?.destroy();
      compositeScene?.destroy();projectRegionScene?.destroy();
      secondRouteScene?.destroy();secondRouteScene=null;secondRouteMips=[];secondRouteCopyGroup=null;
      offscreenFrame?.destroy();offscreenRouteFrame?.destroy();offscreenRouteFrame=null;
      if(OFFSCREEN_CI){
        // CI-only: Linux SwiftShader GPU can compute/render correctly yet
        // cannot create a headless WebGPU swapchain SharedImage. Exercise
        // actual GPU draw+compute passes using a physical offscreen texture.
        // This does NOT validate OS window presentation on Apple hardware.
        offscreenFrame=device.createTexture({
          size:[w,h,1],format,
          usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.COPY_SRC
        });
      }
      if(sourceSized){scene=rgba16Texture(device,sourceWidth,sourceHeight);sceneView=scene.createView();}
      // Allocate the full-resolution secondary scene only when an upper
      // glass layer actually samples it. Preserve its format and every mip.
      compositeScene=null;compositeSceneView=null;homeCapsuleGroup=null;routeMenuGroup=null;
      // Clear uses a half-resolution raw base and its own mip chain.
      // Never sample the glass-composited Home scene.
      const halfBase=Math.min(1,scene.mipLevelCount-1);
      projectRegionWidth=Math.max(1,sourceWidth>>halfBase);projectRegionHeight=Math.max(1,sourceHeight>>halfBase);
      // When no artwork or expanded fade contributes, the existing half
      // mip chain is already the exact raw backdrop. Do not allocate, copy
      // and downsample a second identical texture on every window width.
      projectRegionScene=null;projectRegionArtView=null;
      projectRegionBaseView=scene.createView({baseMipLevel:halfBase});
      projectRegionSceneView=projectRegionBaseView;
      projectRegionCopyGroup=null;projectRegionCaptureGroup=null;
      projectRegionMips=[];captureDependencies.invalidate();
      audit.mipCount=scene.mipLevelCount;
      backgroundGroup=device.createBindGroup({
        layout:backdropPipeline.getBindGroupLayout(0),
        entries:[
          {binding:0,resource:photo.createView()},
          {binding:1,resource:sampler},
          {binding:2,resource:{buffer:globalsBuffer}}
        ]
      });
      mipGroups=[];
      compositeMips=[];
      for(let level=1;level<scene.mipLevelCount;level++){
        mipGroups.push(device.createBindGroup({
          layout:mipPipeline.getBindGroupLayout(0),
          entries:[
            {binding:0,resource:scene.createView({
              baseMipLevel:level-1,mipLevelCount:1})},
            {binding:1,resource:scene.createView({
              baseMipLevel:level,mipLevelCount:1})}
          ]
        }));
      }
      copyGroup=device.createBindGroup({
        layout:copyPipeline.getBindGroupLayout(0),
        entries:[{binding:0,resource:sceneView}]
      });
      compositeBackdropGroup=device.createBindGroup({
        layout:compositeBackdropPipeline.getBindGroupLayout(0),
        entries:[{binding:0,resource:sceneView}]
      });
      scenePending ||= sourceSized;
    }
    // An already fully dismissed mosaic contributes no visible pixels.
    // Resize the full-resolution scene, but do not invalidate/re-measure
    // every hidden tile or rebuild instance buffers on a settled route.
    // Reflow once at the current dimensions before the mosaic returns.
    if(deferDismissedMosaic&&tileBuffer&&mosaicCanDefer()){
      mosaicLayoutDirty=true;
      cornerInert.fill(1,0,tileCount);
      audit.deferredMosaicResizes=(audit.deferredMosaicResizes||0)+1;
      if(sized)rebindGlassGroups();
      return;
    }
    mosaicLayoutDirty=false;
    const stream=updateStreamingMosaic(root,innerWidth,viewport.height,trackSeconds/TRACK_SECONDS*7,{suspended:streamShouldSleep()});
    streamLayout=stream?.layout??null;
    rebuildMosaicInstances();
  }
  function rebuildMosaicInstances({membershipOnly=false}={}){
    audit.mosaicLayoutBuilds=(audit.mosaicLayoutBuilds||0)+1;
    // True layout changes remeasure geometry. During a row turnover
    // surviving nodes retain exact base geometry and compositor state.
    const oldIndex=membershipOnly?new Map(trackTiles.map((tile,i)=>[tile,i])):new Map();
    const oldData=tileData,oldX=baseTileX,oldY=baseTileY,oldBounds=trackIconBounds;
    const oldTransforms=trackDOMTransforms,oldOpacities=trackDOMOpacities;
    const all=activeTiles();
    for(const tile of all)if(!oldIndex.has(tile)){tile.style.transform="";tile.style.opacity="";}
    trackDOMTransforms=all.map(tile=>oldTransforms[oldIndex.get(tile)]);
    trackDOMOpacities=all.map(tile=>oldOpacities[oldIndex.get(tile)]);
    const cells=streamLayout?[]:[...root.querySelectorAll(".cta6-tile")];
    const rowIndex=new Map(cells.map((cell,i)=>[cell,Math.floor(i/11)]));
    const columnIndex=new Map(cells.map((cell,i)=>[cell,i%11]));
    // offsetTop is invariant under CSS transform and entrance animations.
    pitchCSS=streamLayout?streamLayout.pitch:cells[11]?.offsetTop-cells[0]?.offsetTop;
    if(document.body.dataset.studioCanvas==="true"&&!all.length)pitchCSS=0;
    else if(!(pitchCSS>0))throw new Error("Original six-row pitch unavailable");
    trackTiles=all;
    trackIcons=all.map(cell=>cell.querySelector(".cta6-icon"));
    // Layout is stable throughout the moving track. Measure normalized SVG
    // bounds only on layout rebuild, not after every animated DOM write.
    trackIconBounds=all.map((cell,i)=>{
      const img=trackIcons[i];if(!img)return null;
      if(oldIndex.has(cell))return oldBounds[oldIndex.get(cell)];
      const a=cell.getBoundingClientRect(),b=img.getBoundingClientRect();
      return a.width>0&&a.height>0?[(b.left-a.left)/a.width,(b.top-a.top)/a.height,b.width/a.width,b.height/a.height]:null;
    });
    trackRows=all.map(cell=>streamLayout?Number(cell.dataset.mosaicPoolRow):rowIndex.get(cell));
    trackWorldRows=streamLayout?all.map(cell=>Number(cell.dataset.mosaicRow)):[];
    trackColumns=all.map(cell=>streamLayout?Number(cell.dataset.mosaicColumn):columnIndex.get(cell));
    if(trackRows.some(row=>!Number.isInteger(row)||row<0||row>6)||
        trackColumns.some(column=>!Number.isInteger(column)||(!streamLayout&&(column<0||column>10))))
      throw new Error("Invalid moving glass geometry");
    const source=membershipOnly?new Float32Array(all.length*TILE_FLOATS):makeTileFloatData(all,dpr,sceneTop);
    if(membershipOnly)all.forEach((cell,i)=>{
      const previous=oldIndex.get(cell),p=i*TILE_FLOATS;
      if(previous===undefined){source.set(makeLayoutData(cell,dpr,sceneTop),p);return;}
      source.set(oldData.subarray(previous*TILE_FLOATS,(previous+1)*TILE_FLOATS),p);
      source[p]=oldX[previous];source[p+1]=oldY[previous];
    });
    if(streamLayout){
      audit.streamLayoutMeasurements=(audit.streamLayoutMeasurements||0)+all.filter(tile=>!oldIndex.has(tile)).length;
      audit.streamGeometryReuses=(audit.streamGeometryReuses||0)+all.filter(tile=>oldIndex.has(tile)).length;
    }
    instanceCount=all.length+AUTH_PANE_CAPACITY;
    const data=new Float32Array(instanceCount*TILE_FLOATS);
    data.set(source);
    baseTileX=new Float32Array(all.map((_,i)=>data[i*TILE_FLOATS]));
    baseTileY=new Float32Array(all.map((_,i)=>data[i*TILE_FLOATS+1]));
    trackOpacity=new Float32Array(all.length);
    dismissProgress=new Float32Array(all.length);
    cornerInert=new Uint8Array(instanceCount);
    cornerInert.fill(1,all.length);
    tileCount=all.length;audit.tiles=tileCount;
    interaction.configure([
      ...all.map((cell,i)=>{
        const p=i*TILE_FLOATS,rect=Array.from(data.subarray(p,p+4));
        if(streamLayout){
          const prior=oldIndex.get(cell);
          if(prior!==undefined)return Array.from(oldData.subarray(prior*TILE_FLOATS,prior*TILE_FLOATS+4));
          rect[1]+=(trackWorldRows[i]-trackSeconds/TRACK_SECONDS*7-trackRows[i])*pitchCSS*dpr;
        }
        return rect;
      }),
      ...Array.from({length:AUTH_PANE_CAPACITY},()=>[-100000,-100000,1,1])
    ],streamLayout?[...all.map(cell=>cell.dataset.mosaicKey),...Array.from({length:AUTH_PANE_CAPACITY},(_,i)=>"route:"+i)]:null);
    interaction.writeTo(data);
    tileData=data;
    tintData=new Float32Array(instanceCount*4);
    materialData=new Float32Array(instanceCount*MATERIAL_FLOATS);
    regionData=new Float32Array(instanceCount*REGION_FLOATS);
    iconData=new Float32Array(instanceCount*GLASS_ICON_FLOATS*(rendererDesign.mosaic(document.body)?3:1));if(continuous)referenceIconData=new Float32Array(iconData.length);
    audit.sdfModes={
      mode4:all.filter((t,i)=>membershipOnly?data[i*TILE_FLOATS+7]===4:selectModeForNormalizedCorners([
        getComputedStyle(t).borderTopLeftRadius,
        getComputedStyle(t).borderTopRightRadius,
        getComputedStyle(t).borderBottomRightRadius,
        getComputedStyle(t).borderBottomLeftRadius
      ])===4).length
    };
    audit.sdfModes.mode5=tileCount-audit.sdfModes.mode4;
    tileBuffer=storageBuffer(tileBuffer,Math.max(48,data.byteLength));
    if(data.length)writeStorage(tileBuffer,data);
    tintTileBuffer=storageBuffer(tintTileBuffer,Math.max(16,tintData.byteLength));
    materialBuffer=storageBuffer(materialBuffer,Math.max(MATERIAL_FLOATS*4,materialData.byteLength));
    writeStorage(materialBuffer,materialData);
    regionBuffer=storageBuffer(regionBuffer,Math.max(REGION_FLOATS*4,regionData.byteLength));
    writeStorage(regionBuffer,regionData);
    iconBuffer=storageBuffer(iconBuffer,Math.max(GLASS_ICON_FLOATS*4,iconData.byteLength));if(continuous)referenceIconBuffer=storageBuffer(referenceIconBuffer,Math.max(GLASS_ICON_FLOATS*4,iconData.byteLength));
    writeStorage(iconBuffer,iconData);
    if(streamLayout)audit.streamStorage={
      active:tileData.byteLength+tintData.byteLength+materialData.byteLength+regionData.byteLength+iconData.byteLength+(continuous?referenceIconData.byteLength:0),
      allocated:tileBuffer.size+tintTileBuffer.size+materialBuffer.size+regionBuffer.size+iconBuffer.size+(referenceIconBuffer?.size||0)};
    lastTintKey="";
    syncTileTints(true);
    rebindGlassGroups();
  }
  function buildScene(){
    const original=canvasOriginal;
    if(original)device.pushErrorScope("validation");
    try{
    const encoder=device.createCommandEncoder({label:"Scene & full real mip chain"});
    const pass=encoder.beginRenderPass({colorAttachments:[{
      view:scene.createView({baseMipLevel:0,mipLevelCount:1}),
      loadOp:"clear",clearValue:[0.04,0.04,0.04,1],storeOp:"store"
    }]});
    if(canvasOriginal)canvasOriginal.draw(pass);
    else{pass.setPipeline(backdropPipeline);pass.setBindGroup(0,backgroundGroup);pass.draw(3);}
    sourcePainter.draw(pass,baseSourceEntries,continuous?"base":"scene","offscreen");
    pass.end();
    for(let level=1;level<scene.mipLevelCount;level++){
      const next=encoder.beginComputePass({label:"mip level "+level});
      next.setPipeline(mipPipeline);
      next.setBindGroup(0,mipGroups[level-1]);
      next.dispatchWorkgroups(Math.ceil(Math.max(1,sourceWidth>>level)/8),
        Math.ceil(Math.max(1,sourceHeight>>level)/8),1);
      next.end();
    }
    device.queue.submit([encoder.finish()]);
    }finally{if(original)original.validation=device.popErrorScope();}
    scenePending=false;
    audit.sceneBuilds++;
    if(canvasOriginal)audit.canvasControlSource={revision:canvasOriginal.receipt.revision,build:audit.sceneBuilds,baseEntries:baseSourceEntries.length,sourceSize:canvasOriginal.receipt.sourceSize,firstRGBA:Array.from(canvasOriginal.pixels.bytes.subarray(0,4))};
  }
  function renderProjectRegionCapture(encoder){
    if(!audit.projectGlass?.regions?.length||!projectRegionBaseView)return;
    // Inspect all contributors, including offscreen animated panes whose
    // expanded silhouette may touch the viewport. Never alias a composite.
    const captureSlots=[];
    captureDependencies.begin();
    captureDependencies.add(audit.sceneBuilds);
    captureDependencies.add(authUniform[11]);
    for(let i=tileCount;i<instanceCount;i++){
      const b=i*REGION_FLOATS,p=i*TILE_FLOATS;
      if(regionData[b]<=0||(regionData[b+3]<=0&&regionData[b+4]<=0))continue;
      // Only a source actually sampled by this capture can invalidate it.
      const layer=regionData[b+2]-1;
      const revision=layer>=0&&regionData[b+3]>0?artworkAtlas.layerRevision(layer):0;
      captureDependencies.add(i);
      captureDependencies.addRange(tileData,p,p+12);
      captureDependencies.addRange(regionData,b,b+REGION_FLOATS);
      captureDependencies.add(revision);
      captureSlots.push(i);
    }
    const report=audit.projectGlass.projectRegionBackdrop;
    if(!captureSlots.length){
      if(projectRegionSceneView!==projectRegionBaseView){
        projectRegionSceneView=projectRegionBaseView;
        rebindGlassGroups();
      }
      report.baseMipReuses=++projectRegionBaseReuses;
      report.reusedBaseMip=true;
      return;
    }
    report.reusedBaseMip=false;report.baseMipReuses=projectRegionBaseReuses;
    if(!projectRegionScene){
      projectRegionScene=rgba16Texture(device,projectRegionWidth,projectRegionHeight);
      projectRegionArtView=projectRegionScene.createView();
      const halfBase=Math.min(1,scene.mipLevelCount-1);
      projectRegionCopyGroup=device.createBindGroup({layout:compositeBackdropPipeline.getBindGroupLayout(0),
        entries:[{binding:0,resource:scene.createView({baseMipLevel:halfBase,mipLevelCount:1})}]});
      for(let level=1;level<projectRegionScene.mipLevelCount;level++)projectRegionMips.push(device.createBindGroup({
        layout:mipPipeline.getBindGroupLayout(0),entries:[
          {binding:0,resource:projectRegionScene.createView({baseMipLevel:level-1,mipLevelCount:1})},
          {binding:1,resource:projectRegionScene.createView({baseMipLevel:level,mipLevelCount:1})}
        ]}));
    }
    if(projectRegionSceneView!==projectRegionArtView){
      projectRegionSceneView=projectRegionArtView;
      rebindGlassGroups();
    }
    const artworkView=artworkAtlas.view;
    if(artworkView!==projectRegionAtlasView){projectRegionAtlasView=artworkView;projectRegionCaptureGroup=null;captureDependencies.invalidate();}
    if(!projectRegionCaptureGroup)projectRegionCaptureGroup=device.createBindGroup({layout:projectRegionCapturePipeline.getBindGroupLayout(0),entries:[
      {binding:1,resource:{buffer:tileBuffer,size:tileData.byteLength}},
      {binding:2,resource:{buffer:authGlobalsBuffer}},
      {binding:6,resource:{buffer:regionBuffer,size:regionData.byteLength}},
      {binding:7,resource:artworkView}
    ]});
    if(!captureDependencies.changed())return;
    const pass=encoder.beginRenderPass({label:"Raw wallpaper + original project artwork (no glass)",
      colorAttachments:[{view:projectRegionScene.createView({baseMipLevel:0,mipLevelCount:1}),
        loadOp:"clear",clearValue:[0,0,0,1],storeOp:"store"}]});
    pass.setPipeline(compositeBackdropPipeline);pass.setBindGroup(0,projectRegionCopyGroup);pass.draw(3);
    pass.setPipeline(projectRegionCapturePipeline);pass.setBindGroup(0,projectRegionCaptureGroup);
    for(let i=0;i<captureSlots.length;){
      const first=captureSlots[i];let end=i+1;
      while(end<captureSlots.length&&captureSlots[end]===captureSlots[end-1]+1)end++;
      pass.draw(6,end-i,0,first);i=end;
    }
    pass.end();
    for(let level=1;level<projectRegionScene.mipLevelCount;level++){
      const mip=encoder.beginComputePass({label:"Raw Clear region backdrop mip "+level});
      mip.setPipeline(mipPipeline);mip.setBindGroup(0,projectRegionMips[level-1]);
      mip.dispatchWorkgroups(Math.ceil(Math.max(1,projectRegionWidth>>level)/8),
        Math.ceil(Math.max(1,projectRegionHeight>>level)/8),1);mip.end();
    }
    projectRegionCaptureFrames++;
    audit.projectGlass.projectRegionBackdrop.frames=projectRegionCaptureFrames;
  }
  let trackDOMTransforms=[],trackDOMOpacities=[];
  function paintTrack(deltaSeconds){
    if(trackRunning)
      trackSeconds+=Math.max(0,Math.min(.05,deltaSeconds));
    const phase=phaseAtSeconds(trackSeconds);
    const streamPhase=trackSeconds/TRACK_SECONDS*7;
    if(streamLayout){
      const stream=updateStreamingMosaic(root,innerWidth,audit.sceneCSSHeight,streamPhase,{suspended:streamShouldSleep()});
      if(stream){
        streamLayout=stream.layout;
        if(stream.changed||stream.geometryChanged){rebuildMosaicInstances({membershipOnly:!stream.geometryChanged});audit.streamMembershipBuilds=(audit.streamMembershipBuilds||0)+1;}
        audit.mosaicStream=stream.stats;
        if(root.dataset.gpuTileCount!==String(tileCount))root.dataset.gpuTileCount=String(tileCount);
      }
    }
    const elapsedDismiss=restoreStart!==null
      ? Math.max(0,DISMISS_MS-(performance.now()-restoreStart))
      : dismissStart===null?-1:performance.now()-dismissStart;
    if(restoreStart!==null&&elapsedDismiss<=0){
      restoreStart=null;
      trackResumeRequested=false;
    }
    let fading=0,linksChanged=false;
    const proxyOnly=document.body.classList.contains("public-home")&&document.body.dataset.gpuScene==="ready";
    const span=streamLayout?streamFadeCount(streamLayout):11;
    for(let i=0;i<trackTiles.length;i++){
      const col=trackColumns[i];
      const legacyCol=streamLayout?Math.max(0,Math.min(10,col+5)):col;
      const normalizedCol=streamLayout?streamFadeColumn(streamLayout,col,span):col;
      const slot=streamLayout?trackWorldRows[i]-streamPhase:null;
      const pos=streamLayout?{slot,deltaRows:slot-trackRows[i],opacity:1}:trackPosition(trackRows[i],phase,col);
      const dy=pos.deltaRows*pitchCSS;
      const dissolving=elapsedDismiss<0?0:streamLayout?
        streamDismissProgress(elapsedDismiss,trackRows[i],col,streamLayout.offset,span):
        tileDismissProgress(elapsedDismiss,trackRows[i],legacyCol);
      const p=i*TILE_FLOATS;
      const intro=glassEntrance(uniform[2],tileData[p+5]);
      const drift=streamLayout?streamDismissDrift(dissolving,col,streamLayout.offset,span):
        tileDismissDrift(dissolving,trackRows[i],legacyCol,baseTileX[i],tileData[p+2],physicalWidth,dpr);
      const shrink=tileDismissScale(dissolving);
      dismissProgress[i]=dissolving;
      tileData[i*TILE_FLOATS]=baseTileX[i]+drift.x*dpr;
      tileData[i*TILE_FLOATS+1]=baseTileY[i]+(dy+drift.y)*dpr;
      const sideOpacity=streamLayout?streamSideOpacity(pos.slot,normalizedCol,span):trackSideOpacity(pos.slot,trackColumns[i]);
      const combinedOpacity=streamLayout?streamOpacity(pos.slot,normalizedCol,span):pos.opacity*sideOpacity;
      trackOpacity[i]=combinedOpacity;
      // Only nearly imperceptible squares in the deep side corners stop
      // receiving cursor hits. Everywhere else, hover/press stays unchanged.
      cornerInert[i]=(streamLayout&&!glassPaneIntersectsViewport(
        [tileData[p],tileData[p+1],tileData[p+2],tileData[p+3]],physicalWidth,physicalHeight,0,physicalHeight,dissolving))||
        sideOpacity<0.9999&&combinedOpacity<0.025?1:0;
      // Actual DOM SVG icons and GPU glass share the same CPU frame.
      // The tile parent's opacity is the very same combined track opacity
      // the fragment shader uses. For WebGPU presentation the DOM mosaic
      // mask is removed (it hard-clipped translating icons at the grid
      // bounds), so the SVG additionally needs only the shader's spatial
      // side-edge + oval alpha, evaluated at its current scene position.
      // The GPU owns all visible plain squares and their hit geometry.
      // Empty DOM geometry proxies have no foreground to animate. Keep
      // their layout boxes, and continue the identical GPU lanes above.
      if(!trackIcons[i]&&proxyOnly){
        if(combinedOpacity<.9999)fading++;
        continue;
      }
      const transform="translate3d("+drift.x.toFixed(3)+"px,"+
        (dy+drift.y).toFixed(3)+"px,0) scale("+
        (shrink.x*intro.scale).toFixed(5)+","+(shrink.y*intro.scale).toFixed(5)+")";
      const opacity=(combinedOpacity*tileDismissIconOpacity(dissolving)).toFixed(5);
      const tileStyle=trackTiles[i].style;
      // CSS serializes transforms and opacity differently from the input.
      // Retain the authored strings per element, but reset on layout rebuild.
      if(trackDOMTransforms[i]!==transform){tileStyle.transform=transform;trackDOMTransforms[i]=transform;}
      if(trackDOMOpacities[i]!==opacity){tileStyle.opacity=opacity;trackDOMOpacities[i]=opacity;}
      // The DOM icon follows its own refracting square's brief local
      // fade and softening. No synthetic gray smoke replaces the glass.
      if(trackIcons[i]){
        const iconStyle=trackIcons[i].style;
        const filter=dissolving>0?"brightness(0) blur("+tileDismissBlur(dissolving).toFixed(3)+"px)":"";
        if(iconStyle.filter!==filter)iconStyle.filter=filter;
        const glyphAlpha=publicIconSpatialAlpha(
          tileData[p]+tileData[p+2]*0.5,
          tileData[p+1]+tileData[p+3]*0.5,
          tileData[p+2],physicalWidth,physicalHeight,dpr,currentHomeAperture());
        const alpha=(glyphAlpha*intro.alpha).toFixed(5);
        if(tileStyle.getPropertyValue("--public-icon-spatial-alpha")!==alpha)tileStyle.setProperty("--public-icon-spatial-alpha",alpha);
        if(streamLayout){
          const tile=trackTiles[i],available=mosaicCoreContributes(
            [tileData[p],tileData[p+1],tileData[p+2],tileData[p+3]],physicalWidth,physicalHeight,
            combinedOpacity*tileDismissIconOpacity(dissolving)*glyphAlpha*intro.alpha,shrink.x*intro.scale,shrink.y*intro.scale);
          const value=String(available);
          if(tile.dataset.mosaicInteractive!==value){tile.dataset.mosaicInteractive=value;linksChanged=true;}
        }
      }
      if(combinedOpacity<.9999)fading++;
    }
    // Hover targets follow the moving glass instead of static grid slots.
    interaction.retargetRects(tileData,cornerInert);
    if(linksChanged)window.dispatchEvent(new Event("dofinances:mosaic-links-changed"));
    audit.track={
      running:trackRunning,phase,elapsed:trackSeconds,
      cycleSeconds:TRACK_SECONDS,pitchCSS,rows:7,columns:streamLayout?streamLayout.visible.count:11,
      fadeContours:"upper convex, lower concave; permanent outward-bowed left/right",
      dismissal:"X-close local optical decoherence, provisional; no smoke or swipe",
      dismissElapsed:elapsedDismiss,dismissed:elapsedDismiss>=DISMISS_MS,
      introSeconds:uniform[2],introComplete:uniform[2]>=.85,
      fadedTiles:fading
    };
  }
  // The fragment's final alpha is identically zero when motion.z is zero
  // or dissolution is complete. Preserve original instance indices,
  // ordering, exact shader, backdrop and blend for every contributing draw.
  function homeVisibleRuns(first,count){
    const runs=[];
    let start=-1;
    for(let i=first;i<first+count;i++){
      const p=i*TILE_FLOATS;
      const intersects=i>=tileCount||!streamLayout||glassPaneIntersectsViewport(
        [tileData[p]-2*dpr,tileData[p+1]-2*dpr,tileData[p+2]+4*dpr,tileData[p+3]+4*dpr],
        physicalWidth,physicalHeight,0,physicalHeight,tileData[p+19]);
      const visible=!(tileData[p+18]<=0||tileData[p+19]>=1)&&intersects;
      if(visible&&start<0)start=i;
      if(!visible&&start>=0){runs.push([start,i-start]);start=-1;}
    }
    if(start>=0)runs.push([start,first+count-start]);
    return runs;
  }
  function drawHomeRuns(pass,runs){
    for(const [first,count] of runs)pass.draw(6,count,0,first);
  }
  // Draw the same -7 Projects back pane on an upper transparent strip.
  // On Canvas the source is the real current authored GPU backdrop; on
  // landing the flat slate top bar sits outside the wallpaper framebuffer.
  // Only this small strip is added, and it never reads the display pixels.
  function drawStudioSidebar(encoder,panes){
    if(!studioNavButton||!studioNavGlobals||!OFFSCREEN_CI&&!studioNavContext)return false;
    const i=panes.indexOf(studioNavButton);
    if(i<0||studioNavButton.hidden||getComputedStyle(studioNavButton).display==="none"){
      if(studioNavCanvas)studioNavCanvas.hidden=true;audit.studioSidebarButton=null;return false;
    }
    const isCanvas=document.body.dataset.studioCanvas==="true";
    const rect=studioNavButton.getBoundingClientRect(),heightCSS=Math.min(innerHeight,Math.max(44,Math.ceil(rect.bottom+6)));
    const w=physicalWidth,h=Math.max(1,Math.ceil(heightCSS*dpr));
    if(OFFSCREEN_CI){
      if(!studioNavOffscreen||studioNavOffscreen.width!==w||studioNavOffscreen.height!==h){
        studioNavOffscreen?.destroy();studioNavOffscreen=device.createTexture({label:"CI actual shared Studio back chip attachment",size:[w,h],format,usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.COPY_SRC});
      }
    }else{
      if(studioNavCanvas.width!==w)studioNavCanvas.width=w;
      if(studioNavCanvas.height!==h)studioNavCanvas.height=h;
      studioNavCanvas.style.width=innerWidth+"px";studioNavCanvas.style.height=h/dpr+"px";
    }
    if(!isCanvas){
      const color=getComputedStyle(document.getElementById("global-menu")).backgroundColor;
      if(color!==studioNavColor){
        const rgb=color.match(/[\d.]+/g)?.slice(0,3).map(Number)??[103,107,113];
        device.queue.writeTexture({texture:studioNavTopbar},new Uint8Array([...rgb.map(v=>Math.max(0,Math.min(255,Math.round(v)))),255]),{bytesPerRow:4},[1,1]);
        studioNavColor=color;
      }
    }
    const group=isCanvas?studioNavGroup:studioNavBarGroup;if(!group)return false;
    const u=new Float32Array(uniform);
    u[1]=h;u[7]=isCanvas?physicalHeight:h;u[11]=0;u[18]=0;u[19]=-sceneTop*dpr;
    if(continuous){u[20]=w;u[21]=h;}
    u.fill(0,continuous?24:20);
    device.queue.writeBuffer(studioNavGlobals,0,u);
    const slot=tileCount+i,p=slot*TILE_FLOATS;
    const pass=encoder.beginRenderPass({label:"Studio shared Projects back chip",colorAttachments:[{view:(OFFSCREEN_CI?studioNavOffscreen:studioNavContext.getCurrentTexture()).createView(),loadOp:"clear",clearValue:[0,0,0,0],storeOp:"store"}]});
    pass.setPipeline(glassPipeline);pass.setBindGroup(0,group);
    if(tileData[p+18]>0&&tileData[p+19]<1)pass.draw(6,1,0,slot);
    pass.end();
    if(studioNavCanvas)studioNavCanvas.hidden=false;studioNavButton.dataset.studioGlassReady="";
    audit.studioSidebarButton={materialTag:tileData[p+5],width:tileData[p+2]/dpr,height:tileData[p+3]/dpr,radius:tileData[p+4]/dpr,hover:tileData[p+12],press:tileData[p+13],dismiss:tileData[p+19],source:isCanvas?"authored scene":"authored top-bar color",target:OFFSCREEN_CI?"offscreen-attachment":"visible-canvas",pipeline:"shared-webgpu-glassPipeline"};
    // The LP26 state machine, not a Mosaic shader-progress threshold,
    // acknowledges completion to the Studio sidebar controller.
  }
  function drawExtraClocks(pass,composite){
    for(const [owner,clock] of extraClocks){const slot=tileCount+clock.receipt.slot,group=extraGroups.get(owner)?.[composite?"composite":"base"];
      if(group&&homeVisibleRuns(slot,1).length){pass.setBindGroup(0,group);pass.draw(6,1,0,slot);}
    }
  }
  // Publish only the original source actually used in the completed
  // compositor generation; the adapter never reads displayed pixels.
  let canvasBackdropPending=null;
  function acknowledgeCanvasBackdrop(){
    const body=document.body,frame=canvasOriginal;
    if(body.dataset.studioCanvas!=="true"||body.dataset.canvasTarget!=="control"||!frame||frame.receipt.revision!==body.dataset.canvasBackdropReadyRevision||frame.receipt.revision!==body.dataset.canvasBackdropRevision)return;
    const {key,receipt,pixels}=frame;
    if(!frame.validation||canvasBackdropPending===key||JSON.stringify(body.__studioCanvasBackdropReceipt)===JSON.stringify(receipt))return;
    canvasBackdropPending=key;
    Promise.all([frame.validation,device.queue.onSubmittedWorkDone()]).then(([validation])=>{
      if(canvasBackdropPending!==key||stopped||canvasOriginal?.key!==key||body.dataset.canvasTarget!=="control"||body.dataset.canvasBackdropRevision!==receipt.revision||body.dataset.canvasBackdropReadyRevision!==receipt.revision)return;
      if(validation){canvasSourceError(validation);return;}
      delete body.__studioCanvasBackdropError;
      body.__studioCanvasBackdropPixels=pixels;
      body.__studioCanvasBackdropReceipt=Object.freeze(receipt);window.dispatchEvent(new Event("dofinances:canvas-backdrop-committed"));
    },fallback).finally(()=>{if(canvasBackdropPending===key)canvasBackdropPending=null;});
  }
  function render(){
    if(!optics.ensure())return false;
    if(mosaicLayoutDirty&&!mosaicCanDefer())rebuild();
    // Also sample reduced-motion preference on every active frame. Some
    // headless/host browsers do not dispatch a MediaQueryList change event
    // when system preferences are changed while WebGPU is already active.
    const canvasStudy=document.body.dataset.studioCanvas==="true"&&document.body.dataset.canvasStudy==="specimen";
    const allowTrack=!canvasStudy&&homeActive()&&!rendererProfile.suspendHomeTrack(document.body)&&root?.dataset.gpuStatus==="ready"&&
      !reducedMotion.matches&&(trackResumeRequested||
        (dismissStart===null&&restoreStart===null));
    if(trackRunning!==allowTrack){
      trackRunning=allowTrack;
      if(!allowTrack&&dismissStart===null&&restoreStart===null)trackSeconds=0;
    }
    syncProjectScrollPresentation();
    syncAuthCanvasSize();
    writeUniform();
    syncBaseSources();
    if(scenePending)buildScene();
    const now=performance.now();
    const dt=Math.max(0,(now-lastFrameTime)/1000);
    const authDt=Math.max(0,(now-lastAuthFrameTime)/1000);
    lastFrameTime=now;
    lastAuthFrameTime=now;
    if((tileCount||streamLayout)&&!mosaicLayoutDirty)paintTrack(dt);
    // The pane membership and stacking order cannot change during this
    // synchronous frame. Sample live geometry/styles as before, but reuse
    // one ordered DOM snapshot across all six consumers.
    const panes=authPaneElements();
    const authAnimating=paintAuthPanes(panes);
    syncTileTints(false,panes);
    syncMaterialProfiles(panes);
    const artworkAnimating=syncGlassRegions(panes);
    const iconAnimating=syncGlassIcons(authDt,true,panes);
    syncRouteSources(panes);
    if(artworkAnimating||iconAnimating)requestRender();
    const animating=interaction.advance(dt,reducedMotion.matches);
    const authHoverAnimating=authHover.advance(authDt,reducedMotion.matches);
    if(instanceCount){
      interaction.writeTo(tileData);
      // Override only route-owned pane lanes AFTER the original squares.
      authHover.writeTo(tileData,tileCount);
      // motion.z is the independent end-of-track transparency; the
      // interaction adapter owns only hover/press, not track opacity.
      for(let i=0;i<tileCount;i++){
        tileData[i*TILE_FLOATS+18]=trackOpacity[i];
        tileData[i*TILE_FLOATS+19]=dismissProgress[i];
      }
      writeStorage(tileBuffer,tileData);
    }
    const homeRuns=mosaicLayoutDirty||canvasStudy?[]:homeVisibleRuns(0,tileCount);
    const homeDrawCount=homeRuns.reduce((n,r)=>n+r[1],0);
    const encoder=device.createCommandEncoder({label:"Glass only frame"});
    renderProjectRegionCapture(encoder);
    // No CSS/DOM capture: directly re-render the CURRENT GPU square tiles
    // into a separate RGBA16F surface atop the original GPU photo. Build
    // its real mip levels in this same submission before the capsule draw.
    // GPU-owned mosaic icon optics are included in this completed lower layer.
    // The backdrop is dynamic ONLY while any black capsule is transitioning
    // toward/away from transparent green glass, avoiding idle GPU overhead.
    const homeCompositeActive=Boolean(audit.homeCtaGlass?.count)&&
      audit.homeCtaGlass.capsules.some(c=>c.opacity>.002&&c.tint>.002);
    const brandSlot=audit.homeCtaGlass?.brandSlot??-1;
    const brandIndex=tileCount+brandSlot,brandVisible=brandSlot>=0&&
      audit.homeCtaGlass?.brandGlyphGlass&&homeVisibleRuns(brandIndex,1).length>0;
    const studioBrand=Boolean(studioEmission&&brandVisible&&(tileCount||streamLayout)&&!mosaicLayoutDirty);
    if(document.body.dataset.studioCanvas==="true")audit.canvasStudy={active:canvasStudy,backdrop:document.body.dataset.canvasBackdrop||"photo",target:document.body.dataset.canvasTarget||"action",sourceEntries:baseSourceEntries.length,drawnSquares:homeDrawCount};
    audit.homeDrawCull={submitted:homeDrawCount,transparent:tileCount-homeDrawCount,
      brandVisible:Boolean(brandVisible)};
    const emission=studioEmission?.sync(trackTiles,sceneTop,physicalWidth/dpr,physicalHeight/dpr);
    if(streamLayout&&emission)audit.streamEmission=emission;
    const liveComposite=homeCompositeActive||studioBrand;
    // Only the simultaneous lit-emission + tinted-CTA case needs a
    // second lower-layer update between the CTA and logo draws.
    const studioLateEmission=!canvasStudy&&studioBrand&&homeCompositeActive&&Boolean(emission.active);
    if(liveComposite)ensureCompositeScene(true);
    // Only the proved continuous local-vector clock has the normal bound
    // used by the dependency clip. CTA consumers and whole-source numeric
    // diagnostics retain the complete original reference attachment.
    const brandP=(tileCount+brandSlot)*TILE_FLOATS,brandM=(tileCount+brandSlot)*MATERIAL_FLOATS;
    const brandR=(tileCount+brandSlot)*REGION_FLOATS;
    const studioActionSlot=audit.studioProjectsClock?.slot??-1;
    const actionIndex=tileCount+studioActionSlot,actionP=actionIndex*TILE_FLOATS;
    const actionVisible=studioActionSlot>=0&&studioClock?.owner&&homeVisibleRuns(actionIndex,1).length>0;
    const canvasWindowSlot=canvasStudy?panes.findIndex(node=>rendererProfile.canvasWindowSurface?.(node)):-1;
    const canvasWindowIndex=tileCount+canvasWindowSlot;
    const canvasWindowVisible=canvasWindowSlot>=0&&homeVisibleRuns(canvasWindowIndex,1).length>0;
    if(canvasStudy&&audit.canvasStudy)audit.canvasStudy.specimenVisible=Boolean(actionVisible||canvasWindowVisible);
    let studioClip=studioBrand&&!homeCompositeActive&&continuous&&glyphHomeContinuous&&
      !routeActiveLayers.length&&compositeScene&&uniform[7]<=0&&uniform[11]===0&&uniform[19]===0&&tileData[brandP+5]===-8&&
      materialData[brandM]===3&&materialData[brandM+1]===-60&&materialData[brandM+2]===6&&materialData[brandM+3]===2&&regionData[brandR+6]===0&&!fullStudioUnderlay?
      studioEmission.clip({rect:Array.from(tileData.subarray(brandP,brandP+4)),dismiss:tileData[brandP+19],dpr,
        viewport:[physicalWidth,physicalHeight],source:[compositeScene.width,compositeScene.height]}):null;
    // Both clock consumers must see the same completed lower attachment.
    // Expand the conservative dependency clip, never sample outside it.
    if(extraClocks.size)studioClip=null;
    if(studioClip&&actionVisible){
      const other=studioEmission.clip({rect:Array.from(tileData.subarray(actionP,actionP+4)),dismiss:0,dpr,viewport:[physicalWidth,physicalHeight],source:[compositeScene.width,compositeScene.height]});
      if(!other)studioClip=null;
      else{const x=Math.min(studioClip[0],other[0]),y=Math.min(studioClip[1],other[1]);studioClip=[x,y,Math.max(studioClip[0]+studioClip[2],other[0]+other[2])-x,Math.max(studioClip[1]+studioClip[3],other[1]+other[3])-y];}
    }
    if(liveComposite&&compositeScene&&homeCapsuleGroup){
      if(continuous){const u=new Float32Array(uniform);u[20]=compositeScene.width;u[21]=compositeScene.height;device.queue.writeBuffer(homeCompositeGlobalsBuffer,0,u);audit.homeCompositeLattice=[compositeScene.width,compositeScene.height];}
      const underlay=encoder.beginRenderPass({colorAttachments:[{
        view:studioBrand?studioEmission.baseView(compositeScene):compositeScene.createView({baseMipLevel:0,mipLevelCount:1}),
        loadOp:"clear",clearValue:[0,0,0,1],storeOp:"store"
      }]});
      underlay.setPipeline(compositeBackdropPipeline);
      underlay.setBindGroup(0,compositeBackdropGroup);
      underlay.draw(3);
      // The original wallpaper is still complete. Restrict only the extra
      // Studio mosaic/lighting fragments to the wordmark's dependency set.
      if(studioClip)underlay.setScissorRect(...studioClip);
      if(tileCount&&!mosaicLayoutDirty){
        underlay.setPipeline(compositeGlassPipeline);
        underlay.setBindGroup(0,compositeGlassGroup);
        drawHomeRuns(underlay,homeRuns);
      }
      // If a CTA also samples this attachment, preserve its original
      // square-only backdrop. Add emission only after the CTA draw.
      if(studioBrand&&!homeCompositeActive&&!canvasStudy)studioEmission.draw(underlay,"underlay");
      underlay.end();
      if(studioBrand)mipStudioLowerLayer(encoder,compositeScene,compositeMips);
      else mipComposite(encoder,compositeScene,compositeMips);
      homeCompositeFrames++;
      audit.homeCtaGlass.compositeFrames=homeCompositeFrames;
    }
    renderRouteDropdownBackdrop(encoder,panes);
    const displayView=OFFSCREEN_CI?offscreenFrame.createView():context.getCurrentTexture().createView();
    const pass=encoder.beginRenderPass({
      colorAttachments:[{view:displayView,loadOp:"clear",clearValue:[0,0,0,1],storeOp:"store"}]
    });
    pass.setPipeline(copyPipeline);pass.setBindGroup(0,copyGroup);
    pass.draw(3);
    if((tileCount||streamLayout||document.body.dataset.studioCanvas==="true")&&!mosaicLayoutDirty){
      pass.setPipeline(glassPipeline);pass.setBindGroup(0,glassGroup);
      drawHomeRuns(pass,homeRuns);
      if(!canvasStudy)studioEmission?.draw(pass,"display");
      pass.setPipeline(glassPipeline);
      // The three scaled capsules are separate instances of the same
      // shader on the HOMEPAGE canvas, under their real DOM text.
      if(audit.homeCtaGlass){
        // Square refraction still reads the original scene; only the three
        // capsules sample the GPU frame including live moving squares.
        pass.setBindGroup(0,homeCompositeActive?homeCapsuleGroup:glassGroup);
        drawHomeRuns(pass,homeVisibleRuns(tileCount,audit.homeCtaGlass.count));
        if(brandVisible&&!studioBrand){
          // Preserve the original wallpaper-only source when no live lower attachment is available.
          pass.setBindGroup(0,glassGroup);
          pass.draw(6,1,0,tileCount+audit.homeCtaGlass.brandSlot);
        }
        // The full reference texture is already complete. Draw the logo
        // at precisely the same position in the draw order, before the
        // render pass ends; avoid a second full swapchain load/store.
        if(studioBrand&&!studioLateEmission){
          pass.setBindGroup(0,homeCapsuleGroup);
          pass.draw(6,1,0,tileCount+brandSlot);
        }
        if(canvasWindowVisible){pass.setBindGroup(0,glassGroup);pass.draw(6,1,0,canvasWindowIndex);}
        if(!studioLateEmission)drawExtraClocks(pass,studioBrand);
        if(actionVisible&&!studioLateEmission){
          const group=studioBrand?studioClockCompositeGroup:studioClockBaseGroup;
          if(group){pass.setBindGroup(0,group);pass.draw(6,1,0,actionIndex);}
        }
      }
    }
    pass.end();
    if(studioBrand){
      // One completed lower attachment, sampled by the original clock
      // shader. Avoid feedback: never read the display render attachment.
      // When a CTA has used the square-only mips, append light afterwards.
      if(studioLateEmission){
        const glow=encoder.beginRenderPass({label:"Studio logo authored optical lower layer",
          colorAttachments:[{view:studioEmission.baseView(compositeScene),loadOp:"load",storeOp:"store"}]});
        studioEmission.draw(glow,"underlay");glow.end();
        mipStudioLowerLayer(encoder,compositeScene,compositeMips);
        const brand=encoder.beginRenderPass({label:"Studio clock glass above squares, silhouettes and emission",
          colorAttachments:[{view:displayView,loadOp:"load",storeOp:"store"}]});
        brand.setPipeline(glassPipeline);brand.setBindGroup(0,homeCapsuleGroup);
        brand.draw(6,1,0,tileCount+brandSlot);
        drawExtraClocks(brand,true);
        if(actionVisible&&studioClockCompositeGroup){brand.setBindGroup(0,studioClockCompositeGroup);brand.draw(6,1,0,actionIndex);}
        brand.end();
      }
      audit.studioLogoBackdrop={source:"completed GPU mosaic + silhouettes + authored optical emission",frames:(audit.studioLogoBackdrop?.frames||0)+1,
        squareInstances:tileCount,icons:audit.glassSilhouettes?.homeIcons?.length||0,activeEmission:emission.active,emissionUploads:emission.uploads,
        sourceSize:[compositeScene.width,compositeScene.height],mipCount:compositeScene.mipLevelCount,
        displayPass:studioLateEmission?"separate-after-cta-emission":"merged-in-display",mipPasses:studioLateEmission?2:1,
        dependencyClip:studioClip,dependencyFraction:studioClip?studioClip[2]*studioClip[3]/(compositeScene.width*compositeScene.height):1};
    }
    // Draw only the route panes above the persistent homepage DOM. This is
    // the very same glassPipeline, bind group, per-pane tint and spring data
    // as the mosaic squares, not a second approximation or CSS overlay.
    if((authContext||OFFSCREEN_CI&&(glyphMaskOwner?.hasAttribute("data-project-detail-clock")||mosaicRouteProof))&&!routeOutlet?.hidden){
      retainedRouteSnapshot=null;
      if(OFFSCREEN_CI&&(!offscreenRouteFrame||offscreenRouteFrame.width!==physicalWidth||offscreenRouteFrame.height!==physicalAuthHeight)){
        offscreenRouteFrame?.destroy();offscreenRouteFrame=device.createTexture({label:"CI real public route framebuffer",size:[physicalWidth,physicalAuthHeight,1],format,usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.COPY_SRC});
      }
      const authPass=encoder.beginRenderPass({
        colorAttachments:[{view:(OFFSCREEN_CI?offscreenRouteFrame:authContext.getCurrentTexture()).createView(),
          loadOp:"clear",clearValue:[0,0,0,0],storeOp:"store"}]
      });
      authPass.setPipeline(glassPipeline);authPass.setBindGroup(0,authGlassGroup);
      if(audit.projectGlass||dropdownSlots.some(Boolean)||routeSourceEntries.some(a=>a.length))drawRoutePanes(authPass);
      else authPass.draw(6,activeRoutePaneCount,0,tileCount);
      authPass.end();
      if(OFFSCREEN_CI)audit.offscreenRouteFrames=(audit.offscreenRouteFrames||0)+1;
    }
    drawStudioSidebar(encoder,panes);
    drawTemplateSearch(encoder,"full");
    device.queue.submit([encoder.finish()]);
    acknowledgeCanvasBackdrop();
    audit.storageUploads=storageWriter.stats();
    audit.frameCount++;
    audit.focusedTile=interaction.focusedTile;
    audit.pressed=interaction.isPressed;
    audit.tint=tint.state;
    if(audit.homeCtaGlass){
      const active=authHover.activeControl;
      audit.homeCtaGlass.activePane=active;
      audit.homeCtaGlass.hover=active>=0?authHover.snapshot(active).hover:0;
      audit.homeCtaGlass.press=active>=0?authHover.snapshot(active).press:0;
    }
    if(audit.projectGlass){
      audit.projectGlass.hovered=authHover.activeControl>=0;
      audit.projectGlass.activePane=authHover.activeControl;
    }
    if(audit.authGlass){
      audit.authGlass.cardHover=authHover.snapshot(0);
      audit.authGlass.controlHover=authHover.activeControl>=1?
        authHover.snapshot(authHover.activeControl):null;
    }
    return animating||authHoverAnimating||authAnimating||artworkAnimating||iconAnimating;
  }
  // Auth-only submission for the card's exit Motion and native scroll.
  // Every route pane shares the unchanged homepage WebGPU shader
  // and material. Scroll events submit this pass before their next RAF. 
  // Retain exact final framebuffer pixels while the gallery geometry is
  // stable. Only changed panes and every band which can refract changed raw
  // artwork are redrawn. Movement, scroll, overlays and resource changes
  // invalidate the snapshot and use the existing complete rendering path.
  function retainedProjectPlan(panes){
    const project=fixedProjectRoot();
    if(!retainRouteEnabled||!continuous||dpr<.5||dpr>4||!project||!project.querySelector(".project-showcase-grid")||
      !project.classList.contains("is-settled")||project.classList.contains("has-project-expansion")||
      project.classList.contains("is-exiting")||routeActiveLayers.length||
      routeSourceEntries.some(a=>a.length)||authUniform[11]!==0||authUniform[19]!==0){
      retainedRouteSnapshot=null;return null;
    }
    const globals=[audit.sceneBuilds,glyphMaskKey,...authUniform.slice(0,2),...authUniform.slice(3,8),...authUniform.slice(11)].join("|");
    const records=panes.map((node,i)=>{
      const slot=tileCount+i,p=slot*TILE_FLOATS,b=slot*REGION_FLOATS,m=slot*MATERIAL_FLOATS,ic=slot*GLASS_ICON_FLOATS;
      const rect=Array.from(tileData.subarray(p,p+4));
      const art=regionData[b+3]>0||regionData[b+4]>0;
      return {node,rect,geometry:Array.from(tileData.subarray(p,p+12)).join("|"),
        opacity:tileData[p+18],dismiss:tileData[p+19],
        band:regionData[b],artKey:art?[...regionData.subarray(b,b+REGION_FLOATS),artworkAtlas.layerRevision(regionData[b+2]-1)].join("|"):"",
        key:[...tileData.subarray(p+12,p+20),...regionData.subarray(b,b+REGION_FLOATS),
          ...materialData.subarray(m,m+MATERIAL_FLOATS),...tintData.subarray(slot*4,slot*4+4),
          ...iconData.subarray(ic,ic+GLASS_ICON_FLOATS)].join("|"),detail:paneDetailViews[i]};
    });
    if(records.some(r=>r.dismiss!==0)){retainedRouteSnapshot=null;return null;}
    const prior=retainedRouteSnapshot;
    retainedRouteSnapshot={project,globals,records,width:physicalWidth,height:physicalAuthHeight,
      coverage:silhouetteAtlas.coverageView,field:continuous?.fieldView,glyph:glyphMaskTexture};
    const next=retainedRouteSnapshot;
    if(!retainedRoute||retainedRoute.width!==physicalWidth||retainedRoute.height!==physicalAuthHeight){
      retainedRoute?.destroy();
      retainedRoute=device.createTexture({label:"Exact retained Projects display",size:[physicalWidth,physicalAuthHeight,1],format,
        usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.COPY_SRC});
      return {full:true};
    }
    if(!prior||prior.project!==project||prior.globals!==globals||prior.width!==next.width||prior.height!==next.height||
      prior.coverage!==next.coverage||prior.field!==next.field||prior.glyph!==next.glyph||
      prior.records.length!==records.length||records.some((r,i)=>r.node!==prior.records[i].node||r.geometry!==prior.records[i].geometry))return {full:true};
    const changed=new Set();
    const overlap=(a,b)=>a[0]<b[0]+b[2]&&a[0]+a[2]>b[0]&&a[1]<b[1]+b[3]&&a[1]+a[3]>b[1];
    // Clear refraction is bounded by 60 logical px, and the half-scale
    // capture samples at most its first few mip levels. 160 logical px
    // includes all bilinear/trilinear source support and numerical guards.
    const opticalGuard=160*dpr;
    for(let i=0;i<records.length;i++){
      const a=records[i],b=prior.records[i];
      if(a.key!==b.key||a.detail!==b.detail||a.artKey!==b.artKey)changed.add(i);
      if(a.artKey!==b.artKey){
        const [x,y,w,h]=a.rect,source=[x-opticalGuard,y-opticalGuard,w+2*opticalGuard,h+2*opticalGuard];
        records.forEach((r,j)=>{
          if(r.band<=0)return;
          const [x,y,w,h]=r.rect;
          if(overlap(source,[x,y+h-r.band,w,r.band]))changed.add(j);
        });
      }
    }
    const rects=[];
    for(const i of changed){
      const a=records[i],b=prior.records[i];if(a.opacity<=0&&b.opacity<=0)continue;
      const [x,y,w,h]=a.rect;
      let left=Math.max(0,Math.floor((x-4)/2)*2),top=Math.max(0,Math.floor((y-4)/2)*2);
      let right=Math.min(physicalWidth,Math.ceil((x+w+4)/2)*2),bottom=Math.min(physicalAuthHeight,Math.ceil((y+h+4)/2)*2);
      if(right<=left||bottom<=top)continue;
      let rect=[left,top,right-left,bottom-top];
      // Merge overlaps; each retained pixel is cleared and rendered only once.
      for(let j=0;j<rects.length;){
        const other=rects[j];if(!overlap(rect,other)){j++;continue;}
        const l=Math.min(rect[0],other[0]),t=Math.min(rect[1],other[1]),r=Math.max(rect[0]+rect[2],other[0]+other[2]),b=Math.max(rect[1]+rect[3],other[1]+other[3]);
        rect=[l,t,r-l,b-t];rects.splice(j,1);j=0;
      }
      rects.push(rect);
    }
    const area=rects.reduce((n,r)=>n+r[2]*r[3],0);
    return area>physicalWidth*physicalAuthHeight*.75?{full:true}:{full:false,rects,area};
  }
  function renderRetainedProject(encoder,plan){
    if(!plan)return false;
    if(!plan.full&&!plan.rects.length){retainedStats.unchangedFrames++;retainedStats.lastDirtyPixels=0;audit.projectRetained={...retainedStats};return true;}
    const pass=encoder.beginRenderPass({label:"Retained exact Projects display",colorAttachments:[{
      view:retainedRoute.createView(),loadOp:plan.full?"clear":"load",clearValue:[0,0,0,0],storeOp:"store"}]});
    if(plan.full){drawRoutePanes(pass);retainedStats.fullFrames++;retainedStats.lastDirtyPixels=physicalWidth*physicalAuthHeight;}
    else{
      for(const rect of plan.rects){
        pass.setScissorRect(...rect);pass.setPipeline(routeClearPipeline);pass.draw(3);
        drawRoutePanes(pass);
      }
      retainedStats.partialFrames++;retainedStats.lastDirtyPixels=plan.area;
    }
    pass.end();
    encoder.copyTextureToTexture({texture:retainedRoute},{texture:authContext.getCurrentTexture()},[physicalWidth,physicalAuthHeight,1]);
    audit.projectRetained={...retainedStats};
    return true;
  }
  function drawTemplateSearch(encoder,framePath){
    if(rendererProfile.templateTopbarActive?.(document.body)){
      templateTopbarActive=true;
      if(!templateTopbar)templateTopbar=rendererProfile.createTemplateTopbar({device,format,continuous:!!continuous,offscreen:OFFSCREEN_CI,mipPipeline,wake:requestRender});
      if(templateTopbarEntries)templateTopbar?.draw(encoder,{pipeline:glassPipeline,entries:templateTopbarEntries,dpr,audit,framePath});
    }else if(templateTopbarActive){
      templateTopbar?.hide();templateTopbarActive=false;delete audit.projectTemplateSearch;delete audit.projectTemplateHeaderReadback;
    }
  }
  function renderAuthOnly(){
    if(!authContext||!instanceCount||stopped)return false;
    if(!optics.ensure())return false;
    if(streamLayout&&tileCount&&streamShouldSleep()){
      const stream=updateStreamingMosaic(root,innerWidth,audit.sceneCSSHeight,trackSeconds/TRACK_SECONDS*7,{suspended:true});
      if(stream?.changed){
        streamLayout=stream.layout;rebuildMosaicInstances({membershipOnly:true});
        if(studioEmission)audit.streamEmission=studioEmission.sync([],sceneTop,physicalWidth/dpr,physicalHeight/dpr);
        audit.mosaicStream=stream.stats;root.dataset.gpuTileCount=String(tileCount);
      }
    }
    const now=performance.now();
    const dt=Math.max(0,(now-lastAuthFrameTime)/1000);
    lastAuthFrameTime=now;
    syncProjectScrollPresentation();
    syncAuthCanvasSize();
    writeUniform();
    syncBaseSources();
    if(scenePending)buildScene();
    const panes=authPaneElements();
    const authAnimating=paintAuthPanes(panes);
    syncTileTints(false,panes);
    syncMaterialProfiles(panes);
    const artworkAnimating=syncGlassRegions(panes);
    const iconAnimating=syncGlassIcons(dt,false,panes);
    syncRouteSources(panes);
    const hoverAnimating=authHover.advance(dt,reducedMotion.matches);
    authHover.writeTo(tileData,tileCount);
    writeStorage(tileBuffer,tileData);
    const encoder=device.createCommandEncoder({label:"Public-route-only glass frame"});
    renderProjectRegionCapture(encoder);
    renderRouteDropdownBackdrop(encoder,panes);
    if(!renderRetainedProject(encoder,retainedProjectPlan(panes))){
      const pass=encoder.beginRenderPass({
        colorAttachments:[{view:authContext.getCurrentTexture().createView(),
          loadOp:"clear",clearValue:[0,0,0,0],storeOp:"store"}]
      });
      pass.setPipeline(glassPipeline);pass.setBindGroup(0,authGlassGroup);
      if(audit.projectGlass||dropdownSlots.some(Boolean)||routeSourceEntries.some(a=>a.length))drawRoutePanes(pass);
      else pass.draw(6,activeRoutePaneCount,0,tileCount);
      pass.end();
    }
    drawTemplateSearch(encoder,"route-only");
    device.queue.submit([encoder.finish()]);
    audit.storageUploads=storageWriter.stats();
    audit.frameCount++;
    audit.authOnlyFrames=(audit.authOnlyFrames||0)+1;
    if(audit.projectGlass){
      audit.projectGlass.hovered=authHover.activeControl>=0;
      audit.projectGlass.activePane=authHover.activeControl;
    }
    if(audit.authGlass){
      audit.authGlass.cardHover=authHover.snapshot(0);
      audit.authGlass.controlHover=authHover.activeControl>=1?
        authHover.snapshot(authHover.activeControl):null;
    }
    return authAnimating||hoverAnimating||artworkAnimating||iconAnimating;
  }
  function dispose(){
    tileBuffer?.destroy();tintTileBuffer?.destroy();materialBuffer?.destroy();regionBuffer?.destroy();artworkAtlas.dispose();iconBuffer?.destroy();referenceIconBuffer?.destroy();referenceCoverage?.dispose();referenceGlyphTexture?.destroy();silhouetteAtlas.dispose();continuous?.dispose();
    studioClock?.owner?.removeAttribute("data-glass-text-ready");studioClock?.texture?.destroy();for(const clock of extraClocks.values())clock.texture.destroy();extraClocks.clear();glyphMaskOwner?.removeAttribute("data-glass-text-ready");glyphMaskTexture.destroy();if(glyphAlphaTexture!==glyphMaskTexture)glyphAlphaTexture?.destroy();emptyDetail.destroy();detailGroups.clear();
    scene?.destroy();compositeScene?.destroy();projectRegionScene?.destroy();secondRouteScene?.destroy();retainedRoute?.destroy();sourcePainter.dispose();canvasControlSource.dispose();nativeOcclusion.clear();
    offscreenFrame?.destroy();offscreenRouteFrame?.destroy();photo.destroy();studioEmission?.dispose();
    templateTopbar?.dispose();
    studioNavOffscreen?.destroy();studioNavGlobals?.destroy();studioNavTopbar?.destroy();studioNavCanvas?.remove();studioNavButton?.removeAttribute("data-studio-glass-ready");
    globalsBuffer.destroy();authGlobalsBuffer.destroy();routeCompositeGlobalsBuffer.destroy();if(continuous)homeCompositeGlobalsBuffer.destroy();routeCompositeDetailGroups.clear();
  }
  await iconsReady;
  await coverageReady;
  mark("authored-assets-ready");
  await waitForVisibleHome();
  await optics.prepare();
  engine={rebuild,render,renderAuthOnly,flushResize,dispose,device,ensureOptics:optics.ensure};
  mark("submit-first-gpu-frame");
  device.pushErrorScope("out-of-memory");
  device.pushErrorScope("validation");
  try{
    rebuild();
    render();
    if(OFFSCREEN_CI&&streamLayout&&tileCount&&new URLSearchParams(location.search).has("glass-source-proof")){
      // Read the actual first submitted instance buffer before revealing
      // the renderer. No extra copy is made outside proof mode.
      const bytes=tileCount*TILE_FLOATS*4,keys=trackTiles.map(tile=>tile.dataset.mosaicKey);
      const first={layout:{...audit.mosaicStream},dpr,sceneTop};
      const read=device.createBuffer({size:bytes,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
      try{
        const enc=device.createCommandEncoder({label:"First streaming frame geometry proof"});
        enc.copyBufferToBuffer(tileBuffer,0,read,0,bytes);device.queue.submit([enc.finish()]);
        await read.mapAsync(GPUMapMode.READ);
        const values=new Float32Array(read.getMappedRange());
        audit.firstMosaicGeometry={...first,cells:keys.map((key,i)=>({key,rect:Array.from(values.subarray(i*TILE_FLOATS,i*TILE_FLOATS+4))}))};
      }finally{read.destroy();}
    }
  }catch(error){
    await device.popErrorScope();await device.popErrorScope();throw error;
  }
  // A valid initial command buffer has been submitted. Reject GPU pipeline
  // errors before removing the CSS fallback background.
  mark("wait-first-gpu-frame");
  await device.queue.onSubmittedWorkDone();
  const frameValidation=await device.popErrorScope(),frameMemory=await device.popErrorScope();
  if(frameValidation||frameMemory)throw Error("Initial WebGPU frame: "+(frameValidation||frameMemory).message);
  if(OFFSCREEN_CI){
    // CI-only GPU byte-level output proof (NOT screenshot acceptance and
    // NOT a CPU backdrop copy). Verify that the actual fragment result
    // reaches a nontransparent output attachment on a software GPU.
    const readback=device.createBuffer({
      size:256,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ
    });
    const encoder=device.createCommandEncoder({label:"One-pixel CI byte proof"});
    encoder.copyTextureToBuffer(
      {texture:offscreenFrame,
       origin:{x:Math.floor(physicalWidth/2),y:Math.floor(physicalHeight/2),z:0}},
      {buffer:readback,bytesPerRow:256,rowsPerImage:1},
      {width:1,height:1,depthOrArrayLayers:1}
    );
    device.queue.submit([encoder.finish()]);
    await readback.mapAsync(GPUMapMode.READ);
    const rgba=Array.from(new Uint8Array(readback.getMappedRange()).slice(0,4));
    readback.unmap();
    readback.destroy();
    if(rgba[3]!==255)throw Error("GPU offscreen output alpha proof failed: "+rgba);
    audit.offscreenPixelProof=rgba;
  }
  // Reveal only a completed backdrop/zero-progress frame, then start entry.
  introStart=performance.now();
  root.dataset.glassStartup=OFFSCREEN_CI?"fallback":"ready";
  document.body.dataset.gpuScene=OFFSCREEN_CI?"offscreen-proof":"ready";
  if(authContext)document.body.dataset.authGpuScene="ready";
  audit.authPresentation=authUsesCompositor()?
    "native-backdrop+WebGPU-material-highlights":
    authContext?"shared-pipeline-transparent-overlay":"offscreen-ci";
  audit.status="ready";
  root.dataset.gpuRenderer="webgpu";
  root.dataset.gpuPresentation=OFFSCREEN_CI?"offscreen-ci":"visible-canvas";
  root.dataset.gpuStatus="ready";
  mark("ready");
  notifyGlassStartup();
  root.dataset.gpuMipLevels=String(audit.mipCount);
  root.dataset.gpuSdfModes=JSON.stringify(audit.sdfModes);
  root.dataset.gpuTileCount=String(audit.tiles);
  document.querySelectorAll(".cta6-tile--plain,.cta6-tile--icon")
    .forEach(tile=>tile.classList.add("cta6-tile--webgpu"));
  trackRunning=!reducedMotion.matches&&(trackResumeRequested||
    (dismissStart===null&&restoreStart===null));
  lastFrameTime=performance.now();
  reducedMotion.addEventListener?.("change",()=>{
    if(stopped)return;
    trackRunning=!reducedMotion.matches&&(trackResumeRequested||
      (dismissStart===null&&restoreStart===null));
    if(reducedMotion.matches&&dismissStart===null&&restoreStart===null)trackSeconds=0;
    requestRender();
  });
  // Browser-only interaction model. No DOM screenshot, no scene/mip rebuild,
  // no global mutable native material. Each tile keeps independent spring state.
  const panePointerOrigin=()=>studioNavButton||authPaneElements()[0]?.hasAttribute("data-home-cta-glass")?
    sceneTop:authOriginTop();
  let studioClockPointer=false;
  const movePointer=event=>{
    if(activePointerId!==null&&event.pointerId!==activePointerId)return;
    if(event.pointerType==="touch"&&activePointerId===null)return;
    const over=Boolean(event.target?.closest?.("[data-studio-projects-clock]"));
    if(over!==studioClockPointer){studioClockPointer=over;pointerPressFramePending=true;}
    pointer.x=event.clientX;pointer.y=event.clientY;pointer.enabled=1;
    interaction.move(event.clientX*dpr,(event.clientY-sceneTop)*dpr);
    authHover.move(event.clientX*dpr,(event.clientY-panePointerOrigin())*dpr);
    requestRender();
  };
  const downPointer=event=>{
    if(event.isPrimary===false||event.button>0 ||
       (activePointerId!==null&&activePointerId!==event.pointerId))return;
    activePointerId=event.pointerId;
    interaction.move(event.clientX*dpr,(event.clientY-sceneTop)*dpr);
    authHover.move(event.clientX*dpr,(event.clientY-panePointerOrigin())*dpr);
    const homePress=authPaneElements()[0]?.hasAttribute("data-home-cta-glass")===true
      &&(authHover.activeControl>=0||event.target?.closest?.("[data-studio-projects-clock]"));
    interaction.setPressed(true);
    const closePress=event.target?.closest?.(".project-showcase-expand-close")!=null;
    authHover.setPressed(true,{tapImpulse:homePress||closePress});
    if(homePress||closePress)pointerPressFramePending=true;
    requestRender();
  };
  const upPointer=event=>{
    if(activePointerId!==event.pointerId)return;
    const homeRelease=authPaneElements()[0]?.hasAttribute("data-home-cta-glass")===true
      &&(authHover.activeControl>=0||studioClockPointer||event.target?.closest?.("[data-studio-projects-clock]"));
    activePointerId=null;interaction.setPressed(false);authHover.setPressed(false);
    if(homeRelease)pointerPressFramePending=true;
    if(event.pointerType==="touch"){
      pointer.enabled=0;interaction.clear();authHover.clear();
    }else{
      interaction.move(event.clientX*dpr,(event.clientY-sceneTop)*dpr);
      authHover.move(event.clientX*dpr,(event.clientY-panePointerOrigin())*dpr);
    }
    requestRender();
  };
  const cancelPointer=event=>{
    if(activePointerId!==null&&event.pointerId!==activePointerId)return;
    activePointerId=null;pointer.enabled=0;
    interaction.clear();authHover.clear();requestRender();
  };
  window.addEventListener("pointermove",movePointer,{passive:true});
  window.addEventListener("pointerdown",downPointer,{passive:true});
  window.addEventListener("pointerup",upPointer,{passive:true});
  window.addEventListener("pointercancel",cancelPointer,{passive:true});
  window.addEventListener("pointerout",event=>{
    if(event.relatedTarget)return;
    cancelPointer(event);
  },{passive:true});
  window.addEventListener("blur",()=>{
    activePointerId=null;pointer.enabled=0;
    interaction.clear();authHover.clear();requestRender();
  });
  audit.interaction="per-tile browser-only hover/press spring, pointer/touch/pen";
  audit.iconFade="track-alpha inherited + shader-matched per-glyph spatial alpha; no DOM mosaic clipping";
  // Continuous-GPU resize contract:
  // CSS glass and WebGPU glass use DIFFERENT face/color models. Switching
  // to CSS glass during resize caused the user-visible tint/scheme flash.
  // Never change the presentation mode when the window is resized.
  // Coalesce window and ResizeObserver notifications into the existing RAF.
  // Update the explicit CSS size, physical backing, full mip pyramid and
  // geometry together in that pre-paint callback, never scale an old texture
  // to the new size or swap to CSS glass while dragging.
  // GPU completion is recorded for telemetry, never used as a color swap.
  // React mounts/unmounts and animates route panes independently.
  // Wake this same GPU frame loop without ever capturing DOM pixels.
  const authObserver=routeOutlet?new MutationObserver(records=>{
    // These two elements are renderer-owned. Their inline dimensions were
    // already applied and sampled in the submitting frame. Observing their
    // own writes used to cause one extra full glass frame per width change.
    if(records.every(record=>record.type==="attributes"&&record.attributeName==="style"&&
      (record.target===authCanvas||record.target===projectScrollSpacer))){
      audit.redundantInternalMutations=(audit.redundantInternalMutations||0)+1;
      return;
    }
    requestRender();
  }):null;
  if(routeOutlet)authObserver.observe(routeOutlet,{
    childList:true,subtree:true,attributes:true,
    attributeFilter:["style","class","disabled","data-project-art-gpu-ready"]
  });
  // Native scroll can be composited ahead of requestAnimationFrame. Submit
  // the glass-only GPU pass immediately inside the real scroll event, using
  // the canvas's actual viewport rect, not a predictive scrollTop value.
  const onAuthScroll=()=>{
    if(authUsesCompositor()||stopped||!engine||!homeActive())return;
    // Width changes can clamp native scrollTop as the grid reflows. Do not
    // submit a second pane frame against the old viewport dimensions.
    if(audit.resizePending||Math.floor(innerWidth*(devicePixelRatio||1))!==physicalWidth){
      onSize();requestRender();return;
    }
    const gated=studioDetailActive()&&!opticalAuditPaused;
    if(gated&&homeFrameGate.defer()){audit.studioRouteGpuCoalescedFrames=(audit.studioRouteGpuCoalescedFrames||0)+1;return;}
    if(OFFSCREEN_CI){requestRender();return;}
    if(fixedProjectRoot()){
      // Commit foreground translation and matching fixed-wallpaper GPU
      // frame within the same main-thread rendering turn. No old sampled
      // wallpaper is carried by a compositor-scrollable canvas.
      if(raf){cancelAnimationFrame(raf);raf=0;}
      try{
        const animating=engine.renderAuthOnly();
        audit.projectScrollSynchronousFrames=(audit.projectScrollSynchronousFrames||0)+1;
        if(gated)submitGatedFrame();
        if(animating)requestRender();
      }catch(error){void fallback(error);}
      return;
    }
    authScrollRefreshUntil=performance.now()+AUTH_ELASTIC_SETTLE_MS;
    if(routeOpticsActive()&&
       document.body.dataset.authGpuScene==="ready"){
      try{
        engine.renderAuthOnly();
        audit.authSynchronousScrollFrames=(audit.authSynchronousScrollFrames||0)+1;
        audit.authSynchronousScrollAt=performance.now();
        if(gated)submitGatedFrame();
      }catch(error){void fallback(error);return;}
    }
    requestRender();
  };
  // Wheel/touch can initiate native elastic motion before (or even without)
  // scrollTop changing. Keep checking the observed compositor displacement.
  const armElasticRefresh=()=>{
    if(authUsesCompositor()||fixedProjectRoot()||!routeOpticsActive())return;
    authScrollRefreshUntil=performance.now()+AUTH_ELASTIC_SETTLE_MS;
    requestRender();
  };
  routeOutlet?.addEventListener("scroll",onAuthScroll,{passive:true});
  routeOutlet?.addEventListener("wheel",armElasticRefresh,{passive:true});
  routeOutlet?.addEventListener("touchmove",armElasticRefresh,{passive:true});
  window.addEventListener("dofinances:studio-mosaic-change",event=>{if(event.detail?.urgent)pointerPressFramePending=true;requestRender();});
  window.addEventListener("dofinances:glass-dropdown-change",requestRender);
  window.addEventListener("dofinances:logo-oval-change",requestRender);
  if(studioLogoSampling(document.body))window.addEventListener("dofinances:studio-emission-frame",requestRender);
  window.addEventListener("dofinances:public-route-mounted",requestRender);
  window.addEventListener("dofinances:mosaic-asset-ready",requestRender);
  document.addEventListener("load",event=>{if(event.target?.localName==="img")requestRender();},true);
  document.fonts?.ready.then(()=>{sourcePainter.invalidate();requestRender();});
  const materialObserver=new MutationObserver(()=>requestRender());
  materialObserver.observe(document.documentElement,{subtree:true,attributes:true,
    attributeFilter:["data-glass-material","data-clock-tint"]});
  const authSizeObserver=routeMount?new ResizeObserver(()=>{
    // The resize frame has already measured and submitted these exact
    // route dimensions. Do not enqueue a second full optical frame for
    // its post-layout observer notification.
    if(fixedProjectRoot()&&routeSizeKey()===submittedRouteSize){
      audit.redundantRouteResizeNotifications=(audit.redundantRouteResizeNotifications||0)+1;
      return;
    }
    requestRender();
  }):null;
  if(routeMount)authSizeObserver.observe(routeMount);
  let resizeGeneration=0;
  const layoutKey=()=>{
    const viewport=actualSceneViewport(),b=root.getBoundingClientRect();
    return [innerWidth,innerHeight,devicePixelRatio||1,viewport.top,
      viewport.height,b.left,b.top,b.width,b.height].join("|");
  };
  let lastLayoutKey=layoutKey();
  audit.resizePresentation="continuous-webgpu";
  audit.resizePending=false;
  // A native window/DPR notification must not force synchronous layout.
  // Read live geometry once in the scheduled resize frame. ResizeObserver
  // delivery already follows layout, and can retain the exact no-op check.
  const onSize=(native=false)=>{
    if(stopped||!homeActive())return;
    if(audit.resizePending){
      audit.coalescedResizeNotifications=(audit.coalescedResizeNotifications||0)+1;
      return;
    }
    if(native!==true&&layoutKey()===lastLayoutKey)return;
    audit.resizeEvents=(audit.resizeEvents||0)+1;
    audit.resizePending=true;
    requestRender();
  };
  function flushResize(){
    const nextKey=layoutKey();
    audit.resizePending=false;
    if(nextKey===lastLayoutKey)return null;
    lastLayoutKey=nextKey;
    const generation=++resizeGeneration;
    const start=performance.now();
    engine.rebuild({deferDismissedMosaic:true});
    const animating=engine.render();
    audit.resizeSubmissions=(audit.resizeSubmissions||0)+1;
    audit.resizeSubmittedFrame=audit.frameCount;
    audit.resizeCpuMs=performance.now()-start;
    device.queue.onSubmittedWorkDone().then(()=>{
      if(stopped||generation!==resizeGeneration)return;
      audit.resizeCompletions=(audit.resizeCompletions||0)+1;
    }).catch(fallback);
    return animating;
  }
  // The explicit invalidation contract for future moving squares/content:
  // reflowTiles rewrites only tile positions; invalidateBackdrop triggers
  // the scene+mip rebuild. Neither action reads rendered DOM pixels.
  window.__dashboardGpuControls=Object.freeze({
    prepareRouteOptics:path=>optics.prefetch(rendererProfile.requiresLinkedOptics({dataset:{}},path,"")),
    switchStudioSurface,
    reflowTiles:()=>{if(!stopped){engine.rebuild();requestRender()}},
    setMaterial:(element,material)=>{
      validateGlassMaterial(material);
      if(!(element instanceof Element))throw new TypeError("Glass surface element required");
      element.setAttribute("data-glass-material",material);requestRender();
    },
    invalidateBackdrop:()=>{if(!stopped){scenePending=true;requestRender()}},
    ...(OFFSCREEN_CI&&studioLogoSampling(document.body)&&new URLSearchParams(location.search).has("glass-source-proof")?{
      async pauseOffscreenOpticalAudit(paused){
        if(!reducedMotion.matches)throw Error("Optical audit requires stationary reduced-motion geometry");
        opticalAuditPaused=paused===true;
        if(opticalAuditPaused){
          if(raf){cancelAnimationFrame(raf);raf=0;}
          await device.queue.onSubmittedWorkDone();
        }else{lastFrameTime=performance.now();onSize(true);requestRender();}
        return audit.frameCount;
      }
    }:{}),
    ...(mosaicSourceProof?{
      async seekMosaicPhaseForProof(phase){
        if(!mosaicClockProof||!streamLayout||!trackRunning||!Number.isFinite(phase)||phase<0)throw Error("Explicit running mosaic clock proof required");
        await device.queue.onSubmittedWorkDone();
        trackSeconds=phase*TRACK_SECONDS/7;lastFrameTime=performance.now();
        requestRender();return phase;
      },
      async mosaicCoverageProof(){
        if(!streamLayout||!tileCount||!silhouetteAtlas.coverageTexture)throw Error("No live streaming coverage");
        const bytes=tileCount*GLASS_ICON_FLOATS*4,keys=trackTiles.map(tile=>tile.dataset.mosaicKey);
        const lanes=device.createBuffer({size:bytes,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
        let read=null;
        try{
          const enc=device.createCommandEncoder({label:"Streaming coverage instance lanes"});
          enc.copyBufferToBuffer(iconBuffer,0,lanes,0,bytes);device.queue.submit([enc.finish()]);
          await lanes.mapAsync(GPUMapMode.READ);
          const values=new Float32Array(lanes.getMappedRange()),cells=[];
          for(let i=0;i<keys.length;i++){
            const p=i*GLASS_ICON_FLOATS,layer=values[p+16]-1;
            if(layer>=0)cells.push({key:keys[i],layer,width:values[p+17],height:values[p+18],vector:values[p+19]});
          }
          const texture=silhouetteAtlas.coverageTexture,stride=Math.ceil(texture.width/256)*256,layerBytes=stride*texture.height;
          if(cells.length){
            read=device.createBuffer({size:cells.length*layerBytes,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
            const copy=device.createCommandEncoder({label:"Native SVG coverage layer proof"});
            cells.forEach((c,i)=>copy.copyTextureToBuffer({texture,origin:[0,0,c.layer]},
              {buffer:read,offset:i*layerBytes,bytesPerRow:stride,rowsPerImage:texture.height},[c.width,c.height,1]));
            device.queue.submit([copy.finish()]);await read.mapAsync(GPUMapMode.READ);
            const alpha=new Uint8Array(read.getMappedRange());
            for(const [i,c] of cells.entries()){
              let covered=0,partial=0;const packed=new Uint8Array(c.width*c.height);
              for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++){const a=alpha[i*layerBytes+y*stride+x];packed[y*c.width+x]=a;if(a>0)covered++;if(a>0&&a<255)partial++;}
              c.covered=covered;c.partial=partial;
              c.digest=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",packed)),v=>v.toString(16).padStart(2,"0")).join("");
            }
          }
          return {cells,capacity:texture.depthOrArrayLayers,high:cells.filter(c=>c.layer>=32)};
        }finally{read?.destroy();lanes.destroy();}
      },
      async mosaicCullProof(){
        if(!streamLayout||!tileCount||!reducedMotion.matches)throw Error("Stationary live mosaic required");
        const count=tileCount,runs=homeVisibleRuns(0,count);
        const proof=async(pipeline,group,width,height,targetFormat,bpp)=>{
          const stride=Math.ceil(width*bpp/256)*256,length=stride*height;
          const texture=device.createTexture({label:"Isolated culled/unconditional glass proof",size:[width,height],format:targetFormat,usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.COPY_SRC});
          const read=device.createBuffer({size:length*2,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
          try{
            const enc=device.createCommandEncoder({label:"Same-frame unconditional versus culled square pixels"});
            for(let mode=0;mode<2;mode++){
              const pass=enc.beginRenderPass({colorAttachments:[{view:texture.createView(),loadOp:"clear",clearValue:[0,0,0,0],storeOp:"store"}]});
              pass.setPipeline(pipeline);pass.setBindGroup(0,group);
              if(mode)drawHomeRuns(pass,runs);else pass.draw(6,count,0,0);
              pass.end();
              enc.copyTextureToBuffer({texture},{buffer:read,offset:mode*length,bytesPerRow:stride,rowsPerImage:height},[width,height,1]);
            }
            device.queue.submit([enc.finish()]);await read.mapAsync(GPUMapMode.READ);
            const data=new Uint8Array(read.getMappedRange());let differences=0,nonzero=0;
            for(let y=0;y<height;y++)for(let x=0;x<width*bpp;x++){
              const i=y*stride+x;if(data[i]!==data[i+length])differences++;if(data[i])nonzero++;
            }
            return {width,height,bytes:width*height*bpp,differences,nonzero};
          }finally{read.destroy();texture.destroy();}
        };
        const display=await proof(glassPipeline,glassGroup,physicalWidth,physicalHeight,format,4);
        const reference=await proof(compositeGlassPipeline,compositeGlassGroup,sourceWidth,sourceHeight,"rgba16float",8);
        return {instances:count,submitted:runs.reduce((n,r)=>n+r[1],0),display,reference};
      },
      async mosaicRoutePixelProof(){
        if(!mosaicRouteProof||!offscreenRouteFrame||routeOutlet?.hidden)throw Error("No actual route attachment");
        const width=offscreenRouteFrame.width,height=offscreenRouteFrame.height,stride=Math.ceil(width*4/256)*256;
        const read=device.createBuffer({size:stride*height,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
        try{
          const enc=device.createCommandEncoder({label:"Persistent route fragment output"});
          enc.copyTextureToBuffer({texture:offscreenRouteFrame},{buffer:read,bytesPerRow:stride,rowsPerImage:height},[width,height,1]);device.queue.submit([enc.finish()]);
          await read.mapAsync(GPUMapMode.READ);const bytes=new Uint8Array(read.getMappedRange());let coverage=0,partial=0;
          for(let y=0;y<height;y++)for(let x=0;x<width;x++){const a=bytes[y*stride+x*4+3];if(a>0)coverage++;if(a>0&&a<255)partial++;}
          return {width,height,coverage,partial};
        }finally{read.destroy();}
      },
      async mosaicGeometryProof(){
        if(!streamLayout||!tileCount)throw Error("No live streaming mosaic");
        const bytes=tileCount*TILE_FLOATS*4,keys=trackTiles.map(tile=>tile.dataset.mosaicKey);
        const result={layout:{...audit.mosaicStream},sceneTop,dpr,frame:audit.frameCount};
        const read=device.createBuffer({size:bytes,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
        try{
          const enc=device.createCommandEncoder({label:"Streaming mosaic uploaded geometry proof"});
          enc.copyBufferToBuffer(tileBuffer,0,read,0,bytes);device.queue.submit([enc.finish()]);
          await read.mapAsync(GPUMapMode.READ);const values=new Float32Array(read.getMappedRange());
          return {...result,cells:keys.map((key,i)=>({key,rect:Array.from(values.subarray(i*TILE_FLOATS,i*TILE_FLOATS+4)),alpha:values[i*TILE_FLOATS+18]}))};
        }finally{read.destroy();}
      },
      async routeTitlePixelProof(){
        if(!OFFSCREEN_CI||!offscreenRouteFrame||!glyphMaskOwner?.hasAttribute("data-project-detail-clock"))throw Error("No rendered route title");
        const i=authPaneElements().indexOf(glyphMaskOwner),slot=tileCount+i;if(i<0)throw Error("No route title slot");
        const p=slot*TILE_FLOATS,x=Math.max(0,Math.floor(tileData[p])),y=Math.max(0,Math.floor(tileData[p+1]));
        const w=Math.min(physicalWidth-x,Math.ceil(tileData[p+2])),h=Math.min(physicalAuthHeight-y,Math.ceil(tileData[p+3]));
        if(w<1||h<1)throw Error("No visible route title pixels");
        // Isolate the real title draw on a transparent attachment using its
        // submitted GPU bindings, artwork source and geometry, then read back.
        const t=device.createTexture({label:"Isolated route title GPU readback",size:[physicalWidth,physicalAuthHeight],format,usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.COPY_SRC});
        const stride=Math.ceil(w*4/256)*256,b=device.createBuffer({size:stride*h,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
        try{const enc=device.createCommandEncoder({label:"Route title exact pixel proof"}),pass=enc.beginRenderPass({colorAttachments:[{view:t.createView(),loadOp:"clear",clearValue:[0,0,0,0],storeOp:"store"}]});
          pass.setPipeline(glassPipeline);pass.setBindGroup(0,authGlassGroup);pass.draw(6,1,0,slot);pass.end();enc.copyTextureToBuffer({texture:t,origin:[x,y,0]},{buffer:b,bytesPerRow:stride,rowsPerImage:h},[w,h,1]);device.queue.submit([enc.finish()]);await b.mapAsync(GPUMapMode.READ);
          const bytes=new Uint8Array(b.getMappedRange());let coverage=0,partial=0;for(let row=0;row<h;row++)for(let col=0;col<w;col++){const alpha=bytes[row*stride+col*4+3];if(alpha>0)coverage++;if(alpha>0&&alpha<255)partial++;}
          return {width:w,height:h,coverage,partial,dpr};
        }finally{b.destroy();t.destroy();}
      },
      async clockDisplayProof(rect,mode="digest"){
        if(!offscreenFrame||!Array.isArray(rect)||rect.length!==4||!rect.every(Number.isFinite))throw TypeError("Clock proof region required");
        const x=Math.max(0,Math.floor(rect[0]*dpr)),y=Math.max(0,Math.floor((rect[1]-sceneTop)*dpr));
        const w=Math.min(offscreenFrame.width-x,Math.max(1,Math.ceil(rect[2]*dpr)));
        const h=Math.min(offscreenFrame.height-y,Math.max(1,Math.ceil(rect[3]*dpr)));
        if(w<1||h<1||w*h>500000)throw RangeError("Clock proof region outside bounded output");
        const stride=Math.ceil(w*4/256)*256,b=device.createBuffer({size:stride*h,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
        try{
          const enc=device.createCommandEncoder({label:"CI-only clock fragment output proof"});
          enc.copyTextureToBuffer({texture:offscreenFrame,origin:[x,y,0]},{buffer:b,bytesPerRow:stride,rowsPerImage:h},[w,h,1]);
          device.queue.submit([enc.finish()]);await b.mapAsync(GPUMapMode.READ);
          const raw=new Uint8Array(b.getMappedRange()),bytes=new Uint8Array(w*h*4);
          const bgra=format.startsWith("bgra");let sum=0;
          for(let j=0;j<h;j++){bytes.set(raw.subarray(j*stride,j*stride+w*4),j*w*4);}
          for(let i=0;i<bytes.length;i+=4)sum+=.2126*bytes[i+(bgra?2:0)]+.7152*bytes[i+1]+.0722*bytes[i+(bgra?0:2)];
          if(mode==="pixels")return {width:w,height:h,pixels:Array.from(bytes)};
          if(mode!=="digest")throw TypeError("Invalid clock proof mode");
          const digest=await crypto.subtle.digest("SHA-256",bytes);
          return {width:w,height:h,mean:sum/(w*h),digest:Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,"0")).join("")};
        }finally{b.destroy();}
      }
    }:{}),
    ...(new URLSearchParams(location.search).has("glass-source-proof")?{async sourceRegionDigest(kind,rect,mode="digest"){
      const texture=kind==="base"?scene:kind==="underlay"?(routeActiveLayers.length>1?secondRouteScene:compositeScene):kind==="studio-logo"&&studioEmission?compositeScene:null;
      if(!texture||!Array.isArray(rect)||rect.length!==4||!rect.every(Number.isFinite))throw TypeError("Owned source region required");
      const sampleDpr=kind==="base"?sourceDpr:texture.width/innerWidth;
      const x=Math.max(0,Math.floor(rect[0]*sampleDpr)),y=Math.max(0,Math.floor((rect[1]-sceneTop)*sampleDpr));
      const w=Math.min(128,texture.width-x,Math.max(1,Math.ceil(rect[2]*sampleDpr))),h=Math.min(128,texture.height-y,Math.max(1,Math.ceil(rect[3]*sampleDpr)));
      if(w<1||h<1)throw RangeError("Source region outside viewport");
      const stride=Math.ceil(w*8/256)*256,b=device.createBuffer({size:stride*h,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
      try{const enc=device.createCommandEncoder({label:"Owned internal source numeric digest (not display)"});
        enc.copyTextureToBuffer({texture,origin:[x,y,0]},{buffer:b,bytesPerRow:stride,rowsPerImage:h},[w,h,1]);device.queue.submit([enc.finish()]);
        await b.mapAsync(GPUMapMode.READ);const bytes=new Uint8Array(b.getMappedRange());
        if(mode==="numeric"){const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),out=[];for(let j=0;j<h;j++)for(let i=0;i<w*4;i++)out.push(v.getFloat16(j*stride+i*2,true));return {width:w,height:h,values:out};}
        if(mode!=="digest")throw TypeError("Invalid owned source result mode");
        const digest=await crypto.subtle.digest("SHA-256",bytes.slice());
        return Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,"0")).join("");
      }finally{b.destroy();}
    }}:{})
  });
  window.addEventListener("resize",()=>onSize(true),{passive:true});
  // Resolution changes (screen moves or browser zoom) can leave CSS layout
  // dimensions unchanged. Re-arm the exact-resolution media query on events.
  let resolutionQuery=null;
  const watchResolution=()=>{resolutionQuery?.removeEventListener("change",resolutionChanged);resolutionQuery=matchMedia("(resolution: "+(devicePixelRatio||1)+"dppx)");resolutionQuery.addEventListener("change",resolutionChanged);};
  const resolutionChanged=()=>{watchResolution();onSize(true);};
  watchResolution();
  const resizeObserver=new ResizeObserver(onSize);
  resizeObserver.observe(root);
  // DPR-only changes can leave the CSS content box unchanged. Subscribe to
  // actual device-pixel box changes as well as the resolution media query,
  // so an idle route can rebuild without a polling or animation loop.
  const pixelResizeObserver=new ResizeObserver(()=>{
    audit.resizePixelBoxNotifications=(audit.resizePixelBoxNotifications||0)+1;
    onSize();
  });
  try{pixelResizeObserver.observe(document.documentElement,{box:"device-pixel-content-box"});}
  catch{pixelResizeObserver.disconnect();}
  const visualViewportResize=()=>onSize();
  window.visualViewport?.addEventListener("resize",visualViewportResize,{passive:true});
  const homeScene=root.closest(".dashboard-home");
  if(homeScene)resizeObserver.observe(homeScene);
  window.addEventListener("pagehide",event=>{
    if(event.persisted||stopped)return;
    stopped=true;if(raf)cancelAnimationFrame(raf);raf=0;
    try{dispose();}finally{device.destroy();}
  });
  device.lost.then(reason=>{
    authObserver?.disconnect();authSizeObserver?.disconnect();materialObserver.disconnect();
    resizeObserver.disconnect();pixelResizeObserver.disconnect();window.visualViewport?.removeEventListener("resize",visualViewportResize);resolutionQuery?.removeEventListener("change",resolutionChanged);
    fallback("GPU device lost: "+reason.message);
  });
  requestRender();
}
// The production workspace keeps all other screens mounted but hidden.
// Suspend GPU animation outside Home, then revalidate dimensions on reentry.
function syncDashboardRoute(){
  if(audit.status!=="ready"||!engine||stopped)return;
  if(!homeActive()){
    trackRunning=false;
    if(raf){cancelAnimationFrame(raf);raf=0;}
    return;
  }
  if(document.body.dataset.studioPreview){requestRender();return;}
  try{
    engine.rebuild();
    engine.render();
    trackRunning=!reducedMotion.matches;
    lastFrameTime=performance.now();
    requestRender();
  }catch(error){void fallback(error);}
}
window.addEventListener?.("hashchange",()=>queueMicrotask(syncDashboardRoute));
window.addEventListener?.("popstate",()=>queueMicrotask(syncDashboardRoute));
initialize().catch(fallback);
