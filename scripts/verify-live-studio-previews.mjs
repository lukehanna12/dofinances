/* Public Studio previews: live route, drag, persistence and isolation smoke. */
import assert from "node:assert/strict";
import {spawn,execFileSync} from "node:child_process";
import {existsSync,readFileSync,mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {detailCases} from "./ci/detail-cases.mjs";
import {createCommandTransport,observeUntil,pageEvaluationError,observeGPUReadiness} from "./ci/browser-observation.mjs";

const pause=ms=>new Promise(r=>setTimeout(r,ms));
let binary=null;
for(const name of ["google-chrome-stable","google-chrome","chromium","chromium-browser"]){
  try{binary=execFileSync("which",[name],{encoding:"utf8"}).trim();break;}catch{}
}
if(!binary){
  const macChrome="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
  if(existsSync(macChrome))binary=macChrome;
}
assert.ok(binary,"Chrome/Chromium is required for Studio smoke");
const profile=mkdtempSync(join(tmpdir(),"dofinances-studio-"));
// The Linux headless SwiftShader swapchain can lose its Dawn instance.
// Use an Xvfb display for the apex real-canvas smoke, not the offscreen
// renderer or a fake readiness state. All existing checks still apply.
const chrome=spawn(binary,[...(process.env.DOFINANCES_SMOKE_HEADFUL==="1"?[]:["--headless=new"]),"--no-sandbox","--disable-dev-shm-usage",
  // The production homepage deliberately hides glass on unsupported GPUs.
  // Linux CI has no physical GPU; explicitly use Chromium's real software
  // WebGPU adapter rather than bypassing the production startup contract.
  ...(process.env.DOFINANCES_SMOKE_NO_GPU==="1"?["--disable-webgpu"]:process.platform==="linux"?["--enable-unsafe-webgpu","--use-webgpu-adapter=swiftshader",
    "--use-angle=swiftshader","--enable-unsafe-swiftshader"]:["--enable-unsafe-webgpu"]),
  ...(["themes-lp26","detail-artwork"].includes(process.env.DOFINANCES_SMOKE_TARGET)?["--disable-features=BackForwardCache"]:[]),
  "--no-first-run","--remote-debugging-port=0","--window-size=1280,940",
  "--user-data-dir="+profile,"about:blank"],{stdio:"ignore"});
let socket;
try{
  let port=null;
  for(let i=0;i<110;i++){
    if(existsSync(join(profile,"DevToolsActivePort"))){
      port=Number(readFileSync(join(profile,"DevToolsActivePort"),"utf8").split("\n")[0]);break;
    }
    if(chrome.exitCode!==null)throw Error("Chrome exited unexpectedly");
    await pause(100);
  }
  assert.ok(port,"Chrome DevTools unavailable");
  const tab=await fetch("http://127.0.0.1:"+port+"/json/new?about:blank",{method:"PUT"}).then(r=>r.json());
  socket=new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{socket.onopen=resolve;socket.onerror=reject;});
  const {command}=createCommandTransport(socket);
  const cmd=(method,params={})=>{
    if(method==="Page.navigate"&&/^https?:/.test(params.url)){
      const url=new URL(params.url);url.searchParams.set("mosaic-stream","0");params={...params,url:url.href};
    }
    return command(method,params);
  };
  const evalJS=async code=>{
    const r=await cmd("Runtime.evaluate",{expression:code,returnByValue:true,awaitPromise:true});
    if(r.exceptionDetails)throw pageEvaluationError(r.exceptionDetails);
    return r.result.value;
  };
  const until=(code,label,attempts=130)=>observeUntil(()=>evalJS(code),label,{
    attempts,interval:140,onFailure:evidence=>console.error("CI_OBSERVATION "+JSON.stringify(evidence))
  });
  await cmd("Runtime.enable");
  await cmd("Page.enable");
  await cmd("Emulation.setDeviceMetricsOverride",{width:1280,height:940,deviceScaleFactor:1,mobile:false});
  await cmd("Network.enable");
  await cmd("Network.setCacheDisabled",{cacheDisabled:true});
  const offscreen=process.env.DOFINANCES_SMOKE_GPU_MODE==="offscreen";
  const gpuQuery=offscreen?"webgpu-offscreen-ci=1&glass-source-proof=1&":"";
  const waitGPU=async(label,attempts=130)=>{
    const expected=offscreen?"offscreen-ci":"visible-canvas";
    const state='(()=>{const a=window.__dashboardWebGPU,t=a?.startupTimings;return {status:a?.status,presentation:document.getElementById("cta6-mosaic")?.dataset.gpuPresentation,expected:'+JSON.stringify(expected)+',submitted:Number.isFinite(t?.["submit-first-gpu-frame"])&&Number.isFinite(t?.["wait-first-gpu-frame"]),frameCount:a?.frameCount||0,errorCount:a?.errors?.length||0}})()';
    try{await observeGPUReadiness(()=>evalJS(state),label,{attempts,onFailure:evidence=>console.error("CI_OBSERVATION "+JSON.stringify(evidence))});}
    catch(error){try{console.error("GPU startup diagnostic",await evalJS('(()=>({url:location.href,root:document.getElementById("cta6-mosaic")?.dataset,audit:window.__dashboardWebGPU,route:window.__dofPublicRouter?.state}))()'));}catch(diagnostic){console.error("GPU diagnostic unavailable",diagnostic.message);}throw error;}
    if(offscreen)assert.equal(await evalJS("window.__dashboardWebGPU.offscreenPixelProof[3]"),255,"Actual WebGPU attachment readback");
    else assert.equal(await evalJS('document.getElementById("cta6-mosaic").dataset.glassStartup'),"ready");
  };
  const touch=(type,x,y,timestamp)=>cmd("Input.dispatchTouchEvent",{type,...(timestamp===undefined?{}:{timestamp}),touchPoints:type==="touchEnd"?[]:[{x,y,id:1,radiusX:4,radiusY:4,force:1}]});
  const mouse=(type,x,y,button="none",buttons=0)=>cmd("Input.dispatchMouseEvent",{type,x,y,button,buttons,clickCount:1});
  const smokePart=process.env.DOFINANCES_SMOKE_PART||"all";
  const partCatalog={"studio-logo":["backdrop","layout","tint","ink","utilities"],studio:["optics","decay","routes"],home:["desktop","mobile"],"template-header":["geometry","docking","search","notification"]};
  assert.ok(smokePart==="all"||partCatalog[process.env.DOFINANCES_SMOKE_TARGET]?.includes(smokePart),"Unknown smoke shard "+smokePart);
  const covers=name=>smokePart==="all"||smokePart===name;
  if(process.env.DOFINANCES_SMOKE_TARGET==="template-header"){
    const origin=process.env.STUDIO_PREVIEW_ORIGIN||"https://stu.dofinances.com";
    const cpu=process.env.DOFINANCES_SMOKE_NO_GPU==="1";
    const geometry=cpu||covers("geometry"),docking=cpu||covers("docking"),search=!cpu&&covers("search"),notification=!cpu&&covers("notification");
    await cmd("Page.navigate",{url:origin+"/project-template?"+gpuQuery+"release="+(process.env.GITHUB_SHA||Date.now())});
    await until('!!document.querySelector("[data-project-detail=project-template].is-settled")',"Template route mounted",360);
    const layout='(()=>{const t=document.querySelector("[data-project-detail-clock]"),lines=[...t.querySelectorAll(".project-showcase-title-line")],b=document.querySelector(".project-detail-badges"),br=b.getBoundingClientRect(),r=lines.map(n=>n.getBoundingClientRect()),size=parseFloat(getComputedStyle(t).fontSize);return {base:size,ratios:lines.map(n=>parseFloat(getComputedStyle(n).fontSize)/size),transforms:lines.map(n=>getComputedStyle(n).transform),sizes:lines.map(n=>parseFloat(getComputedStyle(n).fontSize)),stagger:r[0].left>br.left&&br.left>r[1].left,stacked:r[0].top<r[1].top&&r[1].bottom<=br.top+.5,fit:r[1].right<=innerWidth+.5,width:innerWidth,finalWidth:r.at(-1).width,inkGapError:(()=>{const c=document.createElement("canvas").getContext("2d"),ls=lines,rs=r,ref=[75.7212,102.739],lh=[1.1243878860873837,1.11087318350383];const edges=(i,size,height)=>{const st=getComputedStyle(ls[i]);c.font=st.fontStyle+" "+st.fontWeight+" "+size+"px "+st.fontFamily;c.direction=st.direction;if("letterSpacing" in c)c.letterSpacing=(-.035*size)+"px";if("fontKerning" in c)c.fontKerning=st.fontKerning;const m=c.measureText(ls[i].textContent),a=m.fontBoundingBoxAscent||m.actualBoundingBoxAscent||0,b=m.fontBoundingBoxDescent||m.actualBoundingBoxDescent||0,baseline=(height-a-b)/2+a;return [baseline-m.actualBoundingBoxAscent,height-baseline-m.actualBoundingBoxDescent]};const current=rs[1].top-rs[0].bottom+edges(0,parseFloat(getComputedStyle(ls[0]).fontSize),rs[0].height)[1]+edges(1,parseFloat(getComputedStyle(ls[1]).fontSize),rs[1].height)[0];const expected=-8.78+edges(0,ref[0],ref[0]*lh[0])[1]+edges(1,ref[1],ref[1]*lh[1])[0];return current-expected})()};})()';
    function verifyTitle(q){
      assert.deepEqual(q.transforms,["none","none"]);assert.ok(q.stagger&&q.stacked&&q.fit,JSON.stringify(q));
      if(q.width<=748){
        assert.ok(Math.abs(q.finalWidth-q.width*.6)<.5,JSON.stringify(q));
        assert.ok(Math.abs(q.sizes[0]-q.sizes[1]*75.7212/102.739)<.02,JSON.stringify(q));
        assert.ok(Math.abs(q.inkGapError)<.12,JSON.stringify(q));
      }else{
        const k=Math.min(1,q.width/1037);assert.ok(Math.abs(q.sizes[0]-75.7212*k)<.02&&Math.abs(q.sizes[1]-102.739*k)<.02,JSON.stringify(q));
      }
    }
    await until('!!document.querySelector("[data-project-detail-clock]")?.dataset.projectDetailMeasuredFont',"Actual font measured");
    verifyTitle(await evalJS(layout));
    const verifyBand=async()=>{
      if(cpu)return;
      await until('(()=>{const b=window.__dashboardWebGPU?.themesLP26?.templateBand,r=document.querySelector(".project-detail-hero").getBoundingClientRect();return !!b&&Math.abs(b.width-r.width)<.5&&Math.abs(b.left-r.left)<.5;})()', "Current native band geometry",360);
      const band=await evalJS('(()=>{const b=window.__dashboardWebGPU?.themesLP26?.templateBand,h=document.querySelector(".project-detail-hero").getBoundingClientRect(),r=document.querySelector(".project-showcase-regular-boundary").getBoundingClientRect();return b&&{...b,heroLeft:h.left,heroRight:h.right,bandLeft:r.left,bandRight:r.right,viewport:document.documentElement.clientWidth};})()');
      assert.ok(band&&band.tag===3&&band.style==="clear"&&band.active===false&&band.scheme==="dark"&&band.tint==="#000000"&&band.shape==="uneven-continuous",JSON.stringify(band));
      assert.ok(Math.abs(band.heroLeft)<.5&&Math.abs(band.heroRight-band.viewport)<.5&&Math.abs(band.bandLeft-band.heroLeft)<.5&&Math.abs(band.bandRight-band.heroRight)<.5,JSON.stringify(band));
    };
    const badgeState=await evalJS('(()=>{const badges=[...document.querySelectorAll(".project-detail-badge")];for(const b of badges)b.dispatchEvent(new PointerEvent("pointerover",{bubbles:true,pointerType:"mouse"}));return {count:badges.length,titles:badges.filter(b=>b.hasAttribute("title")).length}})()');
    assert.ok(badgeState.count>0&&badgeState.titles===0,"No native badge tooltip");
    await pause(200);
    assert.ok(await evalJS('!document.getElementById("studio-tooltip").hasAttribute("data-visible")'),"No delegated badge tooltip");
    assert.equal(await evalJS('getComputedStyle(document.getElementById("global-menu")).backgroundColor'),"rgb(0, 0, 0)");
    await until('!!document.querySelector("[data-studio-template-search]")',"Template search mounted");
    const entrance=await evalJS('(()=>{const b=document.querySelector("[data-studio-template-search]"),s=getComputedStyle(b);return {animation:s.animationName,transform:s.transform,opacity:s.opacity,transition:s.transitionProperty};})()');
    assert.equal(entrance.animation,"none");assert.equal(entrance.transform,"none");assert.equal(entrance.opacity,"1");assert.ok(entrance.transition.includes("border-radius"),"Keep search morph transition");
    assert.ok(await evalJS('!document.querySelector("#studio-template-topbar-glass,#studio-template-topbar-fallback")'));
    if(!cpu){
      await waitGPU("Studio linked GPU shader compiled",360);
      await until('!!window.__dashboardWebGPU?.projectTemplateHeaderReadback?.rows?.length',"Search attachment black background pixels",360);
      const pixels=await evalJS("window.__dashboardWebGPU.projectTemplateHeaderReadback.rows");
      assert.ok(pixels.every(p=>p[0]===0&&p[1]===0&&p[2]===0&&p[3]===255),"Black header outside the search controls");
      await until('window.__dashboardWebGPU?.projectTemplateSearch?.instances===1',"Shared search face");
      await verifyBand();
    }
    const templateNav='(()=>{const l=document.getElementById("global-menu-links"),p=document.getElementById("public-menu-panel"),m=document.getElementById("public-menu-toggle"),s=document.querySelector(".studio-template-search"),b=document.querySelector("[data-studio-template-dock-back]"),bar=document.getElementById("global-menu"),nodes=[...l.children],r=nodes.map(n=>n.getBoundingClientRect());return {viewport:innerWidth,linkRect:l.getBoundingClientRect().toJSON(),labelRects:r.map(q=>q.toJSON()),searchRect:s.getBoundingClientRect().toJSON(),backRect:b.getBoundingClientRect().toJSON(),githubRect:document.querySelector("[data-studio-template-dock-github]").getBoundingClientRect().toJSON(),labels:nodes.map(n=>n.textContent.trim()),dividers:nodes.filter(n=>getComputedStyle(n,"::after").content!=="none").length,menu:getComputedStyle(m).display,overflow:p.children.length,fit:r.every((q,i)=>q.left>=0&&q.right<=s.getBoundingClientRect().left+.5&&(i===0||q.left>=r[i-1].right-.5)),backClear:!bar.hasAttribute("data-studio-template-docked")||r[0].left>=b.getBoundingClientRect().right-.5}})()';
    async function verifyTemplateNav(){
      await until('('+templateNav+').labels.join(",")==="Home,About,Contact"',"Template has three links");
      const q=await evalJS(templateNav);
      assert.deepEqual(q.labels,["Home","About","Contact"]);
      assert.equal(q.dividers,2);assert.equal(q.menu,"none");assert.equal(q.overflow,0);
      assert.ok(q.fit&&q.backClear,JSON.stringify(q));
    }
    // User-approved viewport study. Compare the rendered layout rather than replaying editor offsets.
    await cmd("Emulation.setDeviceMetricsOverride",{width:1037,height:923,deviceScaleFactor:2,mobile:false});
    await until('document.querySelector("[data-project-detail-clock]")?.dataset.projectDetailMeasuredViewport==="1037"',"Reference viewport measured",360);
    await evalJS('document.fonts.ready');
    if(geometry){
    const study=await evalJS('(()=>{const r=n=>{const b=n.getBoundingClientRect();return [b.x,b.y,b.width,b.height]},q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)].map(r);return {titles:all(".project-showcase-title-line"),badges:all(".project-detail-badge"),labels:all("#global-menu .global-menu-links .global-menu-control"),icon:r(q(".project-detail-hero .project-showcase-number")),band:r(q(".project-detail-hero .project-showcase-regular-boundary")),artwork:r(q(".project-showcase-artwork")),contentWidth:q(".project-detail-hero").getBoundingClientRect().width};})()');
    const near=(a,b,t=.12)=>assert.ok(Math.abs(a-b)<=t,JSON.stringify({actual:a,expected:b,study}));
    near(study.titles[0][0],48.01);near(study.titles[0][1],262.37);near(study.titles[1][0],34.34);near(study.titles[1][1],338.73);
    near(study.badges[0][0],42.41);for(const b of study.badges)near(b[1],471.10);
    for(let i=1;i<study.badges.length;i++)near(study.badges[i][0]-study.badges[i-1][0]-study.badges[i-1][2],15.5);
    assert.equal(study.labels.length,3);[233.09,307.81,383.61].forEach((x,i)=>near(study.labels[i][0],x));for(const b of study.labels)near(b[1],4.27);
    // Preserve the 28.13px right inset relative to the content box, including classic scrollbar platforms.
    near(study.icon[0],study.contentWidth-101.67);near(study.icon[1]+study.icon[3]/2,study.band[1]+study.band[3]/2);near(study.icon[2],73.54);near(study.icon[3],73.54);
    near(study.artwork[0],0);near(study.artwork[1],44);near(study.artwork[2],study.contentWidth);
    await verifyBand();
    console.log("PASS: approved 1037px stagger, badge average and spacing, navigation height and artwork",JSON.stringify(study));
    await verifyTemplateNav();
    for(const width of [748,600,390]){
      await cmd("Emulation.setDeviceMetricsOverride",{width,height:923,deviceScaleFactor:1,mobile:false});
      await until(`document.querySelector("[data-project-detail-clock]")?.dataset.projectDetailMeasuredViewport==="${width}"`,"Mobile title viewport measured");
      verifyTitle(await evalJS(layout));
      await verifyTemplateNav();
      await verifyBand();
    }
    // Verify the smallest supported compact layout and the hero icon.
    await cmd("Emulation.setDeviceMetricsOverride",{width:320,height:568,deviceScaleFactor:1,mobile:false});
    await until('document.querySelector("[data-project-detail-clock]")?.dataset.projectDetailMeasuredViewport==="320"',"Compact viewport measured");
    await verifyTemplateNav();
    verifyTitle(await evalJS(layout));
    await verifyBand();
    const mobileIcon=await evalJS('(()=>{const i=document.querySelector(".project-detail-hero .project-showcase-number").getBoundingClientRect(),b=document.querySelector(".project-showcase-regular-boundary").getBoundingClientRect(),g=document.querySelector("#studio-custom-github svg").getBoundingClientRect();return {width:i.width,center:i.top+i.height/2,bandCenter:b.top+b.height/2,x:i.left+i.width/2,github:g.left+g.width/2}})()');
    assert.ok(Math.abs(mobileIcon.width-26.96875)<.1&&Math.abs(mobileIcon.center-mobileIcon.bandCenter)<.1&&Math.abs(mobileIcon.x-mobileIcon.github)<1,JSON.stringify(mobileIcon));
    await cmd("Emulation.setDeviceMetricsOverride",{width:1037,height:923,deviceScaleFactor:2,mobile:false});
    await until('document.querySelector("[data-project-detail-clock]")?.dataset.projectDetailMeasuredViewport==="1037"',"Restore reference viewport");
    await until('!!document.querySelector("#project-section-examples [data-framecn-section]")',"Last section mounted");
    const footerGap=await evalJS('document.querySelector(".studio-template-watermark").getBoundingClientRect().top-document.querySelector("#project-section-examples [data-framecn-section]").getBoundingClientRect().bottom');
    assert.ok(footerGap>=0&&footerGap<=24,"Compact footer gap: "+footerGap);
    }
    // Each independent shard must observe the current GPU viewport, not
    // inherit a readiness assumption from a different browser process.
    if(!cpu&&(docking||search)){
      await until('window.__dashboardWebGPU?.resizePending!==true&&window.__dashboardWebGPU?.projectTemplateSearch?.instances===1',"Reference search attachment ready",360);
      if(offscreen){const proof=await evalJS('window.__dashboardGpuControls.clockDisplayProof([1,45,1,1],"pixels")');assert.equal(proof.pixels[3],255);}
    }
    if(docking){
    const header='(()=>{const b=document.getElementById("global-menu"),r=b.getBoundingClientRect(),l=getComputedStyle(b,"::after");return {x:r.x,y:r.y,w:r.width,h:r.height,line:l.top,lineHeight:l.height,borderColor:l.backgroundColor,background:getComputedStyle(b).backgroundColor,position:getComputedStyle(b).position};})()';
    const water=await evalJS('(()=>{const r=document.querySelector("#public-route-content"),f=document.querySelector(".studio-template-watermark");return {top:f.getBoundingClientRect().top,viewport:r.getBoundingClientRect().bottom,inside:!!f.closest("[data-project-detail=project-template]"),position:getComputedStyle(f).position};})()');
    assert.ok(water.inside&&water.position!=="fixed"&&water.top>water.viewport,"Watermark belongs to page end");
    const initial=await evalJS(header);assert.equal(initial.y,0);assert.equal(initial.h,44);assert.equal(initial.line,"44px");assert.equal(initial.lineHeight,"1px");assert.equal(initial.borderColor,"rgba(0, 0, 0, 0.5)");assert.equal(initial.background,"rgb(0, 0, 0)");assert.equal(initial.position,"fixed");
    const restBack=await evalJS('document.querySelector("[data-project-detail-back]").getBoundingClientRect().top');
    const initialSearch=await evalJS('document.querySelector("[data-studio-template-search]").getBoundingClientRect().left');
    // Measure the unanimated wrapper, not the transformed outgoing glyph.
    // A viewport resize can otherwise leave the sampled SVG in an old pose.
    await until('(()=>{const o=document.getElementById("public-route-content"),b=document.getElementById("global-menu"),w=document.getElementById("studio-custom-github-position");return o.scrollTop===0&&Number(b.dataset.studioGithubPhase)===0&&w?.offsetWidth>0&&w.getBoundingClientRect().width>0})()', "GitHub resting wrapper measured",360);
    const gitBox=await evalJS('(()=>{const w=document.getElementById("studio-custom-github-position"),svg=w.querySelector("svg"),r=w.getBoundingClientRect(),b=document.getElementById("global-menu").getBoundingClientRect(),scale=r.width/w.offsetWidth,size=svg.offsetHeight||21,height=size*scale;return {threshold:r.top+(w.offsetHeight-size)*scale/2-b.bottom,height,viewport:innerWidth}})()');
    assert.ok(Number.isFinite(gitBox.threshold)&&gitBox.threshold>=0&&gitBox.height>0,JSON.stringify(gitBox));
    const gitState='(()=>{const b=document.getElementById("global-menu"),s=document.querySelector("[data-studio-template-search]").getBoundingClientRect(),g=document.querySelector("[data-studio-template-dock-github]").getBoundingClientRect();return {phase:Number(b.dataset.studioGithubPhase),overlap:Number(b.dataset.studioGithubOverlap),search:s.left,searchRight:s.right,gitLeft:g.left,gitY:g.top,searchY:s.top,icon:!!document.querySelector(".studio-template-dock-logo"),height:b.offsetHeight}})()';
    const beforeTrigger=Math.max(0,Math.floor(gitBox.threshold)),afterTrigger=Math.ceil(gitBox.threshold+gitBox.height*.05+2);
    const scrollPosition='document.getElementById("public-route-content").scrollTop';
    await evalJS(scrollPosition+'='+beforeTrigger);
    await until(scrollPosition+'==='+beforeTrigger+'&&Number(document.getElementById("global-menu").dataset.studioGithubOverlap)<.05&&Number(document.getElementById("global-menu").dataset.studioGithubPhase)<=.2',"GitHub pre-trigger pose");
    await evalJS(scrollPosition+'='+afterTrigger);
    try{
      await until(scrollPosition+'==='+afterTrigger+'&&Number(document.getElementById("global-menu").dataset.studioGithubOverlap)>=.05',"GitHub crosses the measured overlap threshold",360);
      await until('Number(document.getElementById("global-menu").dataset.studioGithubPhase)===2',"GitHub completes forward handoff",360);
    }catch(error){
      console.error("GitHub handoff diagnostic",JSON.stringify({gitBox,beforeTrigger,afterTrigger,actualScroll:await evalJS(scrollPosition),state:await evalJS(gitState)}));
      throw error;
    }
    const dock=await evalJS(gitState);
    assert.ok(dock.overlap>=.05&&dock.search<initialSearch-30&&dock.gitLeft>=dock.searchRight+4&&Math.abs(dock.gitY-dock.searchY)<.1&&!dock.icon&&dock.height===44,JSON.stringify(dock));
    assert.deepEqual(await evalJS(header),initial);
    assert.ok(Math.abs(await evalJS('document.querySelector("[data-project-detail-back]").getBoundingClientRect().top')-restBack)<.5,"Back remains fixed");
    await evalJS('document.getElementById("public-route-content").scrollTop=0');
    await until('Number(document.getElementById("global-menu").dataset.studioGithubPhase)===0',"GitHub completes reverse handoff");
    assert.ok(Math.abs((await evalJS(gitState)).search-initialSearch)<.1,"Search returns to its original position");
    assert.deepEqual(await evalJS(header),initial);
    await until('!document.querySelector("[data-project-detail-clock]").hasAttribute("data-studio-title-arc")',"Original hero title restored");
    const titleArcState='(()=>{const t=document.querySelector("[data-project-detail-clock]"),r=t.getBoundingClientRect(),b=document.querySelector("[data-studio-template-dock-back]").getBoundingClientRect(),nav=document.querySelector(".project-detail-nav-button").getBoundingClientRect();return {p:Number(t.dataset.studioTitleArcProgress||0),x:r.left,y:r.top,bottom:r.bottom,backLeft:b.left,backBottom:b.bottom,navWidth:nav.width,navTop:nav.top,lines:[...t.querySelectorAll(".project-showcase-title-line")].map(n=>{const q=n.getBoundingClientRect();return {width:q.width,left:q.left}})}})()';
    const arcStart=await evalJS(titleArcState);
    const threshold=await evalJS('(()=>{const t=document.querySelector(".project-showcase-title").getBoundingClientRect(),b=document.querySelector("[data-project-detail-back]").getBoundingClientRect(),r=document.querySelector(".public-project-detail").getBoundingClientRect(),o=document.getElementById("public-route-content");return o.getBoundingClientRect().top+t.top-r.top-b.bottom-b.height/2})()');
    await evalJS('document.getElementById("public-route-content").scrollTop='+Math.ceil(threshold+4));
    await until('document.getElementById("global-menu").hasAttribute("data-studio-template-docked")',"Back docks in the existing row");
    assert.equal((await evalJS(header)).h,44);
    await until('Number(document.querySelector("[data-project-detail-clock]").dataset.studioTitleArcProgress)>0',"Title follows presented scroll");
    const arcMid=await evalJS(titleArcState);
    assert.ok(arcMid.p>0&&arcMid.p<1&&arcMid.y<arcStart.y&&arcMid.lines.at(-1).width<arcStart.lines.at(-1).width,JSON.stringify({arcStart,arcMid}));
    await evalJS('document.getElementById("public-route-content").scrollTop='+Math.ceil(arcStart.y+80));
    await until('Number(document.querySelector("[data-project-detail-clock]").dataset.studioTitleArcProgress)===1',"Title reaches fixed rail endpoint");
    const arcEnd=await evalJS(titleArcState);
    assert.ok(Math.abs(arcEnd.x-arcEnd.backLeft)<.15&&Math.abs(arcEnd.y-arcEnd.backBottom-8)<.15&&arcEnd.navTop>=arcEnd.bottom+11,JSON.stringify(arcEnd));
    for(const [i,line] of arcEnd.lines.entries())assert.ok(Math.abs(line.width-arcEnd.navWidth*(i===arcEnd.lines.length-1?.9:.85))<.2&&Math.abs(line.left-arcEnd.backLeft)<.15,JSON.stringify(arcEnd));
    await evalJS('document.getElementById("public-route-content").scrollTop=0');
    await until('!document.querySelector("[data-project-detail-clock]").hasAttribute("data-studio-title-arc")',"Title arc reverses to exact hero position");
    const arcRestored=await evalJS(titleArcState);
    assert.ok(Math.abs(arcRestored.x-arcStart.x)<.15&&Math.abs(arcRestored.y-arcStart.y)<.15&&arcRestored.lines.every((line,i)=>Math.abs(line.width-arcStart.lines[i].width)<.15),JSON.stringify({arcStart,arcRestored}));
    await until('!document.getElementById("global-menu").hasAttribute("data-studio-template-docked")&&Number(document.getElementById("global-menu").dataset.studioGithubPhase)===0',"Reverse both header controls");
    await evalJS('document.getElementById("public-route-content").scrollTop=document.getElementById("public-route-content").scrollHeight');
    await until('document.querySelector(".studio-template-watermark").getBoundingClientRect().bottom<=innerHeight+1',"Watermark scrolls into view at page end");
    await evalJS('document.getElementById("public-route-content").scrollTop=0');
    await until('Number(document.getElementById("global-menu").dataset.studioGithubPhase)===0',"GitHub restored before search checks");
    }
    if(search){
      const expandedFrom=await evalJS("window.__dashboardWebGPU.projectTemplateSearch.frames");
      await evalJS('document.querySelector("[data-studio-template-search]").click()');
      const searchState='(()=>{const b=document.querySelector("[data-studio-template-search]"),f=document.querySelector(".studio-template-search .public-projects-search-field");return {expanded:b?.getAttribute("aria-expanded"),width:f?.getBoundingClientRect().width,opacity:Number(getComputedStyle(f).opacity),audit:window.__dashboardWebGPU?.projectTemplateSearch,gpu:window.__dashboardWebGPU?.status,errors:window.__dashboardWebGPU?.errors,inFlight:window.__dashboardWebGPU?.studioRouteGpuFramesInFlight};})()';
      try{
        // The approved 1037px layout runs at DPR 2. A full software-GPU
        // scene can hold the shared submission fence for much longer than
        // a DOM transition. Require a fresh, completed search draw rather
        // than assuming the default 18s polling budget is enough.
        const searchDrawn=async(count,before,label)=>{
          // Polling for zero frames in flight races the next queued redraw.
          // Instead observe a fresh actual search submission, then read a
          // pixel on the very same WebGPU queue. Its mapAsync is an ordered
          // completion fence for the earlier search draw, even if another
          // full frame has already begun by the time the test resumes.
          const submitted='(()=>{const a=window.__dashboardWebGPU,s=a?.projectTemplateSearch;return a?.status==="ready"&&s?.instances==='+count+'&&s.frames>'+before+'&&a.resizePending!==true})()';
          await until(submitted,label+" submitted",600);
          if(offscreen){
            const fence=await evalJS('window.__dashboardGpuControls.clockDisplayProof([1,Math.max(1,window.__dashboardWebGPU.sceneTopCSS||0)+1,1,1],"pixels")');
            assert.ok(fence.width>=1&&fence.height>=1&&fence.pixels.length===fence.width*fence.height*4&&fence.pixels[3]===255,label+" completed GPU queue readback");
          }else await until('window.__dashboardWebGPU.studioRouteGpuFramesInFlight!==1',label+" completed",600);
          assert.ok(await evalJS(submitted),label+" fresh search draw remains current");
        };
        await until('document.querySelector("[data-studio-template-search]").getAttribute("aria-expanded")==="true"',"Search expanded in DOM");
        await searchDrawn(2,expandedFrom,"Shared expanded input");
        const collapsedFrom=await evalJS("window.__dashboardWebGPU.projectTemplateSearch.frames");
        await cmd("Input.dispatchKeyEvent",{type:"keyDown",key:"Escape",code:"Escape",windowsVirtualKeyCode:27});
        await cmd("Input.dispatchKeyEvent",{type:"keyUp",key:"Escape",code:"Escape",windowsVirtualKeyCode:27});
        await until('document.querySelector("[data-studio-template-search]").getAttribute("aria-expanded")==="false"',"Search closes on Escape");
        await until('document.querySelector(".studio-template-search .public-projects-search-field").getBoundingClientRect().width===0',"Collapsed input geometry");
        await searchDrawn(1,collapsedFrom,"Shared collapsed input");
      }catch(error){console.error("Search transition diagnostic",await evalJS(searchState));throw error;}
    }
    if(geometry||search){
      await cmd("Emulation.setDeviceMetricsOverride",{width:390,height:844,deviceScaleFactor:1,mobile:true});
      await until('document.querySelector("[data-project-detail-clock]")?.dataset.projectDetailMeasuredViewport==="390"',"Compact title measured",360);
      verifyTitle(await evalJS(layout));
    }
    // Exercise the same search sequence on a fresh compact viewport.
    // Keep the hero partly visible and fence a real GPU submission after
    // each scroll; the offscreen harness need not expose a route audit
    // record when all its glass panes are culled.
    if(search){
      await cmd("Emulation.setDeviceMetricsOverride",{width:320,height:568,deviceScaleFactor:1,mobile:false});
      await cmd("Page.navigate",{url:origin+"/project-template?"+gpuQuery+"release="+(process.env.GITHUB_SHA||Date.now())+"&compact-search-regression=1"});
      await until('!!document.querySelector("[data-project-detail=project-template].is-settled")&&!!document.querySelector("[data-studio-template-search]")',"Compact regression route mounted",360);
      await waitGPU("Compact regression GPU ready",360);
      await until('document.querySelector("[data-project-detail-clock]")?.dataset.projectDetailMeasuredViewport==="320"&&window.__dashboardWebGPU?.resizePending!==true',"Compact search regression viewport",360);
      const coordinates='(()=>{const a=window.__dashboardWebGPU,o=document.getElementById("public-route-content").getBoundingClientRect();return {scene:a.sceneTopCSS,canvas:a.projectGlass?.scrollGeometry?.canvasTop??(a.sceneTopCSS),outlet:o.top,header:document.getElementById("global-menu").offsetHeight}})()';
      const diagnostic='(()=>{const a=window.__dashboardWebGPU,o=document.getElementById("public-route-content"),r=document.querySelector(".public-project-detail");return {scroll:o.scrollTop,rootTop:r.getBoundingClientRect().top,committed:r.style.getPropertyValue("--project-presented-scroll"),header:document.getElementById("global-menu").offsetHeight,search:document.querySelector("[data-studio-template-search]").getAttribute("aria-expanded"),gpu:a.status,frame:a.frameCount,resize:a.resizeSubmissions,scene:a.sceneTopCSS,scrollGeometry:a.projectGlass?.scrollGeometry,errors:a.errors}})()';
      try{
        await evalJS('document.querySelector("[data-studio-template-search]").click()');
        await until('document.querySelector("[data-studio-template-search]").getAttribute("aria-expanded")==="true"',"Compact search open");
        const before=await evalJS('window.__dashboardWebGPU.frameCount');
        await evalJS('document.getElementById("public-route-content").scrollTop=220');
        await until('document.getElementById("global-menu").offsetHeight===44&&Number(document.getElementById("global-menu").dataset.studioGithubPhase)===2&&Math.abs(document.getElementById("public-route-content").scrollTop-220)<2&&window.__dashboardWebGPU.frameCount>'+before,"Compact search docked",360);
        const priorResize=await evalJS('window.__dashboardWebGPU.resizeSubmissions||0');
        await cmd("Emulation.setDeviceMetricsOverride",{width:320,height:600,deviceScaleFactor:1,mobile:false});
        await until('window.__dashboardWebGPU?.resizeSubmissions>'+priorResize+'&&window.__dashboardWebGPU?.resizePending!==true',"Rebuild while compact header is docked",360);
        assert.deepEqual(await evalJS(coordinates),{scene:44,canvas:44,outlet:44,header:44},"Docked overlay never moves the optical scene");

        assert.ok(await evalJS('!document.querySelector("[data-project-detail-clock]").hasAttribute("data-studio-title-arc")'),"Stacked navigation does not dock title");
        await evalJS('document.querySelector("[data-studio-template-search]").click()');
        await until('document.querySelector("[data-studio-template-search]").getAttribute("aria-expanded")==="false"',"Compact search cancelled");
        await until('getComputedStyle(document.getElementById("global-menu-links")).visibility==="visible"&&document.querySelector(".studio-template-search .public-projects-search-field").getBoundingClientRect().width===0',"Compact search fully collapsed before checking navigation");
        await verifyTemplateNav();
        const returning=await evalJS('window.__dashboardWebGPU.frameCount');
        await evalJS('document.getElementById("public-route-content").scrollTop=0');
        await until('document.getElementById("global-menu").offsetHeight===44&&Number(document.getElementById("global-menu").dataset.studioGithubPhase)===0&&document.getElementById("public-route-content").scrollTop===0&&window.__dashboardWebGPU.frameCount>'+returning,"Compact search returned to hero",360);
        assert.deepEqual(await evalJS(coordinates),{scene:44,canvas:44,outlet:44,header:44},"No latched scene origin after search");
        if(offscreen){
          const proof=await evalJS('window.__dashboardGpuControls.clockDisplayProof([1,45,1,1],"pixels")');
          assert.ok(proof.pixels.length===proof.width*proof.height*4&&proof.pixels[3]===255,"Completed GPU frame at restored origin");
        }
        console.log("PASS: compact search scroll cycle across docked viewport rebuild");
      }catch(error){console.error("Compact search regression diagnostic",await evalJS(diagnostic));throw error;}
    }
    console.log("PASS: "+(cpu?"CPU":"GPU")+" solid black bar, preserved search, actual font sizes, approved badge layout and stationary header");
    assert.ok(await evalJS('!document.querySelector(".template-layout-toolbar,.template-layout-overlay")&&!document.body.hasAttribute("data-template-layout-editing")'),"Temporary layout editor is not present");
    console.log("PASS: temporary Project Template layout editor removed");
    if(notification){
      if(!search){
        await cmd("Emulation.setDeviceMetricsOverride",{width:320,height:600,deviceScaleFactor:1,mobile:false});
        await cmd("Page.navigate",{url:origin+"/project-template?"+gpuQuery+"release="+(process.env.GITHUB_SHA||Date.now())+"&notification-shard=1"});
        await until('!!document.querySelector("[data-project-detail=project-template].is-settled")&&!!document.querySelector("[data-studio-template-search]")',"Notification compact route mounted",360);
        await waitGPU("Notification compact GPU ready",360);
        await until('document.querySelector("[data-project-detail-clock]")?.dataset.projectDetailMeasuredViewport==="320"&&window.__dashboardWebGPU?.resizePending!==true&&Number(document.getElementById("global-menu").dataset.studioGithubPhase)===0',"Notification compact viewport measured",360);
      }
      // Verify the LP26 pose itself and the actual shared optical geometry
      // for both appearances of the Back button, not just final hidden state.
      for(const docked of [false,true]){
        await evalJS('document.getElementById("public-route-content").scrollTop='+(docked?220:0));
        await until('document.getElementById("global-menu").hasAttribute("data-studio-template-docked")==='+docked,"Notification back location");
        const trace=await evalJS(`(async()=>{
          const lp=await import("/assets/studio-notification.mjs"),layout=await import("/assets/home-dashboard/dashboard-renderer-layout.js"),
            b=document.querySelector(${JSON.stringify(docked?"[data-studio-template-dock-back]":"[data-project-detail-back]")}),
            sidebar=document.getElementById("studio-preview-sidebar"),r=b.getBoundingClientRect(),
            state=lp.advanceNotification(lp.advanceNotification(lp.advanceNotification(lp.notificationState(),"show"),"arrive"),"close"),samples=[];
          const observer=new MutationObserver(()=>{
            if(b.dataset.lp26NotificationClose!=="active")return;
            const p=+b.dataset.lp26NotificationProgress,pose=lp.notificationPose(state,p,r.width,r.height),
              css=getComputedStyle(b),m=new DOMMatrix(css.transform),box=b.getBoundingClientRect(),lanes=layout.makeLayoutData(b,1,0,{style:css,rect:box});
            samples.push({p,expected:[pose.opacity,...pose.translation,...pose.scale],actual:[+css.opacity,m.e,m.f,m.a,m.d],geometry:[lanes[0],lanes[1],lanes[2],lanes[3]],box:[box.left,box.top,box.width,box.height],transition:css.transitionProperty,sidebar:sidebar.dataset.open});
          });
          observer.observe(b,{attributes:true,attributeFilter:["data-lp26-notification-progress"]});b.click();
          const start=performance.now();
          while(sidebar.dataset.open!=="true"&&performance.now()-start<15000)await new Promise(requestAnimationFrame);
          observer.disconnect();return {samples,finish:b.dataset.lp26NotificationClose,open:sidebar.dataset.open};
        })()`);
        assert.equal(trace.finish,"dismissed");assert.equal(trace.open,"true");assert.ok(trace.samples.some(s=>s.p>0&&s.p<1),"Intermediate native pose: "+JSON.stringify({docked,trace}));
        for(const sample of trace.samples){
          assert.equal(sample.transition,"none");assert.equal(sample.sidebar,"false");
          assert.ok(sample.actual.every((v,i)=>Math.abs(v-sample.expected[i])<.0001),JSON.stringify(sample));
          assert.ok(sample.geometry.every((v,i)=>Math.abs(v-sample.box[i])<.02),JSON.stringify(sample));
        }
        await evalJS('document.getElementById("studio-preview-collapse").click()');
        await until('document.body.dataset.studioNavPhase==="closed"',"Restore back after notification");
      }
      await evalJS('document.getElementById("public-route-content").scrollTop=0');
      await until('!document.getElementById("global-menu").hasAttribute("data-studio-template-docked")',"Restore undocked Template");
      console.log("PASS: native LP26 back cancellation pose and live glass geometry in both locations");
    }
    if(cpu||notification){
    await until('!!document.querySelectorAll("[data-framecn-section]")[3]?.shadowRoot?.querySelectorAll("[data-slot=tabs-trigger]")[1]',"FrameCN build tab mounted");
    await evalJS('document.querySelectorAll("[data-framecn-section]")[3].shadowRoot.querySelectorAll("[data-slot=tabs-trigger]")[1].click()');
    const commandPanelMatches='(()=>{const r=document.querySelectorAll("[data-framecn-section]")[3]?.shadowRoot,t=r?.querySelectorAll("[data-slot=tabs-trigger]")[1],id=t?.getAttribute("aria-controls"),p=id&&r.getElementById(id);return !!(t?.getAttribute("aria-selected")==="true"&&p&&p.getAttribute("aria-labelledby")===t.id&&!p.hidden&&getComputedStyle(p).display!=="none"&&p.querySelector("[data-slot=code-block]")?.textContent.trim()==="$ node scripts/package-studio-previews.mjs dist");})()';
    await until(commandPanelMatches,"Selected command corresponds to actual build action");
    assert.ok(await evalJS(commandPanelMatches),"Selected command corresponds to actual build action");
    console.log("PASS: selected FrameCN Build tab displays the exact build command");
    }
  }else if(process.env.DOFINANCES_SMOKE_TARGET==="detail-artwork"){
    const studio=process.env.STUDIO_PREVIEW_ORIGIN||"https://stu.dofinances.com";
    const apex=process.env.APEX_PREVIEW_ORIGIN||"https://dofinances.com";
    const requireGPU=process.env.DOFINANCES_SMOKE_REQUIRE_GPU!=="0";
    const snapshot='(()=>{const route=document.getElementById("public-route-content"),hero=document.querySelector("[data-project-detail-hero]"),photo=hero.querySelector(".project-showcase-photo"),rect=e=>e.getBoundingClientRect().top;const region=window.__dashboardWebGPU?.projectGlass?.regions?.find(r=>r.slug===hero.dataset.projectSlug),title=hero.querySelector("[data-project-detail-clock]"),dock=document.querySelector("[data-studio-template-dock-back]")?.getBoundingClientRect(),leftRail=matchMedia("(width > 600px)").matches&&hero.dataset.projectSlug==="project-template";return {scroll:route.scrollTop,route:rect(route),hero:rect(hero),photo:rect(photo),title:rect(title),titleX:title.getBoundingClientRect().left,arcProgress:Number(title.dataset.studioTitleArcProgress||0),leftRail,dock:dock?{x:dock.left,y:dock.bottom+8}:null,band:rect(hero.querySelector(".project-showcase-regular-boundary")),body:rect(document.querySelector(".project-detail-body")),height:hero.getBoundingClientRect().height,uv:region?.artworkUV||null,regionTop:region?.canvasLocalTop??null}})()';
    const requested=process.env.DOFINANCES_SMOKE_DETAIL_CASE;
    const selected=detailCases.filter(({id})=>!requested||id===requested);
    assert.ok(selected.length,"Unknown detail artwork case: "+requested);
    for(const {site,path,width,height,density,mobile} of selected){
      const origin=site==="apex"?apex:studio;
      await cmd("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:density,mobile});
      await cmd("Emulation.setTouchEmulationEnabled",{enabled:mobile,maxTouchPoints:2});
      await cmd("Page.navigate",{url:origin+path+"?"+(requireGPU?gpuQuery:"")+"release="+(process.env.GITHUB_SHA||Date.now())});
      await until('document.querySelector(".public-project-detail.is-settled [data-project-detail-hero] img.project-showcase-photo")?.naturalWidth>0',"Detail artwork loaded "+path,360);
      await until('document.querySelector(".project-detail-hero").classList.contains("is-photo-ready")&&Number(getComputedStyle(document.querySelector(".project-detail-hero .project-showcase-photo")).opacity)>.99',"Detail photo revealed "+path,360);
      if(requireGPU){
        await waitGPU("Detail artwork GPU "+path,360);
        await until('window.__dashboardWebGPU?.projectGlass?.regions?.some(r=>r.artworkLayer>0&&r.artworkOpacity>.999)&&document.querySelector("[data-project-detail-clock]")?.hasAttribute("data-glass-text-ready")',"Detail artwork GPU source "+path,360);
      }
      const before=await evalJS(snapshot);
      assert.ok(Math.abs(before.hero-before.route)<1,JSON.stringify(before));
      assert.ok(await evalJS('(()=>{const e=document.getElementById("public-route-content");return e.scrollHeight-e.clientHeight>=80})()'),"Detail page must be scrollable");
      await evalJS('document.getElementById("public-route-content").scrollTop=80');
      await until('(()=>{const s='+snapshot+';return Math.abs(s.scroll-80)<1&&Math.abs(s.hero-('+before.hero+'-80))<1&&Math.abs(s.photo-'+before.photo+')<1})()',"Fixed photo and moving hero "+path,360);
      if(requireGPU)await until('(()=>{const s='+snapshot+';return s.uv&&Math.abs(s.regionTop-('+before.regionTop+'-80))<1&&Math.abs(s.uv[3]-('+before.uv[3]+'-80/'+before.height+'*'+before.uv[1]+'))<.00001})()',"Fixed artwork GPU coordinate map "+path,360);
      const after=await evalJS(snapshot);
      for(const k of ["hero","band","body"])assert.ok(Math.abs(after[k]-before[k]+80)<1,JSON.stringify({path,k,before,after}));
      if(site==="studio"&&before.leftRail){
        assert.ok(before.dock&&after.dock,"Left rail has a dock anchor");
        const rise=before.title-after.dock.y,p=Math.min(1,80/Math.max(1,rise)),u=1-p,bow=Math.min(64,Math.abs(rise)*.24);
        const expectedY=u*u*u*before.title+3*u*u*p*(before.title-rise*.64)+3*u*p*p*after.dock.y+p*p*p*after.dock.y;
        const expectedX=u*u*u*before.titleX+3*u*u*p*(before.titleX+bow*.32)+3*u*p*p*(after.dock.x+bow)+p*p*p*after.dock.x;
        assert.ok(Math.abs(after.arcProgress-p)<.01&&Math.abs(after.title-expectedY)<1&&Math.abs(after.titleX-expectedX)<1,JSON.stringify({path,before,after,expectedX,expectedY,p}));
      }else assert.ok(Math.abs(after.title-before.title+80)<1,JSON.stringify({path,before,after}));
      assert.ok(Math.abs(after.photo-before.photo)<1,JSON.stringify({path,before,after}));
      if(requireGPU){
        assert.ok(after.uv.slice(0,3).every((v,i)=>Math.abs(v-before.uv[i])<1e-6));
        assert.deepEqual(await evalJS("window.__dashboardWebGPU.errors"),[]);
      }
      await evalJS('document.getElementById("public-route-content").scrollTop=0');
      await until('(()=>{const s='+snapshot+';return s.scroll===0&&Math.abs(s.hero-'+before.hero+')<1&&Math.abs(s.photo-'+before.photo+')<1})()',"Fixed photo restored "+path,360);
      const restored=await evalJS(snapshot);assert.ok(Math.abs(restored.title-before.title)<1&&Math.abs(restored.titleX-before.titleX)<1&&restored.arcProgress===0,JSON.stringify({path,before,restored}));
      console.log("PASS: fixed artwork, "+(site==="studio"&&before.leftRail?"curved title":"scrolling title")+", glass band and body "+path+" "+width+"x"+height+" @"+density+(requireGPU?" GPU":" DOM"));
    }
  }else if(process.env.DOFINANCES_SMOKE_TARGET==="canvas-native-optics"){
    const origin=process.env.STUDIO_PREVIEW_ORIGIN||"https://stu.dofinances.com";
    await cmd("Emulation.setDeviceMetricsOverride",{width:960,height:720,deviceScaleFactor:1,mobile:false});
    await cmd("Page.navigate",{url:origin+"/canvas?"+gpuQuery+"canvas-control-proof=1&glass-source-proof=1&release="+(process.env.GITHUB_SHA||Date.now())});
    await waitGPU("Canvas native control optical source",360);
    await until('!!document.getElementById("canvas-native-control-preview")',"Control preview mounted",360);
    const host='document.getElementById("canvas-native-control-preview")',receipt='document.body.__studioCanvasBackdropReceipt';
    const ready=async id=>{
      try{await until(host+'?.dataset.mountedChoice==='+JSON.stringify(id)+'&&'+host+'.dataset.status==="ready"&&'+host+'.dataset.sourceRevision==='+receipt+'?.revision&&'+receipt+'?.viewport[2]===devicePixelRatio',"Committed native control "+id,360);}
      catch(error){console.error("Native control commit diagnostic",await evalJS('(()=>({host:{...'+host+'?.dataset},viewport:[innerWidth,innerHeight,devicePixelRatio],receipt:'+receipt+',sourceError:document.body.__studioCanvasBackdropError,resizePending:window.__dashboardWebGPU?.resizePending,outputLattice:window.__dashboardWebGPU?.outputLattice}))()'));throw error;}
    };
    const density=async value=>{
      await cmd("Emulation.setDeviceMetricsOverride",{width:960,height:720,deviceScaleFactor:value,mobile:false});
      await until("devicePixelRatio==="+value,"Canvas emulated density "+value);
      // CDP density-only emulation can omit the real viewport notification.
      // Use the production resize event, then require the committed GPU receipt.
      await evalJS('window.dispatchEvent(new Event("resize"))');
      await until(receipt+'?.viewport[2]==='+value+'&&window.__dashboardWebGPU?.resizePending!==true',"Canvas GPU source at density "+value,360);
    };
    const choice=async (category,id=category)=>{
      await evalJS('document.querySelector("[data-control-choice='+category+']").click()');
      if(id!==category){
        await until('!!document.querySelector("#canvas-control-specific [data-control-variant='+id+']")',"Control variant "+id);
        await evalJS('document.querySelector("#canvas-control-specific [data-control-variant='+id+']").click()');
      }else await evalJS('document.querySelector("#canvas-control-specific [data-control-variant='+id+']")?.click()');
      await ready(id);
    };
    const proof=compare=>evalJS(host+'.__controlProof({compare:'+compare+'})');
    const results=[],sourceProbes=[];
    async function probe(label){
      const r=await evalJS(host+'.__controlProof({sourceProbe:true})');
      assert.equal(r.sourceProbe.sampling,"original-texel-linear-light");
      assert.equal(r.sourceProbe.channels,28);
      // The compositor stores f32 shader results in an RGBA16Float scene.
      // One binary16 ULP near white plus f32 coordinate error is allowed;
      // the package continues using binary64 source operands.
      assert.ok(r.sourceProbe.maxDelta<=.001,label+" source mismatch "+JSON.stringify(r.sourceProbe));
      sourceProbes.push({label,channels:r.sourceProbe.channels,maxDelta:r.sourceProbe.maxDelta});console.log("PASS: "+label+" source max error "+r.sourceProbe.maxDelta);
    }
    async function exact(label){
      const r=await proof(true);assert.ok(r.words>0&&r.mismatches===0,label+" "+JSON.stringify(r));results.push({label,words:r.words,pixelRatio:r.pixelRatio,phase:r.phase,scheme:r.scheme,windowActive:r.windowActive});console.log("PASS: "+label+" "+r.words+" exact presented channels");return r;
    }
    await evalJS('document.querySelector("#mosaic-canvas-study [data-backdrop=checker]").click();document.querySelector("#canvas-tool-rail [data-section=controls]").click()');
    const specimen=await evalJS('JSON.stringify(document.querySelector("[data-canvas-specimen]").__studioMosaic)');
    await choice("slider");
    let r=await exact("slider resting, 1x");await probe("checker backdrop");
    assert.ok(r.thumb&&r.pixelRatio===1&&r.windowActive&&r.scheme==="dark");
    await mouse("mouseMoved",...r.thumb);await mouse("mousePressed",...r.thumb,"left",1);
    try{
      await until('(async()=>{const r=await '+host+'.__controlProof();return r.tracking&&r.profiles.includes("slider-thumb")&&r.pose.thumbMaterial===1})()',"Lifted slider settles",360);
      r=await exact("slider held, 1x");
      await mouse("mouseMoved",r.rect[0]+r.rect[2]*.7,r.thumb[1],"left",1);
      await until('(async()=>{const r=await '+host+'.__controlProof();return r.tracking&&r.value>.6&&r.pose.thumbMaterial===1})()',"Real slider drag",360);
      r=await exact("slider dragged, 1x");
    }finally{await mouse("mouseReleased",r.thumb[0],r.thumb[1],"left",0);}
    // The UIKit lens is an explicit motion profile, not a qualified optical
    // parity assertion. Test the real pointer-driven lift and travel.
    await choice("segmented","glass-segmented");
    const lensRest=await proof(false);
    assert.equal(lensRest.segmentLensProfile,"uikit-motion-preview");
    assert.equal(lensRest.selected,0);assert.equal(lensRest.lensPose.height,40);
    const lensStart=lensRest.thumb,lensEnd=[lensRest.rect[0]+lensRest.rect[2]*5/6,lensRest.rect[1]+lensRest.rect[3]/2];
    await mouse("mouseMoved",...lensStart);await mouse("mousePressed",...lensStart,"left",1);
    try{
      await until('(async()=>{const p=await '+host+'.__controlProof();return p.tracking&&p.selected===0&&p.lensPose.height===56&&p.lensPose.progress===1})()',"UIKit lens lifts before dragging",360);
      await mouse("mouseMoved",...lensEnd,"left",1);
      await until('(async()=>{const p=await '+host+'.__controlProof();return p.tracking&&p.selected===0&&p.lensPose.center>'+JSON.stringify(lensRest.lensPose.center+ lensRest.rect[2]/2)+'})()',"UIKit lens travels while original selection remains committed",360);
    }finally{await mouse("mouseReleased",...lensEnd,"left",0);}
    await until('(async()=>{const p=await '+host+'.__controlProof();return !p.tracking&&p.selected===2&&p.lensPose.height===40&&p.lensPose.progress===0})()',"UIKit lens settles at third segment",360);
    assert.equal(await evalJS(host+'.dataset.value'),"2");
    await choice("toggle");
    r=await exact("ordinary toggle resting, 1x");
    const hold=async label=>{
      const p=await proof(false);assert.ok(p.thumb,label+" has thumb");
      await mouse("mouseMoved",...p.thumb);await mouse("mousePressed",...p.thumb,"left",1);
      try{
        await until('(async()=>{const r=await '+host+'.__controlProof();return r.pressed&&r.profiles.includes("slider-thumb")&&r.pose.thumbMaterial===1})()',label+" lifted",360);
        await exact(label);
      }finally{await mouse("mouseReleased",...p.thumb,"left",0);}
    };
    await hold("ordinary toggle held, 1x");
    await density(2);
    await choice("toggle","glass-toggle");
    await evalJS('document.querySelector("#canvas-material-toggles [data-glass-choice=scheme][data-glass-value=light]").click()');
    await until(host+'.dataset.scheme==="light"&&'+host+'.dataset.status==="ready"',"Light control scheme",360);
    r=await exact("glass toggle light, 2x");assert.equal(r.pixelRatio,2);
    await hold("glass toggle light held, 2x");
    await evalJS('document.querySelector("#canvas-material-toggles [data-glass-choice=active][data-glass-value=false]").click()');
    await until(host+'.dataset.windowActive==="false"&&'+host+'.dataset.status==="ready"',"Inactive control activity",360);
    r=await exact("glass toggle light inactive, 2x");assert.equal(r.windowActive,false);
    await until('document.querySelector("[data-canvas-specimen]").dataset.canvasGlassScheme==="light"&&document.querySelector("[data-canvas-specimen]").dataset.canvasGlassActivity==="inactive"',"Shared state reaches the specimen");
    const sharedSpecimen=JSON.parse(await evalJS('JSON.stringify(document.querySelector("[data-canvas-specimen]").__studioMosaic)')),originalSpecimen=JSON.parse(specimen);
    assert.deepEqual(sharedSpecimen.glass,{...originalSpecimen.glass,scheme:"light",active:false});
    assert.ok(await evalJS('!document.querySelector(".canvas-native-control-settings")&&document.querySelectorAll("#canvas-material-toggles [data-glass-choice]").length===4'),"Only shared appearance and activity panels");

    const previous=r.sourceRevision;
    assert.ok(await evalJS('(()=>{const h='+host+';document.querySelector("#mosaic-canvas-study [data-backdrop=bands]").click();document.querySelector("#mosaic-canvas-study [data-backdrop=gradient]").click();return h.dataset.status==="loading"&&h.querySelector(".canvas-control-preview-content").style.visibility==="hidden"})()'),"New source immediately hides stale control");
    await until(host+'.dataset.status==="ready"&&'+host+'.dataset.sourceRevision!=='+JSON.stringify(previous)+'&&'+host+'.dataset.sourceRevision==='+receipt+'?.revision&&document.body.dataset.canvasBackdrop==="gradient"',"Latest backdrop commits",360);
    r=await exact("rapid backdrop replacement, 2x");
    assert.equal(await evalJS(receipt+'.veil'),null,"Custom authored backdrop must not acquire default veil");await probe("gradient backdrop");
    // The original wallpaper is still full resolution and uses the same
    // authored veil and cover mapping reported by the compositor.
    await density(1);
    await evalJS('document.querySelector("#mosaic-canvas-study [data-backdrop=photo]").click();document.querySelector("#canvas-tool-rail [data-section=controls]").click()');
    await choice("toggle");
    const defaultProof=await proof(false),defaultReceipt=await evalJS(receipt);
    assert.deepEqual(defaultProof.sourceSize,[2400,1600]);
    assert.deepEqual(defaultReceipt.veil.rgb,[19,20,21]);assert.equal(defaultReceipt.veil.opacity,Math.fround(.12));
    assert.deepEqual(defaultProof.sourceStep,[defaultReceipt.rect[2]/2400,defaultReceipt.rect[3]/1600]);
    assert.deepEqual(defaultProof.sourceOrigin,[defaultReceipt.rect[0]+defaultProof.sourceStep[0]/2,defaultReceipt.rect[1]+defaultProof.sourceStep[1]/2]);await probe("default photo and veil");
    // The single oversized original is admitted only at its explicitly
    // authorized near-limit lattice, shared by both rendering paths.
    await evalJS('document.querySelector(".canvas-wallpaper-card[aria-label=\\\"Misty fjord coastal village\\\"]").click()');
    await until(host+'.dataset.status==="ready"&&'+host+'.dataset.sourceSize==="3700x3333"&&'+host+'.dataset.sourceRevision==='+receipt+'?.revision',"Downsampled fjord Controls source",600);
    const fjord=await proof(false),fjordReceipt=await evalJS(receipt);
    assert.deepEqual(fjord.sourceSize,[3700,3333]);
    assert.deepEqual(fjordReceipt.sourceSize,[3700,3333]);
    assert.equal(fjordReceipt.sampling,"downsampled-texel-linear-light");
    assert.deepEqual(fjord.sourceStep,[fjordReceipt.rect[2]/3700,fjordReceipt.rect[3]/3333]);
    assert.equal(fjordReceipt.veil,null);
    console.log("PASS: original fjord admitted at shared 3700x3333 Controls lattice");
    console.log("PASS: mounted Controls optical parity, real held/dragged controls, independent settings, synchronized authored backdrop and Retina lattice "+JSON.stringify({results,sourceProbes}));
  }else if(process.env.DOFINANCES_SMOKE_TARGET==="canvas-controls"){
    const dockAlignment='(()=>{const z=document.getElementById("canvas-view-tools"),r=id=>document.getElementById(id).getBoundingClientRect(),q=[r("canvas-zoom-panel"),r("canvas-scale-panel"),z.querySelector(".canvas-grid-segments").getBoundingClientRect(),r("canvas-bottom-tint")],f=r("canvas-header-reset"),a=[...document.querySelectorAll("#canvas-material-toggles .canvas-glass-segments")].map(n=>n.getBoundingClientRect()),center=x=>x.left+x.width/2,gaps=q.slice(1).map((x,i)=>x.left-q[i].right);return {gaps,spread:Math.max(...gaps)-Math.min(...gaps),baseline:Math.max(...q.map(x=>Math.abs(x.bottom-q[0].bottom))),axis:Math.max(...[q[3],...a].map(x=>Math.abs(center(x)-center(f)))),left:Math.abs(q[0].left-z.getBoundingClientRect().left),right:Math.abs(q[3].right-z.getBoundingClientRect().right),styles:[...["canvas-zoom-panel","canvas-scale-panel","canvas-bottom-tint"].map(id=>getComputedStyle(document.getElementById(id))),getComputedStyle(z.querySelector(".canvas-grid-segments"))].map(s=>[s.backgroundColor,s.borderTopWidth,s.borderRadius])}})()';
    const origin=process.env.STUDIO_PREVIEW_ORIGIN||"https://stu.dofinances.com";
    await cmd("Emulation.setDeviceMetricsOverride",{width:1280,height:844,deviceScaleFactor:1,mobile:false});
    await cmd("Page.navigate",{url:origin+"/canvas?"+gpuQuery+"release="+(process.env.GITHUB_SHA||Date.now())});
    await until('!!document.getElementById("canvas-viewport")',"Canvas controls mount");
    if(process.env.DOFINANCES_SMOKE_REQUIRE_GPU==="1")await waitGPU("Canvas WebGPU",360);
    const point=selector=>evalJS('(()=>{const r=document.querySelector('+JSON.stringify(selector)+').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()');
    const click=async p=>{await mouse("mouseMoved",p.x,p.y);await mouse("mousePressed",p.x,p.y,"left",1);await mouse("mouseReleased",p.x,p.y,"left",0);};
    const camera=()=>evalJS('(()=>{const v=document.getElementById("canvas-viewport"),s=document.querySelector("[data-canvas-specimen]");return {x:+v.dataset.panX,y:+v.dataset.panY,z:+v.dataset.zoom,scale:s.__studioMosaic.fields.scale,selected:v.dataset.selected==="true",cursor:getComputedStyle(v).cursor}})()');
    await evalJS('document.getElementById("canvas-header-reset").click()');
    await until('document.getElementById("canvas-viewport").dataset.zoom==="1"',"Reset ready");
    const refreshGlyph=await evalJS('(()=>{const b=document.getElementById("canvas-header-reset"),s=b.querySelector("svg"),o=document.querySelector("#studio-preview-toggle svg"),r=s.getBBox(),a=o.getBBox(),paths=s.querySelectorAll("path"),arc=paths[0],head=paths[1],len=arc.getTotalLength(),tip=arc.getPointAtLength(len),corner=head.getPointAtLength(4.44444444),rect=b.getBoundingClientRect(),sr=s.getBoundingClientRect(),ar=o.getBoundingClientRect();return {bounds:[r.x,r.y,r.width,r.height],clamp:[a.width,a.height],pathCount:paths.length,tail:[arc.getPointAtLength(0).x,arc.getPointAtLength(0).y],circleError:Math.max(...Array.from({length:61},(_,i)=>{const p=arc.getPointAtLength(Math.PI*8*1.4*i/60);return Math.abs(Math.hypot(p.x-12,p.y-12)-8)})),join:Math.hypot(tip.x-corner.x,tip.y-corner.y),head:head.getAttribute("d"),stroke:[parseFloat(getComputedStyle(s).strokeWidth),parseFloat(getComputedStyle(o).strokeWidth)],frame:[sr.width,sr.height,ar.width,ar.height],centering:[Math.abs(sr.x+sr.width/2-rect.x-rect.width/2),Math.abs(sr.y+sr.height/2-rect.y-rect.height/2)]}})()');
    assert.equal(refreshGlyph.pathCount,2);
    assert.ok(refreshGlyph.tail.every((v,i)=>Math.abs(v-[12-8*Math.cos(Math.PI/10),12+8*Math.sin(Math.PI/10)][i])<.001),"Approved 18-degree tail trim");
    assert.ok(refreshGlyph.bounds.every((v,i)=>Math.abs(v-[4,4,16,16][i])<.01),"Refresh path fits the sidebar glyph clamp, "+JSON.stringify(refreshGlyph));
    assert.deepEqual(refreshGlyph.clamp,[18,16]);assert.deepEqual(refreshGlyph.frame,[18,18,18,18]);
    assert.ok(Math.abs(refreshGlyph.stroke[0]-1.9)<.001&&Math.abs(refreshGlyph.stroke[1]-1.75)<.001,"Optically compensated stroke: "+JSON.stringify(refreshGlyph.stroke));
    assert.equal(refreshGlyph.head,"M4 4v4.44444444h4.44444444");
    assert.ok(refreshGlyph.circleError<.03&&refreshGlyph.join<.01&&refreshGlyph.centering.every(x=>x<.01),"Circular arc, connected orthogonal arrowhead and centered glyph: "+JSON.stringify(refreshGlyph));
    const refreshPoint=await point("#canvas-header-reset");await click(refreshPoint);
    assert.equal(await evalJS('document.querySelector("#canvas-header-reset svg").style.transform'),"rotate(-360deg)","Pointer reset rotates only its arrow");
    await click(refreshPoint);
    assert.equal(await evalJS('document.querySelector("#canvas-header-reset svg").style.transform'),"rotate(-720deg)","Rapid reset retargets rather than restarting");
    await cmd("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"reduce"}]});
    await until('document.querySelector("#canvas-header-reset svg").style.transform===""',"Motion preference clears the accumulated angle");
    await click(refreshPoint);assert.equal(await evalJS('getComputedStyle(document.querySelector("#canvas-header-reset svg")).transform'),"none","Reduced-motion reset remains immediate");
    assert.equal(await evalJS('document.querySelector("#canvas-header-reset svg").style.transform'),"");
    await cmd("Emulation.setEmulatedMedia",{features:[]});await pause(180);
    const outside=await evalJS('(()=>{const r=document.getElementById("canvas-viewport").getBoundingClientRect();return {x:r.left+5,y:r.top+5}})()');
    await mouse("mouseMoved",outside.x,outside.y);await mouse("mousePressed",outside.x,outside.y,"left",1);await mouse("mouseMoved",outside.x+35,outside.y+20,"left",1);await mouse("mouseReleased",outside.x+35,outside.y+20,"left",0);
    await cmd("Input.dispatchMouseEvent",{type:"mouseWheel",x:outside.x,y:outside.y,deltaX:0,deltaY:-120});await pause(100);
    assert.deepEqual([(await camera()).x,(await camera()).y,(await camera()).z,(await camera()).selected],[0,0,1,false]);
    let p=await point("[data-canvas-specimen]");
    await mouse("mouseMoved",p.x,p.y);await until('document.getElementById("canvas-viewport").dataset.objectCursor==="pointer"',"Unselected pointer cursor");
    await cmd("Input.dispatchMouseEvent",{type:"mouseWheel",x:p.x,y:p.y,deltaX:0,deltaY:-120});
    await until('+document.getElementById("canvas-viewport").dataset.zoom>1.2',"Inside wheel zoom");
    assert.equal((await camera()).selected,false);
    await click(p);await until('document.activeElement?.classList.contains("canvas-inline-text-editor")',"Text focus");
    assert.equal(await evalJS('document.querySelectorAll(".canvas-corner-thumb").length'),8);
    assert.equal(await evalJS('document.querySelector(".canvas-object-box").hidden'),false);
    await evalJS('document.activeElement.select()');await cmd("Input.insertText",{text:"Canvas edit"});
    await until('document.querySelector("[data-canvas-specimen]").textContent==="Canvas edit"',"Native typing updates specimen");
    await evalJS('document.activeElement.blur()');
    // The invisible 7px drag band follows the visible box at the current zoom.
    const boxPoints=await evalJS('(()=>{const r=document.querySelector(".canvas-object-box").getBoundingClientRect(),x=(r.left+r.right)/2,y=(r.top+r.bottom)/2;return {inside:[{x:r.left-5,y},{x:r.right+5,y},{x,y:r.top-5},{x,y:r.bottom+5}],outside:{x:r.left-9,y}}})()');
    for(const [i,q] of boxPoints.inside.entries()){if(i<2)q.y+=18;else q.x+=18;await mouse("mouseMoved",q.x,q.y);await until('document.getElementById("canvas-viewport").dataset.objectCursor==="grab"',"Open grab cursor in extended margin");}
    await mouse("mouseMoved",boxPoints.outside.x,boxPoints.outside.y);
    await until('document.getElementById("canvas-viewport").dataset.objectCursor==="default"',"Outside drag margin remains default");
    const beforeDrag=await camera(),margin=boxPoints.inside[0];
    await mouse("mouseMoved",margin.x,margin.y);await mouse("mousePressed",margin.x,margin.y,"left",1);await mouse("mouseMoved",margin.x+20,margin.y+12,"left",1);
    await until('getComputedStyle(document.getElementById("canvas-viewport")).cursor==="grabbing"',"Extended margin initiates drag");
    await mouse("mouseReleased",margin.x+20,margin.y+12,"left",0);
    await until('Math.abs(+document.getElementById("canvas-viewport").dataset.panX-'+(beforeDrag.x+20)+')<1&&Math.abs(+document.getElementById("canvas-viewport").dataset.panY-'+(beforeDrag.y+12)+')<1',"Extended margin pans object");
    p=await point(".canvas-corner-thumb[data-corner=se]");
    await mouse("mouseMoved",p.x,p.y);await cmd("Input.dispatchMouseEvent",{type:"mousePressed",x:p.x,y:p.y,button:"left",buttons:1,clickCount:1,modifiers:8});await cmd("Input.dispatchMouseEvent",{type:"mouseMoved",x:p.x+60,y:p.y+45,button:"left",buttons:1,modifiers:8});await cmd("Input.dispatchMouseEvent",{type:"mouseReleased",x:p.x+60,y:p.y+45,button:"left",buttons:0,clickCount:1,modifiers:8});
    await until('document.querySelector("[data-canvas-specimen]").__studioMosaic.fields.scale>1.05',"Corner resize");
    await evalJS('document.getElementById("canvas-header-reset").click()');
    await until('(()=>{const v=document.getElementById("canvas-viewport");return +v.dataset.zoom===1&&+v.dataset.panX===0&&+v.dataset.panY===0&&document.querySelector("[data-canvas-specimen]").__studioMosaic.fields.scale===1})()',"Top reset scale and position");
    await evalJS('document.querySelector("#mosaic-canvas-study [data-backdrop=photo]").click()');
    await until('document.getElementById("studio-mosaic-drawer").dataset.section==="backdrop"&&document.getElementById("studio-mosaic-drawer").dataset.open==="true"&&!document.getElementById("studio-mosaic-drawer").hasAttribute("data-inspector-animating")&&!document.querySelector(".canvas-wallpaper-gallery").hidden',"Image opens gallery");
    const gallerySnapshot='(()=>{const g=document.querySelector(".canvas-wallpaper-gallery"),c=g.firstElementChild,s=getComputedStyle(c),r=c.getBoundingClientRect(),cards=[...g.querySelectorAll(".canvas-wallpaper-card")],xs=cards.map(n=>n.offsetLeft),ys=cards.map(n=>n.offsetTop);return {count:cards.length,x:g.scrollWidth>g.clientWidth+1,y:g.scrollHeight>g.clientHeight+1,rows:new Set(ys.slice(0,3)).size,columns:new Set(xs.slice(0,3)).size,selected:c.getAttribute("aria-pressed"),border:s.borderTopColor,padding:s.paddingTop,aspect:r.width/r.height,first:c.querySelector("img").getAttribute("src"),left:g.scrollLeft,top:g.scrollTop}})()';
    const gallery=await evalJS(gallerySnapshot);
    assert.equal(gallery.count,35);assert.ok(gallery.y&&!gallery.x&&gallery.columns===2&&gallery.aspect>1&&gallery.aspect<1.6,JSON.stringify(gallery));assert.equal(gallery.selected,"true");assert.equal(gallery.border,"rgb(255, 255, 255)");assert.equal(gallery.padding,"3px");assert.match(gallery.first,/cloud-veiled-colorful-fields/);
    const advancedSnapshot='(()=>{const label=document.querySelector(".canvas-advanced-toggle"),a=label.querySelector("input"),p=document.querySelector(".canvas-inspector-popout"),d=document.getElementById("studio-mosaic-drawer").getBoundingClientRect(),r=label.getBoundingClientRect(),s=getComputedStyle(p);return {checked:a.checked,order:a.getBoundingClientRect().left>=label.querySelector("span").getBoundingClientRect().right,bottom:d.bottom-r.bottom,right:d.right-r.right,w:p.getBoundingClientRect().width,background:s.backgroundColor,foreground:s.color,muted:getComputedStyle(label).color}})()';
    assert.ok(await evalJS('document.querySelector(".canvas-advanced-toggle").hidden&&document.querySelector(".canvas-advanced-toggle").getClientRects().length===0'),"No advanced checkbox on Backdrop");
    await evalJS('document.querySelector("#canvas-tool-rail [data-section=optics]").click()');
    const advanced=await evalJS(advancedSnapshot);
    assert.ok(advanced.order&&advanced.bottom>=0&&advanced.bottom<=14&&advanced.right>=0&&advanced.right<=14&&advanced.w<=24,JSON.stringify(advanced));
    assert.deepEqual([advanced.background,advanced.foreground,advanced.muted],["rgb(24, 24, 27)","rgb(137, 137, 147)","rgb(133, 133, 143)"]);
    await evalJS('document.querySelector(".canvas-advanced-toggle input").click()');
    assert.equal(await evalJS('document.getElementById("studio-mosaic-lab").dataset.showAdvanced'),String(!advanced.checked));
    const dock=await evalJS('(()=>{const z=document.getElementById("canvas-view-tools").getBoundingClientRect(),t=document.getElementById("canvas-bottom-tint").getBoundingClientRect();return {delta:Math.abs(z.bottom-t.bottom),right:t.right<=z.right+.5}})()');
    assert.ok(dock.delta<1&&dock.right,JSON.stringify(dock));
    const verifySwatchOutline=async(id,radius)=>{
      const result=await evalJS('(()=>{const n=document.querySelector("#'+id+' .canvas-tint-swatch"),i=n.querySelector(".canvas-picker-trigger");const read=()=>{const c=n.querySelector("span"),s=getComputedStyle(c),w=getComputedStyle(n),r=c.getBoundingClientRect();return {width:s.borderTopWidth,color:s.borderTopColor,radius:s.borderRadius,outline:w.outlineStyle,rect:[r.x,r.y,r.width,r.height],outer:w.borderTopWidth,background:w.backgroundColor}};i.blur();const rest=read();i.focus({preventScroll:true});const focused=read();i.blur();return {rest,focused,restored:read()}})()');
      assert.equal(result.rest.width,"2px");assert.equal(result.rest.color,"rgb(39, 39, 42)");assert.equal(result.rest.radius,radius);assert.equal(result.rest.outer,"0px");assert.equal(result.rest.background,"rgba(0, 0, 0, 0)");
      assert.deepEqual(result.focused,{...result.rest,color:"rgb(255, 255, 255)"},"White focus border occupies the same geometry");assert.equal(result.focused.outline,"none");
      assert.deepEqual(result.restored,result.rest,"Blur restores the grey border");
    };
    const verifyTintSwatch=async()=>{
      await verifySwatchOutline("canvas-bottom-tint","5px");
      // A viewport resize can precede its ResizeObserver notification by a frame.
      // Require the same final alignment tolerances, rather than sampling stale bounds.
      await until('(()=>{const a='+dockAlignment+';return a.spread<1&&Math.min(...a.gaps)>=0&&a.baseline<.5&&a.axis<.5&&a.left<.5&&a.right<.5})()',"Settled Canvas perimeter alignment");
      const alignment=await evalJS(dockAlignment);
      assert.ok(alignment.spread<1&&Math.min(...alignment.gaps)>=0&&alignment.baseline<.5&&alignment.axis<.5&&alignment.left<.5&&alignment.right<.5,JSON.stringify(alignment));
      assert.ok(alignment.styles.every(s=>s[0]==="rgb(9, 9, 11)"&&s[1]==="1px"&&s[2]==="7px"),JSON.stringify(alignment));
      const g=await evalJS('(()=>{const w=document.getElementById("canvas-bottom-tint"),s=w.querySelector(".canvas-tint-swatch"),c=s.querySelector("span"),r=w.getBoundingClientRect(),q=c.getBoundingClientRect();return {center:Math.abs(r.x+r.width/2-q.x-q.width/2)+Math.abs(r.y+r.height/2-q.y-q.height/2),chip:[q.width,q.height],square:r.width===r.height,focus:s.querySelector("button").getAttribute("aria-label")}})()');
      assert.ok(g.center<.5&&g.square&&g.focus==="Choose canvas tint color",JSON.stringify(g));assert.deepEqual(g.chip,[24,24]);
      return g;
    };
    const verifyBackdropHeader=async()=>{
      const read='(()=>{const h=document.getElementById("mosaic-canvas-study"),g=h.querySelector(".canvas-backdrop-segments"),w=document.getElementById("canvas-backdrop-color"),c=w.querySelector("input"),chip=w.querySelector("span"),v=w.querySelector("hr"),rail=document.querySelector("#canvas-tool-rail hr"),b=h.querySelector("[data-backdrop=color]"),s=getComputedStyle(h),vs=getComputedStyle(v),rs=getComputedStyle(rail),r=g.getBoundingClientRect(),hr=h.getBoundingClientRect(),q=w.getBoundingClientRect();return {background:s.backgroundColor,border:s.borderTopWidth,groupBackground:getComputedStyle(g).backgroundColor,hidden:w.hidden,visible:w.getClientRects().length>0,pickerCount:h.querySelectorAll("input[type=color]").length,inside:g.firstElementChild===w&&g.contains(v),left:q.right<=b.getBoundingClientRect().left,separator:[vs.borderLeftWidth,vs.borderLeftColor,vs.height],rail:[rs.borderTopWidth,rs.borderTopColor,rs.width],center:Math.abs(r.x+r.width/2-hr.x-hr.width/2),anchor:r.x+r.width/2,baseWidth:r.width,fits:q.left>=hr.left+36&&r.right<=h.querySelector("#canvas-header-reset").getBoundingClientRect().left,chip:getComputedStyle(chip).backgroundColor,disabled:c.disabled}})()';
      let v=await evalJS(read);
      assert.ok(v.pickerCount===1&&v.inside,JSON.stringify(v));
      assert.deepEqual([v.background,v.border,v.groupBackground],["rgba(0, 0, 0, 0)","0px","rgb(39, 39, 42)"]);
      const baseline=v;
      await evalJS('document.querySelector("#mosaic-canvas-study [data-backdrop=color]").click()');
      v=await evalJS(read);
      assert.equal(v.anchor,baseline.anchor,"Fill extension cannot move the center console");assert.equal(v.baseWidth,baseline.baseWidth);
      assert.ok(!v.hidden&&v.visible&&!v.disabled&&v.left&&v.fits&&v.center<1,JSON.stringify(v));
      assert.deepEqual(v.separator,v.rail);
      await verifySwatchOutline("canvas-backdrop-color","4px");
      const tintBefore=await evalJS('document.querySelector("#canvas-bottom-tint input").value');
      await evalJS('(()=>{const c=document.querySelector("#canvas-backdrop-color input");c.value="#345678";c.dispatchEvent(new Event("input"))})()');
      await until('document.querySelector("[data-section=backdrop] input[type=color]").value==="#345678"&&document.querySelector("#canvas-backdrop-color span").style.backgroundColor==="rgb(52, 86, 120)"',"Header color updates backdrop inspector");
      assert.equal(await evalJS('document.querySelector("#canvas-bottom-tint input").value'),tintBefore);
      await evalJS('(()=>{const c=document.querySelector("[data-section=backdrop] input[type=color]");c.value="#61758c";c.dispatchEvent(new Event("input"))})()');
      assert.equal(await evalJS('document.querySelector("#canvas-backdrop-color input").value'),"#61758c");
      await evalJS('document.querySelector("#mosaic-canvas-study [data-backdrop=photo]").click()');
      v=await evalJS(read);assert.ok(v.hidden&&!v.visible&&v.disabled,JSON.stringify(v));
    };
    await verifyTintSwatch();
    await verifyBackdropHeader();
    await evalJS('(()=>{const c=document.querySelector("#canvas-bottom-tint input");c.value="#4b95d2";c.dispatchEvent(new Event("input"))})()');
    await until('document.querySelector("#canvas-bottom-tint input").value==="#4b95d2"&&document.querySelector("[data-canvas-specimen]").__studioMosaic.tint.hex==="#4b95d2"',"Bottom tint synchronizes with the specimen");
    // Use the actual shared dropdown and real GPU state transport.
    await evalJS('document.querySelector("#canvas-bottom-tint .canvas-picker-trigger").click()');
    await until('!!document.querySelector(".canvas-color-popover:not([hidden])")',"Custom tint dropdown opened");
    const activePicker='document.querySelector(".canvas-color-popover:not([hidden])")';
    await evalJS('Array.from('+activePicker+'.querySelectorAll("button")).find(n=>n.textContent==="Dual").click()');
    await evalJS('Array.from('+activePicker+'.querySelectorAll("button")).find(n=>n.textContent==="Color 2").click()');
    await evalJS('(()=>{const p='+activePicker+',n=p.querySelector("input[type=text]");n.value="#ff4000";n.dispatchEvent(new Event("input"));const a=p.querySelector(".picker-compass");a.dispatchEvent(new KeyboardEvent("keydown",{key:"ArrowUp",shiftKey:true,bubbles:true}));})()');
    await until('window.__dashboardWebGPU?.studioProjectsClock?.tintGradient?.enabled===true&&Math.abs(window.__dashboardWebGPU.studioProjectsClock.tintGradient.axis[0]-Math.PI/12)<.0001&&window.__dashboardWebGPU.studioProjectsClock.tintGradient.second[0]===1',"Dual tint reaches actual shader region lanes",240);
    await evalJS('(()=>{const p='+activePicker+',n=p.querySelector(\'input[aria-label="Boundary depth slider"]\');n.value=".25";n.dispatchEvent(new Event("input"));})()');
    await until('Math.abs(window.__dashboardWebGPU?.studioProjectsClock?.tintGradient?.axis[2]-.25)<.0001',"Tint boundary depth reaches shader");
    if(await evalJS('typeof window.__dashboardGpuControls?.clockDisplayProof==="function"')){
      const rect=await evalJS('(()=>{const r=document.querySelector("[data-canvas-specimen]").getBoundingClientRect();return [r.x,r.y,r.width,r.height]})()');
      const frame=()=>evalJS('window.__dashboardGpuControls.clockDisplayProof('+JSON.stringify(rect)+')');
      const before=await frame();
      await evalJS('(()=>{const p='+activePicker+',a=p.querySelector(".picker-compass");for(let i=0;i<12;i++)a.dispatchEvent(new KeyboardEvent("keydown",{key:"ArrowUp",shiftKey:true,bubbles:true}));})()');
      await until('Math.abs(window.__dashboardWebGPU?.studioProjectsClock?.tintGradient?.axis[0]-195*Math.PI/180)<.0001',"Reversed tint axis reaches shader");
      await pause(350);
      const after=await frame();assert.notEqual(after.digest,before.digest,"Different tint axes must change rendered GPU bytes");
    }
    await evalJS('Array.from('+activePicker+'.querySelectorAll("button")).find(n=>n.textContent==="Single").click();'+activePicker+'.querySelector(\'button[aria-label="Close color selector"]\').click()');
    await until('window.__dashboardWebGPU?.studioProjectsClock?.tintGradient?.enabled===false',"Single tint restores original material path");

    const railPaint=await evalJS('(()=>{const rail=document.getElementById("canvas-tool-rail"),style=getComputedStyle(rail);return {background:style.backgroundColor,border:style.borderTopColor,borderWidth:style.borderTopWidth,groups:[...rail.querySelectorAll(".mosaic-simple-tabs,.canvas-independent-controls,.canvas-secondary-tools")].map(n=>getComputedStyle(n).backgroundColor)}})()');
    assert.deepEqual(railPaint,{background:"rgba(0, 0, 0, 0)",border:"rgba(0, 0, 0, 0)",borderWidth:"1px",groups:["rgb(39, 39, 42)","rgb(39, 39, 42)"]},"Invisible outer rail; two independent group surfaces");
    const rail=await evalJS('Array.from(document.querySelectorAll("#canvas-tool-rail button"),n=>n.getAttribute("aria-keyshortcuts"))');
    assert.deepEqual(rail,Array.from({length:6},(_,i)=>"Meta+Shift+"+(i+1)));
    p=await point("#canvas-tool-rail button");await mouse("mouseMoved",p.x,p.y);
    await until('document.getElementById("studio-tooltip")?.hasAttribute("data-visible")',"Shared tooltip");
    assert.deepEqual(await evalJS('Array.from(document.querySelectorAll("#studio-tooltip kbd"),n=>n.textContent)'),["⌘","⇧","1"]);
    await cmd("Input.dispatchKeyEvent",{type:"keyDown",key:"!",code:"Digit1",modifiers:12});await cmd("Input.dispatchKeyEvent",{type:"keyUp",key:"!",code:"Digit1",modifiers:12});
    await until('document.getElementById("studio-mosaic-drawer").dataset.section==="tint"',"Cmd Shift 1 selects Style");
    await cmd("Input.dispatchKeyEvent",{type:"keyDown",key:"@",code:"Digit2",modifiers:12});await cmd("Input.dispatchKeyEvent",{type:"keyUp",key:"@",code:"Digit2",modifiers:12});
    await until('document.getElementById("studio-mosaic-drawer").dataset.section==="text"',"Cmd Shift 2 selects Shape");
    assert.ok(await evalJS('(()=>{const d=document.getElementById("studio-mosaic-drawer"),before=d.dataset.section;const event=new KeyboardEvent("keydown",{key:"@",code:"Digit2",ctrlKey:true,shiftKey:true,bubbles:true,cancelable:true});window.dispatchEvent(event);return !event.defaultPrevented&&d.dataset.section===before})()'),"Former Control shortcut is inactive");

    await evalJS('document.querySelector("#canvas-tool-rail [data-section=tint]").click()');
    await until('document.querySelector(".canvas-style-scale .canvas-grid-segments button")?.getClientRects().length>0',"Style scale and layout visible");
    const railGlyphs=await evalJS('(()=>Object.fromEntries(["tint","text","coe"].map(k=>{const b=document.querySelector("#canvas-tool-rail [data-section="+k+"]"),s=b.querySelector("svg");return [k,{name:b.dataset.canvasIcon,glyph:[...s.children].map(n=>n.outerHTML.replace(/<\\/[^>]+>$/,"")),stroke:s.getAttribute("stroke-width"),size:[s.getBoundingClientRect().width,s.getBoundingClientRect().height]}]})))()');
    for(const [key,expected] of Object.entries({"tint":{"name":"opacity","glyph":["<path d=\"M12 3h.01\">","<path d=\"M12 9h.01\">","<path d=\"M15 6h.01\">","<path d=\"M18 3h.01\">","<path d=\"M21 6v13a2 2 0 0 1-2 2H6\">","<path d=\"M3 12h.01\">","<path d=\"M3 18h.01\">","<path d=\"M3 6h.01\">","<path d=\"M6 15h.01\">","<path d=\"M6 3h.01\">","<path d=\"M6 9h.01\">","<path d=\"M9 12h.01\">","<path d=\"M9 6h.01\">"]},"text":{"name":"shapes","glyph":["<path d=\"M8.3 10a.7.7 0 0 1-.626-1.079L11.4 3a.7.7 0 0 1 1.198-.043L16.3 8.9a.7.7 0 0 1-.572 1.1Z\">","<rect x=\"3\" y=\"14\" width=\"7\" height=\"7\" rx=\"1\">","<circle cx=\"17.5\" cy=\"17.5\" r=\"3.5\">"]},"coe":{"name":"box-dashed","glyph":["<path d=\"M12 12v3\">","<path d=\"M12 22v-3\">","<path d=\"m18.268 18.732 1.732-1a2 2 0 0 0 1-1.733V14\">","<path d=\"M20.7 7 18 8.552\">","<path d=\"M21 10V8a2 2 0 0 0-1-1.73l-1.732-1\">","<path d=\"M3 10V8a2 2 0 0 1 1-1.73l1.732-1\">","<path d=\"M3.3 7 6 8.552\">","<path d=\"m5.732 18.732-1.732-1A2 2 0 0 1 3 16v-2\">","<path d=\"m9.268 20.732 1.732 1a2 2 0 0 0 2-.002l1.732-.998\">","<path d=\"m9.268 3.27 1.732-1a2 2 0 0 1 2 0l1.732 1\">","<path d=\"m9.468 10.54 2.533 1.462 2.533-1.463\">"]}})){const actual=railGlyphs[key];assert.equal(actual.name,expected.name);assert.deepEqual(actual.glyph,expected.glyph);assert.equal(actual.stroke,"1.7");assert.deepEqual(actual.size,[18,18]);}
    const perimeter=await evalJS('(()=>{const t=document.getElementById("canvas-material-toggles"),r=document.getElementById("canvas-header-reset").getBoundingClientRect(),p=[...t.children],a=p[0].getBoundingClientRect(),b=p[1].getBoundingClientRect(),s=document.querySelector("#canvas-scale-panel input"),regular=document.querySelector("[data-glass-value=regular] svg rect"),identity=document.querySelector("[data-glass-value=identity] svg"),clear=document.querySelector("[data-glass-value=clear] svg rect");return {panels:p.length,vertical:p.every(n=>getComputedStyle(n).flexDirection==="column"&&n.children.length===2),aligned:Math.abs(a.x+a.width/2-r.x-r.width/2)<1&&Math.abs(b.x+b.width/2-r.x-r.width/2)<1&&a.top>r.bottom&&b.top>a.bottom,external:!t.closest("#studio-mosaic-drawer")&&!s.closest("#studio-mosaic-drawer"),noEntry:!document.querySelector("input[aria-label=\\\"Scale value\\\"]"),noTip:s.hasAttribute("data-studio-tooltip-disabled")&&!s.title,regular:regular.getAttribute("fill")==="#fff"&&+regular.getAttribute("fill-opacity")===.2,identity:identity.children.length===1&&identity.firstElementChild.getAttribute("stroke-dasharray")==="9 6"&&identity.firstElementChild.getAttribute("rx")===clear.getAttribute("rx")}})()');
    assert.deepEqual(perimeter,{panels:2,vertical:true,aligned:true,external:true,noEntry:true,noTip:true,regular:true,identity:true});
    const tick=await evalJS('(()=>{const r=document.querySelector("#canvas-scale-panel input").getBoundingClientRect(),t=document.querySelector(".canvas-scale-tick").getBoundingClientRect();return Math.abs(t.x+t.width/2-(r.x+9+(r.width-18)*.75/2.75))})()');
    assert.ok(tick<.5,"Scale detent uses exact thumb-center travel");
    const scalePoint=await evalJS('(()=>{const r=document.querySelector("#canvas-scale-panel input").getBoundingClientRect();return {x:r.left+9+(r.width-18)*(1.15-.25)/2.75,y:r.y+r.height/2}})()');
    await click(scalePoint);
    await until('Number(document.querySelector("#canvas-scale-panel input").value)===1',"Scale pointer snaps at the single native-size tick");

    // Grid values are self-labeling; no delegated hover/focus tooltip.
    for(const n of [1,2,3]){
      const selector='.canvas-grid-segments button[data-grid="'+n+'"]';
      const q=await point(selector);await mouse("mouseMoved",q.x,q.y);await pause(220);
      assert.ok(await evalJS('(()=>{const b=document.querySelector('+JSON.stringify(selector)+');return !document.getElementById("studio-tooltip").hasAttribute("data-visible")&&!b.hasAttribute("title")&&!b.hasAttribute("aria-describedby")})()'),"Grid "+n+" has no hover tooltip");
    }
    await pause(200);
    const activeRail=await evalJS('(()=>{const b=document.querySelector("#canvas-tool-rail button[aria-pressed=true]"),s=getComputedStyle(b);return {background:s.backgroundColor,border:s.borderTopColor,width:s.borderTopWidth}})()');
    assert.deepEqual(activeRail,{background:"rgb(81, 81, 88)",border:"rgba(0, 0, 0, 0.1)",width:"1px"});
    await cmd("Input.dispatchKeyEvent",{type:"keyDown",key:"+",code:"Equal",modifiers:12});await cmd("Input.dispatchKeyEvent",{type:"keyUp",key:"+",code:"Equal",modifiers:12});
    await until('+document.getElementById("canvas-viewport").dataset.zoom>1',"Cmd Plus");
    await cmd("Input.dispatchKeyEvent",{type:"keyDown",key:"-",code:"Minus",modifiers:4});await cmd("Input.dispatchKeyEvent",{type:"keyUp",key:"-",code:"Minus",modifiers:4});
    await until('+document.getElementById("canvas-viewport").dataset.zoom===1',"Cmd Minus");
    assert.ok(await evalJS('(()=>{const v=document.getElementById("canvas-viewport"),before=v.dataset.zoom;const event=new KeyboardEvent("keydown",{key:"+",code:"Equal",ctrlKey:true,shiftKey:true,bubbles:true,cancelable:true});window.dispatchEvent(event);return !event.defaultPrevented&&v.dataset.zoom===before})()'),"Former Control zoom shortcut is inactive");

    p=await point("#canvas-header-reset");await mouse("mouseMoved",p.x,p.y);
    await until('document.getElementById("studio-tooltip")?.hasAttribute("data-visible")',"Reset tooltip");
    assert.equal(await evalJS('document.querySelectorAll("#studio-tooltip kbd").length'),0);

    // Finish tooltip checks before moving a native scrolling surface;
    // tooltip dismissal on scroll is intentional.
    await evalJS('document.querySelector("#mosaic-canvas-study [data-backdrop=photo]").click()');
    await until('document.getElementById("studio-mosaic-drawer").dataset.section==="backdrop"&&document.getElementById("studio-mosaic-drawer").dataset.open==="true"&&!document.getElementById("studio-mosaic-drawer").hasAttribute("data-inspector-animating")',"Side gallery reopened");
    const galleryPoint=await point(".canvas-wallpaper-gallery");
    await cmd("Input.dispatchMouseEvent",{type:"mouseWheel",x:galleryPoint.x,y:galleryPoint.y,deltaX:0,deltaY:180});
    await until('('+gallerySnapshot+').top>0&&('+gallerySnapshot+').left===0',"Side wallpaper gallery scrolls vertically");
    if(origin.startsWith("https://")){
      const urls=await evalJS('Array.from(document.querySelectorAll(".canvas-wallpaper-card img"),n=>n.src)');
      for(let i=0;i<urls.length;i+=5)await Promise.all(urls.slice(i,i+5).map(async url=>{const r=await fetch(url,{method:"HEAD"});assert.ok(r.ok&&r.headers.get("content-type")?.startsWith("image/"),url+" "+r.status);}));
      await evalJS('document.querySelector("#mosaic-canvas-study [data-backdrop=photo]").click();document.querySelectorAll(".canvas-wallpaper-card")[1].click()');
      await until('document.getElementById("mosaic-canvas-backdrop").getAttribute("data-glass-paint")==="scene"&&document.getElementById("mosaic-canvas-backdrop").src===document.querySelectorAll(".canvas-wallpaper-card img")[1].src&&document.getElementById("mosaic-canvas-backdrop").complete',"Selected source decoded");
    }
    await cmd("Emulation.setDeviceMetricsOverride",{width:390,height:844,deviceScaleFactor:1,mobile:true});await pause(150);
    await evalJS('document.querySelector("#mosaic-canvas-study [data-backdrop=photo]").click()');
    await until('document.getElementById("studio-mosaic-drawer").dataset.section==="backdrop"&&!document.getElementById("studio-mosaic-drawer").hasAttribute("data-inspector-animating")',"Mobile gallery opens");
    const mobile=await evalJS('(()=>{const d=document.getElementById("studio-mosaic-drawer"),z=document.getElementById("canvas-view-tools").getBoundingClientRect(),t=document.getElementById("canvas-bottom-tint").getBoundingClientRect();return {page:document.documentElement.scrollWidth<=innerWidth,drawer:d.scrollWidth<=d.clientWidth+1,aligned:Math.abs(z.bottom-t.bottom)<1&&Math.abs(t.right-z.right)<1}})()');
    assert.ok(Object.values(mobile).every(Boolean),JSON.stringify(mobile));
    const mobileGallery=await evalJS(gallerySnapshot);
    await verifyTintSwatch();
    await verifyBackdropHeader();
    assert.ok(mobileGallery.x&&!mobileGallery.y&&mobileGallery.rows===3&&mobileGallery.columns===1&&mobileGallery.aspect>1.3&&mobileGallery.aspect<1.36,JSON.stringify(mobileGallery));
    assert.ok(await evalJS('document.querySelector(".canvas-advanced-toggle").hidden&&document.querySelector(".canvas-advanced-toggle").getClientRects().length===0'));
    const mobilePoint=await point(".canvas-wallpaper-gallery");
    await cmd("Input.dispatchMouseEvent",{type:"mouseWheel",x:mobilePoint.x,y:mobilePoint.y,deltaX:0,deltaY:180});
    await until('('+gallerySnapshot+').left>0&&('+gallerySnapshot+').top===0',"Bottom wallpaper gallery scrolls horizontally");
    // Gallery selection is immediate and navigation belongs to the inspector rail.
    await evalJS('document.querySelector("#canvas-tool-rail [data-section=text]").click();document.querySelector("#mosaic-canvas-study [data-backdrop=photo]").click()');
    await until('document.getElementById("studio-mosaic-drawer").dataset.section==="backdrop"&&!document.getElementById("studio-mosaic-drawer").hasAttribute("data-inspector-animating")',"Gallery visible");
    assert.equal(await evalJS('document.querySelectorAll("[data-gallery-action]").length'),0);
    await evalJS('document.querySelectorAll(".canvas-wallpaper-card")[1].click()');
    await until('document.querySelectorAll(".canvas-wallpaper-card")[1].getAttribute("aria-pressed")==="true"&&document.body.dataset.canvasBackdrop==="photo"',"Immediate wallpaper selection");
    await evalJS('document.querySelector("#canvas-tool-rail [data-section=text]").click()');
    await until('document.getElementById("studio-mosaic-drawer").dataset.section==="text"',"Leave gallery through rail");
    await evalJS('document.querySelector("#mosaic-canvas-study [data-backdrop=photo]").click()');
    for(const [width,height,mobile] of [[320,568,true],[375,812,true],[430,932,true],[768,900,false],[844,390,true],[1280,844,false],[1600,900,false]]){
      await cmd("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile});
      await until("innerWidth==="+width+"&&innerHeight==="+height,"Canvas viewport "+width+"x"+height);
      await verifyTintSwatch();
      await verifyBackdropHeader();
      await evalJS('document.querySelector("#mosaic-canvas-study [data-backdrop=photo]").click()');
      await verifyTintSwatch();
      await evalJS('document.querySelector("#mosaic-canvas-study [data-backdrop=photo]").click()');
      await verifyTintSwatch();
    }
    console.log("PASS: Canvas object selection, gated zoom and drag, inline editing, anchored resize, reset, 35-image gallery, tooltip shortcuts, advanced checkbox and aligned tint");
  }else if(process.env.DOFINANCES_SMOKE_TARGET==="themes-lp26"){
    const origin=process.env.STUDIO_PREVIEW_ORIGIN||"https://stu.dofinances.com";
    for(const [width,height,density,mobile] of [[900,720,1,false],[1600,900,1,false],[390,844,3,true]]){
      await cmd("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:density,mobile});
      await cmd("Emulation.setTouchEmulationEnabled",{enabled:mobile,maxTouchPoints:2});
      await cmd("Page.navigate",{url:origin+"/themes?"+gpuQuery+"release="+(process.env.GITHUB_SHA||Date.now())+"&viewport="+width+"x"+height+"x"+density});
      // Software WebGPU can take longer to compile and prove the first
      // large offscreen frame. Keep every optical/readback assertion intact.
      await waitGPU("Themes LP26 real GPU "+width,offscreen?360:130);
      await until('window.__dofPublicRouter?.state==="themes"&&window.__dashboardWebGPU?.themesLP26?.activeSurfaces?.length===3&&window.__dashboardWebGPU?.projectTitleMask?.coverage>0',"Themes package and geometry "+width);
      const a=await evalJS('window.__dashboardWebGPU.themesLP26');
      assert.deepEqual([...a.activeSurfaces].sort(),["back","clock","hero-and-icon"]);
      await until('window.__dashboardWebGPU?.themesLP26?.detailSource?.ready===true',"Themes correct artwork GPU source");
      assert.equal(await evalJS('window.__dashboardWebGPU.themesLP26.detailSource.owner'),"bootscript");
      assert.ok(a.qualified&&/^[a-f0-9]{40}$/.test(a.sourceCommit));
      assert.equal(a.backend,"linked-package-wgsl");
      assert.deepEqual(await evalJS("window.__dashboardWebGPU.errors"),[]);
      assert.ok(await evalJS('document.querySelector("[data-project-detail-clock]").hasAttribute("data-glass-text-ready")'));
      assert.ok(await evalJS('document.querySelector("[data-project-detail-hero]").getBoundingClientRect().width>0'));
      if(offscreen){
        await until("window.__dashboardWebGPU?.offscreenRouteFrames>0","Themes actual route attachment");
        const proof=await evalJS("window.__dashboardGpuControls.routeTitlePixelProof()");
        assert.ok(proof.coverage>0&&proof.partial>0,JSON.stringify(proof));
      }
      await evalJS('document.querySelectorAll(".project-detail-nav-button")[1].click()');
      await until('location.hash==="#features"',"Themes section link");
      assert.ok(await evalJS(`!!document.querySelector('#studio-preview-sidebar a[href*="update-lp26.yml"]')`));
      console.log("PASS: qualified LP26 GPU route "+width+"x"+height+" @"+density+" "+a.version);
    }
  }else if(process.env.DOFINANCES_SMOKE_TARGET==="topbar"){
    const dockAlignment='(()=>{const z=document.getElementById("canvas-view-tools"),r=id=>document.getElementById(id).getBoundingClientRect(),q=[r("canvas-zoom-panel"),r("canvas-scale-panel"),z.querySelector(".canvas-grid-segments").getBoundingClientRect(),r("canvas-bottom-tint")],f=r("canvas-header-reset"),a=[...document.querySelectorAll("#canvas-material-toggles .canvas-glass-segments")].map(n=>n.getBoundingClientRect()),center=x=>x.left+x.width/2,gaps=q.slice(1).map((x,i)=>x.left-q[i].right);return {gaps,spread:Math.max(...gaps)-Math.min(...gaps),baseline:Math.max(...q.map(x=>Math.abs(x.bottom-q[0].bottom))),axis:Math.max(...[q[3],...a].map(x=>Math.abs(center(x)-center(f)))),left:Math.abs(q[0].left-z.getBoundingClientRect().left),right:Math.abs(q[3].right-z.getBoundingClientRect().right),styles:[...["canvas-zoom-panel","canvas-scale-panel","canvas-bottom-tint"].map(id=>getComputedStyle(document.getElementById(id))),getComputedStyle(z.querySelector(".canvas-grid-segments"))].map(s=>[s.backgroundColor,s.borderTopWidth,s.borderRadius])}})()';
    const origin=process.env.STUDIO_PREVIEW_ORIGIN||"https://stu.dofinances.com";
    // Canvas owns the compact picker and persists the same material model.
    await cmd("Page.navigate",{url:origin+"/canvas?release="+(process.env.GITHUB_SHA||Date.now())});
    await until('!!document.getElementById("canvas-theme-panel")&&!!document.getElementById("canvas-text-panel")',"Canvas compact controls");
    await evalJS('document.querySelector("#canvas-tool-rail [data-section=tint]").click()');
    await evalJS('document.querySelector("#canvas-bottom-tint .canvas-picker-trigger").click()');
    assert.ok(await evalJS("(()=>{const p=document.querySelector(\".canvas-color-popover:not([hidden])\"),f=p.querySelector('input[aria-label=\"Hexadecimal color\"]');f.focus();f.value=\"123abc\";f.dispatchEvent(new Event(\"input\"));f.blur();const a=p.querySelector('input[aria-label=\"Alpha slider\"]');a.value=\".5\";a.dispatchEvent(new Event(\"input\"));const family=document.querySelector(\".canvas-inspector-field select\");family.value=\"Georgia\";family.dispatchEvent(new Event(\"change\"));return true;})()"));
    await until('document.querySelector("[data-canvas-specimen]").__studioMosaic?.rgba[3]===.5&&getComputedStyle(document.querySelector("[data-canvas-specimen]")).fontFamily==="Georgia"',"Tint, opacity and font family reach specimen");
    await evalJS('document.querySelector(".canvas-color-popover:not([hidden]) .canvas-tint-toggle[role=switch]").click()');
    await until('document.querySelector(".canvas-color-popover:not([hidden]) .canvas-tint-toggle").getAttribute("aria-checked")==="false"&&document.querySelector("[data-canvas-specimen]").__studioMosaic.rgba[3]===0',"Tint switch disables tint");
    await evalJS('document.querySelector(".canvas-color-popover:not([hidden]) .canvas-tint-toggle").click()');
    await until('document.querySelector(".canvas-color-popover:not([hidden]) .canvas-tint-toggle").getAttribute("aria-checked")==="true"&&document.querySelector("[data-canvas-specimen]").__studioMosaic.rgba[3]===.5',"Tint switch restores authored opacity");
    assert.deepEqual(await evalJS('document.querySelector("[data-canvas-specimen]").__studioMosaic.rgba.slice(0,3)'),[18/255,58/255,188/255]);
    await evalJS('(()=>{const n=document.querySelector("#canvas-bottom-tint input[type=color]");n.value="#abcdef";n.dispatchEvent(new Event("input"))})()');
    await until('document.querySelector(".canvas-color-popover:not([hidden]) input[type=text]")?.value==="#abcdef"&&document.querySelector("[data-canvas-specimen]").__studioMosaic.rgba[0]===171/255',"Compact tint swatch and material synchronize");
    await evalJS('(()=>{const n=document.querySelector("#canvas-bottom-tint input[type=color]");n.value="#123abc";n.dispatchEvent(new Event("input"))})()');
    await until('document.querySelector("[data-canvas-specimen]").__studioMosaic.rgba[0]===18/255',"Restore original test tint");

    await evalJS('document.querySelector(".canvas-color-popover:not([hidden]) [aria-label=\\\"Close color selector\\\"]").click()');
    await cmd("Page.reload",{ignoreCache:true});
    await until('document.querySelector("[data-canvas-specimen]")?.__studioMosaic?.rgba[3]===.5&&document.querySelector(".canvas-inspector-field select")?.value==="Georgia"',"Canvas persisted tint and font");
    await evalJS('document.querySelector(".mosaic-reset-all").click()');
    console.log("PASS: compact theme control, tint RGB/alpha, synchronized font family and reload persistence");

    // Do not bypass the real canonical URL or reuse the older saved style.
    await cmd("Page.navigate",{url:origin+"/landing-page"+(process.platform==="linux"?"?webgpu-offscreen-ci=1&glass-source-proof=1":"")});
    await until('document.readyState==="complete"&&document.body.dataset.studioTopbar==="custom"&&document.querySelector("[data-studio-projects-clock]")?.hasAttribute("data-mosaic-state")',"clean interactive landing");
    assert.equal(await evalJS('!!document.getElementById("studio-mosaic-lab")||!!document.getElementById("studio-mosaic-drawer")'),false);
    await cmd("Page.navigate",{url:origin+"/canvas"+(process.platform==="linux"?"?webgpu-offscreen-ci=1&glass-source-proof=1":"")});
    await until('document.readyState==="complete"&&!!document.getElementById("studio-mosaic-lab")&&document.body.dataset.studioCanvas==="true"',"Canvas Mosaic lab");
    assert.equal(await evalJS('!!document.getElementById("studio-topbar-lab")'),false);
    assert.equal(await evalJS('getComputedStyle(document.getElementById("global-menu")).display'),"none");
    assert.equal(await evalJS('document.getElementById("global-menu").getBoundingClientRect().height'),0);
    assert.equal(await evalJS('!!document.getElementById("studio-custom-github-position")'),false);
    await until('document.body.dataset.canvasStudy==="specimen"&&!!document.getElementById("mosaic-canvas-study")&&document.querySelector("#mosaic-canvas-backdrop[data-glass-paint=scene]")',"Canvas real authored evaluation backdrop");
    await evalJS('(()=>{document.querySelector("#mosaic-canvas-study [data-backdrop=checker]").click();})()');
    await until('document.body.dataset.canvasBackdrop==="checker"&&document.querySelector("#mosaic-canvas-backdrop[data-glass-paint=scene]")',"Canvas checkerboard scene");
    assert.equal(await evalJS('document.querySelector("[data-canvas-specimen]").textContent'),"LP 26");
    assert.equal(await evalJS('document.querySelector(".cta6-bottom-action").children.length'),1,"Canvas ships only its specimen, even in corner layout");
    assert.equal(await evalJS('!!document.querySelector("[data-studio-extra-clock],[data-studio-utility]")'),false,"No inherited corner labels or utility controls");
    await until('window.__dashboardWebGPU?.status==="ready"&&window.__dashboardWebGPU?.canvasStudy?.active&&window.__dashboardWebGPU?.canvasStudy?.drawnSquares===0&&window.__dashboardWebGPU?.canvasStudy?.specimenVisible&&window.__dashboardWebGPU?.studioProjectsClock?.coverage>0',"Actual GPU specimen without landing squares");
    assert.equal(await evalJS('document.querySelectorAll("#cta6-mosaic .cta6-tile").length'),0,"Canvas must not construct hidden landing tiles");
    assert.equal(await evalJS('document.querySelector("#studio-mosaic-lab .canvas-inspector-popout").dataset.canvasIcon'),"popout");
    assert.equal(await evalJS('document.querySelector("#studio-mosaic-lab .canvas-inspector-popout").getAttribute("aria-label")'),"Pop out inspector");
    assert.equal(await evalJS('document.querySelector("#studio-mosaic-lab .canvas-inspector-popout svg text").textContent'),"↗");
    assert.equal(await evalJS('document.querySelector("#mosaic-canvas-study [data-backdrop=checker]").getAttribute("aria-label")'),"Grid");
    await evalJS('(()=>{for(const n of document.querySelectorAll("#studio-preview-sidebar nav a[href^=\\\"/\\\"]"))n.dispatchEvent(new PointerEvent("pointerover",{bubbles:true,pointerType:"mouse"}));})()');
    await pause(200);
    assert.ok(await evalJS('!document.getElementById("studio-tooltip").hasAttribute("data-visible")'),"Sidebar navigation has no tooltip");
    assert.ok(await evalJS('(()=>{const f=document.querySelector("select[aria-label=\\\"Font family\\\"]"),s=document.getElementById("canvas-scale-panel"),l=document.querySelector("[aria-label=\\\"Specimen layout\\\"]"),row=s.parentElement;return f.closest("label")===document.getElementById("canvas-weight-panel").nextElementSibling&&row.classList.contains("canvas-style-scale")&&row.parentElement.id==="canvas-view-tools"&&!s.querySelector("input[type=number]")&&s.querySelectorAll(".canvas-scale-tick").length===1&&l===s.nextElementSibling&&[...l.querySelectorAll("button")].every(b=>b.textContent===""&&b.querySelectorAll("svg rect").length===Number(b.dataset.grid)**2&&[...b.querySelectorAll("rect")].every(r=>+r.getAttribute("rx")>0&&r.getAttribute("width")===r.getAttribute("height")));})()'),"Scale and label-free filled layout icons share the perimeter; typography ends with Weight and Font family");

    await until('window.__dashboardWebGPU?.themesLP26?.activeSurfaces?.includes("specimen")',"Canvas direct library glass");
    // Verify the actual persistent renderer receives every captured material
    // endpoint without changing geometry or rebuilding the shader.
    await evalJS('document.querySelector("#canvas-tool-rail [data-section=tint]").click()');
    await evalJS('document.querySelector("[data-shape-choice=capsule]").click();const v=document.querySelector("#canvas-shape-specific select");v.value="capsule-circular";v.dispatchEvent(new Event("change"));document.querySelector("#canvas-tool-rail [data-section=tint]").click()');
    const windowProofs=new Map();
    const windowProofAvailable=await evalJS('typeof window.__dashboardGpuControls?.clockDisplayProof==="function"');
    for(const [si,style] of ["clear","regular"].entries())for(const [ai,active] of [false,true].entries())for(const [ci,scheme] of ["dark","light"].entries()){
      for(const [key,value] of Object.entries({style,active,scheme}))await evalJS('Array.from(document.querySelectorAll("[data-glass-choice]")).find(b=>b.dataset.glassChoice==='+JSON.stringify(key)+'&&b.dataset.glassValue==='+JSON.stringify(String(value))+').click()');
      const tag=3+si*4+ai*2+ci;
      await until('window.__dashboardWebGPU?.themesLP26?.canvasMaterial?.tag==='+tag+'&&window.__dashboardWebGPU?.themesLP26?.canvasMaterial?.binding==="nativeWindowCapturedBinding"',"LP26 window binding "+style+" "+active+" "+scheme);
      assert.deepEqual(await evalJS('window.__dashboardWebGPU.themesLP26.canvasMaterial'),{tag,style,active,scheme,binding:"nativeWindowCapturedBinding"});
      await until('window.__dashboardWebGPU?.canvasStudy?.specimenVisible===true&&window.__dashboardWebGPU?.themesLP26?.canvasGeometry?.shape==="capsule"&&window.__dashboardWebGPU?.studioProjectsClock===null',"Independent capsule submission");
      assert.ok(await evalJS('(()=>{const s=document.querySelector("[data-canvas-specimen]"),r=s.getBoundingClientRect();return !s.hasAttribute("data-glass-text")&&!s.hasAttribute("data-glass-text-ready")&&Math.abs(r.width/r.height-5)<.02&&getComputedStyle(s.firstElementChild).visibility==="hidden"})()'));
      const geometry=await evalJS('window.__dashboardWebGPU.themesLP26.canvasGeometry');
      assert.deepEqual([geometry.width,geometry.height,geometry.renderMode,geometry.glyphMask,geometry.source],[240,48,6,false,"LP26 glassEffect"]);
      if(windowProofAvailable){
        const rect=await evalJS('(()=>{const r=document.querySelector("[data-canvas-specimen]").getBoundingClientRect();return [r.x,r.y,r.width,r.height]})()');
        const proof=await evalJS('window.__dashboardGpuControls.clockDisplayProof('+JSON.stringify(rect)+')');
        assert.ok(proof.digest,"Actual GPU window material pixels");
        windowProofs.set(tag,proof.digest);
      }
    }
    // The Window choice is the Apps panel material on an independent native path.
    for(const [ai,active] of [false,true].entries())for(const [ci,scheme] of ["dark","light"].entries()){
      for(const [key,value] of Object.entries({style:"window",active,scheme}))await evalJS('Array.from(document.querySelectorAll("[data-glass-choice]")).find(b=>b.dataset.glassChoice==='+JSON.stringify(key)+'&&b.dataset.glassValue==='+JSON.stringify(String(value))+').click()');
      const tag=23+ai*2+ci;
      await until('window.__dashboardWebGPU?.themesLP26?.canvasMaterial?.tag==='+tag+'&&window.__dashboardWebGPU?.themesLP26?.canvasMaterial?.nativeProfile==="apps"&&window.__dashboardWebGPU?.themesLP26?.canvasGeometry?.shape==="capsule-circular"&&window.__dashboardWebGPU?.canvasStudy?.specimenVisible===true',"Apps panel material "+active+" "+scheme);
      assert.deepEqual(await evalJS("window.__dashboardWebGPU.themesLP26.canvasMaterial"),{tag,style:"window",active,scheme,binding:"nativeShellCapturedBinding",nativeProfile:"apps"});
      assert.equal(await evalJS("window.__dashboardWebGPU.themesLP26.canvasGeometry.glyphMask"),true);
    }
    if(windowProofAvailable){
      for(const [a,b] of [[3,4],[3,5],[4,6],[7,8],[7,9],[8,10],[9,10],[3,7],[5,9]])assert.notEqual(windowProofs.get(a),windowProofs.get(b),"Distinct LP26 window endpoint pixels "+a+"/"+b);
    }
    await evalJS('document.querySelector("[data-glass-choice=style][data-glass-value=clock]").click();document.querySelector("[data-shape-choice=text]").click()');
    await until('window.__dashboardWebGPU?.themesLP26?.canvasMaterial?.tag===2&&window.__dashboardWebGPU?.studioProjectsClock&&document.querySelector("[data-canvas-specimen]").hasAttribute("data-glass-text-ready")',"Restore original clock material");
    await evalJS('document.querySelector("#canvas-tool-rail [data-section=text]").click()');
    // Exercise independent material and shape selection in the actual GPU route.
    const specimen='document.querySelector("[data-canvas-specimen]")';
    const shapes=await evalJS('Array.from(document.querySelectorAll("[data-shape-choice]"),n=>n.dataset.shapeChoice)');
    const shapeGlyphs=await evalJS('Array.from(document.querySelectorAll("[data-shape-choice]"),b=>{const s=b.querySelector("svg");return {kind:b.dataset.shapeChoice,box:s.viewBox.baseVal.width,stroke:parseFloat(getComputedStyle(s).strokeWidth),glyph:s.innerHTML}})');
    assert.equal(shapeGlyphs.find(g=>g.kind==="text").box,24,"Text retains its original icon scale");
    assert.equal(shapeGlyphs.find(g=>g.kind==="text").glyph,await evalJS('(()=>{const s=document.createElementNS("http://www.w3.org/2000/svg","svg");s.innerHTML='+JSON.stringify('<polyline points="4 7 4 4 20 4 20 7" /> <line x1="9" x2="15" y1="20" y2="20" /> <line x1="12" x2="12" y1="4" y2="20" />')+';return s.innerHTML})()'));
    assert.ok(shapeGlyphs.every(g=>Math.abs(g.stroke/g.box-1.7/24)<1e-6),"All shape icons share the original Typography stroke at equal rendered scale");
    assert.deepEqual(shapes,["text","rectangle","circle","capsule","triangle"]);
    const shapeVariants={text:["text"],rectangle:["rectangle","continuous","circular","uneven-continuous","uneven-circular","equalUneven"],circle:["circle"],capsule:["capsule","capsule-circular"],triangle:["triangle"]};
    assert.ok(await evalJS('(()=>{const a=[...document.querySelectorAll("[data-shape-choice]")].map(n=>n.getBoundingClientRect());return a.every(r=>r.width>0&&Math.abs(r.top-a[0].top)<.5)})()'),"Five categories share one row");
    for(const [category,kinds] of Object.entries(shapeVariants))for(const kind of kinds){
      await evalJS('(()=>{document.querySelector("[data-shape-choice='+category+']").click();const v=document.querySelector("#canvas-shape-specific select");if(!v.closest("label").hidden){v.value='+JSON.stringify(kind)+';v.dispatchEvent(new Event("change"))}})()');
      assert.ok(await evalJS('(()=>{const d=document.getElementById("studio-mosaic-drawer"),host=document.querySelector("#canvas-shape-specific:not([hidden]),#canvas-text-specific:not([hidden])"),fields=[...host.querySelectorAll("input:not([type=range]),select,button")].filter(n=>n.getClientRects().length).map(n=>n.getBoundingClientRect());return d.dataset.controlPages==="1"&&document.querySelector(".canvas-control-pages").hidden&&fields.length>0&&fields.every(r=>Math.abs(r.bottom-fields[0].bottom)<2)})()'),"One customization row for "+kind);
      await until(specimen+'.dataset.canvasShape==='+JSON.stringify(kind)+'&&window.__dashboardWebGPU?.themesLP26?.canvasGeometry?.shape==='+JSON.stringify(kind)+'&&window.__dashboardWebGPU?.canvasStudy?.specimenVisible===true',"Clock renders "+kind);
      assert.equal(await evalJS('document.querySelectorAll("[data-shape-choice][aria-pressed=true]").length'),1);
      if(kind!=="text")assert.ok(await evalJS(specimen+'.dataset.canvasShapePath?.length>8'),"Native outline ready");
    }
    await evalJS('document.querySelector("[data-shape-choice=text]").click()');
    for(const style of ["identity","widget","dock","window","notification","clear","regular"]){
      await evalJS('document.querySelector("[data-glass-choice=style][data-glass-value='+style+']").click()');
      await until('window.__dashboardWebGPU?.themesLP26?.canvasMaterial?.style==='+JSON.stringify(style)+'&&window.__dashboardWebGPU?.themesLP26?.canvasGeometry?.shape==="text"&&window.__dashboardWebGPU?.canvasStudy?.specimenVisible===true',"Text renders "+style);
      assert.equal(await evalJS('document.querySelectorAll("[data-glass-choice=style][aria-pressed=true]").length'),1);
      const binding=await evalJS("window.__dashboardWebGPU.themesLP26.canvasMaterial");assert.equal(binding.binding,style==="identity"?"Glass.identity":["widget","dock","notification","window"].includes(style)?"nativeShellCapturedBinding":"nativeWindowCapturedBinding");assert.equal(binding.tag,style==="identity"?27:({clear:3,regular:7,widget:11,dock:15,notification:19,window:23}[style]+(binding.active?2:0)+(binding.scheme==="light"?1:0)));
    }
    await evalJS('document.querySelector("[data-glass-choice=style][data-glass-value=clock]").click()');
    await until('window.__dashboardWebGPU?.themesLP26?.canvasMaterial?.tag===2',"Restore clock after shape coverage checks");
    console.log("PASS: all eight package window material states, Apps panel capture in both appearances and activity selections, and original clock glass");
    assert.equal(await evalJS('document.querySelectorAll("#mosaic-canvas-study select").length'),0);
    assert.deepEqual(await evalJS('Array.from(document.querySelectorAll("#mosaic-canvas-study [data-backdrop]"),o=>o.dataset.backdrop)'),["photo","color","gradient","bands","checker"],"Redundant pure colors removed from Canvas backdrop choices");
    assert.equal(await evalJS('!!document.querySelector(".mosaic-state-tabs,[data-clock-target]")'),false);
    await evalJS('(()=>{const t=document.getElementById("studio-mosaic-toggle");if(t.getAttribute("aria-expanded")==="false")t.click()})()');
    await until('document.getElementById("studio-mosaic-drawer").dataset.open==="true"&&!document.getElementById("studio-mosaic-drawer").hasAttribute("data-inspector-animating")',"open Canvas controls");
    assert.equal(await evalJS('getComputedStyle(document.getElementById("studio-mosaic-toggle")).display'),"none","Redundant header inspector toggle removed");
    assert.equal(await evalJS('document.querySelectorAll("#canvas-tool-rail [data-section]").length'),6);
    assert.equal(await evalJS('document.querySelectorAll("#mosaic-canvas-study [data-backdrop][aria-pressed=true]").length'),1,"One active backdrop segment");
    assert.ok(await evalJS('(()=>{const h=document.getElementById("mosaic-canvas-study"),q=document.getElementById("canvas-backdrop-color"),t=document.getElementById("canvas-text-panel");return h.contains(q)&&!h.contains(document.getElementById("canvas-view-tools"))&&h.contains(document.getElementById("canvas-header-reset"))&&!h.querySelector("strong,#canvas-review-all,.canvas-font-wrap")&&document.querySelector(".mosaic-simple-page[data-section=text]").contains(t)&&!t.querySelector(".canvas-font-wrap,.canvas-tint-swatch")&&!document.querySelector("#canvas-theme-panel input[type=color]")&&!document.querySelector("#canvas-theme-panel .canvas-color-actions button:not([aria-label])")&&!document.querySelector("[data-section=tint] input[data-material-key=tintStrength]")})()'),"Requested perimeter controls relocated and redundant tint inputs removed");
    assert.equal(await evalJS('document.getElementById("studio-preview-toggle").getAttribute("aria-expanded")'),"false");
    await until('window.__dashboardWebGPU?.studioSidebarButton?.materialTag===-7',"Canvas Projects back material");
    await evalJS('document.getElementById("studio-preview-toggle").click()');
    assert.equal(await evalJS('document.getElementById("studio-mosaic-drawer").inert'),false);
    await until('document.getElementById("studio-preview-sidebar").dataset.open==="true"&&document.getElementById("studio-preview-toggle").hidden',"Canvas sidebar opens after dismissal");
    await evalJS('document.getElementById("studio-preview-collapse").click()');
    await until('!document.getElementById("studio-preview-toggle").hidden',"Canvas sidebar collapse");
    await until('document.getElementById("studio-mosaic-drawer").getBoundingClientRect().right<=innerWidth&&document.getElementById("studio-mosaic-drawer").getBoundingClientRect().left>innerWidth/2',"right-side inspector");
    assert.deepEqual(await evalJS('Array.from(document.querySelector("#canvas-tool-rail .mosaic-simple-tabs").children,n=>n.dataset.section||n.tagName)'),["tint","text","HR","optics","coe","shine"]);
    assert.deepEqual(await evalJS('Array.from(document.querySelector("#canvas-tool-rail .canvas-independent-controls").children,n=>n.dataset.section)'),["controls"]);
    assert.ok(await evalJS('!document.querySelector(".canvas-secondary-tools,#canvas-tool-rail [data-section=backdrop],#canvas-tool-rail [data-section=adaptive]")'),"Removed lower rail and standalone Adaptive button");
    assert.equal(await evalJS('document.querySelector("#canvas-tool-rail [data-section=shine]").dataset.canvasIcon'),"lamp","Shine uses original lamp glyph");
    assert.equal(await evalJS('document.querySelector("#canvas-tool-rail [data-section=shine] svg path").getAttribute("d")'),"m14 5-3 3 2 7 8-8-7-2Z");
    for(const key of ["coe","shine"]){
      await evalJS('document.querySelector("#canvas-tool-rail [data-section='+key+']").click()');
      await until('document.getElementById("studio-mosaic-drawer").dataset.section==='+JSON.stringify(key),"Open "+key);
      assert.ok(await evalJS('(()=>{const page=document.querySelector(".mosaic-simple-page:not([hidden])");return page.dataset.section==='+JSON.stringify(key)+'&&page.querySelector(".mosaic-simple-grid").children.length===0&&document.querySelector(".canvas-advanced-toggle").hidden&&document.querySelector(".canvas-control-pages").hidden&&document.body.dataset.canvasTarget==="specimen";})()'),"Empty inspector "+key);
    }
    await evalJS('document.querySelector("#canvas-tool-rail [data-section=text]").click()');
    assert.equal(await evalJS('document.querySelectorAll(".mosaic-simple-page:not([hidden])").length'),1);
    // Adaptive graph is a direct editor for the same five material lanes.
    assert.equal(await evalJS('!!document.querySelector(".mosaic-description,.mosaic-study-receipt")'),false);
    assert.equal(await evalJS('document.querySelector("#studio-mosaic-lab > p[role=status]").hidden'),true);
    await cmd("Emulation.setDeviceMetricsOverride",{width:1280,height:844,deviceScaleFactor:1,mobile:false});
    await until('innerHeight===844',"Canvas desktop viewport");
    const initialDrawerHeight=await evalJS('document.getElementById("studio-mosaic-drawer").getBoundingClientRect().height');
    await evalJS('document.querySelector("#canvas-tool-rail [data-section=optics]").click()');
    await until('document.querySelector(".canvas-control-pages output").textContent==="1 / 3"',"Optics page navigation");
    await evalJS('document.querySelector(".canvas-control-pages button:last-child").click()');
    assert.equal(await evalJS('document.querySelector(".canvas-control-pages output").textContent'),"2 / 3");
    await evalJS('document.querySelector(".canvas-control-pages button:last-child").click()');
    assert.equal(await evalJS('document.querySelector(".canvas-control-pages output").textContent'),"3 / 3");
    await until('document.querySelector(".mosaic-adaptive-graph").getBoundingClientRect().width>0&&document.querySelector(".mosaic-adaptive-handle").getScreenCTM()!==null',"Adaptive graph visible");
    await pause(180);
    const readAdaptive='(()=>{const root=document.querySelector(".mosaic-adaptive-editor"),d=document.getElementById("studio-mosaic-drawer"),nav=root.querySelector(".mosaic-adaptive-nav").getBoundingClientRect(),plot=root.querySelector(".mosaic-adaptive-plot").getBoundingClientRect(),inputs=[...root.querySelectorAll("input")],handles=[...root.querySelectorAll(".mosaic-adaptive-handle")],points=handles.map(n=>{const m=n.getScreenCTM();return {x:m.e,y:m.f}});return {curve:root.dataset.curve,buttons:root.querySelectorAll(".mosaic-adaptive-nav button").length,values:inputs.map(n=>Number(n.value)),points,aligned:inputs.every((n,i)=>{const r=n.getBoundingClientRect();return Math.abs(r.x+r.width/2-points[i].x)<1&&r.bottom<points[i].y}),left:nav.bottom<=plot.top,fits:d.scrollHeight<=d.clientHeight+1&&d.scrollWidth<=d.clientWidth+1};})()';
    const before=await evalJS(readAdaptive);
    assert.ok(await evalJS('(()=>{const b=document.querySelector(".mosaic-adaptive-reset"),m=b.closest(".mosaic-adaptive-main").getBoundingClientRect(),r=b.getBoundingClientRect(),s=b.querySelector("svg").getBoundingClientRect();return Math.abs(r.top-m.top-(m.right-r.right))<1&&r.width===32&&r.height===32&&s.width===14&&s.height===14})()'),"Collection refresh style and equal curve-box insets");
    assert.ok(await evalJS('Array.from(document.querySelectorAll(".canvas-control-pages button")).every(b=>b.hasAttribute("data-studio-tooltip-disabled")&&!b.hasAttribute("title"))'),"Page navigation tooltips disabled");
    assert.equal(await evalJS('document.getElementById("studio-mosaic-drawer").getBoundingClientRect().height'),initialDrawerHeight,"Adaptive retains drawer height");
    assert.ok(await evalJS('(()=>{const root=document.querySelector(".mosaic-adaptive-editor"),r=root.querySelector(".mosaic-adaptive-reset").getBoundingClientRect(),f=root.querySelector(".mosaic-adaptive-fields input").getBoundingClientRect();return f.top-r.bottom>=7})()'),"Spacing between Reset curve and numerical entries");
    assert.equal(before.buttons,5);assert.deepEqual(before.values,[1,1,1,1,1]);assert.ok(before.aligned&&before.left&&before.fits,JSON.stringify(before));
    const p=before.points[2];
    await mouse("mouseMoved",p.x,p.y);await mouse("mousePressed",p.x,p.y,"left",1);
    await mouse("mouseMoved",p.x+55,p.y-25,"left",1);await mouse("mouseReleased",p.x+55,p.y-25,"left",0);
    await until('document.querySelector("[data-canvas-specimen]").__studioMosaic.material.edge[2]>1',"Adaptive vertical pointer drag");
    const after=await evalJS(readAdaptive);assert.ok(after.values[2]>1);assert.equal(after.points[2].x,before.points[2].x,"Horizontal pointer motion cannot move a knot");
    assert.deepEqual(after.values.filter((_,i)=>i!==2),[1,1,1,1]);
    await evalJS('(()=>{const i=document.querySelectorAll(".mosaic-adaptive-fields input")[0];i.value=".75";i.dispatchEvent(new Event("input"));})()');
    await until('document.querySelector("[data-canvas-specimen]").__studioMosaic.material.edge[0]===.75',"Adaptive precise numeric input");
    await evalJS('document.querySelector(".mosaic-adaptive-nav [data-curve=brightness]").click()');
    assert.deepEqual((await evalJS(readAdaptive)).values,[1,1,1,1,1]);
    await evalJS('(()=>{const h=document.querySelectorAll(".mosaic-adaptive-handle")[1];h.dispatchEvent(new KeyboardEvent("keydown",{key:"ArrowDown",shiftKey:true,bubbles:true}));})()');
    await until('document.querySelector("[data-canvas-specimen]").__studioMosaic.material.brightness[1]===.9',"Adaptive keyboard edit");
    await evalJS('document.querySelector(".mosaic-adaptive-nav [data-curve=edge]").click()');
    assert.equal((await evalJS(readAdaptive)).values[0],.75);
    await evalJS('document.querySelector(".mosaic-adaptive-reset").click()');
    await until('document.querySelector("[data-canvas-specimen]").__studioMosaic.material.edge.every(v=>v===1)',"Reset selected curve");
    assert.equal(await evalJS('document.querySelector("[data-canvas-specimen]").__studioMosaic.material.brightness[1]'),.9);
    const curveColors=await evalJS('(()=>{const root=document.querySelector(".mosaic-adaptive-editor"),buttons=[...root.querySelectorAll(".mosaic-adaptive-nav button")],colors=[];for(const b of buttons){b.click();const stroke=getComputedStyle(root.querySelector(".mosaic-adaptive-line")).stroke,fill=getComputedStyle(root.querySelector(".mosaic-adaptive-point")).fill,navColor=getComputedStyle(b).color;colors.push({stroke,fill,navColor});}buttons[0].click();return colors;})()');
    assert.equal(new Set(curveColors.map(c=>c.stroke)).size,5,"Every adaptive curve has a distinct color");
    assert.ok(curveColors.every(c=>c.stroke===c.fill&&c.stroke===c.navColor),"Curve, point and selected navigation colors match");
    await evalJS('(()=>{for(const [key,value] of [["intensity",".55"],["refractionStrength","2"]]){const i=document.querySelector("[data-material-key="+key+"]");i.value=value;i.dispatchEvent(new Event("change"));}document.querySelector(".canvas-inspector-reset").click();})()');
    await until('(()=>{const m=document.querySelector("[data-canvas-specimen]").__studioMosaic.material;return m.intensity===1&&m.refractionStrength===1&&m.brightness.every(v=>v===1)})()',"Optics reset covers hidden pages and all curves");
    console.log("PASS: Adaptive graph, fixed horizontal knots, synchronized values, independent curves, keyboard and reset, no desktop scrolling");
    await evalJS('document.querySelector(".mosaic-reset-all").click();document.querySelector("#canvas-tool-rail [data-section=text]").click()');
    const oldLanding=await evalJS('localStorage.getItem("dofinances.studio.mosaic.states.v1")');
    await evalJS('(()=>{const i=document.querySelector("[data-material-key=size]");i.value="82";i.dispatchEvent(new Event("change"));})()');
    await until('getComputedStyle(document.querySelector("[data-canvas-specimen]")).fontSize==="82px"',"Standalone font size applied");
    assert.equal(await evalJS('!!document.querySelector("#studio-mosaic-lab input[aria-label=Text]")'),false);
    const textPoint=await evalJS('(()=>{const r=document.querySelector("[data-canvas-specimen]").getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()');
    await mouse("mousePressed",textPoint.x,textPoint.y,"left",1);await mouse("mouseReleased",textPoint.x,textPoint.y,"left",0);
    await until('document.activeElement?.classList.contains("canvas-inline-text-editor")',"Inline specimen editing");
    await evalJS('document.activeElement.select()');await cmd("Input.insertText",{text:"Optics"});await evalJS('document.activeElement.blur()');
    await until('document.querySelector("[data-canvas-specimen]").textContent==="Optics"',"Standalone specimen text applied");
    await evalJS('document.querySelector("#canvas-tool-rail [data-section=tint]").click()');
    for(const [grid,count] of [[2,4],[3,9],[1,1]]){
      // Select by its semantic grid value; the four DOM controls remain stable.
      await evalJS('Array.from(document.querySelectorAll(".canvas-style-scale button[data-grid]")).find(b=>Number(b.dataset.grid)==='+grid+').click()');
      await until('document.querySelector("[data-canvas-specimen]").children.length==='+count,"Canvas grid "+grid);
      assert.ok(await evalJS('[...document.querySelector("[data-canvas-specimen]").children].every(e=>e.textContent==="Optics")'));
      if(grid>1){
        const geometry=await evalJS('(()=>{const a=[...document.querySelector("[data-canvas-specimen]").children].map(n=>n.getBoundingClientRect());return {rows:new Set(a.map(r=>r.top.toFixed(2))).size,columns:new Set(a.map(r=>r.left.toFixed(2))).size}})()');
        assert.deepEqual(geometry,{rows:grid,columns:grid});
      }
    }
    await evalJS('document.querySelector("#canvas-tool-rail [data-section=text]").click()');
    await evalJS('document.querySelector("#canvas-format-panel button[aria-label=Italic]").click();document.querySelector("#canvas-format-panel button[aria-label=Underline]").click();document.querySelector("#canvas-format-panel button[aria-label=Bold]").click()');
    await until('(()=>{const n=document.querySelector("[data-canvas-specimen]"),s=getComputedStyle(n);return s.fontStyle==="italic"&&s.textDecorationLine==="underline"&&Number(s.fontWeight)>=700})()',"Canvas typography controls");
    await evalJS('(()=>{const n=document.querySelector(".canvas-inspector-field select");n.value="Arial";n.dispatchEvent(new Event("change"))})()');
    await until('document.querySelector(".canvas-inspector-field select").value==="Arial"&&getComputedStyle(document.querySelector("[data-canvas-specimen]")).fontFamily==="Arial"',"Inspector font family reaches specimen");

    await evalJS('document.querySelector("#canvas-tool-rail [data-section=optics]").click()');
    await evalJS('(()=>{const i=document.querySelector("[data-material-key=intensity]");i.value=".55";i.dispatchEvent(new Event("change"));})()');
    await until('document.querySelector("[data-canvas-specimen]").__studioMosaic.material.intensity===.55',"Standalone material lanes updated");
    assert.equal(await evalJS('localStorage.getItem("dofinances.studio.mosaic.states.v1")'),oldLanding);
    await evalJS('document.querySelector(".mosaic-reset-all").click()');
    await until('document.querySelector("[data-canvas-specimen]").textContent==="LP 26"',"Reset standalone specimen");
    await evalJS('document.querySelector("#canvas-tool-rail .mosaic-simple-tabs [aria-pressed=true]").click()');
    assert.ok(await evalJS('document.getElementById("studio-mosaic-drawer").dataset.open==="true"&&!document.querySelector("#canvas-tool-rail .mosaic-simple-tabs [aria-pressed=true]")'),"Rail deselection does not hide the inspector");
    assert.equal(await evalJS('document.getElementById("studio-mosaic-toggle").hidden'),true);
    await evalJS('document.querySelector(".canvas-inspector-collapse").click()');
    await until('document.getElementById("studio-mosaic-drawer").dataset.open==="false"&&!document.getElementById("studio-mosaic-drawer").hasAttribute("data-inspector-animating")',"Explicit collapse settles");
    await evalJS('document.querySelector(".canvas-inspector-expand").click()');
    await until('document.getElementById("studio-mosaic-drawer").dataset.open==="true"&&!document.getElementById("studio-mosaic-drawer").hasAttribute("data-inspector-animating")',"Explicit expansion settles");
    await evalJS('document.querySelector(".canvas-inspector-collapse").click()');
    await until('!document.getElementById("studio-mosaic-drawer").hasAttribute("data-inspector-animating")&&Math.abs(document.getElementById("canvas-viewport").getBoundingClientRect().right-innerWidth+12)<1',"Collapsed wide canvas geometry settled");
    // Camera controls are separate from the authored specimen model. Verify
    // true pointer capture, wheel anchoring, pinch, GPU geometry and reset.
    const camera='(()=>{const s=document.getElementById("canvas-viewport"),r=s.getBoundingClientRect(),n=document.querySelector("[data-canvas-specimen]"),b=n.getBoundingClientRect();return {zoom:Number(s.dataset.zoom),panX:Number(s.dataset.panX),panY:Number(s.dataset.panY),x:r.x+r.width/2,y:r.y+r.height/2,w:r.width,h:r.height,sx:b.x+b.width/2,sy:b.y+b.height/2,sw:b.width,sh:b.height,grab:getComputedStyle(s).cursor,scale:new DOMMatrix(getComputedStyle(n).transform).a,gpu:window.__dashboardWebGPU?.studioProjectsClock?.scale}})()';
    const closeEnough=(a,b,t=1)=>assert.ok(Math.abs(a-b)<=t,JSON.stringify({a,b,t}));
    const c0=await evalJS(camera);
    closeEnough(c0.sx,c0.x);closeEnough(c0.sy,c0.y);
    await mouse("mousePressed",c0.x,c0.y,"left",1);
    await mouse("mouseMoved",c0.x+70,c0.y+35,"left",1);
    await until('getComputedStyle(document.getElementById("canvas-viewport")).cursor==="grabbing"&&!document.querySelector(".canvas-object-box").hidden',"closed-hand cursor and selection");
    await mouse("mouseReleased",c0.x+70,c0.y+35,"left",0);
    await until('Number(document.getElementById("canvas-viewport").dataset.panX)>60',"mouse pan");
    const c1=await evalJS(camera);closeEnough(c1.sx-c0.sx,70);closeEnough(c1.sy-c0.sy,35);
    await cmd("Input.dispatchMouseEvent",{type:"mouseWheel",x:c1.sx,y:c1.sy,deltaX:0,deltaY:-120});
    await until('Number(document.getElementById("canvas-viewport").dataset.zoom)>1.2',"wheel zoom");
    const c2=await evalJS(camera);assert.ok(c2.sw>c1.sw*1.2);closeEnough(c2.sx,c1.sx);closeEnough(c2.sy,c1.sy);
    await until('Math.abs(window.__dashboardWebGPU.studioProjectsClock.scale-new DOMMatrix(getComputedStyle(document.querySelector("[data-canvas-specimen]")).transform).a)<.01',"GPU zoom scale follows live geometry");
    await evalJS('document.getElementById("canvas-zoom-out").click()');
    await until('Number(document.getElementById("canvas-viewport").dataset.zoom)<'+c2.zoom,"zoom-out control");
    await evalJS('document.getElementById("canvas-reset-view").click()');
    await until('document.getElementById("canvas-viewport").dataset.zoom==="1"&&document.getElementById("canvas-viewport").dataset.panX==="0"',"reset view");
    const cr=await evalJS(camera);closeEnough(cr.sx,cr.x);closeEnough(cr.sy,cr.y);closeEnough(cr.sw,c0.sw);
    // Check all categories and perimeter geometry at normal, wide,
    // intermediate and mobile portrait/landscape sizes.
    const auditCanvas='(()=>{const d=document.getElementById("studio-mosaic-drawer"),h=document.getElementById("mosaic-canvas-study"),t=document.getElementById("canvas-text-panel"),rail=document.getElementById("canvas-tool-rail"),v=document.getElementById("canvas-viewport"),z=document.getElementById("canvas-view-tools"),nodes=[d,h,rail,v,z],r=nodes.map(n=>n.getBoundingClientRect());const overlap=(a,b)=>Math.min(a.right,b.right)-Math.max(a.left,b.left)>.75&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>.75;return {width:innerWidth,height:innerHeight,overflow:nodes.filter(n=>n!==rail&&n.scrollWidth>n.clientWidth+2).map(n=>n.id),outside:nodes.filter((n,i)=>r[i].left<-.75||r[i].right>innerWidth+.75||r[i].top<-.75||r[i].bottom>innerHeight+.75).map(n=>n.id),overlaps:r.flatMap((a,i)=>r.slice(i+1).map((b,j)=>overlap(a,b)?[nodes[i].id,nodes[i+j+1].id]:null).filter(Boolean)),pageOverflow:document.documentElement.scrollWidth>innerWidth,hit:document.elementFromPoint(r[3].x+r[3].width/2,r[3].y+r[3].height/2)===v,stage:[r[3].width,r[3].height]}})()';
    for(const [width,height,mobile] of [[1600,900,false],[1024,768,false],[768,900,false],[430,932,true],[390,844,true],[320,568,true],[844,390,true]]){
      await cmd("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile});
      await until("innerWidth==="+width,"Canvas audit viewport");await pause(180);
      await evalJS('document.querySelector("#canvas-tool-rail [data-section=text]").click()');
      // Fixed wall-clock pauses can expire before the presentation settles
      // on a busy software GPU. Wait for the actual inspector transition.
      await until('(()=>{const d=document.getElementById("studio-mosaic-drawer");return d.dataset.open==="true"&&!d.hasAttribute("data-inspector-animating")&&d.getAnimations().every(a=>a.playState!=="running")})()',"Text inspector presentation settled");
      await mouse("mouseMoved",2,2);
      await evalJS("new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))");
      const inspectorRead='(()=>{const d=document.getElementById("studio-mosaic-drawer"),p=document.getElementById("studio-mosaic-lab"),c=document.querySelector(".canvas-inspector-collapse"),o=document.querySelector(".canvas-inspector-popout"),e=document.querySelector(".canvas-inspector-expand"),r=d.getBoundingClientRect(),a=c.getBoundingClientRect(),b=o.getBoundingClientRect(),q=e.getBoundingClientRect(),cs=getComputedStyle(c),os=getComputedStyle(o);return {width:r.width,height:r.height,bottom:r.bottom,section:d.dataset.section,open:d.dataset.open,hidden:p.hidden,inert:p.inert,titles:p.querySelectorAll(".mosaic-toolbar h2").length,mirror:Math.abs(a.left-r.left-(r.right-b.right)),sameStyle:["width","height","borderRadius","backgroundColor","color","borderTopWidth","borderTopColor"].every(k=>cs[k]===os[k]),expandWidth:q.width,expandCenter:Math.abs(q.x+q.width/2-r.x-r.width/2),visibleButtons:[...d.querySelectorAll("button")].filter(n=>n.getClientRects().length).map(n=>n.className)}})()';
      const before=await evalJS(inspectorRead);assert.ok(before.open==="true"&&!before.hidden&&!before.inert&&before.titles===0&&before.mirror<.5&&before.sameStyle,JSON.stringify(before));
      const collapseTiming=await evalJS('(()=>{document.querySelector(".canvas-inspector-collapse").click();return document.getElementById("studio-mosaic-drawer").getAnimations()[0]?.effect.getTiming()})()');
      await until('!document.getElementById("studio-mosaic-drawer").hasAttribute("data-inspector-animating")',"Collapse finished");
      const collapsed=await evalJS(inspectorRead);assert.ok(collapsed.width===before.width&&collapsed.height===39&&collapsed.bottom===before.bottom&&collapsed.hidden&&collapsed.inert&&collapsed.expandWidth===58&&collapsed.expandCenter<.5&&collapsed.visibleButtons.length===1,JSON.stringify(collapsed));
      const expandTiming=await evalJS('(()=>{document.querySelector(".canvas-inspector-expand").click();return document.getElementById("studio-mosaic-drawer").getAnimations()[0]?.effect.getTiming()})()');
      assert.equal(collapseTiming?.duration,240);assert.equal(expandTiming?.duration,240);assert.equal(collapseTiming?.easing,expandTiming?.easing);
      await until('!document.getElementById("studio-mosaic-drawer").hasAttribute("data-inspector-animating")',"Expansion finished");
      await evalJS("new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))");
      const restored=await evalJS(inspectorRead);assert.ok(restored.width===before.width&&restored.height===before.height&&restored.section===before.section&&!restored.inert,JSON.stringify({before,restored,width,height}));
      for(const key of ["text","tint","optics","coe","shine"]){
        await evalJS('(()=>{const d=document.getElementById("studio-mosaic-drawer"),b=document.querySelector("#canvas-tool-rail [data-section='+key+']");if(d.dataset.open!=="true"||d.dataset.section!=='+JSON.stringify(key)+')b.click()})()');await pause(280);
        const a=await evalJS(auditCanvas);
        assert.ok(!a.pageOverflow&&!a.overflow.length&&!a.outside.length&&!a.overlaps.length&&a.hit,JSON.stringify({key,...a}));
        const dock=await evalJS('(()=>{const h=document.getElementById("mosaic-canvas-study").getBoundingClientRect(),s=document.querySelector(".canvas-backdrop-segments").getBoundingClientRect(),r=document.getElementById("canvas-tool-rail").getBoundingClientRect(),z=document.getElementById("canvas-view-tools").getBoundingClientRect(),d=document.getElementById("studio-mosaic-drawer").getBoundingClientRect(),b=document.getElementById("canvas-header-reset"),f=b.getBoundingClientRect(),o=document.getElementById("studio-preview-toggle"),os=getComputedStyle(o),bs=getComputedStyle(b),mobile=matchMedia("(max-width:840px) and (min-height:451px), (max-width:599px)").matches,m=parseFloat(getComputedStyle(document.body).getPropertyValue("--studio-nav-left")),oc=m+parseFloat(os.width)/2;return {center:Math.abs((oc+f.x+f.width/2)/2-s.x-s.width/2),alignment:Math.abs(f.y+f.height/2-s.y-s.height/2),margin:Math.abs((mobile?innerWidth:d.left)-f.right-m),inspectorTop:mobile?0:Math.abs(d.top-s.top),chip:f.width===parseFloat(os.width)&&f.height===parseFloat(os.height)&&bs.borderRadius===os.borderRadius&&(bs.backgroundColor==="rgb(255, 255, 255)"||b.matches(":hover")&&bs.backgroundColor==="rgb(228, 228, 231)"),left:z.left,lower:0,zoomBottom:Math.abs(z.bottom-(mobile?d.top-8:innerHeight-8)),panelFits:r.bottom<=z.top+.5}})()');
        assert.ok(dock.center<1&&dock.alignment<1&&dock.margin<1&&dock.inspectorTop<1&&dock.chip&&Math.abs(dock.left-8)<1&&dock.lower>=0&&dock.lower<=8&&dock.zoomBottom<1&&dock.panelFits,JSON.stringify({key,width,height,dock}));
        const equalDock=await evalJS(dockAlignment);assert.ok(equalDock.spread<1&&Math.min(...equalDock.gaps)>=0&&equalDock.baseline<.5&&equalDock.axis<.5,JSON.stringify({key,width,height,equalDock}));
        const polish=await evalJS('(()=>{const r=document.getElementById("canvas-tool-rail").getBoundingClientRect(),a=document.querySelector("#canvas-tool-rail .mosaic-simple-tabs").getBoundingClientRect(),s=document.querySelector(".canvas-backdrop-segments").getBoundingClientRect();const bad=[...document.querySelectorAll("#mosaic-canvas-study button>svg,#canvas-tool-rail button>svg,#studio-mosaic-lab button:not(.canvas-choice)>svg,#canvas-view-tools button>svg")].filter(n=>n.getClientRects().length).map(n=>{const p=n.parentElement.getBoundingClientRect(),q=n.getBoundingClientRect();return {name:n.parentElement.getAttribute("aria-label"),popout:n.parentElement.matches(".canvas-inspector-popout,.canvas-inspector-collapse,.canvas-inspector-reset"),dx:Math.abs(p.x+p.width/2-q.x-q.width/2),dy:Math.abs(p.y+p.height/2-q.y-q.height/2),w:q.width,h:q.height}}).filter(q=>q.dx>.8||q.dy>.8||Math.abs(q.w-q.h)>.5||(q.popout?q.w<12.5||q.w>14:q.w<17.5||q.w>19));const rail=document.getElementById("canvas-tool-rail"),rs=getComputedStyle(rail),panels=[...rail.children].map(n=>{const q=n.getBoundingClientRect(),first=n.querySelector("button").getBoundingClientRect(),last=n.querySelector("button:last-child").getBoundingClientRect(),insets=[first.top-q.top,q.right-first.right,q.bottom-last.bottom,first.left-q.left];return {insets,center:Math.abs(q.x+q.width/2-r.x-r.width/2),spread:Math.max(...insets)-Math.min(...insets)}});return {bad,top:Math.abs(a.top-r.top-parseFloat(rs.paddingTop)-parseFloat(rs.borderTopWidth)),bottom:0,panels,railOverflow:rail.scrollHeight-rail.clientHeight,refresh:parseFloat(getComputedStyle(document.querySelector("#canvas-header-reset svg")).strokeWidth),openerStroke:parseFloat(getComputedStyle(document.querySelector("#studio-preview-toggle svg")).strokeWidth)}})()');
        assert.ok(!polish.bad.length&&polish.top<1&&polish.bottom<1&&polish.panels.length===2&&polish.panels.every(p=>p.spread<.5&&p.center<.5)&&polish.railOverflow<=1&&Math.abs(polish.refresh-1.9)<.001&&Math.abs(polish.openerStroke-1.75)<.001,JSON.stringify({key,width,height,polish}));
        const pages=await evalJS('Number(document.querySelector("#studio-mosaic-drawer").dataset.controlPages)');
        if(key==="text")assert.equal(pages,1,"Shape inspector has exactly one page at "+width+"×"+height);
        if(key==="tint"){
          const glass=await evalJS('(()=>{const d=document.getElementById("studio-mosaic-drawer"),p=document.getElementById("canvas-theme-panel");return {pages:Number(d.dataset.controlPages),count:p.querySelectorAll("[data-glass-choice=style]").length,visible:[...p.querySelectorAll("button")].every(n=>n.getClientRects().length>0),pager:document.querySelector(".canvas-control-pages").hidden,groups:p.querySelectorAll("[role=group]").length,duplicateTint:p.querySelectorAll("input").length}})()');
          assert.ok(glass.count===8&&glass.groups===1&&glass.duplicateTint===0,JSON.stringify({width,height,glass}));
          const materialChoices=await evalJS('(()=>[...document.querySelectorAll("#canvas-theme-panel .canvas-material-choice")].map(n=>{const b=n.firstElementChild,s=b.querySelector("svg"),c=n.lastElementChild;if(!b.getClientRects().length)return null;const r=b.getBoundingClientRect(),g=s.getBoundingClientRect(),t=c.getBoundingClientRect(),cs=getComputedStyle(c);return {label:c.textContent===b.getAttribute("aria-label")&&c===b.nextElementSibling&&!b.textContent,below:t.top>=r.bottom,center:Math.max(Math.abs(r.x+r.width/2-g.x-g.width/2),Math.abs(r.y+r.height/2-g.y-g.height/2)),width:g.width,height:g.height,stroke:parseFloat(getComputedStyle(s).strokeWidth),font:cs.fontSize,weight:cs.fontWeight,color:cs.color,buttonColor:getComputedStyle(b).color}}).filter(Boolean))()');
          assert.ok(materialChoices.length&&materialChoices.every(c=>c.label&&c.below&&c.center<.5&&c.width>=40&&c.width===c.height&&c.stroke===2&&c.font==="9px"&&c.weight==="500"&&c.color===c.buttonColor),JSON.stringify({width,height,materialChoices}));
        }
        const reached=new Set();
        const total=await evalJS('document.querySelectorAll("#studio-mosaic-lab [data-canvas-page-item]").length');
        for(let i=0;i<pages;i++){
          for(const item of await evalJS('Array.from(document.querySelectorAll("#studio-mosaic-lab [data-canvas-page-item]"),(n,index)=>n.hasAttribute("data-canvas-page-hidden")?null:index).filter(n=>n!==null)'))reached.add(item);
          const fit=await evalJS('(()=>{const d=document.querySelector("#studio-mosaic-drawer"),p=document.querySelector("#studio-mosaic-lab");return {height:d.clientHeight,content:p.offsetHeight,scroll:d.scrollHeight,width:d.clientWidth,scrollWidth:d.scrollWidth}})()');
          assert.ok(fit.content<=fit.height+1&&fit.scroll<=fit.height+1&&fit.scrollWidth<=fit.width+1,JSON.stringify({width,height,key,i,fit}));
          if(i+1<pages)await evalJS('document.querySelector(".canvas-control-pages button:last-child").click()');
        }
        assert.equal(reached.size,total,"Every "+key+" row is reachable without scrolling at "+width+"×"+height);
      }
    }
    await cmd("Emulation.setDeviceMetricsOverride",{width:390,height:844,deviceScaleFactor:1,mobile:true});
    await until('innerWidth===390&&innerHeight===844&&!document.getElementById("studio-mosaic-drawer").hasAttribute("data-inspector-animating")',"Touch viewport ready");
    await evalJS('if(document.getElementById("studio-mosaic-drawer").dataset.open==="true")document.querySelector(".canvas-inspector-collapse").click()');
    // Do not begin a gesture during the asynchronous inspector presentation.
    await until('(()=>{const d=document.getElementById("studio-mosaic-drawer");return d.dataset.open==="false"&&!d.hasAttribute("data-inspector-animating")&&d.getAnimations().every(a=>a.playState!=="running")})()',"Touch inspector collapse settled");
    await cmd("Emulation.setTouchEmulationEnabled",{enabled:true,maxTouchPoints:2});
    await until('(()=>{const v=document.getElementById("canvas-viewport"),r=v.getBoundingClientRect(),b=document.querySelector("[data-canvas-specimen]").getBoundingClientRect();return !v.inert&&document.body.dataset.canvasTarget==="specimen"&&r.width>0&&r.height>0&&Math.abs(b.x+b.width/2-r.x-r.width/2)<1&&Math.abs(b.y+b.height/2-r.y-r.height/2)<1&&document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===v})()',"Touch stage and hit target settled");
    const ct=await evalJS(camera);
    await touch("touchStart",ct.x,ct.y);await touch("touchMove",ct.x+35,ct.y+28);await touch("touchEnd",0,0);
    await until('Number(document.getElementById("canvas-viewport").dataset.panX)>25',"touch pan");
    const movedTouch=await evalJS(camera);const pinch=(type,half)=>cmd("Input.dispatchTouchEvent",{type,touchPoints:type==="touchEnd"?[]:[{x:movedTouch.sx-half,y:movedTouch.sy,id:1},{x:movedTouch.sx+half,y:movedTouch.sy,id:2}]});
    await pinch("touchStart",25);await pinch("touchMove",55);await pinch("touchEnd",0);
    await until('Number(document.getElementById("canvas-viewport").dataset.zoom)>1.7',"two-finger pinch");
    await evalJS('document.getElementById("canvas-reset-view").click()');
    await until('document.getElementById("canvas-viewport").dataset.zoom==="1"&&document.getElementById("canvas-viewport").dataset.panY==="0"',"touch reset");
    await cmd("Emulation.setTouchEmulationEnabled",{enabled:false});
    await cmd("Emulation.setDeviceMetricsOverride",{width:1280,height:844,deviceScaleFactor:1,mobile:false});await pause(180);
    console.log("PASS: camera pan, wheel zoom, pinch, reset and six inspector categories at seven viewport sizes");
    // Verify actual layout at desktop and mobile, not only CSS declarations.
    const perimeter='(()=>{const b=document.body,s=getComputedStyle(b),r=id=>document.getElementById(id).getBoundingClientRect(),d=r("studio-mosaic-drawer"),t=r("canvas-text-panel"),h=r("mosaic-canvas-study"),rail=r("canvas-tool-rail");return {width:parseFloat(s.getPropertyValue("--canvas-stage-width")),height:parseFloat(s.getPropertyValue("--canvas-stage-height")),x:parseFloat(s.getPropertyValue("--canvas-specimen-x")),y:parseFloat(s.getPropertyValue("--canvas-live-center")),inside:h.right<=innerWidth+.5&&rail.top>=h.bottom&&d.right<=innerWidth+.5,overflow:document.documentElement.scrollWidth>innerWidth,railSize:document.querySelector("#canvas-tool-rail button").getBoundingClientRect().width,radius:getComputedStyle(document.querySelector("#canvas-tool-rail button")).borderRadius}})()';
    await until("innerWidth===1280&&innerHeight===844","Restored desktop viewport");
    await evalJS('window.dispatchEvent(new Event("resize"))');
    const desktopStage=state=>'(()=>{const d=document.getElementById("studio-mosaic-drawer"),rail=document.getElementById("canvas-tool-rail").getBoundingClientRect(),left=rail.right+12,right='+state+'?d.getBoundingClientRect().left-12:innerWidth-12,expected=Math.max(left+40,right)-left,actual=parseFloat(document.body.style.getPropertyValue("--canvas-stage-width"));return innerWidth===1280&&innerHeight===844&&d.dataset.open==='+JSON.stringify(String(state))+'&&!d.hasAttribute("data-inspector-animating")&&Math.abs(actual-expected)<.15})()';
    await until(desktopStage(false),"Inspector collapsed at the actual desktop stage width");
    const closedBounds=await evalJS(perimeter);
    await evalJS('document.querySelector("#canvas-tool-rail [data-section=optics]").click()');
    try{await until(desktopStage(true),"Open inspector reserves only side space");}
    catch(error){console.error("Inspector transition diagnostic",JSON.stringify({closedBounds,current:await evalJS(perimeter),state:await evalJS('(()=>{const d=document.getElementById("studio-mosaic-drawer");return {viewport:[innerWidth,innerHeight],open:d.dataset.open,section:d.dataset.section,animating:d.hasAttribute("data-inspector-animating"),drawer:d.getBoundingClientRect().toJSON(),rail:document.getElementById("canvas-tool-rail").getBoundingClientRect().toJSON()}})()')}));throw error;}
    await until('(()=>{const p=document.querySelector(".mosaic-simple-page[data-section=optics] .mosaic-simple-control:not([data-canvas-page-hidden])");return p&&p.getClientRects().length>0&&getComputedStyle(p).gridTemplateColumns.split(" ").length===2})()', "Visible compact optics property row");
    const compactPDFCN=await evalJS('(()=>{const drawer=document.getElementById("studio-mosaic-drawer"),row=document.querySelector(".mosaic-simple-page[data-section=optics] .mosaic-simple-control:not([data-canvas-page-hidden])"),style=getComputedStyle(drawer),r=getComputedStyle(row);return {width:drawer.getBoundingClientRect().width,background:style.backgroundColor,border:style.borderTopColor,radius:style.borderRadius,rowBackground:r.backgroundColor,rowBorder:r.borderTopWidth,columns:r.gridTemplateColumns,description:row.querySelector("input").getAttribute("aria-description")}})()');
    assert.deepEqual([compactPDFCN.width,compactPDFCN.background,compactPDFCN.border,compactPDFCN.radius,compactPDFCN.rowBackground,compactPDFCN.rowBorder],[320,"rgb(9, 9, 11)","rgb(39, 39, 42)","8px","rgba(0, 0, 0, 0)","0px"],JSON.stringify(compactPDFCN));
    assert.ok(compactPDFCN.columns.split(" ").length===2&&compactPDFCN.description,JSON.stringify(compactPDFCN));
    const openBounds=await evalJS(perimeter);assert.ok(openBounds.inside&&!openBounds.overflow&&Math.abs(openBounds.height-closedBounds.height)<=2&&openBounds.width<closedBounds.width&&openBounds.radius==="5px",JSON.stringify(openBounds));
    assert.ok(await evalJS('!document.getElementById("canvas-review-all")&&!document.querySelector(".canvas-secondary-tools")'),"Review and lower tools removed");
    await evalJS('document.querySelector("#canvas-tool-rail [data-section=optics]").click()');
    assert.equal(await evalJS('document.getElementById("studio-mosaic-drawer").dataset.section'),"optics");
    await evalJS('document.querySelector("#canvas-tool-rail [data-section=controls]").click()');
    assert.equal(await evalJS('document.getElementById("studio-mosaic-drawer").dataset.section'),"controls");
    // Native controls replace the specimen without changing its authored settings.
    const originalSpecimen=await evalJS('JSON.stringify(document.querySelector("[data-canvas-specimen]").__studioMosaic)');
    const categories=await evalJS('Array.from(document.querySelectorAll("[data-control-choice]"),b=>b.dataset.controlChoice)');
    assert.deepEqual(categories,["button","segmented","slider","dropdown","toggle","command-menu"]);
    const categoryVariants=[["button",["button","clear-button","prominent-button"]],["segmented",["segmented","glass-segmented","toolbar-segmented"]],["slider",["slider"]],["dropdown",["dropdown"]],["toggle",["toggle","glass-toggle"]],["command-menu",["command-menu"]]];
    const preview='document.getElementById("canvas-native-control-preview")';
    const controlGeometry='(()=>{const d=document.getElementById("studio-mosaic-drawer"),nodes=[...document.querySelectorAll("[data-control-choice]")],b=nodes.map(n=>n.getBoundingClientRect()),labels=nodes.map(n=>n.nextElementSibling),v=document.getElementById("canvas-control-specific"),s=document.querySelector(".canvas-control-divider"),p=[...v.children].map(n=>n.getBoundingClientRect()),center=r=>r.x+r.width/2;return b.length===6&&b.every((r,i)=>{const n=nodes[i],l=labels[i],t=l?.getBoundingClientRect(),g=n.querySelector("svg")?.getBoundingClientRect();return r.width>0&&Math.abs(r.width-b[0].width)<.5&&Math.abs(r.height-b[0].height)<.5&&Math.abs(r.top-b[i<3?0:3].top)<.5&&Math.abs(center(r)-center(b[i%3]))<.5&&n.children.length===1&&!n.textContent&&l?.classList.contains("canvas-choice-label")&&l.textContent===n.getAttribute("aria-label")&&t.top>=r.bottom&&Math.abs(center(t)-center(r))<.5&&g&&Math.abs(center(g)-center(r))<.5&&Math.abs(g.y+g.height/2-r.y-r.height/2)<.5&&getComputedStyle(l).color===getComputedStyle(n).color})&&b[3].top>Math.max(...labels.slice(0,3).map(n=>n.getBoundingClientRect().bottom))&&d.dataset.controlPages==="1"&&document.querySelector(".canvas-control-pages").hidden&&(v.hidden?s.hidden&&!p.length:!s.hidden&&s.getBoundingClientRect().top>=Math.max(...labels.map(n=>n.getBoundingClientRect().bottom))&&p.every(r=>r.width>0&&Math.abs(r.top-p[0].top)<.5&&r.top>=s.getBoundingClientRect().bottom))})()';
    for(const [category,variants] of categoryVariants){
      await evalJS('document.querySelector("[data-control-choice='+category+']").click()');
      await until(controlGeometry,"Single-page control categories and variants "+category);
      assert.deepEqual(await evalJS('Array.from(document.querySelectorAll("#canvas-control-specific [data-control-variant]"),b=>b.dataset.controlVariant)'),variants.length>1?variants:[]);
      for(const id of variants){
      if(variants.length>1)await evalJS('document.querySelector("[data-control-variant='+id+']").click()');
      await until(preview+'?.dataset.mountedChoice==='+JSON.stringify(id)+'&&'+preview+'?.dataset.status==="ready"',"Native control preview "+id,360);
      assert.ok(await evalJS('document.body.dataset.canvasTarget==="control"&&getComputedStyle(document.querySelector("[data-canvas-specimen]")).display==="none"&&'+preview+'.querySelector("[data-lp26-control]")&&'+preview+'.querySelector("canvas")'),"Package control replaces specimen");
      assert.deepEqual(await evalJS('Array.from(document.querySelectorAll("[data-control-choice][aria-pressed=true]"),b=>b.dataset.controlChoice)'),[category]);
      assert.deepEqual(await evalJS('Array.from(document.querySelectorAll("[data-control-variant][aria-pressed=true]"),b=>b.dataset.controlVariant)'),variants.length>1?[id]:[]);
      assert.ok(await evalJS(preview+'.hasAttribute("data-studio-tooltip-disabled")'),"Canvas specimen tooltip opt-out "+id);
      await evalJS('(()=>{const h='+preview+',n=h.querySelector("button,[role=button],[role=switch],[role=slider],[role=tab]")||h.querySelector("[data-lp26-control]");n.dispatchEvent(new PointerEvent("pointerover",{bubbles:true,pointerType:"mouse"}))})()');
      await pause(180);
      assert.ok(await evalJS('!document.getElementById("studio-tooltip").hasAttribute("data-visible")&&![...'+preview+'.querySelectorAll("[aria-describedby]")].some(n=>n.getAttribute("aria-describedby").split(/\\s+/).includes("studio-tooltip"))'),"No tooltip on rendered control "+id);
      if(id==="glass-segmented")assert.ok(await evalJS('!!'+preview+'.querySelector("[data-lp26-profile=uikit-motion-preview]")'),"Glass variant mounts the UIKit motion profile");
      if(id==="toggle"){
        await evalJS(preview+'.querySelector("[role=switch]").click()');
        await until(preview+'.querySelector("[role=switch]").getAttribute("aria-checked")==="false"',"Native toggle interaction");
      }
      }
    }
    // The responsive inspector must fit two aligned rows of three icon-only categories.
    for(const [width,height,mobile] of [[320,568,true],[390,844,true],[768,900,false],[844,390,true],[1280,844,false]]){
      await cmd("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile});
      await until("innerWidth==="+width+"&&innerHeight==="+height,"Control viewport");
      await evalJS('document.querySelector("[data-control-choice=button]").click()');
      await until(controlGeometry,"Compact control variants at "+width+"px");
      assert.ok(await evalJS('(()=>{const r=document.querySelector(".canvas-control-category-row"),d=document.getElementById("studio-mosaic-drawer"),a=r.getBoundingClientRect(),b=d.getBoundingClientRect();return r.scrollWidth<=r.clientWidth+1&&a.left>=b.left&&a.right<=b.right+.5})()'),"Control category grid fits inspector");
    }
    assert.equal(await evalJS('JSON.stringify(document.querySelector("[data-canvas-specimen]").__studioMosaic)'),originalSpecimen);
    await evalJS('document.querySelector("#canvas-tool-rail [data-section=text]").click()');
    await until('document.body.dataset.canvasTarget==="specimen"&&'+preview+'.hidden&&getComputedStyle(document.querySelector("[data-canvas-specimen]")).display!=="none"',"Restore original specimen");
    // Exercise the real color dropdown and the decoded GPU scene source.
    const rainbowAnchors=["#17131b","#a72a42","#f6bc39","#f4f3e7","#247d58","#2d73c7","#6744b2","#1b1a22"];
    const sourceSVG='new DOMParser().parseFromString(decodeURIComponent(document.getElementById("mosaic-canvas-backdrop").src.split(",").slice(1).join(",")),"image/svg+xml")';
    const backdropPicker='document.querySelector(".canvas-color-popover:not([hidden])")';
    const selectRainbow=async mode=>{
      await evalJS('document.querySelector("#mosaic-canvas-study [data-backdrop='+mode+']").click();document.querySelector("#canvas-backdrop-color .canvas-picker-trigger").click()');
      await until('!!'+backdropPicker,"Backdrop color picker");
      await evalJS('Array.from('+backdropPicker+'.querySelectorAll("button")).find(n=>n.textContent==="Rainbow").click()');
      await until('document.body.dataset.canvasBackdrop==='+JSON.stringify(mode)+'&&'+backdropPicker+'.querySelector("[data-label=Rainbow]").getAttribute("aria-pressed")==="true"&&document.getElementById("mosaic-canvas-backdrop").getAttribute("data-glass-paint")==="scene"&&document.getElementById("mosaic-canvas-backdrop").complete&&document.getElementById("mosaic-canvas-backdrop").src.includes("17131b")',"Rainbow scene source "+mode);
      await evalJS(backdropPicker+'.querySelector("[aria-label=\\\"Close color selector\\\"]").click()');
    };
    await selectRainbow("bands");
    assert.deepEqual(await evalJS('Array.from(('+sourceSVG+').querySelectorAll("rect"),n=>[n.getAttribute("x"),n.getAttribute("width"),n.getAttribute("fill")])'),rainbowAnchors.map((c,i)=>[String(i*200),"200",c]),"Steps Rainbow is the original eight exact Color Boundaries bands");
    await selectRainbow("gradient");
    await until('('+sourceSVG+').querySelectorAll("stop").length===8',"Luminance gradient loaded");
    assert.deepEqual(await evalJS('Array.from(('+sourceSVG+').querySelectorAll("stop"),n=>[Number(n.getAttribute("offset")),n.getAttribute("stop-color")])'),rainbowAnchors.map((c,i)=>[i/7,c]),"Luminance Rainbow uses the exact eight anchors");
    await evalJS('document.querySelector("#mosaic-canvas-study [data-backdrop=photo]").click()');
    assert.ok(await evalJS('!document.querySelector("[data-backdrop=spectrum],.mosaic-simple-page[data-section=backdrop] option[value=spectrum]")'),"No independent Color Boundaries choice");
    await evalJS('(()=>{const n=document.querySelector(".mosaic-simple-page[data-section=backdrop] select");n.value="bands";n.dispatchEvent(new Event("change"))})()');
    await until('document.body.dataset.canvasBackdrop==="bands"&&document.querySelector("#mosaic-canvas-study [data-backdrop=bands]").getAttribute("aria-pressed")==="true"&&('+sourceSVG+').querySelectorAll("rect").length===8',"Shared Steps Rainbow selection");
    await evalJS('document.querySelector(\'button[aria-label="Reset backdrop"]\').click()');
    await until('document.body.dataset.canvasBackdrop==="gradient"',"Reset backdrop");
    await evalJS('document.querySelector("#canvas-tool-rail [data-section=text]").click()');
    await evalJS('(()=>{const e=document.querySelector(\'#canvas-scale-panel input[type=range]\'),w=document.querySelector(\'select[aria-label="Font weight"]\');e.value="1.25";e.dispatchEvent(new Event("input"));w.value="400";w.dispatchEvent(new Event("change"));})()');
    await until('getComputedStyle(document.querySelector("[data-canvas-specimen]")).fontWeight==="400"&&document.querySelector("#canvas-scale-panel input[aria-label=Scale]").value==="1.25"',"Precise scale and weight controls");
    await evalJS('document.querySelector(".mosaic-reset-all").click();document.querySelector(".canvas-inspector-collapse").click()');
    await cmd("Emulation.setDeviceMetricsOverride",{width:390,height:844,deviceScaleFactor:1,mobile:true});
    // A viewport change can reach the header before ResizeObserver has
    // published the corresponding stage. Match the real settled mobile
    // rectangle in both states, not a desktop/transition-era CSS snapshot.
    const mobileStage=(open,width=390)=>'(()=>{const d=document.getElementById("studio-mosaic-drawer"),r=id=>document.getElementById(id).getBoundingClientRect(),h=r("mosaic-canvas-study"),rail=r("canvas-tool-rail"),tools=r("canvas-view-tools"),sheet=d.getBoundingClientRect(),left=rail.right+12,top=h.bottom+10,right=Math.max(left+40,innerWidth-12),bottom=Math.max(top+40,Math.min(innerHeight,tools.top,sheet.top)-10),s=getComputedStyle(document.body);return innerWidth==='+width+'&&innerHeight===844&&matchMedia("(max-width:840px) and (min-height:451px), (max-width:599px)").matches&&d.dataset.open==='+JSON.stringify(String(open))+'&&!d.hasAttribute("data-inspector-animating")&&h.right<=innerWidth+.5&&Math.abs(parseFloat(s.getPropertyValue("--canvas-specimen-x"))-(left+right)/2)<.15&&Math.abs(parseFloat(s.getPropertyValue("--canvas-stage-width"))-(right-left))<.15&&Math.abs(parseFloat(s.getPropertyValue("--canvas-stage-height"))-(bottom-top))<.15&&Math.abs(parseFloat(s.getPropertyValue("--canvas-live-center"))-(top+bottom)/2)<.15})()';
    const settledMobile=async (open,width=390)=>{
      await until(mobileStage(open,width),"Mobile "+(open?"open":"closed")+" inspector and actual stage geometry");
      // ResizeObserver, pagination and viewport media changes can each
      // trigger another layout. Require the same geometry across two RAFs.
      const stable='(async()=>{const read=()=>JSON.stringify('+perimeter+');const before=read();await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));return before===read()&&('+mobileStage(open,width)+')})()';
      await until(stable,"Stable mobile inspector geometry");
      return evalJS(perimeter);
    };
    const mobileClosed=await settledMobile(false);
    await evalJS('document.querySelector("#canvas-tool-rail [data-section=tint]").click()');
    const mobileOpen=await settledMobile(true);
    assert.ok(mobileOpen.inside&&!mobileOpen.overflow&&mobileOpen.width===mobileClosed.width&&mobileOpen.height<mobileClosed.height,JSON.stringify({closed:mobileClosed,open:mobileOpen}));
    const canvasLayout='(()=>{const nodes=["mosaic-canvas-study","canvas-tool-rail","studio-mosaic-drawer","canvas-bottom-tint","canvas-view-tools"];return nodes.map(id=>{const r=document.getElementById(id).getBoundingClientRect();return [r.x,r.y,r.width,r.height].map(v=>Math.round(v*10)/10)}).concat([["x","y","width","height"].map(k=>Math.round(document.querySelector("[data-canvas-specimen]").getBoundingClientRect()[k]*10)/10)])})()';
    await cmd("Emulation.setTouchEmulationEnabled",{enabled:true,maxTouchPoints:1});
    await pause(180);
    for(const width of [320,390,430]){
      await cmd("Emulation.setDeviceMetricsOverride",{width,height:844,deviceScaleFactor:1,mobile:true});
      await until("innerWidth==="+width,"Mobile viewport "+width);
      await evalJS("document.fonts.ready.then(()=>true)");
      // Establish the reference only after the new viewport's actual
      // geometry (including specimen fit) has settled; do not let a later
      // scene update become the first measurement of the resized stage.
      await settledMobile(true,width);
      const specimenFit='(()=>{const n=document.querySelector("[data-canvas-specimen]"),s=getComputedStyle(document.body),w=parseFloat(s.getPropertyValue("--canvas-stage-width")),h=parseFloat(s.getPropertyValue("--canvas-stage-height")),fit=Math.min(1,w/Math.max(1,n.offsetWidth),h/Math.max(1,n.offsetHeight)),zoom=Number(s.getPropertyValue("--canvas-view-zoom"))||1;return Math.abs(Number(n.dataset.canvasBaseScale)-fit*zoom)<1e-9})()';
      await until(specimenFit,"Specimen fit at "+width+"px");
      const stableLayout='(async()=>{const a=JSON.stringify('+canvasLayout+');await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));return a===JSON.stringify('+canvasLayout+')&&('+mobileStage(true,width)+')&&('+specimenFit+')})()';
      await until(stableLayout,"Stable complete mobile reference at "+width+"px");
      const base=await evalJS(canvasLayout);
      for(const value of ["photo","color","gradient","bands","checker"]){
        await evalJS('(()=>{document.querySelector("[data-backdrop="+'+JSON.stringify(value)+'+"]").click()})()');
        await until('document.body.dataset.canvasBackdrop==='+JSON.stringify(value),"Backdrop selection "+value);
        await pause(100);assert.deepEqual(await evalJS(canvasLayout),base,"Scene changes must never reposition controls or specimen at "+width+"px");
      }
      const p=await evalJS(perimeter);assert.ok(p.inside&&!p.overflow,JSON.stringify(p));
      assert.ok(await evalJS('(()=>{const t=document.getElementById("canvas-text-panel"),d=document.getElementById("studio-mosaic-drawer"),r=document.getElementById("canvas-tool-rail").getBoundingClientRect();return d.contains(t)&&r.bottom<=document.getElementById("canvas-view-tools").getBoundingClientRect().top+.5})()'),"Typography toolbar belongs to inspector; rail reaches bottom");
    }
    await cmd("Emulation.setDeviceMetricsOverride",{width:390,height:844,deviceScaleFactor:1,mobile:true});await pause(150);
    await until('document.querySelector("#studio-mosaic-lab .canvas-inspector-popout").dataset.canvasIcon==="expand"&&document.querySelector("#studio-mosaic-lab .canvas-inspector-popout").getAttribute("aria-label")==="Expand inspector"',"Mobile original expand icon");
    await evalJS('document.querySelector("#canvas-tool-rail [data-section=tint]").click()');
    const fixedInspector=await evalJS('document.getElementById("studio-mosaic-drawer").getBoundingClientRect().height');
    // Touch gestures are real CDP events, not assignments to .value.
    async function dragCanvasRange(selector,assertion){
      await evalJS('(()=>{const n=document.querySelector('+JSON.stringify(selector)+'),next=document.querySelector(".canvas-control-pages button:last-child");for(let i=0;i<20&&!n.getClientRects().length&&!next.disabled;i++)next.click()})()');
      const rect=await evalJS('(()=>{const n=document.querySelector('+JSON.stringify(selector)+');const r=n.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,before:Number(n.value),hit:document.elementFromPoint(r.x+r.width*.24,r.y+r.height/2)===n}})()');
      assert.ok(rect.hit&&rect.h>=36,JSON.stringify(rect));
      const y=rect.y+rect.h/2;
      await touch("touchStart",rect.x+rect.w*.24,y);
      await touch("touchMove",rect.x+rect.w*.82,y);
      await touch("touchEnd",0,0);
      await until(assertion,"Real mobile drag "+selector);
      const after=await evalJS('Number(document.querySelector('+JSON.stringify(selector)+').value)');
      assert.ok(after>rect.before||after>0,JSON.stringify({selector,rect,after}));
    }
    await evalJS('document.querySelector("#canvas-bottom-tint .canvas-picker-trigger").click()');
    await dragCanvasRange('.canvas-color-popover:not([hidden]) input[aria-label="Alpha slider"]','document.querySelector("[data-canvas-specimen]").__studioMosaic.rgba[3]>.65&&document.querySelector("[data-canvas-specimen]").__studioMosaic.rgba[3]<.98');
    await evalJS('document.querySelector(".canvas-color-popover:not([hidden]) [aria-label=\\\"Close color selector\\\"]").click()');
    await evalJS('document.querySelector("#canvas-tool-rail [data-section=optics]").click()');await pause(80);
    assert.equal(await evalJS('document.getElementById("studio-mosaic-drawer").getBoundingClientRect().height'),fixedInspector,"Switching tools retains mobile inspector height");
    await dragCanvasRange('.mosaic-simple-page[data-section=optics] input[aria-label=Intensity]','document.querySelector("[data-canvas-specimen]").__studioMosaic.material.intensity>1.4');
    await evalJS('(()=>{const b=document.querySelector(".mosaic-simple-page[data-section=optics] input[aria-label=Refraction]");if(!b.getClientRects().length){const n=document.querySelector(".canvas-control-pages button[aria-label=\\\"Next control page\\\"]");if(!n.disabled)n.click();}})()');await pause(80);
    await dragCanvasRange('.mosaic-simple-page[data-section=optics] input[aria-label=Refraction]','document.querySelector("[data-canvas-specimen]").__studioMosaic.material.refractionStrength>2');
    await evalJS('document.querySelector("#canvas-tool-rail [data-section=tint]").click()');await pause(80);
    await dragCanvasRange('#canvas-scale-panel input[aria-label=Scale]','Number(document.querySelector("#canvas-scale-panel input[aria-label=Scale]").value)>2');
    assert.ok(await evalJS('Array.from(document.querySelectorAll(".canvas-style-scale [data-grid]")).some(n=>n.dataset.grid==="3")'),"Mobile layout remains accessible outside the inspector");
    await evalJS('document.querySelector(".mosaic-reset-all").click()');
    await cmd("Emulation.setTouchEmulationEnabled",{enabled:false});
    console.log("PASS: real touch slider drags, inspector typography layout and all six backdrop choices preserve geometry at three widths");
    await evalJS('document.querySelector(".canvas-inspector-collapse").click()');
    await cmd("Emulation.setDeviceMetricsOverride",{width:1280,height:844,deviceScaleFactor:1,mobile:false});
    console.log("PASS: Canvas perimeter controls, secondary shortcuts, responsive specimen space and closed-inspector recovery");
    await cmd("Page.navigate",{url:origin+"/canvas?mosaic-popout=1"});
    await until('document.body.dataset.mosaicPopout==="true"&&document.getElementById("studio-mosaic-lab")?.dataset.mounted==="true"',"detached Canvas editor");
    assert.equal(await evalJS('!!window.__dashboardWebGPU||!!document.getElementById("dashboard-webgpu-scene")'),false,"Detached inspector must not initialize WebGPU");
    assert.equal(await evalJS('getComputedStyle(document.getElementById("studio-preview-sidebar")).display'),"none");
    assert.equal(await evalJS('!!document.querySelector("#studio-mosaic-lab input[aria-label=Text]")'),false);
    await cmd("Page.navigate",{url:origin+"/landing-page"+(process.platform==="linux"?"?webgpu-offscreen-ci=1&glass-source-proof=1":"")});
    await until('document.body.dataset.studioTopbar==="custom"&&!!document.getElementById("studio-custom-github")',"return to clean landing");
    await cmd("Emulation.setDeviceMetricsOverride",{width:1280,height:844,deviceScaleFactor:1,mobile:false});
    await pause(400);
    const customRead=`(()=>{const bar=document.getElementById("global-menu"),labels=[...document.querySelectorAll("#global-menu-links button")],g=document.getElementById("studio-custom-github"),p=document.getElementById("studio-custom-github-position"),r=p.getBoundingClientRect(),hit=g.getBoundingClientRect(),svg=g.querySelector("svg"),logo=svg.getBoundingClientRect(),e=labels[0]||document.querySelector("#public-menu-panel button"),t=e.querySelector(".studio-custom-text"),m=new DOMMatrix(getComputedStyle(t).transform),s=getComputedStyle(e),ps=getComputedStyle(p),a=getComputedStyle(g,"::after");return {mountain:!!bar.querySelector(".studio-custom-mountain svg"),githubOutside:!bar.contains(g),href:g.href,top:r.top-44,right:innerWidth-r.right,scale:new DOMMatrix(ps.transform).a,opacity:Number(ps.opacity),logoW:logo.width,buttonW:hit.width,radius:getComputedStyle(g).borderRadius,filter:Number(a.opacity),filterColor:a.backgroundColor,interactionScale:new DOMMatrix(getComputedStyle(svg).transform).a,logoHit:hit.toJSON(),ringX:hit.right-.5,ringY:hit.y+hit.height/2,ring:document.elementFromPoint(hit.right-.5,hit.y+hit.height/2)?.closest("#studio-custom-github")===g,corner:document.elementFromPoint(hit.x+.2,hit.y+.2)?.closest("#studio-custom-github")===g,size:s.fontSize,color:s.color,bg:s.backgroundColor,stretchX:m.a,stretchY:m.d,dividers:labels.map(x=>getComputedStyle(x,"::after").content),iconDividers:[...bar.querySelectorAll(".global-menu-inner > .global-menu-control,.global-menu-actions .global-menu-control")].map(x=>getComputedStyle(x,"::after").content),hit:e.getBoundingClientRect().toJSON(),panel:!!document.getElementById("studio-custom-controls")}})()`;
    const initial=await evalJS(customRead);
    const borders=await evalJS('(()=>{const s=getComputedStyle(document.getElementById("global-menu"));return [s.borderTopWidth,s.borderTopStyle,s.borderTopColor,s.borderBottomWidth,s.borderBottomStyle,s.borderBottomColor,!!document.getElementById("public-desert-button")];})()');
    assert.deepEqual([borders[0],borders[1],...borders.slice(3)],["0px","none","1px","solid","rgba(0, 0, 0, 0.1)",false],"Removed upper border; retained lower border and no desert animation");
    const readTextPaint='(()=>{const bar=document.getElementById("global-menu"),t=[...bar.querySelectorAll(".studio-custom-text")];return {height:bar.getBoundingClientRect().height,top:getComputedStyle(bar).borderTopWidth,bottom:getComputedStyle(bar).borderBottomWidth,shadowFree:t.length===4&&t.every(n=>getComputedStyle(n).filter==="none"&&getComputedStyle(n).textShadow==="none"&&getComputedStyle(n.parentElement).textShadow==="none"),insetPresent:!!bar.querySelector("#studio-topbar-lower-inset")}})()';
    const expectedTextPaint={height:44,top:"0px",bottom:"1px",shadowFree:true,insetPresent:false};
    assert.deepEqual(await evalJS(readTextPaint),expectedTextPaint,"Studio shadow-free lettering and 44px bar");
    assert.equal(initial.mountain,false);assert.equal(initial.githubOutside,true);assert.match(initial.href,/github.com\/lukehanna12$/);
    assert.equal(initial.panel,false);assert.equal(initial.size,"22px");assert.equal(initial.color,"rgb(75, 75, 75)");
    assert.equal(initial.stretchX,1.06);assert.equal(initial.stretchY,1.1);
    assert.deepEqual(initial.dividers,['""','""','""',"none"]);assert.ok(initial.iconDividers.every(x=>x==="none"));
    const near=(a,b,t=.025)=>assert.ok(Math.abs(a-b)<=t,`Expected ${b}, got ${a}`);
    for(const [width,scale,top,right,opacity] of [[320,1.95,9,14,.9],[500,1.95,9,14,.9],[957,2.05,12,16,.95],[1640,3,15,16,.99],[3041,3,16,16,1]]){
      await cmd("Emulation.setDeviceMetricsOverride",{width,height:844,deviceScaleFactor:1,mobile:false});
      await mouse("mouseMoved",width/2,400);await pause(240);
      const q=await evalJS(customRead);
      near(q.top,top);near(q.right,right);near(q.scale,scale,.00001);near(q.opacity,opacity,.00001);
      near(q.logoW,21*scale,.08);near(q.buttonW,23.1*scale,.08);assert.equal(q.radius,"50%");
      assert.equal(q.ring,true);assert.equal(q.corner,false);assert.equal(q.filter,0);
      assert.equal(q.size,"22px");assert.equal(q.stretchX,1.06);assert.equal(q.stretchY,1.1);
      assert.equal(q.panel,false);
    }
    await cmd("Emulation.setDeviceMetricsOverride",{width:1280,height:844,deviceScaleFactor:1,mobile:false});
    await mouse("mouseMoved",640,400);await pause(240);
    const fixed=await evalJS(customRead);
    await mouse("mouseMoved",fixed.hit.x+fixed.hit.width/2,fixed.hit.y+fixed.hit.height/2);
    await until('('+customRead+').color==="rgb(255, 255, 255)"',"Original-style Custom text hover");
    assert.equal((await evalJS(customRead)).bg,"rgba(0, 0, 0, 0)");
    await mouse("mousePressed",fixed.hit.x+fixed.hit.width/2,fixed.hit.y+fixed.hit.height/2,"left",1);
    assert.equal((await evalJS(customRead)).bg,"rgba(0, 0, 0, 0)");
    await mouse("mouseReleased",fixed.hit.x+fixed.hit.width/2,fixed.hit.y+fixed.hit.height/2,"left",0);
    await mouse("mouseMoved",fixed.ringX,fixed.ringY);
    await until('(()=>{const q='+customRead+';return q.filter===1&&Math.abs(q.interactionScale-1.04)<.001})()',"Circular logo hover from the invisible ring");
    assert.equal((await evalJS(customRead)).filterColor,"rgba(255, 255, 255, 0.1)");
    await mouse("mousePressed",fixed.ringX,fixed.ringY,"left",1);
    await until('Math.abs(('+customRead+').interactionScale-.96)<.001',"Circular logo press");
    assert.equal((await evalJS(customRead)).filter,1);
    await mouse("mouseReleased",fixed.ringX,fixed.ringY,"left",0);
    await mouse("mouseMoved",640,400);
    await until('(()=>{const q='+customRead+';return q.filter===0&&q.interactionScale===1})()',"Circular logo returns to rest");
    // The sidebar is navigation only. Preserve the established fixed bar
    // paint while retiring the editor and its entire divider/controls.
    const sidebarStructure='(()=>{const s=document.getElementById("studio-preview-sidebar");return {editor:!!s.querySelector("#studio-topbar-editor"),afterNav:!!s.querySelector("nav")?.nextElementSibling,heading:[...s.querySelectorAll("h2")].map(n=>n.textContent),links:[...s.querySelectorAll("nav a")].map(n=>n.getAttribute("href"))}})()';
    const structure=await evalJS(sidebarStructure);
    assert.equal(structure.editor,false);assert.equal(structure.afterNav,false);assert.deepEqual(structure.heading,[]);
    assert.deepEqual(structure.links,["/landing-page","/canvas","/project-template","/themes"]);
    await until('('+customRead+').color==="rgb(75, 75, 75)"&&getComputedStyle(document.querySelector("#global-menu-links button")).fontWeight==="700"&&getComputedStyle(document.getElementById("global-menu")).backgroundColor==="rgb(103, 107, 113)"',"Unchanged fixed top bar paint");
    await evalJS('localStorage.setItem("dofinances.studio.landing.custom.v1",JSON.stringify({size:10,githubScale:.5,color:"#ff0000"}))');
    await cmd("Page.reload",{ignoreCache:true});
    await until('document.body.dataset.studioTopbar==="custom"&&!!document.getElementById("studio-custom-github")&&document.readyState==="complete"',"Custom persists");
    assert.equal((await evalJS(customRead)).size,"22px");assert.equal((await evalJS(customRead)).panel,false);
    assert.equal(await evalJS('localStorage.getItem("dofinances.studio.landing.custom.v1")'),null);
    for(const retired of ["original","rule","mosaic","ribbon","split","orbit"]){
      await evalJS('sessionStorage.setItem("dofinances.studio.landing.topbar.v2",'+JSON.stringify(retired)+')');
      await cmd("Page.reload",{ignoreCache:true});
      await until('document.body.dataset.studioTopbar==="custom"&&!document.getElementById("studio-topbar-lab")&&document.readyState==="complete"',"Retired selection ignored");
    }
    await evalJS('(()=>{const t=document.getElementById("studio-preview-toggle");if(t.getAttribute("aria-expanded")==="true")document.getElementById("studio-preview-collapse").click()})()');
    const overflowRead=`(()=>{const bar=document.getElementById("global-menu"),links=document.getElementById("global-menu-links"),panel=document.getElementById("public-menu-panel");
      const read=node=>[...node.querySelectorAll("button")].map(e=>e.textContent.trim());
      const r=links.getBoundingClientRect();
      return {visible:read(links),overflow:read(panel),width:r.width,menu:getComputedStyle(document.getElementById("public-menu-toggle")).display,
      fits:[...links.querySelectorAll("button")].every(e=>{const q=e.getBoundingClientRect();return q.left>=r.left-.5&&q.right<=r.right+.5})};})()`;
    await until('!!document.querySelector(".cta6-tile")&&!!document.querySelector("#studio-custom-github svg")',"Landing mosaic and topbar mounted after reload");
    const counts=[];let priorCentered=null;
    for(const width of [1280,960,800,761,760,759,640,500,390,320]){
      await cmd("Emulation.setDeviceMetricsOverride",{width,height:844,deviceScaleFactor:1,mobile:width<749});
      // Responsive text fitting and optical logo geometry settle on separate
      // layout/animation frames. A fixed sleep is not a readiness contract
      // on a loaded software-GPU runner. Wait for the same measured bounds
      // asserted below; do not replace or relax any geometry tolerance.
      await until("innerWidth==="+width,"responsive viewport "+width);
      await evalJS('window.dispatchEvent(new Event("resize"))');
      const expectedBrandWidth=width*.5*(1+.1*Math.max(0,Math.min(1,(760-width)/440)));
      try{
        await until('(()=>{const q='+overflowRead+';const n=document.getElementById("dashboard-title");return q.fits&&(q.menu!=="none")===Boolean(q.overflow.length)&&(document.body.dataset.homeLayout!=="centered"||Math.abs(parseFloat(getComputedStyle(n).width)-'+expectedBrandWidth+')<2);})()',"responsive label fit and brand width "+width);
      }catch(error){console.error("Responsive layout diagnostic",width,await evalJS(overflowRead),await evalJS('(()=>{const n=document.getElementById("dashboard-title");return {innerWidth,layout:document.body.dataset.homeLayout,brandWidth:parseFloat(getComputedStyle(n).width),gpu:window.__dashboardWebGPU?.status,errors:window.__dashboardWebGPU?.errors}})()'));throw error;}
      const q=await evalJS(overflowRead);
      assert.deepEqual([...q.visible,...q.overflow].sort(),["Home","About","Work","Contact"].sort());
      assert.ok(q.fits,"Custom visible labels fit their actual available width "+JSON.stringify(q));
      assert.equal(q.menu!=="none",q.overflow.length>0);
      counts.push(q.visible.length);
      const layout=await evalJS(`(()=>{const g=document.querySelector(".cta6-bottom-action"),r=e=>e.getBoundingClientRect().toJSON(),s=g.querySelector('a[href="/login"]'),d=g.querySelector('[data-studio-utility="downloads"]'),t=g.querySelector('[data-studio-utility="settings"]');return {layout:document.body.dataset.homeLayout,sign:r(s),downloads:r(d),settings:r(t),gap:parseFloat(getComputedStyle(g).columnGap),controls:[...g.children].filter(n=>getComputedStyle(n).display!=="none").map(n=>({text:n.textContent,rect:r(n),bg:getComputedStyle(n).backgroundColor})),logo:r(document.querySelector("#studio-custom-github svg")),block:r(document.querySelector(".cta6-tile")),about:[...g.children].some(e=>e.textContent.trim()==="About")}})()`);
      assert.equal(layout.about,false);
      if(layout.layout==="centered"){assert.ok(Math.abs(layout.downloads.width-layout.downloads.height)<.1&&Math.abs(layout.settings.width-layout.settings.height)<.1);assert.ok(Math.abs(layout.sign.x+layout.sign.width/2-width/2)<.75);assert.ok(Math.abs(layout.downloads.right+layout.gap-layout.sign.left)<.1&&Math.abs(layout.sign.right+layout.gap-layout.settings.left)<.1);assert.ok(Math.abs(layout.downloads.top-layout.sign.top)<.1&&Math.abs(layout.settings.top-layout.sign.top)<.1);
        const h=54;
        assert.ok(Math.abs(layout.sign.width-100)<.1&&Math.abs(layout.gap-12)<.1,"Approved example proportions");
        if(await evalJS('!matchMedia("(hover:none) and (pointer:coarse)").matches')){
          await mouse("mouseMoved",5,5);
          await until('(()=>{const nodes=[...document.querySelectorAll(".cta6-bottom-action > [data-studio-utility],.cta6-bottom-action > a[data-home-cta-glass]")];return nodes.length===3&&nodes.every(n=>getComputedStyle(n).backgroundColor==="rgb(25, 27, 33)")})()',"Studio utility resting pigment "+width);
        }
        assert.ok(Math.abs(layout.sign.height-h)<.1&&Math.abs(layout.downloads.height-h)<.1,"Fixed centered example size");
        const mobile=await evalJS('(()=>{const n=document.getElementById("dashboard-title");return {width:parseFloat(getComputedStyle(n).width),y:n.getBoundingClientRect().y,shift:parseFloat(getComputedStyle(document.body).getPropertyValue("--public-home-logo-shift"))}})()');
        const t=Math.max(0,Math.min(1,(760-width)/280)),boost=1+.1*Math.max(0,Math.min(1,(760-width)/440));
        assert.ok(Math.abs(mobile.width-width*.5*boost)<2,"Minimum phone brand is 10% larger");
        if(priorCentered&&priorCentered.width-width===1)assert.ok(Math.abs(mobile.shift-priorCentered.shift)<.2&&Math.abs(layout.sign.height-priorCentered.height)<.1,"No breakpoint jump");
        priorCentered={width,shift:mobile.shift,height:layout.sign.height};
      }
      else{const c=layout.controls;assert.deepEqual(c.map(n=>n.text),["Projects","Sign in","Downloads","Settings"]);assert.ok(c.every(n=>Math.abs(n.rect.right-c[0].rect.right)<.1&&n.bg==="rgba(0, 0, 0, 0)"));assert.ok(c.slice(1).every((n,i)=>n.rect.top>=c[i].rect.bottom));assert.ok(Math.abs(c[0].rect.top-layout.logo.bottom-1.8*layout.block.height)<4);}


      if(q.overflow.length){
        await evalJS('document.getElementById("public-menu-toggle").click()');
        await until('!document.getElementById("public-menu-panel").hidden',"overflow opens at "+width);
        assert.deepEqual((await evalJS(overflowRead)).overflow,q.overflow);
        await evalJS('document.getElementById("public-menu-panel").querySelector("button").click()');
      }
    }
    assert.equal(counts[0],4);assert.ok(counts.at(-1)<4);assert.ok(new Set(counts).size>=2);
    console.log("PASS: Custom adaptive overflow widths and visible counts "+JSON.stringify(counts));
    await until('!document.getElementById("studio-preview-toggle").hidden',"Landing opener available");
    await evalJS('document.getElementById("studio-preview-toggle").click()');
    await until('document.getElementById("studio-preview-sidebar").dataset.open==="true"&&document.getElementById("studio-preview-toggle").hidden',"Landing dismissal before sidebar");
    await evalJS('document.getElementById("studio-preview-collapse").click()');
    await until('!document.getElementById("studio-preview-toggle").hidden&&document.getElementById("studio-preview-toggle").getAttribute("aria-expanded")==="false"',"Landing sidebar collapse");
    await cmd("Page.reload",{ignoreCache:true});
    await until('document.body.dataset.studioTopbar==="custom"&&document.readyState==="complete"',"saved style on reload");
    await cmd("Page.navigate",{url:origin+"/canvas?release="+(process.env.GITHUB_SHA||Date.now())});
    await until('document.body.dataset.studioCanvas==="true"&&document.readyState==="complete"',"Canvas independent controls");
    assert.equal(await evalJS('!!document.getElementById("studio-topbar-lab")||!!document.getElementById("studio-topbar-editor")'),false);
    await cmd("Page.navigate",{url:"https://dofinances.com/?release="+(process.env.GITHUB_SHA||Date.now())});
    await until('document.readyState==="complete"&&document.body.dataset.publicLandingDesign==="mosaic"&&!!document.getElementById("studio-custom-github")',"promoted production navigation");
    assert.equal(await evalJS('!!document.querySelector("#studio-topbar-lab,#studio-preview-sidebar,#studio-mosaic-drawer,#studio-mosaic-lab,#studio-topbar-editor")||!!document.body.dataset.studioPreview'),false);
    assert.equal(await evalJS('document.body.dataset.studioTopbar'),"custom");
    assert.ok(await evalJS('!!document.querySelector("link[href*=studio-topbar]")'));
    await mouse("mouseMoved",640,400);
    await until('('+customRead+').color==="rgb(75, 75, 75)"',"Promoted production text color");
    assert.deepEqual(await evalJS(readTextPaint),expectedTextPaint,"Promoted production shadow-free lettering and 44px bar");
    assert.equal(await evalJS('!!document.querySelector("#public-desert-button,.studio-custom-mountain,script[src*=public-home-desert],link[href*=public-home-desert]")'),false,"Retired corner animation and toggle absent on production");
    for(const width of [1280,960,800,761,760,759,640,500,390,320]){
      await cmd("Emulation.setDeviceMetricsOverride",{width,height:844,deviceScaleFactor:1,mobile:width<749});
      await pause(240);
      const q=await evalJS(overflowRead);
      assert.deepEqual([...q.visible,...q.overflow].sort(),["Home","About","Work","Contact"].sort());
      assert.ok(q.fits,"Promoted production labels fit their actual available width "+JSON.stringify(q));
      assert.equal(q.menu!=="none",q.overflow.length>0);
    }
    console.log("PASS: Custom-only Studio and promoted production top bars, calibrated typography, fixed dividers and interactions, desktop/mobile bounds, mobile menu, saved selection and editor isolation");
  }else if(["studio-logo","apex-logo"].includes(process.env.DOFINANCES_SMOKE_TARGET)){
    // Real WebGPU render passes into an owned offscreen attachment, not
    // an emulated ready state. The Linux CI swapchain is not reliable.
    const apex=process.env.DOFINANCES_SMOKE_TARGET==="apex-logo";
    const origin=apex?(process.env.PUBLIC_HOME_ORIGIN||"https://dofinances.com"):(process.env.STUDIO_PREVIEW_ORIGIN||"https://stu.dofinances.com");
    await cmd("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"reduce"}]});
    await cmd("Page.navigate",{url:origin+(apex?"/":"/landing-page")+"?webgpu-offscreen-ci=1&glass-source-proof=1&release="+(process.env.GITHUB_SHA||Date.now())});
    await until('window.__dashboardWebGPU?.status==="ready"&&window.__dashboardWebGPU?.studioLogoBackdrop?.icons===15&&window.__dashboardGpuControls?.sourceRegionDigest',"actual GPU logo lower attachment");
    await until('document.querySelectorAll(".cta6-tile--icon[data-studio-surface-ready=true]").length===15',"mounted optical worker");
    if(apex)await until('window.__dashboardWebGPU?.track?.introComplete&&window.__dofPublicRouter?.state==="home"&&document.getElementById("public-route-content")?.hidden',"settled interactive apex Home");
    if(apex||covers("backdrop")){
    const point=await evalJS(`(()=>{
      const brand=document.getElementById("dashboard-title").getBoundingClientRect();
      const candidates=[...document.querySelectorAll(".cta6-tile--icon")].map(t=>{
        const r=t.getBoundingClientRect(),s=getComputedStyle(t),x=r.left+r.width/2,y=r.top+r.height/2;
        return {slug:t.dataset.homeProjectIcon,x,y,w:r.width,h:r.height,alpha:Number(s.opacity)*Number(s.getPropertyValue("--public-icon-spatial-alpha")||1),
          score:Math.hypot(x-Math.max(brand.left,Math.min(x,brand.right)),y-Math.max(brand.top,Math.min(y,brand.bottom)))};
      }).filter(q=>{
        const hit=document.elementFromPoint(q.x,q.y);
        return q.alpha>${apex?".8":".1"}&&q.x>30&&q.y>65&&q.x<innerWidth-30&&q.y<innerHeight-65&&hit?.closest(".dashboard-home")&&
          !hit.closest("#studio-preview-sidebar,#studio-preview-toggle,#global-menu,.cta6-bottom-action,#public-menu-panel,button,a:not([data-home-project-link]),input,select,textarea");
      });
      return candidates.sort((a,b)=>a.score-b.score)[0]||null;
    })()`);
    assert.ok(point,"Visible square near the logo");
    const box=[point.x-point.w*.4,point.y-point.h*.4,point.w*.8,point.h*.8];
    const read=kind=>evalJS('window.__dashboardGpuControls.sourceRegionDigest('+JSON.stringify(kind)+','+JSON.stringify(box)+',"numeric")');
    const base=await read("base"),dark=await read("studio-logo");
    assert.deepEqual([base.width,base.height],[dark.width,dark.height]);
    assert.ok(dark.values.some((v,i)=>i%4!==3&&Math.abs(v-base.values[i])>.003),"Actual lower attachment contains square/icon color rather than raw wallpaper");
    const before=await evalJS("window.__dashboardWebGPU.studioLogoBackdrop");
    const iconScaleProbe=()=>evalJS(`(()=>{const t=document.querySelector('[data-home-project-icon='+JSON.stringify(${JSON.stringify(point.slug)})+']'),img=t.querySelector("img"),i=window.__dashboardWebGPU.glassSilhouettes?.homeIcons.find(i=>i.slug===t.dataset.homeProjectIcon);return {scale:Number(t.dataset.studioIconScale||1),width:i?.bounds[2],square:i?.squareRect?.[2],dom:img.getBoundingClientRect().width}})()`);
    const iconRest=await iconScaleProbe();
    await mouse("mouseMoved",point.x,point.y);
    await until('window.__dashboardWebGPU?.studioLogoBackdrop?.activeEmission>0&&window.__dashboardWebGPU.studioLogoBackdrop.emissionUploads>'+before.emissionUploads,"actual live optical texture uploaded");
    await pause(250);
    if(!apex){
      const fixedGeometry=async label=>{
        const q=await iconScaleProbe();
        assert.equal(q.scale,1,label+" does not set a scale multiplier");
        for(const key of ["width","square","dom"])assert.ok(Math.abs(q[key]/iconRest[key]-1)<.002,label+" preserves "+key+" "+JSON.stringify({rest:iconRest,current:q}));
      };
      await fixedGeometry("Hover");
      await mouse("mousePressed",point.x,point.y,"left",1);
      await pause(200);await fixedGeometry("Hold");
      await mouse("mouseReleased",point.x,point.y,"left",0);
      await pause(150);await fixedGeometry("Click release");
    }
    const lit=await read("studio-logo"),baseAfter=await read("base");
    assert.deepEqual(baseAfter.values,base.values,"No optical feedback into original wallpaper");
    let maxGain=0;
    for(let i=0;i<lit.values.length;i++)if(i%4!==3)maxGain=Math.max(maxGain,lit.values[i]-dark.values[i]);
    assert.ok(maxGain>.025,"Actual completed lower attachment includes illuminated optical source");
    const audit=await evalJS("window.__dashboardWebGPU.studioLogoBackdrop");
    assert.ok(audit.squareInstances>16&&audit.icons===15&&audit.mipCount>1&&audit.frames>before.frames);
    await mouse("mouseMoved",5,5);
    await until('window.__dashboardWebGPU?.studioLogoBackdrop?.activeEmission===0',"live glow cleared after decay");
    const cleared=await read("studio-logo");
    assert.ok(cleared.values.every((v,i)=>Math.abs(v-dark.values[i])<.003),"Logo lower attachment returns to unilluminated mosaic");
    console.log("PASS: real offscreen GPU "+(apex?"apex":"Studio")+" logo backdrop with squares, icons, live screen-blended emission and clean decay "+JSON.stringify({audit,maxGain,point}));
    }
    if(!apex&&smokePart!=="backdrop"){
      const probe='(()=>{const b=document.querySelector("[data-studio-projects-clock]"),s=getComputedStyle(b),r=b.getBoundingClientRect(),a=window.__dashboardWebGPU;return {x:r.x+r.width/2,y:r.y+r.height/2,left:r.left,right:r.right,top:r.top,bottom:r.bottom,visibleWidth:r.width,breakpoint:+document.body.dataset.homeLogoBreakpoint,font:parseFloat(s.fontSize),logo:parseFloat(getComputedStyle(document.getElementById("dashboard-title")).fontSize),background:s.backgroundColor,shadow:s.boxShadow,ready:b.hasAttribute("data-glass-text-ready"),...a.studioProjectsClock,frame:a.frameCount,completion:a.homeGpuCompletionMs,inFlight:a.homeGpuFramesInFlight}})()';
      await until('window.__dashboardWebGPU?.studioProjectsClock?.coverage>0',"independent clock glyph");
      await until('window.__dashboardWebGPU.studioProjectsClock?.glow===1&&Math.abs(window.__dashboardWebGPU.studioProjectsClock.scale-1.039)<.001',"clock resting optical state");
      const rest=await evalJS(probe);assert.ok(rest.ready&&rest.coverage>0);assert.equal(rest.highlightFootprint,"local-normal");assert.equal(rest.edgeCoverage,rest.vector?"analytic-vector":"browser-destination");assert.equal(rest.material,"clock-text");assert.equal(rest.background,"rgba(0, 0, 0, 0)");assert.equal(rest.shadow,"none");assert.ok(Math.abs(rest.font-157.5*.5*.75/1.039)<.01);
      const settleClock=async(width,height,beforeFrame)=>{
        const predicate='(()=>{const b=document.querySelector("[data-studio-projects-clock]"),s=getComputedStyle(b),r=b.getBoundingClientRect(),logo=document.getElementById("dashboard-title"),ls=getComputedStyle(logo),a=window.__dashboardWebGPU,c=a?.studioProjectsClock;return innerWidth==='+width+'&&innerHeight==='+height+'&&a?.frameCount>'+beforeFrame+'&&a.resizePending===false&&!a.homeGpuFramesInFlight&&c?.coverage>0&&!c.geometryPending&&Math.abs(c.fontSize-parseFloat(s.fontSize))<.01&&Math.abs(c.layoutWidth-parseFloat(s.width))<.05&&Math.abs(c.layoutHeight-parseFloat(s.height))<.05&&c.maskDpr===devicePixelRatio&&Math.abs(c.scale-1.039)<.001&&c.glow===1&&r.left>=-1&&r.right<=innerWidth+1&&(document.body.dataset.homeLayout==="centered"?Math.abs(parseFloat(ls.width)-innerWidth/2*(1+.10*Math.max(0,Math.min(1,(760-innerWidth)/440))))<2:Math.abs(parseFloat(ls.fontSize)-157.5)<.01)})()';
        await until(predicate,"settled clock and current-size glyph mask "+width+"x"+height);
        return evalJS(probe);
      };
      let stable=rest,after=rest;
      const timings=[];
      if(covers("layout")){
      await mouse("mouseMoved",rest.x,rest.y);
      await until('window.__dashboardWebGPU.studioProjectsClock?.glow===1.4&&Math.abs(window.__dashboardWebGPU.studioProjectsClock.scale-1.08056)<.001',"clock hover");
      const hover=await evalJS(probe);
      const anchored=(a,b,label)=>{
        assert.ok(Math.abs(a.right-b.right)<.1&&Math.abs(a.y-b.y)<.1,label+" preserves right edge and vertical center");
        assert.ok(Math.abs((a.top-b.top)-(b.bottom-a.bottom))<.1,label+" vertical symmetry");
      };
      anchored(rest,hover,"Hover DOM");
      assert.ok(hover.left<rest.left&&hover.top<rest.top&&hover.bottom>rest.bottom);
      await mouse("mousePressed",rest.x,rest.y,"left",1);
      await until('window.__dashboardWebGPU.studioProjectsClock?.glow>1.7&&Math.abs(window.__dashboardWebGPU.studioProjectsClock.scale-1.0481432)<.001',"clock press");
      anchored(hover,await evalJS(probe),"Press DOM");
      await mouse("mouseReleased",rest.x,rest.y,"left",0);await mouse("mouseMoved",5,5);
      // The formerly inert clock now activates the real Studio detail route.
      // Verify the physical click and reverse navigation before resuming
      // all original resting-clock and optical pixel assertions.
      await until('location.pathname==="/project-template"&&!!document.querySelector("[data-project-detail=project-template].is-settled")',"clock click activates template");
      await evalJS('history.back()');
      await until('location.pathname==="/landing-page"&&window.__dofPublicRouter?.state==="home"&&document.getElementById("public-route-content").hidden',"clock returns from template");
      await until('window.__dashboardWebGPU.studioProjectsClock?.glow===1&&Math.abs(window.__dashboardWebGPU.studioProjectsClock.scale-1.039)<.001',"clock release");
      let previousWidth=0;
      for(const width of [320,390,650,950,1100,1280]){
        const before=await evalJS(probe);
        await cmd("Emulation.setDeviceMetricsOverride",{width,height:940,deviceScaleFactor:1,mobile:false});
        const q=await settleClock(width,940,before.frame);
        assert.ok(q.left>=-1&&q.right<=width+1,"clock inside viewport "+JSON.stringify(q));
        assert.ok(q.visibleWidth>=previousWidth-.1,"monotonic resting clock width");
        previousWidth=q.visibleWidth;
        if(width===320)assert.ok(Math.abs(q.font-q.logo*.5/1.1)<.1,"former minimum hover geometry");
        if(width>=q.breakpoint)assert.ok(Math.abs(q.font-157.5*.5*.75/1.039)<.01,"old maximum breakpoint retained");
        assert.ok(q.ready);
        timings.push({width,prepMs:q.prepMs,completionMs:q.completion,uploads:q.maskUploads,geometryBuilds:q.geometryBuilds});
      }
      stable=await evalJS(probe);
      for(let i=0;i<8;i++){await mouse("mouseMoved",stable.x,stable.y);await mouse("mouseMoved",5,5);}
      await until('window.__dashboardWebGPU.studioProjectsClock?.glow===1&&Math.abs(window.__dashboardWebGPU.studioProjectsClock.scale-1.039)<.001',"rapid pointer exit");
      after=await settleClock(1280,940,stable.frame);assert.ok(after.maskUploads>=stable.maskUploads);assert.equal(after.geometryBuilds,stable.geometryBuilds);assert.equal(after.coverageMode,"destination-pixel");assert.ok(Math.abs(after.sampleDensity-after.maskDpr*after.scale)<.0001);assert.ok((after.inFlight||0)<=1);
      console.log("PASS: clock resting/hover/press, physical route activation, responsive widths and rapid pointer reuse "+JSON.stringify({timings,stable,after}));
      }
      // Prove actual color output, not just a DOM attribute or shader compilation.
      if(covers("tint")||covers("ink")){
      const clockBox=await evalJS('(()=>{const r=document.querySelector("[data-studio-projects-clock]").getBoundingClientRect();return [r.left,r.top,r.width,r.height]})()');
      const display=()=>evalJS('window.__dashboardGpuControls.clockDisplayProof('+JSON.stringify(clockBox)+')');
      const setTint=async(hex,alpha=1,readback=true)=>{
        const rgb=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255);
        const effective=alpha*(hex.length===9?parseInt(hex.slice(7),16)/255:1);
        const tint=[...rgb,effective].join(" ");
        const prev=await evalJS(probe);
        await evalJS('(()=>{const b=document.querySelector("[data-studio-projects-clock]");b.dataset.clockTint='+JSON.stringify(tint)+';return true})()');
        await until('window.__dashboardWebGPU.frameCount>'+prev.frame+'&&!window.__dashboardWebGPU.homeGpuFramesInFlight',"adaptive clock frame");
        const q=await evalJS(probe);assert.equal(q.maskUploads,prev.maskUploads);assert.equal(q.geometryBuilds,prev.geometryBuilds);
        assert.ok(Math.abs(q.tint[3]-effective)<.00001);
        if(q.tint[3]>0)assert.ok(Math.abs(q.tintFontSize-q.font)<.01);
        if(readback)return display();
      };
      if(covers("tint")){
      const reference=await display();
      const blackTint=await setTint("#000000",1),halfTint=await setTint("#000000",.5),clearTint=await setTint("#000000",0);
      assert.ok(blackTint.mean<halfTint.mean&&halfTint.mean<reference.mean,"Black density and alpha affect real fragment output");
      assert.equal(clearTint.digest,reference.digest,"Zero alpha is pixel-exact neutral");
      const blueTint=await setTint("#2233ff",1);
      assert.notEqual(blueTint.digest,blackTint.digest,"Hue produces different optical output");
      const rgba=await setTint("#ff993380",.7);
      assert.notEqual(rgba.digest,blueTint.digest);
      const alphaZero=await setTint("#12345600",1);assert.equal(alphaZero.digest,reference.digest,"Zero alpha is pixel-exact neutral");
      const whiteTint=await setTint("#ffffff",1);assert.equal(whiteTint.digest,reference.digest,"White is pixel-exact neutral");
      await evalJS('(()=>{const b=document.querySelector("[data-studio-projects-clock]");delete b.dataset.clockTint;return true})()');
      await until('window.__dashboardWebGPU.studioProjectsClock?.tint?.[3]===0',"neutral clock reset");
      console.log("PASS: adaptive clock GPU pixel proof "+JSON.stringify({reference,blackTint,halfTint,clearTint,blueTint,rgba,alphaZero,whiteTint}));
      }
      if(covers("ink")){
      // The CSS rectangle alone cannot prove glyph scaling: the shader
      // formerly capped its scale at 1.05 while CSS reached 1.08056.
      // Differential black-tint readback isolates actual ink from the
      // unchanged backdrop in a shared region containing both states.
      const inkBox=[Math.floor(stable.left)-16,Math.floor(stable.top)-12,
        Math.ceil(stable.visibleWidth)+32,Math.ceil(stable.bottom-stable.top)+24];
      const pixels=()=>evalJS('window.__dashboardGpuControls.clockDisplayProof('+JSON.stringify(inkBox)+',"pixels")');
      const inkBounds=async()=>{
        await setTint("#000000",0,false);const a=await pixels();
        await setTint("#000000",1,false);const b=await pixels();
        await setTint("#000000",0,false);
        let left=a.width,top=a.height,right=-1,bottom=-1;
        for(let y=0;y<a.height;y++)for(let x=0;x<a.width;x++){
          const i=(y*a.width+x)*4;
          if(Math.max(...[0,1,2].map(c=>Math.abs(a.pixels[i+c]-b.pixels[i+c])))<8)continue;
          left=Math.min(left,x);top=Math.min(top,y);right=Math.max(right,x);bottom=Math.max(bottom,y);
        }
        assert.ok(right>left&&bottom>top,"Tint differential finds rendered glyph ink");
        return {left,right,top,bottom};
      };
      const restInk=await inkBounds();
      await mouse("mouseMoved",stable.x,stable.y);
      await until('window.__dashboardWebGPU.studioProjectsClock?.glow===1.4&&Math.abs(window.__dashboardWebGPU.studioProjectsClock.scale-1.08056)<.001&&!window.__dashboardWebGPU.homeGpuFramesInFlight',"settled hover glyph");
      const hoverInk=await inkBounds();
      const leftGrowth=restInk.left-hoverInk.left,rightGrowth=hoverInk.right-restInk.right;
      assert.ok(leftGrowth>1&&Math.abs(rightGrowth)<=3,
        "Actual GPU ink expands left with a fixed right edge: "+JSON.stringify({restInk,hoverInk,leftGrowth,rightGrowth}));
      const topGrowth=restInk.top-hoverInk.top,bottomGrowth=hoverInk.bottom-restInk.bottom;
      assert.ok(topGrowth>=0&&bottomGrowth>=0&&Math.abs(topGrowth-bottomGrowth)<=2,
        "Actual GPU ink expands vertically without drifting: "+JSON.stringify({restInk,hoverInk,topGrowth,bottomGrowth}));
      console.log("PASS: right-anchored GPU clock ink growth "+JSON.stringify({restInk,hoverInk,leftGrowth,rightGrowth,topGrowth,bottomGrowth}));
      await mouse("mouseMoved",5,5);
      await until('window.__dashboardWebGPU.studioProjectsClock?.glow===1&&Math.abs(window.__dashboardWebGPU.studioProjectsClock.scale-1.039)<.001',"clock restored after ink proof");
      await evalJS('(()=>{const b=document.querySelector("[data-studio-projects-clock]");delete b.dataset.clockTint;return true})()');
      }
      }
      if(covers("utilities")){
      const utilitySelector=".cta6-bottom-action > [data-studio-utility],.cta6-bottom-action > a[data-home-cta-glass]";
      const utilityState=i=>'(()=>{const n=document.querySelectorAll('+JSON.stringify(utilitySelector)+')['+i+'],r=n.getBoundingClientRect(),c=window.__dashboardWebGPU?.homeCtaGlass?.capsules['+i+'];return {held:n.hasAttribute("data-studio-utility-held"),x:r.x+r.width/2,y:r.y+r.height/2,w:r.width,h:r.height,scale:r.height/n.offsetHeight,tint:parseFloat(getComputedStyle(n).getPropertyValue("--home-cta-tint")),gpu:c?.height,radius:c?.radius}})()';
      const utilitySettled=(i,scale,held)=>'(()=>{const v='+utilityState(i)+';return v.held==='+held+'&&Math.abs(v.scale-'+scale+')<.003&&Math.abs(v.gpu-v.h)<.18&&Math.abs(v.radius-12*'+scale+')<.18&&Math.abs(v.tint-'+(scale===1?0:1)+')<.01})()';
      await cmd("Emulation.setDeviceMetricsOverride",{width:800,height:844,deviceScaleFactor:1,mobile:false});
      await mouse("mouseMoved",5,5);
      await until('innerWidth===800&&document.body.dataset.homeLayout==="centered"&&!matchMedia("(hover:none) and (pointer:coarse)").matches',"Desktop centered utility layout");
      for(let i=0;i<3;i++){
        await until(utilitySettled(i,1,false),"Desktop utility "+i+" at rest");
        const before=await evalJS(utilityState(i));
        await mouse("mouseMoved",before.x,before.y);
        await until(utilitySettled(i,1.08,false),"Desktop utility "+i+" hover enlarges DOM and GPU");
        assert.ok(await evalJS("document.querySelectorAll("+JSON.stringify(utilitySelector)+")["+i+"].matches(':hover')"),"Actual mouse hover targets utility "+i);
        await mouse("mouseMoved",5,5);
        await until(utilitySettled(i,1,false),"Desktop utility "+i+" leave restores rest");
      }
      console.log("PASS: all three Studio utility mouse hovers enlarge with synchronized GPU radius and return to rest");
      await cmd("Emulation.setTouchEmulationEnabled",{enabled:true,maxTouchPoints:1});
      await cmd("Emulation.setDeviceMetricsOverride",{width:390,height:844,deviceScaleFactor:1,mobile:true});
      const touchRest=await settleClock(390,844,after.frame);
      assert.ok(await evalJS('matchMedia("(hover:none) and (pointer:coarse)").matches'),"Touch emulation active");
      await until('window.__dashboardWebGPU?.homeCtaGlass?.capsules.length===3&&window.__dashboardWebGPU.homeCtaGlass.capsules.every(c=>c.paintOwner==="gpu-single-fragment"&&c.tint===0&&c.opacity>.99)',"Studio utility GPU resting state");
      const utilityRects=await evalJS('[...document.querySelectorAll(".cta6-bottom-action > [data-studio-utility],.cta6-bottom-action > a[data-home-cta-glass]")].map(n=>{const r=n.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2,1,1]})');
      assert.equal(utilityRects.length,3);
      for(const rect of utilityRects){
        const pixel=await evalJS('window.__dashboardGpuControls.clockDisplayProof('+JSON.stringify(rect)+',"pixels")');
        assert.ok([[25,27,33,255],[33,27,25,255]].some(expected=>expected.every((v,i)=>v===pixel.pixels[i])),"Exact resting GPU pigment "+JSON.stringify({rect,pixel}));
      }
      const geometry=await evalJS('window.__dashboardWebGPU.homeCtaGlass.capsules.map(c=>({width:c.width,height:c.height,radius:c.radius}))');
      assert.equal(geometry.length,3);
      assert.ok(geometry.every(c=>Math.abs(c.height-54)<.15&&Math.abs(c.radius-12)<.15),JSON.stringify(geometry));
      assert.deepEqual(geometry.map(c=>Math.round(c.width)),[54,100,54]);
      console.log("PASS: Studio utility resting GPU pigment and new rounded geometry on all three touch buttons");
      for(let i=0;i<3;i++){
        const before=await evalJS(utilityState(i));
        await touch("touchStart",before.x,before.y);
        await until(utilitySettled(i,1.08,true),"Utility "+i+" touch hold enlarges DOM and GPU");
        await pause(220);
        assert.ok((await evalJS(utilityState(i))).scale>1.075,"Long hold stays enlarged");
        await cmd("Input.dispatchTouchEvent",{type:"touchCancel",touchPoints:[]});
        await until(utilitySettled(i,1,false),"Utility "+i+" cancellation restores rest");
      }
      console.log("PASS: all three Studio utility touch holds enlarge with synchronized GPU radius and cancel cleanly");
      assert.ok(await evalJS('document.elementFromPoint('+touchRest.x+','+touchRest.y+')?.closest("[data-studio-projects-clock]")!==null'),"Touch hit targets clock");
      await touch("touchStart",touchRest.x,touchRest.y);
      await until('document.querySelector("[data-studio-projects-clock]").hasAttribute("data-studio-clock-touch-pressed")&&window.__dashboardWebGPU?.studioProjectsClock?.glow>1.7&&Math.abs(window.__dashboardWebGPU.studioProjectsClock.scale-1.00783)<.001',"clock touch press");
      await touch("touchMove",touchRest.x,Math.max(100,touchRest.y-140));
      await until('!document.querySelector("[data-studio-projects-clock]").hasAttribute("data-studio-clock-touch-pressed")',"drag clears pressed glyph");
      await touch("touchEnd",touchRest.x,touchRest.y);
      await until('window.__dashboardWebGPU?.studioProjectsClock?.glow===1',"clock touch drag release");
      const touchAfter=await settleClock(390,844,touchRest.frame);assert.ok(touchAfter.maskUploads>=touchRest.maskUploads);assert.equal(touchAfter.geometryBuilds,touchRest.geometryBuilds);assert.equal(touchAfter.coverageMode,"destination-pixel");assert.ok(Math.abs(touchAfter.sampleDensity-touchAfter.maskDpr*touchAfter.scale)<.0001);assert.ok((touchAfter.inFlight||0)<=1);
      console.log("PASS: Studio independent clock text, continuous capped width, former-hover rest, no capsule, hover/press scales, rapid hover and touch drag reuse and responsive glyph coverage "+JSON.stringify({timings,stable,after,touchRest,touchAfter}));
      await cmd("Emulation.setTouchEmulationEnabled",{enabled:false});
      await cmd("Emulation.setDeviceMetricsOverride",{width:640,height:470,deviceScaleFactor:3,mobile:false});
      await until("devicePixelRatio===3&&innerWidth===640&&innerHeight===470","3x browser viewport");
      await evalJS('window.dispatchEvent(new Event("resize"))');
      try{
        // A complete 1920x1278+ software-GPU submission can exceed the
        // ordinary 18-second DOM wait; require actual completed output.
        await until('window.__dashboardWebGPU?.studioProjectsClock?.maskDpr===3&&window.__dashboardWebGPU.outputLattice?.dpr===3&&window.__dashboardWebGPU.outputLattice?.width===1920&&!window.__dashboardWebGPU.resizePending&&!window.__dashboardWebGPU.homeGpuFramesInFlight',"3x destination density",360);
      }catch(error){console.error("Clock density diagnostic",await evalJS('(()=>{const a=window.__dashboardWebGPU;return {dpr:devicePixelRatio,width:innerWidth,height:innerHeight,clock:a?.studioProjectsClock,output:a?.outputLattice,inFlight:a?.homeGpuFramesInFlight,completion:a?.homeGpuCompletionMs,resizePending:a?.resizePending,resizeSubmissions:a?.resizeSubmissions,resizeCompletions:a?.resizeCompletions,errors:a?.errors}})()'));throw error;}
      const dense=await evalJS(probe);
      assert.equal(dense.coverageMode,"destination-pixel");
      assert.ok(Math.abs(dense.sampleDensity-dense.maskDpr*dense.scale)<.0001);
      await evalJS('(()=>{const b=document.querySelector("[data-studio-projects-clock]");b.style.setProperty("font-size","800px","important");window.dispatchEvent(new Event("dofinances:studio-mosaic-change"));})()');
      await until('window.__dashboardWebGPU?.studioProjectsClock?.fontSize===800&&window.__dashboardWebGPU.studioProjectsClock.maskDpr===3&&!window.__dashboardWebGPU.homeGpuFramesInFlight',"oversized glyph destination",360);
      const large=await evalJS(probe);
      assert.ok(large.coverage>0&&large.width<=640*3+2*(26*3+3)&&large.height<=470*3+2*(26*3+3),"Only visible glyph region and optical halo are allocated");
      assert.equal(large.coverageMode,"destination-pixel");assert.equal(large.highlightFootprint,"local-normal");
      console.log("PASS: destination resolution and clipped large glyph "+JSON.stringify({dense,large}));
      }

    }
  }else if(["optics","apex-optics"].includes(process.env.DOFINANCES_SMOKE_TARGET)){
    // Independent live production optical check. The CI software GPU
    // may fail the unrelated native glass swapchain. Do not spoof
    // readiness or change glass; test the actual deployed optical module
    // and its worker/canvas against the actual production SVG.
    const apex=process.env.DOFINANCES_SMOKE_TARGET==="apex-optics";
    const origin=apex?(process.env.PUBLIC_HOME_ORIGIN||"https://dofinances.com"):(process.env.STUDIO_PREVIEW_ORIGIN||"https://stu.dofinances.com");
    await cmd("Page.navigate",{url:origin+(apex?"/":"/landing-page")+"?release="+(process.env.GITHUB_SHA||Date.now())});
    await until('document.readyState==="complete"&&document.querySelector(".cta6-tile--icon img")?.complete',"live optical source and icon");
    await until('document.querySelectorAll(".cta6-tile--icon[data-studio-surface-ready=true] .studio-surface-light").length===15',"all fifteen actual mounted optical surfaces");
    const mounted=await evalJS(`(async()=>{
      const entry=document.querySelector('script[src*="public-home-icon-glow"]'),m=await import(entry.src);
      const canvases=[...document.querySelectorAll(".cta6-tile--icon .studio-surface-light")];
      return {preview:document.body.dataset.studioPreview??null,links:document.querySelectorAll("[data-home-project-link]").length,
        allWorker:canvases.length===15&&canvases.every(c=>m.readSurfaceLight(c,{history:false})?.backend==="worker"),
        allMesh:canvases.every(c=>m.readSurfaceLight(c,{history:false})?.mesh.model==="continuous-adaptive-triangles"),
        allScreen:canvases.every(c=>getComputedStyle(c).mixBlendMode==="screen"&&getComputedStyle(c).transitionDuration==="0s"),
        noDuplicate:[...document.querySelectorAll(".studio-icon-glow,.studio-square-glow")].every(e=>getComputedStyle(e).display==="none"),
        versioned:/[?&]v=[a-f0-9]{16}/.test(entry.src)};
    })()`);
    assert.equal(mounted.preview,apex?null:"landing-page");
    assert.equal(mounted.links,apex?15:0);
    assert.ok(mounted.allWorker&&mounted.allMesh&&mounted.allScreen&&mounted.noDuplicate&&mounted.versioned,"Actual mounted shared landing optics, without duplicate emitters");
    console.log("PASS: "+origin+" mounted shared optical renderer "+JSON.stringify(mounted));
    const result=await evalJS(`(async()=>{
      const entry=document.querySelector('script[src*="public-home-icon-glow"]');
      const source=await fetch(entry.src).then(r=>r.text());
      const match=source.match(/from\\s+"(\\.\\/public-home-glow-surface\\.js[^"]*)"/);
      if(!match)throw Error("Missing deployed optical module");
      const m=await import(new URL(match[1],entry.src).href),g=await import(entry.src);
      const tile=document.createElement("div"),img=document.querySelector(".cta6-tile--icon img").cloneNode();
      tile.className="cta6-tile--icon";tile.style.cssText="position:fixed;width:100px;height:100px;left:0;top:0;border-radius:17px;z-index:99999";
      document.body.append(tile);tile.append(img);
      const state=m.createSurfaceLight(tile,img,g.ICON_GLOW_PALETTES[0],g.ICON_GLOW_FIELDS[0],g.glowLinearRGB),c=tile.querySelector(".studio-surface-light");
      const delay=ms=>new Promise(r=>setTimeout(r,ms));
      const wait=async(test,label)=>{for(let i=0;i<300;i++){const f=m.readSurfaceLight(c);if(f&&test(f))return f;await delay(20);}throw Error(label+" "+c.dataset.surfaceError)};
      try{
        await wait(f=>!!f.peak,"worker ready and audited");
        const base=performance.now(),focus={proximity:1,sourceX:.5,sourceY:.5};
        const step=async(ms,power,target,position=focus)=>{
          const t=base+ms;m.updateSurfaceLight(state,power,target,position,t);
          const f=await wait(v=>v.time===t&&!!v.rendered,"presented optical timestamp "+ms);
          if(f.maximum>0&&(c.width!==f.size||c.height!==f.size))throw Error("Optical audit and actual backing extent disagree: "+JSON.stringify({time:t,auditSize:f.size,width:c.width,height:c.height}));
          return {rim:f.perimeterStrength,maximum:f.maximum,backend:f.backend,mesh:f.mesh.model,size:f.size,values:f.values.slice(),emitted:f.rendered.slice(),pixels:c.getContext("2d").getImageData(0,0,c.width,c.height).data};
        };
        const reference=await step(0,.75,.75),first=await step(100,1,1),rise=await step(145,1,1),peak=await step(190,1,1),half=await step(235,.985,0,null),off=await step(280,.97,0,null);
        const reverse=await step(940,.75,0,null);
        const reverseError=reverse.values.reduce((max,v,i)=>Math.max(max,Math.abs(v-reference.values[i])),0);
        const cleared=await step(3240,0,0,null);
        let maxRemoved=0,maxSlowDrop=0,maxCanvasError=0;
        for(let i=0;i<peak.emitted.length;i++){
          maxRemoved=Math.max(maxRemoved,peak.emitted[i]*.97-off.emitted[i]);
          maxSlowDrop=Math.max(maxSlowDrop,peak.values[i]-off.values[i]);
          const j=Math.floor(i/3)*4;maxCanvasError=Math.max(maxCanvasError,Math.abs(off.pixels[j+i%3]*off.pixels[j+3]/65025-off.emitted[i]));
        }
        const center=(Math.floor(off.size/2)*off.size+Math.floor(off.size/2))*3;
        const centerError=Math.abs(peak.emitted[center]*.97-off.emitted[center]);
        let directional=null;
        if(document.body.dataset.studioPreview==="landing-page"||document.body.dataset.publicLandingDesign==="mosaic"){
          const left={proximity:1,sourceX:.23,sourceY:.5,core:1},right={...left,sourceX:.77};
          await step(3400,1,1,left);const a=await step(3490,1,1,left);
          const b=await step(3580,1,1,right);
          const c=await step(3590,1,0,null),d=await step(5090,.5,0,null),e=await step(6590,0,0,null);
          // Hold the base uniformly saturated when changing position. New
          // emission should appear on the right perimeter without erasing
          // previous left-hand light.
          const y=Math.floor(a.size/2),l=(y*a.size+Math.round(a.size*.12))*3,r=(y*a.size+Math.round(a.size*.88))*3;
          const sum=(f,i)=>f.emitted[i]+f.emitted[i+1]+f.emitted[i+2];
          directional={leftGain:sum(b,l)-sum(a,l),rightGain:sum(b,r)-sum(a,r),release:[c.rim,d.rim,e.rim]};
        }
        return {directional,backend:off.backend,mesh:off.mesh,fade:m.PERIMETER_FADE_MS,rise:[first.rim,rise.rim,peak.rim],fall:[peak.rim,half.rim,off.rim],otherGlow:off.maximum,reverseError,cleared:cleared.maximum,maxCanvasError};
      }finally{m.disposeSurfaceLight(state);tile.remove();}
    })()`);
    assert.equal(result.backend,"worker");assert.equal(result.mesh,"continuous-adaptive-triangles");
    assert.equal(result.fade,3000);assert.ok(result.rise[1]>0&&result.rise[2]>=result.rise[1]);assert.ok(result.fall[1]>.9*result.fall[0]&&result.fall[2]>.9*result.fall[0]);
    {const d=result.directional;assert.ok(d.rightGain>.015&&d.leftGain>-.015,"Actual rendered perimeter follows position without instant erasure "+JSON.stringify(d));assert.ok(d.release[0]>0&&d.release[1]>0&&d.release[2]===0,"Perimeter retains a full three-second release "+JSON.stringify(d));}
    assert.ok(result.otherGlow>0&&result.reverseError<.00001&&result.cleared===0,"Actual icon light follows the same optical field at equal rising and falling power and clears");
    assert.ok(result.maxCanvasError<.012,"Actual displayed light matches the audited optical field "+JSON.stringify(result));
    console.log("PASS: "+origin+" live independent perimeter fade, native worker/canvas and unchanged icon decay "+JSON.stringify(result));
  }else if(process.env.DOFINANCES_SMOKE_TARGET!=="home"){
  const origin=process.env.STUDIO_PREVIEW_ORIGIN||"https://stu.dofinances.com";
  await cmd("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"reduce"}]});
  await cmd("Page.navigate",{url:origin+"/landing-page?"+gpuQuery+"release="+(process.env.GITHUB_SHA||Date.now())});
  await until('document.body.dataset.studioPreview==="landing-page"&&!!document.getElementById("studio-preview-toggle")',"landing preview");
  await waitGPU("Studio live GPU attachment ready");
  await until('window.__dashboardWebGPU?.activeOptics==="lp26"&&window.__dashboardWebGPU?.themesLP26?.mosaicSurfaces>0&&window.__dashboardWebGPU?.themesLP26?.activeSurfaces?.includes("wordmark")&&window.__dashboardWebGPU?.themesLP26?.activeSurfaces?.includes("action-clock")',"Landing LP26 mosaic and glyphs");
  assert.equal(await evalJS('window.__dashboardWebGPU.themesLP26.backend'),"linked-package-wgsl");
  await until('document.readyState==="complete"',"landing page readiness");
  await until('document.querySelectorAll(".cta6-tile--icon img").length===15&&[...document.querySelectorAll(".cta6-tile--icon img")].every(img=>img.complete&&img.naturalWidth>0)',"all 15 home mosaic icons");
  await until('document.querySelectorAll(".studio-icon-glow").length===15',"Shared glow accents");
  assert.equal(await evalJS('document.querySelectorAll("[data-home-project-link]").length'),0,"Studio remains a non-routing preview");
  if(covers("optics")){
  assert.equal(await evalJS('new Set([...document.querySelectorAll(".cta6-tile--icon")].map(t=>t.style.getPropertyValue("--studio-icon-color"))).size'),15);
  assert.equal(await evalJS('new Set([...document.querySelectorAll(".cta6-tile--icon")].map(t=>t.style.getPropertyValue("--studio-icon-color")+"|"+t.style.getPropertyValue("--studio-icon-color-secondary"))).size'),15);
  assert.equal(await evalJS('[...document.querySelectorAll(".studio-icon-glow")].filter(g=>g.querySelector(".studio-icon-glow-spill")&&g.querySelector(".studio-icon-glow-rim")&&g.querySelector(".studio-icon-glow-shape")&&g.querySelector(".studio-icon-glow-specular")).length'),15);
  await until('(()=>{const f=[...document.querySelectorAll(".studio-icon-glow-shape")].map(s=>getComputedStyle(s).backgroundImage);return f.length===15&&new Set(f).size===15&&f.every(v=>(v.match(/radial-gradient/g)||[]).length===2&&!v.includes("linear-gradient"))})()',"all fifteen applied curved gradients");
  assert.ok(await evalJS('[...document.querySelectorAll(".cta6-tile--icon")].every(t=>["--studio-icon-color","--studio-icon-color-secondary"].every(k=>t.style.getPropertyValue(k).trim().startsWith("oklch(0.82 ")))'),"Equal perceptual lightness for all 30 endpoints");
  assert.equal(await evalJS('document.querySelectorAll(".studio-square-glow").length'),15,"Glass-square illumination layers");
  assert.equal(await evalJS('document.querySelectorAll(".studio-icon-glow-white-core").length'),15);
  assert.equal(await evalJS('document.querySelectorAll(".studio-icon-glow-white-bloom").length'),15);
  assert.ok(await evalJS('[...document.querySelectorAll(".studio-icon-glow-white-core")].every(e=>getComputedStyle(e).backgroundImage.includes("rgb(255, 255, 255)"))'),"Neutral white emitting cores");
  assert.equal(await evalJS('document.querySelectorAll(".studio-icon-filament-mask").length'),45);
  try{
    await until('document.querySelectorAll(".cta6-tile--icon[data-studio-surface-ready=true] .studio-surface-light").length===15',"All fifteen actual optical fields prepared");
  }catch(error){
    console.error("Optical readiness diagnostics:",await evalJS('[...document.querySelectorAll(".cta6-tile--icon")].map(t=>({slug:t.dataset.homeProjectIcon,ready:t.dataset.studioSurfaceReady,canvas:!!t.querySelector(".studio-surface-light"),error:t.querySelector(".studio-surface-light")?.dataset.surfaceError,src:t.querySelector("img")?.src}))'));
    throw error;
  }
  assert.ok(await evalJS('[...document.querySelectorAll(".studio-surface-light")].every(c=>getComputedStyle(c).mixBlendMode==="screen"&&getComputedStyle(c).transitionDuration==="0s")'),"Visible emission is composited once without an additional easing layer");
  const bevels=await evalJS(`(async()=>{const m=await import(document.querySelector('script[src*="public-home-icon-glow"]').src);return [...document.querySelectorAll(".studio-surface-light")].map(c=>m.readSurfaceLight(c,{history:false})?.bevel)})()`);
  assert.equal(bevels.length,15);
  assert.ok(bevels.every(b=>b?.model==="inward-quarter-circle"&&b.radius===b.faceHeight&&Math.abs(b.radius/b.strokeWidth-.375)<1e-12&&b.curvedSamples>0),"Every actual rendered icon uses the inward quarter-circle stroke profile");
  console.log("PASS: inward quarter-circle stroke geometry on all fifteen live optical fields");
  assert.ok(await evalJS(`(async()=>{const m=await import(document.querySelector('script[src*="public-home-icon-glow"]').src);return [...document.querySelectorAll(".studio-surface-light")].every(c=>m.readSurfaceLight(c,{history:false})?.backend==="worker")})()`),"All fifteen optical surfaces render outside the animation thread");
  console.log("PASS: all fifteen Studio surfaces use the dedicated optical worker");
  const meshes=await evalJS(`(async()=>{const m=await import(document.querySelector('script[src*="public-home-icon-glow"]').src);return [...document.querySelectorAll(".studio-surface-light")].map(c=>m.readSurfaceLight(c,{history:false})?.mesh)})()`);
  assert.equal(meshes.length,15);
  assert.ok(meshes.every(m=>m?.model==="continuous-adaptive-triangles"&&m.vertices>0&&m.triangles>0&&m.vertices<65536),"All live icons use a compact continuous material-space mesh");
  assert.ok(meshes.every(m=>m.bytes>0&&m.litVertices>0&&m.bytes<8*1024*1024),"Packed geometry has bounded material-space memory");
  console.log("PASS: display-independent adaptive vector emission meshes, vertex counts "+meshes.map(m=>m.vertices).join(",")+"; packed total bytes "+meshes.reduce((n,m)=>n+m.bytes,0));
  await until('(async()=>{const layers=[...document.querySelectorAll(".studio-icon-glow")];const urls=layers.map(l=>l.style.getPropertyValue("--studio-filament-mask").slice(5,-2));return new Set(urls).size===15&&(await Promise.all(urls.map(async u=>{const r=await fetch(u);return r.ok&&(await r.text()).includes(\'stroke-width="0.62"\')}))).every(Boolean)})()',"All fifteen vector filament masks are served");
  const fields=await evalJS('[...document.querySelectorAll(".studio-icon-glow-shape")].map(s=>getComputedStyle(s).backgroundImage)');
  assert.equal(new Set(fields).size,15,"Unique rendered optical fields");
  assert.ok(fields.every(f=>(f.match(/radial-gradient/g)||[]).length===2&&!f.includes("linear-gradient")),"Two curved gradient lobes per icon");
  // Inspect a stable, visible icon using actual cursor input before testing
  // sidebar navigation. The native moving track is preserved in normal use.
  await cmd("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"reduce"}]});
  await pause(850);
  const expandedPoint=()=>evalJS(`(async()=>{
    const m=await import(document.querySelector('script[src*="public-home-icon-glow"]').src);
    const rows=[...document.querySelectorAll(".cta6-tile--icon")].map(t=>{
      const r=t.getBoundingClientRect(),i=t.querySelector("img").getBoundingClientRect(),s=getComputedStyle(t);
      return {slug:t.dataset.homeProjectIcon,r,i,radius:(parseFloat(s.borderTopLeftRadius)||0)*r.width/Math.max(1,t.hasAttribute("data-mosaic-mobile-geometry")?Number.parseFloat(t.style.width):t.offsetWidth),alpha:Number(s.opacity)*Number(s.getPropertyValue("--public-icon-spatial-alpha")||1)};
    }).filter(t=>t.alpha>=.025);
    const choices=[];
    for(const q of rows){
      if(q.alpha<.55)continue;
      const r=q.r,cx=r.x+r.width/2,cy=r.y+r.height/2;
      // Sample the actual newly reachable annulus, not four points at
      // one arbitrary distance. Every candidate lies strictly outside
      // the old 150% rectangular reach, and inside the current reach.
      for(const distance of [.755,.77,.79,.81,.83,.85,.87])for(const along of [0,-.15,.15,-.30,.30,-.45,.45,-.60,.60]){
        for(const [rawX,rawY] of [[cx+along*r.width,cy-distance*r.height],[cx+along*r.width,cy+distance*r.height],[cx-distance*r.width,cy+along*r.height],[cx+distance*r.width,cy+along*r.height]]){
          // CDP and native mouse events need not preserve fractional coordinates.
          // Rank the exact delivered point, still strictly outside the old reach.
          const x=Math.round(rawX),y=Math.round(rawY);
          if(Math.max(Math.abs(x-cx)/r.width,Math.abs(y-cy)/r.height)<=.75)continue;
          const hit=document.elementFromPoint(x,y);
          if(!hit?.closest(".dashboard-home")||hit.closest("button,a:not([data-home-project-link]),#studio-preview-sidebar,#studio-preview-toggle,#global-menu,.cta6-bottom-action,#public-menu-panel,input,select,textarea"))continue;
          const rank=rows.map(v=>({slug:v.slug,power:m.iconGlowAt(x,y,v.r,v.i,v.radius)})).sort((a,b)=>b.power-a.power);
          if(rank[0]?.slug===q.slug&&rank[0].power>.1)choices.push({slug:q.slug,x,y,power:rank[0].power});
        }
      }
    }
    return choices.sort((a,b)=>b.power-a.power)[0]||null;
  })()`);
  let wideMouse=await expandedPoint();
  // A frozen mosaic can present a phase in which every outer margin is
  // covered by another tile. Re-freeze at a new actual animation phase;
  // do not bypass the real pointer assertion.
  for(let i=0;!wideMouse&&i<4;i++){
    await cmd("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"no-preference"}]});
    await pause(450);
    await cmd("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"reduce"}]});
    await pause(350);
    wideMouse=await expandedPoint();
  }
  assert.ok(wideMouse,"Cursor target beyond former 150% reach; "+JSON.stringify(await evalJS('({gpu:document.body.dataset.gpuScene,tiles:[...document.querySelectorAll(".cta6-tile--icon")].map(t=>({slug:t.dataset.homeProjectIcon,opacity:getComputedStyle(t).opacity,alpha:getComputedStyle(t).getPropertyValue("--public-icon-spatial-alpha"),rect:t.getBoundingClientRect().toJSON()}))})')));
  await cmd("Input.dispatchMouseEvent",{type:"mouseMoved",x:5,y:5});
  const marginSelector=JSON.stringify('[data-home-project-icon="'+wideMouse.slug+'"]');
  const pointerBefore=await evalJS("performance.now()");
  await cmd("Input.dispatchMouseEvent",{type:"mouseMoved",x:wideMouse.x,y:wideMouse.y});
  const marginRead='(()=>{const t=document.querySelector('+marginSelector+');return {time:t.__dofGlowSampleTime||0,target:Number(t.style.getPropertyValue("--studio-glow-target")),power:Number(t.style.getPropertyValue("--studio-icon-glow"))}})()';
  // A busy software GPU can delay RAF beyond an arbitrary wall-clock sleep.
  // Require a new real controller sample AND the unchanged illumination threshold.
  try{await until('(()=>{const q='+marginRead+';return q.time>='+pointerBefore+'&&q.target>.1&&q.power>.1})()',"Cursor lights newly expanded margin",130);}
  catch(error){console.error("Expanded margin diagnostic",JSON.stringify({point:wideMouse,observed:await evalJS(marginRead),pointerBefore}));throw error;}
  const glowTarget=await evalJS('(()=>{for(const t of document.querySelectorAll(".cta6-tile--icon")){const r=t.getBoundingClientRect(),i=t.querySelector("img").getBoundingClientRect();if(r.left>250&&r.right<1000&&r.top>120&&r.bottom<450&&Number(getComputedStyle(t).getPropertyValue("--public-icon-spatial-alpha")||1)>.7)return {slug:t.dataset.homeProjectIcon,x:r.x+r.width/2,y:r.y+5,outerY:r.y-r.height*.12,coreY:r.y+r.height*.15,cornerX:r.x+r.width*.105,cornerY:r.y+r.height*.105,cx:i.x+i.width/2,cy:i.y+i.height/2}}return null})()');
  assert.ok(glowTarget,"Visible glow target");
  const intensity=()=>evalJS('Number(document.querySelector('+JSON.stringify('[data-home-project-icon="'+glowTarget.slug+'"]')+').style.getPropertyValue("--studio-glow-target"))');
  await cmd("Input.dispatchMouseEvent",{type:"mouseMoved",x:glowTarget.x,y:glowTarget.outerY});
  await pause(160);
  assert.ok(await intensity()>0,"Glow responds in expanded margin outside original tile");
  await cmd("Input.dispatchMouseEvent",{type:"mouseMoved",x:glowTarget.x,y:glowTarget.y});
  await pause(160);
  await pause(3000);
  const edgeGlow=await intensity();
  const distant=await evalJS('(()=>{const t=document.querySelector('+JSON.stringify('[data-home-project-icon="'+glowTarget.slug+'"]')+');return {icon:Number(getComputedStyle(t.querySelector(".studio-icon-glow")).opacity),square:Number(getComputedStyle(t.querySelector(".studio-square-glow")).opacity),blend:getComputedStyle(t.querySelector(".studio-icon-glow")).mixBlendMode}})()');
  assert.ok(distant.icon>0&&distant.square<distant.icon&&distant.blend==="screen","Distant light is localized rather than a square tint");
  assert.ok(await evalJS('(()=>{const t=document.querySelector('+JSON.stringify('[data-home-project-icon="'+glowTarget.slug+'"]')+');return Number(getComputedStyle(t.querySelector(".studio-icon-glow-filament-color")).opacity)>.7&&Number(getComputedStyle(t.querySelector(".studio-icon-glow-white-core")).opacity)<.25})()'),"Low-power light originates from a thin filament");
  await cmd("Input.dispatchMouseEvent",{type:"mouseMoved",x:glowTarget.cornerX,y:glowTarget.cornerY});await pause(160);
  assert.ok(await intensity()<.59,"Rounded core excludes its rectangular corner");
  await cmd("Input.dispatchMouseEvent",{type:"mouseMoved",x:glowTarget.cx,y:glowTarget.coreY});await pause(160);
  assert.ok(await intensity()>.83,"Bright rounded glass core uses the enlarged interaction region");
  await cmd("Input.dispatchMouseEvent",{type:"mouseMoved",x:glowTarget.cx,y:glowTarget.cy});
  await pause(160);
  assert.ok(edgeGlow>0&&edgeGlow<.6&&await intensity()>.85,"Glow must brighten inside the rounded glass core");
  const peakLayers='(()=>{const t=document.querySelector('+JSON.stringify('[data-home-project-icon="'+glowTarget.slug+'"]')+');return Number(getComputedStyle(t.querySelector(".studio-icon-glow-filament-color")).opacity)<.01&&Number(getComputedStyle(t.querySelector(".studio-icon-glow-white-core")).opacity)>.98})()';
  await until(peakLayers,"At peak the approved full glass glow takes over",40);
  assert.ok(await evalJS(peakLayers),"At peak the approved full glass glow takes over");
  assert.ok(await evalJS('Number(getComputedStyle(document.querySelector('+JSON.stringify('[data-home-project-icon="'+glowTarget.slug+'"] .studio-square-glow')+')).opacity)>.5'),"Surrounding glass illuminates with icon");
  await cmd("Input.dispatchMouseEvent",{type:"mouseMoved",x:5,y:5});
  await pause(160);
  assert.equal(await intensity(),0,"No glow outside a square");
  await cmd("Emulation.setDeviceMetricsOverride",{width:390,height:844,deviceScaleFactor:1,mobile:true});
  await cmd("Emulation.setTouchEmulationEnabled",{enabled:true,maxTouchPoints:2});
  await pause(650);
  const targets=await evalJS('(()=>{const out=[];for(const t of document.querySelectorAll(".cta6-tile--icon")){const r=t.getBoundingClientRect(),i=t.querySelector("img").getBoundingClientRect(),cx=i.x+i.width/2,cy=i.y+i.height/2,edgeY=r.top+Math.min(5,r.height*.08);if(r.left>=0&&r.right<=innerWidth&&r.top>50&&r.bottom<innerHeight-100&&Number(getComputedStyle(t).getPropertyValue("--public-icon-spatial-alpha")||1)>.35&&[cy,edgeY].every(y=>document.elementFromPoint(cx,y)?.closest(".dashboard-home")&&!document.elementFromPoint(cx,y)?.closest("button,a,#studio-preview-sidebar,#studio-preview-toggle,.cta6-bottom-action")))out.push({slug:t.dataset.homeProjectIcon,cx,cy,edgeY,coreY:r.y+r.height*.15,cornerX:r.x+r.width*.105,cornerY:r.y+r.height*.105})}return out})()');
  assert.ok(targets.length,"Visible mobile icon");
  const t=targets[0],power=slug=>evalJS('Number(document.querySelector('+JSON.stringify('[data-home-project-icon="'+slug+'"]')+').style.getPropertyValue("--studio-glow-target"))');
  const wideTouch=await expandedPoint();
  assert.ok(wideTouch,"Touch target beyond former 150% reach");
  await touch("touchStart",wideTouch.x,wideTouch.y);
  assert.ok(await power(wideTouch.slug)>.1,"Touch lights newly expanded margin immediately");
  await touch("touchEnd",0,0);await pause(120);
  assert.equal(await power(wideTouch.slug),0);
  // Start a contact in the expanded region, not merely drag there from
  // the original square. Choose unoccluded points where this icon has
  // the strongest interaction, accounting for overlaps with other tiles.
  const margin=await evalJS('(async()=>{const module=await import(document.querySelector(\'script[src*="public-home-icon-glow"]\').src);const rows=[...document.querySelectorAll(".cta6-tile--icon")].map(t=>{const r=t.getBoundingClientRect(),i=t.querySelector("img").getBoundingClientRect(),s=getComputedStyle(t);return {slug:t.dataset.homeProjectIcon,r,i,radius:(parseFloat(s.borderTopLeftRadius)||0)*r.width/Math.max(1,t.offsetWidth),alpha:Number(s.opacity)*Number(s.getPropertyValue("--public-icon-spatial-alpha")||1)}}).filter(q=>q.alpha>.025);const q=rows.find(q=>q.slug==='+JSON.stringify(t.slug)+');const r=q.r,cx=r.x+r.width/2,cy=r.y+r.height/2;return [[cx,r.top-r.height*.12],[cx,r.bottom+r.height*.12],[r.left-r.width*.12,cy],[r.right+r.width*.12,cy]].map(([x,y])=>({x,y})).filter(({x,y})=>{const hit=document.elementFromPoint(x,y);if(!hit?.closest(".dashboard-home")||hit.closest("button,a,#studio-preview-sidebar,#studio-preview-toggle,#global-menu,.cta6-bottom-action,#public-menu-panel"))return false;const ranked=rows.map(v=>({slug:v.slug,power:module.iconGlowAt(x,y,v.r,v.i,v.radius)})).sort((a,b)=>b.power-a.power);return ranked[0]?.slug===q.slug&&ranked[0].power>.1})})()');
  assert.ok(margin.length,"Unoccluded expanded touch margin");
  for(const point of margin){
    await touch("touchStart",point.x,point.y);
    assert.ok(await power(t.slug)>.1,"Touch begins outside the physical tile, without waiting for a frame");
    await touch("touchEnd",0,0);await pause(120);
    assert.equal(await power(t.slug),0,"Touch release clears expanded interaction");
  }
  await touch("touchStart",t.cx,t.edgeY);await pause(180);
  const touchEdge=await power(t.slug);
  assert.ok(touchEdge>0&&touchEdge<.65,"Touch edge glow");
  await touch("touchMove",t.cx,t.coreY);await pause(180);
  assert.ok(await power(t.slug)>.83,"Touch reaches bright core outside the SVG rectangle");
  await touch("touchMove",t.cornerX,t.cornerY);await pause(180);
  assert.ok(await power(t.slug)<.59,"Touch respects rounded core corner");
  await touch("touchMove",t.cx,t.cy);await pause(180);
  assert.ok(await power(t.slug)>.85,"Touch center glow");
  if(targets.length>1){const other=targets[1];await touch("touchMove",other.cx,other.cy);await pause(180);assert.equal(await power(t.slug),0);assert.ok(await power(other.slug)>.85,"Touch drag follows finger");}
  await touch("touchEnd",0,0);await pause(100);
  assert.ok(await evalJS('[...document.querySelectorAll(".cta6-tile--icon")].some(t=>Number(t.style.getPropertyValue("--studio-icon-glow"))>0&&Number(t.style.getPropertyValue("--studio-glow-target"))===0)'),"Released glow continues its linear descent");
  // The deadline is elapsed wall time, not a count of refreshes. A
  // software GPU can delay the presentation callback past the timer.
  // Observe the first completed animation frame after the same deadline;
  // the independent worker-rate tests below still verify the exact slope.
  assert.equal(await evalJS('[...document.querySelectorAll(".cta6-tile--icon")].filter(t=>Number(t.style.getPropertyValue("--studio-glow-target"))>0).length'),0,"Touch release clears every target");
  await pause(3100);
  await evalJS('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))');
  const lingering=await evalJS('[...document.querySelectorAll(".cta6-tile--icon")].filter(t=>Number(t.style.getPropertyValue("--studio-icon-glow"))>0||Number(t.style.getPropertyValue("--studio-glow-target"))>0).map(t=>({slug:t.dataset.homeProjectIcon,power:Number(t.style.getPropertyValue("--studio-icon-glow")),target:Number(t.style.getPropertyValue("--studio-glow-target"))}))');
  assert.deepEqual(lingering,[],"Touch release clears glow on the first available rendered frame");
  await cmd("Emulation.setTouchEmulationEnabled",{enabled:false});
  await cmd("Emulation.setDeviceMetricsOverride",{width:1280,height:940,deviceScaleFactor:1,mobile:false});
  await pause(500);
  }
  if(covers("decay")){
  await until('document.querySelectorAll(".cta6-tile--icon[data-studio-surface-ready=true] .studio-surface-light").length===15',"All optical worker fields for decay and DPR");
  const checkDecay=async(mode,duration)=>{
    const phone=mode==="touch";
    await cmd("Emulation.setDeviceMetricsOverride",{width:phone?390:1280,height:phone?844:940,deviceScaleFactor:phone?3:1,mobile:phone});
    await cmd("Emulation.setTouchEmulationEnabled",{enabled:phone,maxTouchPoints:2});
    await pause(500);
    const q=await evalJS(`(()=>{
      for(const t of document.querySelectorAll(".cta6-tile--icon")){
        const r=t.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2,low=r.y+r.height*.08;
        if(r.left<0||r.right>innerWidth||r.top<60||r.bottom>innerHeight-100||Number(getComputedStyle(t).getPropertyValue("--public-icon-spatial-alpha")||1)<.7)continue;
        if([y,low].every(v=>document.elementFromPoint(x,v)?.closest(".dashboard-home")&&!document.elementFromPoint(x,v)?.closest("button,a,#studio-preview-sidebar,#studio-preview-toggle,.cta6-bottom-action")))return {slug:t.dataset.homeProjectIcon,x,y,low};
      }return null;
    })()`);
    assert.ok(q,mode+" decay target");
    // The actual GPU source/composition is validated independently by
    // studio-logo and startup readback. Software GPU saturation otherwise
    // starves the main thread (10–13 samples over seven seconds). Isolate
    // the real optical worker, not its data or clock, for the rate test.
    const frozenFrame=offscreen?await evalJS("window.__dashboardGpuControls.pauseOffscreenOpticalAudit(true)"):null;
    // Request the real worker history before input, so every subsequently
    // presented canvas frame can be audited atomically with its float data.
    await until(`(async()=>{const m=await import(document.querySelector('script[src*="public-home-icon-glow"]').src),c=document.querySelector('[data-home-project-icon="${q.slug}"] .studio-surface-light'),f=m.readSurfaceLight(c);return !!(f?.values&&f?.peak)})()`,mode+" worker history available");
    if(phone)await touch("touchStart",q.x,q.y);else await mouse("mouseMoved",q.x,q.y);
    await pause(220);
    await until(`(async()=>{const m=await import(document.querySelector('script[src*="public-home-icon-glow"]').src),c=document.querySelector('[data-home-project-icon="${q.slug}"] .studio-surface-light');return m.readSurfaceLight(c)?.maximum>=.95})()`,mode+" worker presents peak emission");
    assert.ok(await evalJS(`(async()=>{const m=await import(document.querySelector('script[src*="public-home-icon-glow"]').src),c=document.querySelector('[data-home-project-icon="${q.slug}"] .studio-surface-light'),f=m.readSurfaceLight(c);if(!f||f.maximum<.95||!f.rendered)return false;const rgba=c.getContext("2d").getImageData(0,0,f.size,f.size).data;let count=0;for(let i=0;i<f.peak.length;i+=3){if(Math.max(f.peak[i],f.peak[i+1],f.peak[i+2])<.3)continue;const j=i/3*4;for(let k=0;k<3;k++){if(Math.abs(rgba[j+k]*rgba[j+3]/65025-f.rendered[i+k])>.012)return false;count++}}return count>10})()`),"Canvas encodes the audited emitted light field");
    await until(`Number(document.querySelector('[data-home-project-icon="${q.slug}"]').style.getPropertyValue("--studio-icon-glow"))>=.999999`,mode+" neutral peak before trace");
    await evalJS(`(async()=>{const t=document.querySelector('[data-home-project-icon="${q.slug}"]');const m=await import(document.querySelector('script[src*="public-home-icon-glow"]').src),canvas=t.querySelector(".studio-surface-light");
      window.__decayTrace=[];window.__traceStop=false;window.__fieldAudit={frames:0,channels:0,maxExcess:0,initial:0,end:0,falling:0,releaseFrames:0,releaseChannels:0,maxReleaseRise:0};let previous=null,previousRendered=null,previousTime=0;
      const sample=()=>{const s=t.style,f=m.readSurfaceLight(canvas),a=window.__fieldAudit;
        window.__decayTrace.push([t.__dofGlowSampleTime,Number(s.getPropertyValue("--studio-icon-glow")),Number(s.getPropertyValue("--studio-glow-target")),Number(s.getPropertyValue("--studio-focus-uniform")),s.getPropertyValue("--studio-glow-y"),s.getPropertyValue("--studio-focus-field")]);
        if(f&&f.time!==previousTime){if(!previous)a.initial=f.maximum;
          if(previous&&previous.length===f.values.length){const dt=(f.time-previousTime)/3000;for(let k=0;k<previous.length;k++){const drop=previous[k]-f.values[k];if(drop>0)a.falling++;a.maxExcess=Math.max(a.maxExcess,drop-dt);a.channels++;}}
          // Audit the final emitted RGB, including the separately retained
          // perimeter, not just the scalar power or normalized light values.
          if(f.stats?.freeRelease&&previousRendered&&f.rendered?.length===previousRendered.length){
            a.releaseFrames++;for(let k=0;k<previousRendered.length;k++){
              a.maxReleaseRise=Math.max(a.maxReleaseRise,f.rendered[k]-previousRendered[k]);a.releaseChannels++;
            }
          }
          previousRendered=f.rendered?.slice()??null;
          previous=f.values.slice();previousTime=f.time;a.frames++;a.end=f.maximum;
        }
        if(!window.__traceStop)requestAnimationFrame(sample)
      };sample()})()`);
    const steps=duration<200?4:36;
    for(let j=1;j<=steps;j++){
      const y=q.y+(q.low-q.y)*j/steps;
      if(phone)await touch("touchMove",q.x,y);else await mouse("mouseMoved",q.x,y);
      await pause(duration/steps);
    }
    await pause(1700);
    if(phone)await touch("touchEnd",0,0);else await mouse("mouseMoved",5,5);
    await until(`Number(document.querySelector('[data-home-project-icon="${q.slug}"]').style.getPropertyValue("--studio-icon-glow"))===0&&window.__fieldAudit.end===0&&window.__decayTrace.at(-1)?.[1]===0`,mode+" fully settled emission trace");
    const trace=await evalJS("window.__traceStop=true;window.__decayTrace");
    assert.ok(trace.length>15&&trace[0][1]>.95&&trace.at(-1)[1]===0,mode+" full trace "+JSON.stringify({frames:trace.length,first:trace[0],last:trace.at(-1),field:await evalJS("window.__fieldAudit")}));
    let moving=0,decaying=0;
    for(let i=1;i<trace.length;i++){
      const [a,p,f]=trace[i-1],[b,n,g]=trace[i],dt=b-a;
      if(dt<=0)continue;
      // Use the actual controller timestamp, not the observer RAF's
      // later timestamp; worker audits and touch input can delay that RAF.
      // Keep the original intensity and duration tolerances.
      assert.ok(p-n<=dt/3000+.022,mode+" decrease exceeds constant rate "+JSON.stringify({previous:trace[i-1].slice(0,5),next:trace[i].slice(0,5),dt,drop:p-n,expected:dt/3000}));
      if(g!==f)moving++;
      if(n<p&&n>Math.max(f,g)+.025){assert.ok(Math.abs((p-n)-dt/3000)<.022,mode+" free descent not linear "+JSON.stringify({previous:trace[i-1].slice(0,5),next:trace[i].slice(0,5),dt,drop:p-n,expected:dt/3000}));decaying++;}
    }
    assert.ok(moving>0&&decaying>5,mode+" exercises movement and free decay");
    assert.ok(trace[0][3]>.999&&trace[0][4]==="50.000%","Peak focus is neutral");
    assert.ok(trace.some(r=>r[1]>.2&&r[1]<.8&&r[3]===0&&r[4]!=="50.000%"&&r[5].includes("radial-gradient")),"Directional focus returns during the same linear descent");
    const fieldAudit=await evalJS("window.__fieldAudit");
    assert.ok(fieldAudit.frames>15&&fieldAudit.channels>1000&&fieldAudit.initial>.95&&fieldAudit.end===0&&fieldAudit.falling>100,"Real emission history exercised through release");
    // A free release must retain the departing direction, rather than
    // jumping to a new central disk while the icon still has power.
    assert.ok(trace.some(r=>r[1]>.05&&r[1]<.8&&r[2]===0&&r[4]!=="50.000%"),mode+" free release retains departing focus");
    assert.ok(fieldAudit.releaseFrames>2&&fieldAudit.releaseChannels>1000&&fieldAudit.maxReleaseRise<.00001,mode+" free release cannot emit a second flash "+JSON.stringify(fieldAudit));
    if(offscreen){
      assert.equal(await evalJS("window.__dashboardWebGPU.frameCount"),frozenFrame,"Only offscreen presentation paused; real worker trace remains active");
      await evalJS("window.__dashboardGpuControls.pauseOffscreenOpticalAudit(false)");
    }
    await evalJS(`(async()=>{const m=await import(document.querySelector('script[src*="public-home-icon-glow"]').src);m.stopSurfaceLightAudit(document.querySelector('[data-home-project-icon="${q.slug}"] .studio-surface-light'))})()`);
    console.log("PASS: "+mode+" "+duration+"ms swipe, "+trace.length+" frames, "+decaying+" free-decay intervals; "+fieldAudit.channels+" channel checks, max excess "+fieldAudit.maxExcess+"; "+fieldAudit.releaseChannels+" emitted RGB release comparisons, max renewed light "+fieldAudit.maxReleaseRise);
  };
  await checkDecay("mouse",100);await checkDecay("mouse",1800);
  await checkDecay("touch",100);await checkDecay("touch",1800);
  // The same lit surface must reconstruct at a new native DPR without
  // a geometry rebuild, dropped history, or the old 256-pixel limit.
  await cmd("Emulation.setTouchEmulationEnabled",{enabled:false});
  await cmd("Emulation.setDeviceMetricsOverride",{width:1280,height:940,deviceScaleFactor:1,mobile:false});
  await pause(400);
  const scaleTarget=await evalJS('(()=>{for(const t of document.querySelectorAll(".cta6-tile--icon")){const r=t.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;if(r.left>0&&r.right<innerWidth&&r.top>60&&r.bottom<innerHeight-100&&Number(getComputedStyle(t).getPropertyValue("--public-icon-spatial-alpha")||1)>.7&&document.elementFromPoint(x,y)?.closest(".dashboard-home"))return {slug:t.dataset.homeProjectIcon,x,y}}return null})()');
  assert.ok(scaleTarget,"DPR test target");
  const scaleRead=`(async()=>{const m=await import(document.querySelector('script[src*="public-home-icon-glow"]').src),t=document.querySelector('[data-home-project-icon="${scaleTarget.slug}"]'),c=t.querySelector(".studio-surface-light"),f=m.readSurfaceLight(c,{history:false});return {mesh:f.mesh,size:f.size,maximum:f.maximum,canvas:c.width,expected:Math.ceil(t.offsetWidth*1.3*devicePixelRatio),resizeProof:f.resizeProof}})()`;
  await evalJS(`(async()=>{const m=await import(document.querySelector('script[src*="public-home-icon-glow"]').src);for(const c of document.querySelectorAll(".studio-surface-light"))m.stopSurfaceLightAudit(c)})()`);
  const dprFrozen=offscreen?await evalJS("window.__dashboardGpuControls.pauseOffscreenOpticalAudit(true)"):null;
  await mouse("mouseMoved",scaleTarget.x,scaleTarget.y);
  await until(`(async()=>{const f=await ${scaleRead};return f.maximum>=.95&&f.canvas===f.expected})()`,"native one-DPR optical field");
  const beforeScale=await evalJS(scaleRead);
  await mouse("mouseMoved",5,5);
  await cmd("Emulation.setDeviceMetricsOverride",{width:1280,height:940,deviceScaleFactor:3,mobile:false});
  await until(`(async()=>{const f=await ${scaleRead},p=f.resizeProof;return p?.from===${beforeScale.size}&&p.to===f.expected&&p.presented===f.expected&&p.maximum>0&&p.to>p.from})()`,"native three-DPR optical reconstruction");
  const afterScale=await evalJS(scaleRead),proof=afterScale.resizeProof;
  assert.deepEqual(proof.mesh,beforeScale.mesh,"DPR change preserves continuous optical topology");
  assert.ok(proof.maximum>0&&proof.maximum===proof.previousMaximum,"Actual resampled afterglow survives output scaling");
  if(offscreen){assert.equal(await evalJS("window.__dashboardWebGPU.frameCount"),dprFrozen);await evalJS("window.__dashboardGpuControls.pauseOffscreenOpticalAudit(false)");}
  try{await until('window.__dashboardWebGPU?.status==="ready"&&!window.__dashboardWebGPU?.resizePending&&window.__dashboardWebGPU?.outputLattice?.width===Math.floor(innerWidth*devicePixelRatio)&&window.__dashboardWebGPU?.outputLattice?.dpr===3',"Full GPU source resumes at DPR 3",360);}catch(error){console.error("DPR resume diagnostic",await evalJS('(()=>({width:innerWidth,dpr:devicePixelRatio,audit:window.__dashboardWebGPU}))()'));throw error;}
  console.log("PASS: active optical history and topology preserved at DPR 1 to 3; native output "+proof.from+" to "+proof.to);
  await pause(3100);
  await cmd("Emulation.setTouchEmulationEnabled",{enabled:false});
  await cmd("Emulation.setDeviceMetricsOverride",{width:1280,height:940,deviceScaleFactor:1,mobile:false});
  await cmd("Emulation.setEmulatedMedia",{features:[]});
  await pause(350);
  await until("devicePixelRatio===1","restored browser density");
  // CDP density-only overrides may omit the native resize event.
  await evalJS('window.dispatchEvent(new Event("resize"))');
  try{await until('window.__dashboardWebGPU?.status==="ready"&&!window.__dashboardWebGPU?.resizePending&&window.__dashboardWebGPU?.outputLattice?.width===Math.floor(innerWidth*devicePixelRatio)&&window.__dashboardWebGPU?.outputLattice?.dpr===1',"Full GPU presentation restored at DPR 1",360);}catch(error){console.error("DPR restore diagnostic",await evalJS('(()=>({width:innerWidth,dpr:devicePixelRatio,audit:window.__dashboardWebGPU}))()'));throw error;}
  }
  if(covers("routes")){
  if(smokePart!=="all"){
    await cmd("Emulation.setEmulatedMedia",{features:[]});
    await until('!matchMedia("(prefers-reduced-motion: reduce)").matches',"Normal-motion Studio navigation");
    await pause(350);
  }
  const fixedRect='(()=>{const b=document.getElementById("studio-preview-toggle"),r=b.getBoundingClientRect(),s=getComputedStyle(b);return {x:r.x,y:r.y,width:r.width,height:r.height,radius:s.borderTopLeftRadius,position:s.position,open:b.getAttribute("aria-expanded"),hidden:b.hidden,links:[...document.querySelectorAll("#studio-preview-sidebar a")].map(a=>a.textContent)}})()';
  const initial=await evalJS(fixedRect);
  assert.equal(initial.width,36);assert.equal(initial.height,36);assert.equal(initial.radius,"10px");assert.equal(initial.position,"fixed");
  assert.equal(initial.x,12);assert.equal(initial.y,4);assert.equal(initial.open,"false");assert.deepEqual(initial.links,["Landing Page","Canvas","Project Template","Themes"]);
  await evalJS('document.querySelector(".cta6-bottom-action a").click();document.querySelector(".public-github").click()');
  await pause(550);
  assert.equal(await evalJS("location.pathname"),"/landing-page");
  assert.equal(await evalJS('document.getElementById("public-route-content").hidden'),true);
  // Exercise the actual route transition, not a full document navigation.
  await evalJS('window.__studioTemplateShell=document.getElementById("cta6-mosaic");window.__studioTemplateDismiss=null;window.addEventListener("dofinances:home-dismiss",e=>{window.__studioTemplateDismiss=e.detail.durationMs},{once:true});document.querySelector("[data-studio-projects-clock]").click()');
  assert.equal(await evalJS("window.__studioTemplateDismiss"),440);
  await until('location.pathname==="/project-template"&&window.__dofPublicRouter?.state==="project-template"&&!!document.querySelector("[data-project-detail=project-template].is-settled")',"Studio project template enters");
  const templateTitleLayout=await evalJS(`(()=>{const t=document.querySelector('[data-project-detail="project-template"] .project-showcase-title'),ls=[...t.querySelectorAll(".project-showcase-title-line")],b=t.closest(".project-showcase-upper").querySelector(".project-detail-badges"),rs=ls.map(n=>n.getBoundingClientRect()),br=b.getBoundingClientRect(),base=parseFloat(getComputedStyle(t).fontSize);return {words:ls.map(n=>n.textContent),transforms:ls.map(n=>getComputedStyle(n).transform),sizes:ls.map(n=>parseFloat(getComputedStyle(n).fontSize)),width:innerWidth,finalWidth:rs.at(-1).width,inkGapError:(()=>{const c=document.createElement("canvas").getContext("2d"),ls2=ls,rs2=rs,ref=[75.7212,102.739],lh=[1.1243878860873837,1.11087318350383];const edges=(i,size,height)=>{const st=getComputedStyle(ls2[i]);c.font=st.fontStyle+" "+st.fontWeight+" "+size+"px "+st.fontFamily;c.direction=st.direction;if("letterSpacing" in c)c.letterSpacing=(-.035*size)+"px";if("fontKerning" in c)c.fontKerning=st.fontKerning;const m=c.measureText(ls2[i].textContent),a=m.fontBoundingBoxAscent||m.actualBoundingBoxAscent||0,b=m.fontBoundingBoxDescent||m.actualBoundingBoxDescent||0,baseline=(height-a-b)/2+a;return [baseline-m.actualBoundingBoxAscent,height-baseline-m.actualBoundingBoxDescent]};const current=rs2[1].top-rs2[0].bottom+edges(0,parseFloat(getComputedStyle(ls2[0]).fontSize),rs2[0].height)[1]+edges(1,parseFloat(getComputedStyle(ls2[1]).fontSize),rs2[1].height)[0];const expected=-8.78+edges(0,ref[0],ref[0]*lh[0])[1]+edges(1,ref[1],ref[1]*lh[1])[0];return current-expected})(),lefts:[rs[0].left,rs[1].left,br.left],vertical:rs[0].top<rs[1].top&&rs[1].bottom<=br.top+.5,inside:rs[1].right<=t.closest(".project-detail-hero").getBoundingClientRect().right+.5};})()`);
  assert.deepEqual(templateTitleLayout.words,["Project","Template"]);assert.deepEqual(templateTitleLayout.transforms,["none","none"]);
  const studyScale=Math.min(1,templateTitleLayout.width/1037);
  if(templateTitleLayout.width<=748){
    assert.ok(Math.abs(templateTitleLayout.finalWidth-templateTitleLayout.width*.6)<.5,"60% final line");
    assert.ok(Math.abs(templateTitleLayout.sizes[0]-templateTitleLayout.sizes[1]*75.7212/102.739)<.02,"Shared true font scale");
    assert.ok(Math.abs(templateTitleLayout.inkGapError)<.12,"Reference line gap");
  }else assert.ok(Math.abs(templateTitleLayout.sizes[0]-75.7212*studyScale)<.02&&Math.abs(templateTitleLayout.sizes[1]-102.739*studyScale)<.02,"Actual font sizes");
  assert.ok(templateTitleLayout.lefts[0]>templateTitleLayout.lefts[2]&&templateTitleLayout.lefts[2]>templateTitleLayout.lefts[1],"Preserve authored stagger");
  assert.ok(templateTitleLayout.vertical&&templateTitleLayout.inside,"Stacked title fits before badges");
  await until('!!document.querySelector("#global-menu [data-studio-template-search]")',"Template reuses project search");
  await until('window.__dashboardWebGPU?.projectTemplateSearch?.pipeline==="shared-webgpu-glassPipeline"&&window.__dashboardWebGPU?.projectTemplateSearch?.instances===1',"Template search uses actual Projects glass");
  await evalJS('document.querySelector("[data-studio-template-search]").click()');
  assert.ok(await evalJS('document.querySelector(".studio-template-search").classList.contains("is-expanded")&&document.activeElement.matches("#studio-template-search-field input")'));
  await evalJS('(()=>{const i=document.querySelector("#studio-template-search-field input");i.value="Performance";i.dispatchEvent(new Event("input",{bubbles:true}));})()');
  assert.ok(await evalJS('[...document.querySelectorAll("#studio-template-search-results [role=option]")].some(n=>n.textContent==="Performance")'));
  await evalJS('document.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true}))');
  assert.ok(await evalJS('!document.querySelector(".studio-template-search").classList.contains("is-expanded")&&document.querySelector("#studio-template-search-field input").value===""&&document.querySelector("#studio-template-search-results").hidden'));
  const fixedHeader='(()=>{const b=document.getElementById("global-menu"),r=b.getBoundingClientRect(),l=getComputedStyle(b,"::after");return {top:r.top,bottom:r.bottom,left:r.left,right:r.right,line:l.top,height:l.height,borderColor:l.backgroundColor,background:getComputedStyle(b).backgroundColor,position:getComputedStyle(b).position};})()';
  const fixed=await evalJS(fixedHeader);assert.equal(fixed.top,0);assert.equal(fixed.bottom,44);assert.equal(fixed.line,"44px");assert.equal(fixed.height,"1px");assert.equal(fixed.borderColor,"rgba(0, 0, 0, 0.5)");assert.equal(fixed.background,"rgb(0, 0, 0)");
  await evalJS('document.getElementById("public-route-content").scrollTop=120');
  await until('document.getElementById("public-route-content").scrollTop>=119',"Template scroll");
  assert.deepEqual(await evalJS(fixedHeader),fixed,"Header and separator fixed throughout scrolling");
  await evalJS('document.getElementById("public-route-content").scrollTop=0');


  assert.ok(await evalJS('window.__studioTemplateShell===document.getElementById("cta6-mosaic")&&document.querySelector("[data-project-detail-clock]").textContent.trim()==="Project Template"&&document.querySelector(".project-detail-hero").dataset.publicProjectGlass==="card"'));
  assert.deepEqual(await evalJS('[...document.querySelectorAll(".project-detail-section-title")].map(e=>e.textContent)'),["Overview","Features","How It Works","Getting Started","Performance","Examples"]);
  try{await until('document.querySelector(".project-detail-hero img.project-showcase-photo")?.naturalWidth>0&&window.__dashboardWebGPU?.projectGlass?.count>=3',"Template artwork and shared GPU panes",360);}catch(error){console.error("Template startup diagnostic",await evalJS('(()=>({state:window.__dofPublicRouter,audit:window.__dashboardWebGPU,gpuStatus:document.getElementById("cta6-mosaic")?.dataset,hero:document.querySelector(".project-detail-hero")?.getBoundingClientRect().toJSON()}))()'));throw error;}
  await evalJS('document.querySelector(".project-detail-nav-button:nth-of-type(2)").click()');
  await until('location.hash==="#features"',"Template section navigation");
  await evalJS('history.back()');
  await until('location.pathname==="/landing-page"&&window.__dofPublicRouter?.state==="home"&&document.getElementById("public-route-content").hidden',"Template reverse transition");
  assert.ok(await evalJS('window.__studioTemplateShell===document.getElementById("cta6-mosaic")'));
  await evalJS('history.forward()');
  await until('location.pathname==="/project-template"&&!!document.querySelector("[data-project-detail=project-template].is-settled")',"Template browser forward");
  await evalJS('history.back()');
  await until('location.pathname==="/landing-page"&&window.__dofPublicRouter?.state==="home"&&document.getElementById("public-route-content").hidden',"Template browser back");
  await pause(550);
  console.log("PASS: Studio project template shared optical route, hero, section navigation and persistent history");
  // A pointer gesture leaving the fixed button must neither move it nor
  // open the sidebar. The shared hover/press spring remains in the GPU.
  await mouse("mouseMoved",initial.x+18,initial.y+18);
  await mouse("mousePressed",initial.x+18,initial.y+18,"left",1);
  await mouse("mouseMoved",70,150,"left",1);
  await mouse("mouseReleased",70,150,"left",0);
  assert.deepEqual(await evalJS(fixedRect),initial);
  // Compare the actual animated button's applied pose with the pinned
  // library at its reported frame progress; no separately fitted curve.
  const notificationTrace=await evalJS(`(async()=>{
    const lp=await import("/assets/studio-notification.mjs"),b=document.getElementById("studio-preview-toggle"),sidebar=document.getElementById("studio-preview-sidebar"),r=b.getBoundingClientRect(),s=lp.advanceNotification(lp.advanceNotification(lp.advanceNotification(lp.notificationState(),"show"),"arrive"),"close");
    const samples=[];let ordered=true;const started=performance.now();let lastProgressAt=started,lastProgress=-1;
    const trace=new MutationObserver(()=>{
      if(b.dataset.lp26NotificationClose!=="active")return;
      const t=Number(b.dataset.lp26NotificationProgress),expected=lp.notificationPose(s,t,r.width,r.height),actual=getComputedStyle(b),m=new DOMMatrix(actual.transform);
      ordered&&=sidebar.dataset.open==="false";
      samples.push({t,expected:[expected.opacity,...expected.translation,...expected.scale],actual:[Number(actual.opacity),m.e,m.f,m.a,m.d]});
      if(t>lastProgress){lastProgress=t;lastProgressAt=performance.now();}
    });
    trace.observe(b,{attributes:true,attributeFilter:["data-lp26-notification-progress"]});b.click();
    const initialPhase=document.body.dataset.studioNavPhase;
    // Native animation time deliberately advances only on presented frames.
    // Bound both total duration and lack of progress, not nominal wall time.
    while((sidebar.dataset.open!=="true"||b.dataset.lp26NotificationClose!=="dismissed")&&performance.now()-started<75000&&performance.now()-lastProgressAt<18000)await new Promise(requestAnimationFrame);
    trace.disconnect();
    return {samples,ordered,initialPhase,finished:b.dataset.lp26NotificationClose,duration:Number(b.dataset.lp26NotificationDuration),expectedDuration:lp.notificationDuration("close")};
  })()`);
  assert.equal(notificationTrace.initialPhase,"dismissing");
  assert.equal(notificationTrace.finished,"dismissed",JSON.stringify(notificationTrace));
  assert.equal(notificationTrace.duration,notificationTrace.expectedDuration);
  assert.ok(notificationTrace.ordered&&notificationTrace.samples.length>0,"Sidebar waits for LP26 close and presents library samples");
  for(const sample of notificationTrace.samples)assert.ok(sample.actual.every((v,i)=>Math.abs(v-sample.expected[i])<.0001),JSON.stringify(sample));
  await until('document.getElementById("studio-preview-sidebar").dataset.open==="true"&&document.getElementById("studio-preview-toggle").hidden',"Ordered sidebar opening");
  await evalJS('window.__studioCanvasShell=document.getElementById("studio-preview-sidebar");window.__studioCanvasMosaic=document.getElementById("cta6-mosaic");document.querySelectorAll("#studio-preview-sidebar a")[1].click()');
  await until('location.pathname==="/canvas"&&!!document.getElementById("canvas-theme-panel")&&document.body.dataset.studioSurfaceSwitching===undefined&&window.__dashboardWebGPU?.activeOptics==="lp26"',"Canvas preview",360);
  assert.ok(await evalJS('window.__studioCanvasShell===document.getElementById("studio-preview-sidebar")&&window.__studioCanvasMosaic===document.getElementById("cta6-mosaic")&&window.__dashboardWebGPU.tiles===0'),"Canvas uses existing document and retains the qualified library optical variant");
  assert.equal(await evalJS('document.getElementById("studio-preview-toggle").getAttribute("aria-expanded")'),"true");
  assert.ok(await evalJS('document.getElementById("studio-preview-toggle").hidden&&document.querySelectorAll("#studio-preview-sidebar a").length===4'));
  await cmd("Emulation.setDeviceMetricsOverride",{width:390,height:844,deviceScaleFactor:1,mobile:true});
  await evalJS('document.getElementById("studio-preview-collapse").click()');
  await until('!document.getElementById("studio-preview-toggle").hidden&&document.body.dataset.studioNavPhase==="closed"',"Fixed Canvas opener restored");
  await until('(()=>{const a=document.getElementById("studio-preview-toggle").getBoundingClientRect(),b=document.getElementById("mosaic-canvas-study").getBoundingClientRect();return a.left===12&&a.left===b.left&&Math.abs(a.top+a.height/2-b.top-b.height/2)<1})()',"Canvas fixed opener aligned with top panel");
  await evalJS('document.getElementById("studio-preview-toggle").click()');
  await until('document.getElementById("studio-preview-sidebar").dataset.open==="true"&&document.getElementById("studio-preview-toggle").hidden',"Mobile Canvas opens");
  assert.equal(await evalJS('document.getElementById("studio-preview-toggle").dataset.lp26NotificationClose'),"dismissed","Canvas opener uses the LP26 notification state machine");
  await evalJS('document.querySelectorAll("#studio-preview-sidebar a")[0].click()');
  await until('location.pathname==="/landing-page"&&document.body.dataset.studioPreview==="landing-page"&&document.body.dataset.studioSurfaceSwitching===undefined&&window.__dashboardWebGPU?.activeOptics==="lp26"&&window.__dashboardWebGPU?.tiles>0',"return to landing preview",360);
  assert.ok(await evalJS('window.__studioCanvasShell===document.getElementById("studio-preview-sidebar")&&window.__studioCanvasMosaic===document.getElementById("cta6-mosaic")&&!document.getElementById("studio-mosaic-drawer")&&!document.getElementById("canvas-backdrop-color")'),"Canvas releases its editor and restores Home in the same document");
  await evalJS('history.back()');
  await until('location.pathname==="/canvas"&&!!document.getElementById("canvas-theme-panel")&&document.body.dataset.studioSurfaceSwitching===undefined&&window.__dashboardWebGPU?.activeOptics==="lp26"',"Canvas browser back",360);
  await evalJS('history.forward()');
  await until('location.pathname==="/landing-page"&&document.body.dataset.studioSurfaceSwitching===undefined&&window.__dashboardWebGPU?.activeOptics==="lp26"&&window.__dashboardWebGPU?.tiles>0',"Canvas browser forward",360);
  assert.ok(await evalJS('window.__studioCanvasMosaic===document.getElementById("cta6-mosaic")&&document.querySelectorAll("#canvas-viewport").length===0'),"Repeated navigation retains shell and removes detached editor");
  assert.equal(await evalJS('document.getElementById("studio-preview-toggle").getAttribute("aria-expanded")'),"true");
  await evalJS('document.getElementById("studio-preview-collapse").click()');
  await until('!document.getElementById("studio-preview-toggle").hidden&&document.getElementById("studio-preview-toggle").getAttribute("aria-expanded")==="false"',"Landing sidebar closed");
  assert.equal((await evalJS(fixedRect)).x,initial.x);
  console.log("PASS: Studio navigation, fixed shared back chip, ordered optical dismissal, retained sidebar state, and mobile Canvas alignment");
  // The sidebar exposes the same canonical Studio page as the landing action.
  await evalJS('document.getElementById("studio-preview-toggle").click()');
  await until('document.getElementById("studio-preview-sidebar").dataset.open==="true"',"Open sidebar for Project Template link");
  await evalJS('window.__studioPersistentShell=document.getElementById("studio-preview-sidebar")');
  await evalJS('document.querySelector(\'#studio-preview-sidebar a[href="/project-template"]\').click()');
  await until('location.pathname==="/project-template"&&!!document.querySelector("[data-project-detail=project-template].is-settled")',"Sidebar Project Template destination");
  assert.ok(await evalJS('window.__studioPersistentShell===document.getElementById("studio-preview-sidebar")'),"Landing to detail retains document and sidebar");
  assert.equal(await evalJS('document.querySelector("#studio-preview-sidebar a[aria-current=page]")?.textContent'),"Project Template");
  await evalJS('document.getElementById("studio-preview-collapse").click()');
  await until('document.getElementById("studio-preview-sidebar").dataset.open==="false"',"Close template sidebar");
  const readSharedTemplate='(()=>{const r=document.querySelector(".public-project-detail"),b=r.querySelector(".project-detail-body"),h=r.querySelector(".project-detail-hero");return {body:b.textContent.replace(/Project Template|Themes/g,"Sample"),background:getComputedStyle(r).backgroundColor,bodyBackground:getComputedStyle(b).backgroundColor,bodyFont:getComputedStyle(b).fontFamily,hero:h.dataset.publicProjectGlass,images:[...r.querySelectorAll("img")].map(n=>n.getAttribute("src")),sections:[...r.querySelectorAll(".project-detail-section-title")].map(n=>n.textContent)}})()';
  const sharedTemplate=await evalJS(readSharedTemplate);
  const framecn=await evalJS('(()=>{const body=document.querySelector(".project-detail-body"),hosts=[...body.querySelectorAll("[data-framecn-section]")],overview=hosts[0].shadowRoot,features=hosts[1].shadowRoot,setup=hosts[3].shadowRoot,frame=overview.querySelector("[data-slot=frame]"),inner=frame.querySelector("[data-slot=frame-content]"),gradient=overview.querySelector("[data-variant=gradient]");return {sections:hosts.length,featureRows:features.querySelectorAll("[data-slot=frame-content]>div").length,background:getComputedStyle(body).backgroundColor,card:getComputedStyle(inner).backgroundColor,padding:getComputedStyle(frame).paddingTop,radius:getComputedStyle(frame).borderTopLeftRadius,innerRadius:getComputedStyle(inner).borderTopLeftRadius,gradient:getComputedStyle(gradient).backgroundImage,shadow:getComputedStyle(gradient).boxShadow,frameShadow:getComputedStyle(frame).boxShadow,panelShadow:getComputedStyle(overview.querySelector(".framecn-panel")).boxShadow,tabs:setup.querySelectorAll("[data-slot=tabs-trigger]").length,images:hosts.reduce((n,h)=>n+h.shadowRoot.querySelectorAll("img").length,0),headings:hosts.map(h=>h.shadowRoot.querySelector("h2")?.textContent)}})()');
  assert.equal(framecn.sections,6);assert.equal(framecn.featureRows,4);
  assert.deepEqual(framecn.headings,["Overview","Features","How it works","Getting started","Performance","Examples"]);
  assert.equal(framecn.images,0,"No unrelated body icon cards");
  assert.equal(framecn.background,"rgb(5, 5, 5)");assert.equal(framecn.card,"rgb(23, 23, 23)");
  assert.equal(framecn.padding,"2px");assert.equal(framecn.radius,"14px");assert.equal(framecn.innerRadius,"11px");
  assert.match(framecn.gradient,/linear-gradient/);assert.match(framecn.shadow,/inset/);
  assert.match(framecn.frameShadow,/rgba?\(255, 255, 255/);assert.match(framecn.frameShadow,/inset/);
  assert.match(framecn.panelShadow,/inset/);assert.equal(framecn.tabs,3);
  await evalJS('document.querySelectorAll("[data-framecn-section]")[3].shadowRoot.querySelectorAll("[data-slot=tabs-trigger]")[1].click()');
  const commandPanelMatches='(()=>{const r=document.querySelectorAll("[data-framecn-section]")[3]?.shadowRoot,t=r?.querySelectorAll("[data-slot=tabs-trigger]")[1],id=t?.getAttribute("aria-controls"),p=id&&r.getElementById(id);return !!(t?.getAttribute("aria-selected")==="true"&&p&&p.getAttribute("aria-labelledby")===t.id&&!p.hidden&&getComputedStyle(p).display!=="none"&&p.querySelector("[data-slot=code-block]")?.textContent.trim()==="$ node scripts/package-studio-previews.mjs dist");})()';
  await until(commandPanelMatches,"Selected command corresponds to actual build action");
  assert.ok(await evalJS(commandPanelMatches),"Selected command corresponds to actual build action");
  const typography=await evalJS('(()=>{const hosts=[...document.querySelectorAll("[data-framecn-section]")],roots=hosts.map(h=>h.shadowRoot),prose=roots.flatMap(r=>[...r.querySelectorAll("h2,h3,p,button,a,dt,dd,th,td,[data-slot=badge],[data-slot=tabs-trigger],[data-slot=frame-header]")]),heads=roots.map(r=>r.querySelector(".framecn-panel>header")),status=roots[0].querySelector(".framecn-status-dot"),command=roots[3].querySelector("[data-slot=code-block]");return {monoProse:prose.filter(n=>/mono/i.test(getComputedStyle(n).fontFamily)).map(n=>n.textContent),headingFirst:heads.every(h=>h?.firstElementChild?.firstElementChild?.tagName==="H2"&&h.children.length===1),accentCount:roots.reduce((n,r)=>n+r.querySelectorAll(".framecn-status-dot").length,0),accent:getComputedStyle(status).backgroundColor,accentWidth:getComputedStyle(status).width,commandFont:getComputedStyle(command).fontFamily,panel:getComputedStyle(roots[0].querySelector(".framecn-panel")).backgroundColor,primary:getComputedStyle(roots[0].querySelector("[data-variant=gradient]")).color}})()');
  assert.deepEqual(typography.monoProse,[],"Human-facing text must be proportional");
  assert.equal(typography.headingFirst,true,"No eyebrow or decorative preheading");
  assert.equal(typography.accentCount,1);assert.equal(typography.accent,"rgb(214, 191, 105)");assert.equal(typography.accentWidth,"5px");
  assert.match(typography.commandFont,/mono/i,"Machine command remains monospace");
  assert.equal(typography.panel,"rgb(16, 16, 16)");assert.equal(typography.primary,"rgb(16, 16, 16)");
  const exampleClip=await evalJS('(()=>{const r=document.querySelectorAll("[data-framecn-section]")[5].shadowRoot,frame=r.querySelector("[data-slot=frame-content]"),links=[...frame.querySelectorAll("a")],s=getComputedStyle(frame);links[0].focus({preventScroll:true});const f=getComputedStyle(links[0]);const result={overflowX:s.overflowX,overflowY:s.overflowY,radius:s.borderTopLeftRadius,linkCount:links.length,focusOffset:f.outlineOffset};links[0].blur();return result})()');
  assert.deepEqual(exampleClip,{overflowX:"hidden",overflowY:"hidden",radius:"11px",linkCount:3,focusOffset:"-2px"},"Example reference hover and focus paint remains within rounded frame");
  console.log("PASS: FrameCN detail panels, black/gray surfaces, white highlights, minimal yellow, and typography constraints");
  await until('document.body.dataset.studioNavPhase==="closed"',"project-template sidebar closed before back");
  await evalJS('document.querySelector("[data-project-detail-back]").click()');
  await until('location.pathname==="/project-template"&&document.getElementById("studio-preview-sidebar").dataset.open==="true"&&document.querySelector(document.body.hasAttribute("data-studio-template-docked")?"[data-studio-template-dock-back]":"[data-project-detail-back]").dataset.lp26NotificationClose==="dismissed"',"project-template library close opens sidebar");
  console.log("PASS: Studio sidebar Project Template link and current-page selection");
  assert.equal(await evalJS('document.getElementById("studio-preview-sidebar").dataset.open'),"true");
  await evalJS('document.querySelector(\'#studio-preview-sidebar a[href="/themes"]\').click()');
  await until('location.pathname==="/themes"&&window.__dofPublicRouter?.state==="themes"&&!!document.querySelector("[data-project-detail=themes].is-settled")',"Themes sidebar destination and shared detail mount");
  assert.ok(await evalJS('window.__studioPersistentShell===document.getElementById("studio-preview-sidebar")'),"Detail to detail retains the existing document");
  assert.equal(await evalJS('document.getElementById("studio-preview-sidebar").getAnimations().filter(a=>a.transitionProperty==="transform").length'),0,"Restored sidebar must not replay expansion");
  try{await until('window.__dashboardWebGPU?.themesLP26?.detailSource?.ready===true',"Themes source ready");}catch(error){console.error("Themes source diagnostic",await evalJS('(()=>{const h=document.querySelector("[data-project-detail-hero]"),p=h?.querySelector("img.project-showcase-photo"),t=document.querySelector("[data-project-detail-clock]"),a=window.__dashboardWebGPU;return {url:location.href,gpu:a?.status,errors:a?.errors,source:a?.themesLP26?.detailSource,regions:a?.projectGlass?.regions,hero:h?.getBoundingClientRect().toJSON(),photo:p&&{loaded:p.complete,width:p.naturalWidth,opacity:getComputedStyle(p).opacity,ready:h.classList.contains("is-photo-ready"),gpuReady:h.hasAttribute("data-project-art-gpu-ready")},title:t?.hasAttribute("data-glass-text-ready")}})()'));throw error;}
  assert.equal(await evalJS('document.querySelector("#studio-preview-sidebar a[aria-current=page]")?.textContent'),"Themes");
  assert.equal(await evalJS('document.querySelector("[data-project-detail-clock]").textContent.trim()'),"Themes");
  assert.deepEqual(await evalJS('[...document.querySelectorAll(".project-detail-section-title")].map(e=>e.textContent)'),["Overview","Features","How It Works","Getting Started","Performance","Examples"]);
  assert.equal(await evalJS('document.querySelector(".project-detail-hero").dataset.publicProjectGlass'),"card");
  await evalJS('document.getElementById("studio-preview-collapse").click()');
  await until('document.getElementById("studio-preview-sidebar").dataset.open==="false"',"Close Themes sidebar");
  const themesTemplate=await evalJS(readSharedTemplate);
  for(const key of ["background","hero","images","sections"])assert.deepEqual(themesTemplate[key],sharedTemplate[key],"Themes retains the shared glass and section contract: "+key);
  assert.equal(await evalJS('!!document.querySelector("[data-framecn-project]")'),false,"FrameCN styling is limited to Project Template");
  assert.notEqual(themesTemplate.bodyBackground,sharedTemplate.bodyBackground,"Themes body remains independent");
  console.log("PASS: original shared Themes body and glass are unchanged by FrameCN project styling");
  assert.equal(await evalJS('!!document.querySelector(".theme-workbench,[data-theme-selection],link[href*=studio-themes]")'),false);
  console.log("PASS: Themes restored to the shared Project Template presentation");
  // Section navigation is enabled only after its history entry and the
  // retained scrollport have been initialized. Sidebar collapse also changes
  // the presented geometry, so wait for it before dispatching the click.
  await until('(()=>{const r=document.querySelector("[data-project-detail=themes]"),s=document.getElementById("public-route-content"),e=history.state?.dofinancesSectionScroll;return !!r&&!!s&&document.body.dataset.studioNavPhase==="closed"&&e?.path===location.pathname+location.search&&e.hash===location.hash&&typeof e.id==="string"&&(s.dataset.projectScrollSync!=="true"||Math.abs((parseFloat(r.style.getPropertyValue("--project-presented-scroll"))||0)-s.scrollTop)<=2)})()',"Themes section history and presentation ready");
  await evalJS('document.querySelector("[data-project-detail=themes] .project-detail-nav-button[aria-controls=project-section-features]").click()');
  await until('location.pathname==="/themes"&&location.hash==="#features"',"Themes section navigation");
  await until('document.querySelector("[data-project-detail=themes] .project-detail-nav-button[aria-controls=project-section-features]").getAttribute("aria-current")==="location"',"Themes Features rail selection");
  await until('document.body.dataset.studioNavPhase==="closed"',"themes sidebar closed before back");
  await evalJS('document.querySelector("[data-project-detail-back]").click()');
  await until('location.pathname==="/themes"&&document.getElementById("studio-preview-sidebar").dataset.open==="true"&&document.querySelector(document.body.hasAttribute("data-studio-template-docked")?"[data-studio-template-dock-back]":"[data-project-detail-back]").dataset.lp26NotificationClose==="dismissed"',"themes library close opens sidebar");
  console.log("PASS: Themes sidebar, shared project detail structure, section and return navigation");
  // Busy route changes must queue rather than reload or lose the last click.
  await evalJS(`(()=>{window.__studioRapidShell=document.getElementById("cta6-mosaic");const click=p=>document.querySelector('#studio-preview-sidebar a[href="'+p+'"]').click();click("/canvas");click("/landing-page");click("/project-template");})()`);
  await until('location.pathname==="/project-template"&&window.__dofPublicRouter?.state==="project-template"&&!!document.querySelector("[data-project-detail=project-template].is-settled")&&document.body.dataset.studioSurfaceSwitching===undefined',"Rapid queued Studio navigation",360);
  assert.ok(await evalJS('window.__studioRapidShell===document.getElementById("cta6-mosaic")&&!document.getElementById("studio-mosaic-drawer")&&document.querySelector("#studio-preview-sidebar a[aria-current=page]")?.textContent==="Project Template"'),"Final rapid navigation owns the correct surface without reloading");
  await evalJS('history.back()');
  await until('location.pathname==="/canvas"&&!!document.getElementById("canvas-theme-panel")&&document.body.dataset.studioSurfaceSwitching===undefined',"Rapid navigation history back",360);
  await evalJS('history.forward()');
  await until('location.pathname==="/project-template"&&window.__dofPublicRouter?.state==="project-template"&&!!document.querySelector("[data-project-detail=project-template].is-settled")',"Rapid navigation history forward",360);
  assert.ok(await evalJS('window.__studioRapidShell===document.getElementById("cta6-mosaic")&&!document.getElementById("studio-mosaic-drawer")'),"History retains GPU shell and releases Canvas editor");
  console.log("PASS: queued rapid route changes and reversible history retain one Studio shell");
  await cmd("Page.navigate",{url:origin+"/project-template?"+gpuQuery+"release="+(process.env.GITHUB_SHA||Date.now())+"#features"});
  await until('location.pathname==="/project-template"&&document.querySelector("[data-project-detail=project-template]")&&location.hash==="#features"',"Direct Studio template URL");
  await waitGPU("Direct template GPU attachment");
  // Cold hash restoration is scheduled on an animation frame after mounting.
  // Do not race that restoration with our explicit return to the hero.
  // Confirm the real deep-link scroll and its presented section first.
  await until('(()=>{const s=document.getElementById("public-route-content"),r=document.querySelector(".public-project-detail"),e=history.state?.dofinancesSectionScroll,b=r?.querySelector(".project-detail-nav-button[aria-current=location]");return !!s&&!!r&&e?.path===location.pathname+location.search&&e.hash==="#features"&&location.hash==="#features"&&s.scrollTop>0&&Math.abs(e.top-s.scrollTop)<=2&&b?.getAttribute("aria-controls")==="project-section-features"&&(s.dataset.projectScrollSync!=="true"||Math.abs((parseFloat(r.style.getPropertyValue("--project-presented-scroll"))||0)-s.scrollTop)<=2)})()',"Direct template feature section restored and presented",600);
  await evalJS('document.getElementById("public-route-content").scrollTo({top:0,behavior:"instant"})');
  await until('document.getElementById("public-route-content").scrollTop<1',"Template hero visible after deep-link check");
  try{await until('window.__dashboardWebGPU?.themesLP26?.detailSource?.ready===true&&window.__dashboardWebGPU?.resizePending!==true',"Template source ready",600);}
   catch(error){console.error("Template direct-source diagnostic",await evalJS('(()=>({route:location.pathname,scroll:document.getElementById("public-route-content")?.scrollTop,hero:document.querySelector(".project-detail-hero")?.getBoundingClientRect().toJSON(),source:window.__dashboardWebGPU?.themesLP26?.detailSource,errors:window.__dashboardWebGPU?.errors,frames:window.__dashboardWebGPU?.studioRouteGpuFramesInFlight}))()'));throw error;}
  assert.deepEqual(await evalJS('window.__dashboardWebGPU.themesLP26.activeSurfaces.slice().sort()'),["back","clock","hero-and-icon"]);
  await evalJS('document.getElementById("studio-preview-collapse").click()');
  await until('document.body.dataset.studioNavPhase==="closed"',"Direct template sidebar closed");
  const directBack='document.querySelector(document.body.hasAttribute("data-studio-template-docked")?"[data-studio-template-dock-back]":"[data-project-detail-back]")';
  await until('(()=>{const b='+directBack+';return b&&!b.inert&&!b.hidden&&b.getClientRects().length>0})()',"Direct template active back chip");
  await evalJS(directBack+'.click()');
  await until('location.pathname==="/project-template"&&document.getElementById("studio-preview-sidebar").dataset.open==="true"&&document.querySelector(document.body.hasAttribute("data-studio-template-docked")?"[data-studio-template-dock-back]":"[data-project-detail-back]").dataset.lp26NotificationClose==="dismissed"',"Direct template back opens sidebar");
  console.log("PASS: direct Project Template deep-link back uses the active optical chip and opens the persistent sidebar");

  }
  }else{
  // The same optical assets are now public on the real homepage. Confirm
  // all canonical destinations, actual rounded hit geometry, and origin-aware
  // history behavior in the deployed application, not only the preview.
  const apex=process.env.PUBLIC_HOME_ORIGIN||"https://dofinances.com";
  await cmd("Emulation.setDeviceMetricsOverride",{width:1280,height:940,deviceScaleFactor:1,mobile:false});
  await cmd("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"reduce"}]});
  await cmd("Page.navigate",{url:apex+"/?"+gpuQuery+"release="+(process.env.GITHUB_SHA||Date.now())});
  // Cold live navigation can be slower than local fixture mounting. Observe
  // the same full initialization contract with a bounded live-start budget.
  // Retain diagnostics for a genuinely broken module or incomplete DOM.
  try{
    await until('document.querySelectorAll("[data-home-project-link]").length===15&&window.__dofPublicRouter?.state==="home"',"live Home project links",600);
    await until('document.readyState==="complete"&&document.querySelectorAll(".studio-square-glow").length===15',"live Home shared glow",600);
  }catch(error){
    console.error("Apex route startup diagnostic",await evalJS('(()=>({url:location.origin+location.pathname,ready:document.readyState,links:document.querySelectorAll("[data-home-project-link]").length,glows:document.querySelectorAll(".studio-square-glow").length,router:window.__dofPublicRouter?.state,root:{...document.getElementById("cta6-mosaic")?.dataset},resources:performance.getEntriesByType("resource").filter(e=>e.initiatorType==="script").map(e=>({path:new URL(e.name).pathname,status:e.responseStatus,duration:e.duration}))}))()'));
    throw error;
  }
  // Validate the actual GPU render target before exercising hit testing.
  await waitGPU("Apex live GPU attachment ready");
  await until('document.body.dataset.publicLandingDesign==="mosaic"&&document.body.dataset.studioTopbar==="custom"&&window.__dashboardWebGPU?.studioProjectsClock?.coverage>0',"promoted real Mosaic landing");
  assert.equal(await evalJS('document.querySelector("#studio-preview-sidebar,#studio-mosaic-drawer")===null'),true);
  assert.equal(await evalJS('document.querySelector("[data-studio-extra-clock=signin]").dataset.publicTarget'),"/login");
  // The promoted HTML declares custom styling before its ES module mounts.
  // The legacy static menu initially contains a second set of labels; wait
  // for the real layout initialization (not for the assertion to become true).
  // Retain the exact label-multiplicity assertion below.
  await until('(()=>{const b=document.getElementById("global-menu");return !!document.querySelector("#studio-custom-github-position #studio-custom-github")&&["none","true"].includes(b?.dataset.customOverflow)})()',"Apex custom navigation initialized",360);
  assert.deepEqual((await evalJS('[...document.querySelectorAll("#global-menu-links button,#public-menu-panel button")].map(n=>n.textContent)')).sort(),["Home","About","Work","Contact"].sort());
  await until('document.body.dataset.homeLayout==="centered"||window.__dashboardWebGPU?.studioCornerClocks?.signin?.coverage>0',"real responsive Mosaic controls");
  await until('document.querySelectorAll("[data-home-project-link]:not([inert])").length===15&&!document.getElementById("cta6-mosaic").hasAttribute("aria-hidden")',"live project links exposed after GPU startup");
  await pause(650);
  const linked=await evalJS(`(async()=>{
    const catalog=await import("/assets/public-projects-catalog.js");
    return [...document.querySelectorAll("[data-home-project-link]")].map(link=>{
      const tile=link.parentElement,r=tile.getBoundingClientRect(),a=link.getBoundingClientRect();
      const project=catalog.projectFromPublicHash(tile.dataset.homeProjectIcon);
      return {slug:tile.dataset.homeProjectIcon,href:link.getAttribute("href"),expected:catalog.publicProjectHref(project),
        width:a.width/r.width,height:a.height/r.height,rounded:parseFloat(getComputedStyle(link).borderTopLeftRadius)>0};
    });
  })()`);
  assert.equal(new Set(linked.map(p=>p.href)).size,15,"All projects have unique detail destinations");
  assert.ok(linked.every(p=>p.href===p.expected&&Math.abs(p.width-.6)<.004&&Math.abs(p.height-.6)<.004&&p.rounded),"Canonical links and centered rounded 60% hit geometry");
  const chooseLink=()=>evalJS(`(()=>{
    for(const link of document.querySelectorAll("[data-home-project-link]")){
      const t=link.parentElement,r=t.getBoundingClientRect(),s=getComputedStyle(t);
      if(r.left<0||r.right>innerWidth||r.top<50||r.bottom>innerHeight-80||
        Number(s.opacity)*Number(s.getPropertyValue("--public-icon-spatial-alpha")||1)<.7)continue;
      const cx=r.x+r.width/2,cy=r.y+r.height/2,coreY=r.y+r.height*.23,outerY=r.y+r.height*.19,
        cornerX=r.x+r.width*.205,cornerY=r.y+r.height*.205;
      if(document.elementFromPoint(cx,cy)!==link||document.elementFromPoint(cx,coreY)!==link)continue;
      return {slug:t.dataset.homeProjectIcon,href:link.dataset.projectHref,cx,cy,coreY,outerY,cornerX,cornerY};
    }
    return null;
  })()`);
  const detailFor=slug=>'document.querySelector(".public-project-detail")?.dataset.projectDetail==='+JSON.stringify(slug);
  if(covers("desktop")){
  const selected=await chooseLink();
  assert.ok(selected,"Visible native home link");
  const clickAt=async(x,y)=>{
    await mouse("mouseMoved",x,y);await mouse("mousePressed",x,y,"left",1);await mouse("mouseReleased",x,y,"left",0);
  };
  await clickAt(selected.cx,selected.outerY);await pause(150);
  assert.equal(await evalJS("location.pathname"),"/","Outer glow is not a navigation target");
  await clickAt(selected.cornerX,selected.cornerY);await pause(150);
  assert.equal(await evalJS("location.pathname"),"/","Rounded core corner is not clickable");
  await mouse("mouseMoved",selected.cx,selected.coreY);await pause(160);
  assert.ok(await evalJS('Number(document.querySelector('+JSON.stringify('[data-home-project-icon="'+selected.slug+'"]')+').style.getPropertyValue("--studio-icon-glow"))')>.83,"Glow remains active over the live clickable core");
  await clickAt(selected.cx,selected.coreY);
  await until(detailFor(selected.slug),"Direct desktop Home-to-project detail");
  assert.equal(await evalJS("location.pathname+location.hash"),selected.href);
  assert.equal(await evalJS('document.querySelector("[data-project-detail-back]").getAttribute("aria-label")'),"Back to homepage");
  assert.ok(await evalJS('history.state?.dofinancesProjectFromHome===true'));
  const titleProof=()=>evalJS('(()=>{const n=document.querySelector("[data-project-detail-clock]"),m=window.__dashboardWebGPU?.projectTitleMask;return !!n?.hasAttribute("data-glass-text-ready")&&m?.owner==="route-heading"&&m.coverageMode==="destination-pixel"&&m.coverage>0&&m.maskDpr===devicePixelRatio&&m.sdfBits===32&&(!m.reference||m.reference.maskDpr>=devicePixelRatio)})()');
  await until('window.__dashboardWebGPU?.projectTitleMask?.owner==="route-heading"&&window.__dashboardWebGPU?.projectTitleMask?.coverage>0',"live route heading GPU samples");assert.ok(await titleProof(),"Route heading uses destination samples");
  const detailLabels=["Overview","Features","How It Works","Getting Started","Performance","Examples"];
  assert.deepEqual(await evalJS('[...document.querySelectorAll(".project-detail-section-title")].map(n=>n.textContent)'),detailLabels);
  assert.deepEqual(await evalJS('[...document.querySelectorAll(".project-detail-nav-button")].map(n=>n.textContent)'),detailLabels);

  if(offscreen){await until("window.__dashboardWebGPU?.offscreenRouteFrames>0","actual public route attachment");const proof=await evalJS("window.__dashboardGpuControls.routeTitlePixelProof()");assert.ok(proof.coverage>0&&proof.partial>0,JSON.stringify(proof));}
  // CDP's synthetic density-only override can change devicePixelRatio
  // without notifying window, visualViewport, matchMedia or pixel-box
  // observers (verified by the resize diagnostics on hosted Chromium).
  // Deliver the missing viewport notification through the production event
  // entry point, not a renderer control or a fabricated audit receipt.
  for(const density of [1.5,2,3]){
    await cmd("Emulation.setDeviceMetricsOverride",{width:1000,height:760,deviceScaleFactor:density,mobile:false});
    await until("devicePixelRatio==="+density,"emulated browser density "+density);
    await evalJS('window.dispatchEvent(new Event("resize"))');
    try{await until('window.__dashboardWebGPU?.projectTitleMask?.maskDpr==='+density+'&&window.__dashboardWebGPU?.projectTitleMask?.coverage>0',"route heading density "+density);}catch(error){console.error("Route density diagnostic",await evalJS('(()=>{const a=window.__dashboardWebGPU,n=document.querySelector("[data-project-detail-clock]");return {dpr:devicePixelRatio,ready:a?.status,resizeEvents:a?.resizeEvents,pixelBoxEvents:a?.resizePixelBoxNotifications,pending:a?.resizePending,submissions:a?.resizeSubmissions,completions:a?.resizeCompletions,mask:a?.projectTitleMask,errors:a?.errors,rect:n?.getBoundingClientRect().toJSON(),source:a?.sourceLattice}})()'));throw error;}assert.ok(await titleProof(),"Current-density route samples "+density);if(offscreen){const proof=await evalJS("window.__dashboardGpuControls.routeTitlePixelProof()");assert.ok(proof.coverage>0&&proof.partial>0&&proof.dpr===density,JSON.stringify(proof));}}
  await cmd("Emulation.setDeviceMetricsOverride",{width:1280,height:940,deviceScaleFactor:1,mobile:false});
  assert.equal(await evalJS('document.querySelectorAll("[data-home-project-link]:not([inert])").length'),0,"No inactive Home links on the detail route");
  await evalJS('document.querySelectorAll(".project-detail-nav-button")[3].click()');
  await until('location.hash==="#getting-started"&&document.querySelector(".project-detail-nav-button[aria-current]")?.textContent==="Getting Started"',"Section hash and active navigation");
  await evalJS('document.querySelectorAll(".project-detail-nav-button")[5].click()');
  await until('location.hash==="#examples"&&document.querySelector(".project-detail-nav-button[aria-current]")?.textContent==="Examples"',"Last section hash");
  await cmd("Emulation.setDeviceMetricsOverride",{width:390,height:844,deviceScaleFactor:1,mobile:true});
  await pause(350);
  assert.ok(await evalJS('[...document.querySelectorAll(".project-detail-nav-button")].every(n=>{const r=n.getBoundingClientRect(),label=n.querySelector(".project-detail-nav-label");return r.left>=-.5&&r.right<=innerWidth+.5&&label.scrollWidth<=label.clientWidth+1&&label.scrollHeight<=n.clientHeight-20})'),"All six compact section labels fit");
  await cmd("Emulation.setDeviceMetricsOverride",{width:1280,height:940,deviceScaleFactor:1,mobile:false});
  await evalJS('document.querySelector("#public-route-content").scrollTop=0');

  await evalJS('document.querySelector("[data-project-detail-back]").click()');
  await until('location.pathname==="/"&&window.__dofPublicRouter?.state==="home"&&document.querySelectorAll("[data-home-project-link]:not([inert])").length===15',"Home back restores links");
  await evalJS("history.forward()");
  await until(detailFor(selected.slug),"Browser Forward restores the same project");
  assert.equal(await evalJS('document.querySelector("[data-project-detail-back]").getAttribute("aria-label")'),"Back to homepage");
  await evalJS("history.back()");
  await until('location.pathname==="/"&&window.__dofPublicRouter?.state==="home"',"Browser Back restores Home");
  console.log("PASS: Apex desktop hit testing, three real density readbacks, sections, and reversible history");
  }
  if(covers("mobile")){
  await cmd("Emulation.setDeviceMetricsOverride",{width:390,height:844,deviceScaleFactor:3,mobile:true});
  await cmd("Emulation.setTouchEmulationEnabled",{enabled:true,maxTouchPoints:2});
  await until('matchMedia("(hover: none) and (pointer: coarse)").matches&&[...document.querySelectorAll("[data-home-project-link]")].every(l=>!l.hasAttribute("href")&&l.getAttribute("role")==="link"&&l.dataset.projectHref.startsWith("/projects/"))',"Touch-first media and semantic links");
  await pause(650);
  const phone=await chooseLink();
  assert.ok(phone,"Visible phone project link");
  await touch("touchStart",phone.cx,phone.cy);await pause(700);
  await touch("touchEnd",0,0);await pause(200);
  assert.equal(await evalJS("location.pathname"),"/","Holding a touch keeps illumination in the scene, rather than navigating");
  await touch("touchStart",phone.cx,phone.cy);
  await touch("touchMove",phone.cx,phone.cy+20);
  await touch("touchEnd",0,0);await pause(180);
  assert.equal(await evalJS("location.pathname"),"/","Finger drag never opens a project");
  const tap=await chooseLink();
  assert.ok(tap,"Visible phone target after drag");
  // CDP commands are acknowledged only after Chromium processes their input.
  // Software WebGPU can delay that acknowledgement past the app's 500ms
  // long-press threshold. Represent a real 60ms physical tap, not two
  // timestamps separated by renderer/transport latency. The hold and
  // drag checks above still exercise their real durations and movement.
  await evalJS(`(()=>{window.__phoneTapTrace=[];for(const type of ["pointerdown","pointerup","pointercancel","contextmenu","dofinances:home-project"]){
    window.addEventListener(type,e=>{const hit=e.clientX===undefined?null:document.elementFromPoint(e.clientX,e.clientY);
      window.__phoneTapTrace.push({type,time:e.timeStamp,handled:performance.now(),x:e.clientX,y:e.clientY,
        target:e.target?.closest?.("[data-home-project-link]")?.dataset.projectHref,hit:hit?.closest?.("[data-home-project-link]")?.dataset.projectHref,href:e.detail?.href});},{capture:true});
  }})()`);
  const tapStarted=Date.now()/1000;
  const commandStarted=Date.now();
  await touch("touchStart",tap.cx,tap.coreY,tapStarted);
  const downAckMs=Date.now()-commandStarted;
  await touch("touchEnd",0,0,tapStarted+.060);
  try{await until(detailFor(tap.slug),"Phone tap inside rounded core opens project");}
  catch(error){console.error("Phone tap diagnostics",JSON.stringify({tap,downAckMs,trace:await evalJS("window.__phoneTapTrace"),route:await evalJS("location.pathname+location.hash")}));throw error;}
  assert.equal(await evalJS("location.pathname+location.hash"),tap.href);
  assert.equal(await evalJS('document.querySelector("[data-project-detail-back]").getAttribute("aria-label")'),"Back to homepage");
  await evalJS('document.querySelector("[data-project-detail-back]").click()');
  await until('location.pathname==="/"&&window.__dofPublicRouter?.state==="home"',"Phone project back returns Home");
  await cmd("Emulation.setTouchEmulationEnabled",{enabled:false});
  await cmd("Emulation.setDeviceMetricsOverride",{width:1280,height:940,deviceScaleFactor:1,mobile:false});
  await cmd("Page.navigate",{url:apex+"/projects"+(offscreen?"?"+gpuQuery.slice(0,-1):"")+"#bootscript"});
  await until(detailFor("bootscript"),"Direct project deep link");
  assert.equal(await evalJS('document.querySelector("[data-project-detail-back]").getAttribute("aria-label")'),"Back to Projects");
  await evalJS('document.querySelector("[data-project-detail-back]").click()');
  await until('location.pathname==="/projects"&&!location.hash&&document.querySelectorAll(".project-showcase-grid .project-showcase-card").length===15',"Direct project back still opens gallery");
  console.log("PASS: fifteen live project links, exact rounded core, desktop and touch navigation, drag exclusion, homepage return, browser history and gallery fallback");
  await cmd("Emulation.setDeviceMetricsOverride",{width:1600,height:940,deviceScaleFactor:1,mobile:false});
  await cmd("Page.navigate",{url:apex+"/?"+gpuQuery+"release="+(process.env.GITHUB_SHA||Date.now())});
  await until('window.__dofPublicRouter?.state==="home"&&document.body.dataset.homeLayout==="corner"&&getComputedStyle(document.querySelector("[data-studio-extra-clock=signin]")).display!=="none"',"wide production sign-in control");
  await until('window.__dashboardWebGPU?.studioCornerClocks?.signin?.coverage>0',"wide production sign-in glyph");
  await evalJS('document.querySelector("[data-studio-extra-clock=signin]").click()');
  await until('location.pathname==="/login"&&window.__dofPublicRouter?.state==="login"&&!!document.querySelector(".auth3-root")',"wide Mosaic sign-in routes to actual login");
  }
  }
}finally{
  try{socket?.close();}catch{}
  try{chrome.kill("SIGTERM");}catch{}
  await new Promise(resolve=>{
    if(chrome.exitCode!==null)return resolve();
    const limit=setTimeout(resolve,2000);
    chrome.once("exit",()=>{clearTimeout(limit);resolve();});
  });
  try{rmSync(profile,{recursive:true,force:true,maxRetries:8,retryDelay:120});}
  catch(error){console.warn("Browser profile cleanup could not finish: "+String(error.message));}
}

// Explicit CI targets are independently required on fresh runners. A local
// invocation without a target still exercises both sites.
if(!process.env.DOFINANCES_SMOKE_TARGET)execFileSync(process.execPath,[process.argv[1]],{env:{...process.env,DOFINANCES_SMOKE_TARGET:"home"},stdio:"inherit"});
