// Only successful main-branch workflow runs supply retained evidence.
import {execFileSync} from "node:child_process";
import {mkdirSync,writeFileSync,rmSync} from "node:fs";
import {join,resolve} from "node:path";
const [destination,shard]=process.argv.slice(2);
if(!destination||!/^local-[0-2]$/.test(shard||""))throw Error("Unknown evidence shard");
const root=resolve(destination);
mkdirSync(root,{recursive:true});
const repository=process.env.GITHUB_REPOSITORY;
if(!repository||!process.env.GH_TOKEN)throw Error("GitHub evidence connection unavailable");
function gh(args){return execFileSync("gh",args,{encoding:"utf8",timeout:25000,maxBuffer:4*1024*1024,stdio:["ignore","pipe","pipe"]});}
try{
 const runs=JSON.parse(gh(["api","repos/"+repository+"/actions/workflows/site.yml/runs?branch=main&status=success&per_page=8"])).workflow_runs;
 if(!Array.isArray(runs))throw Error("No workflow-run inventory");
 for(const run of runs){
  if(run.conclusion!=="success"||run.head_branch!=="main"||!["push","workflow_dispatch"].includes(run.event)||String(run.id)===process.env.GITHUB_RUN_ID||run.head_repository?.full_name!==repository)continue;
  if(!Number.isSafeInteger(run.id)||!Number.isInteger(run.run_attempt)||!(/^[a-f0-9]{40}$/.test(run.head_sha)))continue;
  const dest=join(root,String(run.id)),name="ci-receipts-"+shard+"-attempt-"+run.run_attempt;
  try{
   mkdirSync(dest,{recursive:true});
   gh(["run","download",String(run.id),"--repo",repository,"--name",name,"--dir",join(dest,name)]);
   writeFileSync(join(dest,"trusted-run.json"),JSON.stringify({runId:String(run.id),runAttempt:run.run_attempt,commit:run.head_sha,ref:"refs/heads/main",conclusion:"success"}));
  }catch{rmSync(dest,{recursive:true,force:true});}
 }
}catch(error){
 // Missing historical evidence is not a test failure. It forces fresh tests.
 console.log("CI_EVIDENCE_UNAVAILABLE: "+error.message.slice(0,400));
}
