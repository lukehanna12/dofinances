import assert from "node:assert/strict";
import {writeFileSync} from "node:fs";
import {resolve,join} from "node:path";
import {browser,routes,profiles,readyCode} from "./benchmark-apex-performance.mjs";
import {serveApex} from "./apex-performance-fixture.mjs";
const root=resolve(process.env.APEX_PERF_PAIR_DIR),profile=process.env.APEX_PERF_PROFILE||"desktop",route=routes.find(r=>r.id===(process.env.APEX_PERF_ROUTE||"home"));
const names=(process.env.APEX_PARITY_VARIANTS||"legacy,general,rgb-packed,rgb-joint-exact,rgb-matrix,rgb-dims,rgb-direct").split(",");
assert.equal(process.env.APEX_PERF_PRESENTATION,"offscreen");assert.equal(process.env.APEX_PERF_GPU_TIMESTAMPS,"1");
const fixture=await serveApex(join(root,"candidate"),join(root,"artwork"));
try{await browser(profile,async({cmd,js})=>{
 await cmd("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"reduce"}]});
 const target=new URL(fixture.origin+route.path);
 for(const [key,v] of [["webgpu-offscreen-ci","1"],["glass-source-proof","1"],["mosaic-route-proof","1"],["apex-lp26-kernel","general"]])target.searchParams.set(key,v);
 await cmd("Page.navigate",{url:target.href});
 const start=Date.now();while(!await js("location.href==="+JSON.stringify(target.href)+"&&!!window.__apexBench&&!!document.body")){if(Date.now()-start>30000)throw Error("Navigation timeout");await new Promise(r=>setTimeout(r,50));}
 await js("("+readyCode+")("+JSON.stringify(route)+","+JSON.stringify(profiles[profile])+",\"lp26\",\"offscreen\")");
 await new Promise(r=>setTimeout(r,350));await js("window.__dashboardGpuControls.pauseOffscreenOpticalAudit(true)");
 const adapter=await js("window.__apexBench.adapter");assert.equal(adapter.vendor,"apple");assert.equal(adapter.isFallbackAdapter,false);
 const result=await js("window.__dashboardGpuControls.apexLP26KernelTiming("+JSON.stringify(names)+",3)");
 assert.deepEqual(result.errors,[]);
 writeFileSync(resolve(process.env.APEX_PERF_OUTPUT),JSON.stringify({...result,profile,adapter,measurementScope:"frozen-kernel-only"},null,2)+"\n");
 console.log(names.map(n=>[n,...result.records.filter(r=>r.name===n).map(r=>+r.msPerFrame.toFixed(3))]));
});}finally{await fixture.close();}
