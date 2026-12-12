// Serve both immutable packaged apex artifacts from the same runner.
// Captured first-party artwork is shared byte-for-byte; no live CDN timing
// enters the controlled comparison. This server is loopback-only.
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFileSync,existsSync,statSync,writeFileSync,mkdirSync,readdirSync,realpathSync} from "node:fs";
import {resolve,join,extname} from "node:path";
import {createHash} from "node:crypto";
import {PROJECT_SHOWCASE,publicProjectArtworkSource,projectFromPublicLocation} from "../sites/_apex/assets/public-projects-catalog.js";
const mime={".html":"text/html; charset=utf-8",".js":"text/javascript",".mjs":"text/javascript",".css":"text/css",".wgsl":"text/plain",".json":"application/json",".woff2":"font/woff2",".avif":"image/avif",".webp":"image/webp",".svg":"image/svg+xml",".jpg":"image/jpeg",".png":"image/png",".wasm":"application/wasm"};
const hash=b=>createHash("sha256").update(b).digest("hex");
export async function captureArtwork(output){
 mkdirSync(output,{recursive:true});const index={};
 for(const [i,p] of PROJECT_SHOWCASE.entries()){
  const path=publicProjectArtworkSource(p,i);
  if(path.startsWith("/assets/"))continue;
  assert.ok(/^\/(?:project-artwork|wallpapers)\/[a-zA-Z0-9._-]+$/.test(path));
  const res=await fetch("https://dofinances.com"+path,{signal:AbortSignal.timeout(60000)});
  assert.ok(res.ok,path+" "+res.status);
  const type=res.headers.get("content-type");assert.match(type||"",/^image\//);
  const bytes=Buffer.from(await res.arrayBuffer());assert.ok(bytes.length>0&&bytes.length<=16*1024*1024);
  const sha=hash(bytes);writeFileSync(join(output,sha),bytes);index[path]={sha,type,bytes:bytes.length};
 }
 writeFileSync(join(output,"manifest.json"),JSON.stringify(index,null,2)+"\n");return index;
}
// Exact path+content tree digest. This includes the real HTML, shader,
 // scripts and assets served in each paired run, not just a package tag.
export function treeDigest(root){
 const rows=[];
 const visit=(dir,prefix="")=>{
  for(const name of readdirSync(dir).sort()){
   const file=join(dir,name),relative=prefix+name;
   if(statSync(file).isDirectory())visit(file,relative+"/");
   else rows.push([relative,hash(readFileSync(file))]);
  }
 };
 visit(root);return hash(JSON.stringify(rows));
}
export const EXPECTED_BASELINE_SHA256="060785f2da16c1571473727f8cb6ccfdc69f6eb703931159faa603fc51e508dd";
export function assertApexPair(root){
 const baseline=realpathSync(join(root,"baseline")),candidate=realpathSync(join(root,"candidate"));
 assert.notEqual(baseline,candidate,"Baseline and candidate alias the same artifact");
 assert.ok(!candidate.startsWith(baseline+"/")&&!baseline.startsWith(candidate+"/"),"Artifact roots must be disjoint");
 const expected=process.platform==="darwin"?EXPECTED_BASELINE_SHA256:readFileSync(join(root,"baseline.sha256"),"utf8").trim();
 assert.match(expected,/^[a-f0-9]{64}$/,"Missing immutable baseline digest");
 assert.equal(treeDigest(baseline),expected,"Immutable baseline artifact changed");
 return {baseline,candidate};
}
export async function serveApex(root,artwork){
 root=resolve(root);artwork=resolve(artwork);
 const images=JSON.parse(readFileSync(join(artwork,"manifest.json"),"utf8"));
 for(const v of Object.values(images)){const bytes=readFileSync(join(artwork,v.sha));assert.equal(hash(bytes),v.sha);}
 const server=createServer((req,res)=>{
  try{
   const path=new URL(req.url,"http://127.0.0.1").pathname;
   if(images[path]){const e=images[path];res.writeHead(200,{"Content-Type":e.type,"Cache-Control":"public,max-age=86400"});res.end(readFileSync(join(artwork,e.sha)));return;}
   if(req.method!=="GET"&&req.method!=="HEAD"){res.writeHead(405);res.end();return;}
   const route=path==="/"?"index.html":path==="/login"||path==="/login/"?"login/index.html":path==="/projects"||path==="/projects/"||projectFromPublicLocation(path)?"projects/index.html":path==="/verify"?"verify/index.html":path==="/reset"?"reset/index.html":"."+path;
   const file=resolve(root,route);
   if(!file.startsWith(root+"/")||!existsSync(file)||!statSync(file).isFile()){res.writeHead(path==="/favicon.ico"?204:404);res.end();return;}
   const content=readFileSync(file),type=mime[extname(file)]||"application/octet-stream";
   res.writeHead(200,{"Content-Type":type,"Cache-Control":extname(file)===".html"?"no-store":"no-cache","ETag":'"'+hash(content)+'"'});
   if(req.method==="HEAD")res.end();else res.end(content);
  }catch(error){res.writeHead(500);res.end("Local artifact fixture failed");}
 });
 await new Promise((ok,fail)=>{server.once("error",fail);server.listen(0,"127.0.0.1",ok);});
 return {origin:"http://127.0.0.1:"+server.address().port,artifactSHA256:treeDigest(root),artworkSHA256:treeDigest(artwork),close:()=>new Promise(r=>server.close(r))};
}
if(process.argv[1]?.endsWith("apex-performance-fixture.mjs"))console.log(JSON.stringify(await captureArtwork(process.argv[2])));
