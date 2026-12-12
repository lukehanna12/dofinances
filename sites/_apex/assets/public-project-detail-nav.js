import {mountOzoningContent} from "./public-projects-ozoning-content.js";
/* Shared public detail section navigation. Path owns the project; hash reflects its active section. */
export const PROJECT_DETAIL_SECTIONS=Object.freeze(["Overview","Features","How It Works","Getting Started","Performance","Examples"]);
export const sectionSlug=label=>label.toLowerCase().replace(/[^a-z0-9]+/g,"-");
export const sectionHash=index=>index>0?"#"+sectionSlug(PROJECT_DETAIL_SECTIONS[index]):"";
export const sectionIndex=hash=>hash===""?0:PROJECT_DETAIL_SECTIONS.findIndex(label=>"#"+sectionSlug(label)===hash.toLowerCase());
const scrollStateKey="dofinancesSectionScroll";
// Session-history state survives reloads; this bounded in-document cache also
// retains the last pixel when Back is pressed before a debounced state write.
const scrollEntries=new Map();
let entrySequence=0;
const entryId=()=>globalThis.crypto?.randomUUID?.()??Date.now()+"-"+(++entrySequence);
const routeKey=()=>location.pathname+location.search;
export function validSectionScroll(value,path,hash){
  return Boolean(value&&typeof value.id==="string"&&value.path===path&&value.hash===hash&&Number.isFinite(value.top)&&value.top>=0);
}
function rememberEntry(entry){
  scrollEntries.delete(entry.id);
  scrollEntries.set(entry.id,{...entry});
  if(scrollEntries.size>128)scrollEntries.delete(scrollEntries.keys().next().value);
}
const placeholder="Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat.";
const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
const rgb=hex=>hex.trim().slice(1).match(/../g).map(v=>parseInt(v,16));
const luminance=channels=>channels.reduce((sum,value,i)=>{
  const s=value/255;
  return sum+[.2126,.7152,.0722][i]*(s<=.04045?s/12.92:((s+.055)/1.055)**2.4);
},0);
export function sectionNavContrast(foreground,background,opacity=1){
  const bg=rgb(background),fg=rgb(foreground);
  const composite=fg.map((v,i)=>Math.round(bg[i]+(v-bg[i])*opacity));
  const a=luminance(composite),b=luminance(bg);
  return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
}
// Quantize upwards, testing actual composited 8-bit channels. Dark themes
// retain their original subdued appearance; lighter themes lose only as
// much dimming as necessary. The active ring and weight still distinguish
// the current section when the palette cannot afford any dimming.
export function sectionNavOpacity(foreground,background,minimum=.58,target=4.55){
  for(let percent=Math.ceil(minimum*100);percent<=100;percent++)
    if(sectionNavContrast(foreground,background,percent/100)>=target)return percent/100;
  return 1;
}
const stacked=()=>matchMedia("(max-width:600px)").matches;
export function sectionRailState(tops,probe,atEnd=false){
  if(!tops.length)return {active:0,progress:0};
  const last=tops.length-1;
  let active=0;
  while(active<last&&tops[active+1]<=probe)active++;
  if(atEnd)active=last;
  const fraction=active===last?0:clamp((probe-tops[active])/Math.max(1,tops[active+1]-tops[active]),0,1);
  return {active,progress:last?(active+fraction)/last:0};
}
// A content-sized final section can make several nominal scroll targets
// unreachable. Preserve the earlier targets and proportionally distribute
// the remaining ones across the available tail. No spacer is necessary.
export function compactSectionTargets(tops,offset,maxScroll){
  const targets=tops.map(top=>Math.max(0,top-offset));
  const last=targets.length-1;
  if(last<1||targets[last]<=maxScroll)return targets.map(t=>Math.min(t,maxScroll));
  let start=last-1;
  while(start>0&&targets[start]>maxScroll-48*(last-start))start--;
  const anchor=Math.min(targets[start],maxScroll);
  const span=targets[last]-targets[start];
  for(let i=start+1;i<=last;i++)
    targets[i]=anchor+(maxScroll-anchor)*(span>0?(targets[i]-targets[start])/span:(i-start)/(last-start));
  targets[start]=anchor;
  return targets;
}
const el=(tag,cls,text)=>{
  const n=document.createElement(tag);n.className=cls;
  if(text!==undefined)n.textContent=text;
  return n;
};
export function mountProjectDetailSections({root,details,description,scroll,signal}){
  const nav=el("nav","project-detail-nav");
  nav.setAttribute("aria-label","Project sections");
  nav.style.setProperty("--section-count",String(PROJECT_DETAIL_SECTIONS.length));
  const foreground=root.style.getPropertyValue("--project-text-col");
  const background=root.style.getPropertyValue("--project-bg");
  if(/^#[0-9a-f]{6}$/i.test(foreground.trim())&&/^#[0-9a-f]{6}$/i.test(background.trim())){
    const alpha=sectionNavOpacity(foreground,background);
    nav.style.setProperty("--section-label-opacity",String(alpha));
    nav.style.setProperty("--section-label-hover",String(Math.max(.88,alpha)));
    nav.style.setProperty("--section-marker-opacity",String(sectionNavOpacity(foreground,background,.48,3.05)));
  }
  for(const cls of ["project-detail-nav-track","project-detail-nav-fill"]){
    const line=el("span",cls);line.setAttribute("aria-hidden","true");nav.append(line);
  }
  const content=el("div","project-detail-sections");
  const sections=[],buttons=[];
  PROJECT_DETAIL_SECTIONS.forEach((label,index)=>{
    const id="project-section-"+sectionSlug(label);
    const section=el("section","project-detail-section");
    section.id=id;section.setAttribute("aria-labelledby",id+"-title");
    const heading=el("h2","project-detail-section-title",label);
    heading.id=id+"-title";section.append(heading);
    if(index===0)section.append(description);
    if(root.dataset.projectDetail==="ozoning-board")mountOzoningContent(section,index,signal);
    else if(index!==0)section.append(el("p","project-showcase-description project-detail-placeholder",placeholder));
    content.append(section);sections.push(section);
    const button=el("button","project-detail-nav-button");button.type="button";
    button.setAttribute("aria-controls",id);
    const marker=el("span","project-detail-nav-marker");marker.setAttribute("aria-hidden","true");
    button.append(marker,el("span","project-detail-nav-label",label));
    if(index===0)button.setAttribute("aria-current","location");
    nav.append(button);buttons.push(button);
    button.addEventListener("click",()=>{
      if(!scroll||!root.isConnected)return;
      navigateSection(index);
    },{signal});
  });
  details.append(nav,content);
  if(!scroll)return Object.assign(()=>{},{syncHash(){}});
  let current=0,frame=0,hashFrame=0,saveTimer=0,settleTimer=0;
  let entry=null,pending=null,ready=false;
  const alive=()=>!signal.aborted&&root.isConnected;
  const currentRoute=()=>entry&&entry.path===routeKey();
  const matchingEntry=()=>currentRoute()&&entry.hash===location.hash&&history.state?.[scrollStateKey]?.id===entry.id;
  function remember(){
    if(!entry)return;
    entry.top=Math.max(0,scroll.scrollTop);
    rememberEntry(entry);
  }
  function commitPosition(hash=entry?.hash){
    if(!alive()||!currentRoute())return;
    const state=history.state?.[scrollStateKey];
    // Don't overwrite an entry selected by Back/Forward before the router mounts it.
    if(state?.id!==entry.id&&entry.hash!==location.hash)return;
    remember();
    const url=new URL(location.href);url.hash=hash;
    const next={...entry,hash:url.hash};
    if(state?.id===next.id&&state.path===next.path&&state.hash===next.hash&&state.top===next.top&&location.hash===next.hash)return;
    try{
      history.replaceState({...history.state,[scrollStateKey]:next},"",url);
      entry=next;rememberEntry(entry);
    }catch{/* Safari can rate-limit history writes; the next settled scroll retries. */}
  }
  function queueSave(){
    clearTimeout(saveTimer);
    saveTimer=setTimeout(()=>{if(!pending&&matchingEntry())commitPosition();},220);
  }
  const compactTemplate=root.dataset.projectDetail==="project-template";
  const compactTargets=(tops,offset)=>compactSectionTargets(tops,offset,Math.max(0,scroll.scrollHeight-scroll.clientHeight));
  function targetFor(index){
    // Relative coordinates cancel the renderer's root translation even before
    // the next GPU frame; the native scrollport remains the source of truth.
    const target=sections[index].getBoundingClientRect().top-root.getBoundingClientRect().top;
    const offset=stacked()?nav.offsetHeight+16:24;
    if(compactTemplate){
      const origin=root.getBoundingClientRect().top;
      return compactTargets(sections.map(s=>s.getBoundingClientRect().top-origin),offset)[index];
    }
    return Math.max(0,target-offset);
  }
  function beginScroll(top,behavior){
    clearTimeout(settleTimer);
    const target=clamp(top,0,Math.max(0,scroll.scrollHeight-scroll.clientHeight));
    pending={target,behavior,settled:false};
    scroll.scrollTo({top:target,behavior});
    armSettle();
    schedule();
  }
  function armSettle(){
    clearTimeout(settleTimer);
    // Event-driven fallback for browsers without scrollend, not a polling loop.
    settleTimer=setTimeout(settle,250);
  }
  function settle(){
    if(pending){pending.settled=true;schedule();}
    else if(matchingEntry())commitPosition();
  }
  function navigateSection(index){
    if(!ready||!matchingEntry())return;
    if(hashFrame){cancelAnimationFrame(hashFrame);hashFrame=0;}
    clearTimeout(saveTimer);
    // Only the destination hash is committed during the intentional animation.
    // Both scrollspy and rail clicks replace the current history entry.
    commitPosition(sectionHash(index));
    beginScroll(targetFor(index),matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth");
  }
  function syncHash(){
    if(!alive()||matchingEntry())return;
    if(hashFrame)cancelAnimationFrame(hashFrame);
    clearTimeout(saveTimer);clearTimeout(settleTimer);
    ready=false;pending=null;
    const path=routeKey(),hash=location.hash,state=history.state?.[scrollStateKey];
    const saved=validSectionScroll(state,path,hash)?(scrollEntries.get(state.id)??state):null;
    const restore=validSectionScroll(saved,path,hash)?saved:null;
    entry=restore?{...restore}:{id:entryId(),path,hash,top:0};
    // The shell mounts a nested scrollport asynchronously. Its position is
    // restored explicitly, not by the browser's document-scroll restoration.
    history.scrollRestoration="manual";
    hashFrame=requestAnimationFrame(()=>{
      hashFrame=0;if(!alive()||routeKey()!==path||location.hash!==hash)return;
      const index=sectionIndex(hash);
      const top=restore?restore.top:hash&&index>=0?targetFor(index):0;
      ready=true;
      beginScroll(top,"instant");
      commitPosition(hash);
    });
  }
  function interrupt(event){
    if(!pending||pending.behavior!=="smooth")return;
    if(event.type==="keydown"&&(!["ArrowUp","ArrowDown","PageUp","PageDown","Home","End"," "].includes(event.key)||event.target?.closest?.("input,textarea,select,button,[contenteditable]")))return;
    pending=null;clearTimeout(settleTimer);
    scroll.scrollTo({top:scroll.scrollTop,behavior:"instant"});
    schedule();
  }
  function saveBeforeLeave(){
    if(!ready||!entry)return;
    remember();
    if(matchingEntry())commitPosition();
  }
  function update(){
    if(!alive())return;
    const synced=scroll.dataset.projectScrollSync==="true";
    const viewport=scroll.getBoundingClientRect();
    const origin=root.getBoundingClientRect();
    const tops=sections.map(section=>section.getBoundingClientRect().top-viewport.top);
    const viewportHeight=scroll.clientHeight;
    const atEnd=origin.bottom<=viewport.bottom+2&&origin.top<viewport.top-2;
    const isStacked=stacked();
    const probe=isStacked?nav.offsetHeight+22:Math.min(160,viewportHeight*.30);
    const position=viewport.top-origin.top;
    const {active,progress}=compactTemplate
      ?sectionRailState(compactTargets(tops.map(top=>top+position),isStacked?nav.offsetHeight+16:24),position+2,atEnd)
      :sectionRailState(tops,probe,atEnd);
    if(active!==current){
      buttons[current].removeAttribute("aria-current");
      buttons[active].setAttribute("aria-current","location");current=active;
    }
    nav.style.setProperty("--section-progress",String(progress));
    // Wait for the renderer to present the native scroll position before
    // deriving a URL from the visual rail, particularly on cold deep links.
    const presented=!synced||Math.abs((parseFloat(root.style.getPropertyValue("--project-presented-scroll"))||0)-scroll.scrollTop)<=2;
    if(ready&&matchingEntry()&&presented){
      if(pending&&(pending.settled||Math.abs(scroll.scrollTop-pending.target)<=2)){
        pending=null;clearTimeout(settleTimer);
        commitPosition(sectionHash(active));
      }else if(!pending&&entry.hash!==sectionHash(active)){
        commitPosition(sectionHash(active));
      }
    }
    if(synced){
      const contentRect=content.getBoundingClientRect();
      // In the stacked layout the nav is a separate grid row above the
      // content. Its untranslated origin must not be inferred from the
      // first section's top or the currently transformed rail rectangle.
      const normalTop=details.getBoundingClientRect().top+nav.offsetTop;
      const inset=isStacked?0:24;
      const shift=clamp(viewport.top+inset-normalTop,0,Math.max(0,contentRect.bottom-normalTop-nav.offsetHeight));
      nav.style.setProperty("--section-nav-shift",shift+"px");
    }else nav.style.removeProperty("--section-nav-shift");
  }
  function schedule(){if(!frame)frame=requestAnimationFrame(()=>{frame=0;update();});}
  scroll.addEventListener("scroll",()=>{
    if(ready&&matchingEntry()){
      remember();
      if(pending)armSettle();else queueSave();
    }
    schedule();
  },{passive:true,signal});
  scroll.addEventListener("scrollend",()=>{if(pending)armSettle();else settle();},{passive:true,signal});
  scroll.addEventListener("wheel",interrupt,{passive:true,signal});
  scroll.addEventListener("touchstart",interrupt,{passive:true,signal});
  window.addEventListener("keydown",interrupt,{signal});
  window.addEventListener("pagehide",saveBeforeLeave,{signal});
  document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="hidden")saveBeforeLeave();},{signal});
  // The renderer emits this after setting the matching foreground offset.
  scroll.addEventListener("project-scroll-presented",update,{signal});
  const observer=typeof ResizeObserver==="function"?new ResizeObserver(schedule):null;
  observer?.observe(root);observer?.observe(scroll);
  window.addEventListener("resize",schedule,{passive:true,signal});
  schedule();
  return Object.assign(()=>{observer?.disconnect();clearTimeout(saveTimer);clearTimeout(settleTimer);if(frame)cancelAnimationFrame(frame);if(hashFrame)cancelAnimationFrame(hashFrame);},{syncHash});
}
