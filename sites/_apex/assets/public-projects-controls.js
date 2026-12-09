/* Route-owned public Projects controls.
 * The shell remains owner of the GPU canvas/material and homepage transitions.
 * These controls own only DOM geometry, interaction, accessibility and
 * search/filter state. All [data-public-project-glass] surfaces are drawn
 * by the existing homepage glassPipeline, never a CSS glass imitation.
 */
import {registerGlassDropdown} from "./home-dashboard/dashboard-glass-dropdown.js";
export const PROJECT_FILTER_CATEGORIES=Object.freeze([
  "Applications","Extensions","Plugins","Add-ons","CLIs","MCPs","Libraries","Packages"
]);
// Explicit editorial memberships keyed by stable project slug. A project's
// descriptive kind is independent of its potentially multiple filter categories.
export const PROJECT_CATEGORIES_BY_SLUG=Object.freeze({
  "colosseum":Object.freeze(["Applications","Plugins","CLIs"]),
  "lightworks":Object.freeze(["Applications","CLIs"]),
  "app-caviar":Object.freeze(["Applications"]),
  "bootscript":Object.freeze(["Extensions"]),
  "github-readme-chrome-extension":Object.freeze(["Extensions"]),
  "chatgpt-chat-save-chrome-extension":Object.freeze(["Extensions"]),
  "protocol-monitor-pruner":Object.freeze(["Extensions","CLIs"]),
  "latexcel":Object.freeze(["Add-ons"]),
  "unicode-plus":Object.freeze(["CLIs"]),
  "apple-hig-reader":Object.freeze(["MCPs"]),
  "terminal-scalars":Object.freeze(["MCPs","Libraries"]),
  "ozoning-board":Object.freeze(["MCPs"]),
  "3d-liquid-glass-26-swift-package":Object.freeze(["Packages"]),
  "thin-airbrush":Object.freeze(["MCPs"]),
  "liquid-plexiglass-26":Object.freeze(["Libraries"])
});
export function projectMatchesFilters(project,query="",selectedCategories=new Set()){
  const selected=selectedCategories instanceof Set?
    selectedCategories:new Set(selectedCategories);
  const categories=PROJECT_CATEGORIES_BY_SLUG[project.slug];
  if(!categories||selected.size>0&&!categories.some(category=>selected.has(category)))return false;
  const term=String(query).trim().toLocaleLowerCase();
  if(!term)return true;
  return [project.name,project.kind,project.repository,project.slug]
    .some(value=>String(value||"").toLocaleLowerCase().includes(term));
}
const svg=(body,extra="")=>
  '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" '+extra+'>'+body+'</svg>';
// Two persistent strokes. Matching cubic/line commands let CSS interpolate
// the ring into a diagonal and the handle into its crossing diagonal.
const SEARCH_MORPH_ICON=svg(
  '<path class="public-projects-search-morph-ring" d="M4.4 10.8 C4.4 7.2654 7.2654 4.4 10.8 4.4 C14.3346 4.4 17.2 7.2654 17.2 10.8 C17.2 14.3346 14.3346 17.2 10.8 17.2 C7.2654 17.2 4.4 14.3346 4.4 10.8"/>'+
  '<path class="public-projects-search-morph-handle" d="M16 16 L20.5 20.5"/>',
  'class="public-projects-search-morph"');
// The filter icon is a three-stroke, narrowing-line filter glyph. The SAME
// physical strokes rotate/translate into an upward chevron and return on
// collapse; there are no overlapping SVGs or cross-faded glyph replacements.
// The ordinary interactive morph remains unchanged. On touch route exit,
 // replace its independently composited strokes with one neutral path.
const FILTER_EXIT_ICON='<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" data-filter-exit-glyph><path d="M5 7.5h14 M7 12h10 M9.5 16.5h5" stroke-opacity="1"/></svg>';
const FILTER_MORPH_ICON=svg(
  '<path class="public-projects-filter-morph-left" d="M5 7.5h14"/>'+
  '<path class="public-projects-filter-morph-right" d="M7 12h10"/>'+
  '<path class="public-projects-filter-morph-tail" d="M9.5 16.5h5"/>',
  'class="public-projects-icon-morph"');
