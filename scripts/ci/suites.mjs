// Test registration is deliberately executable data, not a second workflow.
// Every new scripts/verify-*-browser.mjs is included in the local lane
// unless explicitly assigned to the built lane (requires dist/).
import {readdirSync} from "node:fs";
import {dirname,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {detailCases} from "./detail-cases.mjs";
export const root=resolve(dirname(fileURLToPath(import.meta.url)),"../..");
export const liveLanes=14;
export const localLanes=3;
const localOptions={
 "verify-mosaic-studio-browser.mjs":{stage:"built-studio",seconds:60},
 "verify-mosaic-default-optics-browser.mjs":{seconds:25},
 "verify-mosaic-stream-browser.mjs":{seconds:55,env:{DOFINANCES_MOSAIC_CASE:"lifecycle"}},
 "verify-mosaic-wide-browser.mjs":{seconds:65},
 "verify-mosaic-desktop-browser.mjs":{seconds:10},
 "verify-mosaic-iphone-browser.mjs":{seconds:35},
 "verify-mosaic-android-browser.mjs":{seconds:32},
 "verify-mosaic-tablet-browser.mjs":{seconds:25},
 "verify-mosaic-routes-browser.mjs":{seconds:55},
 "verify-mosaic-login-browser.mjs":{stage:"built",seconds:40},
 "verify-readme-markdown-browser.mjs":{attempts:2,retry:"chrome-startup",seconds:17},
 "verify-collections-glass-browser.mjs":{seconds:7},
 "verify-dashboard-home-centering-browser.mjs":{seconds:25},
 "verify-public-home-browser.mjs":{seconds:37},
 "verify-sidebar-olive-health-browser.mjs":{seconds:4},
 "verify-public-login-transition-browser.mjs":{stage:"built",seconds:43},
};
export const localSuites=readdirSync(resolve(root,"scripts")).filter(n=>/^verify-.+-browser\.mjs$/.test(n)).sort().map(n=>({
 id:n.replace(/^verify-|-browser\.mjs$/g,""),stage:"local",script:"scripts/"+n,attempts:2,retry:"chrome-startup",seconds:15,...localOptions[n]
}));
const live=(id,target,seconds,options={})=>({id,stage:"live",script:"scripts/verify-live-studio-previews.mjs",attempts:2,retry:"chrome-startup",seconds,
 env:{DOFINANCES_SMOKE_TARGET:target},...options});
const offscreen={DOFINANCES_SMOKE_GPU_MODE:"offscreen"};
const gpu=(id,target,seconds,attempts=2,env={})=>live(id,target,seconds,{attempts,env:{DOFINANCES_SMOKE_TARGET:target,...offscreen,...env}});
export const liveSuites=[
 // All default streaming checks are required after real deployment too.
 ...[["mosaic-default-apex","default-optics","https://dofinances.com",30],["mosaic-default-apex-routes","routes","https://dofinances.com",45],["mosaic-default-studio","studio","https://stu.dofinances.com",65]].map(([id,scenario,origin,seconds])=>({id,stage:"live",script:"scripts/verify-mosaic-stream-browser.mjs",attempts:2,retry:"chrome-startup",seconds,env:{DOFINANCES_SMOKE_TARGET:"mosaic-default",DOFINANCES_MOSAIC_CASE:scenario,DOFINANCES_MOSAIC_ORIGIN:origin}})),
 ...[
  ["template-header","geometry",95],
  ["template-header-docking","docking",95],
  ["template-header-search","search",160],
  ["template-header-notification","notification",55]
 ].map(([id,part,seconds])=>({...gpu(id,"template-header",seconds,2,{DOFINANCES_SMOKE_PART:part}),retry:"chrome-startup"})),
 live("template-header-cpu","template-header",10,{env:{DOFINANCES_SMOKE_TARGET:"template-header",DOFINANCES_SMOKE_NO_GPU:"1"}}),
 // Independently required scenarios on fresh runners; the unsharded
 // script still executes the entire original sequence for developers.
 gpu("studio-navigation","studio",125,2,{DOFINANCES_SMOKE_PART:"routes"}),
 gpu("studio-navigation-optics","studio",50,2,{DOFINANCES_SMOKE_PART:"optics"}),
 gpu("studio-navigation-decay","studio",135,2,{DOFINANCES_SMOKE_PART:"decay"}),
 gpu("apex-navigation","home",225,2,{DOFINANCES_SMOKE_PART:"desktop"}),
 gpu("apex-navigation-touch","home",75,2,{DOFINANCES_SMOKE_PART:"mobile"}),
 ...[["backdrop",45],["layout",60],["tint",65],["ink",50],["utilities",100]].map(([part,seconds])=>
   live("studio-logo-"+part,"studio-logo",seconds,{env:{DOFINANCES_SMOKE_TARGET:"studio-logo",DOFINANCES_SMOKE_PART:part}})),
 live("apex-logo","apex-logo",22),
 live("studio-optics","optics",6),
 live("apex-optics","apex-optics",6),
 live("topbar","topbar",120),
 {...gpu("canvas-controls","canvas-controls",12,2,{DOFINANCES_SMOKE_REQUIRE_GPU:"1"}),retry:"chrome-startup"},
 {...gpu("canvas-native-optics","canvas-native-optics",225,2),retry:"chrome-startup"},
 {...gpu("themes-lp26","themes-lp26",145,2),retry:"chrome-startup"},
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
 if(stage==="local"&&index!==undefined){
  if(!Number.isInteger(index)||index<0||index>=localLanes)throw Error("Invalid local lane");
  return schedule(localSuites.filter(t=>t.stage==="local"),localLanes)[index].tasks;
 }
 if(!["local","built","built-studio"].includes(stage))throw Error("Unknown CI stage: "+stage);
 return localSuites.filter(t=>t.stage===stage);
}
