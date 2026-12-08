// Independently initialize the cloud permission control. The local gateway,
// dashboard component initialization and their requests are not prerequisites.
export function initStructuralPermission(doc=document,win=window,{fetcher=win.fetch.bind(win),timeout=25000}={}){
 const root=doc.getElementById("pm-root");
 if(!root||root.dataset.structuralReady==="true")return;
 const $=id=>root.querySelector("#"+id);
 const button=$("pm-structural-toggle"),status=$("pm-structural-status"),retry=$("pm-structural-retry");
 const dialog=$("pm-structural-confirm"),cancel=$("pm-structural-cancel"),enable=$("pm-structural-enable");
 if(!button||!status||!retry||!dialog||!cancel||!enable)return;
 root.dataset.structuralReady="true";
 let state=null,busy=false,active=false;
 const view=root.closest(".view");
 function render(message="",failed=false){
  button.disabled=busy||!state;
  button.setAttribute("aria-checked",String(state?.enabled===true));
  button.setAttribute("aria-busy",String(busy));
  retry.hidden=!failed;
  status.textContent=message||(state?.enabled?"Enabled":"Disabled");
 }
 async function request(action,data={}){
  const abort=new AbortController();
  let timer;
  try{
   // Bound both the fetch and response-body read, even if a browser or
   // intermediary fails to settle an aborted operation promptly.
   return await Promise.race([
    (async()=>{
     const response=await fetcher("/api/colosseum/permissions",{
      method:"POST",cache:"no-store",credentials:"same-origin",signal:abort.signal,
      headers:{Accept:"application/json","Content-Type":"application/json"},
      body:JSON.stringify({action,...data})
     });
     if(!(response.headers.get("content-type")||"").includes("application/json"))
      throw Error("Cloudflare owner verification is required. Connect Colosseum from Settings.");
     const body=await response.json();
     if(!response.ok||body.ok!==true)
      throw Error(body.error||"Cloud permission request failed (HTTP "+response.status+").");
     const value=body.structural;
     if(typeof value?.enabled!=="boolean"||!Number.isSafeInteger(value.revision)||value.revision<0)
      throw Error("Unexpected structural permission response.");
     return value;
    })(),
    new Promise((_,reject)=>{
     timer=win.setTimeout(()=>{
      reject(Error("Cloud permission check timed out."));
      abort.abort();
     },timeout);
    })
   ]);
  }finally{win.clearTimeout(timer);}
 }
 async function load(){
  if(busy)return;
  busy=true;render("Checking cloud permission…");
  try{state=await request("structural_status");busy=false;render();}
  catch(error){state=null;busy=false;render(error.message||"Cloud permission unavailable.",true);}
 }
 async function set(enabled){
  if(busy||!state||state.enabled===enabled)return;
  busy=true;render("Updating cloud permission…");
  try{
   const next=await request("structural_set",{enabled,expected_revision:state.revision});
   if(next.enabled!==enabled)throw Error("The permission was not changed.");
   state=next;busy=false;render();
  }catch(error){
   state=null;busy=false;render((error.message||"Cloud permission unavailable.")+" Verify the current state before retrying.",true);
  }
 }
 button.addEventListener("click",()=>{
  if(busy||!state)return;
  if(state.enabled)void set(false);
  else dialog.showModal();
 });
 cancel.addEventListener("click",()=>dialog.close());
 enable.addEventListener("click",()=>{dialog.close();void set(true);});
 retry.addEventListener("click",()=>void load());
 $("pm-refresh")?.addEventListener("click",()=>void load());
 function routeActive(){
  const hash=win.location.hash.replace(/^#/,"").toLowerCase();
  const path=win.location.pathname.replace(/\/+$/,"").toLowerCase().replace(/^\/dashboard(?=\/|$)/,"/app");
  return hash?hash==="colosseum/permissions":path==="/app/colosseum/permissions";
 }
 function reconcile(){
  // The URL may be committed before or after the view's hidden attribute.
  const visible=routeActive()||!!view&&!view.hidden;
  if(visible&&!active){active=true;void load();}
  else if(!visible)active=false;
 }
 win.addEventListener("hashchange",reconcile);
 win.addEventListener("popstate",reconcile);
 win.addEventListener("pageshow",event=>{if(event.persisted&&routeActive())void load();else reconcile();});
 if(view&&win.MutationObserver)new win.MutationObserver(reconcile).observe(view,{attributes:true,attributeFilter:["hidden"]});
 reconcile();
}
if(typeof document!=="undefined"&&typeof window!=="undefined")initStructuralPermission();
