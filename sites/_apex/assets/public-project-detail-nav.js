import {mountOzoningContent} from "./public-projects-ozoning-content.js";
/* Shared public detail section navigation. Path owns the project; hash owns its section. */
export const PROJECT_DETAIL_SECTIONS=Object.freeze(["Overview","Features","How It Works","Getting Started","Performance","Examples"]);
export const sectionSlug=label=>label.toLowerCase().replace(/[^a-z0-9]+/g,"-");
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
      const url=new URL(location.href);url.hash=sectionSlug(label);
      history.replaceState(history.state,"",url);
      if(hashFrame){cancelAnimationFrame(hashFrame);hashFrame=0;}
      goTo(index);
    },{signal});
  });
  // Both a cold section URL and the side rail own exactly the same native
  // smooth-scroll path, including its browser timing and reduced motion.
  let hashFrame=0;
  function goTo(index,behavior=matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"){
      if(!scroll||!root.isConnected)return;
      const section=sections[index];
      // Relative coordinates cancel the renderer's root translation and are
      // stable even if a native scroll occurs before the next GPU frame.
      const target=section.getBoundingClientRect().top-root.getBoundingClientRect().top;
      const offset=stacked()?nav.offsetHeight+16:24;
      scroll.scrollTo({top:Math.max(0,target-offset),behavior});
  }
  details.append(nav,content);
  const syncHash=()=>{
    const index=PROJECT_DETAIL_SECTIONS.findIndex(label=>"#"+sectionSlug(label)===location.hash.toLowerCase());
    if(hashFrame){cancelAnimationFrame(hashFrame);hashFrame=0;}
    if(index>=0&&scroll)hashFrame=requestAnimationFrame(()=>{
      hashFrame=0;if(!signal.aborted)goTo(index);
    });
  };
  if(!scroll)return Object.assign(()=>{},{syncHash});
  let current=0,frame=0;
  function update(){
    frame=0;if(signal.aborted||!root.isConnected)return;
    const synced=scroll.dataset.projectScrollSync==="true";
    const viewport=scroll.getBoundingClientRect();
    const origin=root.getBoundingClientRect();
    const tops=sections.map(section=>section.getBoundingClientRect().top-viewport.top);
    const viewportHeight=scroll.clientHeight;
    const atEnd=origin.bottom<=viewport.bottom+2&&origin.top<viewport.top-2;
    const isStacked=stacked();
    const probe=isStacked?nav.offsetHeight+22:Math.min(160,viewportHeight*.30);
    const {active,progress}=sectionRailState(tops,probe,atEnd);
    if(active!==current){
      buttons[current].removeAttribute("aria-current");
      buttons[active].setAttribute("aria-current","location");current=active;
    }
    nav.style.setProperty("--section-progress",String(progress));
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
  function schedule(){if(!frame)frame=requestAnimationFrame(update);}
  scroll.addEventListener("scroll",schedule,{passive:true,signal});
  // The renderer emits this after setting the matching foreground offset.
  scroll.addEventListener("project-scroll-presented",update,{signal});
  const observer=typeof ResizeObserver==="function"?new ResizeObserver(schedule):null;
  observer?.observe(root);observer?.observe(scroll);
  window.addEventListener("resize",schedule,{passive:true,signal});
  schedule();
  return Object.assign(()=>{observer?.disconnect();if(frame)cancelAnimationFrame(frame);if(hashFrame)cancelAnimationFrame(hashFrame);},{syncHash});
}
