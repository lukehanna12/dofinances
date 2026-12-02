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
  return {enable,disable,refresh:()=>layout(true)};
}

/* Studio-only controls. The six values have one authoritative state and one
 * serialized CSS declaration per property. No production DOM or styles change. */
export const CUSTOM_DEFAULTS=Object.freeze({size:30,stretchX:1,stretchY:1.1,color:"#202020",githubTop:12,githubRight:16,githubScale:1});
const CUSTOM_RANGES=Object.freeze({size:[10,32,.5],stretchX:[.5,2,.01],stretchY:[.5,1.2,.01],githubTop:[0,180,1],githubRight:[0,180,1],githubScale:[.5,3,.05]});
export function normalizeCustomValues(raw={}){
  const v={...CUSTOM_DEFAULTS};
  for(const [key,[min,max,step]] of Object.entries(CUSTOM_RANGES)){
    if(typeof raw?.[key]==="number"&&Number.isFinite(raw[key]))v[key]=Number((Math.round(Math.max(min,Math.min(max,raw[key]))/step)*step).toFixed(2));
  }
  if(typeof raw?.color==="string"&&/^#[0-9a-f]{6}$/i.test(raw.color))v.color=raw.color.toUpperCase();
  return v;
}
export function customDeclarations(raw){
  const v=normalizeCustomValues(raw);
  return {
    "--studio-custom-text-size":v.size+"px",
    "--studio-custom-text-stretch-x":String(v.stretchX),
    "--studio-custom-text-stretch-y":String(v.stretchY),
    "--studio-custom-text-color":v.color,
    "--studio-custom-github-top":v.githubTop+"px",
    "--studio-custom-github-right":v.githubRight+"px",
    "--studio-custom-github-scale":String(v.githubScale)
  };
}
export function customClipboard(raw){
  return Object.entries(customDeclarations(raw)).map(([property,value])=>property+": "+value+";").join("\n");
}
function createCustomStudy(refresh){
  const bar=document.getElementById("global-menu"),inner=bar.querySelector(".global-menu-inner");
  const github=inner.querySelector(".public-github");
  const mountain=document.createElement("button");
  mountain.type="button";mountain.className="global-menu-control studio-custom-mountain";
  mountain.setAttribute("aria-label","Mountain");mountain.title="Mountain";
  mountain.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m3 20 6.5-11 3.5 5 3-4 5 10H3Z"/><path d="m9.5 9 2 3-2 1-1.5-1"/></svg>';
  const panel=document.createElement("section");
  panel.id="studio-custom-controls";panel.hidden=true;panel.setAttribute("aria-label","Custom top bar controls");
  const fields=[["size","Font size","px"],["stretchX","Horizontal stretch","×"],["stretchY","Vertical stretch","×"],["githubTop","Top margin","px"],["githubRight","Right margin","px"],["githubScale","Logo scale","×"]];
  const row=([key,label,unit])=>{
    const [min,max,step]=CUSTOM_RANGES[key];
    return '<div class="studio-custom-row"><label for="studio-custom-'+key+'">'+label+'</label><input id="studio-custom-'+key+'" type="number" min="'+min+'" max="'+max+'" step="'+step+'" aria-label="'+label+'"><span>'+unit+'</span><input type="range" data-custom-range="'+key+'" min="'+min+'" max="'+max+'" step="'+step+'" aria-label="'+label+' slider"></div>';
  };
  panel.innerHTML='<div class="studio-custom-header"><strong>Custom top bar</strong><button type="button" id="studio-custom-collapse" aria-label="Collapse controls" aria-expanded="true">−</button></div><div id="studio-custom-fields"><h3>Text buttons</h3>'+fields.slice(0,3).map(row).join("")+
    '<div class="studio-custom-color"><label for="studio-custom-color">Text color</label><input id="studio-custom-color" type="color" aria-label="Text color picker"><input id="studio-custom-hex" type="text" maxlength="7" aria-label="Text color hex" spellcheck="false"></div><h3>GitHub logo</h3>'+fields.slice(3).map(row).join("")+
    '<div class="studio-custom-actions"><button type="button" id="studio-custom-reset">Reset</button><button type="button" id="studio-custom-copy" aria-label="Copy all custom property values"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="8" y="8" width="14" height="14" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2"/></svg>Copy all</button></div><div id="studio-custom-status" role="status" aria-live="polite"></div><textarea id="studio-custom-output" readonly hidden aria-label="All custom properties"></textarea></div>';
  document.body.append(panel);
  const key="dofinances.studio.landing.custom.v1";
  let values={...CUSTOM_DEFAULTS};
  try{values=normalizeCustomValues(JSON.parse(localStorage.getItem(key)||"{}"))}catch{}
  const $=id=>panel.querySelector("#studio-custom-"+id);
  const status=message=>{$("status").textContent=message};
  function apply(preserve){
    for(const [prop,value] of Object.entries(customDeclarations(values)))document.body.style.setProperty(prop,value);
    for(const [key] of fields){
      const el=$(key);if(el!==preserve)el.value=values[key];
      panel.querySelector('[data-custom-range="'+key+'"]').value=values[key];
    }
    $("color").value=values.color;
    if(preserve!==$("hex"))$("hex").value=values.color.toUpperCase();
    $("output").hidden=true;status("");
    try{localStorage.setItem(key,JSON.stringify(values))}catch{}
    refresh();
  }
  function update(key,value,preserve){values=normalizeCustomValues({...values,[key]:value});apply(preserve)}
  for(const [key] of fields){
    const el=$(key),range=panel.querySelector('[data-custom-range="'+key+'"]');
    range.addEventListener("input",()=>update(key,Number(range.value)));
    el.addEventListener("input",()=>{if(el.value!==""&&Number.isFinite(el.valueAsNumber))update(key,el.valueAsNumber,el)});
    el.addEventListener("change",()=>apply());
  }
  $("color").addEventListener("input",()=>update("color",$("color").value));
  $("hex").addEventListener("input",()=>{if(/^#[0-9a-f]{6}$/i.test($("hex").value))update("color",$("hex").value,$("hex"))});
  $("hex").addEventListener("change",()=>apply());
  $("reset").addEventListener("click",()=>{values={...CUSTOM_DEFAULTS};apply()});
  $("copy").addEventListener("click",async()=>{
    const report=customClipboard(values);
    try{await navigator.clipboard.writeText(report);status("Copied all 7 properties.");}
    catch{const out=$("output");out.value=report;out.hidden=false;out.focus();out.select();status("Clipboard unavailable. Select and copy these values.");}
  });
  $("collapse").addEventListener("click",()=>{
    const collapsed=!$("fields").hidden;$("fields").hidden=collapsed;
    $("collapse").textContent=collapsed?"+":"−";$("collapse").setAttribute("aria-expanded",String(!collapsed));
    $("collapse").setAttribute("aria-label",collapsed?"Expand controls":"Collapse controls");
  });
  // Drag the panel header, independently of the existing Studio sidebar.
  const header=panel.querySelector(".studio-custom-header");let drag=null,position=null;
  function place(x,y){
    const maxX=Math.max(4,innerWidth-panel.offsetWidth-4),maxY=Math.max(44,innerHeight-panel.offsetHeight-4);
    position={x:Math.max(4,Math.min(maxX,x)),y:Math.max(44,Math.min(maxY,y))};
    panel.style.left=position.x+"px";panel.style.top=position.y+"px";panel.style.right="auto";
  }
  header.addEventListener("pointerdown",e=>{
    if(e.button!==0||e.target.closest("button"))return;
    const r=panel.getBoundingClientRect();drag={id:e.pointerId,x:e.clientX-r.left,y:e.clientY-r.top};header.setPointerCapture(e.pointerId);
  });
  header.addEventListener("pointermove",e=>{if(drag?.id===e.pointerId)place(e.clientX-drag.x,e.clientY-drag.y)});
  for(const event of ["pointerup","pointercancel","lostpointercapture"])header.addEventListener(event,()=>{drag=null});
  window.addEventListener("resize",()=>{if(position&&!panel.hidden)place(position.x,position.y)},{passive:true});
  let active=false;
  return {
    enable(){
      if(active)return;active=true;
      inner.insertBefore(mountain,github);github.id="studio-custom-github";
      document.body.append(github);panel.hidden=false;apply();
      if(position)place(position.x,position.y);
    },
    disable(){
      if(!active)return;active=false;
      inner.insertBefore(github,mountain);mountain.remove();github.removeAttribute("id");
      panel.hidden=true;
    }
  };
}

if(typeof document!=="undefined"&&document.body?.dataset.studioPreview==="landing-page"){
  const lab=document.getElementById("studio-topbar-lab");
  if(lab){
    const choices=[...lab.querySelectorAll('input[name="studio-topbar"]')];
    const ruleLayout=createRuleLayout();
    const customStudy=createCustomStudy(ruleLayout.refresh);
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
