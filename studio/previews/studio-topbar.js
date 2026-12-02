/* A single page-local state change; no replacement DOM, render loop, or
 * navigation rewiring. Keep the existing 44px optical viewport boundary. */
export const TOPBAR_STYLES=Object.freeze(["original","custom","mosaic","ribbon","rule"]);
const key="dofinances.studio.landing.topbar.v2";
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
    if(document.body.dataset.studioTopbar==="custom")for(const el of labels){
      const glyph=el.querySelector(".studio-rule-text");
      glyph.style.setProperty("--studio-glyph-width",glyph.offsetWidth+"px");
    }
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

/* Custom's calibrated viewport curves. Monotone cubic Hermite interpolation
 * hits every supplied sample, has continuous first derivatives, never
 * overshoots adjacent values, and stays constant outside the measured range.
 * One update per actual viewport-width change; no animation-frame loop. */
const CUSTOM_GITHUB_WIDTHS=Object.freeze([500,957,1640,3041]);
const CUSTOM_GITHUB_SAMPLES=Object.freeze({
  scale:Object.freeze([1.95,2.05,3,3]),
  top:Object.freeze([9,12,15,16]),
  right:Object.freeze([14,16,16,16]),
  opacity:Object.freeze([.9,.95,.99,1])
});
function calibratedCurve(values){
  const xs=CUSTOM_GITHUB_WIDTHS;
  const h=xs.slice(1).map((x,i)=>x-xs[i]);
  const slopes=h.map((d,i)=>(values[i+1]-values[i])/d);
  const tangents=[0];
  for(let i=1;i<values.length-1;i++){
    const a=slopes[i-1],b=slopes[i],w1=2*h[i]+h[i-1],w2=h[i]+2*h[i-1];
    tangents.push(a*b>0?(w1+w2)/(w1/a+w2/b):0);
  }
  tangents.push(0);
  return width=>{
    if(width<=xs[0])return values[0];
    if(width>=xs.at(-1))return values.at(-1);
    const i=xs.findIndex(x=>x>width)-1,t=(width-xs[i])/h[i],t2=t*t,t3=t2*t;
    const value=(2*t3-3*t2+1)*values[i]+(t3-2*t2+t)*h[i]*tangents[i]+
      (-2*t3+3*t2)*values[i+1]+(t3-t2)*h[i]*tangents[i+1];
    return Math.max(values[i],Math.min(values[i+1],value));
  };
}
const customCurves=Object.entries(CUSTOM_GITHUB_SAMPLES).map(([key,values])=>[key,calibratedCurve(values)]);
export function customGithubValues(width){
  return Object.fromEntries(customCurves.map(([key,curve])=>[key,curve(width)]));
}
function createCustomStudy(){
  const bar=document.getElementById("global-menu"),inner=bar.querySelector(".global-menu-inner");
  const github=inner.querySelector(".public-github");
  const mountain=document.createElement("button");
  mountain.type="button";mountain.className="global-menu-control studio-custom-mountain";
  mountain.setAttribute("aria-label","Mountain");mountain.title="Mountain";
  mountain.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m3 20 6.5-11 3.5 5 3-4 5 10H3Z"/><path d="m9.5 9 2 3-2 1-1.5-1"/></svg>';
  // Retain the calibrated 32px reference frame from the old control panel.
  // Only its centered circular logo plus the 5% ring accepts pointer events.
  const position=document.createElement("div");
  position.id="studio-custom-github-position";
  let active=false,lastWidth=-1;
  function resize(){
    if(!active||lastWidth===window.innerWidth)return;
    lastWidth=window.innerWidth;
    const v=customGithubValues(lastWidth);
    for(const key of ["scale","top","right","opacity"])
      position.style.setProperty("--studio-custom-github-"+key,String(v[key])+(key==="top"||key==="right"?"px":""));
  }
  return {
    enable(){
      if(active)return;active=true;lastWidth=-1;
      inner.insertBefore(mountain,github);github.id="studio-custom-github";
      position.append(github);resize();document.body.append(position);
      window.addEventListener("resize",resize,{passive:true});
    },
    disable(){
      if(!active)return;active=false;
      window.removeEventListener("resize",resize);
      inner.insertBefore(github,mountain);mountain.remove();github.removeAttribute("id");position.remove();
    }
  };
}

if(typeof document!=="undefined"&&document.body?.dataset.studioPreview==="landing-page"){
  const lab=document.getElementById("studio-topbar-lab");
  if(lab){
    const choices=[...lab.querySelectorAll('input[name="studio-topbar"]')];
    const ruleLayout=createRuleLayout();
    const customStudy=createCustomStudy();
    const select=value=>{
      if(value==="ledger")value="custom";
      const style=TOPBAR_STYLES.includes(value)?value:"original";
      ruleLayout.disable();customStudy.disable();
      document.body.dataset.studioTopbar=style;
      if(style==="custom")customStudy.enable();
      if(style==="rule"||style==="custom")ruleLayout.enable();
      for(const choice of choices)choice.checked=choice.value===style;
      try{sessionStorage.setItem(key,style)}catch{}
    };
    // Retire obsolete saved control values; they must never override the design.
    try{localStorage.removeItem("dofinances.studio.landing.custom.v1")}catch{}
    let stored="rule";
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
    window.addEventListener("pageshow",event=>{if(event.persisted){try{select(sessionStorage.getItem(key)||"rule")}catch{}}});
  }
}
