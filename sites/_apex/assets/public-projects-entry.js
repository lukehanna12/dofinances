import {registerGlassSilhouette} from "./home-dashboard/dashboard-glass-silhouette.js";
import {registerGlassText} from "./home-dashboard/dashboard-glass-text.js";
/* Public /projects route: owns card markup, artwork reveal, staggered entry
 * and exact reversed exit. The persistent '/' shell alone owns wallpaper,
 * WebGPU material/canvas, doof, the mosaic and bottom-button dissolution.
 * Cards expand locally; the expanded See project link opens a public detail view.
 */
import {PROJECT_SHOWCASE,PROJECT_DETAIL_PALETTES,projectDetailBadges,PROJECT_DESCRIPTIONS,PROJECT_DESCRIPTION_FOOTNOTES,PROJECT_CARD_IMAGES,publicProjectIconSource,
  projectShowcaseStatus,sortProjectShowcase,publicProjectImage,publicProjectArtworkSource,publicProjectHref,projectFromPublicLocation} from "./public-projects-catalog.js";
import {projectTitleLines,projectDetailTitleLines,mountProjectTitleSizing,mountProjectDetailGeometry} from "./public-projects-title.js";
import {mountProjectControls} from "./public-projects-controls.js";
import {mountProjectExpansion} from "./public-projects-expand.js";
import {mountProjectDetailSections} from "./public-project-detail-nav.js";
import {mountProjectArtworkReveal} from "./project-artwork-reveal.js";
import {DISMISS_MS} from "./home-dashboard/dashboard-public-dismiss.js";
const reduced=matchMedia("(prefers-reduced-motion: reduce)");
// One staggered arrival timeline: back chip at 0ms, both heading and three
// toolbar chips at 165ms, first card at 330ms, then the original 65ms
// per-card cascade. The exact WebGPU pane material is unchanged.
const PROJECT_ENTER_DURATION_MS=500;
const PROJECT_ENTER_HEADING_DELAY_MS=165;
const PROJECT_ENTER_FIRST_CARD_DELAY_MS=330;
const PROJECT_ENTER_STAGGER_MS=65;
const PROJECT_ENTER_TAIL_MS=60;
// Keep in sync with the route-owned CSS reverse stagger and final header exit.
const PROJECT_EXIT_DURATION_MS=420;
const PROJECT_EXIT_STAGGER_MS=45;
const PROJECT_EXIT_TAIL_MS=60;
// The homepage's single 440ms tile dissipation begins after the reversed
// 16-card stagger reaches the first card; preserve its exact optical effect.
const PROJECT_HEADER_DISMISS_DELAY_MS=15*PROJECT_EXIT_STAGGER_MS;
const el=(tag,className,text)=>{
  const node=document.createElement(tag);
  if(className)node.className=className;
  if(text!==undefined)node.textContent=text;
  return node;
};
const mobileArtwork=matchMedia("(any-pointer:coarse)");
const preparedArtwork=new Map();
// Start the first visible row and the next row during route dismissal.
// Reuse the same image elements, so even a cold mobile network requests
// each source only once. Desktop hover-only artwork remains unchanged.
export function prepareMobileProjectArtwork(){
  if(!mobileArtwork.matches)return;
  const projects=sortProjectShowcase(PROJECT_SHOWCASE);
  const selected=projectFromPublicLocation(location.pathname,location.hash);
  const targets=selected?[selected]:projects.slice(0,4);
  targets.forEach((project,index)=>{
    const src=publicProjectArtworkSource(project,projects.indexOf(project));
    if(preparedArtwork.has(src))return;
    const image=new Image();
    image.loading="eager";image.decoding="async";
    image.fetchPriority=index<2?"auto":"low";
    image.src=src;preparedArtwork.set(src,image);
  });
}
function makeCard(project,index,{detail=false}={}){
  const status=projectShowcaseStatus(project);
  const active=Boolean(project.repository||project.docs===true);
  const badgeClass=status==="Review"?"project-showcase-badge--review":
    status==="In Progress"?"project-showcase-badge--progress":
    status==="Ready"?"project-showcase-badge--ready":"project-showcase-badge--soon";
  // Separate interactive siblings: a native expansion button and a real
  // navigation link. Never nest a link inside a native button.
  const card=el("article","project-showcase-card "+(active?"is-active":"is-coming-soon"));
  let trigger=null;
  if(!detail){
    trigger=el("button","project-showcase-trigger");
    trigger.type="button";
    trigger.setAttribute("aria-label","Expand "+project.name+" - "+status);
    trigger.setAttribute("aria-expanded","false");
    card.tabIndex=-1;
  }
  card.dataset.publicProjectGlass="card";
  card.dataset.projectSlug=project.slug;
  card.setAttribute("aria-label",project.name+" - "+status);
  card.style.setProperty("--project-index",String(index));
  card.style.setProperty("--project-reverse-index",String(Math.min(PROJECT_SHOWCASE.length-1-index,15)));
  // The same artwork and project catalog serve both public presentations.
  const src=publicProjectArtworkSource(project,index);
  const prepared=preparedArtwork.get(src);
  if(prepared)preparedArtwork.delete(src);
  const photo=prepared||el("img","project-showcase-photo");
  photo.className="project-showcase-photo";
  photo.alt="";photo.loading=prepared?"eager":"lazy";photo.decoding="async";
  const preferred=PROJECT_CARD_IMAGES[project.slug];
  photo.addEventListener("error",()=>{
    if(preferred&&photo.getAttribute("src")===src){
      photo.src=publicProjectImage({...project,slug:"__fallback__"},index);
    }
  },{once:true});
  mountProjectArtworkReveal(photo,card);
  const reveal=()=>{if(!photo.hasAttribute("src"))photo.src=src;};
  const warm=()=>{photo.loading="eager";reveal();};
  card.addEventListener("public-projects:warm-artwork",warm,{once:true});
  for(const name of ["pointerenter","focusin","pointerdown","click"])
    card.addEventListener(name,warm,{once:true});
  if(mobileArtwork.matches&&index<4)warm();
  const artwork=el("span","project-showcase-artwork");
  artwork.setAttribute("aria-hidden","true");
  artwork.append(photo);
  const regularBoundary=el("span","project-showcase-regular-boundary");
  regularBoundary.setAttribute("aria-hidden","true");
  const content=el("span","project-showcase-content");
  // Ordinary card text, badges and actions are native DOM foreground.
  const upper=el("span","project-showcase-upper");
  const top=el("span","project-showcase-top");
  const iconSource=publicProjectIconSource(project.slug);
  const marker=el("span","project-showcase-number"+(iconSource?" project-showcase-number--icon":""),iconSource?undefined:String(index+1));
  marker.setAttribute("aria-hidden","true");
  if(iconSource){
    const icon=el("img","project-showcase-lucide");
    icon.src=iconSource;
    icon.alt="";icon.width=46;icon.height=46;icon.decoding="async";
    registerGlassSilhouette(icon);
    marker.append(icon);
  }
  const badge=el("span","project-showcase-badge "+badgeClass);
  badge.append(el("span","project-showcase-badge-label",status));
  top.append(marker,badge);
  const title=el(detail?"h1":"span","project-showcase-title");
  const lines=detail?projectDetailTitleLines(project.name,project.slug):projectTitleLines(project.name);
  card.style.setProperty("--project-title-lines",String(lines.length));
  // Preserve original accessible text; all lines inherit one font size.
  lines.forEach((line,i)=>{
    if(i)title.append(document.createTextNode(" "));
    title.append(el("span","project-showcase-title-line",line));
  });
  title.style.setProperty("--project-title-max-size",120/lines.length/1.04+"px");
  const action=el("a","project-showcase-action","See project");
  action.href=publicProjectHref(project);
  action.tabIndex=-1;
  {
    const arrow=document.createElementNS("http://www.w3.org/2000/svg","svg");
    for(const [key,value] of Object.entries({
      viewBox:"0 0 24 24",width:"16",height:"16",fill:"none",
      stroke:"currentColor","stroke-width":"1.8","stroke-linecap":"round",
      "stroke-linejoin":"round","aria-hidden":"true"
    }))arrow.setAttribute(key,value);
    const path=document.createElementNS("http://www.w3.org/2000/svg","path");
    path.setAttribute("d","M5 12h14m-6-6 6 6-6 6");
    arrow.append(path);action.append(arrow);
  }
  upper.append(top,title);
  const description=el("span","project-showcase-description",PROJECT_DESCRIPTIONS[project.slug]);
  description.id="project-description-"+project.slug;
  description.setAttribute("role","paragraph");
  const footnote=PROJECT_DESCRIPTION_FOOTNOTES[project.slug];
  if(footnote)description.append(el("span","project-showcase-description-footnote",footnote));
  description.setAttribute("aria-hidden","true");
  const details=el("span","project-showcase-expanded-detail");
  details.append(description);
  if(!detail)details.append(action);
  content.append(upper,details);
  card.append(artwork,regularBoundary);
  if(trigger)card.append(trigger);
  card.append(content);
  if(detail){photo.loading="eager";reveal();}
  return card;
}
function mountProjectGallery(host,{onBack,onExitComplete,onProject}){
  const projects=sortProjectShowcase(PROJECT_SHOWCASE);
  const root=el("section","public-projects-root");
  root.setAttribute("aria-label","Projects");
  root.style.setProperty("--project-heading-enter-delay",PROJECT_ENTER_HEADING_DELAY_MS+"ms");
  root.style.setProperty("--project-first-card-enter-delay",PROJECT_ENTER_FIRST_CARD_DELAY_MS+"ms");
  const head=el("header","public-projects-header");
  const back=el("button","public-projects-back");
  back.type="button";
  back.dataset.publicProjectGlass="back";
  back.setAttribute("aria-label","Back to homepage");
  back.title="Back to homepage";
  back.innerHTML='<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg>';
  const title=el("h1","public-projects-title","Projects");
  // The DOM heading remains semantic and supplies its computed font shape.
  // The shared WebGPU shader refracts through the GLYPHS, not a text box.
  title.dataset.publicProjectGlass="title";
  registerGlassText(title);
  const headingRow=el("div","public-projects-heading-row");
  headingRow.append(title);
  head.append(back,headingRow);
  const grid=el("div","project-showcase-grid");
  grid.setAttribute("aria-label","Project cards");
  projects.forEach((project,index)=>{
    const card=makeCard(project,index);
    const action=card.querySelector(".project-showcase-action");
    action.addEventListener("click",event=>{
      event.stopPropagation();
      if(event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
      event.preventDefault();
      if(card.classList.contains("is-expanded")&&!root.classList.contains("is-project-reflowing")&&!root.classList.contains("is-exiting"))
        onProject(project);
    });
    grid.append(card);
  });
  root.append(head,grid);
  host.replaceChildren(root);
  mountProjectTitleSizing(root);
  // Warm nearby artwork without changing the authored reveal. No polling.
  const artworkObserver=typeof IntersectionObserver==="function"?
    new IntersectionObserver(entries=>{
      for(const entry of entries)if(entry.isIntersecting){
        entry.target.dispatchEvent(new Event("public-projects:warm-artwork"));
        artworkObserver.unobserve(entry.target);
      }
    },{rootMargin:"180px 0px"}):null;
  if(artworkObserver)for(const card of grid.children)artworkObserver.observe(card);
  // Route-owned changes extend the live WebGPU submission window. The shared
  // renderer reads each pane's actual DOM rect, never a CSS glass substitute.
  let exiting=false,closed=false,timer=null,headerTimer=null,introFinished=false;
  let controlsAnimating=false,controlTimer=null;
  const settle=()=>{
    if(introFinished&&!controlsAnimating&&!exiting&&!closed)
      root.classList.add("is-settled");
  };
  const animateGlass=durationMs=>{
    if(closed||exiting)return;
    controlsAnimating=true;
    root.classList.remove("is-settled");
    if(controlTimer!==null)clearTimeout(controlTimer);
    controlTimer=setTimeout(()=>{
      controlTimer=null;controlsAnimating=false;settle();
    },reduced.matches?0:durationMs+50);
  };
  const introTimer=setTimeout(()=>{
    introFinished=true;settle();
  },reduced.matches?0:PROJECT_ENTER_FIRST_CARD_DELAY_MS+
    PROJECT_ENTER_DURATION_MS+15*PROJECT_ENTER_STAGGER_MS+PROJECT_ENTER_TAIL_MS);
  const controls=mountProjectControls({root,headingRow,grid,projects,animateGlass});
  const expansion=mountProjectExpansion({root,grid,animateGlass});
  back.addEventListener("click",event=>{
    if(closed||exiting)return;
    if(event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
    onBack();
  });
  return {
    exit(){
      if(closed||exiting)return;
      exiting=true;expansion.prepareExit();
      controls.closeForExit();root.classList.add("is-exiting");
      // In the same time window previously occupied by the header's plain
      // fade, use the HOME SQUARES' single DISMISS_MS optical decoherence.
      // The renderer consumes this timestamp as tile.motion.w; its shader
      // and icon progress helpers are not duplicated by Projects CSS.
      headerTimer=setTimeout(()=>{
        headerTimer=null;
        if(closed)return;
        root.dataset.projectHeaderDismissAt=String(performance.now());
        root.classList.add("is-dissolving-header");
      },reduced.matches?0:PROJECT_HEADER_DISMISS_DELAY_MS);
      // Reverse the same 24px staggered entry geometry, with shorter
      // per-card timing and closer spacing. The shell restores only after
      // the route-owned reverse completes.
      timer=setTimeout(()=>{timer=null;if(!closed)onExitComplete();},
        reduced.matches?0:Math.max(
          PROJECT_EXIT_DURATION_MS+Math.min(projects.length-1,15)*PROJECT_EXIT_STAGGER_MS,
          PROJECT_HEADER_DISMISS_DELAY_MS+DISMISS_MS
        )+PROJECT_EXIT_TAIL_MS);
    },
    unmount(){
      if(closed)return;closed=true;
      if(timer!==null)clearTimeout(timer);
      if(headerTimer!==null)clearTimeout(headerTimer);
      if(controlTimer!==null)clearTimeout(controlTimer);
      clearTimeout(introTimer);
      artworkObserver?.disconnect();
      expansion.unmount();
      controls.unmount();
      root.remove();
    }
  };
}

/* One persistent /projects route, with a gallery and path-addressable details.
 * Internal catalog slugs never change, so artwork and optical
 * vectors continue to use their original single source of truth. */
function mountProjectDetail(host,project,{onBack,onExitComplete,backToHome=false}){
  const root=el("section","public-projects-root public-project-detail has-project-expansion");
  root.setAttribute("aria-label",project.name);
  root.dataset.projectDetail=project.slug;
  const palette=PROJECT_DETAIL_PALETTES[project.slug];
  const scroll=host.closest("#public-route-content");
  root.style.setProperty("--project-bg",palette.bg);
  root.style.setProperty("--project-text-col",palette.text);
  scroll?.style.setProperty("--project-bg",palette.bg);
  const head=el("header","public-projects-header");
  const back=el("button","public-projects-back");
  back.type="button";
  back.dataset.publicProjectGlass="back";
  back.dataset.projectDetailBack="";
  back.dataset.glassBackdropLayer="1";
  back.setAttribute("aria-label",backToHome?"Back to homepage":"Back to Projects");
  back.title=back.getAttribute("aria-label");
  back.innerHTML='<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg>';
  head.append(back);
  const index=sortProjectShowcase(PROJECT_SHOWCASE).indexOf(project);
  const hero=makeCard(project,index,{detail:true});
  hero.classList.add("is-expanded","project-detail-hero");
  hero.dataset.projectDetailHero="";
  hero.dataset.projectBg=palette.bg;
  // Keep the original registered silhouette in the hero pane. The heading
  // reserves its width and detail geometry controls its vertical position.
  const title=hero.querySelector(".project-showcase-title");
  const marker=hero.querySelector(".project-showcase-number");
  const heading=el("div","project-detail-heading");
  title.before(heading);
  heading.append(title,marker);
  registerGlassText(title);
  title.dataset.projectDetailClock="";
  const metadata=el("div","project-detail-badges");
  metadata.setAttribute("role","group");
  metadata.setAttribute("aria-label","Project types, source size and requirements");
  for(const {label,tone,title:tooltip} of projectDetailBadges(project.slug)){
    const badge=el("span","project-showcase-badge project-detail-badge project-detail-badge--"+tone);
    badge.title=tooltip;
    badge.append(el("span","project-showcase-badge-label",label));
    metadata.append(badge);
  }
  heading.after(metadata);
  const originalDetails=hero.querySelector(".project-showcase-expanded-detail");
  const description=originalDetails.querySelector(".project-showcase-description");
  description.removeAttribute("aria-hidden");
  const details=el("div","project-showcase-expanded-detail project-detail-body");
  originalDetails.remove();
  root.append(head,hero,details);
  host.replaceChildren(root);
  mountProjectTitleSizing(root);
  const unmountGeometry=mountProjectDetailGeometry(hero);
  // The detail view starts immediately below global navigation.
  const abort=new AbortController();
  // The photograph is anchored to the route viewport, independently of
  // the scrolling hero. The GPU-synchronized presentation overrides this
  // native-scroll offset with its committed foreground offset in CSS.
  const syncArtworkScroll=()=>{
    const y=Math.max(0,scroll?.scrollTop||0)+"px";
    if(root.style.getPropertyValue("--project-artwork-scroll")!==y)root.style.setProperty("--project-artwork-scroll",y);
  };
  scroll?.addEventListener("scroll",syncArtworkScroll,{passive:true,signal:abort.signal});
  syncArtworkScroll();
  const unmountSections=mountProjectDetailSections({root,details,description,scroll,signal:abort.signal});
  unmountSections.syncHash();
  let closed=false,exiting=false,timer=null;
  const settle=setTimeout(()=>root.classList.add("is-settled"),reduced.matches?0:680);
  back.addEventListener("click",event=>{
    if(!closed&&!exiting&&event.button===0&&!event.metaKey&&!event.ctrlKey&&!event.shiftKey&&!event.altKey)onBack();
  },{signal:abort.signal});
  return {
    syncSection(){unmountSections.syncHash();},
    exit(){
      if(closed||exiting)return;
      exiting=true;root.classList.add("is-exiting","is-dissolving-header");
      root.dataset.projectHeaderDismissAt=String(performance.now());
      timer=setTimeout(onExitComplete,reduced.matches?0:DISMISS_MS+60);
    },
    unmount(){
      if(closed)return;closed=true;abort.abort();clearTimeout(settle);clearTimeout(timer);
      unmountSections();
      unmountGeometry();
      scroll?.style.removeProperty("--project-bg");
      root.remove();
    }
  };
}
export function mountProjects(host,{onBack,onExitComplete}){
  let mounted=null,selected=undefined,closed=false,exiting=false;
  const scroll=host.closest("#public-route-content");
  const syncLocation=()=>{
    if(closed||exiting)return;
    const project=projectFromPublicLocation(location.pathname,location.hash);
    if(project&&location.pathname!==publicProjectHref(project)){
      const legacy=location.pathname.replace(/\/+$/,"")==="/projects";
      history.replaceState(history.state,"",publicProjectHref(project)+location.search+(legacy?"":location.hash));
    }
    if(mounted&&selected===project){mounted.syncSection?.();return;}
    mounted?.unmount();
    selected=project;
    if(scroll)scroll.scrollTop=0;
    const backToHome=Boolean(history.state?.dofinancesProjectFromHome);
    const showGallery=()=>{
      if(backToHome){onBack();return;}
      if(history.state?.dofinancesProjectDetail){history.back();return;}
      history.replaceState(history.state,"","/projects"+location.search);
      syncLocation();
    };
    mounted=project?mountProjectDetail(host,project,{onBack:showGallery,onExitComplete,backToHome}):
      mountProjectGallery(host,{onBack,onExitComplete,onProject:next=>{
        history.pushState({...history.state,dofinancesProjectDetail:true},"",publicProjectHref(next));
        syncLocation();
      }});
    document.title=(project?project.name+" | Projects":"Projects")+" | DoFinances";
  };
  syncLocation();
  return {syncLocation,exit(){exiting=true;mounted?.exit();},
    unmount(){closed=true;mounted?.unmount();mounted=null;}};
}
