import assert from "node:assert/strict";
import {writeFileSync} from "node:fs";
import {resolve,join} from "node:path";
import {browser,routes,profiles,readyCode} from "./benchmark-apex-performance.mjs";
import {serveApex} from "./apex-performance-fixture.mjs";
const root=resolve(process.env.APEX_PERF_PAIR_DIR),profile=process.env.APEX_PERF_PROFILE||"desktop",f=await serveApex(join(root,"candidate"),join(root,"artwork"));
try{await browser(profile,async({cmd,js})=>{
 const kernel=process.env.APEX_PERF_KERNEL||"rgb-joint-emission",url=f.origin+"/?apex-lp26-kernel="+kernel+"&apex-joint-emission-proof=1&apex-general-reference=1";
 await cmd("Page.navigate",{url});const start=Date.now();while(!await js("location.href==="+JSON.stringify(url)+"&&!!window.__apexBench&&!!document.body")){if(Date.now()-start>30000)throw Error("Navigation timeout");await new Promise(r=>setTimeout(r,50));}
 await js("("+readyCode+")("+JSON.stringify(routes.find(r=>r.id==="home"))+","+JSON.stringify(profiles[profile])+",\"lp26\",\"visible\")");
 const samples=[];
 for(let i=0;i<60;i++){
  const point=await js(`(()=>{const list=[...document.querySelectorAll("[data-mosaic-key][data-home-project-icon]")];for(const n of list){const r=n.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;if(n.dataset.mosaicInteractive!=="true"||r.left<0||r.right>innerWidth||r.top<60||r.bottom>innerHeight-20)continue;const hit=document.elementFromPoint(x,y);if(hit&&!hit.closest("#global-menu,.cta6-bottom-action,#public-menu-panel,button,a:not([data-home-project-link]),input,select,textarea"))return {x,y,key:n.dataset.mosaicKey,hit:hit.tagName,coarse:matchMedia("(pointer: coarse)").matches};}return null;})()`);
  if(!point)throw Error("Missing unobstructed icon");
  if(profile==="phone"){
   await cmd("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x:point.x,y:point.y,id:1}]});
   await new Promise(r=>setTimeout(r,180));await cmd("Input.dispatchTouchEvent",{type:"touchCancel",touchPoints:[]});
  }else{await cmd("Input.dispatchMouseEvent",{type:"mouseMoved",x:point.x,y:point.y});}
  await new Promise(r=>setTimeout(r,160));
  const state=await js("(()=>{const a=window.__dashboardWebGPU;return {admission:a.apexJointEmissionAdmission,active:a.studioLogoBackdrop?.activeEmission,stream:a.streamEmission,proof:a.apexJointEmissionProof?.receipts?.length,failed:a.apexJointEmissionProof?.failed}})()");
  samples.push({point,...state});
  if(state.failed||state.proof>=24)break;
 }
 const result=await js(`(async()=>{await window.__apexBench.queue.onSubmittedWorkDone();await new Promise(r=>setTimeout(r,300));const a=window.__dashboardWebGPU;return {kernel:a.apexLP26?.kernelVariant,packageVersion:a.apexLP26?.version,proof:a.apexJointEmissionProof??null,frames:a.apexJointEmissionFrames??0,errors:a.errors,adapter:window.__apexBench.adapter}})()`);
 result.samples=samples;
 writeFileSync(resolve(process.env.APEX_PERF_OUTPUT),JSON.stringify({...result,artifactSHA256:f.artifactSHA256,artworkSHA256:f.artworkSHA256,profile,route:"home"},null,2)+"\n");
 console.log(JSON.stringify({frames:result.frames,count:result.proof?.receipts.length,failed:result.proof?.failed,first:result.proof?.receipts[0],errors:result.errors}));
 assert.equal(result.kernel,kernel);assert.ok(result.adapter?.vendor==="apple"&&!result.adapter.isFallbackAdapter);assert.deepEqual(result.errors,[]);assert.ok(result.proof?.reference==="general"&&!result.proof.failed&&result.proof.receipts.length>=24);assert.ok(result.proof.receipts.every(r=>r.active>0&&r.differences===0&&r.nonzero>0));
});}finally{await f.close();}