const CHECK_ICON=svg('<path d="m5 12 4 4L19 6"/>');
const GITHUB_ICON='<svg viewBox="0 0 24 24" width="21" height="21" fill="currentColor" aria-hidden="true"><path d="M12 .75a11.25 11.25 0 0 0-3.557 21.925c.563.104.769-.244.769-.542 0-.268-.01-.976-.015-1.915-3.127.679-3.787-1.507-3.787-1.507-.511-1.298-1.248-1.645-1.248-1.645-1.021-.697.077-.683.077-.683 1.129.079 1.723 1.16 1.723 1.16 1.003 1.721 2.63 1.224 3.27.936.101-.727.392-1.224.714-1.506-2.496-.284-5.12-1.248-5.12-5.558 0-1.228.438-2.231 1.158-3.018-.117-.285-.502-1.428.11-2.977 0 0 .943-.302 3.094 1.153A10.775 10.775 0 0 1 12 6.43c.956.004 1.918.129 2.817.379 2.149-1.455 3.09-1.153 3.09-1.153.613 1.549.227 2.692.112 2.977.722.787 1.156 1.79 1.156 3.018 0 4.32-2.628 5.271-5.132 5.549.403.349.763 1.038.763 2.093 0 1.511-.014 2.731-.014 3.102 0 .301.204.652.774.54A11.253 11.253 0 0 0 12 .75z"/></svg>';
const SEARCH_EXPAND_MS=320;
const FILTER_DROP_MS=270;
const el=(tag,className)=>{
  const node=document.createElement(tag);
  node.className=className;
  return node;
};
const namedButton=(className,label,role)=>{
  const node=el("button",className);
  node.type="button";
  node.setAttribute("aria-label",label);
  node.dataset.publicProjectGlass=role;
  return node;
};
// Shared by the public project catalog and the Studio detail header.
// Only query handling, labels, and host paint ownership differ.
export function createProjectSearchControl({label="Search projects",cancelLabel="Cancel project search",fieldId="public-projects-search-field",animateGlass=()=>{},beforeExpand=()=>{},onQuery=()=>{},glass=true}={}){
  const searchWrap=el("div","public-projects-search-wrap");
  const searchButton=namedButton("public-projects-tool-button public-projects-search-button",
    label,"search");
  searchButton.innerHTML=SEARCH_MORPH_ICON;
  searchButton.setAttribute("aria-expanded","false");

  const searchField=el("div","public-projects-search-field");
  searchField.dataset.publicProjectGlass="search-field";
  const input=el("input","public-projects-search-input");
  input.type="search";input.placeholder=label;
  input.setAttribute("aria-label",label);
  input.setAttribute("autocomplete","off");
  input.setAttribute("spellcheck","false");
  input.disabled=true;
  searchField.append(input);

  searchField.id=fieldId;
  searchButton.setAttribute("aria-controls",searchField.id);
  // The original button owns both its native SVG and its shared glass pane.
  // Never introduce a second face or swap the button during the transition.
  searchWrap.append(searchField,searchButton);


  if(!glass){delete searchButton.dataset.publicProjectGlass;delete searchField.dataset.publicProjectGlass;}
  let searchState="closed",disposed=false,searchTimer=null;
  const abort=new AbortController();
  const reducedMotion=()=>matchMedia("(prefers-reduced-motion: reduce)").matches;
  const focusInput=()=>{
    if(disposed||searchState!=="opening")return;
    searchState="open";
    searchWrap.classList.add("is-ready");
    // Only the settled state is deferred; geometry, morph, and focus
    // start together at the actual expansion event.
    animateGlass(30);
  };
  function expandSearch(){
    if(disposed||searchState==="opening"||searchState==="open")return;
    beforeExpand();
    clearTimeout(searchTimer);
    searchState="opening";
    input.disabled=false;
    searchButton.setAttribute("aria-expanded","true");
    searchButton.setAttribute("aria-label",cancelLabel);
    searchButton.classList.add("public-projects-search-cancel");
    searchWrap.classList.add("is-expanded");
    input.focus({preventScroll:true});
    animateGlass(SEARCH_EXPAND_MS+90);
    searchTimer=setTimeout(focusInput,reducedMotion()?0:SEARCH_EXPAND_MS);
  }
  function collapseSearch({restoreFocus=true}={}){
    if(disposed||searchState==="closed"||searchState==="closing")return;
    clearTimeout(searchTimer);
    searchState="closing";
    input.blur();input.disabled=true;input.value="";
    onQuery("");
    searchWrap.classList.remove("is-ready","is-expanded");
    searchButton.setAttribute("aria-expanded","false");
    searchButton.setAttribute("aria-label",label);
    searchButton.classList.remove("public-projects-search-cancel");
    if(restoreFocus)searchButton.focus({preventScroll:true});
    animateGlass(SEARCH_EXPAND_MS+70);
    searchTimer=setTimeout(()=>{
      if(disposed)return;
      searchState="closed";
    },reducedMotion()?0:SEARCH_EXPAND_MS);
  }

  searchButton.addEventListener("click",()=>{if(searchState==="open"||searchState==="opening")collapseSearch();else expandSearch();},{signal:abort.signal});
  input.addEventListener("input",()=>onQuery(input.value),{signal:abort.signal});
  function reset(){
    clearTimeout(searchTimer);searchState="closed";input.blur();input.disabled=true;input.value="";
    searchWrap.classList.remove("is-ready","is-expanded");searchButton.classList.remove("public-projects-search-cancel");
    searchButton.setAttribute("aria-expanded","false");searchButton.setAttribute("aria-label",label);
  }
  return {searchWrap,searchButton,searchField,input,expandSearch,collapseSearch,reset,get state(){return searchState;},dispose(){disposed=true;clearTimeout(searchTimer);abort.abort();}};
}
export function mountProjectControls({root,headingRow,grid,projects,animateGlass}){
  const cards=[...grid.querySelectorAll(".project-showcase-card")];
  if(cards.length!==projects.length)
    throw new Error("Public project catalog and card count must match");
  const toolbar=el("div","public-projects-toolbar");
  toolbar.setAttribute("role","group");
  toolbar.setAttribute("aria-label","Project tools");

  const search=createProjectSearchControl({animateGlass,beforeExpand:()=>{if(filterOpen)closeFilters();},onQuery:value=>{query=value;applyFilters();}});
  const {searchWrap}=search;

  const filterWrap=el("div","public-projects-filter-wrap");
  const filterButton=namedButton("public-projects-tool-button public-projects-filter-button",
    "Filter projects","filter");
  filterButton.innerHTML=FILTER_MORPH_ICON;
  filterButton.setAttribute("aria-haspopup","true");
  filterButton.setAttribute("aria-controls","public-projects-filter-options");
  filterButton.setAttribute("aria-expanded","false");

  const filterPanel=el("div","public-projects-filter-panel");
  filterPanel.dataset.publicProjectGlass="filter-dropdown";
  filterPanel.id="public-projects-filter-options";
  filterPanel.setAttribute("role","group");
  filterPanel.setAttribute("aria-label","Filter projects by type");
  filterPanel.setAttribute("aria-hidden","true");
  filterPanel.inert=true;
  const selected=new Set();
  const options=new Map();
  for(const category of PROJECT_FILTER_CATEGORIES){
    const option=el("button","public-projects-filter-option");
    option.type="button";
    option.setAttribute("aria-pressed","false");
    option.dataset.category=category;
    const label=el("span","public-projects-filter-label");
    label.textContent=category;
    const check=el("span","public-projects-filter-check");
    check.innerHTML=CHECK_ICON;
    check.setAttribute("aria-hidden","true");
    option.append(label,check);
    filterPanel.append(option);
    options.set(category,option);
  }
  const disposeDropdown=registerGlassDropdown(filterPanel,{options:options.values()});
  filterWrap.append(filterButton,filterPanel);

  const github=el("a","public-projects-tool-button public-projects-github-button");
  github.dataset.publicProjectGlass="github";
  github.href="https://github.com/lukehanna12";
  github.target="_blank";github.rel="noopener noreferrer";
  github.setAttribute("aria-label","Open GitHub profile in a new tab");
  github.title="GitHub";
  github.innerHTML=GITHUB_ICON;
  // Keep the GitHub pane in the upper header, with search and filter below.
  // All three glyphs remain native SVG foreground over their WebGPU glass.
  headingRow.parentElement.insertBefore(github,headingRow);
  toolbar.append(searchWrap,filterWrap);
  headingRow.append(toolbar);

  const empty=el("p","public-projects-empty");
  empty.textContent="No projects match your search and filters.";
  empty.setAttribute("role","status");
  empty.setAttribute("aria-live","polite");
  empty.hidden=true;
  grid.after(empty);

  let query="",filterOpen=false,disposed=false;
  const abort=new AbortController();
  function applyFilters(){
    // A filter changes the visible packing; clear any full-row overlay first.
    root.dispatchEvent(new Event("public-projects:before-filter"));
    let count=0,changed=false;
    for(let i=0;i<projects.length;i++){
      const visible=projectMatchesFilters(projects[i],query,selected);
      if(cards[i].hidden===visible){
        cards[i].hidden=!visible;changed=true;
      }
      if(visible)count++;
    }
    empty.hidden=count!==0;
    root.dataset.visibleProjects=String(count);
    // The renderer observes classes, not [hidden]. Wake the same real GPU
    // pane pass as card geometry collapses/reflows, with no glass fallback.
    if(changed)animateGlass(170);
  }
  function openFilters(){
    if(disposed||filterOpen)return;
    filterOpen=true;
    filterWrap.classList.add("is-open");
    filterButton.setAttribute("aria-expanded","true");
    filterButton.setAttribute("aria-label","Collapse project filters");
    filterPanel.setAttribute("aria-hidden","false");
    filterPanel.inert=false;
    animateGlass(FILTER_DROP_MS+70);
  }
  function closeFilters(){
    if(disposed||!filterOpen)return;
    filterOpen=false;
    filterWrap.classList.remove("is-open");
    filterButton.setAttribute("aria-expanded","false");
    filterButton.setAttribute("aria-label","Filter projects");
    filterPanel.setAttribute("aria-hidden","true");
    filterPanel.inert=true;
    animateGlass(FILTER_DROP_MS+70);
  }
  filterButton.addEventListener("click",()=>{
    if(filterOpen)closeFilters();else openFilters();
  },{signal:abort.signal});
  for(const [category,option] of options){
    option.addEventListener("click",()=>{
      if(selected.has(category))selected.delete(category);
      else selected.add(category);
      const active=selected.has(category);
      option.classList.toggle("is-selected",active);
      option.setAttribute("aria-pressed",String(active));
      applyFilters();
    },{signal:abort.signal});
  }
  document.addEventListener("pointerdown",event=>{
    if(filterOpen&&!filterWrap.contains(event.target))closeFilters();
  },{capture:true,signal:abort.signal});
  document.addEventListener("keydown",event=>{
    if(event.key!=="Escape")return;
    if(filterOpen){
      closeFilters();filterButton.focus({preventScroll:true});
      event.preventDefault();
    }else if(search.state!=="closed"){
      search.collapseSearch();event.preventDefault();
    }
  },{signal:abort.signal});
  applyFilters();
  return {
    closeForExit(){
      // Only the Projects route can request exit; the homepage does not own
      // or inspect search/filter state.
      filterWrap.classList.remove("is-open");
      filterOpen=false;
      if(matchMedia("(hover:none) and (pointer:coarse)").matches){
        filterButton.innerHTML=FILTER_EXIT_ICON;
      }
      filterPanel.inert=true;
      search.reset();
    },
    unmount(){
      if(disposed)return;
      disposed=true;
      search.dispose();
      abort.abort();disposeDropdown();
      empty.remove();toolbar.remove();github.remove();
    }
  };
}
