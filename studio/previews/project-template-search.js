// Route-local adapter around the original public Projects search control.
// Search the actual mounted content, retaining the original section rail
// and history semantics. No hidden/collapsed sections or DOM rewrites.
import {createProjectSearchControl} from "./public-projects-controls.js";
export function templateSearchMatches(entries,query){
 const terms=String(query).trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
 return terms.length?entries.filter(({label,text})=>terms.every(t=>(label+" "+text).toLocaleLowerCase().includes(t))):[];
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
 function measure(){const r=searchWrap.getBoundingClientRect();searchWrap.style.setProperty("--studio-template-search-width",Math.max(0,r.left-18)+"px");}
 const resize=new ResizeObserver(()=>{measure();wake();});resize.observe(bar);measure();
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
 return {dispose(){if(disposed)return;disposed=true;clearTimeout(settleTimer);resize.disconnect();controlResize.disconnect();abort.abort();search.dispose();if(searchWrap.isConnected)searchWrap.replaceWith(original);wake();}};
}
