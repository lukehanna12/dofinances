/* Matched native-GPU, persistent-shell transition measurements.
 * Route dispatch and authored timing remain unchanged. No credentials,
 * application mutations, external OAuth actions, or production navigation.
 */
import assert from "node:assert/strict";
import {mkdirSync,writeFileSync} from "node:fs";
import {resolve,join} from "node:path";
import {browser,routes,profiles,readyCode,BASELINE} from "./benchmark-apex-performance.mjs";
import {serveApex,assertApexPair} from "./apex-performance-fixture.mjs";

const wait=ms=>new Promise(r=>setTimeout(r,ms));
const actionCode=String.raw`
async ({from,to,action,homeDetailMethod="natural"})=>{
 const b=window.__apexBench,doc=b.nonce,now=()=>performance.now(),raf=()=>new Promise(r=>requestAnimationFrame(r));
 const audit=()=>window.__dashboardWebGPU,route=()=>window.__dofPublicRouter;
 const state=()=>{
   const detail=document.querySelector(".public-project-detail");
   if(detail)return detail.dataset.projectDetail;
   if(document.querySelector(".public-projects-root"))return "projects";
   if(document.querySelector("[data-auth-glass-card]"))return document.querySelectorAll("[data-auth-glass-input]").length===3?"signup":"signin";
   if(route()?.state==="home")return "home";
   return route()?.state||"unknown";
 };
 const eligible=()=>state()===to.id&&(
   to.kind==="home"?route()?.state==="home"&&document.getElementById("public-route-content").hidden:
   to.kind==="auth"?!!document.querySelector("[data-auth-glass-card]"):
   to.kind==="gallery"?!!document.querySelector(".public-projects-root:not(.public-project-detail)"):
   !!document.querySelector("[data-project-detail-hero]"));
 const settled=()=>{
   if(!eligible())return false;
   const a=audit();
   if(a.status!=="ready"||a.errors.length)return false;
   if(to.kind==="home")return !document.body.dataset.publicRoute&&a.mosaicStream?.live>0&&!a.mosaicStream?.suspended;
   if(a.tiles!==0||!a.mosaicStream?.suspended||document.body.dataset.authGpuScene!=="ready")return false;
   if(to.kind==="auth"){const card=document.querySelector("[data-auth-glass-card]");return getComputedStyle(card).opacity==="1";}
   if(to.kind==="gallery")return document.querySelector(".public-projects-root").classList.contains("is-settled")&&a.projectGlass?.count>0;
   const hero=document.querySelector("[data-project-detail-hero]"),img=hero.querySelector(".project-showcase-photo");
   return document.querySelector(".public-project-detail").classList.contains("is-settled")&&img.naturalWidth>0&&hero.classList.contains("is-photo-ready")&&Number(getComputedStyle(img).opacity)>.99&&a.projectGlass?.regions?.some(r=>r.slug===to.id&&r.artworkLayer>0&&r.artworkOpacity>.999);
 };
 const select=selector=>{const n=document.querySelector(selector);if(!n)throw Error("Missing route trigger "+selector);return n;};
 if(state()!==from.id)throw Error("Wrong origin "+state()+" expected "+from.id);
 // Expand the gallery card with its real control, then measure the
 // destination action separately. Keep the scroll and reflow behavior.
 let preparationMs=0;
 if(action==="gallery-detail"){
   const start=now(),card=select('[data-project-slug="'+to.id+'"]');
   card.scrollIntoView({block:"center",behavior:"instant"});
   if(!card.classList.contains("is-expanded"))card.querySelector(".project-showcase-trigger").click();
   while(!card.classList.contains("is-expanded")||document.querySelector(".is-project-reflowing")||!document.querySelector(".public-projects-root.is-settled")){
     if(now()-start>15000)throw Error("Expansion did not settle "+to.id);
     await raf();
   }
   preparationMs=now()-start;
 }
 await b.queue.onSubmittedWorkDone();
 const mosaicLink=()=>[...document.querySelectorAll("[data-home-project-link]")].find(n=>n.dataset.projectHref===to.path&&!n.inert&&n.tabIndex===0);
 let preparedMosaicLink=null;
 if(action==="home-detail"&&homeDetailMethod==="link-only"){
   const start=now();
   while(!(preparedMosaicLink=mosaicLink())){
     if(now()-start>120000)throw Error("No naturally available mosaic link for "+to.id);
     await raf();
   }
   preparationMs=now()-start;
 }
 const start=now(),frame=audit().frameCount,submits=b.submits,intervals=[];
 let firstFeedback=null,firstMount=null,firstSubmit=null,firstComplete=null,latestFrame=frame;
 const priorPublicRoute=document.body.dataset.publicRoute,priorState=route()?.state,priorClass=document.querySelector(".public-projects-root")?.className;
 b.transition={observeSubmission(queue,submitted){
   // A source upload may submit before the destination render. Inspect
   // the current fresh frame counter after the synchronous render turn.
   if(firstSubmit!==null)return;
   const serial=b.submits,completion=queue.onSubmittedWorkDone().then(now);
   queueMicrotask(()=>{
     if(firstSubmit!==null||serial!==b.submits||!eligible()||audit().frameCount<=latestFrame)return;
     firstSubmit=submitted-start;
     completion.then(t=>{firstComplete=t-start;});
   });
 }};
 let method=action;
 try{
   if(action==="home-projects")select('.cta6-action[data-public-target="/projects"]').click();
   else if(action==="home-signin")select('.cta6-action[data-public-target="/login"]').click();
   else if(action==="gallery-detail")select('[data-project-slug="'+to.id+'"] .project-showcase-action').click();
   else if(action==="detail-back")select("[data-project-detail-back]").click();
   else if(action==="gallery-back")select(".public-projects-back").click();
   else if(action==="auth-back")select(".auth3-back-link").click();
   else if(action==="auth-switch")select("[data-auth-glass-card] p a[href='#']").click();
   else if(action==="history-back")history.back();
   else if(action==="history-forward")history.forward();
   else if(action==="home-detail"){
     const link=preparedMosaicLink||mosaicLink();
     if(link&&homeDetailMethod!=="dispatch"){link.click();method="actual-mosaic-link";}
     else{
       if(homeDetailMethod==="link-only")throw Error("Real mosaic link required");
       // Identical event emitted by the real shortcut. This measures route
       // dispatch, NOT pointer hit latency; report separately.
       dispatchEvent(new CustomEvent("dofinances:home-project",{detail:{href:to.path}}));
       method="mosaic-route-dispatch";
     }
   }else throw Error("Unknown action "+action);
   let last=null;
   while(true){
     const t=await raf(),observed=now();if(last!==null&&t>=last)intervals.push(t-last);last=t;
     const a=audit();
     if(window.__apexBench.nonce!==doc)throw Error("Unexpected document replacement");
     if(a.status!=="ready"||a.errors.length)throw Error("GPU error "+JSON.stringify(a.errors));
     if(firstFeedback===null&&(state()!==from.id||route()?.state!==priorState||document.body.dataset.publicRoute!==priorPublicRoute||document.querySelector(".public-projects-root")?.className!==priorClass))firstFeedback=observed-start;
     if(firstMount===null&&eligible())firstMount=observed-start;
     // The first completed frame observed after destination mount also
     // covers retained-frame copies and queued source preparation.
     // Do not replace a missing first-submission fence with a later queue fence.
     latestFrame=a.frameCount;
     if(settled()&&firstComplete!==null){
       await b.queue.onSubmittedWorkDone();
       const sorted=intervals.slice().sort((x,y)=>x-y),p=n=>sorted.length?sorted[Math.max(0,Math.ceil(n*sorted.length)-1)]:null;
       return {from:from.id,to:to.id,action,method,preparationMs,firstFeedbackMs:firstFeedback,firstDestinationMountMs:firstMount,firstDestinationSubmitMs:firstSubmit,firstDestinationCompleteMs:firstComplete,settledMs:now()-start,frameP50Ms:p(.5),frameP95Ms:p(.95),frameP99Ms:p(.99),maxFrameMs:p(1),rafIntervals:intervals,renderedFrames:a.frameCount-frame,submissions:b.submits-submits,documentIdentity:doc,optics:a.activeOptics,kernel:a.apexLP26?.kernelVariant??null,packageVersion:a.apexLP26?.version??null,packageCommit:a.apexLP26?.sourceCommit??null};
     }
     if(now()-start>20000)throw Error("Transition timeout "+JSON.stringify({from:from.id,to:to.id,action,state:state(),eligible:eligible(),firstFeedback,firstMount,firstSubmit,firstComplete,router:route(),audit:a}).slice(0,4500));
   }
 }finally{b.transition=null;}
}
`;

