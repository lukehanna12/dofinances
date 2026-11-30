/* Shared startup contract for the public renderer. No simulated production glass. */
export function localGlassFixture(host=globalThis.location?.hostname){
  return host==="localhost"||host==="127.0.0.1"||host==="[::1]";
}
export function notifyGlassStartup(){
  window.dispatchEvent(new Event("dofinances:glass-startup"));
}
export function reportGlassUnavailable(reason){
  const root=document.getElementById("cta6-mosaic");
  if(root){root.dataset.glassStartup="unavailable";root.dataset.gpuStatus="unavailable";root.dataset.gpuError=String(reason).slice(0,700);}
  document.body.dataset.gpuScene="unavailable";
  document.body.dataset.authGpuScene="unavailable";
  if(!document.querySelector(".public-glass-unavailable")){
    const note=document.createElement("p");
    note.className="public-glass-unavailable";
    note.setAttribute("role","status");
    note.textContent="Liquid Glass requires WebGPU. Open the secure site in a current supported browser.";
    document.body.append(note);
  }
  notifyGlassStartup();
}

export function readGlassSource(path){
  const sources=globalThis.__dofGlassStartupSources;
  if(sources?.has(path)){
    const pending=sources.get(path);
    sources.delete(path);
    return pending;
  }
  return fetch(path,{credentials:"same-origin"}).then(response=>{
    if(!response.ok)throw Error(path+" HTTP "+response.status);
    return path.endsWith(".json")?response.json():response.text();
  });
}
