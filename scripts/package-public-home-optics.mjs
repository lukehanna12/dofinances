// One optical asset pipeline for the public landing page and Studio.
// Hash the worker dependency before hashing its importing module so a
// browser can never pair a cached legacy emitter with the new renderer.
import {mkdirSync,readFileSync,writeFileSync,readdirSync} from "node:fs";
import {join,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {createHash} from "node:crypto";
const version=path=>createHash("sha256").update(readFileSync(path)).digest("hex").slice(0,16);
function once(value,from,to){
  if(value.split(from).length!==2)throw Error("Public optical asset source changed: "+from);
  return value.replace(from,to);
}
export function prepareLandingOptics(assets){
  const filaments=join(assets,"project-filaments");mkdirSync(filaments,{recursive:true});
  for(const filename of readdirSync(join(assets,"project-icons")).filter(f=>f.endsWith(".svg"))){
    const original=readFileSync(join(assets,"project-icons",filename),"utf8");
    const filament=once(original,'stroke-width="2"','stroke-width="0.62"');
    writeFileSync(join(filaments,filename),once(filament,'stroke="currentColor"','stroke="white"'));
  }
  const surface=join(assets,"public-home-glow-surface.js"),glow=join(assets,"public-home-icon-glow.js");
  const source=readFileSync(glow,"utf8").replace(/"\.\/public-home-glow-surface\.js(?:\?v=[a-f0-9]{16})?"/g,'"./public-home-glow-surface.js?v='+version(surface)+'"');
  writeFileSync(glow,source);
  return {scriptVersion:version(glow),cssVersion:version(join(assets,"public-home-icon-glow.css"))};
}
export function versionLandingOptics(html,versions,enabled=true){
  const script=/<script type="module" src="\/assets\/public-home-icon-glow\.js(?:\?v=[a-f0-9]{16})?"><\/script>/g;
  const css=/href="\/assets\/public-home-icon-glow\.css(?:\?v=[a-f0-9]{16})?"/g;
  if([...html.matchAll(script)].length!==1||[...html.matchAll(css)].length!==1)throw Error("Public optical shell contract changed");
  return html.replace(script,enabled?'<script type="module" src="/assets/public-home-icon-glow.js?v='+versions.scriptVersion+'"></script>':"")
    .replace(css,'href="/assets/public-home-icon-glow.css?v='+versions.cssVersion+'"');
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const root=resolve(process.argv[2]||"sites/_apex"),path=join(root,"index.html");
  writeFileSync(path,versionLandingOptics(readFileSync(path,"utf8"),prepareLandingOptics(join(root,"assets"))));
}
