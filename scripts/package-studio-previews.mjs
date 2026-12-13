// Rebuild Studio from a clean public-only allowlist; never publish the
// authenticated app, retired gallery, or Vite's login bundle.
import {cpSync,mkdirSync,readFileSync,writeFileSync,rmSync,readdirSync,existsSync} from "node:fs";
import {resolve,join,dirname} from "node:path";
import {fileURLToPath} from "node:url";
import {createHash} from "node:crypto";
import {prepareStudioProjectTemplate} from "../studio/previews/project-template.mjs";
import {prepareStudioTemplateNavigation} from "../studio/previews/project-template-navigation.mjs";
import {landingControls,studioGlowSurface,studioIconGlow} from "../studio/previews/studio-landing-controls.mjs";
import {prepareMosaicShader} from "../studio/previews/mosaic-shader-tools.js";
import {prepareStudioCanvasHost,studioCanvasHosts} from "./studio-canvas-renderer.mjs";
import {prepareLandingOptics,versionLandingOptics} from "./package-public-home-optics.mjs";
const repo=resolve(dirname(fileURLToPath(import.meta.url)),"..");
const apex=join(repo,"sites/_apex"),src=join(repo,"studio/previews");
const overlay=()=>{
  // Reuse the authenticated site's exact panel symbol, not a substitute
  // hamburger. The collapse chip mirrors it just as workspace-theme does.
  const authenticated=readFileSync(join(apex,"app/index.html"),"utf8");
  const symbol=authenticated.match(/<symbol id="icon-panel"([^>]*)>([\s\S]*?)<\/symbol>/);
  if(!symbol)throw Error("Authenticated sidebar icon missing");
  const svg='<svg'+symbol[1]+' width="18" height="18" aria-hidden="true" focusable="false">'+symbol[2]+'</svg>';
  return readFileSync(join(src,"overlay.html"),"utf8").replaceAll("<!--studio-sidebar-icon-->",svg);
};
const version=file=>createHash("sha256").update(readFileSync(join(src,file))).digest("hex").slice(0,16);
function once(value,from,to){
  if(value.split(from).length!==2)throw Error("Studio preview source changed: "+from.slice(0,100));
  return value.replace(from,to);
}
export function prepareCanvasLayout(source){
  return once(source,'const transform=(computed||getComputedStyle(node)).transform;', 'if(node.dataset?.canvasAffine==="true")return Number(node.dataset.canvasBaseScale)||1;\n    const transform=(computed||getComputedStyle(node)).transform;');
}
function decorate(html){
  const projectCss=createHash("sha256").update(readFileSync(join(apex,"assets/public-projects.css"))).digest("hex").slice(0,16);
  const head='<link rel="stylesheet" href="/assets/studio-tooltips.css?v='+version("studio-tooltips.css")+'">\n'+'<link rel="stylesheet" href="/assets/public-projects.css?v='+projectCss+'">\n<link rel="stylesheet" href="/assets/studio-preview.css?v='+version("studio-preview.css")+'">\n<meta name="robots" content="noindex, nofollow">\n';
  const body=overlay()+'\n<script type="module" src="/assets/studio-tooltips.js?v='+version("studio-tooltips.js")+'"></script>'+'\n<script type="module" src="/assets/studio-preview.js?v='+version("studio-preview.js")+'"></script>\n';
  return once(once(html,"</head>",head+"</head>"),"</body>",body+"</body>");
}
export function packageStudio(output,{utilityRestColor=true,canvasControls=true,templateNavigation=true}={}){
  const dest=resolve(output);
  if(dest!==join(repo,"dist")&&!dest.startsWith("/tmp/")&&!dest.startsWith("/private/var/")&&!dest.startsWith("/var/folders/"))throw Error("Invalid Studio output directory");
  rmSync(dest,{recursive:true,force:true});mkdirSync(join(dest,"assets"),{recursive:true});
  const assets=join(dest,"assets");
  const copy=(path)=>{const target=join(dest,path);mkdirSync(dirname(target),{recursive:true});cpSync(join(apex,path),target,{recursive:true});};
  copy("favicon.svg");copy("assets/home-dashboard");
  for(const file of readdirSync(join(apex,"assets")))if(!/^public-home-desert\./.test(file)&&(/^public-(?:home|projects).*\.(?:js|css)$/.test(file)||["site-foundation.css","project-artwork-reveal.js","project-icon-revisions.js","public-project-detail-nav.js"].includes(file)))copy("assets/"+file);
  copy("assets/project-art/bootscript-holsoe-still-life.v1.webp");copy("assets/project-icons");
  for(const [file,edit] of [["public-home-glow-surface.js",source=>studioGlowSurface(source,{synchronizeAudit:canvasControls})],["public-home-icon-glow.js",studioIconGlow]]){const path=join(assets,file);writeFileSync(path,edit(readFileSync(path,"utf8")));}
  const optics=prepareLandingOptics(assets);
  for(const file of ["studio-preview.css","studio-preview.js","studio-route-navigation.js","studio-route-surfaces.js","studio-topbar.css","studio-topbar.js","mosaic-shader-tools.js","mosaic-lab.js","mosaic-lab.css","mosaic-screen-clock.js","mosaic-states.js","mosaic-interaction.js","mosaic-canvas-study.js","mosaic-canvas-study.css","canvas-controls.js","canvas-controls.css","canvas-control-preview.js","canvas-shapes.js","canvas-object-geometry.js","canvas-wallpapers.js","canvas-gallery-actions.js","canvas-gallery-glass-worker.js","studio-tooltips.js","studio-tooltips.css","project-template-topbar.mjs","project-template-search.js"])cpSync(join(src,file),join(assets,file));
  const topbarPath=join(assets,"studio-topbar.js");
  if(templateNavigation)writeFileSync(topbarPath,prepareStudioTemplateNavigation(readFileSync(topbarPath,"utf8")));
  const topbarVersion=createHash("sha256").update(readFileSync(topbarPath)).digest("hex").slice(0,16);
  // Only the landing screen loads the editable material. The shared canonical
  // shader and LP26 are untouched; project-example keeps the original source.
  const dash=join(assets,"home-dashboard");
  if(canvasControls){
    for(const name of studioCanvasHosts){const path=join(dash,name);writeFileSync(path,prepareStudioCanvasHost(name,readFileSync(path,"utf8")));}
    cpSync(join(src,"dashboard-canvas-control-source.js"),join(dash,"dashboard-canvas-control-source.js"));
  }
  // Canvas affine object geometry is Studio-only. Keep the authorized apex
  // renderer byte-exact and adapt only this packaged Studio copy.
  const layout=join(dash,"dashboard-renderer-layout.js");
  writeFileSync(layout,prepareCanvasLayout(readFileSync(layout,"utf8")));

  const shader=join(dash,"dashboard-gpu-glass.wgsl");
  let mosaicShader=prepareMosaicShader(readFileSync(shader,"utf8"));
  // The three centered landing controls share a single GPU pigment/optics
  // fragment on touch devices. Only change its resting color, not coverage,
  // refraction, tint transition, or the clock-text material.
  if(utilityRestColor)mosaicShader=once(mosaicShader,
    "color=mix(vec3<f32>(0.0),color,clamp(region.optics.w,0.0,1.0));",
    "color=mix(vec3<f32>(25.0,27.0,33.0)/255.0,color,clamp(region.optics.w,0.0,1.0));\n    let utilityStroke=clamp(0.5-(silhouetteSigned+pointScale)/nativeWidth,0.0,1.0);\n    color=mix(color,vec3<f32>(1.0),(1.0-utilityStroke)*(34.0/255.0));");
  writeFileSync(join(dash,"studio-mosaic-glass.wgsl"),mosaicShader);
  // Select a small runtime design adapter. The canonical renderer, text,
  // artwork, continuous optics and menu modules are copied byte for byte.
  cpSync(join(src,"studio-mosaic-renderer-design.js"),join(dash,"dashboard-renderer-design.js"));
  writeFileSync(join(dash,"dashboard-renderer-options.js"),"export const utilityRestColor="+JSON.stringify(utilityRestColor)+";\n");
  prepareStudioProjectTemplate(assets);
  cpSync(join(src,"studio-framecn-entry.js"),join(assets,"studio-framecn-entry.js"));
  const apexShell=readFileSync(join(apex,"index.html"),"utf8");
  const shell=once(apexShell,"</head>",'  <link rel="icon" type="image/svg+xml" href="/favicon.svg">\n</head>');
  for(const page of ["landing-page"]){
    const html=once(shell,'<body class="public-home">','<body class="public-home" data-studio-preview="'+page+'"'+'>');
    let surfaceGroups=null,canvasMarkup=null;
    const preview=versionLandingOptics(html,optics,page==="landing-page");
    let decorated=decorate(preview);
    if(page==="landing-page"){
      decorated=once(decorated,'data-home-cta-glass data-public-target="/projects">See Projects','data-studio-projects-clock data-glass-text="clock-text" data-glass-material="clock-text" data-public-target="/projects">See Projects');
      decorated=landingControls(decorated,{exampleUtilities:utilityRestColor});
      // The glyph-only wrapper keeps the interactive rectangle unchanged.
      // All other studies inherit the original inline text layout.
      decorated=decorated.replace(/(<button class="global-menu-control"[^>]*>)([^<]+)(<\/button>)/g,'$1<span class="studio-custom-text">$2</span>$3');
      decorated=once(decorated,'data-studio-preview="landing-page"','data-studio-preview="landing-page" data-studio-topbar="custom"');
      decorated=once(decorated,"</head>",'<link rel="stylesheet" href="/assets/studio-topbar.css?v='+version("studio-topbar.css")+'">\n</head>');
      decorated=once(decorated,"</body>",'<script type="module" src="/assets/studio-topbar.js?v='+topbarVersion+'"></script>\n</body>');
    }
    if(page==="landing-page"){
      // Canvas is the same real preview and GPU pipeline with an independent
      // editor overlay. Landing remains a clean preview with live interactions.
      const canvas=once(once(decorated,'data-studio-preview="landing-page"','data-studio-preview="landing-page" data-studio-canvas="true" data-canvas-study="specimen"'),'<script type="module" src="/assets/studio-topbar.js?v='+topbarVersion+'"></script>\n',"");
      const drawer='<aside id="studio-mosaic-drawer" aria-label="Mosaic material controls" data-open="false" inert></aside>\n<button id="studio-mosaic-toggle" type="button" aria-controls="studio-mosaic-drawer" aria-expanded="false"><svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12 5-5 5 5"/></svg><span>Mosaic controls</span></button>\n';
      // The synchronous navigation bootstrap creates the tint controls,
      // so both drawer nodes must precede that script in document order.
      // Do not ship the landing actions into Canvas at all. Retain the shared
      // glyph carrier and parent geometry, not the responsive corner controls.
      const specimenGroup=/<div class="cta6-bottom-action"[^>]*>[\s\S]*?<\/div>/g;
      const groups=[...canvas.matchAll(specimenGroup)];
      if(groups.length!==1)throw Error("Canvas specimen group contract changed");
      const specimen=once(canvas,groups[0][0],'<div class="cta6-bottom-action" role="group" aria-label="Mosaic specimen"><button class="cta6-action" type="button" data-studio-projects-clock data-canvas-specimen data-glass-text="clock-text" data-glass-material="clock-text" tabindex="-1" aria-hidden="true">LP 26</button></div>');
      const withDrawer=once(specimen,'<aside id="studio-preview-sidebar"',drawer+'<aside id="studio-preview-sidebar"');
      const editor=once(once(withDrawer,"</head>",'<link rel="stylesheet" href="/assets/mosaic-lab.css?v='+version("mosaic-lab.css")+'">\n</head>'),"</body>",'<script type="module" src="/assets/mosaic-lab.js?v='+version("mosaic-lab.js")+'"></script>\n</body>');
      const study=once(once(editor,"</head>",'<link rel="stylesheet" href="/assets/mosaic-canvas-study.css?v='+version("mosaic-canvas-study.css")+'">\n</head>'),"<title>DoFinances</title>","<title>Mosaic Canvas | DoFinances</title>");
      surfaceGroups={home:groups[0][0],canvas:specimen.match(specimenGroup)[0],drawer};
      canvasMarkup=once(study,"</head>",'<link rel="stylesheet" href="/assets/canvas-controls.css?v='+version("canvas-controls.css")+'">\n</head>');
      writeFileSync(join(dest,"canvas.html"),canvasMarkup);
      // Keep the established Studio top-bar defaults, without an editor.
      cpSync(join(src,"studio-topbar-defaults.css"),join(assets,"studio-topbar-defaults.css"));
      decorated=once(decorated,"</head>",'<link rel="stylesheet" href="/assets/studio-topbar-defaults.css?v='+version("studio-topbar-defaults.css")+'">\n</head>');
      decorated=once(decorated,"</body>",'<script type="module" src="/assets/mosaic-interaction.js?v='+version("mosaic-interaction.js")+'"></script>\n</body>');
    }
    if(utilityRestColor){
      const name="studio-utility-rest.css";
      cpSync(join(src,name),join(assets,name));
      decorated=once(decorated,"</head>",'<link rel="stylesheet" href="/assets/'+name+'?v='+version(name)+'">\n</head>');
    }
    // This stylesheet is not part of the production promotion allowlist.
    const templateCss="studio-project-template.css";
    const templateVersion=createHash("sha256").update(readFileSync(join(assets,templateCss))).digest("hex").slice(0,16);
    decorated=once(decorated,"</head>",'<link rel="stylesheet" href="/assets/'+templateCss+'?v='+templateVersion+'">\n</head>');
    if(surfaceGroups){
      const hrefs=(markup,names)=>names.map(name=>{
        const match=[...markup.matchAll(/(?:src|href)="([^"]+)"/g)].find(m=>m[1].split("?")[0]==="/assets/"+name);
        if(!match)throw Error("Missing Studio route asset "+name);return match[1];
      });
      const homeCSS=["studio-topbar.css","studio-topbar-defaults.css","studio-project-template.css",...(utilityRestColor?["studio-utility-rest.css"]:[])];
      const homeJS=["studio-topbar.js","mosaic-interaction.js"];
      const canvasCSS=["mosaic-lab.css","mosaic-canvas-study.css","canvas-controls.css"];
      writeFileSync(join(assets,"studio-surface-assets.js"),"export default "+JSON.stringify({...surfaceGroups,homeCSS:hrefs(decorated,homeCSS),homeJS:hrefs(decorated,homeJS),canvasCSS:hrefs(canvasMarkup,canvasCSS),canvasJS:hrefs(canvasMarkup,["mosaic-lab.js"])[0]})+";\n");
    }
    writeFileSync(join(dest,page+".html"),decorated);
    for(const [path,title] of [["project-template","Project Template"],["themes","Themes"]]){
      let detail=once(decorated,'data-studio-preview="landing-page"','data-studio-preview="landing-page" data-studio-detail-route="'+path+'"');
      detail=once(detail,"<title>DoFinances</title>","<title>"+title+" | DoFinances</title>");
      detail=once(detail,"</head>",'<link rel="preload" as="image" href="/assets/project-art/bootscript-holsoe-still-life.v1.webp" fetchpriority="high">\n<style>body[data-studio-detail-route] > #public-route-content[hidden]{display:block!important;background:#262521;pointer-events:none}</style>\n</head>');
      writeFileSync(join(dest,path+".html"),detail);
    }
  }
  writeFileSync(join(dest,"_redirects"),"/ /landing-page 302\n/landing-screen /landing-page 302\n");
  writeFileSync(join(dest,"index.html"),'<!doctype html><html lang="en"><head><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=/landing-page"><title>Studio | DoFinances</title></head><body><a href="/landing-page">Landing Page</a></body></html>');
  writeFileSync(join(dest,"404.html"),decorate('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Not found | Studio</title></head><body style="background:#111;color:white;font:16px system-ui;padding:32px"><h1>Not found</h1><p>This Studio page has been removed.</p></body></html>'));
  writeFileSync(join(dest,"_headers"),"/landing-page\n  Cache-Control: no-store, max-age=0, must-revalidate\n/landing-page.html\n  Cache-Control: no-store, max-age=0, must-revalidate\n/canvas\n  Cache-Control: no-store, max-age=0, must-revalidate\n/canvas.html\n  Cache-Control: no-store, max-age=0, must-revalidate\n/project-template\n  Cache-Control: no-store, max-age=0, must-revalidate\n/project-template.html\n  Cache-Control: no-store, max-age=0, must-revalidate\n/themes\n  Cache-Control: no-store, max-age=0, must-revalidate\n/themes.html\n  Cache-Control: no-store, max-age=0, must-revalidate\n/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n  X-Frame-Options: DENY\n  Permissions-Policy: camera=(), microphone=(), geolocation=()\n  X-Robots-Tag: noindex, nofollow\n  Cache-Control: no-cache\n");
  writeFileSync(join(dest,"_routes.json"),JSON.stringify({version:1,include:["/login","/login/"],exclude:[]}));
  for(const forbidden of ["app","gallery","svg-editor","project-example.html","assets/public-login-manifest.json"])if(existsSync(join(dest,forbidden)))throw Error("Unexpected Studio artifact: "+forbidden);
  return dest;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  console.log("Studio previews packaged at "+packageStudio(process.argv[2]||join(repo,"dist")));
}
