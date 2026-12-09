// Test registration is deliberately executable data, not a second workflow.
// Every new scripts/verify-*-browser.mjs is included in the local lane
// unless explicitly assigned to the built lane (requires dist/).
import {readdirSync} from "node:fs";
import {dirname,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {detailCases} from "./detail-cases.mjs";
export const root=resolve(dirname(fileURLToPath(import.meta.url)),"../..");
export const liveLanes=5;
const localOptions={
 "verify-readme-markdown-browser.mjs":{attempts:3,retry:"legacy",seconds:34},
 "verify-collections-glass-browser.mjs":{seconds:7},
 "verify-dashboard-home-centering-browser.mjs":{seconds:4},
 "verify-public-home-browser.mjs":{seconds:12},
 "verify-sidebar-olive-health-browser.mjs":{seconds:4},
 "verify-public-login-transition-browser.mjs":{stage:"built",seconds:43},
};
export const localSuites=readdirSync(resolve(root,"scripts")).filter(n=>/^verify-.+-browser\.mjs$/.test(n)).sort().map(n=>({
 id:n.replace(/^verify-|-browser\.mjs$/g,""),stage:"local",script:"scripts/"+n,attempts:2,retry:"chrome-startup",seconds:15,...localOptions[n]
}));
const live=(id,target,seconds,options={})=>({id,stage:"live",script:"scripts/verify-live-studio-previews.mjs",attempts:1,seconds,
 env:{DOFINANCES_SMOKE_TARGET:target},...options});
const offscreen={DOFINANCES_SMOKE_GPU_MODE:"offscreen"};
const gpu=(id,target,seconds,attempts=1,env={})=>live(id,target,seconds,{attempts,env:{DOFINANCES_SMOKE_TARGET:target,...offscreen,...env}});
export const liveSuites=[
 {...gpu("template-header","template-header",35,2),retry:"chrome-startup"},
 live("template-header-cpu","template-header",20,{env:{DOFINANCES_SMOKE_TARGET:"template-header",DOFINANCES_SMOKE_NO_GPU:"1"}}),
 {...gpu("studio-navigation","studio",200,2),retry:"chrome-startup"},
 gpu("apex-navigation","home",98,3),
 live("studio-logo","studio-logo",115,{attempts:3}),
 live("apex-logo","apex-logo",22,{attempts:3}),
 live("studio-optics","optics",5,{attempts:3}),
 live("apex-optics","apex-optics",5,{attempts:3}),
 live("topbar","topbar",50,{attempts:3}),
 {...gpu("canvas-controls","canvas-controls",12,2,{DOFINANCES_SMOKE_REQUIRE_GPU:"1"}),retry:"chrome-startup"},
 {...gpu("themes-lp26","themes-lp26",74,2),retry:"chrome-startup"},
 // Each original detail viewport is still required, now independently
 // scheduled/retried with a fresh Chrome profile, never a DOM-only fallback.
 ...detailCases.map(({id,seconds})=>
  ({...gpu("detail-"+id,"detail-artwork",seconds,2,{DOFINANCES_SMOKE_DETAIL_CASE:id,DOFINANCES_SMOKE_REQUIRE_GPU:"1"}),retry:"gpu-startup"}))
];
export const httpSuites=readdirSync(resolve(root,"scripts/ci/http")).filter(n=>n.endsWith(".sh")).sort().map(n=>({
 id:n.slice(0,-3),stage:"http",script:"scripts/ci/http/"+n,runner:"bash",attempts:1,seconds:5
}));
export const suites=[...localSuites,...liveSuites,...httpSuites];
// Longest-processing-time-first scheduling: deterministic tie breaking,
// one process at a time per runner (SwiftShader is CPU intensive).
export function schedule(tasks,count){
 if(!Number.isInteger(count)||count<1)throw Error("Invalid lane count");
 const lanes=Array.from({length:count},(_,index)=>({index,seconds:0,tasks:[]}));
 for(const task of [...tasks].sort((a,b)=>b.seconds-a.seconds||a.id.localeCompare(b.id,"en"))){
  const lane=[...lanes].sort((a,b)=>a.seconds-b.seconds||a.index-b.index)[0];
  lane.tasks.push(task);lane.seconds+=task.seconds;
 }
 return lanes;
}
export function tasksFor(stage,index){
 if(stage==="live"){
  if(!Number.isInteger(index)||index<0||index>=liveLanes)throw Error("Invalid live lane");
  return schedule(liveSuites,liveLanes)[index].tasks;
 }
 if(stage==="http")return httpSuites;
 if(!["local","built"].includes(stage))throw Error("Unknown CI stage: "+stage);
 return localSuites.filter(t=>t.stage===stage);
}
