import {spawn} from "node:child_process";
import {performance} from "node:perf_hooks";
import {root} from "./suites.mjs";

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

export function shouldRetry(task,result){
 if(result.status===0)return false;
 if(task.retry==="gpu-startup"){
  // Do not turn an optical or geometry assertion failure into a pass.
  // Only an uncompleted real GPU initialization or Chrome startup may retry.
  return !/AssertionError/.test(result.stderr)&&/Error: (?:Timeout verifying Detail artwork GPU (?:\/projects\/bootscript|\/project-template|\/themes)\s*$|Chrome DevTools unavailable|Chrome exited unexpectedly)/m.test(result.stderr);
 }
 return true; // preserve the historically authorized retry policy
}

export async function runTasks(tasks,{run=execute,sleep=ms=>new Promise(r=>setTimeout(r,ms)),log=console.log,warn=console.warn,error=console.error}={}){
 if(!tasks.length)throw Error("Empty CI lane");
 const results=[];
 for(const task of tasks){
  let result={status:1},attempt=0;
  const start=performance.now();
  for(;attempt<task.attempts;){
   attempt++;
   log("::group::"+task.id+" (attempt "+attempt+"/"+task.attempts+")");
   result=await run(task);
   if(result.signal)error("Process terminated: "+result.signal);
   log("::endgroup::");
   if(result.status===0||!shouldRetry(task,result))break;
   if(attempt<task.attempts){
    warn("::warning::"+task.id+" failed attempt "+attempt+"; retrying only this test in a fresh process");
    await sleep(2000);
   }
  }
  const seconds=((performance.now()-start)/1000).toFixed(1);
  results.push({id:task.id,status:result.status,attempt,seconds});
  if(result.status!==0)error("::error::"+task.id+" failed after "+attempt+" attempts");
 }
 return results;
}
