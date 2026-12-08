import test from "node:test";
import assert from "node:assert/strict";
import {initStructuralPermission} from "../sites/_apex/app/assets/permissions-structural.js";
function fixture({hash="",pathname="/app",hidden=true,fetcher,timeout=50}={}){
 const el=()=>Object.assign(new EventTarget(),{disabled:true,hidden:false,textContent:"",attributes:{},setAttribute(k,v){this.attributes[k]=v;},showModal(){this.open=true;},close(){this.open=false;}});
 const ids=["toggle","status","retry","confirm","cancel","enable"];
 const elements=Object.fromEntries(ids.map(id=>["pm-structural-"+id,el()]));
 elements["pm-refresh"]=el();
 const view={hidden};
 const root={dataset:{},querySelector:key=>elements[key.slice(1)],closest:()=>view};
 const doc={getElementById:id=>id==="pm-root"?root:null};
 const win=Object.assign(new EventTarget(),{location:{hash,pathname},setTimeout,clearTimeout,fetch:fetcher,MutationObserver:class{constructor(callback){this.callback=callback;}observe(){win.onMutation=this.callback;}}});
 const calls=[];
 const reply=(enabled,revision)=>Response.json({ok:true,structural:{enabled,revision}});
 const transport=async(url,opts)=>{assert.equal(url,"/api/colosseum/permissions");assert.equal(opts.credentials,"same-origin");const args=JSON.parse(opts.body);calls.push(args);return fetcher?fetcher(args,opts):reply(args.enabled??false,args.enabled===undefined?0:1);};
 initStructuralPermission(doc,win,{fetcher:transport,timeout});
 const button=elements["pm-structural-toggle"],status=elements["pm-structural-status"],retry=elements["pm-structural-retry"];
 const fire=id=>elements["pm-structural-"+id].dispatchEvent(new Event("click"));
 return {calls,button,status,retry,win,view,root,doc,transport,fire,reply};
}
const settle=()=>new Promise(r=>setImmediate(r));
test("cold direct and hash entries load cloud control independently of dashboard and local gateway",async()=>{
 for(const route of [{pathname:"/app/colosseum/permissions"},{pathname:"/dashboard/colosseum/permissions"},{hash:"#colosseum/permissions"}]){
  const f=fixture(route);assert.equal(f.status.textContent,"Checking cloud permission…");await settle();
  assert.equal(f.status.textContent,"Disabled");assert.equal(f.button.disabled,false);
  assert.deepEqual(f.calls,[{action:"structural_status"}]);f.view.hidden=false;f.win.onMutation();f.win.dispatchEvent(new Event("hashchange"));await settle();assert.equal(f.calls.length,1);
 }
});
test("navigation after initialization, repeated events and toggle require no reload",async()=>{
 const f=fixture();assert.equal(f.calls.length,0);
 f.view.hidden=false;f.win.onMutation();f.win.location.hash="#colosseum/permissions";f.win.dispatchEvent(new Event("hashchange"));await settle();
 assert.equal(f.calls.length,1);f.fire("toggle");assert.equal(f.calls.length,1);f.fire("enable");await settle();
 assert.equal(f.status.textContent,"Enabled");assert.equal(f.button.attributes["aria-checked"],"true");
 assert.deepEqual(f.calls[1],{action:"structural_set",enabled:true,expected_revision:0});
 f.fire("toggle");await settle();assert.deepEqual(f.calls[2],{action:"structural_set",enabled:false,expected_revision:1});assert.equal(f.status.textContent,"Disabled");
});
test("stalled body settles to an actionable fail-closed error and retry works",async()=>{
 let attempts=0;
 const f=fixture({hash:"#colosseum/permissions",timeout:15,fetcher:()=>++attempts===1?{ok:true,headers:new Headers({"content-type":"application/json"}),json:()=>new Promise(()=>{})}:Response.json({ok:true,structural:{enabled:true,revision:3}})});
 await new Promise(r=>setTimeout(r,35));assert.match(f.status.textContent,/timed out/);assert.equal(f.button.disabled,true);assert.equal(f.retry.hidden,false);
 f.fire("retry");await settle();assert.equal(f.status.textContent,"Enabled");assert.equal(f.retry.hidden,true);assert.equal(f.button.disabled,false);
});
test("authorization failure never displays a false enabled state",async()=>{
 const f=fixture({hash:"#colosseum/permissions",fetcher:()=>Response.json({ok:false,error:"Cloudflare owner verification required."},{status:403})});
 await settle();assert.match(f.status.textContent,/verification required/);assert.equal(f.button.disabled,true);assert.equal(f.retry.hidden,false);
});
