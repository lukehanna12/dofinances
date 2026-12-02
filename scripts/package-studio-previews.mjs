// Rebuild Studio from a clean public-only allowlist; never publish the
// authenticated app, retired gallery, or Vite's login bundle.
import {cpSync,mkdirSync,readFileSync,writeFileSync,rmSync,readdirSync,existsSync} from "node:fs";
import {resolve,join,dirname} from "node:path";
import {fileURLToPath} from "node:url";
import {createHash} from "node:crypto";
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
  const body=overlay()+'\n<script src="/assets/studio-preview.js"></script>\n';
  // SVGOMG's HTML minifier may omit optional head/body end tags. Insert
  // metadata in the existing or implied head and the overlay in the body.
  if(/<\/head\s*>/i.test(html))html=html.replace(/<\/head\s*>/i,head+"</head>");
  else if(/<head(?:\s[^>]*)?>/i.test(html))html=html.replace(/<head(?:\s[^>]*)?>/i,tag=>tag+head);
  else if(/<html(?:\s[^>]*)?>/i.test(html))html=html.replace(/<html(?:\s[^>]*)?>/i,tag=>tag+head);
  else if(/<!doctype[^>]*>/i.test(html))html=html.replace(/<!doctype[^>]*>/i,tag=>tag+head);
  else html=head+html;
  if(/<\/body\s*>/i.test(html))return html.replace(/<\/body\s*>/i,body+"</body>");
  if(/<\/html\s*>/i.test(html))return html.replace(/<\/html\s*>/i,body+"</html>");
  return html+"\n"+body;
}
export function packageStudio(output){
  const dest=resolve(output);
  if(dest!==join(repo,"dist")&&!dest.startsWith("/tmp/")&&!dest.startsWith("/private/var/")&&!dest.startsWith("/var/folders/"))throw Error("Invalid Studio output directory");
  rmSync(dest,{recursive:true,force:true});mkdirSync(join(dest,"assets"),{recursive:true});
  const assets=join(dest,"assets");
  const copy=(path)=>{const target=join(dest,path);mkdirSync(dirname(target),{recursive:true});cpSync(join(apex,path),target,{recursive:true});};
  copy("favicon.svg");copy("assets/home-dashboard");
  for(const file of readdirSync(join(apex,"assets")))if(/^public-(?:home|projects).*\.(?:js|css)$/.test(file)||["site-foundation.css","project-artwork-reveal.js","project-icon-revisions.js","public-project-detail-nav.js"].includes(file))copy("assets/"+file);
  copy("assets/project-art/bootscript-holsoe-still-life.v1.webp");copy("assets/project-icons");
  // All original icons are stroked vectors. The embedded filament uses
  // precisely those centerlines, with a narrower stroke and white alpha.
  const filaments=join(assets,"project-filaments");mkdirSync(filaments,{recursive:true});
  for(const filename of readdirSync(join(apex,"assets/project-icons")).filter(f=>f.endsWith(".svg"))){
    const original=readFileSync(join(apex,"assets/project-icons",filename),"utf8");
    const filament=once(original,'stroke-width="2"','stroke-width="0.62"');
    writeFileSync(join(filaments,filename),once(filament,'stroke="currentColor"','stroke="white"'));
  }
  for(const file of ["studio-preview.css","studio-preview.js"])cpSync(join(src,file),join(assets,file));
  const surfaceModule=join(assets,"public-home-glow-surface.js");
  const glowModule=join(assets,"public-home-icon-glow.js");
  const surfaceVersion=createHash("sha256").update(readFileSync(surfaceModule)).digest("hex").slice(0,16);
  writeFileSync(glowModule,readFileSync(glowModule,"utf8").replaceAll('"./public-home-glow-surface.js"','"./public-home-glow-surface.js?v='+surfaceVersion+'"'));
  const router=join(assets,"public-home-transition.js");
  let routing=readFileSync(router,"utf8");
  routing=once(routing,'const routePath=()=>location.pathname.replace(/\\/+$/,"")||"/";','const routePath=()=>document.body.dataset.studioPreview==="project-example"?"/projects":"/";');
  routing=once(routing,'  if(!registry.has(path)||busy||current)return;','  if(push||path!=="/projects"||routePath()!=="/projects"||!registry.has(path)||busy||current)return;');
  writeFileSync(router,routing);
  const entry=join(assets,"public-projects-entry.js");
  let projects=readFileSync(entry,"utf8");
  projects=once(projects,'const selected=projectFromPublicHash(location.hash);','const selected=projectFromPublicHash("#bootscript");');
  projects=once(projects,'const project=projectFromPublicHash(location.hash);','const project=projectFromPublicHash("#bootscript");');
  const start=projects.indexOf("    const showGallery=()=>{"),end=projects.indexOf("    mounted=project?",start);
  if(start<0||end<0)throw Error("Studio project back contract changed");
  projects=projects.slice(0,start)+"    const showGallery=()=>{};\n"+projects.slice(end);
  writeFileSync(entry,projects);
  const shell=once(readFileSync(join(apex,"index.html"),"utf8"),"</head>",'  <link rel="icon" type="image/svg+xml" href="/favicon.svg">\n</head>');
  for(const page of ["landing-page","project-example"]){
    const html=once(shell,'<body class="public-home">','<body class="public-home" data-studio-preview="'+page+'"'+(page==="project-example"?' data-public-route="leaving" data-direct-login="true"':'')+'>');
    const glowScript='<script type="module" src="/assets/public-home-icon-glow.js"></script>';
    const sharedVersion=file=>createHash("sha256").update(readFileSync(join(apex,"assets",file))).digest("hex").slice(0,16);
    let preview=once(html,glowScript,page==="landing-page"?'<script type="module" src="/assets/public-home-icon-glow.js?v='+createHash("sha256").update(readFileSync(glowModule)).digest("hex").slice(0,16)+'"></script>':"");
    preview=once(preview,'href="/assets/public-home-icon-glow.css"','href="/assets/public-home-icon-glow.css?v='+sharedVersion("public-home-icon-glow.css")+'"');
    writeFileSync(join(dest,page+".html"),decorate(preview));
  }
  writeFileSync(join(dest,"_redirects"),"/ /landing-page 302\n");
  writeFileSync(join(dest,"index.html"),'<!doctype html><html lang="en"><head><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=/landing-page"><title>Studio | DoFinances</title></head><body><a href="/landing-page">Landing Page</a></body></html>');
  writeFileSync(join(dest,"404.html"),decorate('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Not found | Studio</title></head><body style="background:#111;color:white;font:16px system-ui;padding:32px"><h1>Not found</h1><p>This Studio page has been removed.</p></body></html>'));
  writeFileSync(join(dest,"_headers"),"/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n  X-Frame-Options: DENY\n  Permissions-Policy: camera=(), microphone=(), geolocation=()\n  X-Robots-Tag: noindex, nofollow\n  Cache-Control: no-cache\n");
  writeFileSync(join(dest,"_routes.json"),JSON.stringify({version:1,include:["/login","/login/"],exclude:[]}));
  for(const forbidden of ["app","gallery","svg-editor","assets/public-login-manifest.json"])if(existsSync(join(dest,forbidden)))throw Error("Unexpected Studio artifact: "+forbidden);
  return dest;
}
export function decorateEditor(output){
  const path=join(resolve(output),"svg-editor/index.html");
  writeFileSync(path,decorate(readFileSync(path,"utf8")));
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  if(process.argv[2]==="--editor")decorateEditor(process.argv[3]||join(repo,"dist"));
  else console.log("Studio previews packaged at "+packageStudio(process.argv[2]||join(repo,"dist")));
}