async function runProfile(ctx,origin,profileName,expected,record,select){
 const {cmd,js}=ctx,profile=profiles[profileName];
 const url=origin+"/"+(expected==="lp26"&&process.env.APEX_PERF_KERNEL?"?apex-lp26-kernel="+encodeURIComponent(process.env.APEX_PERF_KERNEL):"");
 await cmd("Page.navigate",{url});
 const start=Date.now();while(!await js("location.href==="+JSON.stringify(url)+"&&!!window.__apexBench&&!!document.body")){if(Date.now()-start>30000)throw Error("Navigation timeout");await wait(50);}
 const home=routes.find(r=>r.id==="home"),gallery=routes.find(r=>r.id==="projects"),signin=routes.find(r=>r.id==="signin"),signup=routes.find(r=>r.id==="signup"),details=routes.filter(r=>r.kind==="detail");
 const startup=await js("("+readyCode+")("+JSON.stringify(home)+","+JSON.stringify(profile)+","+JSON.stringify(expected)+",\"visible\")");
 const adapter=await js("window.__apexBench.adapter");
 assert.ok(adapter?.vendor==="apple"&&!adapter.isFallbackAdapter,JSON.stringify(adapter));
 let current=home,cachePhase="fresh-traversal";
 const step=async(to,action)=>{
   if(process.env.APEX_PERF_GPU_TIMESTAMPS==="1")await js("window.__apexBench.startGpuTiming()");
   const result=await js("("+actionCode+")("+JSON.stringify({from:current,to,action,homeDetailMethod:process.env.APEX_TRANSITION_HOME_DETAIL_METHOD||"natural"})+")");
   if(process.env.APEX_PERF_GPU_TIMESTAMPS==="1")result.gpuTiming=await js("window.__apexBench.finishGpuTiming()");
   assert.equal(result.optics,expected);record({...result,cachePhase,profile:profileName,variant:expected==="lp26"?"candidate":"baseline",adapter});
   current=to;
 };
 for(const phase of ["fresh-traversal","replay"]){
 cachePhase=phase;assert.equal(current.id,home.id);
 if(select==="all"||select==="auth"){
   await step(signin,"home-signin");await step(signup,"auth-switch");await step(signin,"auth-switch");await step(home,"auth-back");
   // Back/forward on the real history entry, with preserved document.
   await step(signin,"history-forward");await step(home,"history-back");
 }
 if(select==="all"||select==="gallery"){
   await step(gallery,"home-projects");
   for(const detail of details){await step(detail,"gallery-detail");await step(gallery,"detail-back");}
   await step(home,"gallery-back");
 }
 if(select==="all"||select==="shortcuts"){
   for(const detail of details){await step(detail,"home-detail");await step(home,"detail-back");}
 }
 assert.equal(current.id,home.id);
 }
 return startup;
}
async function main(){
 const root=resolve(process.env.APEX_PERF_PAIR_DIR),out=resolve(process.env.APEX_PERF_OUTPUT||"apex-transitions.json"),profile=process.env.APEX_PERF_PROFILE||"desktop",select=process.env.APEX_TRANSITION_CASE||"all",repeats=Number(process.env.APEX_PERF_REPEATS||1);
 assert.ok(profiles[profile]&&["all","auth","gallery","shortcuts"].includes(select)&&repeats>0);
 assert.equal(process.env.APEX_PERF_PRESENTATION,"visible");
 assert.ok(["natural","dispatch","link-only"].includes(process.env.APEX_TRANSITION_HOME_DETAIL_METHOD||"natural"));
 assertApexPair(root);
 const fixtures=await Promise.all(["baseline","candidate"].map(name=>serveApex(join(root,name),join(root,"artwork"))));
 const records=[],failures=[],startups=[];
 mkdirSync(resolve(out,".."),{recursive:true});
 const flush=()=>writeFileSync(out,JSON.stringify({baseline:BASELINE,artifacts:fixtures.map(f=>({sha256:f.artifactSHA256,artwork:f.artworkSHA256})),profile,select,repeats,transitionClock:"first-destination-submission-fence-v2",cacheProtocol:"fresh-shell-then-same-document-replay-v1",captureMode:process.env.APEX_PERF_GPU_TIMESTAMPS==="1"?"gpu-diagnostic":"wall",homeDetailMethod:process.env.APEX_TRANSITION_HOME_DETAIL_METHOD||"natural",records,failures,startups},null,2)+"\n");
 try{
  for(let trial=0;trial<repeats;trial++)for(const i of (trial%2?[1,0]:[0,1])){
   const expected=i?"lp26":"home";
   try{
    const result=await browser(profile,ctx=>runProfile(ctx,fixtures[i].origin,profile,expected,record=>{const r={...record,trial};records.push(r);console.log("APEX_TRANSITION "+JSON.stringify({...r,rafIntervals:undefined}));flush();},select));
    startups.push(result);
   }catch(error){const f={variant:i?"candidate":"baseline",trial,error:String(error.stack||error)};failures.push(f);console.error("APEX_TRANSITION_FAILURE "+JSON.stringify(f));flush();}
  }
 }finally{flush();await Promise.all(fixtures.map(f=>f.close()));}
 assert.equal(failures.length,0);const edges=select==="all"?8+4*(routes.length-4):select==="auth"?6:select==="gallery"?2+2*(routes.length-4):2*(routes.length-4);assert.equal(records.length,repeats*2*2*edges);
}
await main();
