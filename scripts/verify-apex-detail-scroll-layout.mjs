// Verify the native rail, scroll state and history contract independently
// of the GPU optical proof. No screenshot-based geometry fitting.
import assert from "node:assert/strict";
import {writeFileSync} from "node:fs";
import {resolve,join} from "node:path";
import {browser,routes,profiles,readyCode} from "./benchmark-apex-performance.mjs";
import {serveApex,assertApexPair} from "./apex-performance-fixture.mjs";
const root=resolve(process.env.APEX_PERF_PAIR_DIR),profile=process.env.APEX_PERF_PROFILE||"desktop",route=routes.find(r=>r.id===(process.env.APEX_PERF_ROUTE||"app-caviar"));
assert.equal(route?.kind,"detail");assertApexPair(root);
const results=[];
for(const variant of ["baseline","candidate"]){
 const fixture=await serveApex(join(root,variant),join(root,"artwork"));
 try{await browser(profile,async({cmd,js})=>{
  const url=fixture.origin+route.path;
  await cmd("Page.navigate",{url});
  const start=Date.now();
  while(!await js("location.href==="+JSON.stringify(url)+"&&!!window.__apexBench&&!!document.body")){
   if(Date.now()-start>30000)throw Error("Navigation timeout");await new Promise(r=>setTimeout(r,50));
  }
  await js("("+readyCode+")("+JSON.stringify(route)+","+JSON.stringify(profiles[profile])+","+JSON.stringify(variant==="candidate"?"lp26":"home")+",\"visible\")");
  const records=await js(`(async()=>{
    const scroll=document.getElementById("public-route-content"),root=document.querySelector(".public-project-detail"),nav=root.querySelector(".project-detail-nav"),buttons=[...nav.querySelectorAll("button")],photo=root.querySelector(".project-showcase-photo");
    const max=scroll.scrollHeight-scroll.clientHeight,wait=ms=>new Promise(r=>setTimeout(r,ms)),rect=n=>{const r=n.getBoundingClientRect();return [r.x,r.y,r.width,r.height]};
    const snapshot=()=>({top:scroll.scrollTop,max:scroll.scrollHeight-scroll.clientHeight,hash:location.hash,storedTop:history.state?.dofinancesSectionScroll?.top,storedHash:history.state?.dofinancesSectionScroll?.hash,active:buttons.findIndex(b=>b.hasAttribute("aria-current")),progress:nav.style.getPropertyValue("--section-progress"),shift:nav.style.getPropertyValue("--section-nav-shift"),nav:rect(nav),photo:rect(photo),hero:rect(root.querySelector("[data-project-detail-hero]")),sections:[...root.querySelectorAll(".project-detail-section")].map(rect),photoTranslate:getComputedStyle(photo).translate,errors:window.__dashboardWebGPU.errors});
    const out=[];await wait(400);
    for(const f of [0,.2,.4,.6,.8,.4,0]){scroll.scrollTop=Math.round(max*f);await wait(420);await window.__apexBench.queue.onSubmittedWorkDone();out.push({action:"scroll "+f,...snapshot()});}
    for(const i of [2,5,0]){buttons[i].click();await wait(1000);await window.__apexBench.queue.onSubmittedWorkDone();out.push({action:"section "+i,...snapshot()});}
    return out;
  })()`);
  assert.ok(records.every(x=>!x.errors.length));results.push({variant,artifact:fixture.artifactSHA256,records});
 });}finally{await fixture.close();}
}
const a=results[0].records,b=results[1].records,differences=[];
for(let i=0;i<a.length;i++)for(const key of Object.keys(a[i]))if(JSON.stringify(a[i][key])!==JSON.stringify(b[i][key]))differences.push({index:i,key,baseline:a[i][key],candidate:b[i][key]});
writeFileSync(resolve(process.env.APEX_PERF_OUTPUT),JSON.stringify({profile,route:route.id,results,differences},null,2)+"\n");
console.log(JSON.stringify({samples:a.length,differences}));
assert.deepEqual(differences,[]);
