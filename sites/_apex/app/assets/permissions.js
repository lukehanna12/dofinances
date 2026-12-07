import {supportsDeviceUnlock,hasDeviceUnlock,enrollDeviceUnlock,unlockDevicePIN,clearDeviceUnlock} from "./permissions-device-unlock.js";
const API="/api/colosseum/permissions";
const esc=value=>String(value??"").replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
const MIB=1048576,GIB=1073741824;
const UNITS={
 runtime_limit_ms:[60000,"min",1],milestone_limit_ms:[60000,"min",1],
 heartbeat_interval_ms:[1000,"sec",5],input_limit_bytes:[MIB,"MiB",1],output_limit_bytes:[MIB,"MiB",1],
 cpu_percent_limit:[1,"%",25],memory_limit_bytes:[GIB,"GiB",0.25],scratch_limit_bytes:[MIB,"MiB",16],
 cleanup_ttl_ms:[3600000,"hr",1],history_ttl_ms:[3600000,"hr",1],custom_directive_ttl_ms:[3600000,"hr",1],
 cleanup_ceiling_bytes:[MIB,"MiB",8],history_ceiling_bytes:[MIB,"MiB",1],
 custom_directive_ceiling_bytes:[MIB,"MiB",0.0625]
};
const BITS=["read","write","script","add","delete"];
const POWER_ERRORS={
 clamshell_admin_authorization_required:"Clamshell control requires one-time administrator authorization on the Mac. Run tools/authorize-clamshell.sh from the Colosseum checkout in Terminal, then refresh.",
 clamshell_state_unavailable:"macOS did not return a readable lid or sleep-prevention state.",
 clamshell_unsupported_platform:"Clamshell control is not supported on this device.",
 clamshell_state_conflict_refresh:"The actual sleep setting changed. Refresh and try again.",
 clamshell_command_timeout_state_unknown:"The power command timed out. Its result is unknown; refresh before retrying.",
 clamshell_verification_unavailable_state_unknown:"The command returned, but the resulting sleep state could not be verified. Refresh before retrying.",
 clamshell_verification_mismatch:"macOS did not report the requested sleep setting. The change could not be confirmed.",
 clamshell_command_failed:"macOS rejected the power command.",
 local_gateway_battery_cutoff:"The battery cutoff is active. New local client calls are blocked.",
 battery_telemetry_unavailable:"Battery telemetry is unavailable. The enabled cutoff fails closed.",
 local_gateway_unreachable:"The Mac gateway is unreachable. If you just changed sleep prevention, the device may have gone to sleep; the final state is unknown.",
 local_gateway_unavailable:"The local gateway is unavailable."
};
export const powerErrorMessage=code=>{
 const value=String(code||"");const key=value.split(":")[0];
 return POWER_ERRORS[key]?(POWER_ERRORS[key]+(value.includes(":")?" "+value.slice(value.indexOf(":")+1).trim():"")):value;
};
export function initColosseumPermissions(){
 const root=document.getElementById("pm-root");
 if(!root||root.dataset.ready==="true")return;
 root.dataset.ready="true";
 let state=null,working=false,pending=null,loadSeq=0,editingRow=null;
 let structuralState=null,structuralBusy=false;
 const $=id=>root.querySelector("#"+id);
 const show=(message,error=false)=>{const n=$("pm-notice");n.textContent=message||"";n.dataset.error=error?"true":"false";};
 const canEdit=()=>state?.source==="local"&&state.policyCurrent===true&&!working;

 // The Collections summary uses two accurately positioned loading rings and
 // keeps the text's inline geometry intact during refresh.
 const summary=$("pm-count"),summaryValue=summary.querySelector(".pm-count-value");
 function alignSummarySkeleton(){
  const node=summaryValue.firstChild;
  if(!node||node.nodeType!==3)return;
  const value=node.textContent,index=value.indexOf(" / ");
  if(index<0)return;
  const base=summary.getBoundingClientRect(),range=document.createRange();
  const center=(a,b)=>{
   range.setStart(node,a);range.setEnd(node,b);
   const rect=range.getBoundingClientRect();
   return rect.left-base.left+rect.width/2;
  };
  summary.style.setProperty("--pm-ring-first",center(0,index)+"px");
  summary.style.setProperty("--pm-ring-second",center(index+3,value.length)+"px");
  range.setStart(node,index+1);range.setEnd(node,index+2);
  summary.style.setProperty("--pm-ring-slash",range.getBoundingClientRect().left-base.left+"px");
 }
 const skeletonWidths=[68,56,79,45,72,59,83,52];
 function showLoadingSkeleton(){
  if(state)return; // Like Collections, preserve real rows on subsequent refresh.
  $("pm-cards").innerHTML=skeletonWidths.map((width,i)=>
   '<div class="pm-rule-row pm-rule-row--skeleton" aria-hidden="true">'+
    '<div class="pm-skeleton-copy"><span class="pm-skeleton-number">'+String(i+1).padStart(2,"0")+'</span>'+
    '<span class="pm-skeleton-text site-skeleton" data-slot="skeleton" style="--site-skeleton-text-width:'+width+'%"></span></div>'+
    '<span></span><span></span><span></span></div>').join("");
 }
 function summaryLoading(value){
  summary.classList.toggle("pm-count-loading",value);
  summary.setAttribute("aria-busy",String(value));
  $("pm-cards").setAttribute("aria-busy",String(value));
  $("pm-cards").classList.toggle("pm-list-loading",value);
  if(value){alignSummarySkeleton();showLoadingSkeleton();}
 }

 async function request(action,data={},method="POST"){
  const opts={method,cache:"no-store",credentials:"same-origin",headers:{Accept:"application/json"}};
  if(method==="POST"){opts.headers["Content-Type"]="application/json";opts.body=JSON.stringify({action,...data});}
  const abort=new AbortController();opts.signal=abort.signal;
  const timer=setTimeout(()=>abort.abort(),25000);
  try{
   const response=await fetch(API,opts);
   if(!(response.headers.get("content-type")||"").includes("application/json"))
    throw Error("Cloudflare owner verification is required. Connect Colosseum from Settings, then return here.");
   const body=await response.json();
   if(!response.ok||body.ok!==true)throw Error(powerErrorMessage(body.error)||"Permission operation failed (HTTP "+response.status+").");
   return body;
  }finally{clearTimeout(timer);}
 }
 function renderStructural(message=""){
  const button=$("pm-structural-toggle");
  button.disabled=structuralBusy||!structuralState;
  button.setAttribute("aria-checked",String(structuralState?.enabled===true));
  button.setAttribute("aria-busy",String(structuralBusy));
  $("pm-structural-status").textContent=message||(structuralBusy?"Updating cloud permission…":!structuralState?"Cloud permission unavailable. Refresh to retry.":structuralState.enabled?"Enabled":"Disabled");
 }
 function structuralResult(reply){
  const value=reply?.structural;
  if(typeof value?.enabled!=="boolean"||!Number.isSafeInteger(value.revision)||value.revision<0)
   throw Error("Unexpected structural permission response.");
  return value;
 }
 async function loadStructural(){
  if(structuralBusy)return;
  structuralBusy=true;renderStructural("Checking cloud permission…");
  try{structuralState=structuralResult(await request("structural_status"));}
  catch(error){structuralState=null;structuralBusy=false;renderStructural(error.message);return;}
  structuralBusy=false;renderStructural();
 }
 async function setStructural(enabled){
  if(structuralBusy||!structuralState||enabled===structuralState.enabled)return;
  structuralBusy=true;renderStructural();
  try{
   structuralState=structuralResult(await request("structural_set",{enabled,expected_revision:structuralState.revision}));
   if(structuralState.enabled!==enabled)throw Error("The permission was not changed.");
   notify(enabled?"Full structural control enabled":"Full structural control disabled");
  }catch(error){structuralState=null;structuralBusy=false;renderStructural(error.message+" Refresh to verify the current state.");return;}
  structuralBusy=false;renderStructural();
 }
 $("pm-structural-toggle").addEventListener("click",()=>{
  if(structuralBusy||!structuralState)return;
  if(structuralState.enabled)void setStructural(false);
  else $("pm-structural-confirm").showModal();
 });
 $("pm-structural-cancel").addEventListener("click",()=>$("pm-structural-confirm").close());
 $("pm-structural-enable").addEventListener("click",()=>{
  $("pm-structural-confirm").close();void setStructural(true);
 });
 async function load(){
  // The cloud-side toggle is independent of the Mac's availability.
  void loadStructural();
  const seq=++loadSeq;
  const refresh=$("pm-refresh");
  refresh.disabled=true;
  refresh.classList.add("pm-refreshing");
  refresh.setAttribute("aria-busy","true");
  summaryLoading(true);
  // The rule and count skeletons convey loading without redundant status prose.
  show("");
  try{
   const reply=await request("status",{},"GET");
   if(seq!==loadSeq)return;
   state=reply;closeRule();render();
   const available=state.source==="local"&&state.policyCurrent===true;
   show(available?"":"The local permission authority is unavailable or stale; local edits are disabled.",!available);
  }catch(error){
   if(seq===loadSeq){
    show(error.message,true);
    if(state){state={...state,policyCurrent:false};render();}
    if(!state)$("pm-cards").innerHTML='<p class="pm-empty">Unable to load permission rules. Refresh to try again.</p>';
   }
  }
  finally{
   if(seq===loadSeq){
    refresh.classList.remove("pm-refreshing");
    refresh.setAttribute("aria-busy","false");
    summaryLoading(false);
    refresh.disabled=false;
   }
  }
 }

 const rowValues=item=>Array.isArray(item?.values)?item.values:[];
 const allRows=()=>Array.isArray(state?.rows)?state.rows:[];
 const pencil='<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m15 5 4 4 M4 20l4.5-1 10.9-10.9a2.1 2.1 0 0 0-3-3L5.5 16z"/></svg>';
 function ruleRow(item){
  const [enabled,alias,path,...bits]=rowValues(item);
  const label=alias||((String(path)==="/")?"/ (root)":String(path||"").split("/").filter(Boolean).at(-1))||"Unnamed path";
  const access=BITS.map((bit,i)=>{
   const granted=!!bits[i];
   const desc=(enabled?"":"Rule disabled; ")+bit+" "+(granted?"configured":"not granted");
   return '<span class="pm-permission-cell" role="img" aria-label="'+esc(desc)+'">'+
    '<span class="pm-permission-mark" data-allowed="'+granted+'" aria-hidden="true">'+(granted?"✓":"–")+'</span></span>';
  }).join("");
  return '<div class="pm-rule-row" data-row="'+item.row+'" data-enabled="'+!!enabled+'">'+
   '<button class="pm-rule-main" type="button" data-edit-rule="'+item.row+'" aria-label="Edit rule for '+esc(path)+'"'+(!canEdit()?' disabled':'')+'>'+
   '<span class="pm-rule-title">'+esc(label)+'</span><span class="pm-rule-path">'+esc(path)+'</span></button>'+
   '<div class="pm-operations">'+access+'</div>'+
   '<span class="pm-rule-status">'+(enabled?"Enabled":"Off")+'</span>'+
   '<button class="pm-edit-rule" type="button" data-edit-rule="'+item.row+'" aria-label="Edit filesystem rule '+esc(path)+'"'+(!canEdit()?' disabled':'')+'>'+pencil+'</button></div>';
 }
 function render(){
  if(!state)return;
  const rows=allRows(),local=state.source==="local";
  summaryValue.textContent=rows.length+" RULES / "+rows.filter(x=>!!rowValues(x)[0]).length+" ENABLED";
  alignSummarySkeleton();
  $("pm-add").disabled=!canEdit();
  $("pm-pin-status").textContent=state.pinConfigured?"Hazard PIN configured":"Hazard PIN not configured";
  $("pm-pin-edit").disabled=!canEdit();
  $("pm-pin-settings").hidden=!local;
  $("pm-exec").hidden=!local;
  $("pm-lifecycle").hidden=!local||!state.lifecycle;
  renderDevice();
  const term=$("pm-filter").value.trim().toLowerCase();
  const visible=rows.filter(row=>(String(rowValues(row)[2]||"")+" "+String(rowValues(row)[1]||"")).toLowerCase().includes(term));
  $("pm-cards").innerHTML=visible.map(ruleRow).join("")||
   '<p class="pm-empty">'+(term?"No filesystem rules match this search.":"No filesystem rules configured.")+'</p>';
  if(local){
   const execFields=state.executionFields||[];
    // At wide widths, grid-auto-flow:column places the first half on
    // the left and the remainder on the right, without duplicating controls.
    $("pm-execution-fields").style.setProperty("--pm-execution-row-count",
      String(Math.max(1,Math.ceil(execFields.length/2))));
    $("pm-execution-fields").innerHTML=execFields.map(f=>{
    const value=state.execution?.[f.key],bool=f.type==="boolean";
    const [scale,unit,step]=UNITS[f.key]||[1,"",1];
    const id="pm-exec-"+esc(f.key);
    const ctrl=bool?'<input id="'+id+'" data-exec-input type="checkbox"'+(value?' checked':'')+(!canEdit()?' disabled':'')+'>':
     '<input id="'+id+'" data-exec-input type="number" data-scale="'+scale+'" min="'+f.range[0]/scale+
     '" max="'+f.range[1]/scale+'" step="'+step+'" value="'+(Number(value)/scale)+'"'+(!canEdit()?' disabled':'')+'>';
    return '<div class="pm-exec-field" data-exec-key="'+esc(f.key)+'"><label for="'+id+'">'+esc(f.label)+'</label>'+ctrl+
     '<span class="pm-small">'+esc(unit)+'</span><button type="button" class="pm-btn" data-exec-save'+
     (!canEdit()?' disabled':'')+'>Save</button></div>';
   }).join("");
   $("pm-lifecycle-fields").innerHTML=(state.lifecycleFields||[]).map(f=>{
    const value=state.lifecycle?.[f.key],valid=Number.isSafeInteger(value);
    const id="pm-lifecycle-"+esc(f.key);
    return '<div class="pm-exec-field" data-lifecycle-key="'+esc(f.key)+'"><label for="'+id+'">'+esc(f.label)+'</label>'+
     '<input id="'+id+'" data-lifecycle-input type="number" min="'+f.range[0]+'" max="'+f.range[1]+
     '" step="60" value="'+(valid?value:'')+'"'+(!valid||!canEdit()?' disabled':'')+'>'+
     '<span class="pm-small">sec</span><button type="button" class="pm-btn" data-lifecycle-save'+
     (!canEdit()?' disabled':'')+'>Save</button></div>';
   }).join("");
  }
 }
 function renderDevice(){
  const d=state?.device,section=$("pm-device"),fields=$("pm-device-fields");
  section.hidden=state?.source!=="local";
  if(section.hidden)return;
  if(!d){$("pm-device-power-status").textContent="Device power controls are not available on this gateway version.";fields.innerHTML="";return;}
  const status=[d.battery_percent===null?"Battery unavailable":"Battery "+d.battery_percent+"%",
   d.power_source==="ac"?"AC power":d.power_source==="battery"?"Battery power":"Power source unavailable",
   d.lid_closed===null?"Lid state unavailable":d.lid_closed?"Lid closed":"Lid open",
   d.gateway_blocked?"Local client calls blocked":"Local client calls allowed"];
  const error=d.clamshell_unavailable_reason?powerErrorMessage(d.clamshell_unavailable_reason):"";
  $("pm-device-power-status").textContent=status.join(" | ")+(error?" | "+error:"");
  const disabled=(!canEdit()||!!pending)?" disabled":"";
  const toggle=(key,label,value,extraDisabled="")=>'<div class="pm-device-row"><label id="pm-device-label-'+key+'">'+label+'</label><button type="button" class="pm-device-switch" role="switch" aria-labelledby="pm-device-label-'+key+'" aria-checked="'+(value===true)+'" data-device-key="'+key+'" data-device-value="'+(value!==true)+'"'+(disabled||extraDisabled)+'><span></span></button></div>';
  fields.innerHTML=toggle("clamshell_enabled","Clamshell control",d.clamshell_enabled,d.clamshell_available!==true||d.clamshell_enabled===null?" disabled":"")+
    toggle("battery_cutoff_enabled","Local gateway battery cutoff",d.battery_cutoff_enabled)+
    '<div class="pm-device-row"><label for="pm-device-cutoff">Minimum battery percentage</label><div class="pm-device-number"><input id="pm-device-cutoff" type="number" min="1" max="100" step="1" value="'+esc(d.battery_cutoff_percent)+'"'+disabled+'><span class="pm-small">%</span><button type="button" class="pm-btn" data-device-save'+disabled+'>Save</button></div></div>';
 }
 $("pm-device-fields").addEventListener("click",event=>{
  if(!canEdit()||pending)return;
  const toggle=event.target.closest("[data-device-key]");
  if(toggle){void prepare({kind:"device",key:toggle.dataset.deviceKey,value:toggle.dataset.deviceValue==="true"});return;}
  if(event.target.closest("[data-device-save]")){
   const input=$("pm-device-cutoff"),value=Number(input.value);
   if(!input.reportValidity()||!input.value.trim()||!Number.isInteger(value)){show("Enter a whole battery percentage from 1 to 100.",true);return;}
   void prepare({kind:"device",key:"battery_cutoff_percent",value});
  }
 });
 function closeRule(){
  if($("pm-rule-dialog").open)$("pm-rule-dialog").close();
  editingRow=null;
 }
 function openRule(row){
  if(!canEdit())return;
  const item=row===0?null:allRows().find(x=>Number(x.row)===Number(row));
  if(row!==0&&!item){show("The selected rule is no longer available.",true);return;}
  editingRow=row;
  const values=item?rowValues(item):[true,"","",false,false,false,false,false];
  $("pm-rule-title").textContent=item?"Edit filesystem rule":"Add filesystem rule";
  $("pm-rule-subtitle").textContent=item?"Rule "+row+" - policy revision "+state.revision:"New rule - policy revision "+state.revision;
  $("pm-rule-path").value=values[2]||"";
  $("pm-rule-alias").value=values[1]||"";
  $("pm-rule-enabled").checked=!!values[0];
  BITS.forEach((bit,i)=>{$("pm-rule-"+bit).checked=!!values[i+3];});
  $("pm-rule-remove").hidden=!item;
  $("pm-rule-save").textContent=item?"Save changes":"Add rule";
  $("pm-rule-dialog").showModal();
  $("pm-rule-path").focus();
 }
 function readRule(){
  return [$("pm-rule-enabled").checked,$("pm-rule-alias").value.trim(),$("pm-rule-path").value.trim(),
    ...BITS.map(bit=>$("pm-rule-"+bit).checked)];
 }
 async function prepare(data){
  if(!canEdit())return;
  working=true;
  try{
   const reply=await request("prepare",{revision:state.revision,...data});
   if(reply.unchanged){show("No changes to save.");return;}
   if(reply.applied){
    state=reply.state;closeRule();render();notify(reply.message||"Permissions updated");return;
   }
   pending=reply;
   $("pm-confirm-kind").textContent=reply.severity==="hazard"?"Hazardous change":reply.severity==="warning"?"Warning":"Confirmation";
   $("pm-confirm-title").textContent=reply.title;
   $("pm-confirm-copy").textContent=reply.message;
   $("pm-confirm-pin-label").hidden=!reply.requiresPin;
   $("pm-confirm-device-wrap").hidden=true;
   $("pm-confirm-pin").value="";
   $("pm-confirm-apply").disabled=!!reply.requiresPin;
   $("pm-confirm-apply").textContent=reply.severity==="hazard"?"Apply change":reply.severity==="warning"?"Continue":"Confirm";
   $("pm-confirm-error").textContent="";
   $("pm-confirm").showModal();
   if(reply.requiresPin)void showDeviceConfirm(reply.token);
  }catch(error){
   closeRule();await load().catch(()=>{});show(error.message,true);
  }finally{working=false;render();}
 }
 let timer=null;
 function notify(message){
  const toast=$("pm-toast");toast.textContent=message;toast.hidden=false;
  clearTimeout(timer);timer=setTimeout(()=>toast.hidden=true,3000);
 }

 $("pm-cards").addEventListener("click",event=>{
  const b=event.target.closest("[data-edit-rule]");
  if(b)openRule(Number(b.dataset.editRule));
 });
 $("pm-filter").addEventListener("input",render);
 $("pm-focus-search").addEventListener("click",()=>$("pm-filter").focus({preventScroll:true}));
 $("pm-add").addEventListener("click",()=>openRule(0));
 $("pm-rule-close").addEventListener("click",closeRule);
 $("pm-rule-cancel").addEventListener("click",closeRule);
 $("pm-rule-dialog").addEventListener("close",()=>{editingRow=null;});
 $("pm-rule-form").addEventListener("submit",event=>{
  event.preventDefault();
  if(editingRow===null||!canEdit()||!$("pm-rule-form").reportValidity())return;
  void prepare({kind:"filesystem",row:editingRow,values:readRule()});
 });
 $("pm-rule-remove").addEventListener("click",()=>{
  if(editingRow!==null&&editingRow!==0&&canEdit())
   void prepare({kind:"filesystem",row:editingRow,remove:true});
 });
 $("pm-execution-fields").addEventListener("click",event=>{
  const b=event.target.closest("[data-exec-save]");if(!b)return;
  const line=b.closest("[data-exec-key]"),input=line.querySelector("[data-exec-input]"),key=line.dataset.execKey;
  if(!canEdit()||!input.checkValidity()||(input.type!=="checkbox"&&(!input.value.trim()||!Number.isFinite(Number(input.value))))){
   show("Enter a valid execution limit.",true);return;
  }
  const value=input.type==="checkbox"?input.checked:Math.round(Number(input.value)*Number(input.dataset.scale||1));
  void prepare({kind:"execution",key,value});
 });
 $("pm-lifecycle-fields").addEventListener("click",event=>{
  const button=event.target.closest("[data-lifecycle-save]");
  if(!button)return;
  const line=button.closest("[data-lifecycle-key]"),input=line.querySelector("[data-lifecycle-input]");
  const value=Number(input.value);
  if(!canEdit()||input.value.trim()===""||!Number.isSafeInteger(value)||!input.checkValidity()){show("Enter a valid idle duration in seconds.",true);return;}
  void prepare({kind:"lifecycle",key:line.dataset.lifecycleKey,value});
 });
 $("pm-confirm-pin").addEventListener("input",event=>{$("pm-confirm-apply").disabled=!/^[0-9]{4}$/.test(event.target.value)});
 async function cancel(){
  $("pm-confirm").close();
  const old=pending;pending=null;render();
  if(old)try{await request("cancel",{token:old.token});}catch{}
 }
 $("pm-confirm-cancel").addEventListener("click",()=>void cancel());
 $("pm-confirm").addEventListener("cancel",event=>{event.preventDefault();void cancel();});
 // A WebAuthn PRF vault unlocks an encrypted PIN locally after real device
 // verification; the existing gateway always checks the PIN on confirm.
 async function showDeviceConfirm(token){
  if(!supportsDeviceUnlock()||!await hasDeviceUnlock()||pending?.token!==token)return;
  $("pm-confirm-device-wrap").hidden=false;
  $("pm-confirm-device").focus({preventScroll:true});
 }
 async function applyPending(pin){
  if(!pending||working)return;
  working=true;
  try{
   const reply=await request("confirm",{token:pending.token,pin});
   pending=null;state=reply.state;$("pm-confirm").close();closeRule();render();
   show("The local gateway applied the confirmed change.");notify(reply.message||"Change confirmed.");
  }catch(error){$("pm-confirm-error").textContent=error.message;}
  finally{working=false;render();}
 }
 $("pm-confirm-device").addEventListener("click",async()=>{
  if(!pending?.requiresPin||working)return;
  const button=$("pm-confirm-device");
  button.disabled=true;$("pm-confirm-error").textContent="";
  try{
   const pin=await unlockDevicePIN();
   await applyPending(pin);
  }catch(error){$("pm-confirm-error").textContent=error.message||"Device verification failed. Enter the PIN instead.";}
  finally{button.disabled=false;}
 });
 $("pm-confirm-apply").addEventListener("click",()=>void applyPending($("pm-confirm-pin").value));
 async function syncDeviceSetup(){
  const supported=supportsDeviceUnlock();
  $("pm-device-setup").hidden=!supported;
  if(!supported)return;
  const enrolled=await hasDeviceUnlock();
  $("pm-device-status").textContent=enrolled?"Device unlock enrolled on this browser.":"Device unlock not enrolled on this browser.";
  $("pm-device-remove").hidden=!enrolled;
  $("pm-device-enroll").disabled=!state?.pinConfigured;
 }
 $("pm-device-enroll").addEventListener("click",async()=>{
  if(!state?.pinConfigured||!supportsDeviceUnlock())return;
  const pin=$("pm-pin-current").value;
  if(!/^[0-9]{4}$/.test(pin)){
   $("pm-pin-error").textContent="Enter your existing four-digit PIN above before enabling device unlock.";
   return;
  }
  const button=$("pm-device-enroll");button.disabled=true;
  $("pm-pin-error").textContent="";$("pm-device-status").textContent="Complete verification on your device…";
  try{
   await enrollDeviceUnlock(pin);
   $("pm-pin-current").value="";
   await syncDeviceSetup();
   notify("Device unlock enrolled. The gateway will still verify your PIN.");
  }catch(error){$("pm-pin-error").textContent=error.message||"Device enrollment failed.";await syncDeviceSetup();}
  finally{button.disabled=false;}
 });
 $("pm-device-remove").addEventListener("click",async()=>{
  try{await clearDeviceUnlock();await syncDeviceSetup();notify("Device unlock removed from this browser.");}
  catch(error){$("pm-pin-error").textContent=error.message;}
 });
 $("pm-pin-edit").addEventListener("click",()=>{
  $("pm-pin-current").value="";$("pm-pin-new").value="";$("pm-pin-error").textContent="";$("pm-pin-dialog").showModal();
  void syncDeviceSetup();
 });
 $("pm-pin-cancel").addEventListener("click",()=>$("pm-pin-dialog").close());
 $("pm-pin-save").addEventListener("click",async()=>{
  try{const reply=await request("set_pin",{pin:$("pm-pin-new").value,currentPin:$("pm-pin-current").value});
   state=reply;$("pm-pin-dialog").close();render();
   await clearDeviceUnlock().catch(()=>{});
   notify("Hazard PIN updated. Re-enroll device unlock if desired.");
  }catch(error){$("pm-pin-error").textContent=error.message;}
 });
 $("pm-refresh").addEventListener("click",()=>{if(!$("pm-refresh").disabled)void load();});
 // Mirror Collections' Command-Shift-F search and Control-Shift-R refresh,
 // but only while the Permissions screen is active and no editor is focused.
 window.addEventListener("keydown",event=>{
  if(event.defaultPrevented||event.isComposing||event.repeat||!event.metaKey||!event.shiftKey||event.ctrlKey||event.altKey||(event.code!=="KeyF"&&event.key?.toLowerCase()!=="f"))return;
  if(!routeActive()||root.closest(".view")?.hidden||document.querySelector("dialog[open]")||
     event.target?.closest?.('input,textarea,select,[contenteditable="true"],[role="textbox"]'))return;
  event.preventDefault();$("pm-filter").focus({preventScroll:true});
 },{capture:true});
 window.addEventListener("keydown",event=>{
  if(event.defaultPrevented||event.isComposing||event.repeat||
     !event.ctrlKey||!event.shiftKey||event.metaKey||event.altKey)return;
  if(event.code!=="KeyR"&&event.key?.toLowerCase()!=="r")return;
  if(!routeActive()||root.closest(".view")?.hidden||
     $("pm-refresh").disabled||document.querySelector("dialog[open]"))return;
  const target=event.target;
  if(target instanceof Element&&
     target.closest('input,textarea,select,[contenteditable="true"],[role="textbox"]'))return;
  event.preventDefault();
  void load();
 },{capture:true});



 document.addEventListener("keydown",event=>{
  if(!routeActive()||!event.metaKey||!event.shiftKey||event.altKey||event.key.toLowerCase()!=="n"||
     event.target.closest?.('input,textarea,select,[contenteditable="true"],[role="textbox"]')||
     root.querySelector("dialog[open]"))return;
  event.preventDefault();openRule(0);
 });
 const routeActive=()=>{
  const hash=location.hash.replace(/^#/,"").replace(/\/$/,"").toLowerCase();
  return hash?hash==="colosseum/permissions":
    location.pathname.replace(/\/+$/,"").toLowerCase()==="/app/colosseum/permissions";
 };
 window.addEventListener("hashchange",()=>{if(routeActive())void load();});
 if(routeActive())void load();

}
