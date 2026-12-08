import {readFileSync,writeFileSync,mkdirSync,copyFileSync} from "node:fs";
import {join} from "node:path";
import {createHash} from "node:crypto";
const hash=bytes=>createHash("sha256").update(bytes).digest("hex");
export function packageThemes({repo,assets,dest,html}){
 const release=join(repo,"studio/themes-release");
 const raw=readFileSync(join(release,"manifest.json")),m=JSON.parse(raw),q=JSON.parse(readFileSync(join(release,"private-release.json")));
 if(!/^[a-f0-9]{40}$/.test(m.sourceCommit)||m.sourceCommit!==q.sourceCommit||hash(raw)!==q.artifactManifestSHA256||q.verifiedArtifactFiles!==m.files.length||q.verification!=="source-bound private artifact integrity passed")throw Error("Invalid initial Themes release");
 const dir=join(assets,"themes-lp26",m.sourceCommit);mkdirSync(dir,{recursive:true});
 for(const f of m.files.filter(f=>/^browser\/[A-Za-z0-9_-]+\.(mjs|wgsl)$/.test(f.path))){
  const bytes=readFileSync(join(release,f.path));
  if(bytes.length!==f.bytes||hash(bytes)!==f.sha256)throw Error("Invalid initial browser artifact "+f.path);
  writeFileSync(join(dir,f.path.slice(8)),bytes);
 }
 for(const name of ["themes-lp26.js","themes-lp26.css"])copyFileSync(join(repo,"studio/previews",name),join(assets,name));
 let detail=readFileSync(join(assets,"public-projects-entry.js"),"utf8");
 detail=detail.replace(/^import .*registerGlassSilhouette.*;\s*$/m,'function registerGlassSilhouette(img){img.dataset.glassSilhouetteSource="";return img;}')
 .replace(/^import .*registerGlassText.*;\s*$/m,'function registerGlassText(el){el.dataset.glassText="clock-text";return el;}');
 detail=detail.replace(/^import .*mountProject(?:Controls|Expansion).*;\s*$/gm,"");
 writeFileSync(join(assets,"themes-detail-entry.js"),detail);
 const page=html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,"").replace(/<link\b[^>]*rel=["']modulepreload["'][^>]*>/gi,"")
 .replace("<title>DoFinances</title>","<title>Themes | DoFinances</title>")
 .replace(/<body\b/,'<body data-studio-themes="true" data-public-route="leaving" data-direct-login="true" data-lp26-default="'+m.sourceCommit+'" data-lp26-version="'+m.version+'"')
 .replace(/<link\b[^>]*rel=["\']preload["\'][^>]*>/gi,"")
 .replace("</head>",'<link rel="stylesheet" href="/assets/themes-lp26.css">\n</head>')
 .replace("</body>",'<script type="module" src="/assets/studio-preview.js"></script><script type="module" src="/assets/studio-topbar.js"></script><script type="module" src="/assets/public-home-menu.js"></script><script type="module" src="/assets/themes-lp26.js"></script>\n</body>');
 writeFileSync(join(dest,"themes.html"),page);
}
