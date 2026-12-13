// Promote the qualified Studio landing design, never its editor or preview
// routing. Both deployments use the same source transformations.
import {mkdirSync,mkdtempSync,readFileSync,writeFileSync,rmSync} from "node:fs";
import {join,resolve,dirname} from "node:path";
import {tmpdir} from "node:os";
import {fileURLToPath} from "node:url";
import {createHash} from "node:crypto";
import {packageStudio} from "./package-studio-previews.mjs";
import {versionLandingOptics,prepareLandingOptics} from "./package-public-home-optics.mjs";
import {landingControls} from "../studio/previews/studio-landing-controls.mjs";
const repo=resolve(dirname(fileURLToPath(import.meta.url)),"..");
function once(s,a,b){if(s.split(a).length!==2)throw Error("Production landing contract changed: "+a.slice(0,100));return s.replace(a,b);}
const design='[data-public-landing-design="mosaic"]';
function productionGate(s){
 return s.replaceAll('document.body.dataset.studioPreview==="landing-page"','document.body.dataset.publicLandingDesign==="mosaic"')
 .replaceAll('document.body.dataset.studioPreview!=="landing-page"','document.body.dataset.publicLandingDesign!=="mosaic"')
 .replaceAll('document.body?.dataset.studioPreview==="landing-page"','document.body?.dataset.publicLandingDesign==="mosaic"')
 .replaceAll('[data-studio-preview="landing-page"]',design);
}
export function promoteLanding(root){
 const target=resolve(root),assets=join(target,"assets"),temp=mkdtempSync(join(tmpdir(),"production-landing-"));
 try{
  const preview=join(temp,"studio");
  packageStudio(preview,{utilityRestColor:false,canvasControls:false,templateNavigation:false});
  const generated=join(preview,"assets");
  const read=p=>readFileSync(join(generated,p),"utf8");
  const write=(p,s)=>{const dest=join(assets,p);mkdirSync(dirname(dest),{recursive:true});writeFileSync(dest,s);};
  const hash=p=>createHash("sha256").update(readFileSync(join(assets,p))).digest("hex").slice(0,16);
  for(const p of ["home-dashboard/dashboard-gpu-renderer.js","home-dashboard/dashboard-renderer-design.js","home-dashboard/dashboard-renderer-options.js"])write(p,read(p));
  for(const p of ["home-dashboard/dashboard-public-icon-fade.js","home-dashboard/dashboard-glass-continuous.js","home-dashboard/dashboard-glass-text.js","home-dashboard/studio-mosaic-glass.wgsl","public-home-menu.js","mosaic-screen-clock.js","mosaic-shader-tools.js","studio-topbar.css","studio-topbar.js"]){
   let s=productionGate(read(p));
   if(p==="studio-topbar.js"){
    s=once(s,'  try{localStorage.removeItem("dofinances.studio.landing.custom.v1");sessionStorage.removeItem("dofinances.studio.landing.topbar.v2")}catch{}','  // The promoted top bar is fixed; no experimental settings.');
   }
   write(p,s);
  }
  // Studio local preferences and editable WGSL must never enter production.
  let states=read("mosaic-states.js");
  const start=states.indexOf("export function readStates(){"),end=states.indexOf("export const shaderSignature",start);
  if(start<0||end<0)throw Error("Missing Mosaic state boundary");
  states=states.slice(0,start)+"export function readStates(){return {};}\n"+states.slice(end);
  states=once(states,'export function stateDefaults(){return {legacy:read("dofinances.studio.mosaic.ui.v1"),material:readMosaicMaterial(),edits:readMosaicEdits(),tint:read("dofinances.studio.clock-tint.v2")};}','export function stateDefaults(){return {legacy:{},material:{},edits:{},tint:{}};}');
  write("mosaic-states.js",states);
  let interaction=read("mosaic-interaction.js");
  const mount=interaction.indexOf("// Landing is a clean preview");
  if(mount<0)throw Error("Missing preview-only synchronization boundary");
  interaction=interaction.slice(0,mount)+'if(typeof document!=="undefined"&&document.body?.dataset.publicLandingDesign==="mosaic")mountMosaicInteraction();\n';
  interaction=interaction.replace(/^ window\.addEventListener\("storage",e=>\{[^\n]+\n/m,"");
  write("mosaic-interaction.js",interaction);
  // Only the real landing surface, not Studio sidebar or tint editor styles.
  let css=read("studio-preview.css");
  const first=css.indexOf("/* Studio-only clock lettering."),editor=css.indexOf("/* Studio-only adaptive clock tint controls."),after=css.indexOf("/* Keep the original Sign in footprint;");
  if(first<0||editor<first||after<editor)throw Error("Missing Studio CSS boundaries");
  css=productionGate(css.slice(first,editor)+css.slice(after));
  // Do not override the persistent route's pointer/visibility isolation.
  css+='\nbody.public-home[data-public-landing-design="mosaic"][data-public-route="leaving"] .dashboard-home .cta6-bottom-action{pointer-events:none!important;opacity:0!important}\n';
  write("public-landing-design.css",css);
  // Optical geometry and decay are the tested Studio implementation.
  write("public-home-glow-surface.js",read("public-home-glow-surface.js"));
  // The glow core is larger, but the native clickable shortcut stays at the
  // existing rounded 60% hit boundary (visual and navigation are independent).
  let glow=read("public-home-icon-glow.js");
  glow=once(glow,"return alpha>=.025&&glowCoreDistance(x,y,rect,radius)<=0;","return alpha>=.025&&roundedSquareDistance(x,y,scaledGlowRect(rect,.60),radius*.60)<=0;");
  glow=once(glow,'const borderRadius=tile.hasAttribute("data-mosaic-mobile-geometry")?\n      "calc(var(--mosaic-square-radius) * "+ICON_GLOW_CORE+")":(radius*ICON_GLOW_CORE)+"px";','const borderRadius=tile.hasAttribute("data-mosaic-mobile-geometry")?\n      "calc(var(--mosaic-square-radius) * "+.60+")":(radius*.60)+"px";');
  write("public-home-icon-glow.js",glow);
  const path=join(target,"index.html");
  let html=readFileSync(path,"utf8");
  html=once(html,'<body class="public-home">','<body class="public-home" data-public-landing-design="mosaic" data-studio-topbar="custom">');
  html=once(html,'data-home-cta-glass data-public-target="/projects">See Projects','data-studio-projects-clock data-glass-text="clock-text" data-glass-material="clock-text" data-public-target="/projects">See Projects');
  html=landingControls(html);
  html=once(html,'data-studio-extra-clock="signin" data-glass-text','data-studio-extra-clock="signin" data-public-target="/login" data-glass-text');
  html=html.replace(/(<button class="global-menu-control"[^>]*>)([^<]+)(<\/button>)/g,'$1<span class="studio-custom-text">$2</span>$3');
  html=once(html,'"dashboard-gpu-glass.wgsl","continuous-icon-vectors.json"','"studio-mosaic-glass.wgsl","continuous-icon-vectors.json"');
  for(const p of ["public-landing-design.css","studio-topbar.css"])html=once(html,"</head>",'<link rel="stylesheet" href="/assets/'+p+'?v='+hash(p)+'">\n</head>');
  for(const p of ["studio-topbar.js","mosaic-interaction.js"])html=once(html,"</body>",'<script type="module" src="/assets/'+p+'?v='+hash(p)+'"></script>\n</body>');
  // Preserve the persistent production router; add the wide Sign in button
  // and Home control, rather than copying Studio's deliberately inert routes.
  const route=join(assets,"public-home-transition.js");
  let routing=readFileSync(route,"utf8");
  routing=once(routing,'for(const trigger of document.querySelectorAll(\'[data-public-target="/projects"]\')){','for(const trigger of document.querySelectorAll(\'[data-public-target="/projects"],[data-public-target="/login"]\')){');
  routing=once(routing,'    void openRoute("/projects",{push:true});','    void openRoute(trigger.dataset.publicTarget,{push:true});');
  routing=once(routing,'// Only the live landing page dispatches this event.', 'for(const trigger of document.querySelectorAll(\'[data-studio-nav="home"]\'))trigger.addEventListener("click",()=>{if(current&&!busy)closeRoute({navigate:true});});\n// Only the live landing page dispatches this event.');
  writeFileSync(route,routing);
  writeFileSync(path,versionLandingOptics(html,prepareLandingOptics(assets)));
 }finally{rmSync(temp,{recursive:true,force:true});}
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))promoteLanding(resolve(process.argv[2]||join(repo,"sites/_apex")));
