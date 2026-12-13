import {appendFileSync} from "node:fs";
import {suites,schedule,liveLanes,tasksFor} from "./suites.mjs";
import {runTasks} from "./runner.mjs";
const [stage,arg]=process.argv.slice(2);
if(stage==="plan"){
 console.log(JSON.stringify({local:tasksFor("local"),built:tasksFor("built"),builtStudio:tasksFor("built-studio"),http:tasksFor("http"),live:schedule(suites.filter(t=>t.stage==="live"),liveLanes)},null,2));
 process.exit(0);
}
const results=await runTasks(tasksFor(stage,arg===undefined?undefined:Number(arg)));
const table=["| Test | Result | Attempts | Seconds |","| --- | --- | ---: | ---: |",...results.map(r=>"| "+r.id+" | "+(r.status===0?(r.mode==="reused"?"REUSED (two clean runs)":"Passed"):"FAILED")+" | "+r.attempt+" | "+r.seconds+" |")].join("\n");
console.log(table);
if(process.env.GITHUB_STEP_SUMMARY)appendFileSync(process.env.GITHUB_STEP_SUMMARY,"### "+stage+(arg===undefined?"":" lane "+arg)+"\n\n"+table+"\n");
if(results.some(r=>r.status!==0))process.exitCode=1;
