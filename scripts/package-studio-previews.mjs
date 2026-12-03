// Rebuild Studio from a clean public-only allowlist; never publish the
// authenticated app, retired gallery, or Vite's login bundle.
import {cpSync,mkdirSync,readFileSync,writeFileSync,rmSync,readdirSync,existsSync} from "node:fs";
import {resolve,join,dirname} from "node:path";
import {fileURLToPath} from "node:url";
import {createHash} from "node:crypto";
import {prepareLandingOptics,versionLandingOptics} from "./package-public-home-optics.mjs";
const repo=resolve(dirname(fileURLToPath(import.meta.url)),"..");
const apex=join(repo,"sites/_apex"),src=join(repo,"studio/previews");
const overlay=()=>readFileSync(join(src,"overlay.html"),"utf8");
const version=file=>createHash("sha256").update(readFileSync(join(src,file))).digest("hex").slice(0,16);
function once(value,from,to){
  if(value.split(from).length!==2)throw Error("Studio preview source changed: "+from.slice(0,100));
  return value.replace(from,to);
}
function decorate(html){
  const head='<link rel="stylesheet" href="/assets/studio-preview.css?v='+version("studio-preview.css")+'">\n<meta name="robots" content="noindex, nofollow">\n';
  const body=overlay()+'\n<script src="/assets/studio-preview.js?v='+version("studio-preview.js")+'"></script>\n';
  return once(once(html,"</head>",head+"</head>"),"</body>",body+"</body>");
}
export function packageStudio(output){
  const dest=resolve(output);
  if(dest!==join(repo,"dist")&&!dest.startsWith("/tmp/")&&!dest.startsWith("/private/var/")&&!dest.startsWith("/var/folders/"))throw Error("Invalid Studio output directory");
  rmSync(dest,{recursive:true,force:true});mkdirSync(join(dest,"assets"),{recursive:true});
  const assets=join(dest,"assets");
  const copy=(path)=>{const target=join(dest,path);mkdirSync(dirname(target),{recursive:true});cpSync(join(apex,path),target,{recursive:true});};
  copy("favicon.svg");copy("assets/home-dashboard");
  for(const file of readdirSync(join(apex,"assets")))if(!/^public-home-desert\./.test(file)&&(/^public-(?:home|projects).*\.(?:js|css)$/.test(file)||["site-foundation.css","project-artwork-reveal.js","project-icon-revisions.js","public-project-detail-nav.js"].includes(file)))copy("assets/"+file);
  copy("assets/project-art/bootscript-holsoe-still-life.v1.webp");copy("assets/project-icons");
  const optics=prepareLandingOptics(assets);
  for(const file of ["studio-preview.css","studio-preview.js","studio-topbar.css","studio-topbar.js"])cpSync(join(src,file),join(assets,file));
  // Permit the landing-only overflow menu at any width. Other studies and
  // the original compact menu retain their existing breakpoint.
  const menuPath=join(assets,"public-home-menu.js");
  writeFileSync(menuPath,once(readFileSync(menuPath,"utf8"),
    'if(!compact.matches)return;','if(!compact.matches&&document.body.dataset.studioTopbar!=="custom")return;'));
  const router=join(assets,"public-home-transition.js");
  let routing=readFileSync(router,"utf8");
  routing=once(routing,'const routePath=()=>location.pathname.replace(/\\/+$/,"")||"/";','const routePath=()=>document.body.dataset.studioPreview==="project-example"?"/projects":"/";');
  routing=once(routing,'  if(!registry.has(path)||busy||current)return;','  if(push||path!=="/projects"||routePath()!=="/projects"||!registry.has(path)||busy||current)return;');
  writeFileSync(router,routing);
  const entry=join(assets,"public-projects-entry.js");
  let projects=readFileSync(entry,"utf8");
  // The shared detail renderer consumes the live Studio adapter, not the bundled catalog.
  projects=once(projects,'projectShowcaseStatus,sortProjectShowcase,publicProjectImage,publicProjectArtworkSource,publicProjectHref,projectFromPublicHash} from "./public-projects-catalog.js";','projectShowcaseStatus,sortProjectShowcase,publicProjectImage,publicProjectArtworkSource,publicProjectHref,projectFromPublicHash,selectedProject} from "./project-example/live-project-catalog.js";');
  projects=once(projects,'const selected=projectFromPublicHash(location.hash);','const selected=selectedProject();');
  projects=once(projects,'const project=projectFromPublicHash(location.hash);','const project=selectedProject();');
  projects=once(projects,'image.src=src;preparedArtwork.set(src,image);','image.crossOrigin="anonymous";image.src=src;preparedArtwork.set(src,image);');
  projects=once(projects,'  photo.className="project-showcase-photo";','  photo.crossOrigin="anonymous";photo.className="project-showcase-photo";');
  projects=once(projects,'    icon.src=iconSource;','    icon.crossOrigin="anonymous";icon.src=iconSource;');
  const start=projects.indexOf("    const showGallery=()=>{"),end=projects.indexOf("    mounted=project?",start);
  if(start<0||end<0)throw Error("Studio project back contract changed");
  projects=projects.slice(0,start)+"    const showGallery=()=>{};\n"+projects.slice(end);
  writeFileSync(entry,projects);
  const apexShell=readFileSync(join(apex,"index.html"),"utf8");
  const publicOnlyRemoved=once(once(apexShell,"  <link rel=\"stylesheet\" href=\"/assets/public-home-desert.css\">\n",""),"  <script type=\"module\" src=\"/assets/public-home-desert.js\"></script>\n","");
  const shell=once(publicOnlyRemoved,"</head>",'  <link rel="icon" type="image/svg+xml" href="/favicon.svg">\n</head>');
  for(const page of ["landing-page","project-example"]){
    const html=once(shell,'<body class="public-home">','<body class="public-home" data-studio-preview="'+page+'"'+(page==="project-example"?' data-public-route="leaving" data-direct-login="true"':'')+'>');
    const preview=versionLandingOptics(html,optics,page==="landing-page");
    let decorated=decorate(preview);
    if(page==="landing-page"){
      decorated=once(decorated,'data-home-cta-glass data-public-target="/projects">See Projects','data-studio-projects-clock data-glass-text="clock-text" data-glass-material="clock-text" data-public-target="/projects">See Projects');
      // The glyph-only wrapper keeps the interactive rectangle unchanged.
      // All other studies inherit the original inline text layout.
      decorated=decorated.replace(/(<button class="global-menu-control"[^>]*>)([^<]+)(<\/button>)/g,'$1<span class="studio-custom-text">$2</span>$3');
      decorated=once(decorated,'data-studio-preview="landing-page"','data-studio-preview="landing-page" data-studio-topbar="custom"');
      decorated=once(decorated,"</head>",'<link rel="stylesheet" href="/assets/studio-topbar.css?v='+version("studio-topbar.css")+'">\n</head>');
      decorated=once(decorated,"  </nav>\n</aside>", "  </nav>\n"+readFileSync(join(src,"topbar-panel.html"),"utf8")+"\n</aside>");
      decorated=once(decorated,"</body>",'<script type="module" src="/assets/studio-topbar.js?v='+version("studio-topbar.js")+'"></script>\n</body>');
    }
    if(page==="project-example"){
      const picker="project-example/color-picker.js";
      mkdirSync(join(assets,"project-example"),{recursive:true});
      cpSync(join(src,picker),join(assets,picker));
      for(const file of ["color-database.js","selection-state.js","live-project-catalog.js","project-selector.js"])cpSync(join(src,"project-example",file),join(assets,"project-example",file));
      const selector="project-example/project-selector.js";
      decorated=once(decorated,"</body>",'<script type="module" src="/assets/'+selector+'?v='+version(selector)+'"></script>\n</body>');
      decorated=once(decorated,"</body>",'<script type="module" src="/assets/'+picker+'?v='+version(picker)+'"></script>\n</body>');
    }
    writeFileSync(join(dest,page+".html"),decorated);
  }
  writeFileSync(join(dest,"_redirects"),"/ /landing-page 302\n");
  writeFileSync(join(dest,"index.html"),'<!doctype html><html lang="en"><head><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=/landing-page"><title>Studio | DoFinances</title></head><body><a href="/landing-page">Landing Page</a></body></html>');
  writeFileSync(join(dest,"404.html"),decorate('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Not found | Studio</title></head><body style="background:#111;color:white;font:16px system-ui;padding:32px"><h1>Not found</h1><p>This Studio page has been removed.</p></body></html>'));
  writeFileSync(join(dest,"_headers"),"/landing-page\n  Cache-Control: no-store, max-age=0, must-revalidate\n/landing-page.html\n  Cache-Control: no-store, max-age=0, must-revalidate\n/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n  X-Frame-Options: DENY\n  Permissions-Policy: camera=(), microphone=(), geolocation=()\n  X-Robots-Tag: noindex, nofollow\n  Cache-Control: no-cache\n");
  writeFileSync(join(dest,"_routes.json"),JSON.stringify({version:1,include:["/login","/login/"],exclude:[]}));
  for(const forbidden of ["app","gallery","svg-editor","assets/public-login-manifest.json"])if(existsSync(join(dest,forbidden)))throw Error("Unexpected Studio artifact: "+forbidden);
  return dest;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  console.log("Studio previews packaged at "+packageStudio(process.argv[2]||join(repo,"dist")));
}
