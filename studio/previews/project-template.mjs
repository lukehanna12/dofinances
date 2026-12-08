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
    css:["/assets/public-projects.css","/assets/studio-themes.css"],mount:"mountStudioThemes"}]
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
 writeFileSync(route,router);
 const entry=join(assets,"public-projects-entry.js");
 let detail=readFileSync(entry,"utf8");
 detail='import {enhanceStudioThemes} from "./studio-themes.js";\n'+detail;
 detail=once(detail,'function makeCard(project,index,{detail=false}={}){','function makeCard(project,index,{detail=false,presentation=null}={}){');
 detail=once(detail,'const src=publicProjectArtworkSource(project,index);\n  const prepared=preparedArtwork.get(src);','const src=presentation?.artwork??publicProjectArtworkSource(project,index);\n  const prepared=preparedArtwork.get(src);');
 detail=once(detail,'const iconSource=publicProjectIconSource(project.slug);','const iconSource=presentation?.icon??publicProjectIconSource(project.slug);');
 detail=once(detail,'PROJECT_DESCRIPTIONS[project.slug]);','presentation?.description??PROJECT_DESCRIPTIONS[project.slug]);');
 detail=once(detail,'function mountProjectDetail(host,project,{onBack,onExitComplete,backToHome=false}){','function mountProjectDetail(host,project,{onBack,onExitComplete,backToHome=false,presentation=null}){');
 detail=once(detail,'const palette=PROJECT_DETAIL_PALETTES[project.slug];','const palette=presentation?.palette??PROJECT_DETAIL_PALETTES[project.slug];');
 detail=once(detail,'const index=sortProjectShowcase(PROJECT_SHOWCASE).indexOf(project);','const index=presentation?0:sortProjectShowcase(PROJECT_SHOWCASE).indexOf(project);');
 detail=once(detail,'const hero=makeCard(project,index,{detail:true});','const hero=makeCard(project,index,{detail:true,presentation});');
 detail=once(detail,'of projectDetailBadges(project.slug)){','of (presentation?.badges??projectDetailBadges(project.slug))){');
 detail=once(detail,'  unmountSections.syncHash();','  if(presentation?.enhance)presentation.enhance({root,hero,scroll,signal:abort.signal});\n  unmountSections.syncHash();');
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
 if(project.slug==="themes")Object.assign(presentation,{
  description:"Explore how artwork, color, type and material work together in a project detail page.",
  palette:{bg:"#191b21",text:"#efeff1"},
  badges:[{label:"Interactive study",tone:"size",title:"Live palette comparison"}],
  enhance:enhanceStudioThemes
 });
 const mounted=mountProjectDetail(host,project,{onBack,onExitComplete,backToHome:true,presentation});
 return {syncLocation:()=>mounted.syncSection(),exit:()=>mounted.exit(),unmount:()=>mounted.unmount()};
}
`;
 writeFileSync(entry,detail);
 // The real detail back chip owns the route while mounted. The standalone
 // Studio opener is not a route pane, so hide its dormant DOM and canvas.
 writeFileSync(join(assets,"studio-project-template.css"),'body:has(.public-project-detail:is([data-project-detail="project-template"],[data-project-detail="themes"])) :is(#studio-preview-toggle,#studio-sidebar-glass){display:none!important}\n');
}
