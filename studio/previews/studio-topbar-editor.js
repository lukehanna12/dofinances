// Experimental controls, loaded only by the Studio landing HTML.
export const TOPBAR_EDITOR_DEFAULTS=Object.freeze({weight:700,rest:"#4B4B4B",hover:"#FFFFFF",background:"#676B71"});
export function normalizeTopbarHex(value){
  const s=String(value).trim();
  return /^#(?:[0-9a-f]{6}|[0-9a-f]{8})$/i.test(s)?s.toUpperCase():null;
}
function mount(){
  const bar=document.getElementById("global-menu"),sidebar=document.getElementById("studio-preview-sidebar");
  if(!bar||!sidebar||document.getElementById("studio-topbar-editor"))return;
  const state={...TOPBAR_EDITOR_DEFAULTS};
  const colors=[["rest","Text at rest"],["hover","Text on hover"],["background","Bar background"]];
  const panel=document.createElement("section");
  panel.id="studio-topbar-editor";
  panel.setAttribute("aria-labelledby","studio-topbar-editor-title");
  panel.innerHTML='<h2 id="studio-topbar-editor-title">Top bar</h2><label class="topbar-editor-weight">Text weight <output for="studio-topbar-weight">700</output><input id="studio-topbar-weight" type="range" min="100" max="900" step="1" value="700"></label>'+
    colors.map(([key,title])=>'<div class="topbar-editor-color"><label for="studio-topbar-'+key+'">'+title+'</label><div class="topbar-editor-color-inputs"><input type="color" aria-label="'+title+' color picker" data-color="'+key+'" value="'+state[key]+'"><input type="text" id="studio-topbar-'+key+'" data-hex="'+key+'" value="'+state[key]+'" spellcheck="false" autocomplete="off" maxlength="9"></div></div>').join("")+
    '<p>Hex RGB or RGBA. Changes preview live.</p><button type="button" data-topbar-reset>Reset to defaults</button>';
  sidebar.append(panel);
  const weight=panel.querySelector("#studio-topbar-weight"),output=panel.querySelector("output");
  function apply(key,value){
    state[key]=value;
    bar.style.setProperty("--studio-topbar-editor-"+key,String(value));
  }
  function syncColor(key){
    panel.querySelector('[data-color="'+key+'"]').value=state[key].slice(0,7);
    const input=panel.querySelector('[data-hex="'+key+'"]');
    input.value=state[key];input.removeAttribute("aria-invalid");
  }
  function reset(){
    for(const [key,value] of Object.entries(TOPBAR_EDITOR_DEFAULTS)){
      state[key]=value;bar.style.removeProperty("--studio-topbar-editor-"+key);
    }
    weight.value=String(state.weight);output.value=String(state.weight);
    for(const [key] of colors)syncColor(key);
  }
  weight.addEventListener("input",()=>{apply("weight",Number(weight.value));output.value=weight.value;});
  for(const [key] of colors){
    const picker=panel.querySelector('[data-color="'+key+'"]'),input=panel.querySelector('[data-hex="'+key+'"]');
    picker.addEventListener("input",()=>{
      apply(key,picker.value.toUpperCase()+state[key].slice(7));syncColor(key);
    });
    input.addEventListener("input",()=>{
      const value=normalizeTopbarHex(input.value);
      if(!value){input.setAttribute("aria-invalid","true");return;}
      input.removeAttribute("aria-invalid");apply(key,value);picker.value=value.slice(0,7);
    });
    input.addEventListener("blur",()=>syncColor(key));
    input.addEventListener("keydown",event=>{if(event.key==="Enter"){event.preventDefault();syncColor(key);}});
  }
  panel.querySelector("[data-topbar-reset]").addEventListener("click",reset);
  reset();
}
if(typeof document!=="undefined"&&document.body?.dataset.studioPreview==="landing-page"&&document.body.dataset.studioCanvas!=="true")mount();
