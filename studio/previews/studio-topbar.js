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
    if(!active||(!force&&lastWidth===inner.clientWidth&&lastGeometry===geometry()&&fits()))return;
    lastWidth=inner.clientWidth;
    const focused=document.activeElement,wasOpen=!panel.hidden;
    // All original nodes are retained; measure the real font and padding in
    // the actual flex row, once per resize. No persistent measurement clone.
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
  for(const label of labels)observer.observe(label);
  document.fonts?.ready.then(()=>layout(true));
  document.fonts?.addEventListener("loadingdone",()=>layout(true));
  window.addEventListener("resize",()=>layout(true),{passive:true});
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
// Match the approved preview: offset the source alpha upwards, blur it,
 // subtract it from the original glyph mask, then composite black over the
 // source. The static definition is shared by all text labels, not icons.
function mountLowerInset(bar){
  const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");
  svg.setAttribute("width","0");svg.setAttribute("height","0");
  svg.setAttribute("aria-hidden","true");svg.setAttribute("focusable","false");
  svg.style.cssText="position:absolute;pointer-events:none";
  svg.innerHTML='<defs><filter id="studio-topbar-lower-inset" x="-20%" y="-50%" width="140%" height="200%" color-interpolation-filters="sRGB"><feOffset in="SourceAlpha" dx="0" dy="-0.55" result="offset"/><feGaussianBlur in="offset" stdDeviation="0.65" result="blurred"/><feComposite in="SourceAlpha" in2="blurred" operator="out" result="mask"/><feFlood flood-color="#000000" flood-opacity="0.54" result="ink"/><feComposite in="ink" in2="mask" operator="in" result="shade"/><feMerge><feMergeNode in="SourceGraphic"/><feMergeNode in="shade"/></feMerge></filter></defs>';
  bar.append(svg);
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
  let active=false,lastWidth=-1,lastGeometry="";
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
      mountLowerInset(bar);
      inner.insertBefore(mountain,github);github.id="studio-custom-github";
      position.append(github);resize();document.body.append(position);
      window.addEventListener("resize",resize,{passive:true});
    }
  };
}

if(typeof document!=="undefined"&&document.body?.dataset.studioPreview==="landing-page"){
  document.body.dataset.studioTopbar="custom";
  createCustomStudy().enable();createCustomLayout().enable();
  try{localStorage.removeItem("dofinances.studio.landing.custom.v1");sessionStorage.removeItem("dofinances.studio.landing.topbar.v2")}catch{}
}
