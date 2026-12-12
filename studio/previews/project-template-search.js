// Route-local adapter around the original public Projects search control.
// Search the actual mounted content, retaining the original section rail
// and history semantics. No hidden/collapsed sections or DOM rewrites.
import {createProjectSearchControl} from "./public-projects-controls.js";
export function templateSearchMatches(entries,query){
 const terms=String(query).trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
 return terms.length?entries.filter(({label,text})=>terms.every(t=>(label+" "+text).toLocaleLowerCase().includes(t))):[];
}
export function templateDockGeometry({barLeft,barWidth,searchLeft,searchWidth,gap=6}){
 const rightInset=barLeft+barWidth-searchLeft-searchWidth;
 const left=barLeft+rightInset;
 return {left,rightInset,width:Math.max(0,searchLeft-gap-(left+searchWidth)-2*gap)};
}
export const GITHUB_SCROLL_OVERLAP=.05,GITHUB_SCROLL_POSE=.2;
const clamp=v=>Math.max(0,Math.min(1,v));
export function githubHandoffTarget(overlap){
 return overlap>=GITHUB_SCROLL_OVERLAP?2:GITHUB_SCROLL_POSE*clamp(overlap/GITHUB_SCROLL_OVERLAP);
}
export function githubHandoffPose(phase){
 const space=clamp((phase-GITHUB_SCROLL_POSE)/(1-GITHUB_SCROLL_POSE));
 return {hero:clamp(phase),dock:clamp(2-phase),space:space*space*(3-2*space)};
}
// A rounded pivot in viewport space: rise out of the hero first, bow
// away from the left rail, then approach the anchor with a horizontal
// tangent. Give the arc visible curvature even when the two x anchors
// differ by only a few pixels. The independent font sizes preserve aspect.
export function templateTitleArcPose(progress,start,end){
 const p=clamp(progress),u=1-p;
 if(p===0)return {...start,scaleProgress:0};
 if(p===1)return {...end,scaleProgress:1};
 const rise=start.y-end.y;
 const bow=Math.min(64,Math.max(0,Math.abs(rise)*.24));
 const c1={x:start.x+bow*.32,y:start.y-rise*.64};
 const c2={x:end.x+bow,y:end.y};
 const axis=k=>u*u*u*start[k]+3*u*u*p*c1[k]+3*u*p*p*c2[k]+p*p*p*end[k];
 return {x:axis("x"),y:axis("y"),scaleProgress:p*p*(3-2*p)};
}
export const templateTitleWidthShare=(index,count)=>index===count-1?.9:.85;
function mountTitleArc({root,outlet,title,heroBack,dockBack,wake}){
 const hero=title.closest(".project-detail-hero"),owner=title.closest(".project-showcase-content");
 const rail=root.querySelector(".project-detail-nav"),button=rail?.querySelector(".project-detail-nav-button");
 const lines=[...title.querySelectorAll(".project-showcase-title-line")];
 const desktop=matchMedia("(width > 600px)"),reduced=matchMedia("(prefers-reduced-motion:reduce)");
 const anchor=()=>{const h=heroBack.parentElement.getBoundingClientRect(),s=dockBack.parentElement.querySelector("[data-studio-template-search]").getBoundingClientRect();return {x:h.left,y:s.bottom+8};};
 let layout=null,key="",last="";
 const set=(node,name,value)=>{if(node.style.getPropertyValue(name)!==value)node.style.setProperty(name,value);};
 function clear(){
  delete title.dataset.studioTitleArc;delete title.dataset.studioTitleArcProgress;
  for(const k of ["--studio-title-arc-x","--studio-title-arc-y"])title.style.removeProperty(k);
  for(const n of lines)for(const k of ["--studio-title-arc-size","--studio-title-arc-indent","--studio-title-arc-gap"])n.style.removeProperty(k);
  if(root.style.getPropertyValue("--studio-title-rail-inset")){root.style.removeProperty("--studio-title-rail-inset");outlet.dispatchEvent(new Event("studio-title-rail-layout"));}last="";
 }
 function measure(){
  clear();
  const bounds=title.getBoundingClientRect(),parent=owner.getBoundingClientRect(),view=outlet.getBoundingClientRect(),head=heroBack.parentElement.getBoundingClientRect();
  const width=button.getBoundingClientRect().width;
  const start={x:bounds.left-parent.left,y:bounds.top-parent.top};
  const initial=lines.map(n=>{const s=getComputedStyle(n),r=n.getBoundingClientRect();return {size:parseFloat(s.fontSize),width:r.width,indent:parseFloat(s.marginInlineStart)||0,gap:parseFloat(s.marginTop)||0};});
  if(!(width>0&&initial.every(m=>m.width>0&&m.size>0)))return null;
  const sizes=initial.map((m,i)=>{
   const target=width*templateTitleWidthShare(i,lines.length);let size=m.size*target/m.width;
   const n=lines[i],old=n.style.fontSize;
   // Measure the actual font at the endpoint, including kerning/tracking.
   for(let j=0;j<3;j++){n.style.fontSize=size+"px";const w=n.getBoundingClientRect().width;if(!(w>0))break;size*=target/w;}
   n.style.fontSize=old;return size;
  });
  const naturalTop=view.top+start.y+parent.top-hero.getBoundingClientRect().top;
  const endTop=anchor().y;
  const threshold=Math.max(1,naturalTop-endTop);
  const backHeight=heroBack.offsetHeight||36;
  const backThreshold=Math.max(0,naturalTop-head.top-backHeight*1.5);
  return {start,initial,sizes,threshold,backThreshold};
 }
 function update(force=false){
  if(!desktop.matches||!button||!owner||!lines.length){if(layout)clear();layout=null;key="";return null;}
  const measured=JSON.stringify([innerWidth,hero.offsetWidth,hero.offsetHeight,button.offsetWidth,document.fonts?.status,lines.map(n=>n.textContent)]);
  if(force||!layout||key!==measured){key=measured;layout=measure();}
  if(!layout)return null;
  const view=outlet.getBoundingClientRect(),parent=owner.getBoundingClientRect(),dock=anchor();
  const scroll=outlet.dataset.projectScrollSync==="true"?(parseFloat(root.style.getPropertyValue("--project-presented-scroll"))||0):outlet.scrollTop;
  const p=clamp(scroll/layout.threshold),t=reduced.matches?(p===1?1:0):p;
  const endpoint={x:dock.x-parent.left,y:dock.y};
  const start={x:layout.start.x,y:parent.top+scroll+layout.start.y};
  const pose=templateTitleArcPose(t,start,endpoint);
  const state=[t,pose.x,pose.y-parent.top,layout.sizes.join(","),layout.initial.map(m=>m.size).join(",")].join("|");
  if(state===last)return layout.backThreshold;
  last=state;
  if(t===0){clear();last=state;return layout.backThreshold;}
  title.dataset.studioTitleArc="";title.dataset.studioTitleArcProgress=String(t);
  set(title,"--studio-title-arc-x",pose.x+"px");set(title,"--studio-title-arc-y",(pose.y-parent.top)+"px");
  lines.forEach((n,i)=>{const m=layout.initial[i],q=pose.scaleProgress;set(n,"--studio-title-arc-size",(m.size+(layout.sizes[i]-m.size)*q)+"px");set(n,"--studio-title-arc-indent",(m.indent*(1-q))+"px");set(n,"--studio-title-arc-gap",(m.gap*(1-q))+"px");});
  const bottom=title.getBoundingClientRect().bottom;
  const inset=Math.max(24,bottom-view.top+12)+"px";
  if(root.style.getPropertyValue("--studio-title-rail-inset")!==inset){set(root,"--studio-title-rail-inset",inset);outlet.dispatchEvent(new Event("studio-title-rail-layout"));}
  wake();return layout.backThreshold;
 }
 return {update,dispose:clear};
}
export function mountTemplateSearch(host){
 const bar=document.getElementById("global-menu"),original=bar?.querySelector('button[aria-label="Search"]');
 if(!original)return {dispose(){}};
 const abort=new AbortController(),signal=abort.signal;
 let matches=[],selected=-1,disposed=false,settleTimer=0;
 const wake=()=>window.dispatchEvent(new Event("dofinances:glass-dropdown-change"));
 // The shared search control supplies the transition duration. Ensure a final
 // optical invalidation even when transitions are coalesced or cancelled.
 const animateGlass=ms=>{wake();clearTimeout(settleTimer);settleTimer=setTimeout(()=>{if(!disposed)wake();},ms);};
 const search=createProjectSearchControl({label:"Search",cancelLabel:"Cancel search",fieldId:"studio-template-search-field",animateGlass,onQuery:render,beforeExpand(){
  const toggle=document.getElementById("public-menu-toggle");if(toggle?.getAttribute("aria-expanded")==="true")toggle.click();
  measure();
 }});
 const {searchWrap,searchButton,input}=search;
 searchWrap.classList.add("studio-template-search");searchButton.dataset.studioTemplateSearch="";
 input.placeholder="Search project";input.setAttribute("aria-label","Search project");
 const results=document.createElement("div");results.className="studio-template-search-results";results.id="studio-template-search-results";
 results.hidden=true;results.setAttribute("role","listbox");results.setAttribute("aria-label","Matching project sections");
 input.setAttribute("role","combobox");input.setAttribute("aria-autocomplete","list");input.setAttribute("aria-controls",results.id);input.setAttribute("aria-expanded","false");
 searchWrap.append(results);original.replaceWith(searchWrap);
 const root=host.querySelector('[data-project-detail="project-template"]'),outlet=root.closest("#public-route-content");
 const heroBack=root.querySelector("[data-project-detail-back]"),title=root.querySelector(".project-showcase-title"),head=heroBack.parentElement;
 const dockBack=document.createElement("button"),dockGit=document.createElement("a"),gitSlot=document.createElement("span");
 for(const n of [dockBack,dockGit]){n.className="public-projects-tool-button studio-template-dock-glass";n.dataset.publicProjectGlass="search";n.dataset.studioTooltipDisabled="";}
 dockBack.type="button";dockBack.dataset.studioTemplateDockBack="";dockBack.setAttribute("aria-label",heroBack.getAttribute("aria-label"));dockBack.innerHTML=heroBack.innerHTML;
 dockGit.dataset.studioTemplateDockGithub="";dockGit.setAttribute("aria-label","GitHub profile");dockGit.target="_blank";dockGit.rel="noopener noreferrer";
 gitSlot.className="studio-template-github-slot";gitSlot.append(dockGit);searchWrap.after(gitSlot);bar.append(dockBack);
 const titleArc=mountTitleArc({root,outlet,title,heroBack,dockBack,wake});
 const githubPosition=document.getElementById("studio-custom-github-position"),heroGit=document.getElementById("studio-custom-github");
 if(heroGit){dockGit.href=heroGit.href;dockGit.append(heroGit.querySelector("svg").cloneNode(true));}
 let docked=false,chromeTimer=0,lastGeometry="",raf=0,lastTime=0,phase=0,target=0,lp=null,notification=null,duration=440,overlap=0;
 const reduced=matchMedia("(prefers-reduced-motion: reduce)");
 const set=(node,key,value)=>{if(node.style.getPropertyValue(key)!==value)node.style.setProperty(key,value);};
 function measure(){
  const r=searchWrap.getBoundingClientRect(),b=bar.getBoundingClientRect(),g=templateDockGeometry({barLeft:b.left,barWidth:b.width,searchLeft:r.left,searchWidth:r.width});
  const key=[r.left,r.width,r.top,b.width].join(":");
  if(key!==lastGeometry){lastGeometry=key;
   set(searchWrap,"--studio-template-search-width",Math.max(0,r.left-18)+"px");
   set(searchWrap,"--studio-template-dock-search-limit",Math.max(0,r.left-2*searchWrap.offsetWidth-30)+"px");
   const slot=gitSlot.getBoundingClientRect().width+6+parseFloat(getComputedStyle(gitSlot).marginInlineStart);
   set(bar,"--studio-template-dock-left",(matchMedia("(width > 600px)").matches?head.getBoundingClientRect().left-b.left:Math.max(10,g.left-b.left-slot))+"px");
   set(bar,"--studio-template-dock-y",r.top-b.top+"px");
  }
 }
 function paintPose(node,p,width,height){
  if(!node)return;
  const pose=lp&&notification?lp.notificationPose(notification,p,Math.max(1,width),Math.max(1,height)):{translation:[0,0],scale:[1,1],opacity:1-p};
  node.style.opacity=String(pose.opacity);
  node.style.transform="translate("+pose.translation[0]+"px,"+pose.translation[1]+"px) scale("+pose.scale.join(",")+")";
  // The package exports pose (opacity/scale/translation), not a blur
  // channel. Apply the requested blur as a host effect of the same pose.
  node.style.filter="blur("+((1-pose.opacity)*3).toFixed(4)+"px)";
  node.dataset.studioGithubPose=String(p);
 }
 function available(node,yes){
  if(!node)return;node.inert=!yes;node.tabIndex=yes?0:-1;
  if(yes)node.removeAttribute("aria-hidden");else node.setAttribute("aria-hidden","true");
 }
 function renderHandoff(){
  const pose=githubHandoffPose(phase);
  set(gitSlot,"--studio-github-slot",String(pose.space));
  paintPose(heroGit,pose.hero,heroGit?.offsetWidth||23.1,heroGit?.offsetHeight||23.1);
  paintPose(dockGit,pose.dock,32,30);
  available(heroGit,phase===0);available(dockGit,phase===2);
  bar.dataset.studioGithubPhase=String(phase);
  bar.dataset.studioGithubOverlap=String(overlap);
  // At phase 1 the outgoing glyph is fully absent and the slot has reached
  // its final width. The incoming glyph is clipped to this reserved slot.
  measure();wake();
 }
 function tick(now){
  raf=0;if(disposed)return;
  const elapsed=Math.max(0,now-lastTime)/duration;lastTime=now;
  if(reduced.matches)phase=target;
  else if(phase<target)phase=Math.min(target,phase+elapsed);
  else if(phase>target)phase=Math.max(target,phase-elapsed);
  renderHandoff();
  if(phase!==target)raf=requestAnimationFrame(tick);
 }
 function aim(next){
  target=next;
  if(reduced.matches||(!raf&&phase<=GITHUB_SCROLL_POSE&&target<=GITHUB_SCROLL_POSE)){phase=target;renderHandoff();return;}
  if(!raf){lastTime=performance.now();raf=requestAnimationFrame(tick);}
 }
 function syncGithub(){
  if(!heroGit||!githubPosition)return;
  // Follow the image's scroll position, not the fixed header. Measure the
  // unposed SVG box from the wrapper's actual calibrated scale.
  const scroll=outlet.scrollTop;
  set(githubPosition,"translate","0 "+(-scroll)+"px");
  const frame=githubPosition.getBoundingClientRect(),scale=frame.width/githubPosition.offsetWidth;
  const svg=heroGit.querySelector("svg"),size=svg.offsetHeight||21;
  const logoTop=frame.top+(githubPosition.offsetHeight-size)*scale/2;
  overlap=clamp((bar.getBoundingClientRect().bottom-logoTop)/(size*scale));
  const next=githubHandoffTarget(overlap);
  bar.dataset.studioGithubOverlap=String(overlap);
  if(next===target)return;
  // Scroll scrubs the first 20%; the remainder uses the same forward
  // notification clock in either direction, including interrupted motion.
  if(next===2&&phase<GITHUB_SCROLL_POSE)phase=GITHUB_SCROLL_POSE;
  aim(next);
 }
 function syncDock(){
  if(disposed)return;
  measure();syncGithub();
  const arcThreshold=titleArc.update();
  const origin=root.getBoundingClientRect(),t=title.getBoundingClientRect();
  const top=outlet.getBoundingClientRect().top+t.top-origin.top-outlet.scrollTop;
  const h=heroBack.offsetHeight||36;
  const restingBottom=outlet.getBoundingClientRect().top+head.offsetLeft+h;
  const next=arcThreshold===null?top<=restingBottom+h/2:outlet.scrollTop>=arcThreshold;
  if(next===docked&&bar.hasAttribute("data-studio-template-docked")===next)return;
  docked=next;bar.toggleAttribute("data-studio-template-docked",next);document.body.toggleAttribute("data-studio-template-docked",next);
  const inactive=next?heroBack:dockBack,active=next?dockBack:heroBack;
  const focused=document.activeElement===inactive;
  inactive.tabIndex=-1;inactive.inert=true;inactive.setAttribute("aria-hidden","true");
  active.tabIndex=0;active.inert=document.body.dataset.studioNavPhase!=="closed";active.removeAttribute("aria-hidden");
  if(focused&&!active.inert)active.focus({preventScroll:true});
  clearTimeout(chromeTimer);wake();chromeTimer=setTimeout(wake,200);
 }
 dockBack.addEventListener("click",()=>window.dispatchEvent(new CustomEvent("dofinances:studio-detail-back",{detail:{button:dockBack}})),{signal});
 dockBack.tabIndex=-1;dockBack.inert=true;dockBack.setAttribute("aria-hidden","true");available(dockGit,false);
 void import("./studio-notification.mjs").then(module=>{if(disposed)return;lp=module;notification=lp.advanceNotification(lp.advanceNotification(lp.advanceNotification(lp.notificationState(),"show"),"arrive"),"close");duration=lp.notificationDuration(notification.reason);renderHandoff();}).catch(error=>console.error("GitHub notification pose unavailable",error));
 outlet.addEventListener("scroll",syncDock,{passive:true,signal});outlet.addEventListener("project-scroll-presented",syncDock,{signal});
 window.addEventListener("resize",syncDock,{passive:true,signal});reduced.addEventListener("change",()=>aim(target),{signal});
 document.fonts?.ready.then(()=>{if(!disposed){titleArc.update(true);syncDock();}});
 document.fonts?.addEventListener("loadingdone",()=>{if(!disposed){titleArc.update(true);syncDock();}},{signal});
 const resize=new ResizeObserver(()=>{syncDock();wake();});resize.observe(bar);resize.observe(searchWrap);resize.observe(title);resize.observe(root.querySelector(".project-detail-nav"));resize.observe(bar.querySelector(".global-menu-actions"));if(githubPosition)resize.observe(githubPosition);measure();renderHandoff();syncDock();
 for(const n of [dockBack,dockGit,heroBack])for(const event of ["pointerover","pointerout","pointerdown","pointerup","focusin","focusout","transitionrun","transitionend","transitioncancel"])n.addEventListener(event,wake,{signal});
 const controlResize=new ResizeObserver(wake);controlResize.observe(search.searchField);controlResize.observe(searchButton);
 for(const event of ["pointerover","pointerout","pointerdown","pointerup","focusin","focusout","transitionrun","transitionend","transitioncancel"])searchWrap.addEventListener(event,wake,{signal});
 wake();
 function entries(){
  return [...host.querySelectorAll(".project-detail-section")].map(section=>({id:section.id,label:section.querySelector(".project-detail-section-title")?.textContent||"",text:section.querySelector("[data-framecn-section]")?.innerText||section.innerText}));
 }
 function select(index){
  selected=index;
  [...results.querySelectorAll("[role=option]")].forEach((n,i)=>n.setAttribute("aria-selected",String(i===index)));
  if(index>=0)input.setAttribute("aria-activedescendant",results.id+"-"+index);else input.removeAttribute("aria-activedescendant");
 }
 function activate(index){
  const item=matches[index];if(!item)return;
  search.collapseSearch({restoreFocus:true});
  [...host.querySelectorAll(".project-detail-nav-button")].find(n=>n.getAttribute("aria-controls")===item.id)?.click();
 }
 function render(query){
  const active=Boolean(query.trim());matches=templateSearchMatches(entries(),query);results.replaceChildren();
  if(active&&!matches.length){const empty=document.createElement("div");empty.className="studio-template-search-empty";empty.setAttribute("role","status");empty.textContent="No matching sections.";results.append(empty);}
  matches.forEach((entry,i)=>{
   const option=document.createElement("button");option.type="button";option.id=results.id+"-"+i;option.setAttribute("role","option");option.tabIndex=-1;option.textContent=entry.label;
   option.addEventListener("click",()=>activate(i),{signal});results.append(option);
  });
  results.hidden=!active;input.setAttribute("aria-expanded",String(active));select(matches.length?0:-1);
 }
 input.addEventListener("keydown",event=>{
  if(event.key==="ArrowDown"||event.key==="ArrowUp"){if(!matches.length)return;event.preventDefault();select((selected+(event.key==="ArrowDown"?1:-1)+matches.length)%matches.length);}
  if(event.key==="Enter"&&selected>=0){event.preventDefault();activate(selected);}
 },{signal});
 document.addEventListener("keydown",event=>{if(event.key==="Escape"&&search.state!=="closed"){search.collapseSearch();event.preventDefault();}},{signal});
 document.addEventListener("pointerdown",event=>{if(search.state!=="closed"&&!searchWrap.contains(event.target))search.collapseSearch({restoreFocus:false});},{capture:true,signal});
 return {dispose(){if(disposed)return;disposed=true;titleArc.dispose();cancelAnimationFrame(raf);clearTimeout(settleTimer);clearTimeout(chromeTimer);resize.disconnect();controlResize.disconnect();abort.abort();delete bar.dataset.studioTemplateDocked;delete document.body.dataset.studioTemplateDocked;delete bar.dataset.studioGithubPhase;delete bar.dataset.studioGithubOverlap;heroBack.inert=false;heroBack.tabIndex=0;heroBack.removeAttribute("aria-hidden");dockBack.remove();gitSlot.remove();if(githubPosition)githubPosition.style.removeProperty("translate");if(heroGit){for(const key of ["opacity","transform","filter"])heroGit.style.removeProperty(key);delete heroGit.dataset.studioGithubPose;available(heroGit,true);}for(const key of ["left","right","y"])bar.style.removeProperty("--studio-template-dock-"+key);search.dispose();if(searchWrap.isConnected)searchWrap.replaceWith(original);wake();}};
}
