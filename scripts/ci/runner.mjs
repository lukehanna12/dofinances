import {spawn,execFileSync} from "node:child_process";
import {release as osRelease,cpus} from "node:os";
import {createHash} from "node:crypto";
import {performance} from "node:perf_hooks";
import {mkdirSync,writeFileSync,renameSync,readFileSync,existsSync,realpathSync} from "node:fs";
import {join} from "node:path";
import {root} from "./suites.mjs";
import {qualificationKey,reusableEvidence} from "./incremental-evidence.mjs";

export function execute(task){
 return new Promise(resolve=>{
  const child=spawn(task.runner==="bash"?"bash":process.execPath,[task.script],{
   cwd:root,env:{...process.env,...task.env},stdio:["ignore","inherit","pipe"]
  });
  let stderr="",error;
  child.stderr.on("data",bytes=>{
   process.stderr.write(bytes);
   // Only bounded diagnostic text is needed for the startup-only retry policy.
   stderr=(stderr+bytes.toString()).slice(-65536);
  });
  child.on("error",e=>{error=e;console.error(e);});
  child.on("close",(status,signal)=>resolve({status:status??1,signal,error,stderr}));
 });
}

export function classifyFailure(result){
 if(result.status===0)return "pass";
 if(result.error)return "process-launch";
 if(result.signal)return "process-terminated";
 const diagnostic=result.stderr||"";
 const chromeStartup=/^AssertionError \[ERR_ASSERTION\]: (?:Chrome DevTools unavailable|Chromium remote-debugging port unavailable:|Chromium failed to expose DevTools|Chrome DevTools did not become ready|No Chrome DevTools port|Chrome remote debugging port unavailable;|Chromium debugging port unavailable:)/m.test(diagnostic)
   ||/^Error: (?:Chrome exited unexpectedly|Chrome quit:|Chromium exited before starting|Chromium exited before DevTools started|Chrome exited early|Chrome exited before debugging was ready\.|Chrome exited |CI_BROWSER_STARTUP:)/m.test(diagnostic);

 // Do not classify a mixed functional failure as a retryable startup error.
 const observations=[...diagnostic.matchAll(/^CI_OBSERVATION (.+)$/gm)].map(m=>{try{return JSON.parse(m[1]);}catch{return null;}}).filter(Boolean);
 const observation=observations.at(-1);
 if(observation){
  if(observation.kind==="transport")return "browser-transport";
  if(observation.kind==="renderer-failure")return "renderer-failure";
  if(["test-expression","test-observation-error"].includes(observation.kind))return "test-observation-error";
 }
 const functionalAssertion=diagnostic.split("\n").some(line=>/^AssertionError/.test(line)&&!/^AssertionError \[ERR_ASSERTION\]: (?:Chrome DevTools unavailable|Chromium remote-debugging port unavailable:|Chromium failed to expose DevTools|Chrome DevTools did not become ready|No Chrome DevTools port|Chrome remote debugging port unavailable;|Chromium debugging port unavailable:)/.test(line));
 if(functionalAssertion)return "assertion-failure";
 if(chromeStartup)return "chrome-startup";
 if(/^Error: Timeout verifying Detail artwork GPU (?:\/projects\/bootscript|\/project-template|\/themes)\s*$/m.test(diagnostic)||observation?.kind==="condition-timeout"&&/^Detail artwork GPU (?:\/projects\/bootscript|\/project-template|\/themes)$/.test(observation.label))return "gpu-startup";
 if(observation?.kind==="condition-timeout"||/^Error: Timeout verifying /m.test(diagnostic))return "condition-timeout";
 if(/Page script exception:|ReferenceError:|SyntaxError:|TypeError:/.test(diagnostic))return "test-or-runtime-exception";
 return "unclassified-failure";
}
export function shouldRetry(task,result){
 const kind=classifyFailure(result);
 return kind==="chrome-startup"&&["chrome-startup","gpu-startup"].includes(task.retry)
  ||kind==="gpu-startup"&&task.retry==="gpu-startup";
}
function writeReceipt(receipt){
 const dir=process.env.CI_RECEIPTS_DIR;
 if(!dir)return;
 mkdirSync(dir,{recursive:true});
 // Only known suite identifiers and bounded metadata, never process env or
 // arbitrary browser output. Logs remain in the Actions job.
 const key=receipt.id.replace(/[^a-zA-Z0-9_.-]/g,"_");
 const path=join(dir,key+".json"),tmp=path+".tmp";
 writeFileSync(tmp,JSON.stringify(receipt,null,2)+"\n");renameSync(tmp,path);
}

