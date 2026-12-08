/* A route-local palette study using real project colors and native controls.
   The optical hero and scroll navigation remain owned by the shared shell. */
import {PROJECT_DETAIL_PALETTES as P} from "./public-projects-catalog.js";
export const PALETTES=Object.freeze([
 {id:"graphite",name:"Graphite",project:"Liquid Plexiglass 26",...P["liquid-plexiglass-26"],layer:"#282b33",accent:"#a9c6e8"},
 {id:"still-life",name:"Still life",project:"BootScript",...P.bootscript,layer:"#34332e",accent:"#d2c5a5"},
 {id:"aubergine",name:"Aubergine",project:"Ozoning Board",...P["ozoning-board"],layer:"#1b142b",accent:"#c3b1e9"}
]);
const el=(tag,cls="",text)=>{const n=document.createElement(tag);n.className=cls;if(text!==undefined)n.textContent=text;return n};
const linear=v=>{const x=v/255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4};
const luminance=hex=>hex.slice(1).match(/../g).reduce((s,x,i)=>s+linear(parseInt(x,16))*[.2126,.7152,.0722][i],0);
export function themeContrast(a,b){const x=luminance(a),y=luminance(b);return(Math.max(x,y)+.05)/(Math.min(x,y)+.05)}
const prose=text=>el("p","theme-copy",text);
function rows(items){const dl=el("dl","theme-rows");for(const [a,b] of items){const row=el("div");row.append(el("dt","",a),el("dd","",b));dl.append(row)}return dl}
export function enhanceStudioThemes({root,hero,scroll,signal}){
 const reduced=matchMedia("(prefers-reduced-motion: reduce)"),fine=matchMedia("(hover:hover) and (pointer:fine)");
 const section=id=>root.querySelector("#project-section-"+id);
 const fill=(id,...nodes)=>{const target=section(id);target.querySelector(".project-detail-placeholder")?.remove();target.append(...nodes)};
 const overview=section("overview"),description=overview.querySelector(".project-showcase-description");
 const intro=el("div","theme-intro");description.before(intro);intro.append(description,el("p","theme-note","Keep the artwork and type fixed. Compare how three project-inspired palettes change the visual character."));
 const study=el("div","theme-study");overview.append(study);
 const loading=el("p","theme-loading","Preparing artwork and type…");loading.setAttribute("role","status");study.append(loading);
 const work=el("div","theme-workbench"),specimen=el("article","theme-specimen");specimen.setAttribute("aria-label","Live theme specimen");
 const art=el("div","theme-art"),photo=el("img");photo.alt="";photo.decoding="async";
 const fallback=el("p","theme-art-failure","Artwork unavailable");fallback.hidden=true;
 const ready=new Promise(resolve=>{photo.addEventListener("load",resolve,{once:true,signal});photo.addEventListener("error",()=>{photo.hidden=true;fallback.hidden=false;resolve()},{once:true,signal});const source=hero.querySelector(".project-showcase-photo")?.src;if(source)photo.src=source;else{photo.hidden=true;fallback.hidden=false;resolve()}});
 const caption=el("div","theme-glass-caption");caption.append(el("h3","","Material and light"),el("p","","One image, three visual identities."));
 const tracker=el("span","theme-tracker");tracker.setAttribute("aria-hidden","true");art.append(photo,fallback,caption,tracker);
 const sample=el("div","theme-sample-body");sample.append(el("p","","A quiet surface gives text and artwork room to breathe."));
 const surfaces=el("div","theme-surfaces");for(const [kind,label] of [["bg","Canvas"],["layer","Layer"],["accent","Action"]])surfaces.append(el("div","theme-surface theme-surface-"+kind,label));sample.append(surfaces);specimen.append(art,sample);
 const controls=el("section","theme-controls");controls.setAttribute("aria-label","Theme controls");controls.append(el("h3","","Choose a palette"));
 const field=el("fieldset","theme-choices");field.append(el("legend","","Project-inspired colors"));const inputs=[],examples=[];
 for(const t of PALETTES){const label=el("label","theme-choice"),input=el("input");input.type="radio";input.name="studio-theme-palette";input.value=t.id;
 const swatch=el("span","theme-chip");swatch.style.setProperty("--chip",t.bg);swatch.setAttribute("aria-hidden","true");label.append(input,swatch,el("span","",t.name));field.append(label);inputs.push(input)}
 const values=el("dl","theme-values"),readouts={};for(const [key,label] of [["bg","Background"],["text","Text"],["contrast","Text contrast"]]){const row=el("div"),dd=el("dd");row.append(el("dt","",label),dd);values.append(row);
 if(key==="contrast"){dd.dataset.themeContrast="";readouts[key]=dd}else{const code=el("code");dd.append(code);readouts[key]=code}}
 const reset=el("button","theme-reset");reset.type="button";reset.append(el("span","","Restore Graphite"));
 const status=el("p","theme-note");status.setAttribute("role","status");status.setAttribute("aria-live","polite");controls.append(field,values,reset,status);
 work.append(specimen,controls);study.append(work,el("p","theme-note","The specimen compares CSS material and exact text contrast. The hero above retains the original WebGPU glass renderer."));
 const features=el("div","theme-detail-grid");features.append(prose("A palette is a system, not a single background. Each role has a distinct job."),rows([["Canvas","A continuous foundation for artwork and type."],["Layer","A lighter surface separates related content without heavy shadows."],["Action","The accent marks selection or an interactive control."],["Text","Weight and contrast create a clear reading order."]]));fill("features",features);
 const steps=el("ol","theme-steps");for(const [a,b] of [["Select a palette","Choose a project-inspired color family."],["Compare the material","Canvas, layer and action colors update together while the artwork stays fixed."],["Check legibility","Read the contrast ratio calculated from the foreground and background."]]){const li=el("li");li.append(el("strong","",a),document.createTextNode(b));steps.append(li)}
 fill("how-it-works",prose("Change one variable at a time to see what makes the composition work."),steps);
 fill("getting-started",prose("Select a palette in Overview or choose a study in Examples. Changes are local to this specimen."),rows([["Keyboard","Tab to the palette group and use the arrow keys to select."],["Restore","Return to Graphite using the restore button."]]));
 fill("performance",prose("The specimen changes CSS variables and reuses the existing artwork. It does not create a second GPU rendering pipeline."),rows([["Rendering","The shared optical hero and section scroll synchronization remain in place."],["Motion","Optional transforms and opacity transitions respect reduced-motion preferences."],["Contrast","Computed from the exact sRGB foreground and background values."]]));
 const gallery=el("div","theme-examples");gallery.setAttribute("aria-label","Theme examples");gallery.tabIndex=0;
 for(const t of PALETTES){const b=el("button","theme-example");b.type="button";b.dataset.palette=t.id;const strip=el("span","theme-strip");strip.setAttribute("aria-hidden","true");for(const c of [t.bg,t.layer,t.accent]){const sw=el("span");sw.style.background=c;strip.append(sw)}
 const name=el("span");name.append(el("strong","",t.name),el("small","",t.project));b.append(strip,name);gallery.append(b);examples.push(b);b.addEventListener("click",()=>{select(t.id,true);root.querySelector(".project-detail-nav-button")?.click()},{signal})}
 fill("examples",prose("These studies use real project background and foreground pairs. Choose a study to inspect it in the specimen."),gallery);
 let selected=null,animation=null,frame=0,trackFrame=0,x=0,y=0,tx=0,ty=0;
 function select(id,animate=false){
 const t=PALETTES.find(v=>v.id===id);if(!t||selected===id)return;selected=id;root.dataset.themeSelection=id;
 for(const key of ["bg","text","layer","accent"])specimen.style.setProperty("--sample-"+key,t[key]);
 for(const input of inputs)input.checked=input.value===id;for(const b of examples)b.setAttribute("aria-pressed",String(b.dataset.palette===id));
 readouts.bg.textContent=t.bg;readouts.text.textContent=t.text;const ratio=themeContrast(t.bg,t.text);readouts.contrast.textContent=ratio.toFixed(2)+":1";
 status.textContent=t.name+" selected. "+(ratio>=7?"Text contrast exceeds AAA.":ratio>=4.5?"Text contrast meets AA.":"Text contrast is below AA.");reset.disabled=id===PALETTES[0].id;
 if(animate&&!reduced.matches&&sample.animate){animation?.cancel();sample.style.willChange="opacity, transform";animation=sample.animate([{opacity:.68,transform:"translateY(4px)"},{opacity:1,transform:"translateY(0)"}],{duration:180,easing:"cubic-bezier(.23,1,.32,1)"});const active=animation;active.finished.catch(()=>{}).finally(()=>{if(animation===active)sample.style.removeProperty("will-change")})}
 }
 for(const input of inputs)input.addEventListener("change",()=>{if(input.checked)select(input.value,true)},{signal});
 reset.addEventListener("click",()=>{select(PALETTES[0].id,true);inputs[0].focus({preventScroll:true})},{signal});select(PALETTES[0].id);
 const timer=setTimeout(()=>{loading.textContent="Artwork or type is taking longer to load. The controls remain available."},1800);
 Promise.allSettled([ready,document.fonts?.load('500 16px "Studio Space Grotesk"')]).then(()=>{clearTimeout(timer);if(!signal.aborted){loading.dataset.ready="true";loading.setAttribute("aria-hidden","true")}});
 function scrollMotion(){frame=0;if(reduced.matches||!art.isConnected)return;const a=art.getBoundingClientRect(),b=scroll?.getBoundingClientRect();if(!b||a.bottom<b.top||a.top>b.bottom)return;const center=(a.top+a.height/2-b.top)/b.height;art.style.setProperty("--theme-parallax",Math.max(-8,Math.min(8,(center-.5)*16))+"px")}
 scroll?.addEventListener("scroll",()=>{if(!frame&&!reduced.matches)frame=requestAnimationFrame(scrollMotion)},{passive:true,signal});
 function track(){trackFrame=0;if(reduced.matches||!fine.matches||signal.aborted)return;x+=(tx-x)*.24;y+=(ty-y)*.24;tracker.style.transform="translate3d("+(x-12)+"px,"+(y-12)+"px,0)";if(Math.abs(tx-x)+Math.abs(ty-y)>.3)trackFrame=requestAnimationFrame(track)}
 art.addEventListener("pointermove",e=>{if(reduced.matches||!fine.matches||e.pointerType==="touch")return;const r=art.getBoundingClientRect();tx=e.clientX-r.left;ty=e.clientY-r.top;if(tracker.dataset.active!=="true"){x=tx;y=ty;tracker.dataset.active="true"}if(!trackFrame)trackFrame=requestAnimationFrame(track)},{passive:true,signal});
 art.addEventListener("pointerleave",()=>{tracker.dataset.active="false";cancelAnimationFrame(trackFrame);trackFrame=0},{signal});
 reset.addEventListener("pointermove",e=>{if(reset.disabled||reduced.matches||!fine.matches||e.pointerType==="touch")return;const r=reset.getBoundingClientRect();reset.style.setProperty("--magnet-x",((e.clientX-r.left-r.width/2)*.045)+"px");reset.style.setProperty("--magnet-y",((e.clientY-r.top-r.height/2)*.08)+"px")},{passive:true,signal});
 reset.addEventListener("pointerleave",()=>{reset.style.removeProperty("--magnet-x");reset.style.removeProperty("--magnet-y")},{signal});
 signal.addEventListener("abort",()=>{clearTimeout(timer);cancelAnimationFrame(frame);cancelAnimationFrame(trackFrame);animation?.cancel()},{once:true});
}
