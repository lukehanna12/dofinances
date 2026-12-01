/* Persistent public shell. Route ownership:
 * Shell: wallpaper/WebGPU tiles, navigation, doof mark, buttons and their
 * reversible 440ms transitions.
 * Route: its own mounted UI, entrance and complete reversed exit animation.
 * Adding a route needs one registry entry; no copy of the shell.
 */
import {DISMISS_MS} from "./home-dashboard/dashboard-public-dismiss.js";
const registry=new Map([
  ["/login",{manifest:"/assets/public-login-manifest.json",mount:"mountLogin"}],
  ["/projects",{module:"/assets/public-projects-entry.js",
    css:["/assets/public-projects.css"],mount:"mountProjects"}]
]);
const outlet=document.getElementById("public-route-content");
const routeMount=document.getElementById("public-route-stage");
const signIn=document.querySelector('.cta6-bottom-action a[href="/login"]');
const body=document.body,reduced=matchMedia("(prefers-reduced-motion: reduce)");
const workButton=document.querySelector("[data-home-work]");
// The fallback has a separate moving text halo, not a button background.
function positionWorkGlow(event){
  const label=workButton?.querySelector("[data-home-work-label]");
  if(!label)return;
  const r=label.getBoundingClientRect();
  if(!r.width||!r.height)return;
  const clamp=v=>Math.max(0,Math.min(100,v));
  workButton.style.setProperty("--home-work-pointer-x",clamp((event.clientX-r.left)/r.width*100)+"%");
  workButton.style.setProperty("--home-work-pointer-y",clamp((event.clientY-r.top)/r.height*100)+"%");
}
for(const name of ["pointerenter","pointermove","pointerdown"])workButton?.addEventListener(name,positionWorkGlow,{passive:true});
// The original full WebGPU refraction (same exact shader/material as the
// homepage squares) is the chosen default. Do not silently substitute a
// CSS-backdrop likeness or a partial shader when the user prefers this look.
// The compositor-synchronized hybrid remains an explicit, reversible option
// at /login?auth-glass=compositor while pursuing full-look scroll sync.
body.dataset.authGlassMode=new URLSearchParams(location.search).get("auth-glass")==="compositor"
  ?"compositor":"webgpu";
