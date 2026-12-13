// Studio-only adapter: use the canonical project-detail implementation and
// persistent public shell, with two independently addressable illustrative screens.
// Never change the production catalog, router, renderer or deployed assets.
import {readFileSync,writeFileSync} from "node:fs";
import {join} from "node:path";

function once(s,a,b){
 if(s.split(a).length!==2)throw Error("Studio project template source changed: "+a);
 return s.replace(a,b);
}

// A content-sized final section can make several nominal scroll targets
// unreachable. Preserve the earlier targets and proportionally distribute
// the remaining ones across the available tail. No spacer is necessary.
export function compactSectionTargets(tops,offset,maxScroll){
  const targets=tops.map(top=>Math.max(0,top-offset));
  const last=targets.length-1;
  if(last<1||targets[last]<=maxScroll)return targets.map(t=>Math.min(t,maxScroll));
  let start=last-1;
  while(start>0&&targets[start]>maxScroll-48*(last-start))start--;
  const anchor=Math.min(targets[start],maxScroll);
  const span=targets[last]-targets[start];
  for(let i=start+1;i<=last;i++)
    targets[i]=anchor+(maxScroll-anchor)*(span>0?(targets[i]-targets[start])/span:(i-start)/(last-start));
  targets[start]=anchor;
  return targets;
}
export function prepareTemplateNavigation(source){
 source=once(source,"const el=(tag,cls,text)=>{", "export "+compactSectionTargets.toString()+"\nconst el=(tag,cls,text)=>{");
 source=once(source,"  function targetFor(index){\n    // Relative coordinates cancel the renderer's root translation even before\n    // the next GPU frame; the native scrollport remains the source of truth.\n    const target=sections[index].getBoundingClientRect().top-root.getBoundingClientRect().top;\n    const offset=stacked()?nav.offsetHeight+16:24;\n    return Math.max(0,target-offset);\n  }\n","  const compactTemplate=root.dataset.projectDetail===\"project-template\";\n  const compactTargets=(tops,offset)=>compactSectionTargets(tops,offset,Math.max(0,scroll.scrollHeight-scroll.clientHeight));\n  function targetFor(index){\n    // Relative coordinates cancel the renderer's root translation even before\n    // the next GPU frame; the native scrollport remains the source of truth.\n    const target=sections[index].getBoundingClientRect().top-root.getBoundingClientRect().top;\n    const offset=(stacked()?nav.offsetHeight+16:24);\n    if(compactTemplate){\n      const origin=root.getBoundingClientRect().top;\n      return compactTargets(sections.map(s=>s.getBoundingClientRect().top-origin),offset)[index];\n    }\n    return Math.max(0,target-offset);\n  }\n");
 source=once(source,"    const {active,progress}=sectionRailState(tops,probe,atEnd);","    const position=viewport.top-origin.top;\n    const {active,progress}=compactTemplate\n      ?sectionRailState(compactTargets(tops.map(top=>top+position),(isStacked?nav.offsetHeight+16:24)),position+2,atEnd)\n      :sectionRailState(tops,probe,atEnd);");
 source=once(source,'  scroll.addEventListener("project-scroll-presented",update,{signal});','  scroll.addEventListener("project-scroll-presented",update,{signal});\n  scroll.addEventListener("studio-title-rail-layout",update,{signal});');
 source=once(source,'const inset=isStacked?0:24;','const inset=isStacked?0:compactTemplate?Math.max(24,parseFloat(root.style.getPropertyValue("--studio-title-rail-inset"))||0):24;');
 return source;
}

