// One delegated tooltip for every Studio route, including lazily mounted
// Canvas controls. No mutation polling or per-button listener registration.
const selector='button,a[href],[title],[data-studio-tooltip],[role="button"]';
const tip=document.createElement("div");tip.id="studio-tooltip";tip.setAttribute("role","tooltip");document.body.append(tip);
let anchor=null,timer=0,described=null;
const target=e=>e.target instanceof Element?e.target.closest(selector):null;
function railButtons(){return [...document.querySelectorAll("#canvas-tool-rail button")].slice(0,9);}
export function shortcutFor(node){
 const i=railButtons().indexOf(node);
 if(i>=0)return {keys:["⌘","⇧",String(i+1)],aria:"Command Shift "+(i+1),shortcut:"Meta+Shift+"+(i+1)};
 if(node.id==="canvas-zoom-in")return {keys:["⌘","+"],aria:"Command Plus",shortcut:"Meta+Plus"};
 if(node.id==="canvas-zoom-out")return {keys:["⌘","−"],aria:"Command Minus",shortcut:"Meta+Minus"};
 return null;
}
export function projectTemplateTopbarTooltipDisabled(node){
 return document.body.dataset.studioDetailRoute==="project-template"&&Boolean(node.closest("#global-menu,#studio-custom-github-position"));
}
export function studioTooltipDisabled(node,route=document.body.dataset.studioDetailRoute){
 return Boolean(node.closest("[data-studio-tooltip-disabled],#studio-preview-sidebar nav a[href^=\"/\"],#cta6-mosaic .cta6-tile,.studio-utility-square,[data-home-project-link]"))||
  (route==="project-template"&&Boolean(node.closest("#global-menu,#studio-custom-github-position,[data-project-detail-back],.project-detail-nav-button,.project-detail-badge")));
}
function suppressNative(node){if(node.hasAttribute("title")){node.dataset.studioTooltip=node.title;node.removeAttribute("title");}}
function name(node){return node.dataset.studioTooltip||node.getAttribute("aria-label")||node.textContent.trim()||node.querySelector("svg title")?.textContent||"";}
function hide(){clearTimeout(timer);timer=0;tip.removeAttribute("data-visible");if(described){const list=(described.getAttribute("aria-describedby")||"").split(/\s+/).filter(v=>v&&v!==tip.id);if(list.length)described.setAttribute("aria-describedby",list.join(" "));else described.removeAttribute("aria-describedby");described=null;}anchor=null;}
function show(node){
 if(anchor!==node||!node.isConnected||!node.getClientRects().length||studioTooltipDisabled(node)){hide();return;}
 const label=name(node);if(!label){hide();return;}
 const title=document.createElement("span");title.className="studio-tooltip-label";title.textContent=label;tip.replaceChildren(title);
 const shortcut=shortcutFor(node);
 if(shortcut){const keys=document.createElement("span");keys.className="studio-tooltip-shortcut";keys.setAttribute("aria-label",shortcut.aria);for(const value of shortcut.keys){const k=document.createElement("kbd");k.textContent=value;keys.append(k);}tip.append(keys);node.setAttribute("aria-keyshortcuts",shortcut.shortcut);}
 const r=node.getBoundingClientRect();tip.style.left="0px";tip.style.top="0px";
 const w=tip.offsetWidth,h=tip.offsetHeight;
 tip.style.left=Math.max(8,Math.min(innerWidth-w-8,node.closest("#canvas-tool-rail")?r.right+5:r.left))+"px";
 const side=node.closest("#canvas-tool-rail"),below=r.bottom+5+h<=innerHeight-8;
 tip.style.top=Math.max(8,Math.min(innerHeight-h-8,side?r.top:below?r.bottom+5:r.top-h-5))+"px";
 described=node;const ids=new Set((node.getAttribute("aria-describedby")||"").split(/\s+/).filter(Boolean));ids.add(tip.id);node.setAttribute("aria-describedby",[...ids].join(" "));tip.setAttribute("data-visible","");
}
function open(node,delay){if(!node)return;if(studioTooltipDisabled(node)){hide();if(projectTemplateTopbarTooltipDisabled(node))suppressNative(node);else node.removeAttribute("title");return;}suppressNative(node);if(anchor===node)return;hide();anchor=node;if(delay)timer=setTimeout(()=>show(node),delay);else show(node);}
document.addEventListener("pointerover",e=>{if(e.pointerType==="touch")return;const n=target(e);if(n&&!n.contains(e.relatedTarget))open(n,150);});
document.addEventListener("pointerout",e=>{if(anchor&&anchor.contains(e.target)&&!anchor.contains(e.relatedTarget))hide();});
document.addEventListener("focusin",e=>{const n=target(e);if(n&&e.target.matches(":focus-visible"))open(n,0);});
document.addEventListener("focusout",e=>{if(anchor?.contains(e.target))hide();});
document.addEventListener("pointerdown",hide,true);document.addEventListener("scroll",hide,true);window.addEventListener("resize",hide);
window.addEventListener("dofinances:studio-surface-changed",hide);
function syncTemplateTooltipPolicy(){
 if(document.body.dataset.studioDetailRoute!=="project-template")return;
 for(const node of document.querySelectorAll("#global-menu[title],#global-menu [title],#studio-custom-github-position [title],[data-project-detail-back][title],.project-detail-nav-button[title],.project-detail-nav-button [title],.project-detail-badge[title],.project-detail-badge [title]"))suppressNative(node);
 if(anchor&&studioTooltipDisabled(anchor))hide();
}
new MutationObserver(syncTemplateTooltipPolicy).observe(document.body,{attributes:true,attributeFilter:["data-studio-detail-route"]});
syncTemplateTooltipPolicy();
window.addEventListener("keydown",e=>{
 if(e.key==="Escape"){hide();return;}
 if(!e.metaKey||!e.shiftKey||e.altKey||e.ctrlKey||!/^Digit[1-9]$/.test(e.code))return;
 const n=railButtons()[Number(e.code.slice(-1))-1];if(!n||n.disabled)return;e.preventDefault();hide();n.click();
});
