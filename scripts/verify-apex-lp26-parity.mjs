/* Real same-device/actual-frame proof for the packaged apex optimizer.
 * This intentionally does not measure performance: the stationary proof
 * renders and reads attachments repeatedly, with normal motion paused.
 */
import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
import {resolve,join} from "node:path";
import {browser,routes,profiles,readyCode} from "./benchmark-apex-performance.mjs";
import {serveApex} from "./apex-performance-fixture.mjs";
const root=resolve(process.env.APEX_PERF_PAIR_DIR),profile=process.env.APEX_PERF_PROFILE||"desktop";
const selected=routes.filter(r=>!process.env.APEX_PERF_ROUTE||r.id===process.env.APEX_PERF_ROUTE);
const variants=(process.env.APEX_PARITY_VARIANTS||"opaque,rgb-packed").split(",");
const initialVariant=process.env.APEX_PARITY_INITIAL_VARIANT||"general";
assert.ok(initialVariant==="general"||(initialVariant==="rgb-hybrid-cache"&&variants.length===1&&variants[0]==="general"),"Reverse comparison is diagnostic only");
const fixture=await serveApex(join(root,"candidate"),join(root,"artwork"));
const results=[],failures=[],out=resolve(process.env.APEX_PERF_OUTPUT||"apex-lp26-parity.json");
const flush=()=>writeFileSync(out,JSON.stringify({artifactSHA256:fixture.artifactSHA256,artworkSHA256:fixture.artworkSHA256,profile,variants,initialVariant,measurementScope:initialVariant==="general"?"stationary":"reverse-stationary-diagnostic",results,failures},null,2)+"\n");
try{
 await browser(profile,async({cmd,js})=>{
  await cmd("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"reduce"}]});
  for(const route of selected){
   try{
    const target=new URL(fixture.origin+route.path);
    for(const [key,v] of [["webgpu-offscreen-ci","1"],["glass-source-proof","1"],["mosaic-route-proof","1"],["apex-lp26-kernel",initialVariant]])target.searchParams.set(key,v);
    const prior=await js("window.__apexBench?.nonce??null");await cmd("Page.navigate",{url:target.href});
    const start=Date.now();while(true){
     try{if(await js("location.href==="+JSON.stringify(target.href)+"&&!!document.body&&window.__apexBench?.nonce!=="+JSON.stringify(prior)))break;}catch{}
     if(Date.now()-start>30000)throw Error("Navigation timeout");await new Promise(r=>setTimeout(r,50));
    }
    await js("("+readyCode+")("+JSON.stringify(route)+","+JSON.stringify(profiles[profile])+",\"lp26\",\"offscreen\")");
    const adapter=await js("window.__apexBench.adapter");assert.equal(adapter.vendor,"apple");assert.equal(adapter.isFallbackAdapter,false);
    // Let asynchronous asset delivery and native font preparation settle.
    await new Promise(r=>setTimeout(r,350));
    await js("window.__dashboardGpuControls.pauseOffscreenOpticalAudit(true)");
    for(const variant of variants){
     const proof=await js("window.__dashboardGpuControls.apexLP26ParityProof("+JSON.stringify(variant)+")");
     const ok=[...Object.values(proof.repeat),...Object.values(proof.optimized)].every(v=>v.differences===0&&v.bytes>0)&&proof.sourceContract.pixels>0&&proof.sourceContract.nonUnitAlpha===0&&proof.sourceContract.negative===0&&proof.sourceContract.nonFinite===0;
     const result={route:route.id,profile,variant,ok,proof,adapter};results.push(result);flush();
     console.log("APEX_PARITY "+JSON.stringify(result));
    }
   }catch(error){failures.push({route:route.id,error:String(error.stack||error)});flush();console.error("APEX_PARITY_ERROR "+JSON.stringify(failures.at(-1)).slice(0,5000));}
  }
 });
}finally{flush();await fixture.close();}
assert.equal(failures.length,0);assert.equal(results.length,selected.length*variants.length);assert.ok(results.every(r=>r.ok));
