/* A single page-local state change; no replacement DOM, render loop, or
 * navigation rewiring. Keep the existing 44px optical viewport boundary. */
export const TOPBAR_STYLES=Object.freeze(["original","orbit","ledger","mosaic","ribbon","split","rule"]);
const key="dofinances.studio.landing.topbar.v1";
// Pack in original order, skipping labels that cannot fit without clipping.
// Reserve the hamburger only when at least one actual label overflows.
export function fitRuleLabels(widths,withoutMenu,withMenu){
  if(widths.reduce((a,b)=>a+b,0)<=withoutMenu)return widths.map(()=>true);
  let remaining=Math.max(0,withMenu);
  return widths.map(w=>{if(w>remaining)return false;remaining-=w;return true});
}
function createRuleLayout(){
  const bar=document.getElementById("global-menu"),inner=bar.querySelector(".global-menu-inner"),
    links=document.getElementById("global-menu-links"),panel=document.getElementById("public-menu-panel"),
    menu=document.getElementById("public-menu-toggle");
  const labels=[...links.querySelectorAll("button")],originalPanel=[...panel.children];
  let active=false,lastWidth=-1;
  const close=()=>{panel.hidden=true;menu.setAttribute("aria-expanded","false");menu.setAttribute("aria-label","Open navigation menu")};
  function layout(force=false){
    if(!active||(!force&&lastWidth===inner.clientWidth))return;
    lastWidth=inner.clientWidth;
    const focused=document.activeElement,wasOpen=!panel.hidden;
    // All original nodes are retained; measure the real font and padding in
    // the actual flex row, once per resize. No persistent measurement clone.
    links.append(...labels);panel.replaceChildren();
    bar.dataset.ruleOverflow="none";
    const widths=labels.map(el=>{const q=el.getBoundingClientRect(),s=getComputedStyle(el);return Math.ceil((q.width+parseFloat(s.marginLeft)+parseFloat(s.marginRight))*64)/64});
    const without=links.clientWidth;
    bar.dataset.ruleOverflow="measure";
    const withMenu=links.clientWidth;
    const keep=fitRuleLabels(widths,without,withMenu);
    labels.forEach((el,i)=>{if(!keep[i])panel.append(el)});
    bar.dataset.ruleOverflow=keep.every(Boolean)?"none":"true";
    if(keep.every(Boolean))close();else if(wasOpen)panel.hidden=false;
    if(labels.includes(focused)&&focused.isConnected){
      if(focused.parentElement===panel&&panel.hidden)menu.focus({preventScroll:true});
      else focused.focus({preventScroll:true});
    }
  }
  function enable(){
    active=true;panel.replaceChildren();close();layout(true);
  }
  function disable(){
    if(!active)return;
    active=false;close();links.append(...labels);panel.replaceChildren(...originalPanel);
    delete bar.dataset.ruleOverflow;
  }
  // Width changes only, not animation frames; font readiness may change
  // intrinsic label widths on first load.
  const observer=new ResizeObserver(()=>layout());
  observer.observe(inner);
  document.fonts?.ready.then(()=>layout(true));
  return {enable,disable};
}
if(typeof document!=="undefined"&&document.body?.dataset.studioPreview==="landing-page"){
  const lab=document.getElementById("studio-topbar-lab");
  if(lab){
    const choices=[...lab.querySelectorAll('input[name="studio-topbar"]')];
    const ruleLayout=createRuleLayout();
    const select=value=>{
      const style=TOPBAR_STYLES.includes(value)?value:"original";
      ruleLayout.disable();
      document.body.dataset.studioTopbar=style;
      if(style==="rule")ruleLayout.enable();
      for(const choice of choices)choice.checked=choice.value===style;
      try{sessionStorage.setItem(key,style)}catch{}
    };
    let stored="original";
    try{stored=sessionStorage.getItem(key)||stored}catch{}
    select(stored);
    lab.addEventListener("change",event=>{
      if(choices.includes(event.target))select(event.target.value);
    });
    document.getElementById("studio-topbar-full-preview")?.addEventListener("click",()=>{
      const toggle=document.getElementById("studio-preview-toggle");
      if(toggle?.getAttribute("aria-expanded")==="true")toggle.click();
      toggle?.focus({preventScroll:true});
    });
    window.addEventListener("pageshow",event=>{if(event.persisted){try{select(sessionStorage.getItem(key)||"original")}catch{}}});
  }
}
