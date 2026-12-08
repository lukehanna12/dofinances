import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {verifyRelease,updateThemesLibrary,zipEntries} from "../edge/themes-library-release.mjs";
import {handleRequest} from "../edge/router.mjs";
import {onRequest} from "../functions/themes-library/[[path]].js";
const dir=new URL("../studio/themes-release/",import.meta.url);
const read=name=>readFileSync(new URL(name,dir));
const manifest=JSON.parse(read("manifest.json")),receipt=JSON.parse(read("private-release.json"));
const run={head_sha:manifest.sourceCommit,id:Number(receipt.workflowRun),head_branch:"main",status:"completed",conclusion:"success"};
// Minimal stored ZIP fixture; the real artifact's independent SHA-256 manifest
// and qualification are unchanged. No network calls or credentials in tests.
function zip(files){
 const local=[],central=[];let offset=0,dirSize=0;
 for(const [name,bytes] of files){
  const n=Buffer.from(name),data=Buffer.from(bytes),l=Buffer.alloc(30),c=Buffer.alloc(46);
  l.writeUInt32LE(0x04034b50);l.writeUInt16LE(20,4);l.writeUInt32LE(data.length,18);l.writeUInt32LE(data.length,22);l.writeUInt16LE(n.length,26);
  c.writeUInt32LE(0x02014b50);c.writeUInt16LE(20,4);c.writeUInt16LE(20,6);c.writeUInt32LE(data.length,20);c.writeUInt32LE(data.length,24);c.writeUInt16LE(n.length,28);c.writeUInt32LE(offset,42);
  local.push(l,n,data);central.push(c,n);offset+=l.length+n.length+data.length;dirSize+=c.length+n.length;
 }
 const end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50);end.writeUInt16LE(files.length,8);end.writeUInt16LE(files.length,10);end.writeUInt32LE(dirSize,12);end.writeUInt32LE(offset,16);
 return Buffer.concat([...local,...central,end]);
}
const browserFiles=manifest.files.filter(f=>/^browser\/[A-Za-z0-9_-]+\.(mjs|wgsl)$/.test(f.path)).map(f=>[f.path,read(f.path)]);
const dist=zip([["manifest.json",read("manifest.json")],...browserFiles]);
const qual=zip([["private-release.json",read("private-release.json")]]);
test("exact qualified browser files verified; wrong commit or corrupted files rejected",async()=>{
 const result=await verifyRelease(dist,qual,run);
 assert.equal(result.metadata.sourceCommit,manifest.sourceCommit);assert.equal(result.files.size,browserFiles.length);
 await assert.rejects(verifyRelease(dist,qual,{...run,head_sha:"a".repeat(40)}),/identity mismatch/);
 const tampered=browserFiles.map(([p,b])=>[p,Buffer.from(b)]);tampered[0][1][0]^=1;
 await assert.rejects(verifyRelease(zip([["manifest.json",read("manifest.json")],...tampered]),qual,run),/integrity mismatch/);
 assert.throws(()=>zipEntries(zip([["../bad",Buffer.from("bad")]])),/Unsafe ZIP entry/);
});
test("release retrieval uses successful run, validates before publishing marker, reuses installed release",async()=>{
 const data=new Map(),writes=[],calls=[];
 const kv={async get(k,t){const v=data.get(k);return t==="json"&&v?JSON.parse(v):v??null;},async put(k,v){writes.push(k);data.set(k,v);}};
 const fetcher=async (url,options)=>{
  const u=new URL(url);calls.push(u.pathname+u.search);
  assert.equal(options.headers.Authorization,"Bearer test-token");
  if(u.pathname.endsWith("/quality.yml/runs"))return Response.json({workflow_runs:[run]});
  if(u.pathname.endsWith("/artifacts")){const name=u.searchParams.get("name");return Response.json({artifacts:[{id:name==="private-distribution"?1:2,name,expired:false,size_in_bytes:5000}]});}
  if(u.pathname.endsWith("/1/zip"))return new Response(dist);
  if(u.pathname.endsWith("/2/zip"))return new Response(qual);
  throw Error("Unexpected URL");
 };
 const m=await updateThemesLibrary("test-token",kv,fetcher);
 assert.equal(m.sourceCommit,run.head_sha);assert.equal(writes.length,browserFiles.length+1);
 assert.equal(writes.at(-1),"release:"+run.head_sha+":ready");
 const count=calls.length;await updateThemesLibrary("test-token",kv,fetcher);assert.equal(calls.length,count+1);
 assert.equal(writes.length,browserFiles.length+1);
 const r=await onRequest({request:new Request("https://stu.dofinances.com/themes-library/"+run.head_sha+"/index.mjs"),env:{THEMES_LP26:{get:async k=>data.get(k)}},params:{path:[run.head_sha,"index.mjs"]}});
 assert.equal(r.status,200);assert.match(r.headers.get("Cache-Control"),/immutable/);
});
test("update route restricted to Studio origin, POST and authenticated owner",async()=>{
 const url="https://dofinances.com/api/studio/themes-library/update";
 const request=(method,origin)=>new Request(url,{method,headers:{Origin:origin}});
 assert.equal((await handleRequest(request("POST","https://unrelated.example"))).status,403);
 const preflight=await handleRequest(request("OPTIONS","https://stu.dofinances.com"));
 assert.equal(preflight.status,204);assert.equal(preflight.headers.get("Access-Control-Allow-Origin"),"https://stu.dofinances.com");
 assert.equal((await handleRequest(request("GET","https://stu.dofinances.com"))).status,405);
 assert.equal((await handleRequest(request("POST","https://stu.dofinances.com"))).status,401);
});