export function prepareTemplateSceneViewport(source){
 // The fixed header overlays the existing route; it does not move its
 // scrollport or optical substrate. Every rebuild (including visual viewport
 // or DPR changes during search) must retain that route's coordinate origin.
 source=once(source,'  const top=bar?.getBoundingClientRect().bottom ?? 44;',`  const template=document.body.dataset.studioDetailRoute==="project-template";
  const outlet=document.getElementById("public-route-content");
  const route=template&&outlet&&!outlet.hidden?outlet.getBoundingClientRect():null;
  const top=template?(route&&route.height>0?route.top:44):(bar?.getBoundingClientRect().bottom ?? 44);`);
 // LP26's notification pose transforms the actual button. The default
 // static-pane geometry would discard its scale and leave only opacity.
 return once(source,'  const live=tile.hasAttribute("data-home-cta-glass")||',`  const live=(tile.getAttribute("data-lp26-notification-close")==="active"&&
    (tile.hasAttribute("data-project-detail-back")||tile.hasAttribute("data-studio-template-dock-back")))||
     tile.hasAttribute("data-studio-template-dock-github")||
    tile.hasAttribute("data-home-cta-glass")||`);
}
export function prepareStudioProjectTemplate(assets){
 const layoutPath=join(assets,"home-dashboard","dashboard-renderer-layout.js");
 writeFileSync(layoutPath,prepareTemplateSceneViewport(readFileSync(layoutPath,"utf8")));
 const navPath=join(assets,"public-project-detail-nav.js");
 writeFileSync(navPath,prepareTemplateNavigation(readFileSync(navPath,"utf8")));
 const route=join(assets,"public-home-transition.js");
 let router=readFileSync(route,"utf8");
 const first=router.indexOf("const registry=new Map(["),last=router.indexOf("const outlet=",first);
 if(first<0||last<0)throw Error("Missing public route registry");
 router=router.slice(0,first)+`const registry=new Map([
  ["/project-template",{module:"/assets/studio-framecn-entry.js",
    css:["/assets/public-projects.css"],mount:"mountStudioProjectTemplate"}],
  ["/themes",{module:"/assets/public-projects-entry.js",
    css:["/assets/public-projects.css"],mount:"mountStudioThemes"}]
]);
`+router.slice(last);
 router=router.replace(/^const routePath=.*$/m,'const routePath=()=>{const path=location.pathname.replace(/\\/+$/,"");return path==="/canvas"||registry.has(path)?path:"/";};');
 // Retain the /projects data attribute for the actual shared Mosaic layout.
 // Only this specific Projects action is enabled; Work, login and icon
 // shortcuts remain inert in Studio. Canvas has no matching action.
 const projectTriggerStart=router.indexOf("for(const trigger of document.querySelectorAll("),projectTriggerEnd=router.indexOf("// Only the live landing page dispatches",projectTriggerStart);
 if(projectTriggerStart<0||projectTriggerEnd<0)throw Error("Missing public Projects trigger");
 router=router.slice(0,projectTriggerStart)+`document.addEventListener("click",event=>{
  const trigger=event.target.closest?.('[data-studio-projects-clock][data-public-target="/projects"]');
  if(!trigger||event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||busy||current)return;
  event.preventDefault();
  requestStudioNavigation(new URL("/project-template"+location.search,location.origin));
});
`+router.slice(projectTriggerEnd);
 router=once(router,'else history.replaceState({dofinancesPublic:true},"","/");','else history.replaceState({dofinancesPublic:true},"","/landing-page");');
 router=once(router,'if(activeRoute==="/projects"&&routePath()==="/projects"&&state==="projects")','if(registry.has(activeRoute)&&routePath()===activeRoute&&state===activeRoute.slice(1))');
 router=once(router,'document.title=(path==="/login"?"Sign in":"Projects")+" | DoFinances";','document.title=(path==="/themes"?"Themes":"Project Template")+" | DoFinances";');
 // The original Home restoration, navigation history, reduced motion, and
 // 440ms optical dismissal remain the canonical router implementation.
 router=once(router,'  if(cssPromises.has(url))return cssPromises.get(url);','  if(cssPromises.has(url))return cssPromises.get(url);\n  const existing=[...document.querySelectorAll("link[rel=stylesheet]")].find(link=>new URL(link.href).pathname===new URL(url,location.origin).pathname);\n  if(existing?.sheet)return Promise.resolve();');
 router='import {installStudioNavigation,isStudioShellRoute,createStudioNavigationQueue} from "/assets/studio-route-navigation.js";\n'+router;
 // The route controller owns the current module, not the sidebar. Switching
 // between two detail routes replaces only their stage and keeps GPU/DOM shell.
 router=router.replaceAll('path+detailHash);','path+location.search+detailHash);');
 router=once(router,'  const loaded=loadModule(path);','  const loaded=Promise.all([loadModule(path),window.__dashboardGpuControls?.prepareRouteOptics(path)]).then(([mount])=>mount);');
 const popStart=router.indexOf('addEventListener("popstate",()=>{'),popEnd=router.indexOf('addEventListener("hashchange",()=>{',popStart);
 if(popStart<0||popEnd<0)throw Error("Missing public history handler");
 router=router.slice(0,popStart)+'addEventListener("popstate",()=>requestStudioNavigation(new URL(location.href),false));\n'+router.slice(popEnd);
 // Canvas owns native touch gestures; the public Home scroll guard is not its input policy.
 router=once(router,'if(outlet.hidden&&event.touches.length===1&&event.cancelable&&','if(body.dataset.studioCanvas!=="true"&&outlet.hidden&&event.touches.length===1&&event.cancelable&&');
 router=once(router,'  }finally{busy=false;}\n}\nfunction closeRoute','  }finally{busy=false;drainStudioSurface();}\n}\nfunction closeRoute');
 router=once(router,'  }else{\n    reopenPath=null;\n    restoreHome();\n  }\n}\nsignIn','  }else{\n    reopenPath=null;\n    restoreHome();\n  }\n  drainStudioSurface();\n}\nsignIn');
 router=once(router,'if(registry.has(routePath())){','if(routePath()==="/canvas")state="canvas";\nif(registry.has(routePath())){');
 router+=`
const studioNavigation=createStudioNavigationQueue();
async function studioRendererSettled(){
 const root=document.getElementById("cta6-mosaic");
 if(!root||window.__dashboardGpuControls||["unavailable","fallback"].includes(root.dataset.glassStartup))return;
 await new Promise(resolve=>window.addEventListener("dofinances:glass-startup",resolve,{once:true}));
}
function drainStudioSurface(){
 const queued=studioNavigation.take();
 if(queued)queueMicrotask(()=>requestStudioNavigation(queued.target,queued.push));
}
async function navigateStudioSurface(target,push=true){
 const path=target.pathname.replace(/\\/+$/,"");
 if(!isStudioShellRoute(path))return;
 if(busy||state==="exiting")throw Error("Concurrent Studio surface transition");
 if(path==="/canvas"&&body.dataset.studioCanvas==="true")return;
 const canvas=path==="/canvas";
 busy=true;
 try{
  const surfaces=await import("/assets/studio-route-surfaces.js");
  await Promise.all([surfaces.prepareStudioSurface(canvas),studioRendererSettled()]);
  await window.__dashboardGpuControls?.prepareRouteOptics(path);
  body.dataset.studioSurfaceSwitching="";
  if(current){current.unmount();current=null;activeRoute=null;routeMount.replaceChildren();}
  outlet.hidden=true;outlet.scrollTop=0;
  delete body.dataset.directLogin;delete body.dataset.publicRoute;
  state=canvas?"canvas":"home";
  await surfaces.changeStudioSurface(canvas);
  document.title=canvas?"Mosaic Canvas | DoFinances":"DoFinances";
  await window.__dashboardGpuControls?.switchStudioSurface();
  delete body.dataset.studioSurfaceSwitching;
  dispatchEvent(new Event("dofinances:public-route-mounted"));
  busy=false;
  if(!canvas){
   if(registry.has(path))await openRoute(path,{direct:true});
   else restoreHome();
  }
 }catch(error){
  console.error("Studio surface transition failed",error);
  delete body.dataset.studioSurfaceSwitching;
  location.assign(target.href);
 }finally{
  busy=false;
  drainStudioSurface();
 }
}
async function switchStudioDetail(path){
 if(!registry.has(path)||busy||!current||state==="exiting")return;
 busy=true;
 const token=++revision;
 try{
  const mount=await loadModule(path);
  if(token!==revision)return;
  current.unmount();current=null;activeRoute=null;
  routeMount.replaceChildren();
  outlet.scrollTop=0;
  document.title=(path==="/themes"?"Themes":"Project Template")+" | DoFinances";
  current=mount(routeMount,{onBack:()=>closeRoute({navigate:true}),onExitComplete:finishClose});
  activeRoute=path;state=path.slice(1);
  current.syncLocation?.();
  dispatchEvent(new Event("dofinances:public-route-mounted"));
 }catch(error){
  console.error("Studio route switch failed",error);
  location.reload();
 }finally{busy=false;drainStudioSurface();}
}
function requestStudioNavigation(target,push=true){
 if(!isStudioShellRoute(target.pathname)||new URLSearchParams(location.search).has("mosaic-popout"))return false;
 const path=target.pathname.replace(/\\/+$/,"");
 if(busy||state==="exiting"){studioNavigation.put(target,push);return true;}
 if(push&&target.href!==location.href)history.pushState({dofinancesPublic:true},"",target.pathname+target.search+target.hash);
 if(path==="/canvas"||body.dataset.studioCanvas==="true"){
  if(path==="/canvas"&&body.dataset.studioCanvas==="true")return true;
  void navigateStudioSurface(target,false);return true;
 }
 if(path==="/landing-page"){
  if(current)closeRoute();
  else if(state!=="home"){routeMount.replaceChildren();outlet.hidden=true;state="home";restoreHome();}
  return true;
 }
 if(!registry.has(path))return false;
 if(current){
  if(activeRoute===path)current.syncLocation?.();
  else void switchStudioDetail(path);
 }else void openRoute(path);
 return true;
}
installStudioNavigation(document.getElementById("studio-preview-sidebar"),requestStudioNavigation);
`;
 writeFileSync(route,router);
 const entry=join(assets,"public-projects-entry.js");
 let detail=readFileSync(entry,"utf8");
 detail=once(detail,'function makeCard(project,index,{detail=false}={}){','function makeCard(project,index,{detail=false,presentation=null}={}){');
 detail=once(detail,'const src=publicProjectArtworkSource(project,index);\n  const prepared=preparedArtwork.get(src);','const src=presentation?.artwork??publicProjectArtworkSource(project,index);\n  const prepared=preparedArtwork.get(src);');
 detail=once(detail,'const iconSource=publicProjectIconSource(project.slug);','const iconSource=presentation?.icon??publicProjectIconSource(project.slug);');
 detail=once(detail,'PROJECT_DESCRIPTIONS[project.slug]);','presentation?.description??PROJECT_DESCRIPTIONS[project.slug]);');
 detail=once(detail,'function mountProjectDetail(host,project,{onBack,onExitComplete,backToHome=false}){','function mountProjectDetail(host,project,{onBack,onExitComplete,backToHome=false,presentation=null}){');
 detail=once(detail,'const palette=PROJECT_DETAIL_PALETTES[project.slug];','const palette=presentation?.palette??PROJECT_DETAIL_PALETTES[project.slug];');
 detail=once(detail,'const index=sortProjectShowcase(PROJECT_SHOWCASE).indexOf(project);','const index=presentation?0:sortProjectShowcase(PROJECT_SHOWCASE).indexOf(project);');
 detail=once(detail,'const hero=makeCard(project,index,{detail:true});','const hero=makeCard(project,index,{detail:true,presentation});\n  if(presentation){hero.dataset.studioArtworkOwner="bootscript";hero.querySelector("img.project-showcase-photo").fetchPriority="high";}');
 detail=once(detail,'of projectDetailBadges(project.slug)){','of (presentation?.badges??projectDetailBadges(project.slug))){');
 detail=once(detail,'back.title=back.getAttribute("aria-label");','if(presentation)back.setAttribute("aria-label","Open Studio navigation");\n  if(project.slug==="project-template")back.dataset.studioTooltipDisabled="";\n  else back.title=back.getAttribute("aria-label");');
 detail=once(detail,'  unmountSections.syncHash();','  const unmountBody=presentation?.mountBody?.(details);\n  unmountSections.syncHash();');
 detail=once(detail,'      unmountSections();','      unmountBody?.();\n      unmountSections();');
 detail+=`
export function mountStudioProjectTemplate(host,options){
 return mountStudioDetail(host,options,{slug:"project-template",name:"Project Template",status:"review"});
}
export function mountStudioThemes(host,options){
 return mountStudioDetail(host,options,{slug:"themes",name:"Themes",status:"review"});
}
function mountStudioDetail(host,{onBack,onExitComplete,mountBody},project){
 // The photograph and icon are sample assets, not a claim about a real project.
 const presentation={
  mountBody:project.slug==="project-template"?mountBody:undefined,
  artwork:publicProjectArtworkSource({slug:"bootscript"},0),
  icon:publicProjectIconSource("bootscript"),
  description:"A reusable project detail page. Replace this overview with the project’s purpose, capabilities and intended audience.",
  palette:{bg:"#262521",text:"#fffeeb"},
  badges:[
   {label:"Project type",tone:"app",title:"Placeholder project type"},
   {label:"Size pending",tone:"size",title:"Placeholder source size"},
   {label:"Requirements",tone:"requirement",title:"Placeholder requirements"}
  ]
 };
 document.body.dataset.studioDetailRoute=project.slug;
 delete document.body.dataset.studioDetailSourceReady;
 const mounted=mountProjectDetail(host,project,{onBack:()=>window.dispatchEvent(new CustomEvent("dofinances:studio-detail-back",{detail:{button:host.querySelector("[data-project-detail-back]")}})),onExitComplete,backToHome:true,presentation});
 return {syncLocation:()=>mounted.syncSection(),exit:()=>mounted.exit(),unmount:()=>{mounted.unmount();delete document.body.dataset.studioDetailRoute;delete document.body.dataset.studioDetailSourceReady;}};
}
`;
 writeFileSync(entry,detail);
 // Measure unmodified glyph advances at 100px, then compute a responsive
 // base size for real 1.3125em and 2em font sizes. No horizontal transforms.
 const titlePath=join(assets,"public-projects-title.js");
 let titleSource=readFileSync(titlePath,"utf8");
 titleSource=once(titleSource,'   title.style.fontSize="100px";',`   const template=root.dataset.projectDetail==="project-template";
   if(template)title.dataset.studioTemplateMeasuring="";
   title.style.fontSize="100px";`);
 titleSource=once(titleSource,'   title.style.removeProperty("font-size");',`   title.style.removeProperty("font-size");
   if(template)delete title.dataset.studioTemplateMeasuring;`);
 titleSource=once(titleSource,'     card.style.setProperty("--project-detail-heading-fit",String(100/(Math.max(...widths)+cap)));',`     card.style.setProperty("--project-detail-heading-fit",String(100/(Math.max(...widths)+cap)));
     if(template)card.style.setProperty("--studio-template-final-fit",String(100/widths.at(-1)));
     if(template&&lines.length===2){
      const width=Math.max(widths[0]*1.3125,widths[1]*2);
      card.style.setProperty("--studio-template-title-fit",String(100/(width+cap)));
     }`);
 titleSource=once(titleSource,'  const rect=hero.getBoundingClientRect(),band=boundary.getBoundingClientRect(),icon=marker.getBoundingClientRect();',`  if(hero.dataset.projectSlug==="project-template"){
   // Match the glass clock's centered font-box baseline. Preserve the
   // actual ink-to-ink gap from the authored 1037px layout, not its scaled
   // line-box margin. Recompute after font load and responsive reflow.
   if(title.hasAttribute("data-studio-title-arc"))return;
   if(ctx&&lines.length===2&&window.matchMedia("(max-width:748px)").matches){
    const edges=(line,size,height)=>{
     const s=getComputedStyle(line);
     ctx.font=s.fontStyle+" "+s.fontWeight+" "+size+"px "+s.fontFamily;
     ctx.direction=s.direction||"ltr";ctx.textAlign=s.direction==="rtl"?"right":"left";ctx.textBaseline="alphabetic";
     if("letterSpacing" in ctx)ctx.letterSpacing=(-.035*size)+"px";
     if("fontKerning" in ctx)ctx.fontKerning=s.fontKerning||"auto";
     const m=ctx.measureText(line.textContent),a=m.fontBoundingBoxAscent||m.actualBoundingBoxAscent||0,b=m.fontBoundingBoxDescent||m.actualBoundingBoxDescent||0;
     const baseline=(height-a-b)*.5+a;
     return {top:baseline-m.actualBoundingBoxAscent,bottom:height-baseline-m.actualBoundingBoxDescent};
    };
    const refs=[75.7212,102.739],heights=[1.1243878860873837,1.11087318350383];
    const reference=lines.map((line,i)=>edges(line,refs[i],refs[i]*heights[i]));
    const current=lines.map(line=>edges(line,parseFloat(getComputedStyle(line).fontSize),line.getBoundingClientRect().height));
    const gap=-8.78+reference[0].bottom+reference[1].top-current[0].bottom-current[1].top;
    if(Number.isFinite(gap)){
     const value=gap.toFixed(4)+"px";
     if(title.style.getPropertyValue("--studio-template-mobile-line-gap")!==value)title.style.setProperty("--studio-template-mobile-line-gap",value);
    }
   }else title.style.removeProperty("--studio-template-mobile-line-gap");
   return;
  }
  const rect=hero.getBoundingClientRect(),band=boundary.getBoundingClientRect(),icon=marker.getBoundingClientRect();`);
 writeFileSync(titlePath,titleSource);
 // The real detail back chip owns the route while mounted. The standalone
 // Studio opener is not a route pane, so hide its dormant DOM and canvas.
 writeFileSync(join(assets,"studio-project-template.css"),`
body:has(.public-project-detail:is([data-project-detail="project-template"],[data-project-detail="themes"])) :is(#studio-preview-toggle,#studio-sidebar-glass){display:none!important}
body[data-studio-detail-route]:not(:has(.public-project-detail)) > #public-route-content[hidden]{display:block!important;background:#262521;pointer-events:none}
body[data-studio-detail-route] .public-project-detail:not(.is-exiting) .project-detail-hero,
body[data-studio-detail-route] .public-project-detail:not(.is-exiting) .public-projects-back{animation:none}
body[data-studio-detail-route] .public-project-detail .project-showcase-photo{transition:none;transform:scale(1)}
body[data-studio-detail-route] .public-project-detail .project-showcase-card.is-photo-ready .project-showcase-photo{opacity:1!important;transform:scale(1)}
body[data-studio-detail-route]:not([data-studio-detail-source-ready]) #dashboard-auth-glass-scene{visibility:hidden!important}
body[data-studio-detail-route]:not([data-studio-detail-source-ready]) .public-project-detail .project-showcase-artwork{visibility:visible!important;opacity:1!important}
body[data-studio-detail-route]:not([data-studio-detail-source-ready]) .public-project-detail [data-glass-text-ready]{color:var(--project-text-col,#fffeeb)!important;-webkit-text-fill-color:var(--project-text-col,#fffeeb)!important}
body[data-studio-detail-route]:not([data-studio-detail-source-ready]) .public-project-detail [data-glass-icon-owned]{clip-path:none!important}
body[data-studio-nav-phase="open"] .public-project-detail [data-project-detail-back],
body[data-studio-nav-phase="closing"] .public-project-detail [data-project-detail-back]{visibility:hidden!important;pointer-events:none}
/* Project Template only. Preserve the 44px viewport and menu hit targets.
 * Solid black background; only the search controls use Clear glass. */
body.public-home[data-studio-preview="landing-page"][data-studio-topbar="custom"][data-studio-detail-route="project-template"]:not([data-studio-canvas]) #global-menu{
  position:fixed;inset:0 0 auto;width:100%;height:44px;box-sizing:border-box;
  background:#000;border:0;color:#fff;isolation:isolate;overflow:visible;
  transform:none!important;translate:none!important;transition:none!important;
  font:500 14px/1.3 "Geist Variable",Arial,sans-serif;
}
#studio-template-search-glass{display:none}
body.public-home[data-studio-detail-route="project-template"][data-studio-topbar="custom"]:not([data-studio-canvas]) #global-menu > #studio-template-search-glass:not([hidden]){
  display:block;position:absolute;inset:0;width:100%;height:100%;z-index:-1;
  pointer-events:none;margin:0;padding:0;transform:none!important;translate:none!important;transition:none!important;
}
html:has(body[data-studio-detail-route="project-template"]),body[data-studio-detail-route="project-template"]{overscroll-behavior:none}
body.public-home[data-studio-detail-route="project-template"] > #public-route-content:has(.public-project-detail){overscroll-behavior:contain;scrollbar-width:none;background:#050505}
body[data-studio-detail-route="project-template"] #public-route-content::-webkit-scrollbar{display:none}
body.public-home[data-studio-detail-route="project-template"][data-studio-topbar="custom"]:not([data-studio-canvas]) #global-menu::after{
  content:"";position:absolute;left:0;right:0;top:100%;height:1px;
  background:rgba(0,0,0,.5);z-index:2;pointer-events:none;
}
body.public-home[data-studio-preview="landing-page"][data-studio-topbar="custom"][data-studio-detail-route="project-template"]:not([data-studio-canvas]) #global-menu :is(.global-menu-links,#public-menu-panel) .global-menu-control{
  font:500 14px/1.3 "Geist Variable",Arial,sans-serif;color:#fff;
  letter-spacing:0;text-transform:none;border-radius:6px;
  min-height:30px;padding:5px 10px;transition:background-color 125ms ease;
}
body.public-home[data-studio-detail-route="project-template"][data-studio-topbar="custom"]:not([data-studio-canvas]) #global-menu .studio-custom-text{
  transform:none;margin-inline:0;
}
body.public-home[data-studio-detail-route="project-template"][data-studio-topbar="custom"]:not([data-studio-canvas]) #global-menu .global-menu-links .global-menu-control:not(:last-child)::after{
  width:1px;height:14px;background:#fff;border-radius:0;
}
body.public-home[data-studio-preview="landing-page"][data-studio-topbar="custom"][data-studio-detail-route="project-template"]:not([data-studio-canvas]) #global-menu .global-menu-control:is(:hover,:active,:focus-visible){
  color:#fff;background:rgb(255 255 255 / .08);
}
body.public-home[data-studio-detail-route="project-template"][data-studio-topbar="custom"]:not([data-studio-canvas]) #global-menu .global-menu-actions{
  color:#fff;gap:6px;
}
body.public-home[data-studio-detail-route="project-template"][data-studio-topbar="custom"]:not([data-studio-canvas]) #global-menu .global-menu-icon{
  color:#fff;
}
/* Original Projects search geometry and morph, scaled to the existing
 * header control. Overlay the labels only while typing; no shell reflow. */
body[data-studio-detail-route="project-template"] #global-menu .studio-template-search{
  flex:0 0 32px;width:32px;height:30px;z-index:3;
}
body[data-studio-detail-route="project-template"] #global-menu .studio-template-search .public-projects-search-button{
  display:grid;place-items:center;width:32px;min-width:32px;height:30px;min-height:30px;
  border-radius:9px;color:#fff;padding:0;
  /* Catalog controls normally rise into view; fixed navigation never does. */
  animation:none;transform:none;opacity:1;
}
body[data-studio-detail-route="project-template"] #global-menu .studio-template-search.is-expanded .public-projects-search-button{border-radius:15px}
body[data-studio-detail-route="project-template"] #global-menu .studio-template-search .public-projects-search-morph{width:19px;height:19px}
body[data-studio-detail-route="project-template"] #global-menu .studio-template-search .public-projects-search-field{height:30px}
body[data-studio-detail-route="project-template"] #global-menu[data-studio-topbar-search-ready] .studio-template-search :is(.public-projects-search-button,.public-projects-search-field){
 background:transparent!important;border-color:transparent!important;box-shadow:none!important;backdrop-filter:none!important;
}
body[data-studio-detail-route="project-template"] #global-menu .studio-template-search.is-expanded .public-projects-search-field{
  width:min(390px,var(--studio-template-search-width,calc(100vw - 110px)),calc(100vw - 110px),var(--studio-template-dock-search-limit,100vw));right:calc(100% + 6px);
}
body[data-studio-detail-route="project-template"] #global-menu .studio-template-search .public-projects-search-input{
  font:400 14px/1.4 "Geist Variable",Arial,sans-serif;padding-inline:12px;
}
body[data-studio-detail-route="project-template"] #global-menu:has(.studio-template-search.is-expanded) .global-menu-links{
  visibility:hidden;pointer-events:none;
}
body[data-studio-detail-route="project-template"] #global-menu .studio-template-search-results{
  position:absolute;right:0;top:calc(100% + 12px);
  width:min(428px,calc(var(--studio-template-search-width,calc(100vw - 110px)) + 38px),calc(100vw - 72px),calc(var(--studio-template-dock-search-limit,100vw) + 38px));
  background:#111;border:1px solid #444;border-radius:9px;padding:5px;
  box-shadow:0 8px 24px #0008;color:white;font:400 13px/1.4 "Geist Variable",Arial,sans-serif;
}
body[data-studio-detail-route="project-template"] #global-menu .studio-template-search-results[hidden]{display:none}
body[data-studio-detail-route="project-template"] #global-menu .studio-template-search-results button{
  display:block;width:100%;text-align:left;padding:8px 10px;border:0;border-radius:5px;
  background:transparent;color:#fff;font:inherit;cursor:pointer;
}
body[data-studio-detail-route="project-template"] #global-menu .studio-template-search-results button:is(:hover,:focus-visible,[aria-selected="true"]){background:#292929}
body[data-studio-detail-route="project-template"] #global-menu .studio-template-search-empty{padding:8px 10px;color:#aaa}
body.public-home[data-studio-preview="landing-page"][data-studio-topbar="custom"][data-studio-detail-route="project-template"]:not([data-studio-canvas]) #public-menu-panel:not([hidden]){
  background:#111;border:1px solid #555;box-shadow:inset 0 0 1px rgb(255 255 255 / .2),0 10px 30px rgb(0 0 0 / .3);
}

/* Approved layout study, 1037 × 923 CSS px. Preserve the deliberate
 * stagger, saved true font sizes and horizontal icon geometry. At narrower widths the hero
 * distances and typography contract proportionally; wider widths retain
 * the reference typography and use the original inset progression. */
.public-project-detail[data-project-detail="project-template"]{
  --studio-study-unit:min(1px,calc(100vw / 1037));
  /* 320px: measured LaTeXceL icon (26.96875px), centered on the existing
   * GitHub logo (45.2px from the right). 1037px: original approved anchor. */
  --studio-study-icon-unit:clamp(0px,calc((100vw - 320px) / 717),1px);
  --studio-study-inset-extra:max(0px,calc(var(--project-detail-inset) - 31.11px));
}
.public-project-detail[data-project-detail="project-template"] .project-detail-hero .project-detail-heading{
  box-sizing:border-box;
}
.public-project-detail[data-project-detail="project-template"] .project-detail-hero .project-showcase-title{
  position:absolute;left:calc(34.34 * var(--studio-study-unit) + var(--studio-study-inset-extra));
  bottom:calc(16px + 41.79 * var(--studio-study-unit));
  width:max-content;max-width:none;flex:0 0 auto;text-align:left;z-index:1;
}
.public-project-detail[data-project-detail="project-template"] .project-showcase-title-line{
  transform:none;letter-spacing:-.035em;translate:none;
}
.public-project-detail[data-project-detail="project-template"] .project-showcase-title:not([data-studio-template-measuring]) .project-showcase-title-line:nth-of-type(1){
  font-size:calc(75.7212 * var(--studio-study-unit));line-height:1.1243878860873837;
  margin-inline-start:calc(13.67 * var(--studio-study-unit));
}
.public-project-detail[data-project-detail="project-template"] .project-showcase-title:not([data-studio-template-measuring]) .project-showcase-title-line:nth-of-type(2){
  font-size:calc(102.739 * var(--studio-study-unit));line-height:1.11087318350383;
  margin-top:calc(-8.78 * var(--studio-study-unit));
}
/* Compact navigation is the existing mobile-view boundary. Measure the
 * final line at 100px in its actual font; both lines use one true font scale.
 * Preserve the actual rendered ink gap of the authored 1037px layout.
 * The bottom-anchored title therefore moves preceding lines as it grows. */
@media(max-width:748px){
  .public-project-detail[data-project-detail="project-template"] .project-showcase-title:not([data-studio-template-measuring]){
    --studio-template-mobile-final-size:calc(60vw * var(--studio-template-final-fit));
  }
  .public-project-detail[data-project-detail="project-template"] .project-showcase-title:not([data-studio-template-measuring]) .project-showcase-title-line:not(:last-of-type){
    font-size:calc(var(--studio-template-mobile-final-size,calc(102.739 * var(--studio-study-unit))) * 75.7212 / 102.739);
    line-height:1.1243878860873837;
  }
  .public-project-detail[data-project-detail="project-template"] .project-showcase-title:not([data-studio-template-measuring]) .project-showcase-title-line:last-of-type{
    font-size:var(--studio-template-mobile-final-size,calc(102.739 * var(--studio-study-unit)));
    line-height:1.11087318350383;
    margin-inline-start:0;
    margin-top:0;
  }
  .public-project-detail[data-project-detail="project-template"] .project-showcase-title:not([data-studio-template-measuring]) .project-showcase-title-line + .project-showcase-title-line{
    margin-top:var(--studio-template-mobile-line-gap,-8.78px);
  }
}
.public-project-detail[data-project-detail="project-template"] .project-detail-hero .project-showcase-number{
  position:absolute;right:calc(31.715625px - 3.585625 * var(--studio-study-icon-unit) + var(--studio-study-inset-extra));
  /* Classic scrollbars reduce the hero's width, but not the fixed GitHub
   * logo's viewport anchor. Fade that correction out at the desktop anchor. */
  right:calc(31.715625px - 3.585625 * var(--studio-study-icon-unit) + var(--studio-study-inset-extra) - max(0px,100vw - 100%) * (1 - var(--studio-study-icon-unit) / 1px));
  /* Use the same responsive boundary that feeds the actual optical region. */
  bottom:calc((var(--project-regular-height) - var(--project-detail-icon-size)) / 2);translate:none;
  --project-detail-icon-size:calc(26.96875px + 46.57125 * var(--studio-study-icon-unit));
}
.public-project-detail[data-project-detail="project-template"] .project-detail-badges{
  position:absolute;left:calc(42.41 * var(--studio-study-unit) + var(--studio-study-inset-extra));
  bottom:calc(23.55 * var(--studio-study-unit));
  margin:0;translate:none;gap:calc(15.5 * var(--studio-study-unit));
  max-width:calc(100% - 42.41 * var(--studio-study-unit) - var(--studio-study-inset-extra));
}
/* Template navigation never overflows into a hamburger. Reserve the
 * absolute Back slot at compact widths; Search and GitHub reserve space
 * in the existing flex actions. The original separators remain intact. */
body.public-home[data-studio-preview="landing-page"][data-studio-topbar="custom"][data-studio-detail-route="project-template"]:not([data-studio-canvas]) #global-menu :is(#public-menu-toggle,#public-menu-panel){display:none!important}
@media(max-width:748px){
  body.public-home[data-studio-preview="landing-page"][data-studio-topbar="custom"][data-studio-detail-route="project-template"]:not([data-studio-canvas]) #global-menu .global-menu-links{
    /* The Studio shell already reserves its left control slot in the
     * inner row (60px). Do not reserve the same space a second time. */
    box-sizing:border-box;padding-inline-start:0;justify-content:safe center;
  }
  body.public-home[data-studio-preview="landing-page"][data-studio-topbar="custom"][data-studio-detail-route="project-template"]:not([data-studio-canvas]) #global-menu :is(.global-menu-links,#public-menu-panel) .global-menu-control{
    margin:0;padding-inline:clamp(3px,calc((100vw - 320px) / 12 + 3px),10px);
  }
  body.public-home[data-studio-preview="landing-page"][data-studio-topbar="custom"][data-studio-detail-route="project-template"]:not([data-studio-canvas]) #global-menu .global-menu-links .global-menu-control:not(:last-child)::after{right:0}
}
@media(max-width:748px){
  body.public-home[data-studio-preview="landing-page"][data-studio-topbar="custom"][data-studio-detail-route="project-template"]:not([data-studio-canvas]) #global-menu .global-menu-inner{gap:6px;padding-inline-start:48px}
}
@media(min-width:749px){
  body.public-home[data-studio-preview="landing-page"][data-studio-topbar="custom"][data-studio-detail-route="project-template"]:not([data-studio-canvas]) #global-menu .global-menu-links{
    justify-content:flex-start;box-sizing:border-box;padding-inline-start:max(0px,calc(233.09 * 100vw / 1037 - 60px));
  }
  body.public-home[data-studio-preview="landing-page"][data-studio-topbar="custom"][data-studio-detail-route="project-template"]:not([data-studio-canvas]) #global-menu .global-menu-links .global-menu-control{
    margin:0;translate:0 -1.73px;
  }
  body.public-home[data-studio-preview="landing-page"][data-studio-topbar="custom"][data-studio-detail-route="project-template"]:not([data-studio-canvas]) #global-menu .global-menu-links .global-menu-control:nth-of-type(1){margin-inline-end:16.47px}
  body.public-home[data-studio-preview="landing-page"][data-studio-topbar="custom"][data-studio-detail-route="project-template"]:not([data-studio-canvas]) #global-menu .global-menu-links .global-menu-control:nth-of-type(2){margin-inline-end:16.42px}
  body.public-home[data-studio-preview="landing-page"][data-studio-topbar="custom"][data-studio-detail-route="project-template"]:not([data-studio-canvas]) #global-menu .global-menu-links .global-menu-control:nth-of-type(3){margin-inline-end:10.58px}
}
/* Route-owned copyright: the last item in the actual scrolling page. */
.public-project-detail[data-project-detail="project-template"] > .studio-template-watermark{
  display:block;position:relative;box-sizing:border-box;width:100%;padding:16px 24px 17px;
  text-align:right;background:#050505;color:rgba(255,255,255,.24);
  font:400 12px/1.4 "Geist Variable",Arial,sans-serif;pointer-events:none;
}
body[data-studio-detail-route="project-template"] > .workspace-footer{display:none!important}

/* Keep the original route pane in its renderer-owned subtree. Offset the
 * absolute header by exactly the native/presented scroll, as with artwork. */
body[data-studio-detail-route="project-template"] .public-project-detail .public-projects-header{
 top:calc(var(--project-detail-inset) + var(--project-artwork-scroll,0px));z-index:7;
}
body[data-studio-detail-route="project-template"] [data-project-scroll-sync="true"] .public-project-detail .public-projects-header{
 top:calc(var(--project-detail-inset) + var(--project-presented-scroll,0px));
}
body[data-studio-detail-route="project-template"] .public-project-detail [data-project-detail-back]:not([data-lp26-notification-close="active"]){transition:opacity 160ms ease}
body[data-studio-detail-route="project-template"][data-studio-template-docked] .public-project-detail [data-project-detail-back]{opacity:0!important;pointer-events:none}
/* The header never grows beyond its original 44px row. GitHub is a
 * separate scroll-owned handoff; its slot opens beside Search before any
 * incoming glyph is visible. The project icon remains in the hero. */
body[data-studio-preview="landing-page"][data-studio-topbar="custom"][data-studio-detail-route="project-template"] #global-menu .global-menu-inner{height:44px}
body[data-studio-detail-route="project-template"] #global-menu .studio-template-dock-glass{
 position:absolute;display:grid;place-items:center;box-sizing:border-box;width:32px;height:30px;min-width:32px;min-height:30px;
 padding:0;border-radius:9px;color:#fff;animation:none;opacity:0;pointer-events:none;z-index:3;
}
body[data-studio-detail-route="project-template"] #global-menu [data-studio-template-dock-back]{
 left:var(--studio-template-dock-left,10px);top:var(--studio-template-dock-y,7px);transition:opacity 160ms ease
}
body[data-studio-detail-route="project-template"] #global-menu .studio-template-github-slot{
 --studio-github-slot:0;position:relative;display:block;flex:0 0 calc(38px * var(--studio-github-slot));width:calc(38px * var(--studio-github-slot));
 height:30px;margin-inline-start:calc(-6px * (1 - var(--studio-github-slot)));min-width:0;overflow:clip;
}
body[data-studio-detail-route="project-template"] #global-menu [data-studio-template-dock-github]{
 right:3px;top:0;transition:none;transform-origin:center center;
}
body[data-studio-detail-route="project-template"] #global-menu .studio-template-dock-glass svg{width:19px;height:19px;display:block;pointer-events:none}
body[data-studio-detail-route="project-template"] #global-menu[data-studio-template-docked] [data-studio-template-dock-back]{opacity:1}
body[data-studio-detail-route="project-template"] #global-menu .studio-template-dock-glass:not([inert]){pointer-events:auto}
body[data-studio-detail-route="project-template"] #global-menu[data-studio-topbar-search-ready] .studio-template-dock-glass{
 background:transparent!important;border-color:transparent!important;box-shadow:none!important;backdrop-filter:none!important;
}
body[data-studio-detail-route="project-template"] #global-menu [data-studio-template-dock-back][data-lp26-notification-close="active"]{
 transition:none!important;animation:none!important;transform-origin:center center
}
body[data-studio-detail-route="project-template"] #global-menu .studio-template-dock-glass[hidden]{display:none!important}
@media(prefers-reduced-motion:reduce){
 body[data-studio-detail-route="project-template"] #global-menu [data-studio-template-dock-back],
 body[data-studio-detail-route="project-template"] .public-project-detail [data-project-detail-back]{transition:none!important}
}

/* Neutralize the non-glass metadata chips only; preserve the glass hero artwork. */
.public-projects-root.public-project-detail[data-project-detail="project-template"] .project-detail-badge{
  --detail-badge-bg:#202020;--detail-badge-color:#f5f5f5;
  box-shadow:inset 0 0 1px rgba(255,255,255,.2);
}
/* On the left-rail layout keep the single original title pane alive
 * beyond the hero. The route substrate is the exact body color so the
 * transparent foreground does not obscure the GPU-owned glyphs. */
@media(width > 600px){
 .public-project-detail[data-project-detail="project-template"]:has([data-studio-title-arc]) .project-detail-hero{overflow:visible}
 .public-project-detail[data-project-detail="project-template"]:has([data-studio-title-arc]) .project-showcase-artwork{overflow:hidden}
 .public-project-detail[data-project-detail="project-template"] .project-detail-hero .project-showcase-title[data-studio-title-arc]:not([data-studio-template-measuring]){
  left:var(--studio-title-arc-x);top:var(--studio-title-arc-y);bottom:auto;
 }
 .public-project-detail[data-project-detail="project-template"] .project-showcase-title[data-studio-title-arc]:not([data-studio-template-measuring]) .project-showcase-title-line{
  font-size:var(--studio-title-arc-size);margin-inline-start:var(--studio-title-arc-indent);margin-top:var(--studio-title-arc-gap);
 }
 .public-projects-root.public-project-detail[data-project-detail="project-template"]:has([data-studio-title-arc]) .project-detail-body[data-framecn-project]{background:transparent}
 .public-project-detail[data-project-detail="project-template"] .project-detail-nav{top:var(--studio-title-rail-inset,24px)}
 [data-project-scroll-sync="true"] .public-project-detail[data-project-detail="project-template"] .project-detail-nav{top:auto}
}
/* Only the body adopts FrameCN. The existing hero/title palette and GPU
 * ownership stay untouched. Keep the proven section rail and scrollport. */
.public-projects-root.public-project-detail[data-project-detail="project-template"] .project-detail-body[data-framecn-project]{
  background:#050505;color:#f7f7f7;padding-bottom:16px;
}
.public-project-detail[data-project-detail="project-template"] [data-framecn-project] .project-detail-nav{
  color:#f7f7f7;
  --section-row-height:36px;
  font-family:"Geist Variable",Arial,sans-serif;
}
.public-project-detail[data-project-detail="project-template"] [data-framecn-project] .project-detail-section-title[hidden]{display:none}
.public-project-detail[data-project-detail="project-template"] [data-framecn-project] .project-detail-section{
  min-height:0;padding:0 0 24px;
}
.public-project-detail[data-project-detail="project-template"] [data-framecn-project] .project-detail-section+.project-detail-section{
  border:0;padding-top:0;
}
.public-project-detail[data-project-detail="project-template"] [data-framecn-project] .project-detail-section:last-child{
  min-height:0;padding-bottom:0;
}
/* FrameCN sidebar row treatment, using Studio's existing section controller. */
.public-project-detail[data-project-detail="project-template"] [data-framecn-project] .project-detail-nav-button{
  border-radius:8px;padding:0 10px;gap:8px;color:#a8a8a8;
}
.public-project-detail[data-project-detail="project-template"] [data-framecn-project] .project-detail-nav-button:hover{
  background:rgb(255 255 255 / .05);color:#f7f7f7;
}
.public-project-detail[data-project-detail="project-template"] [data-framecn-project] .project-detail-nav-button[aria-current="location"]{
  background:rgb(255 255 255 / .08);color:#f7f7f7;
  box-shadow:inset 0 0 1px rgba(255,255,255,.2);
}
.public-project-detail[data-project-detail="project-template"] [data-framecn-project] .project-detail-nav-label{
  opacity:1;font-weight:500;font-size:14px;text-shadow:none;
}
.public-project-detail[data-project-detail="project-template"] [data-framecn-project] .project-detail-nav-marker{width:8px}
.public-project-detail[data-project-detail="project-template"] [data-framecn-project] .project-detail-nav-marker::before{
  width:2px;height:16px;border-radius:999px;opacity:0;scale:1;box-shadow:none;
}
.public-project-detail[data-project-detail="project-template"] [data-framecn-project] .project-detail-nav-marker::after{display:none}
.public-project-detail[data-project-detail="project-template"] [data-framecn-project] .project-detail-nav-button[aria-current="location"] .project-detail-nav-marker::before{opacity:1}
.public-project-detail[data-project-detail="project-template"] [data-framecn-project] .project-detail-nav-track,
.public-project-detail[data-project-detail="project-template"] [data-framecn-project] .project-detail-nav-fill{display:none}
.public-project-detail[data-project-detail="project-template"] [data-framecn-project] .project-detail-sections{max-width:none}
@media(max-width:600px){
  .public-project-detail[data-project-detail="project-template"] [data-framecn-project] .project-detail-nav{background:#050505;--section-row-height:64px}
  .public-project-detail[data-project-detail="project-template"] [data-framecn-project] .project-detail-nav-button{padding:0 2px;gap:5px}
  .public-project-detail[data-project-detail="project-template"] [data-framecn-project] .project-detail-nav-label{font-size:clamp(10px,2.1vw,13px)}
  .public-project-detail[data-project-detail="project-template"] [data-framecn-project] .project-detail-nav-marker{width:20px;height:20px}
  .public-project-detail[data-project-detail="project-template"] [data-framecn-project] .project-detail-nav-marker::before{width:16px;height:2px}
}
`);
}
