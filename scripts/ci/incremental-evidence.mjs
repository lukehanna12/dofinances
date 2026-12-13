// Incremental qualification is allowed only for fixtures with an explicit
// closed dependency scope. Unclassified tasks and all live probes run fresh.
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
import {readFileSync,lstatSync,existsSync,readdirSync} from "node:fs";
import {join} from "node:path";
import {artifactInventory} from "./release-evidence.mjs";
const hash=value=>createHash("sha256").update(value).digest("hex");
const sorted=values=>[...new Set(values)].sort();
const common=["scripts/ci/","package.json","package-lock.json",".github/workflows/site.yml"];
const scopes={
 "dashboard-home-centering":["sites/_apex/app/assets/dashboard-home.css"],
 "sidebar-olive-health":["sites/_apex/app/assets/","sites/_apex/assets/"],
 "readme-markdown":["sites/_apex/app/","sites/_apex/assets/"],
 "canvas-color-picker":["studio/previews/"]
};
// Changes to a reviewed harness invalidate its closure until it is audited
// again; changing the test cannot silently add undeclared dependencies.
const audited={
 "dashboard-home-centering":"4551c6f81e03523d8c66668a098946c6a2c4ca9a",
 "sidebar-olive-health":"3b41ab40ae8540b5ee2e05346244422d9b356a4c",
 "readme-markdown":"8aa1a8da8ae9072dbede0b94f527b962d9c49ece",
 "canvas-color-picker":"dafe47bdba9f048d167d554aedd74e1e4b9d8d7a"
};
const isMatch=(path,prefix)=>prefix.endsWith("/")?path.startsWith(prefix):path===prefix;
const hex=/^[a-f0-9]{64}$/;
export function fixtureScope(task){
 if(task.stage!=="local"||!Object.hasOwn(scopes,task.id))return null;
 return sorted([...common,task.script,...scopes[task.id]]);
}
export function sourceFingerprint(root,scope){
 const tracked=execFileSync("git",["ls-files","-z"],{cwd:root,encoding:"utf8",maxBuffer:16*1024*1024}).split("\0").filter(Boolean);
 const entries=[];
 for(const path of sorted(tracked.filter(p=>scope.some(prefix=>isMatch(p,prefix))))){
  const abs=join(root,path),st=lstatSync(abs);
  if(!st.isFile())throw Error("Non-regular dependency "+path);
  entries.push([path,hash(readFileSync(abs))]);
 }
 for(const prefix of scope){
  if(prefix==="package-lock.json"&&!tracked.includes(prefix))continue;
  if(!entries.some(([path])=>isMatch(path,prefix)))throw Error("Empty dependency scope "+prefix);
 }
 return hash(JSON.stringify(entries));
}
export function qualifiedEnvironment(environment){
 return environment&&environment.node&&environment.platform==="linux"&&environment.arch==="x64"&&environment.browser&&environment.runnerImage&&environment.runnerImageVersion&&environment.kernel&&environment.cpu&&environment.fontsDigest&&environment.browserDigest;
}
export function qualificationKey(task,{root,environment,artifactRoot,exactTemplate=false}){
 if(!qualifiedEnvironment(environment))return null;
 let inputs;
 const scope=fixtureScope(task);
 if(scope){
  const blob=execFileSync("git",["hash-object",task.script],{cwd:root,encoding:"utf8"}).trim();
  if(blob!==audited[task.id])return null;
  inputs={kind:"closed-fixture-v1",source:sourceFingerprint(root,scope)};
 }
 else if(exactTemplate&&["template-header","template-header-cpu"].includes(task.id)){
  const digest=artifactInventory(artifactRoot).digest;
  inputs={kind:"exact-studio-v1",artifact:digest,source:sourceFingerprint(root,[...common,task.script])};
 }else return null;
 return hash(JSON.stringify({schema:1,id:task.id,stage:task.stage,env:task.env||{},retry:task.retry||null,inputs,environment}));
}
function readJSON(path){try{return JSON.parse(readFileSync(path,"utf8"));}catch{return null;}}
function validFresh(receipt,key,task,run){
 return receipt?.schema===2&&receipt.id===task.id&&receipt.key===key&&receipt.status===0&&receipt.mode==="fresh"&&receipt.attempt===1&&receipt.history?.length===1&&receipt.history[0].kind==="pass"&&receipt.history[0].status===0&&receipt.network?.localOnly===true&&receipt.network.requests>0&&receipt.runId===run.runId&&receipt.commit===run.commit&&receipt.runAttempt===run.runAttempt;
}
export function reusableEvidence(task,key,evidenceRoot){
 if(!key||!hex.test(key)||!evidenceRoot||!existsSync(evidenceRoot))return null;
 const candidates=[];
 for(const dir of readdirSync(evidenceRoot,{withFileTypes:true}).filter(d=>d.isDirectory())){
  const base=join(evidenceRoot,dir.name),run=readJSON(join(base,"trusted-run.json"));
  if(!run||String(run.runId)!==dir.name||run.ref!=="refs/heads/main"||run.conclusion!=="success"||!/^\d+$/.test(String(run.runId)))continue;
  // Artifacts are downloaded under the authenticated workflow-run identity.
  // No inherited or retry-recovered receipts count as fresh evidence.
  for(const item of readdirSync(base,{withFileTypes:true}).filter(d=>d.isDirectory()&&d.name.startsWith("ci-receipts-"))){
   const receipt=readJSON(join(base,item.name,task.id+".json"));
   if(validFresh(receipt,key,task,run))candidates.push({runId:run.runId,runAttempt:run.runAttempt,commit:run.commit});
  }
 }
 const unique=[...new Map(candidates.map(r=>[String(r.runId),r])).values()];
 // Require independently successful workflows, not two attempts of one job.
 return unique.length>=2?unique.slice(0,2):null;
}
