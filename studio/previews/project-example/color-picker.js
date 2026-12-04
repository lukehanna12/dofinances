import {propertyFor,readColors,saveColor,productionDifferences,colorHex} from "./color-database.js";
// Studio-only project example utility. No project slug, catalog or example artwork dependencies.
const hostId="studio-project-color-picker";
if(document.body.dataset.studioPreview==="project-example"&&!document.getElementById(hostId)){
  const host=document.createElement("div");
  host.id=hostId;
  const shadow=host.attachShadow({mode:"open"});
  const icon=path=>'<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+path+'</svg>';
  const copy=icon('<rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>');
  const pipette=icon('<path d="m12 9-8.414 8.414A2 2 0 0 0 3 18.828v1.344a2 2 0 0 1-.586 1.414A2 2 0 0 0 3.828 21h1.344a2 2 0 0 0 1.414-.586L15 12"/><path d="m18 9 .4.4a1 1 0 1 1-3 3l-3.8-3.8a1 1 0 1 1 3-3l.4.4 3.4-3.4a1 1 0 1 1 3 3z"/><path d="m2 22 .414-.414"/>');
  const scrollIcon=icon('<path d="M8 21h12a2 2 0 0 0 2-2v-2H10v2a2 2 0 1 1-4 0V5a2 2 0 1 0-4 0v3h4"/><path d="M18 17V5a2 2 0 0 0-2-2H4"/>');
  const check=icon('<path d="M20 6 9 17l-5-5"/>');
  shadow.innerHTML=`
    <style>
      :host{all:initial;position:fixed;top:20px;right:20px;z-index:99999;display:block;width:264px;max-width:calc(100vw - 12px);color-scheme:dark;font:11px system-ui;color:#eee;user-select:none}
      *{box-sizing:border-box}
      #cp-root{background:#1a1a1a;color:#eee;border:1px solid #333;border-radius:8px;padding:12px;box-shadow:0 10px 30px #000}
      #cp-header{cursor:move;padding-bottom:8px;border-bottom:1px solid #333;margin-bottom:10px;font-weight:bold;text-transform:uppercase;opacity:.6;touch-action:none}
      #cp-segments{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:2px;background:#292929;border-radius:5px;padding:2px;margin-bottom:7px}
      .cp-segment{grid-column:span 2;min-height:26px}.cp-segment:nth-last-child(-n+2){grid-column:span 3}
      button,input{font:inherit;color:inherit}
      .cp-segment{flex:1;border:0;background:transparent;color:#999;font-weight:500;padding:0;border-radius:4px;cursor:pointer}
      .cp-segment[aria-pressed=true]{color:#fff;background:#505050}.cp-segment:hover{color:#fff}
      #cp-badge-wrap{margin:0 0 8px}#cp-badge-wrap[hidden]{display:none}#cp-badge{width:100%;background:#333;color:#fff;border:0;border-radius:4px;padding:5px;font:11px system-ui}
      #cp-actions{display:flex;gap:4px;margin-top:7px;height:28px}#cp-save,#cp-report{background:#444;color:#fff;border:0;border-radius:4px;cursor:pointer;padding:0;display:flex;align-items:center;justify-content:center;gap:5px}#cp-save{flex:1}#cp-report{width:32px;flex:none}#cp-save:hover,#cp-report:hover{background:#555}#cp-status{min-height:14px;margin-top:6px;font-size:10px;color:#bbb;overflow-wrap:anywhere}#cp-status:empty{display:none}#cp-report-output{width:100%;height:74px;background:#292929;color:#eee;border:1px solid #555;border-radius:4px;margin-top:6px;resize:vertical;font:10px monospace;user-select:text}#cp-report-output[hidden]{display:none}
      #cp-map{width:100%;height:100px;position:relative;border-radius:4px;overflow:hidden;cursor:crosshair;touch-action:none}
      #cp-white,#cp-black{position:absolute;inset:0;pointer-events:none}
      #cp-white{background:linear-gradient(to right,#fff,transparent)}
      #cp-black{background:linear-gradient(to top,#000,transparent)}
      #cp-tick{position:absolute;width:8px;height:8px;border:1.5px solid white;border-radius:50%;transform:translate(-50%,-50%);pointer-events:none;box-shadow:0 0 0 1px #000;box-sizing:content-box}
      #cp-hue{display:block;width:100%;height:12px;appearance:none;background:linear-gradient(to right,#f00,#ff0,#0f0,#0ff,#00f,#f0f,#f00);border-radius:6px;margin:12px 0;cursor:pointer}
      .cp-row{display:flex;align-items:center;gap:8px;margin-bottom:6px;font-size:10px}
      .cp-row span{width:10px;opacity:.5}
      .cp-row input[type=range]{flex:1;min-width:0;height:3px;accent-color:#666;cursor:pointer}
      .cp-row input[type=number]{width:45px;flex:none;background:#333;border:0;color:#fff;padding:2px 4px;border-radius:2px;text-align:center;appearance:textfield}
      input::-webkit-inner-spin-button,input::-webkit-outer-spin-button{appearance:none;margin:0}
      #cp-hex-wrap{display:flex;gap:4px;height:28px;margin-top:10px}
      #cp-hex{flex:1;width:0;min-width:0;background:#333;border:0;color:#fff;padding:0 8px;border-radius:4px;font:11px monospace}
      input[type=text],input[type=number]{outline:none;box-shadow:none;user-select:text}
      input[type=text]:focus,input[type=number]:focus,button:focus-visible{outline:1px solid white;outline-offset:-1px;box-shadow:none}
      input::selection{background:#ffffff40;color:white}
      #cp-copy,#cp-dropper{background:#444;border:1px solid #0003;border-radius:4px;width:32px;flex:0 0 32px;cursor:pointer;display:grid;place-items:center;padding:0;position:relative;overflow:hidden}
      #cp-copy:hover,#cp-dropper:hover{background:#555}
      #cp-copy:active,#cp-dropper:active{background:#606060}
      button svg{display:block;pointer-events:none}
      #cp-check{position:absolute;inset:0;display:grid;place-items:center;opacity:0;transform:scale(.5);transition:opacity .3s,transform .3s cubic-bezier(.34,1.56,.64,1);pointer-events:none}
      #cp-copy-icon{transition:opacity .15s,transform .15s}
      #cp-copy.copied #cp-copy-icon{opacity:0;transform:scale(.5)}
      #cp-copy.copied #cp-check{opacity:1;transform:scale(1)}
      #cp-root[data-ready=false] #cp-map{opacity:.5;pointer-events:none}
      :disabled{opacity:.5;cursor:not-allowed!important}
      @media(prefers-reduced-motion:reduce){*{transition:none!important}}
    </style>
    <div id="cp-root" data-ready="false">
      <div id="cp-header">Theme Color Control</div>
      <div id="cp-segments" data-mode="background" role="group" aria-label="Color target">
        ${[["background","Background"],["text","Overview"],["subtitle","Subtitles"],["badge-bg","Badge background"],["badge-text","Badge text"]].map(([mode,label])=>`<button type="button" class="cp-segment" data-mode="${mode}" aria-pressed="${mode==="background"}">${label}</button>`).join("")}
      </div>
      <div id="cp-badge-wrap" hidden><select id="cp-badge" aria-label="Badge type"></select></div>
      <div id="cp-map"><div id="cp-white"></div><div id="cp-black"></div><div id="cp-tick"></div></div>
      <input id="cp-hue" type="range" min="0" max="360" aria-label="Hue">
      ${["r","g","b","a"].map(c=>`<div class="cp-row"><span>${c.toUpperCase()}</span><input type="number" id="cp-i-${c}" min="0" max="${c==="a"?1:255}" step="${c==="a"?.01:1}" aria-label="${c.toUpperCase()} value"><input type="range" id="cp-s-${c}" min="0" max="${c==="a"?1:255}" step="${c==="a"?.01:1}" aria-label="${c.toUpperCase()} slider"></div>`).join("")}
      <div id="cp-hex-wrap"><button type="button" id="cp-dropper" title="Sample color" aria-label="Sample color">${pipette}</button><input type="text" id="cp-hex" aria-label="Hexadecimal color" maxlength="7" autocomplete="off" spellcheck="false"><button type="button" id="cp-copy" title="Copy hex color" aria-label="Copy hex color"><span id="cp-copy-icon">${copy}</span><span id="cp-check">${check}</span></button></div>
      <div id="cp-actions"><button type="button" id="cp-save">Save</button><button type="button" id="cp-report" title="Copy saved color differences" aria-label="Copy saved color differences">${scrollIcon}</button></div>
      <div id="cp-status" role="status" aria-live="polite"></div><textarea id="cp-report-output" aria-label="Color differences" readonly hidden></textarea>
    </div>`;
  document.body.append(host);
  const $=id=>shadow.getElementById(id),root=$("cp-root"),hexInput=$("cp-hex");
  const clamp=(x,min,max)=>Math.max(min,Math.min(max,Number(x)));
  const hexRGB=(value,short=true)=>{
    let h=String(value).trim().replace(/^#/,"");
    if(short&&/^[0-9a-f]{3}$/i.test(h))h=[...h].map(c=>c+c).join("");
    return /^[0-9a-f]{6}$/i.test(h)?[0,2,4].map(i=>parseInt(h.slice(i,i+2),16)):null;
  };
  const toHex=rgb=>"#"+rgb.map(v=>Math.round(clamp(v,0,255)).toString(16).padStart(2,"0")).join("");
  const toHSV=(r,g,b)=>{
    r/=255;g/=255;b/=255;
    const max=Math.max(r,g,b),min=Math.min(r,g,b),d=max-min;
    let h=0;
    if(d)h=(max===r?(g-b)/d+(g<b?6:0):max===g?(b-r)/d+2:(r-g)/d+4)*60;
    return [h,max?d/max*100:0,max*100];
  };
  const toRGB=({h,s,v})=>{
    h=((h%360)+360)%360/60;s/=100;v/=100;
    const i=Math.floor(h),f=h-i,p=v*(1-s),q=v*(1-f*s),t=v*(1-(1-f)*s);
    return [[v,t,p],[q,v,p],[p,v,t],[p,q,v],[t,p,v],[v,p,q]][i].map(x=>Math.round(x*255));
  };
  const cssColor=value=>{
    if(!value)return null;
    value=value.trim();
    const hex=hexRGB(value);
    if(hex)return [...hex,1];
    if(/^#[0-9a-f]{8}$/i.test(value))return [0,2,4,6].map((i,n)=>parseInt(value.slice(i+1,i+3),16)/(n===3?255:1));
    if(/^#[0-9a-f]{4}$/i.test(value))return cssColor("#"+[...value.slice(1)].map(c=>c+c).join(""));
    const srgb=value.match(/^color\(srgb\s+([-\d.e+]+)\s+([-\d.e+]+)\s+([-\d.e+]+)(?:\s*\/\s*([-\d.e+]+%?))?\s*\)$/i);
    if(srgb)return [...srgb.slice(1,4).map(x=>clamp(Number(x)*255,0,255)),srgb[4]===undefined?1:clamp(parseFloat(srgb[4])/(srgb[4].endsWith("%")?100:1),0,1)];
    const match=value.match(/^rgba?\(\s*([\d.]+%?)\s*[, ]\s*([\d.]+%?)\s*[, ]\s*([\d.]+%?)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/i);
    if(match){
      const channel=x=>clamp(parseFloat(x)*(x.endsWith("%")?2.55:1),0,255);
      const a=match[4]===undefined?1:clamp(parseFloat(match[4])/(match[4].endsWith("%")?100:1),0,1);
      return [...match.slice(1,4).map(channel),a];
    }
    if(!CSS.supports("color",value))return null;
    const canvas=document.createElement("canvas");canvas.width=canvas.height=1;
    const ctx=canvas.getContext("2d",{willReadFrequently:true});if(!ctx)return null;
    ctx.fillStyle=value;ctx.fillRect(0,0,1,1);
    const [r,g,b,a]=ctx.getImageData(0,0,1,1).data;return [r,g,b,a/255];
  };
  // Only the preview's mounted detail is targeted. Never choose an unrelated card or placeholder.
  let mode="background",project=null,description=null,badgeTone="",state={h:0,s:0,v:0,a:1};
  const histories=new WeakMap();
  const badgeMode=()=>mode.startsWith("badge-");
  const badgeGroups=()=>{
    const groups=new Map();
    for(const badge of project?.querySelectorAll(".project-detail-badge")||[]){
      const tone=[...badge.classList].find(c=>c.startsWith("project-detail-badge--"))?.slice("project-detail-badge--".length);
      if(tone){if(!groups.has(tone))groups.set(tone,[]);groups.get(tone).push(badge);}
    }
    return groups;
  };
  const elements=()=>{
    if(!project)return [];
    if(mode==="background")return [project];
    if(mode==="text")return description?[description]:[];
    if(mode==="subtitle")return [...project.querySelectorAll(".project-detail-section-title")];
    return badgeGroups().get(badgeTone)||[];
  };
  const target=()=>elements()[0]||null;
  const property=()=>propertyFor(mode,badgeTone);
  const status=message=>{$("cp-status").textContent=message;};
  function updateBadgeChoices(){
    const select=$("cp-badge"),groups=badgeGroups();
    if(!groups.has(badgeTone))badgeTone=groups.keys().next().value||"";
    select.replaceChildren(...[...groups].map(([tone,els])=>{
      const option=document.createElement("option");option.value=tone;option.textContent=els.map(e=>e.textContent.trim()).join(" / ");return option;
    }));
    select.value=badgeTone;$("cp-badge-wrap").hidden=!badgeMode();
  }
  function history(){
    if(!project||!target())return null;
    if(!histories.has(project))histories.set(project,new Map());
    const h=histories.get(project),key=property();
    if(!h.has(key))h.set(key,[]);
    return h.get(key);
  }
  function remember(){
    const h=history();if(!h)return;
    if(h.length&&Object.keys(state).every(k=>h[h.length-1][k]===state[k]))return;
    if(h.length>=50)h.shift();h.push({...state});
  }
  function setRGB(rgb){const [h,s,v]=toHSV(...rgb);if(s)state.h=h;state.s=s;state.v=v;}
  function render(apply=false,preserve=null){
    const rgb=toRGB(state),hex=toHex(rgb),rgba="rgba("+rgb.join(", ")+", "+state.a+")";
    $("cp-hue").value=state.h;$("cp-map").style.backgroundColor="hsl("+state.h+", 100%, 50%)";
    $("cp-tick").style.left=state.s+"%";$("cp-tick").style.top=(100-state.v)+"%";
    if(preserve!==hexInput)hexInput.value=target()?hex:"";
    ["r","g","b","a"].forEach((c,i)=>{
      const value=i===3?state.a:rgb[i],input=$("cp-i-"+c);
      $("cp-s-"+c).value=value;if(preserve!==input)input.value=value;
    });
    root.dataset.ready=String(Boolean(target()));
    for(const el of shadow.querySelectorAll("input,#cp-copy,#cp-dropper,#cp-save"))el.disabled=!target()||(el.id==="cp-dropper"&&!("EyeDropper" in window));
    if(!apply||!target()?.isConnected)return;
    if(mode!=="background"){
      for(const el of elements())el.style.setProperty(mode==="badge-bg"?"background-color":"color",rgba,"important");
      if(mode==="text")for(const el of description.querySelectorAll(".project-showcase-description-footnote"))el.style.setProperty("color",rgba,"important");
    }else{
      // The actual detail background and artwork fade share this existing CSS token.
      project.style.setProperty("--project-bg",rgba,"important");
      project.closest("#public-route-content")?.style.setProperty("--project-bg",rgba,"important");
      const hero=project.querySelector("[data-project-detail-hero]");
      if(hero)hero.dataset.projectBg=hex;
    }
  }
  function load(){
    const el=target();
    const css=el&&getComputedStyle(el);
    const color=cssColor(mode==="background"?css?.getPropertyValue("--project-bg"):mode==="badge-bg"?css?.backgroundColor:css?.color)||
      (mode==="background"?[0,0,0,1]:[255,255,255,1]);
    const [h,s,v]=toHSV(...color.slice(0,3));state={h,s,v,a:color[3]};
    render();
  }
  function sync(){
    const next=document.querySelector(".public-project-detail[data-project-detail]");
    const desc=next?.querySelector(".project-showcase-description:not(.project-detail-placeholder)")||null;
    if(next===project&&desc===description)return;
    project=next;description=desc;updateBadgeChoices();
    if(project){
      try{
        const originalMode=mode,originalTone=badgeTone;
        for(const record of readColors().filter(r=>r.slug===project.dataset.projectDetail)){
          const badge=record.property.match(/^project-detail-badge--([a-z][a-z0-9-]*)#(color|background-color)$/);
          mode=badge?(badge[2]==="color"?"badge-text":"badge-bg"):record.property===propertyFor("background")?"background":record.property===propertyFor("text")?"text":record.property===propertyFor("subtitle")?"subtitle":"";
          if(!mode)continue;
          if(badge)badgeTone=badge[1];
          if(!target())continue;
          const color=cssColor(record.hex);if(!color)continue;
          const [h,s,v]=toHSV(...color.slice(0,3));state={h,s,v,a:color[3]};
          render(true);
        }
        mode=originalMode;badgeTone=originalTone;updateBadgeChoices();
      }catch(error){status("Saved colors unavailable: "+error.message);}
    }
    load();
  }
  const observer=new MutationObserver(sync);
  observer.observe(document.body,{childList:true,subtree:true});
  shadow.querySelectorAll(".cp-segment").forEach(button=>button.addEventListener("click",()=>{
    if(mode===button.dataset.mode)return;
    mode=button.dataset.mode;$("cp-segments").dataset.mode=mode;
    shadow.querySelectorAll(".cp-segment").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.mode===mode)));
    updateBadgeChoices();load();
  }));
  $("cp-badge").addEventListener("change",()=>{badgeTone=$("cp-badge").value;load();});
  // Scope undo and keyboard events to the tool; leave native text undo alone.
  shadow.addEventListener("keydown",e=>{
    e.stopPropagation();
    if((e.ctrlKey||e.metaKey)&&!e.shiftKey&&e.key.toLowerCase()==="z"&&!e.target.matches("input:not([type=range]),textarea,select")){
      const h=history();if(h?.length){state=h.pop();render(true);e.preventDefault();}
    }
  });
  function drag(el,start,move){
    el.addEventListener("pointerdown",e=>{
      if(!e.isPrimary||e.button!==0)return;
      e.preventDefault();if(start(e)===false)return;
      el.setPointerCapture(e.pointerId);
    });
    el.addEventListener("pointermove",e=>{if(el.hasPointerCapture(e.pointerId))move(e);});
  }
  const map=$("cp-map"),moveMap=e=>{
    if(!target())return;
    const r=map.getBoundingClientRect();
    state.s=clamp((e.clientX-r.left)/r.width*100,0,100);
    state.v=clamp((1-(e.clientY-r.top)/r.height)*100,0,100);
    render(true);
  };
  drag(map,e=>{if(!target())return false;remember();moveMap(e);},moveMap);
  function range(el,handler){
    el.addEventListener("pointerdown",remember);
    el.addEventListener("keydown",e=>{if(!e.repeat)remember();});
    el.addEventListener("input",()=>handler(Number(el.value)));
  }
  range($("cp-hue"),v=>{state.h=v;render(true);});
  function editField(el,apply){
    let original=null,edited=false;
    el.addEventListener("focus",()=>{original={...state};edited=false;remember();el.select();});
    el.addEventListener("input",()=>{edited=true;apply(false);});
    el.addEventListener("blur",()=>{if(edited)apply(true);else render();original=null;edited=false;});
    el.addEventListener("keydown",e=>{
      if(e.key==="Enter"){e.preventDefault();el.blur();}
      if(e.key==="Escape"){
        e.preventDefault();if(original){state=original;render(edited);}edited=false;el.blur();
      }
    });
    return ()=>{edited=true;};
  }
  const markHexEdited=editField(hexInput,commit=>{
    const rgb=hexRGB(hexInput.value,commit);
    if(rgb){setRGB(rgb);render(true,commit?null:hexInput);}else if(commit)render();
  });
  hexInput.addEventListener("paste",e=>{
    const rgb=hexRGB(e.clipboardData?.getData("text")||"");
    if(rgb){e.preventDefault();markHexEdited();setRGB(rgb);render(true);}
  });
  ["r","g","b","a"].forEach((c,i)=>{
    const input=$("cp-i-"+c),slider=$("cp-s-"+c);
    const apply=(v,preserve)=>{
      if(i===3)state.a=clamp(v,0,1);
      else{const rgb=toRGB(state);rgb[i]=Math.round(clamp(v,0,255));setRGB(rgb);}
      render(true,preserve);
    };
    range(slider,v=>apply(v,null));
    editField(input,commit=>{
      if(input.value!==""&&!input.validity.badInput&&Number.isFinite(Number(input.value)))apply(Number(input.value),commit?null:input);
      else if(commit)render();
    });
  });
  $("cp-dropper").addEventListener("click",async()=>{
    const selected=target(),selectedMode=mode,selectedProperty=property();
    if(!selected||!("EyeDropper" in window))return;
    try{
      const {sRGBHex}=await new EyeDropper().open();
      if(mode!==selectedMode||target()!==selected||property()!==selectedProperty)return;
      const rgb=hexRGB(sRGBHex);if(rgb){remember();setRGB(rgb);render(true);}
    }catch(error){if(error.name!=="AbortError")console.warn("Studio color picker:",error);}
  });
  let copiedTimer;
  $("cp-copy").addEventListener("click",async()=>{
    try{
      await navigator.clipboard.writeText(colorHex(toRGB(state),state.a));
      const button=$("cp-copy");button.classList.add("copied");button.title="Copied!";
      clearTimeout(copiedTimer);copiedTimer=setTimeout(()=>{button.classList.remove("copied");button.title="Copy hex color";},2000);
    }catch(error){console.warn("Studio color picker: clipboard unavailable",error);}
  });
  $("cp-save").addEventListener("click",()=>{
    if(!target())return;
    try{
      const name=project.getAttribute("aria-label")||project.querySelector("h1")?.textContent.trim()||project.dataset.projectDetail;
      saveColor({slug:project.dataset.projectDetail,name,property:property(),hex:colorHex(toRGB(state),state.a)});
      status("Saved "+name+" | "+property());
    }catch(error){status("Save failed: "+error.message);}
  });
  $("cp-report").addEventListener("click",async()=>{
    const button=$("cp-report"),output=$("cp-report-output");
    button.disabled=true;output.hidden=true;output.value="";status("Comparing saved colors with production...");
    try{
      const records=readColors(),report=await productionDifferences(records,cssColor);
      if(!report){status(records.length?"No saved color differences.":"No saved colors.");return;}
      output.value=report;
      // Fetching production may outlast clipboard user activation in some browsers.
      // Leave a selectable copyable result if the automatic write is rejected.
      try{await navigator.clipboard.writeText(report);status("Copied "+report.split("\n").length+" color differences.");}
      catch{output.hidden=false;output.focus();output.select();status("Report ready. Copy the selected text.");}
    }catch(error){status("Comparison failed: "+error.message);}
    finally{button.disabled=false;}
  });
  let offsetX=0,offsetY=0;
  const place=(x,y)=>{
    host.style.right="auto";host.style.left=clamp(x,0,Math.max(0,innerWidth-host.offsetWidth))+"px";
    host.style.top=clamp(y,0,Math.max(0,innerHeight-host.offsetHeight))+"px";
  };
  drag($("cp-header"),e=>{const r=host.getBoundingClientRect();offsetX=e.clientX-r.left;offsetY=e.clientY-r.top;place(r.left,r.top);},e=>place(e.clientX-offsetX,e.clientY-offsetY));
  window.addEventListener("resize",()=>{const r=host.getBoundingClientRect();place(r.left,r.top);},{passive:true});
  sync();render();
}
