/* A single page-local state change; no replacement DOM, render loop, or
 * navigation rewiring. Keep the existing 44px optical viewport boundary. */
export const TOPBAR_STYLES=Object.freeze(["original","orbit","ledger","mosaic","ribbon","split","rule"]);
const key="dofinances.studio.landing.topbar.v1";
if(typeof document!=="undefined"&&document.body?.dataset.studioPreview==="landing-page"){
  const lab=document.getElementById("studio-topbar-lab");
  if(lab){
    const choices=[...lab.querySelectorAll('input[name="studio-topbar"]')];
    const select=value=>{
      const style=TOPBAR_STYLES.includes(value)?value:"original";
      document.body.dataset.studioTopbar=style;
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