// Environment evidence is diagnostic until a complete dependency closure
// is qualified. A receipt without such a closure is never reusable.
function environmentEvidence(){
 let browser=null,browserDigest=null,fontsDigest=null,cpu=null;
 for(const candidate of ["google-chrome-stable","google-chrome","chromium","chromium-browser"]){
  try{
   const executable=execFileSync("which",[candidate],{encoding:"utf8",timeout:5000}).trim();
   browser=execFileSync(executable,["--version"],{encoding:"utf8",timeout:5000,stdio:["ignore","pipe","ignore"]}).trim();
   const actual=existsSync("/opt/google/chrome/chrome")&&realpathSync(executable).startsWith("/opt/google/chrome/")?"/opt/google/chrome/chrome":realpathSync(executable);
   const h=createHash("sha256");h.update(readFileSync(actual));
   for(const name of ["libEGL.so","libGLESv2.so","libvk_swiftshader.so","resources.pak","chrome_100_percent.pak","chrome_200_percent.pak","icudtl.dat"]){
    const path=join(actual,"..",name);if(existsSync(path))h.update(name).update(readFileSync(path));
   }
   browserDigest=h.digest("hex");break;
  }catch{}
 }
 try{
  const files=[...new Set(execFileSync("fc-list",["-f","%{file}\\n"],{encoding:"utf8",timeout:5000}).trim().split("\n").filter(Boolean))].sort();
  const h=createHash("sha256");
  for(const file of files)h.update(file).update(createHash("sha256").update(readFileSync(file)).digest());
  if(files.length)fontsDigest=h.digest("hex");
 }catch{}
 try{
  const features=readFileSync("/proc/cpuinfo","utf8").split("\n").filter(l=>/^(model name|flags|vendor_id|cpu family|model\s|stepping|microcode)\s*:/.test(l));
  cpu=createHash("sha256").update(JSON.stringify([cpus().length,[...new Set(features)].sort()])).digest("hex");
 }catch{}
 return {node:process.version,platform:process.platform,arch:process.arch,kernel:osRelease(),browser,browserDigest,fontsDigest,cpu,runnerImage:process.env.ImageOS||null,runnerImageVersion:process.env.ImageVersion||null};
}
function networkEvidence(stderr){
 const lines=[...(stderr||"").matchAll(/^CI_NETWORK (.+)$/gm)];
 if(lines.length!==1)return null;
 try{const e=JSON.parse(lines[0][1]);return e.localOnly===true&&e.requests>0&&e.external===0&&e.invalid===0?e:null;}catch{return null;}
}
function taskEvidence(task){
 if(!task.script)return null;
 const digest=createHash("sha256").update(readFileSync(join(root,task.script))).digest("hex");
 return {script:task.script,scriptDigest:digest,stage:task.stage||null,declaredEnvironment:task.env||{},retry:task.retry||null};
}
export async function runTasks(tasks,{run=execute,sleep=ms=>new Promise(r=>setTimeout(r,ms)),log=console.log,warn=console.warn,error=console.error}={}){
 if(!tasks.length)throw Error("Empty CI lane");
 const results=[],environment=process.env.CI_RECEIPTS_DIR?environmentEvidence():null;
 for(const task of tasks){
  let key=null;
  // A missing or unqualified dependency closure always executes fresh.
  if(environment)try{key=qualificationKey(task,{root,environment});}catch(e){warn("CI_EVIDENCE_KEY_UNAVAILABLE "+task.id+" "+e.message.slice(0,300));}
  const provenance={schema:2,runId:process.env.GITHUB_RUN_ID||null,runAttempt:Number(process.env.GITHUB_RUN_ATTEMPT)||null,commit:process.env.GITHUB_SHA||null};
  const retained=process.env.GITHUB_REF==="refs/heads/main"&&task.stage==="local"?reusableEvidence(task,key,process.env.CI_EVIDENCE_ROOT):null;
  if(retained){
   const receipt={...provenance,id:task.id,status:0,attempt:0,seconds:"0.0",kind:"pass",mode:"reused",key,retained,history:[],environment,input:taskEvidence(task)};
   results.push(receipt);writeReceipt(receipt);log("CI_RECEIPT "+JSON.stringify(receipt));continue;
  }
  let result={status:1},attempt=0;
  const start=performance.now(),history=[];
  for(;attempt<task.attempts;){
   attempt++;
   log("::group::"+task.id+" (attempt "+attempt+"/"+task.attempts+")");
   const attemptStart=performance.now();
   try{result=await run(task);}catch(error){result={status:1,error,stderr:""};}
   history.push({attempt,status:result.status,kind:classifyFailure(result),signal:result.signal||null,elapsedMs:Math.round(performance.now()-attemptStart)});
   if(result.signal)error("Process terminated: "+result.signal);
   log("::endgroup::");
   if(result.status===0||!shouldRetry(task,result))break;
   if(attempt<task.attempts){
    warn("::warning::"+task.id+" failed attempt "+attempt+"; retrying only this test in a fresh process");
    await sleep(2000);
   }
  }
  const seconds=((performance.now()-start)/1000).toFixed(1);
  const receipt={...provenance,id:task.id,status:result.status,attempt,seconds,kind:classifyFailure(result),mode:"fresh",key,history,network:networkEvidence(result.stderr),node:process.version,platform:process.platform,arch:process.arch,environment,input:environment?taskEvidence(task):null};
  results.push(receipt);writeReceipt(receipt);
  log("CI_RECEIPT "+JSON.stringify(receipt));
  if(result.status!==0)error("::error::"+task.id+" failed after "+attempt+" attempts");
 }
 return results;
}