// Full original WGSL glass remains the only WebGPU material. Default to
// viewport-fixed presentation so a previously completed refracted-photo
// frame cannot be dragged across the wallpaper during native fast-scroll or
// elastic overscroll. The form and native scroll mechanics remain untouched.
// Explicit ?auth-scroll=native restores the former scroll-attached canvas.
body.dataset.authScrollMode=new URLSearchParams(location.search).get("auth-scroll")==="native"
  ?"native":"fixed";
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const routePath=()=>location.pathname.replace(/\/+$/,"")||"/";
let current=null,busy=false,fromHome=false,state="home",revision=0,pendingNavigate=false;
let activeRoute=null,reopenPath=null;
// Older embedded WebKit scroll views may still rubber-band despite CSS
// overscroll-behavior. Cancel single-finger panning on the fixed Home only;
// preserve pinch zoom, normal taps, and all route-owned native scrolling.
document.addEventListener("touchmove",event=>{
  if(outlet.hidden&&event.touches.length===1&&event.cancelable&&
    !event.target?.closest?.(".public-menu-panel"))event.preventDefault();
},{passive:false});
function dismissHome({immediate=false}={}){
  body.dataset.publicRoute="leaving";
  dispatchEvent(new CustomEvent("dofinances:home-dismiss",{
    detail:{durationMs:immediate||reduced.matches?0:DISMISS_MS}
  }));
}
function restoreHome(){
  delete body.dataset.homeWorkActivated;
  delete body.dataset.directLogin;
  body.dataset.publicRoute="returning";
  dispatchEvent(new CustomEvent("dofinances:home-restore",{
    detail:{durationMs:reduced.matches?0:DISMISS_MS}
  }));
  const token=++revision;
  setTimeout(()=>{
    if(token===revision&&state==="home")delete body.dataset.publicRoute;
  },reduced.matches?0:DISMISS_MS+60);
}
const cssPromises=new Map();
function loadCss(url){
  if(cssPromises.has(url))return cssPromises.get(url);
  const pending=new Promise((resolve,reject)=>{
    const link=document.createElement("link");
    link.rel="stylesheet";link.href=url;link.dataset.publicRouteCss=url;
    link.onload=resolve;link.onerror=()=>reject(Error("Route stylesheet failed to load"));
    document.head.append(link);
  });
  cssPromises.set(url,pending);return pending;
}
const moduleCache=new Map();
async function loadModule(path){
  if(moduleCache.has(path))return moduleCache.get(path);
  const pending=(async()=>{
    const def=registry.get(path);
    if(!def)throw Error("Unregistered route");
    // Login uses Vite's versioned JS/CSS manifest. Projects is an isolated,
    // static, route-owned ESM module. Both obey the same mount/exit contract.
    let module;
    if(def.module){
      const [loaded]=await Promise.all([import(def.module).then(loaded=>{
        if(path==="/projects")loaded.prepareMobileProjectArtwork?.();
        return loaded;
      }),...(def.css||[]).map(loadCss)]);
      module=loaded;
    }else{
      const response=await fetch(def.manifest,{cache:"no-store"});
      if(!response.ok)throw Error("Missing public route manifest");
      const manifest=await response.json();
      if(typeof manifest.js!=="string"||!/^\/assets\/[\w./-]+\.js$/.test(manifest.js)||
         !Array.isArray(manifest.css)||manifest.css.some(x=>typeof x!=="string"||!/^\/assets\/[\w./-]+\.css$/.test(x)))
        throw Error("Invalid public route manifest");
      // The module has no mount side effects. Fetch JS and CSS concurrently,
      // but retain the same fully styled mount barrier and transition clock.
      const [loaded]=await Promise.all([import(manifest.js),...manifest.css.map(loadCss)]);
      module=loaded;
    }
    if(typeof module[def.mount]!=="function")throw Error("Route has no mount function");
    return module[def.mount];
  })();
  moduleCache.set(path,pending);
  pending.catch(()=>moduleCache.delete(path));
  return pending;
}
async function openRoute(path,{push=false,direct=false}={}){
  if(!registry.has(path)||busy||current)return;
  busy=true;state="entering";
  const token=++revision;
  dismissHome({immediate:direct});
  const loaded=loadModule(path);
  const settle=delay(direct||reduced.matches?0:DISMISS_MS+45);
  try{
    const [mount]=await Promise.all([loaded,settle]);
    if(token!==revision)return;
    if(push){
      history.pushState({dofinancesPublic:true},"",path);
      fromHome=true;
    }else{
      fromHome=!!history.state?.dofinancesPublic;
    }
    outlet.hidden=false;
    routeMount.replaceChildren();
    document.title=(path==="/login"?"Sign in":"Projects")+" | DoFinances";
    current=mount(routeMount,{onBack:()=>closeRoute({navigate:true}),
      onExitComplete:finishClose});
    activeRoute=path;
    state=path.slice(1);
    // Wake the single GPU renderer even when a cold route mounts before
    // its mutation observer is registered or its motion loop is idle.
    dispatchEvent(new Event("dofinances:public-route-mounted"));
  }catch(error){
    await settle;
    if(token!==revision)return;
    console.error("The public route did not load",path,error);
    if(push)history.pushState({dofinancesPublic:true},"",path);
    outlet.hidden=false;
    const note=document.createElement("p");
    note.className="public-route-error";note.setAttribute("role","alert");
    note.textContent="This page could not load. Please reload and try again.";
    routeMount.replaceChildren(note);
    state="error";
  }finally{busy=false;}
}
function closeRoute({navigate=false}={}){
  if(!current||state==="exiting")return;
  pendingNavigate=navigate;
  state="exiting";
  // The public shell resumes its own tile clock on the back click.
  // The route alone owns its reverse card/button sequence.
  dispatchEvent(new CustomEvent("dofinances:home-track-resume"));
  current.exit();
}
function finishClose(){
  if(!current||state!=="exiting")return;
  current.unmount();
  current=null;activeRoute=null;
  routeMount.replaceChildren();outlet.hidden=true;
  state="home";document.title="DoFinances";
  if(pendingNavigate){
    if(fromHome){fromHome=false;history.back();}
    else history.replaceState({dofinancesPublic:true},"","/");
  }
  pendingNavigate=false;
  if(reopenPath&&registry.has(reopenPath)){
    const next=reopenPath;reopenPath=null;
    void openRoute(next);
  }else{
    reopenPath=null;
    restoreHome();
  }
}
signIn?.addEventListener("click",event=>{
  if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||
    event.shiftKey||event.altKey||busy||current)return;
  event.preventDefault();
  void openRoute("/login",{push:true});
});
for(const trigger of document.querySelectorAll('[data-public-target="/projects"]')){
  trigger.addEventListener("click",event=>{
    if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||
       event.shiftKey||event.altKey||busy||current)return;
    event.preventDefault();
    if(trigger.hasAttribute("data-home-work"))body.dataset.homeWorkActivated="";
    void openRoute("/projects",{push:true});
  });
}
addEventListener("popstate",()=>{
  const path=routePath();
  if(registry.has(path)){
    if(current&&activeRoute!==path){
      reopenPath=path;closeRoute();
    }else if(current&&activeRoute===path&&state!=="exiting")current.syncLocation?.();
    else if(!current&&!busy)void openRoute(path);
  }else if(path==="/"){
    reopenPath=null;
    if(current)closeRoute();
    else if(state==="error"){
      routeMount.replaceChildren();outlet.hidden=true;state="home";restoreHome();
    }
  }
});
addEventListener("hashchange",()=>{
  if(activeRoute==="/projects"&&routePath()==="/projects"&&state==="projects")current?.syncLocation?.();
});
addEventListener("pageshow",event=>{
  const path=routePath();
  if(event.persisted&&registry.has(path)&&!current&&!busy)
    void openRoute(path,{direct:true});
});
Object.defineProperty(window,"__dofPublicRouter",{
  get:()=>Object.freeze({state,route:routePath(),persistentShell:true,
    hasCard:!!current,activeRoute,registeredRoutes:[...registry.keys()]})
});
if(registry.has(routePath())){
  body.dataset.publicRoute="leaving";
  body.dataset.directLogin="true";
  void openRoute(routePath(),{direct:true});
}
