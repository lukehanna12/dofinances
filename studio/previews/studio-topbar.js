/* A single page-local state change; no replacement DOM, render loop, or
 * navigation rewiring. Keep the existing 44px optical viewport boundary. */
export const TOPBAR_STYLES=Object.freeze(["custom"]);

// Pack in original order, skipping labels that cannot fit without clipping.
// Reserve the hamburger only when at least one actual label overflows.
export function fitCustomLabels(widths,withoutMenu,withMenu){
  if(widths.reduce((a,b)=>a+b,0)<=withoutMenu)return widths.map(()=>true);
  let remaining=Math.max(0,withMenu);
  return widths.map(w=>{if(w>remaining)return false;remaining-=w;return true});
}
function createCustomLayout(){
  const bar=document.getElementById("global-menu"),inner=bar.querySelector(".global-menu-inner"),
    links=document.getElementById("global-menu-links"),panel=document.getElementById("public-menu-panel"),
    menu=document.getElementById("public-menu-toggle");
  const labels=[...links.querySelectorAll("button")];
  let active=false,lastWidth=-1,lastGeometry="";
  const close=()=>{panel.hidden=true;menu.setAttribute("aria-expanded","false");menu.setAttribute("aria-label","Open navigation menu")};
  const fits=()=>{
    const r=links.getBoundingClientRect();
    return [...links.children].every(el=>{const q=el.getBoundingClientRect();return q.left>=r.left-.125&&q.right<=r.right+.125;});
  };
  const geometry=()=>JSON.stringify([inner.clientWidth,links.getBoundingClientRect().width,...[...links.children].map(el=>el.getBoundingClientRect().width)]);
  function layout(force=false){
    if(document.body.dataset.studioCanvas==="true"||!active||(!force&&lastWidth===inner.clientWidth&&lastGeometry===geometry()&&fits()))return;
    lastWidth=inner.clientWidth;
    const focused=document.activeElement,wasOpen=!panel.hidden;
    // All original nodes are retained; measure the real font and padding in
    // the actual flex row, once per resize. No persistent measurement clone.
    // Project Template deliberately has three links at every width, never
    // an overflow menu. Retain the original nodes for the other routes.
    if(document.body.dataset.studioDetailRoute==="project-template"){
      const templateLabels=labels.filter(el=>["Home","About","Contact"].includes(el.textContent.trim()));
      links.replaceChildren(...templateLabels);panel.replaceChildren();
      bar.dataset.customOverflow="none";close();
      lastGeometry=geometry();
      if((labels.includes(focused)&&!templateLabels.includes(focused))||focused===menu)templateLabels[0]?.focus({preventScroll:true});
      else if(templateLabels.includes(focused))focused.focus({preventScroll:true});
      return;
    }
    links.append(...labels);panel.replaceChildren();
    bar.dataset.customOverflow="none";
    if(document.body.dataset.studioTopbar==="custom")for(const el of labels){
      const glyph=el.querySelector(".studio-custom-text");
      glyph.style.setProperty("--studio-glyph-width",glyph.offsetWidth+"px");
    }
    const widths=labels.map(el=>{const q=el.getBoundingClientRect(),s=getComputedStyle(el);return Math.ceil((q.width+parseFloat(s.marginLeft)+parseFloat(s.marginRight))*64)/64});
    const without=links.getBoundingClientRect().width;
    bar.dataset.customOverflow="measure";
    const withMenu=links.getBoundingClientRect().width;
    const keep=fitCustomLabels(widths,Math.max(0,without-1),Math.max(0,withMenu-1));
    labels.forEach((el,i)=>{if(!keep[i])panel.append(el)});
    bar.dataset.customOverflow=keep.every(Boolean)?"none":"true";
    // Verify the final flex geometry as well as the predicted widths. Font
    // metrics, fractional CSS pixels and browser rounding can disagree.
    // Keep the original order and move only the last visible label when
    // the actual row overflows; retain the hamburger as soon as needed.
    while(!fits()&&keep.some(Boolean)){
      keep[keep.lastIndexOf(true)]=false;
      links.append(...labels.filter((_,i)=>keep[i]));
      panel.append(...labels.filter((_,i)=>!keep[i]));
      bar.dataset.customOverflow="true";
    }

    if(keep.every(Boolean))close();else if(wasOpen)panel.hidden=false;
    lastGeometry=geometry();
    if(labels.includes(focused)&&focused.isConnected){
      if(focused.parentElement===panel&&panel.hidden)menu.focus({preventScroll:true});
      else focused.focus({preventScroll:true});
    }
  }
  function enable(){
    active=true;panel.replaceChildren();close();layout(true);
  }
  // Width changes only, not animation frames; font readiness may change
  // intrinsic label widths on first load.
  const observer=new ResizeObserver(()=>layout());
  observer.observe(inner);observer.observe(links);
  new MutationObserver(()=>layout(true)).observe(document.body,{attributes:true,attributeFilter:["data-studio-detail-route"]});
  for(const label of labels)observer.observe(label);
  document.fonts?.ready.then(()=>layout(true));
  document.fonts?.addEventListener("loadingdone",()=>layout(true));
  window.addEventListener("resize",()=>layout(true),{passive:true});
  window.addEventListener("dofinances:studio-surface-changed",()=>layout(true));
  window.visualViewport?.addEventListener("resize",()=>layout(),{passive:true});
  return {enable};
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
  // Retain the calibrated 32px reference frame from the old control panel.
  // Only its centered circular logo plus the 5% ring accepts pointer events.
  const position=document.createElement("div");
  position.id="studio-custom-github-position";
  let active=false,lastWidth=-1,lastGeometry="";
  function resize(){
    if(document.body.dataset.studioCanvas==="true"||!active||lastWidth===window.innerWidth)return;
    lastWidth=window.innerWidth;
    const v=customGithubValues(lastWidth);
    for(const key of ["scale","top","right","opacity"])
      position.style.setProperty("--studio-custom-github-"+key,String(v[key])+(key==="top"||key==="right"?"px":""));
  }
  return {
    enable(){
      if(active)return;active=true;lastWidth=-1;
      github.id="studio-custom-github";
      position.append(github);resize();document.body.append(position);
      window.addEventListener("resize",resize,{passive:true});
      window.addEventListener("dofinances:studio-surface-changed",()=>{lastWidth=-1;resize();});
    }
  };
}

if(typeof document!=="undefined"&&document.body?.dataset.studioPreview==="landing-page"){
  document.body.dataset.studioTopbar="custom";
  createCustomStudy().enable();createCustomLayout().enable();
  try{localStorage.removeItem("dofinances.studio.landing.custom.v1");sessionStorage.removeItem("dofinances.studio.landing.topbar.v2")}catch{}
}
