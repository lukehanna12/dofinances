// Studio Themes only. Read qualified release artifacts, never a branch head.
const repo="https://api.github.com/repos/lukehanna12/liquid-plexiglass-26";
const sha=/^[a-f0-9]{40}$/;
export const browserFile=/^[A-Za-z0-9_-]+\.(?:mjs|wgsl)$/;
const maxZip=8*1024*1024;
const utf=new TextDecoder("utf-8",{fatal:true});
const hash=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),b=>b.toString(16).padStart(2,"0")).join("");
const json=bytes=>JSON.parse(utf.decode(bytes));
function requireThat(ok,message){if(!ok)throw Error(message);}
async function bounded(response,max=maxZip){
 requireThat(response.ok,"Artifact download failed ("+response.status+")");
 const n=Number(response.headers.get("content-length")||0);
 requireThat(n<=max,"Artifact exceeds size limit");
 const reader=response.body.getReader(),parts=[];let total=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;total+=value.length;requireThat(total<=max,"Artifact exceeds size limit");parts.push(value);}}
 finally{await reader.cancel().catch(()=>{});}
 const result=new Uint8Array(total);let pos=0;for(const p of parts){result.set(p,pos);pos+=p.length;}return result;
}
export function zipEntries(bytes){
 const d=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),u16=p=>d.getUint16(p,true),u32=p=>d.getUint32(p,true);
 let end=-1;for(let p=bytes.length-22;p>=Math.max(0,bytes.length-65557);p--)if(u32(p)===0x06054b50&&p+22+u16(p+20)===bytes.length){end=p;break;}
 requireThat(end>=0,"Invalid ZIP end");
 requireThat(u16(end+4)===0&&u16(end+6)===0&&u16(end+8)===u16(end+10),"Multi-disk ZIP unsupported");
 const count=u16(end+10),start=u32(end+16),size=u32(end+12);
 requireThat(count<=100&&start+size===end,"Invalid ZIP directory");
 const entries=new Map();let p=start;
 for(let i=0;i<count;i++){
  requireThat(p+46<=end&&u32(p)===0x02014b50,"Invalid ZIP directory entry");
  const flags=u16(p+8),method=u16(p+10),compressed=u32(p+20),length=u32(p+24),nl=u16(p+28),ex=u16(p+30),co=u16(p+32),local=u32(p+42);
  requireThat(!(flags&1)&&[0,8].includes(method)&&p+46+nl+ex+co<=end&&local+30<=start,"Unsupported ZIP entry");
  const name=utf.decode(bytes.subarray(p+46,p+46+nl));
  requireThat(!name.startsWith("/")&&!name.includes("\\")&&!name.split("/").includes("..")&&!entries.has(name),"Unsafe ZIP entry");
  requireThat(u32(local)===0x04034b50&&u16(local+8)===method&&!(u16(local+6)&1),"Invalid ZIP local header");
  const offset=local+30+u16(local+26)+u16(local+28);
  requireThat(offset+compressed<=start,"Invalid ZIP entry extent");
  entries.set(name,{method,length,data:bytes.subarray(offset,offset+compressed)});
  p+=46+nl+ex+co;
 }
 requireThat(p===end,"Invalid ZIP directory size");return entries;
}
async function entry(entries,name,limit=2*1024*1024){
 const e=entries.get(name);requireThat(e&&e.length<=limit,"Missing or oversized "+name);
 const result=e.method===0?e.data:await bounded(new Response(new Blob([e.data]).stream().pipeThrough(new DecompressionStream("deflate-raw"))),limit);
 requireThat(result.length===e.length,"Invalid ZIP uncompressed size");return result;
}
export async function verifyRelease(distribution,qualification,run){
 const entries=zipEntries(distribution),receipt=json(await entry(zipEntries(qualification),"private-release.json",65536));
 const manifestBytes=await entry(entries,"manifest.json",65536),manifest=json(manifestBytes);
 requireThat(sha.test(run.head_sha)&&manifest.sourceCommit===run.head_sha&&receipt.sourceCommit===run.head_sha&&receipt.workflowRun===String(run.id),"Release identity mismatch");
 requireThat(manifest.private===true&&receipt.private===true&&receipt.version===manifest.version&&receipt.verification==="source-bound private artifact integrity passed"&&receipt.artifactManifestSHA256===await hash(manifestBytes)&&Array.isArray(manifest.files)&&receipt.verifiedArtifactFiles===manifest.files.length,"Release qualification mismatch");
 for(const gate of ["resolution-independence","evidence-consistent-fidelity","public-interface","source-provenance","parity-production","general-maintenance"])requireThat(receipt.gateScope?.includes(gate),"Missing qualification gate");
 const files=new Map();
 for(const f of manifest.files){
  if(!f.path?.startsWith("browser/"))continue;
  const name=f.path.slice(8);if(!browserFile.test(name))continue;
  requireThat(!files.has(name),"Duplicate browser file");
  const bytes=await entry(entries,f.path);
  requireThat(bytes.length===f.bytes&&await hash(bytes)===f.sha256,"Browser artifact integrity mismatch: "+name);
  files.set(name,bytes);
 }
 requireThat(files.has("index.mjs")&&files.has("canvas.wgsl")&&files.size<=40,"Incomplete browser distribution");
 return {metadata:{sourceCommit:run.head_sha,version:manifest.version,runId:String(run.id),files:[...files.keys()]},files};
}
export async function updateThemesLibrary(token,kv,fetcher=fetch){
 const headers={Authorization:"Bearer "+token,Accept:"application/vnd.github+json","X-GitHub-Api-Version":"2022-11-28","User-Agent":"DoFinances-Studio-Themes"};
 async function api(path){const r=await fetcher(repo+path,{headers,redirect:"error"});if(r.status===401||r.status===403||r.status===404)throw Error("GitHub connection needs Actions: read for liquid-plexiglass-26.");return json(await bounded(r,2*1024*1024));}
 const {workflow_runs:runs}=await api("/actions/workflows/quality.yml/runs?branch=main&status=success&per_page=15");
 requireThat(Array.isArray(runs),"Invalid GitHub run response");
 for(const run of runs){
  if(run.conclusion!=="success"||run.status!=="completed"||run.head_branch!=="main"||!sha.test(run.head_sha))continue;
  const old=await kv.get("release:"+run.head_sha+":ready","json");
  if(old&&old.runId===String(run.id))return old;
  const artifact=async name=>{
   const {artifacts}=await api("/actions/runs/"+run.id+"/artifacts?name="+name);
   return artifacts?.find(a=>a.name===name&&!a.expired&&a.size_in_bytes<=maxZip);
  };
  const [dist,qual]=await Promise.all([artifact("private-distribution"),artifact("private-release-qualification")]);
  if(!dist||!qual)continue;
  async function download(a){
   const r=await fetcher(repo+"/actions/artifacts/"+a.id+"/zip",{headers,redirect:"manual"});
   if(r.status===302||r.status===303){
    const url=new URL(r.headers.get("location"));
    requireThat(url.protocol==="https:"&&!url.username&&!url.password&&(url.hostname.endsWith(".blob.core.windows.net")||url.hostname.endsWith(".actions.githubusercontent.com")||url.hostname==="results-receiver.actions.githubusercontent.com"),"Unexpected artifact redirect");
    return bounded(await fetcher(url,{redirect:"error"}));
   }
   return bounded(r);
  }
  const [d,q]=await Promise.all([download(dist),download(qual)]);
  const {metadata,files}=await verifyRelease(d,q,run);
  await Promise.all([...files].map(([name,bytes])=>kv.put("release:"+run.head_sha+":"+name,bytes)));
  await kv.put("release:"+run.head_sha+":ready",JSON.stringify(metadata));
  return metadata;
 }
 throw Error("No retained qualified private release is available.");
}
