// Studio-only adapter: use the canonical project-detail implementation and
// persistent public shell, with two independently addressable illustrative screens.
// Never change the production catalog, router, renderer or deployed assets.
import {readFileSync,writeFileSync} from "node:fs";
import {join} from "node:path";

function once(s,a,b){
 if(s.split(a).length!==2)throw Error("Studio project template source changed: "+a);
 return s.replace(a,b);
}

export function prepareStudioProjectTemplate(assets){
 const route=join(assets,"public-home-transition.js");
 let router=readFileSync(route,"utf8");
 const first=router.indexOf("const registry=new Map(["),last=router.indexOf("const outlet=",first);
 if(first<0||last<0)throw Error("Missing public route registry");
 router=router.slice(0,first)+`const registry=new Map([
  ["/project-template",{module:"/assets/public-projects-entry.js",
    css:["/assets/public-projects.css"],mount:"mountStudioProjectTemplate"}],
  ["/themes",{module:"/assets/public-projects-entry.js",
    css:["/assets/public-projects.css"],mount:"mountStudioThemes"}]
]);
`+router.slice(last);
 router=router.replace(/^const routePath=.*$/m,'const routePath=()=>{const path=location.pathname.replace(/\\/+$/,"");return registry.has(path)?path:"/";};');
 // Retain the /projects data attribute for the actual shared Mosaic layout.
 // Only this specific Projects action is enabled; Work, login and icon
 // shortcuts remain inert in Studio. Canvas has no matching action.
 router=once(router,'for(const trigger of document.querySelectorAll(\'[data-public-target="/projects"]\')){','for(const trigger of document.querySelectorAll(\'[data-studio-projects-clock][data-public-target="/projects"]\')){');
 router=once(router,'void openRoute("/projects",{push:true});','void openRoute("/project-template",{push:true});');
 router=once(router,'else history.replaceState({dofinancesPublic:true},"","/");','else history.replaceState({dofinancesPublic:true},"","/landing-page");');
 router=once(router,'if(activeRoute==="/projects"&&routePath()==="/projects"&&state==="projects")','if(registry.has(activeRoute)&&routePath()===activeRoute&&state===activeRoute.slice(1))');
 router=once(router,'document.title=(path==="/login"?"Sign in":"Projects")+" | DoFinances";','document.title=(path==="/themes"?"Themes":"Project Template")+" | DoFinances";');
 // The original Home restoration, navigation history, reduced motion, and
 // 440ms optical dismissal remain the canonical router implementation.
 router=once(router,'  if(cssPromises.has(url))return cssPromises.get(url);','  if(cssPromises.has(url))return cssPromises.get(url);\n  const existing=[...document.querySelectorAll("link[rel=stylesheet]")].find(link=>new URL(link.href).pathname===new URL(url,location.origin).pathname);\n  if(existing?.sheet)return Promise.resolve();');
 router='import {installStudioNavigation,isStudioShellRoute} from "/assets/studio-route-navigation.js";\n'+router;
 // The route controller owns the current module, not the sidebar. Switching
 // between two detail routes replaces only their stage and keeps GPU/DOM shell.
 router=once(router,'      reopenPath=path;closeRoute();','      if(!busy)void switchStudioDetail(path);');
 router=router.replaceAll('path+detailHash);','path+location.search+detailHash);');
 router=once(router,'  const loaded=loadModule(path);','  const loaded=Promise.all([loadModule(path),window.__dashboardGpuControls?.prepareRouteOptics(path)]).then(([mount])=>mount);');
 router+=`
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
  dispatchEvent(new Event("dofinances:public-route-mounted"));
 }catch(error){
  console.error("Studio route switch failed",error);
  location.reload();
 }finally{busy=false;}
}
installStudioNavigation(document.getElementById("studio-preview-sidebar"),target=>{
 if(body.dataset.studioCanvas==="true"||!isStudioShellRoute(target.pathname)||busy||state==="exiting")return false;
 const path=target.pathname.replace(/\\/+$/,"");
 if(path===location.pathname.replace(/\\/+$/,""))return true;
 if(path==="/landing-page"){
  history.pushState({dofinancesPublic:true},"",target.pathname+target.search+target.hash);
  if(current)closeRoute();else restoreHome();
  return true;
 }
 if(!registry.has(path))return false;
 if(current){
  history.pushState({dofinancesPublic:true},"",target.pathname+target.search+target.hash);
  void switchStudioDetail(path);
 }else void openRoute(path,{push:true,detailHash:target.hash});
 return true;
});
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
 detail=once(detail,'back.title=back.getAttribute("aria-label");','if(presentation)back.setAttribute("aria-label","Open Studio navigation");\n  back.title=back.getAttribute("aria-label");');
 detail+=`
export function mountStudioProjectTemplate(host,options){
 return mountStudioDetail(host,options,{slug:"project-template",name:"Project Template",status:"review"});
}
export function mountStudioThemes(host,options){
 return mountStudioDetail(host,options,{slug:"themes",name:"Themes",status:"review"});
}
function mountStudioDetail(host,{onBack,onExitComplete},project){
 // The photograph and icon are sample assets, not a claim about a real project.
 const presentation={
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
`);
}
