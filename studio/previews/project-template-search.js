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
 const heroBack=root.querySelector("[data-project-detail-back]"),title=root.querySelector(".project-showcase-title"),marker=root.querySelector(".project-showcase-number img"),head=heroBack.parentElement;
 const dockBack=document.createElement("button"),dockGit=document.createElement("a"),dockLogo=document.createElement("span");
 for(const n of [dockBack,dockGit]){n.className="public-projects-tool-button studio-template-dock-glass";n.dataset.publicProjectGlass="search";n.dataset.studioTooltipDisabled="";}
 dockBack.type="button";dockBack.dataset.studioTemplateDockBack="";dockBack.setAttribute("aria-label",heroBack.getAttribute("aria-label"));dockBack.innerHTML=heroBack.innerHTML;
 dockGit.dataset.studioTemplateDockGithub="";dockGit.setAttribute("aria-label","GitHub profile");dockGit.target="_blank";dockGit.rel="noopener noreferrer";
 dockLogo.className="studio-template-dock-logo";dockLogo.setAttribute("aria-hidden","true");
 bar.append(dockBack,dockGit,dockLogo);
 const originalOpacity=marker.dataset.glassSilhouetteOpacity;
 let docked=false,chromeTimer=0,lastGeometry="";
 const set=(node,key,value)=>{if(node.style.getPropertyValue(key)!==value)node.style.setProperty(key,value);};
 function measure(){
  const r=searchWrap.getBoundingClientRect(),b=bar.getBoundingClientRect(),g=templateDockGeometry({barLeft:b.left,barWidth:b.width,searchLeft:r.left,searchWidth:r.width});
  const key=[r.left,r.width,r.top,b.width].join(":");
  if(key!==lastGeometry){lastGeometry=key;
   set(searchWrap,"--studio-template-search-width",Math.max(0,r.left-18)+"px");
   set(searchWrap,"--studio-template-dock-search-limit",g.width+"px");
   set(bar,"--studio-template-dock-left",g.left-b.left+"px");
   set(bar,"--studio-template-dock-right",g.rightInset+"px");
   set(bar,"--studio-template-dock-y",r.top-b.top+"px");
  }
  const original=document.getElementById("studio-custom-github")||bar.querySelector(".public-github");
  if(original&&!dockGit.firstElementChild){dockGit.href=original.href;dockGit.append(original.querySelector("svg").cloneNode(true));}
 }
 function syncDock(){
  if(disposed)return;
  measure();
  const origin=root.getBoundingClientRect(),t=title.getBoundingClientRect();
  const top=outlet.getBoundingClientRect().top+t.top-origin.top-outlet.scrollTop;
  const h=heroBack.offsetHeight||36;
  const restingBottom=outlet.getBoundingClientRect().top+head.offsetLeft+h;
  // All three controls share the same half-button-height handoff threshold.
  const next=top<=restingBottom+h/2;
  if(next===docked&&bar.hasAttribute("data-studio-template-docked")===next)return;
  docked=next;
  bar.toggleAttribute("data-studio-template-docked",next);
  document.body.toggleAttribute("data-studio-template-docked",next);
  marker.dataset.glassSilhouetteOpacity=next?"0":originalOpacity;
  const inactive=next?heroBack:dockBack,active=next?dockBack:heroBack;
  const focused=document.activeElement===inactive;
  inactive.tabIndex=-1;inactive.inert=true;inactive.setAttribute("aria-hidden","true");
  active.tabIndex=0;active.inert=document.body.dataset.studioNavPhase!=="closed";active.removeAttribute("aria-hidden");
  dockGit.tabIndex=next?0:-1;dockGit.inert=!next;
  if(focused&&!active.inert)active.focus({preventScroll:true});
  clearTimeout(chromeTimer);wake();chromeTimer=setTimeout(wake,200);
 }
 dockBack.addEventListener("click",()=>window.dispatchEvent(new CustomEvent("dofinances:studio-detail-back",{detail:{button:dockBack}})),{signal});
 dockBack.tabIndex=-1;dockBack.inert=true;dockBack.setAttribute("aria-hidden","true");dockGit.tabIndex=-1;dockGit.inert=true;
 outlet.addEventListener("scroll",syncDock,{passive:true,signal});outlet.addEventListener("project-scroll-presented",syncDock,{signal});
 window.addEventListener("resize",syncDock,{passive:true,signal});
 document.fonts?.ready.then(()=>{if(!disposed)syncDock();});
 const resize=new ResizeObserver(()=>{syncDock();wake();});resize.observe(bar);resize.observe(searchWrap);resize.observe(title);resize.observe(bar.querySelector(".global-menu-actions"));measure();syncDock();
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
 return {dispose(){if(disposed)return;disposed=true;clearTimeout(settleTimer);clearTimeout(chromeTimer);resize.disconnect();controlResize.disconnect();abort.abort();delete bar.dataset.studioTemplateDocked;delete document.body.dataset.studioTemplateDocked;marker.dataset.glassSilhouetteOpacity=originalOpacity;heroBack.inert=false;heroBack.tabIndex=0;heroBack.removeAttribute("aria-hidden");dockBack.remove();dockGit.remove();dockLogo.remove();for(const key of ["left","right","y"])bar.style.removeProperty("--studio-template-dock-"+key);search.dispose();if(searchWrap.isConnected)searchWrap.replaceWith(original);wake();}};
}
