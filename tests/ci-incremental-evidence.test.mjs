import test from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,rmSync,mkdirSync,writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {execFileSync} from "node:child_process";
import {fixtureScope,sourceFingerprint,qualificationKey,reusableEvidence} from "../scripts/ci/incremental-evidence.mjs";
import {localSuites,liveSuites,root} from "../scripts/ci/suites.mjs";
import {observeFixtureNetwork} from "../scripts/ci/fixture-network.mjs";

function temp(t){const dir=mkdtempSync(join(tmpdir(),"ci-incremental-"));t.after(()=>rmSync(dir,{recursive:true,force:true}));return dir;}
test("dependency fingerprints exclude unrelated edits and admit changed or added scoped files",t=>{
 const dir=temp(t);execFileSync("git",["init","-q"],{cwd:dir});
 mkdirSync(join(dir,"fixture"));mkdirSync(join(dir,"other"));
 writeFileSync(join(dir,"fixture","style.css"),"a");writeFileSync(join(dir,"other","page.css"),"b");
 execFileSync("git",["add","."],{cwd:dir});
 const key=sourceFingerprint(dir,["fixture/"]);
 writeFileSync(join(dir,"other","page.css"),"new");assert.equal(sourceFingerprint(dir,["fixture/"]),key);
 writeFileSync(join(dir,"fixture","style.css"),"new");assert.notEqual(sourceFingerprint(dir,["fixture/"]),key);
 writeFileSync(join(dir,"fixture","style.css"),"a");assert.equal(sourceFingerprint(dir,["fixture/"]),key);
 writeFileSync(join(dir,"fixture","extra.css"),"extra");execFileSync("git",["add","fixture/extra.css"],{cwd:dir});assert.notEqual(sourceFingerprint(dir,["fixture/"]),key);
 assert.throws(()=>sourceFingerprint(dir,["missing/"]),/Empty dependency scope/);
});
test("only explicitly audited closed fixtures receive reusable keys; all live checks remain fresh",()=>{
 const env={node:"v22.23.5",platform:"linux",arch:"x64",browser:"Chrome",runnerImage:"ubuntu24",runnerImageVersion:"pinned",kernel:"kernel",cpu:"cpu",fontsDigest:"fonts",browserDigest:"browser"};
 const ids=["dashboard-home-centering","sidebar-olive-health","readme-markdown","canvas-color-picker"];
 for(const id of ids){
  const task=localSuites.find(t=>t.id===id);
  assert.ok(fixtureScope(task));
  const key=qualificationKey(task,{root,environment:env});assert.match(key,/^[a-f0-9]{64}$/);
  assert.equal(qualificationKey(task,{root,environment:{...env,browserDigest:null}}),null);
  assert.notEqual(qualificationKey(task,{root,environment:{...env,browser:"different"}}),key);
 }
 for(const task of [...liveSuites,...localSuites.filter(t=>!ids.includes(t.id))])assert.equal(qualificationKey(task,{root,environment:env}),null,task.id);
});
test("two independent fresh successful main runs are mandatory; retries, missing network proof, and inherited evidence are rejected",t=>{
 const dir=temp(t),task={id:"dashboard-home-centering"},key="a".repeat(64);
 const put=(id,overrides={},runOverrides={})=>{
  const base=join(dir,id),artifact=join(base,"ci-receipts-local-0-attempt-1");mkdirSync(artifact,{recursive:true});
  const run={runId:id,runAttempt:1,commit:"b".repeat(40),ref:"refs/heads/main",conclusion:"success",...runOverrides};
  writeFileSync(join(base,"trusted-run.json"),JSON.stringify(run));
  writeFileSync(join(artifact,task.id+".json"),JSON.stringify({schema:2,id:task.id,key,status:0,mode:"fresh",attempt:1,history:[{kind:"pass",status:0}],network:{localOnly:true,requests:3,external:0,invalid:0},runId:id,commit:run.commit,runAttempt:1,...overrides}));
 };
 put("1");assert.equal(reusableEvidence(task,key,dir),null);
 put("2",{mode:"reused"});put("3",{attempt:2});put("4",{network:null});put("5",{key:"c".repeat(64)});put("6",{},{ref:"refs/pull/1/merge"});put("7",{},{conclusion:"failure"});
 assert.equal(reusableEvidence(task,key,dir),null);
 put("8");assert.deepEqual(reusableEvidence(task,key,dir).map(r=>r.runId),["1","8"]);
 assert.equal(reusableEvidence(task,"d".repeat(64),dir),null);
});
test("fixture network observer records positive local traffic and rejects external traffic",async()=>{
 const socket=new EventTarget(),origin="http://127.0.0.1:1234";
 const command=async method=>assert.equal(method,"Network.enable");
 const emit=url=>socket.dispatchEvent(new MessageEvent("message",{data:JSON.stringify({method:"Network.requestWillBeSent",params:{request:{url}}})}));
 let end=await observeFixtureNetwork(socket,command,origin);
 emit(origin+"/");emit("data:image/png;base64,AA==");assert.deepEqual(end(),{localOnly:true,requests:2,external:0,invalid:0});
 end=await observeFixtureNetwork(socket,command,origin);emit("https://example.com/");assert.equal(end().localOnly,false);
});
