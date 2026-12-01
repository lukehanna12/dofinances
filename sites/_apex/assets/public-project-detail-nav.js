/* Shared public detail section navigation. The URL hash belongs to the project
 * slug, so real buttons navigate within the existing scrollport without
 * replacing the gallery's history state. */
export const PROJECT_DETAIL_SECTIONS=Object.freeze(["Summary","How it Works","Download"]);
const placeholder="Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat.";
const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
export function sectionRailState(tops,probe,atEnd=false){
  if(!tops.length)return {active:0,progress:0};
  const last=tops.length-1;
  let active=0;
  while(active<last&&tops[active+1]<=probe)active++;
  if(atEnd)active=last;
  const fraction=active===last?0:clamp((probe-tops[active])/Math.max(1,tops[active+1]-tops[active]),0,1);
  return {active,progress:last?(active+fraction)/last:0};
}
const el=(tag,cls,text)=>{
  const n=document.createElement(tag);n.className=cls;
  if(text!==undefined)n.textContent=text;
  return n;
};
export function mountProjectDetailSections({root,details,description,scroll,signal}){
  const nav=el("nav","project-detail-nav");
  nav.setAttribute("aria-label","Project sections");
  for(const cls of ["project-detail-nav-track","project-detail-nav-fill"]){
    const line=el("span",cls);line.setAttribute("aria-hidden","true");nav.append(line);
  }
  const content=el("div","project-detail-sections");
  const sections=[],buttons=[];
  PROJECT_DETAIL_SECTIONS.forEach((label,index)=>{
    const id="project-section-"+root.dataset.projectDetail+"-"+index;
    const section=el("section","project-detail-section");
    section.id=id;section.setAttribute("aria-labelledby",id+"-title");
    const heading=el("h2","project-detail-section-title",label);
    heading.id=id+"-title";section.append(heading);
    if(index===0)section.append(description);
    else section.append(el("p","project-showcase-description project-detail-placeholder",placeholder));
    content.append(section);sections.push(section);
    const button=el("button","project-detail-nav-button");button.type="button";
    button.setAttribute("aria-controls",id);
    const marker=el("span","project-detail-nav-marker");marker.setAttribute("aria-hidden","true");
    button.append(marker,el("span","project-detail-nav-label",label));
    if(index===0)button.setAttribute("aria-current","location");
    nav.append(button);buttons.push(button);
    button.addEventListener("click",()=>{
      if(!scroll||!root.isConnected)return;
      // Relative coordinates cancel the renderer's root translation and are
      // stable even if a native scroll occurs before the next GPU frame.
      const target=section.getBoundingClientRect().top-root.getBoundingClientRect().top;
      scroll.scrollTo({top:Math.max(0,target-24),behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});
    },{signal});
  });
  details.append(nav,content);
  if(!scroll)return ()=>{};
  let current=0,frame=0;
  function update(){
    frame=0;if(signal.aborted||!root.isConnected)return;
    const synced=scroll.dataset.projectScrollSync==="true";
    const viewport=scroll.getBoundingClientRect();
    const origin=root.getBoundingClientRect();
    const tops=sections.map(section=>section.getBoundingClientRect().top-viewport.top);
    const viewportHeight=scroll.clientHeight;
    const atEnd=origin.bottom<=viewport.bottom+2&&origin.top<viewport.top-2;
    const {active,progress}=sectionRailState(tops,Math.min(160,viewportHeight*.30),atEnd);
    if(active!==current){
      buttons[current].removeAttribute("aria-current");
      buttons[active].setAttribute("aria-current","location");current=active;
    }
    nav.style.setProperty("--section-progress",String(progress));
    if(synced){
      const contentRect=content.getBoundingClientRect();
      const shift=clamp(viewport.top+24-contentRect.top,0,Math.max(0,contentRect.height-nav.offsetHeight));
      nav.style.setProperty("--section-nav-shift",shift+"px");
    }else nav.style.removeProperty("--section-nav-shift");
  }
  function schedule(){if(!frame)frame=requestAnimationFrame(update);}
  scroll.addEventListener("scroll",schedule,{passive:true,signal});
  // The renderer emits this after setting the matching foreground offset.
  scroll.addEventListener("project-scroll-presented",update,{signal});
  const observer=typeof ResizeObserver==="function"?new ResizeObserver(schedule):null;
  observer?.observe(root);observer?.observe(scroll);
  window.addEventListener("resize",schedule,{passive:true,signal});
  schedule();
  return ()=>{observer?.disconnect();if(frame)cancelAnimationFrame(frame);};
}
