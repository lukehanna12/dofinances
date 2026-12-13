import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync,readdirSync,existsSync} from "node:fs";
import {suites,localSuites,httpSuites,liveSuites,liveLanes,localLanes,schedule,tasksFor,root} from "../scripts/ci/suites.mjs";
import {detailCases} from "../scripts/ci/detail-cases.mjs";
import {runTasks,shouldRetry} from "../scripts/ci/runner.mjs";

const workflow=readFileSync(new URL("../.github/workflows/site.yml",import.meta.url),"utf8");
const script=readFileSync(new URL("../scripts/verify-live-studio-previews.mjs",import.meta.url),"utf8");
test("all original CI fixtures and live checks remain mandatory, including each original GPU viewport",()=>{
 const local=new Set(localSuites.map(t=>t.id));
 for(const id of ["readme-markdown","collections-glass","dashboard-home-centering","public-home","sidebar-olive-health","public-login-transition"])assert.ok(local.has(id),id);
 assert.equal(localSuites.find(t=>t.id==="public-login-transition").stage,"built");
 assert.deepEqual(localSuites.map(t=>t.script).sort(),readdirSync(root+"/scripts").filter(f=>/^verify-.+-browser\.mjs$/.test(f)).map(f=>"scripts/"+f).sort());
 const expectedHTTP=["01-availability","02-favicons","03-apex-assets","04-studio-routes","05-wallpapers","06-auth-security","07-retired-latexcel"];
 for(const id of expectedHTTP)assert.ok(httpSuites.some(t=>t.id===id),id);
 assert.deepEqual(httpSuites.map(t=>t.script),readdirSync(root+"/scripts/ci/http").filter(f=>f.endsWith(".sh")).sort().map(f=>"scripts/ci/http/"+f));
 const targets=new Set(liveSuites.map(t=>t.env.DOFINANCES_SMOKE_TARGET));
 for(const target of ["studio","home","studio-logo","apex-logo","optics","apex-optics","topbar","canvas-controls","themes-lp26","detail-artwork"])assert.ok(targets.has(target),target);
 // Explicit conditional target additions must register a CI task.
 for(const m of script.matchAll(/DOFINANCES_SMOKE_TARGET\s*(?:===|!==)\s*"([^"]+)"/g))assert.ok(targets.has(m[1]),"Unscheduled live target: "+m[1]);
 for(const m of script.matchAll(/\[([^\]]+)\]\.includes\(process\.env\.DOFINANCES_SMOKE_TARGET\)/g))for(const v of m[1].matchAll(/"([^"]+)"/g))assert.ok(targets.has(v[1]),"Unscheduled live target: "+v[1]);
 const detail=liveSuites.filter(t=>t.env.DOFINANCES_SMOKE_TARGET==="detail-artwork");
 assert.deepEqual(detail.map(t=>t.env.DOFINANCES_SMOKE_DETAIL_CASE).sort(),detailCases.map(c=>c.id).sort());
 for(const [id,site,path,width,height,density,mobile] of [
  ["apex-desktop","apex","/projects/bootscript",900,720,1,false],
  ["template-desktop","studio","/project-template",900,720,1,false],
  ["themes-desktop","studio","/themes",900,720,1,false],
  ["apex-mobile","apex","/projects/bootscript",390,740,3,true],
  ["themes-mobile","studio","/themes",390,740,3,true]
 ]){const c=detailCases.find(c=>c.id===id);assert.deepEqual([c.site,c.path,c.width,c.height,c.density,c.mobile],[site,path,width,height,density,mobile]);}
 for(const t of [...detail,liveSuites.find(t=>t.id==="canvas-controls")])assert.equal(t.env.DOFINANCES_SMOKE_REQUIRE_GPU,"1");
 for(const t of liveSuites.filter(t=>["studio","home","themes-lp26","detail-artwork","canvas-controls"].includes(t.env.DOFINANCES_SMOKE_TARGET)))assert.equal(t.env.DOFINANCES_SMOKE_GPU_MODE,"offscreen");
 for(const t of suites){assert.ok(existsSync(root+"/"+t.script));assert.ok(Number.isFinite(t.seconds)&&t.seconds>0&&Number.isInteger(t.attempts)&&t.attempts>=1);assert.equal(suites.filter(other=>other.stage===t.stage&&other.id===t.id).length,1);}
});
test("balanced scheduling is deterministic, exhaustive, disjoint and matched to the workflow matrix",()=>{
 const lanes=schedule(liveSuites,liveLanes),ids=liveSuites.map(t=>t.id).sort();
 assert.deepEqual(lanes,schedule([...liveSuites].reverse(),liveLanes));
 assert.deepEqual(lanes.flatMap(l=>l.tasks.map(t=>t.id)).sort(),ids);
 assert.ok(lanes.every(l=>l.tasks.length>0));
 const ideal=Math.max(Math.max(...liveSuites.map(t=>t.seconds)),liveSuites.reduce((n,t)=>n+t.seconds,0)/liveLanes);
 assert.ok(Math.max(...lanes.map(l=>l.seconds))<=ideal*1.25);
 assert.match(workflow,new RegExp("lane: \\["+Array.from({length:liveLanes},(_,i)=>i).join(", ")+"\\]"));
 assert.deepEqual(lanes.flatMap(l=>tasksFor("live",l.index).map(t=>t.id)).sort(),ids);
 assert.throws(()=>tasksFor("live",liveLanes));
 assert.throws(()=>tasksFor("typo"));
});
test("every sharded scenario remains mandatory; local fixtures are independently exhaustive",()=>{
 const required={"studio-logo":["backdrop","layout","tint","ink","utilities"],studio:["optics","decay","routes"],home:["desktop","mobile"]};
 for(const [target,parts] of Object.entries(required)){
  const actual=liveSuites.filter(t=>t.env.DOFINANCES_SMOKE_TARGET===target).map(t=>t.env.DOFINANCES_SMOKE_PART).sort();
  assert.deepEqual(actual,[...parts].sort());
  for(const part of parts)assert.ok(script.includes('covers("'+part+'")'),target+"/"+part);
 }
 const local=localSuites.filter(t=>t.stage==="local");
 assert.deepEqual(Array.from({length:localLanes},(_,i)=>tasksFor("local",i)).flat().map(t=>t.id).sort(),local.map(t=>t.id).sort());
 for(const t of liveSuites)assert.ok(["chrome-startup","gpu-startup"].includes(t.retry),"Functional failures must not retry: "+t.id);
});
test("failures remain failures, later tests run, retries never repeat successful tests",async()=>{
 const tasks=[{id:"pass",attempts:3},{id:"transient",attempts:3,retry:"chrome-startup"},{id:"fail",attempts:2},{id:"after",attempts:1}],calls=[];
 const counts={};
 const results=await runTasks(tasks,{run:async t=>{calls.push(t.id);counts[t.id]=(counts[t.id]||0)+1;return {status:t.id==="fail"||t.id==="transient"&&counts[t.id]===1?1:0,stderr:t.id==="transient"&&counts[t.id]===1?"AssertionError [ERR_ASSERTION]: Chrome DevTools unavailable":""};},sleep:async()=>{},log:()=>{},warn:()=>{},error:()=>{}});
 assert.deepEqual(calls,["pass","transient","transient","fail","after"]);
 assert.deepEqual(results.map(r=>[r.id,r.status,r.attempt]),[["pass",0,1],["transient",0,2],["fail",1,1],["after",0,1]]);
 const detail=liveSuites.find(t=>t.id==="detail-apex-desktop");
 const themes=liveSuites.find(t=>t.id==="themes-lp26");
 const studio=liveSuites.find(t=>t.id==="studio-navigation");
 assert.equal(studio.retry,"chrome-startup");
 assert.equal(shouldRetry(studio,{status:1,stderr:"AssertionError [ERR_ASSERTION]: Selected command corresponds to actual build action"}),false);
 assert.ok(shouldRetry(studio,{status:1,stderr:"AssertionError [ERR_ASSERTION]: Chrome DevTools unavailable\n"}));
 const chromeFailure={status:1,stderr:"AssertionError [ERR_ASSERTION]: Chrome DevTools unavailable\n"};
 assert.ok(shouldRetry(detail,chromeFailure));
 assert.ok(shouldRetry(themes,chromeFailure));
 assert.equal(shouldRetry(themes,{status:1,stderr:"AssertionError: incorrect optics"}),false);
 assert.equal(shouldRetry(themes,{status:1,stderr:"Error: Timeout verifying Themes LP26 real GPU 900"}),false);
 for(const t of localSuites.filter(t=>t.retry==="chrome-startup")){
  assert.equal(t.attempts,2);
  assert.ok(shouldRetry(t,{status:1,stderr:"AssertionError [ERR_ASSERTION]: Chromium remote-debugging port unavailable: [ERROR:dbus]"}));
  assert.ok(shouldRetry(t,{status:1,stderr:"Error: CI_BROWSER_STARTUP: DevTools port missing"}));
  assert.equal(shouldRetry(t,{status:1,stderr:"AssertionError [ERR_ASSERTION]: Wrong control geometry"}),false);
 }
 assert.ok(shouldRetry(detail,{status:1,stderr:"Error: Timeout verifying Detail artwork GPU /projects/bootscript\n"}));
 for(const stderr of ["AssertionError: incorrect optics","Error: Timeout verifying Detail artwork GPU source /projects/bootscript","Error: Timeout verifying Fixed artwork GPU coordinate map /projects/bootscript"])assert.equal(shouldRetry(detail,{status:1,stderr}),false);
});
test("both production deployments require all pre-deploy gates and all live checks require both deployments",()=>{
 assert.equal((workflow.match(/needs: \[build, local-browser, built-browser, prepare-apex\]/g)||[]).length,2);
 assert.match(workflow,/built-browser:[\s\S]*?needs: build[\s\S]*?surface: \[login, template-gpu-geometry, template-gpu-docking, template-gpu-search, template-gpu-notification, template-cpu, studio-stream\]/);
 assert.equal((workflow.match(/needs: \[deploy, deploy-host-router\]/g)||[]).length,2);
 assert.equal((workflow.match(/vars\.DEPLOY_ENABLED == 'true'/g)||[]).length,4);
 assert.doesNotMatch(workflow,/continue-on-error:\s*true/);
 assert.match(workflow,/npm run check/);
 assert.match(workflow,/node research\/continuous-glass\/release-gate\.mjs/);
 assert.match(workflow,/node scripts\/verify-lp26-dependency\.mjs/);
 assert.match(workflow,/run\.mjs (?:local)/);
 assert.match(workflow,/run\.mjs built/);
 assert.match(workflow,/run\.mjs http/);
 assert.match(workflow,/fail-fast: false/);
 assert.ok(workflow.indexOf("name: dofinances-dist")<workflow.indexOf("run: bash scripts/ci/steps/package-studio.sh"));
 assert.match(workflow,/name: dofinances-studio-pages[\s\S]*?name: dofinances-studio-pages[\s\S]*?sha256sum -c dist\.tar\.sha256/);
 assert.match(workflow,/prepare-apex:[\s\S]*?APEX_LP26_AUTHORIZED_RELEASE: '1'[\s\S]*?name: dofinances-apex-sites/);
 assert.match(workflow,/deploy-host-router:[\s\S]*?name: dofinances-apex-sites[\s\S]*?sha256sum -c sites\.tar\.sha256[\s\S]*?Publish Git-managed Worker/);
 for(const shard of ["cpu","stream"])assert.ok(workflow.includes("verify-template-header.sh "+shard));
 assert.ok(workflow.includes('verify-template-header.sh "${CI_SURFACE#template-}"'));
 const gpuTemplate=liveSuites.filter(t=>t.env.DOFINANCES_SMOKE_TARGET==="template-header"&&t.env.DOFINANCES_SMOKE_NO_GPU!=="1");
 assert.deepEqual(gpuTemplate.map(t=>t.env.DOFINANCES_SMOKE_PART).sort(),["docking","geometry","notification","search"]);
 assert.ok(gpuTemplate.every(t=>t.env.DOFINANCES_SMOKE_GPU_MODE==="offscreen"));
 for(const part of ["docking","geometry","notification","search"])assert.ok(script.includes('covers("'+part+'")'));
 assert.equal((workflow.match(/release-evidence\.mjs live/g)||[]).length,4);
 assert.doesNotMatch(workflow,/ubuntu-latest|node-version: ['"]?22['"]?\s*\n/);

});

test("Mosaic GPU coverage is independently scheduled without removing any device or route case",()=>{
 for(const id of ["mosaic-stream","mosaic-wide","mosaic-desktop","mosaic-iphone","mosaic-android","mosaic-tablet","mosaic-routes","mosaic-login"])
   assert.ok(localSuites.some(t=>t.id===id),id);
 assert.equal(localSuites.find(t=>t.id==="mosaic-login").stage,"built");
 assert.equal(localSuites.find(t=>t.id==="mosaic-stream").env.DOFINANCES_MOSAIC_CASE,"lifecycle");
});

test("Default streaming has mandatory local, exact-artifact and live deployment checks",()=>{
 assert.ok(localSuites.some(t=>t.id==="mosaic-default-optics"&&t.stage==="local"));
 assert.ok(tasksFor("built-studio").some(t=>t.id==="mosaic-studio"));
 for(const id of ["mosaic-default-apex","mosaic-default-apex-routes","mosaic-default-studio"])
  assert.ok(liveSuites.some(t=>t.id===id&&t.env.DOFINANCES_MOSAIC_ORIGIN));
});
