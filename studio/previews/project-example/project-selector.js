// Standalone Studio project chooser, isolated from the color picker.
import {PROJECT_SHOWCASE,selectedProject,selectProject,source} from "./live-project-catalog.js";
if(document.body.dataset.studioPreview==="project-example"&&!document.getElementById("studio-project-selector")){
  const host=document.createElement("div");host.id="studio-project-selector";host.dataset.source=source;
  const shadow=host.attachShadow({mode:"open"});
  shadow.innerHTML='<style>'+
    ':host{all:initial;position:fixed;bottom:16px;right:16px;z-index:99998;color:#fff;font:12px system-ui;max-width:calc(100vw - 32px)}'+
    '*{box-sizing:border-box}button{font:inherit;color:inherit;cursor:pointer;border:0}button:focus-visible{outline:1px solid #fff;outline-offset:-1px}'+
    '#toggle{display:flex;align-items:center;gap:8px;background:#222;border:1px solid #444;border-radius:8px;padding:9px 12px;box-shadow:0 4px 18px #0007;max-width:100%}'+
    '#toggle:hover{background:#333}#name{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:200px}#label{color:#aaa}'+
    '#panel{position:absolute;right:0;bottom:calc(100% + 6px);width:260px;max-width:calc(100vw - 32px);max-height:min(65vh,500px);overflow:auto;overscroll-behavior:contain;background:#1b1b1b;border:1px solid #444;border-radius:8px;padding:5px;box-shadow:0 8px 24px #0009;color-scheme:dark}'+
    '#panel[hidden]{display:none}.option{display:flex;justify-content:space-between;align-items:center;gap:8px;width:100%;text-align:left;background:transparent;padding:8px;border-radius:5px}.option:hover,.option:focus-visible{background:#333}.option[aria-current=true]{background:#414141}'+
    '#status{font-size:10px;color:#ddd;background:#333;border-radius:4px;padding:6px;margin-top:4px;max-width:260px}#status[hidden]{display:none}'+
    '</style><button type="button" id="toggle" aria-expanded="false" aria-controls="panel"><span id="label">Change project</span><span id="name"></span><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 15 6-6 6 6"/></svg></button><div id="panel" role="group" aria-label="Select a project" hidden></div><div id="status" role="status" hidden></div>';
  const toggle=shadow.getElementById("toggle"),panel=shadow.getElementById("panel"),status=shadow.getElementById("status");
  const current=selectedProject();shadow.getElementById("name").textContent=current?.name||"No project";
  for(const project of PROJECT_SHOWCASE){
    const button=document.createElement("button");button.type="button";button.className="option";button.dataset.slug=project.slug;
    button.textContent=project.name;button.setAttribute("aria-current",String(project.slug===current?.slug));
    if(project.slug===current?.slug){const mark=document.createElement("span");mark.textContent="✓";mark.setAttribute("aria-hidden","true");button.append(mark);}
    button.addEventListener("click",()=>{close();if(project.slug!==current?.slug||source!=="live")selectProject(project.slug);});
    panel.append(button);
  }
  function close(focus=false){panel.hidden=true;toggle.setAttribute("aria-expanded","false");if(focus)toggle.focus();}
  toggle.addEventListener("click",()=>{
    if(!panel.hidden){close();return;}
    panel.hidden=false;toggle.setAttribute("aria-expanded","true");
    (panel.querySelector('[aria-current="true"]')||panel.firstElementChild)?.focus();
  });
  shadow.addEventListener("keydown",event=>{
    if(event.key==="Escape"){event.preventDefault();close(true);}
    if(!panel.hidden&&["ArrowUp","ArrowDown"].includes(event.key)){
      const items=[...panel.querySelectorAll("button")],i=items.indexOf(shadow.activeElement);
      event.preventDefault();items[(i+(event.key==="ArrowDown"?1:-1)+items.length)%items.length]?.focus();
    }
  });
  document.addEventListener("pointerdown",event=>{if(!event.composedPath().includes(host))close();});
  if(source!=="live"){status.hidden=false;status.textContent="Production unavailable. Showing packaged snapshot; select a project to retry.";}
  document.body.append(host);
  window.addEventListener("pageshow",event=>{if(event.persisted)location.reload();});
}
