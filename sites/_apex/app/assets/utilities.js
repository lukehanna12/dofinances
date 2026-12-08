import {formatWorkspaceTime} from "./workspace-nav.js";
import {createUtilityAnnotationEditor} from "./utility-editorial-ui.js?profile=v2";
/* Live Colosseum Utilities - Collections-compatible layout, explicit network I/O.
 * Only the authenticated /api/colosseum/utilities owner bridge can read data.
 * No timers, polling, simulated inventory, or background update checks.
 */
const API="/api/colosseum/utilities";
const CATALOG_API="/api/colosseum/catalog/";
const UID=/^[0-9a-f]{6}$/;
const PAGE_LEFT='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg>';
const PAGE_RIGHT='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>';
const PICK_CHECK='<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m3 8 3 3 7-7"/></svg>';
const NAME_PENCIL='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15.8 4.7 3.5 3.5M4 20l4.8-1.1L19.6 8.1a2.45 2.45 0 0 0-3.5-3.5L5.3 15.4 4 20Z"/></svg>';
const NAME_APPLY='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.4 4.4L19 7.4"/></svg>';
const NAME_CANCEL='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>';
const ICON_DOWN='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
const esc=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const clean=value=>String(value??"").trim();
const parseTags=value=>{
 if(Array.isArray(value))return value.filter(x=>typeof x==="string");
 if(typeof value!=="string")return [];
 try{const a=JSON.parse(value);return Array.isArray(a)?a.filter(x=>typeof x==="string"):[];}catch{return [];}
};
const renderTags=value=>parseTags(value).map(x=>'<span class="ut-tag">'+esc(x)+'</span>').join("");
const displayDate=date=>{const time=new Date(date);return Number.isNaN(time.valueOf())?"-":time.toLocaleString();};
const plain=value=>value==null||value===""?"-":String(value);
const FILTER_GROUPS=[
 ["routes","Route",["cloud","direct","local","ported"]],
 ["classes","Class",null],
 ["types","Type",["server","tool","resource"]],
 ["languages","Language",null],
 ["authors","Author",["self","official","third_party"]],
 ["platforms","Platform",["apple","linux","microsoft","agnostic"]],
 ["source_modes","Source mode",["remote","safe_update","manual_update","user_update"]],
 ["cardinalities","Cardinality",["solo","registry","router","index","directory"]],
 ["ecosystems","Ecosystem",null],
 ["vendors","Vendor",null],
 ["subjects","Subject",null],
 ["collections","Collection",[]]
];
export function utilityFiltersFromFields(rows){
 const result={include:{},exclude:{}};
 for(const row of rows){
  const side=row.mode,field=row.field;
  if(!["include","exclude"].includes(side)||!FILTER_GROUPS.some(x=>x[0]===field))continue;
  const vals=String(row.value||"").split(",").map(x=>x.trim()).filter(Boolean).slice(0,12);
  if(vals.length)result[side][field]=[...new Set(vals)];
 }
 return result;
}
const SIZE_FILTER_UNITS=Object.freeze({B:1,KB:1000,KiB:1024,MB:1000000,MiB:1048576,GB:1000000000,GiB:1073741824});
export function utilityNumericFilters({min="",max="",minUnit="MiB",maxUnit="MiB",stars="",match="and"}={}){
 const result={};
 if(!["and","or"].includes(match))throw Error("Choose a valid filter relationship.");
 for(const [key,value,unit,round] of [["min_size_bytes",min,minUnit,Math.ceil],["max_size_bytes",max,maxUnit,Math.floor]]){
  if(String(value).trim()==="")continue;
  if(!Object.hasOwn(SIZE_FILTER_UNITS,unit)||!/^\d+(?:\.\d+)?$|^\.\d+$/.test(String(value).trim()))throw Error("Enter a nonnegative size.");
  const n=round(Number(value)*SIZE_FILTER_UNITS[unit]);
  if(!Number.isSafeInteger(n)||n<0)throw Error("Size is outside the supported range.");
  result[key]=n;
 }
 if(result.min_size_bytes!==undefined&&result.max_size_bytes!==undefined&&result.min_size_bytes>result.max_size_bytes)throw Error("Minimum size cannot exceed maximum size.");
 if(String(stars).trim()!==""){
  const n=Number(stars);
  if(!Number.isInteger(n*2)||n<0.5||n>5)throw Error("Choose a minimum rating from 0.5 to 5 stars.");
  result.min_stars=n;
 }
 return {...result,filter_match:match};
}
export function utilityCanManage(utility){return !!utility&&UID.test(utility.uid)&&utility.enabled!==0&&["direct","cloud"].includes(utility.route);}
export function utilityCanEdit(utility){return !!utility&&UID.test(utility.uid)&&["local","cloud"].includes(utility.route)&&["safe_update","manual_update","user_update"].includes(utility.source_mode);}
// The owner bridge has a 16 KiB request bound. Pack by actual UTF-8 bytes
// and the router's candidate limit, leaving room for the signed envelope.
export function isPortedRebuild(utility){return utility?.uid==="0001a3"&&utility.route==="ported"&&utility.source_mode==="manual_update"&&utility.update_method==="manual_port_rebuild";}
export function utilityPortedRequest(ticket,operation="advance"){
 if(typeof ticket!=="string"||ticket.length>10000||!["advance","discard"].includes(operation))throw Error("Invalid ported update request.");
 return {action:"ported_rebuild",ticket,operation};
}
export function utilityUpdateRequest(tickets,continuation){
 const body={action:"apply_updates",tickets:[],...(continuation?{continuation}:{})};
 const encoder=new TextEncoder();
 for(const ticket of tickets.slice(0,30)){
  body.tickets.push(ticket);
  if(encoder.encode(JSON.stringify(body)).byteLength>15000){body.tickets.pop();break;}
 }
 if(!body.tickets.length)throw Error("The update ticket exceeds the authenticated request limit.");
 return body;
}
// Bounded line-level diff. For very large line products use a conservative
// common-prefix/suffix diff, never an unbounded quadratic allocation.
export function utilityLineDiff(before,after){
 const a=String(before??"").split("\n"),b=String(after??"").split("\n");
 let lo=0,hi=0;while(lo<a.length&&lo<b.length&&a[lo]===b[lo])lo++;
 while(hi<a.length-lo&&hi<b.length-lo&&a[a.length-1-hi]===b[b.length-1-hi])hi++;
 const x=a.slice(lo,a.length-hi),y=b.slice(lo,b.length-hi),out=[];
 const add=(kind,text)=>out.push({kind,text});for(let i=0;i<lo;i++)add("equal",a[i]);
 if((x.length+1)*(y.length+1)<=600000){
  const w=y.length+1,dp=new Uint32Array((x.length+1)*w);
  for(let i=x.length-1;i>=0;i--)for(let j=y.length-1;j>=0;j--)dp[i*w+j]=x[i]===y[j]?1+dp[(i+1)*w+j+1]:Math.max(dp[(i+1)*w+j],dp[i*w+j+1]);
  let i=0,j=0;while(i<x.length||j<y.length){if(i<x.length&&j<y.length&&x[i]===y[j]){add("equal",x[i++]);j++;}else if(i<x.length&&(j===y.length||dp[(i+1)*w+j]>=dp[i*w+j+1]))add("removed",x[i++]);else add("added",y[j++]);}
 }else{for(const line of x)add("removed",line);for(const line of y)add("added",line);}
 for(let i=a.length-hi;i<a.length;i++)add("equal",a[i]);return out;
}
export function utilityResultLabel(utility){return utility?.name||utility?.uid||"Utility";}
export function utilitySearchIndex(utility){
 return [utility.name,utility.uid,utility.description,utility.label,utility.class,utility.author,utility.platform,utility.route,
  utility.type,...parseTags(utility.languages_json),...parseTags(utility.ecosystems_json),...parseTags(utility.subjects_json)]
   .filter(Boolean).join(" ").normalize("NFKC").toLowerCase();
}
const FILE_TYPE_NAMES=Object.freeze({md:"Markdown",markdown:"Markdown",mdx:"MDX",js:"JavaScript",mjs:"JavaScript",cjs:"JavaScript",jsx:"JSX",ts:"TypeScript",mts:"TypeScript",cts:"TypeScript",tsx:"TSX",json:"JSON",jsonc:"JSON with comments",css:"CSS",scss:"SCSS",html:"HTML",htm:"HTML",xml:"XML",svg:"SVG",py:"Python",rs:"Rust",swift:"Swift",go:"Go",c:"C",h:"C header",cpp:"C++",cc:"C++",hpp:"C++ header",java:"Java",kt:"Kotlin",sh:"Shell",bash:"Shell",zsh:"Shell",yaml:"YAML",yml:"YAML",toml:"TOML",txt:"Plain text",pdf:"PDF",png:"PNG",jpg:"JPEG",jpeg:"JPEG",webp:"WebP",gif:"GIF",ico:"ICO",woff:"WOFF",woff2:"WOFF2",ttf:"TrueType font",otf:"OpenType font",zip:"ZIP",gz:"Gzip",wasm:"WebAssembly",sql:"SQL",csv:"CSV",lock:"Lockfile",makefile:"Makefile",dockerfile:"Dockerfile",license:"License",readme:"README",changelog:"Changelog"});
const FILE_PALETTE=["#eb534e","#f09748","#f8d849","#68ce67","#808080","#939393","#6aaee6","#af92d9","#4ac4b6","#e38ea5","#b6a274","#779dcd","#c67bb1","#5fb49a","#a7ad5a","#cf7f64"];
const fileTypeColor=i=>FILE_PALETTE[i]||"hsl("+((i-FILE_PALETTE.length)*137.508+22)%360+" 68% 64%)";
const FILE_BOUNDS=[0,1,1024,4096,16384,65536,262144,1048576,4194304,16777216];
export function formatUtilityBytes(value,mode="binary"){
 if(typeof value!=="number"||!Number.isFinite(value)||value<0)return "-";
 const base=mode==="decimal"?1000:1024,units=mode==="decimal"?["B","KB","MB","GB"]:["B","KiB","MiB","GiB"];
 let index=0;while(index<3&&value>=base**(index+1))index++;
 return (value/base**index).toLocaleString("en-US",{maximumFractionDigits:index?2:2})+" "+units[index];
}
export function utilityFileTypes(types){
 const totals=new Map();
 for(const {extension,count} of types||[]){
  const ext=String(extension||"").toLowerCase();
  const name=Object.hasOwn(FILE_TYPE_NAMES,ext)?FILE_TYPE_NAMES[ext]:ext?"."+ext:"No extension";
  totals.set(name,(totals.get(name)||0)+Number(count));
 }
 return [...totals].map(([name,count])=>({name,count})).sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name));
}
export function utilityFileStatsMarkup(stats,mode="binary",assetCount=null){
 const fmt=n=>formatUtilityBytes(n,mode),int=n=>Number(n).toLocaleString("en-US");
 if(!stats)return '<section class="ut-file-stats"><h3>File statistics</h3><p class="ut-stats-empty">Complete file statistics are unavailable.</p></section>';
 const count=stats.count,total=stats.total_bytes,bins=stats.bins;
 if(!Number.isSafeInteger(count)||count<0||!Number.isFinite(total)||total<0||!Array.isArray(bins)||bins.length!==10||
  bins.some(n=>!Number.isSafeInteger(n)||n<0)||bins.reduce((a,b)=>a+b,0)!==count||
  (assetCount!==null&&count!==Number(assetCount)))return '<section class="ut-file-stats"><h3>File statistics</h3><p class="ut-stats-empty">Complete file statistics are unavailable.</p></section>';
 const types=utilityFileTypes(stats.types);
 if(types.some(t=>!Number.isSafeInteger(t.count)||t.count<=0)||types.reduce((n,t)=>n+t.count,0)!==count)return '<section class="ut-file-stats"><h3>File statistics</h3><p class="ut-stats-empty">Complete file statistics are unavailable.</p></section>';
 const toggle='<div class="ut-stats-units" role="group" aria-label="File size units">'+
  [["binary","KiB / MiB / GiB"],["decimal","KB / MB / GB"]].map(([value,label])=>'<button type="button" data-ut-unit="'+value+'" aria-pressed="'+String(mode===value)+'">'+label+'</button>').join("")+'</div>';
 const summary='<div class="ut-stats-head"><h3>File statistics</h3>'+toggle+'</div><div class="ut-stats-summary"><div><span>Number of files</span><strong>'+int(count)+'</strong></div><div><span>Total size</span><strong title="'+int(total)+' B">'+esc(fmt(total))+'</strong></div></div>';
 if(!count)return '<section class="ut-file-stats">'+summary+'<p class="ut-stats-empty">No linked files in this catalog manifest. Unlisted provider files are not measured.</p></section>';
 const max=Math.max(...bins,1);
 const columns=bins.map((n,i)=>{
  const label=i===0?"0 B":i===9?fmt(FILE_BOUNDS[i])+"+":fmt(FILE_BOUNDS[i])+" to <"+fmt(FILE_BOUNDS[i+1]);
  const short=i===0?"0 B":i===9?fmt(FILE_BOUNDS[i])+"+":"<"+fmt(FILE_BOUNDS[i+1]);
  return '<div class="ut-stats-column" role="img" aria-label="'+esc(label+": "+int(n)+" files")+'" title="'+esc(label+": "+int(n)+" files")+'"><div class="ut-stats-slot"><span class="ut-stats-bar" style="--ut-bar-height:'+(100*n/max)+'%"></span><span class="ut-stats-bar-value" style="--ut-bar-height:'+(100*n/max)+'%">'+int(n)+'</span></div><span class="ut-stats-bin">'+esc(short)+'</span></div>';
 }).join("");
 const readings=[["Mean",stats.mean_bytes],["Median",stats.median_bytes],["High",stats.high_bytes],["Low",stats.low_bytes]].map(([name,n])=>'<div><span>'+name+'</span><strong>'+esc(fmt(n))+'</strong></div>').join("");
 let cumulative=0;
 const slices=types.map((type,i)=>{const start=cumulative; cumulative+=type.count/count*100;return fileTypeColor(i)+" "+start+"% "+(i===types.length-1?100:cumulative)+"%";});
 const key=types.map((type,i)=>'<div class="ut-stats-key"><span class="ut-stats-dot" style="--ut-type-color:'+fileTypeColor(i)+'" aria-hidden="true"></span><span>'+esc(type.name)+'</span><strong>'+int(type.count)+' <small>('+ (100*type.count/count).toLocaleString("en-US",{maximumFractionDigits:1})+'%)</small></strong></div>').join("");
 return '<section class="ut-file-stats">'+summary+
  '<div class="ut-stats-chart"><h4>File size distribution</h4><p class="ut-stats-caption">Files per size range</p><div class="ut-stats-scroll"><div class="ut-stats-plot">'+columns+'</div></div><div class="ut-stats-readings">'+readings+'</div></div>'+
  '<div class="ut-stats-chart"><h4>File types</h4><p class="ut-stats-caption">Proportion by number of files</p><div class="ut-stats-pie-layout"><div class="ut-stats-pie" role="img" aria-label="File type distribution; counts and percentages in the key" style="background:conic-gradient('+slices.join(",")+')"></div><div class="ut-stats-legend" aria-label="File type key">'+key+'</div></div></div><p class="ut-stats-caption">Based on all linked catalog files, not downloaded assets or unlisted local provider files.</p></section>';
}
const b64bytes=bytes=>{
 let result="";
 for(let i=0;i<bytes.length;i+=8192)result+=String.fromCharCode(...bytes.subarray(i,i+8192));
 return btoa(result);
};
export function initColosseumUtilities(){
 const root=document.getElementById("ut-root");
 if(!root||root.dataset.ready==="true")return;
 root.dataset.ready="true";
 const $=id=>root.querySelector("#"+id);
 const elements={
  summary:$("ut-summary"),summaryValue:$("ut-summary").querySelector(".ut-summary-value"),status:$("ut-status"),layout:$("ut-layout"),
  list:$("ut-list"),inspector:$("ut-inspector"),pages:$("ut-pages"),count:$("ut-count"),
  query:$("ut-search"),submit:$("ut-search-submit"),filters:$("ut-filters"),
  fields:$("ut-filter-fields"),filterToggle:$("ut-filter-toggle"),clear:$("ut-filters-clear"),
  sort:$("ut-sort"),refresh:$("ut-refresh"),updateResults:$("ut-update-results"),updateCheck:$("ut-update-check"),updateExit:$("ut-update-exit"),updateSelection:$("ut-update-selection"),selectAll:$("ut-select-all"),deselectAll:$("ut-deselect-all"),updateAll:$("ut-update-all"),updateConfirm:$("ut-update-confirm"),updateConfirmCopy:$("ut-update-confirm-copy"),updateConfirmYes:$("ut-update-confirm-yes"),updateConfirmNo:$("ut-update-confirm-no"),
  add:$("ut-add"),edit:$("ut-edit"),select:$("ut-select"),editor:$("ut-editor"),
  editorTitle:$("ut-editor-title"),editorCopy:$("ut-editor-copy"),editorFields:$("ut-editor-fields"),
  editorForm:$("ut-editor-form"),editorError:$("ut-editor-error"),
  plan:$("ut-editor-plan"),publish:$("ut-editor-publish"),editorCancel:$("ut-editor-cancel"),
  assets:$("ut-assets-section"),files:$("ut-files"),existingFiles:$("ut-existing-files"),
  deleteDialog:$("ut-delete-dialog"),deleteCopy:$("ut-delete-copy"),
  deleteInput:$("ut-delete-confirm"),deleteError:$("ut-delete-error"),
  deletePlan:$("ut-delete-plan"),deletePublish:$("ut-delete-publish"),deleteCancel:$("ut-delete-cancel")
 };
 const s={utilities:[],page:0,cursors:[null],nextCursor:null,loaded:false,loading:false,working:false,
  activeUid:null,detail:null,detailError:null,detailCache:new Map(),detailSeq:0,requestSeq:0,
  sort:"name_asc",query:"",include:{},exclude:{},collectionChoices:null,collectionChoicePending:false,pageSize:25,total:null,updatedAt:null,selectionMode:false,
  selection:new Set(),selectionTransitioning:false,editMode:false,editTransitioning:false,updateMode:false,updateTickets:new Map(),updateContinuations:new Map(),updateFailures:new Map(),portedBuilds:new Map(),pendingUpdates:[],
   renamingUid:null,renameInitial:"",renameDrafts:new Map(),editorMode:"add",editorItem:null,planned:null,pendingDelete:null,
  fileOffset:0,fileUnits:"binary",numericFilters:{filter_match:"and"}};
 const numericActive=()=>["min_size_bytes","max_size_bytes","min_stars"].some(key=>s.numericFilters[key]!==undefined);
 const selectedUtility=()=>s.utilities.find(x=>x.uid===s.activeUid)||null;
 const report=(message,error=false)=>{elements.status.textContent=message||"";elements.status.dataset.error=error?"true":"false";};
 const actionError=error=>{
  const text=String(error?.message||error||"Unable to complete the requested action.");
  report(text,true);
  if(/sign.in|owner|Cloudflare|authoriz|403|401/i.test(text)){
   const link=document.createElement("a");link.href="/api/colosseum/connect?return=utilities";
   link.textContent=" Reauthorize Colosseum";link.style.textDecoration="underline";elements.status.append(link);
  }
 };
 async function fetchJSON(path,body){
  const response=await fetch(path,{method:"POST",credentials:"same-origin",cache:"no-store",
   headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify(body)});
  if(!(response.headers.get("Content-Type")||"").includes("application/json"))
   throw Error("Colosseum owner authorization is required.");
  const payload=await response.json();
  if(!response.ok||payload?.error)throw Error(payload?.error||"Request failed (HTTP "+response.status+").");
  return payload;
 }
 const api=payload=>fetchJSON(API,payload);
 const mutation=(kind,payload)=>fetchJSON(CATALOG_API+kind,payload);
 // Single owner request and in-memory cache update: never refetch the entire page.
 createUtilityAnnotationEditor({root,api,
  getUtility:uid=>s.detail?.utility?.uid===uid?s.detail.utility:s.utilities.find(x=>x.uid===uid),
  updated:(uid,fields)=>{
   s.utilities=s.utilities.map(utility=>utility.uid===uid?{...utility,...fields}:utility);
   if(s.detail?.utility?.uid===uid)s.detail={...s.detail,utility:{...s.detail.utility,...fields}};
   const detail=s.detailCache.get(uid);
   if(detail?.utility)s.detailCache.set(uid,{...detail,utility:{...detail.utility,...fields}});
   renderList();if(s.activeUid)renderDetail();
  },
  report
 });
 function busy(value){
  s.working=value;
  root.querySelectorAll('[data-ut-apply]').forEach(button=>button.disabled=value||s.selectionMode);
  elements.updateCheck.disabled=value||s.editMode||s.selectionTransitioning||s.editTransitioning;elements.updateExit.disabled=value;
  elements.updateAll.disabled=value||!s.selection.size;elements.selectAll.disabled=value||!s.utilities.length;elements.deselectAll.disabled=value||!s.selection.size;
  elements.add.disabled=value||s.updateMode||s.editMode||s.selectionMode||s.editTransitioning||s.selectionTransitioning;
  elements.edit.disabled=value||s.updateMode||s.selectionMode||s.editTransitioning||s.selectionTransitioning;
  elements.select.disabled=value||s.editMode||s.editTransitioning||s.selectionTransitioning;
  elements.refresh.disabled=value||s.updateMode;
  elements.sort.disabled=value||s.updateMode||s.editMode||s.selectionMode;
  elements.query.disabled=value||s.updateMode||s.editMode||s.selectionMode;
  elements.submit.disabled=value||s.updateMode||s.editMode||s.selectionMode;
  elements.filterToggle.disabled=value||s.updateMode||s.editMode||s.selectionMode;
 }
 // Share Collections' geometry-measured, non-jumping two-ring loading state.
 function measureSummaryDivider(){
  const value=elements.summaryValue,text=value.firstChild;
  const index=text?.nodeType===3?text.textContent.indexOf(" / "):-1;
  if(index<0||!value.getClientRects().length)return;
  const range=document.createRange(),origin=value.getBoundingClientRect().left;
  range.setStart(text,index);range.setEnd(text,index+3);
  const group=range.getBoundingClientRect();
  range.setStart(text,index+1);range.setEnd(text,index+2);
  const slash=range.getBoundingClientRect();
  const font=parseFloat(getComputedStyle(elements.summary).fontSize);
  if(!(font>0&&group.width>0&&slash.width>0))return;
  elements.summary.style.setProperty("--ut-summary-group-start",((group.left-origin)/font).toFixed(5)+"em");
  elements.summary.style.setProperty("--ut-summary-group-end",((group.right-origin)/font).toFixed(5)+"em");
  elements.summary.style.setProperty("--ut-summary-slash-left",((slash.left-origin)/font).toFixed(5)+"em");
 }
 function setSummaryLoading(value){
  // Once the route is visible, measure the placeholder before the first fetch;
  // Collections uses the same actual-font geometry to center both rings.
  if(value)measureSummaryDivider();
  elements.summary.classList.toggle("ut-summary-loading",value);
  elements.summary.setAttribute("aria-busy",String(value));
  elements.list.classList.toggle("ut-list-loading",value);
  elements.list.setAttribute("aria-busy",String(value));
  elements.refresh.setAttribute("aria-busy",String(value));
 }
 function summary(){
  elements.summaryValue.textContent="TOTAL "+(s.total??"-")+" / UPDATED "+
   (s.updatedAt?formatWorkspaceTime(s.updatedAt,{hour12:true}):"-");
  measureSummaryDivider();
 }
 function skeletons(){
  elements.list.innerHTML=Array.from({length:s.pageSize},(_,i)=>
   '<article class="ut-skeleton" aria-hidden="true"><div class="ut-skeleton-row">'+
   '<span class="ut-skeleton-number">'+String(s.page*s.pageSize+i+1).padStart(2,"0")+'</span>'+
   '<span class="ut-skeleton-copy"><span class="ut-skeleton-bar site-skeleton" data-slot="skeleton"></span>'+
   '<span class="ut-skeleton-sub"><span class="ut-skeleton-uid site-skeleton" data-slot="skeleton"></span>'+
   '<span class="ut-skeleton-separator"> - </span>'+
   '<span class="ut-skeleton-class site-skeleton" data-slot="skeleton"></span></span></span></div></article>').join("");
 }
 function rowsMarkup(){
  if(!s.utilities.length)return '<p class="ut-empty">'+(s.updateMode?"No verified updates available.":s.query||Object.keys(s.include).length||Object.keys(s.exclude).length||numericActive()?
   "No catalog utilities match these search and filter conditions.":"No utilities were returned by the live catalog.")+'</p>';
  return s.utilities.map((utility,i)=>{
   const title=esc(plain(utility.name)),uid=esc(utility.uid);
   const nameDraft=s.renameDrafts.get(utility.uid)?.name??utility.name;
   const name=esc(nameDraft),selected=s.selection.has(utility.uid),editable=utilityCanEdit(utility);
   const pickInactive=s.selectionMode&&!(s.updateMode&&isPortedRebuild(utility))?'':' disabled tabindex="-1" aria-hidden="true"';
   const editInactive=s.editMode&&editable?'':' disabled tabindex="-1" aria-hidden="true"';
   return '<article class="ut-row" data-ut-uid="'+uid+'">'+
    '<button type="button" class="ut-row-main" data-ut-open="'+uid+'" aria-expanded="false" aria-controls="ut-panel-'+uid+'"'+(s.editMode||s.selectionMode?' disabled tabindex="-1"':'')+'>'+
    '<span class="ut-row-number">'+String(s.page*s.pageSize+i+1).padStart(2,"0")+'</span>'+
    '<span class="ut-route-icon" data-route="'+esc(utility.route||"unknown")+'" aria-label="'+esc(plain(utility.route))+' utility" role="img"></span>'+
    '<span class="ut-row-copy"><span class="ut-row-title">'+
    '<span class="ut-title-measure" aria-hidden="true">'+title+'</span>'+
    '<span class="ut-title-compact" aria-hidden="true">'+title+'</span>'+
    '<span class="ut-title-expanded">'+title+'</span></span>'+
    '<span class="ut-row-sub"><span class="ut-row-uid">'+uid+'</span><span class="ut-row-separator"> - </span><span class="ut-row-class">'+esc(plain(utility.class))+'</span></span></span>'+
    '<span class="ut-chevron">'+ICON_DOWN+'</span></button>'+
    (s.updateMode?'<button type="button" class="ut-small-button ut-row-update" data-ut-apply="'+uid+'"'+(s.working||s.selectionMode?' disabled':'')+'>Update</button>':'')+
    '<button type="button" class="ut-row-pick" data-ut-pick="'+uid+'" aria-label="'+(selected?'Deselect ':'Select ')+title+'" aria-pressed="'+String(selected)+'"'+pickInactive+'><span class="ut-select-bubble" aria-hidden="true">'+PICK_CHECK+'</span></button>'+
    '<span class="ut-name-field" data-ut-name-field="'+uid+'">'+
     '<span class="ut-name-editor"><span class="ut-name-measure" aria-hidden="true">'+(name||' ')+'</span>'+
     '<input class="ut-inline-name" type="text" data-ut-name="'+uid+'" value="'+name+'" aria-label="Rename '+title+'" maxlength="200" autocomplete="off" spellcheck="false" disabled tabindex="-1" aria-hidden="true">'+
     '<span class="ut-name-underline" aria-hidden="true"></span></span>'+
     (editable?'<button class="ut-name-pencil" type="button" data-ut-start-rename="'+uid+'" aria-label="Rename '+title+'"'+editInactive+'>'+NAME_PENCIL+'</button>':'')+
     '<span class="ut-name-actions" hidden><button class="ut-name-confirm" type="button" data-ut-confirm-rename="'+uid+'" aria-label="Apply name change">'+NAME_APPLY+'</button>'+
     '<button class="ut-name-cancel" type="button" data-ut-cancel-rename="'+uid+'" aria-label="Cancel name change">'+NAME_CANCEL+'</button></span></span>'+
    '<div class="ut-row-panel" id="ut-panel-'+uid+'" role="region" aria-hidden="true"><div class="ut-row-panel-inner">'+
    '<p class="ut-row-description">'+esc(s.updateMode?(s.updateFailures.get(utility.uid)||("Target: "+utility.observed_revision)):utility.description||"Description pending source review")+'</p>'+
    '<div class="ut-mobile-detail" data-ut-mobile></div></div></div></article>';
  }).join("");
 }

 // Matching Collections' transient edit/select modes: neither mode changes
 // persisted data until the owner explicitly finishes an edit.
 const modeLabel=(button,label,id)=>{
  button.setAttribute("aria-label",label);
  button.setAttribute("aria-pressed",String(id==="edit"?s.editMode:s.selectionMode));
  const target=root.querySelector("#ut-"+id+"-tooltip-label");
  if(target)target.textContent=label;
 };
 function syncModes(){
  root.classList.toggle("ut-editing",s.editMode);
  root.classList.toggle("ut-selecting",s.selectionMode);
  root.classList.toggle("ut-updates",s.updateMode);
  elements.updateExit.hidden=!s.updateMode;elements.updateSelection.hidden=!(s.updateMode&&s.selectionMode);
  elements.updateCheck.setAttribute("aria-pressed",String(s.updateMode));
  modeLabel(elements.edit,s.editMode?"Done editing utilities":"Edit utilities","edit");
  modeLabel(elements.select,s.selectionMode?"Cancel selection":"Select utilities","select");
  busy(s.working);
  for(const row of elements.list.querySelectorAll(".ut-row")){
   const uid=row.dataset.utUid,editable=utilityCanEdit(s.utilities.find(x=>x.uid===uid));
   const main=row.querySelector(".ut-row-main");
   if(main){main.disabled=s.editMode||s.selectionMode||s.editTransitioning||s.selectionTransitioning;main.tabIndex=main.disabled?-1:0;}
   const pick=row.querySelector(".ut-row-pick");
   if(pick){
    pick.disabled=!s.selectionMode||s.selectionTransitioning||s.working||s.updateMode&&isPortedRebuild(s.utilities.find(u=>u.uid===uid));
    pick.tabIndex=pick.disabled?-1:0;
    if(pick.disabled)pick.setAttribute("aria-hidden","true");else pick.removeAttribute("aria-hidden");
    const chosen=s.selection.has(uid);
    pick.setAttribute("aria-pressed",String(chosen));
    pick.setAttribute("aria-label",(chosen?"Deselect ":"Select ")+(s.utilities.find(x=>x.uid===uid)?.name||uid));
   }
   const pencil=row.querySelector(".ut-name-pencil");
   if(pencil){
    pencil.disabled=!s.editMode||!editable||s.editTransitioning||s.working;
    pencil.tabIndex=pencil.disabled?-1:0;
    if(pencil.disabled)pencil.setAttribute("aria-hidden","true");else pencil.removeAttribute("aria-hidden");
   }
   const input=row.querySelector(".ut-inline-name");
   if(input){
    input.disabled=s.renamingUid!==uid||!s.editMode||s.editTransitioning||s.working;
    input.tabIndex=input.disabled?-1:0;
    if(input.disabled)input.setAttribute("aria-hidden","true");else input.removeAttribute("aria-hidden");
   }
   if(s.editMode)sizeInlineName(row.querySelector(".ut-name-field"));
  }
 }
 function sizeInlineName(field){
  const input=field?.querySelector(".ut-inline-name"),measure=field?.querySelector(".ut-name-measure");
  if(!input||!measure)return;
  measure.textContent=input.value||" ";
  const width=Math.ceil(measure.getBoundingClientRect().width+3);
  field.style.setProperty("--ut-inline-name-width",Math.max(24,Math.min(width,Math.max(24,field.clientWidth-75)))+"px");
 }
 function finishInlineRename(restore=false){
  if(!s.renamingUid)return true;
  const uid=s.renamingUid,field=elements.list.querySelector('[data-ut-name-field="'+uid+'"]');
  const input=field?.querySelector(".ut-inline-name");
  const name=restore?s.renameInitial:clean(input?.value).normalize("NFKC").replace(/\s+/gu," ");
  if(!restore&&(!name||name.length>200)){report("A utility name must be 1–200 characters.",true);return false;}
  const utility=s.utilities.find(x=>x.uid===uid);
  if(utility&&!restore){
   if(name!==utility.name)s.renameDrafts.set(uid,{name,base:{uid,revision:utility.revision,updated_at:utility.updated_at,name:utility.name}});
   else s.renameDrafts.delete(uid);
  }
  if(input)input.value=restore?s.renameInitial:name;
  s.renamingUid=null;s.renameInitial="";
  field?.classList.remove("ut-renaming","ut-underline-extended");
  const actions=field?.querySelector(".ut-name-actions");if(actions)actions.hidden=true;
  const pencil=field?.querySelector(".ut-name-pencil");if(pencil)pencil.hidden=false;
  syncModes();return true;
 }
 function startInlineRename(uid){
  if(!s.editMode||s.editTransitioning||s.working)return;
  const utility=s.utilities.find(x=>x.uid===uid);
  if(!utilityCanEdit(utility))return;
  if(s.renamingUid===uid)return;
  if(!finishInlineRename())return;
  const field=elements.list.querySelector('[data-ut-name-field="'+uid+'"]');
  const input=field?.querySelector(".ut-inline-name"),actions=field?.querySelector(".ut-name-actions");
  if(!input||!actions)return;
  s.renamingUid=uid;s.renameInitial=input.value;
  actions.hidden=false;
  field.querySelector(".ut-name-pencil").hidden=true;
  field.classList.add("ut-renaming");
  syncModes();sizeInlineName(field);
  const underline=field.querySelector(".ut-name-underline");
  void underline.offsetWidth;
  field.classList.add("ut-underline-extended");
  input.focus({preventScroll:true});input.setSelectionRange(input.value.length,input.value.length);
 }
 // Native animation completion, not a timer or a polling loop.
 async function waitForMotion(node,property){
  if(!node||window.matchMedia("(prefers-reduced-motion: reduce)").matches)return;
  void getComputedStyle(node).opacity;
  const animations=node.getAnimations().filter(x=>x.transitionProperty===property||x.animationName===property);
  if(animations.length)await Promise.allSettled(animations.map(x=>x.finished));
 }
 async function closeExpandedForMode(){
  const panel=elements.list.querySelector(".ut-row.ut-active .ut-row-panel");
  if(!panel)return;
  s.activeUid=null;s.detail=null;s.detailError=null;++s.detailSeq;
  syncActive();
  await waitForMotion(panel,"grid-template-rows");
 }
 async function enterSelectMode(){
  if(s.selectionMode||s.selectionTransitioning||s.editMode||s.editTransitioning||s.working||!s.loaded)return;
  s.selectionTransitioning=true;syncModes();
  await closeExpandedForMode();
  if(root.closest(".view")?.hidden){s.selectionTransitioning=false;syncModes();return;}
  s.selection.clear();s.selectionMode=true;
  root.classList.add("ut-entering-selection");syncModes();
  await waitForMotion(elements.list.querySelector(".ut-row-pick"),"ut-pick-enter-right");
  root.classList.remove("ut-entering-selection");s.selectionTransitioning=false;syncModes();
 }
 async function exitSelectMode(){
  if(!s.selectionMode||s.selectionTransitioning)return;
  s.selectionTransitioning=true;s.selectionMode=false;
  root.classList.add("ut-leaving-selection");syncModes();
  await waitForMotion(elements.list.querySelector(".ut-row-pick"),"ut-pick-exit-left");
  root.classList.remove("ut-leaving-selection");s.selection.clear();
  s.selectionTransitioning=false;syncModes();
 }
 function toggleSelectMode(){if(s.selectionMode)void exitSelectMode();else void enterSelectMode();}
 function toggleRowPick(uid){
  if(!s.selectionMode||s.selectionTransitioning||s.working||!s.utilities.some(x=>x.uid===uid))return;
  if(s.selection.has(uid))s.selection.delete(uid);else s.selection.add(uid);
  syncModes();
 }
 async function enterEditMode(){
  if(s.editMode||s.editTransitioning||s.selectionMode||s.selectionTransitioning||s.working||!s.loaded)return;
  s.editTransitioning=true;syncModes();
  await closeExpandedForMode();
  if(root.closest(".view")?.hidden){s.editTransitioning=false;syncModes();return;}
  s.editMode=true;root.classList.add("ut-entering-edit");syncModes();
  await waitForMotion(elements.list.querySelector(".ut-name-field"),"ut-name-enter-right");
  root.classList.remove("ut-entering-edit");s.editTransitioning=false;syncModes();
 }
 async function exitEditMode(){
  if(!s.editMode||s.editTransitioning||s.working||!finishInlineRename())return;
  const changes=[...s.renameDrafts.values()].filter(x=>x.name!==x.base.name);
  if(changes.length){
   busy(true);report("Saving "+changes.length+" utility name"+(changes.length===1?"":"s")+"…");
   try{
    for(const change of changes){
     const body={uid:change.base.uid,phase:"plan",record:{name:change.name},
      expected_revision:change.base.revision,expected_updated_at:change.base.updated_at};
     const plan=await mutation("update",body);
     if(!plan?.manifest_digest)throw Error("Colosseum did not confirm the rename plan for "+change.base.uid);
     const result=await mutation("update",{...body,phase:"publish"});
     if(result?.phase!=="complete")throw Error("Rename requires manual reconciliation for "+change.base.uid+
      (result?.mutation_id?" ("+result.mutation_id+")":""));
     s.renameDrafts.delete(change.base.uid);
    }
   }catch(error){actionError(error);busy(false);syncModes();return;}
   busy(false);
  }
  s.editTransitioning=true;s.editMode=false;
  root.classList.add("ut-leaving-edit");syncModes();
  await waitForMotion(elements.list.querySelector(".ut-name-field"),"ut-name-exit-left");
  root.classList.remove("ut-leaving-edit");
  s.editTransitioning=false;s.renameDrafts.clear();syncModes();
  if(changes.length)void loadPage(0,null);
 }
 function toggleEditMode(){if(s.editMode)void exitEditMode();else void enterEditMode();}
 function syncActive(){
  elements.layout.classList.toggle("ut-open",!!s.activeUid);
  elements.inspector.setAttribute("aria-hidden",String(!s.activeUid));
  elements.inspector.classList.toggle("ut-empty",!s.activeUid);
  for(const el of elements.list.querySelectorAll(".ut-row")){
   const open=el.dataset.utUid===s.activeUid;
   el.classList.toggle("ut-active",open);
   el.querySelector(".ut-row-main")?.setAttribute("aria-expanded",String(open));
   el.querySelector(".ut-row-panel")?.setAttribute("aria-hidden",String(!open));
  }
  syncModes();
 }
 const metadata=(name,value)=>'<div><dt>'+esc(name)+'</dt><dd>'+esc(plain(value))+'</dd></div>';
 const tagSection=(label,tags)=>{
  const content=renderTags(tags);
  return content?'<section class="ut-card-section"><h3>'+esc(label)+'</h3><div class="ut-tag-list">'+content+'</div></section>':"";
 };
 function itemCard(){
  if(s.updateMode)return updateCard();
  const utility=s.detail?.utility||selectedUtility();
  if(!utility)return "";
  if(s.detailError)return '<section class="ut-card" role="alert"><p>'+esc(s.detailError)+'</p></section>';
  if(!s.detail||s.detail.utility?.uid!==utility.uid)
   return '<section class="ut-card" role="status"><p>Loading live utility details…</p></section>';
  const rows=[
   ["UID",utility.uid],["Enabled",utility.enabled===0?"No":"Yes"],["Route",utility.route],["Class",utility.class],["Type",utility.type],
   ["Cardinality",utility.cardinality],["Platform",utility.platform],
   ["Source mode",utility.source_mode],["Edited",utility.edited?"Yes":"No"],["Revision",utility.revision],["Created",displayDate(utility.source_created_at)],
   ["Last updated",displayDate(utility.updated_at)],["Runtime",utility.runtime],["Assets",String(s.detail.asset_count??0)]
  ];
  const url=(()=>{try{const u=new URL(utility.reference);return ["https:","http:"].includes(u.protocol)?u.href:null;}catch{return null;}})();
  const files=(s.detail.files||[]).map(f=>'<div class="ut-file"><code>'+esc(f.relative_path)+'</code>'+
   '<small>'+Number(f.size_bytes||0).toLocaleString()+' bytes</small></div>').join("");
  const canEdit=utilityCanEdit(utility),canRemove=utilityCanManage(utility);
  const notes=typeof utility.notes==="string"?utility.notes:"";
  const rating=typeof utility.rating==="number"?utility.rating:null;
  const description=typeof utility.description==="string"&&utility.description?utility.description:null;
  const editorialSection='<section class="ut-card-section ut-editorial-section"><h3>Description</h3>'+
   '<p class="ut-verified-description'+(description?'':' ut-editorial-pending')+'">'+
    esc(description||"Pending direct source review; no unverified summary has been assigned.")+'</p>'+
   '<h3>Notes <span class="ut-editorial-optional">optional - 100 characters</span></h3>'+
   '<p class="ut-editorial-note">'+esc(notes||"No notes yet.")+'</p>'+
   '<h3>Rating <span class="ut-editorial-optional">optional - 0.5–5 stars</span></h3>'+
   '<p class="ut-editorial-rating">'+esc(rating===null?"Not rated":rating.toFixed(1)+" / 5")+'</p>'+
   '<button type="button" class="ut-small-button" data-ut-edit-annotation="'+esc(utility.uid)+'">Edit description, notes &amp; rating</button>'+
   '</section>';
  const linked=Array.isArray(s.detail.collection_names)?s.detail.collection_names:[];
  const collectionSection='<section class="ut-card-section"><h3>Collections</h3>'+
    (linked.length?'<div class="ut-tag-list">'+linked.map(name=>'<span class="ut-tag">'+esc(name)+'</span>').join("")+'</div>':
     '<p>Not a direct member of any collection.</p>')+'</section>';
  const authorLabel=plain(utility.author).replaceAll("_"," ").replace(/(^| )[a-z]/g,ch=>ch.toUpperCase());
  return '<section class="ut-card" aria-label="'+esc(utility.name)+' details>'+
   '<div class="ut-card-header"><div><p class="ut-overline">'+esc(plain(utility.route))+' UTILITY</p>'+
   '<h2>'+esc(utility.name)+'</h2></div><span class="ut-card-badges">'+
   '<span class="ut-tag ut-author-badge">'+esc(authorLabel)+'</span>'+
   '<span class="ut-tag">#'+esc(utility.uid)+'</span></span></div>'+
   editorialSection+'<section class="ut-card-section"><h3>Catalog label</h3><p>'+esc(plain(utility.label))+'</p></section>'+
   '<dl class="ut-meta">'+rows.map(([k,v])=>metadata(k,v)).join("")+'</dl>'+
   tagSection("Languages",utility.languages_json)+tagSection("Ecosystems",utility.ecosystems_json)+
   tagSection("Vendors",utility.vendors_json)+tagSection("Subjects",utility.subjects_json)+collectionSection+
   '<section class="ut-card-section"><h3>Source & dependencies</h3>'+
   (url?'<p><a href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">'+esc(url)+'</a></p>':
      '<p>'+esc(plain(utility.reference))+'</p>')+
   '<p>'+esc(plain(utility.dependencies))+'</p></section>'+
   utilityFileStatsMarkup(s.detail.file_statistics,s.fileUnits,s.detail.asset_count??null)+
   '<section class="ut-card-section"><h3>Static assets - '+Number(s.detail.asset_count||0)+'</h3>'+
   (files||'<p>No linked static assets.</p>')+
   (s.detail.files_has_more?'<button type="button" class="ut-small-button" data-ut-more-files>Load more assets</button>':"")+
   '</section>'+
   '<section class="ut-card-section"><h3>Management</h3><div class="ut-card-actions">'+
   (canEdit?'<button type="button" class="ut-small-button" data-ut-edit="'+esc(utility.uid)+'">Edit utility</button>':'')+
   (canRemove?'<button type="button" class="ut-small-button" data-ut-remove="'+esc(utility.uid)+'">Remove utility</button>':'')+
   (!canEdit&&!canRemove?'<p>Source edits are available for local/cloud safe, manual and user update modes only.</p>':'')+
   '</div>'+
   (canEdit&&url&&new URL(url).hostname==="github.com"?'<div class="ut-exact-version"><label>Use an exact Git commit SHA<input type="text" data-ut-target-revision maxlength="40" autocomplete="off" spellcheck="false" placeholder="40-character commit SHA"></label><button type="button" class="ut-small-button" data-ut-version="'+esc(utility.uid)+'">Review version</button></div>':'')+
   '</section></section>';
 }
 function renderDetail(){
  // Keep the outgoing card mounted during the CSS exit transition.
  if(!s.activeUid)return;
  const card=itemCard();elements.inspector.innerHTML=card;
  elements.list.querySelectorAll("[data-ut-mobile]").forEach(el=>{
   if(el.closest(".ut-row")?.dataset.utUid===s.activeUid){
    el.innerHTML=card;
    el.classList.toggle("ut-detail-ready",!!s.detail&&!s.detailError&&s.detail.utility?.uid===s.activeUid);
   }
   else if(el.innerHTML)el.replaceChildren();
  });
 }
 function renderList(){
  elements.list.innerHTML=rowsMarkup();elements.list.setAttribute("aria-busy","false");
  if(s.updateMode){elements.count.textContent=s.utilities.length+" available update"+(s.utilities.length===1?"":"s");elements.pages.replaceChildren();syncActive();renderDetail();syncModes();return;}
  const unfiltered=!s.query&&!Object.keys(s.include).length&&!Object.keys(s.exclude).length&&!numericActive();
  const pages=unfiltered&&Number.isSafeInteger(s.total)?Math.max(1,Math.ceil(s.total/s.pageSize)):
   Math.max(1,s.page+1+(s.nextCursor?1:0));
  const current=s.page+1,first=s.page*s.pageSize+1;
  elements.count.textContent=unfiltered&&Number.isSafeInteger(s.total)?
   (s.total?first+"–"+Math.min(first+s.utilities.length-1,s.total)+" of "+s.total:"0 of 0"):
   (s.utilities.length?first+"–"+(first+s.utilities.length-1)+(s.nextCursor?" matching - more available":" matching"):"0 matching utilities");
  if(pages===1)elements.pages.replaceChildren();
  else{
   const from=Math.max(1,Math.min(current-2,pages-4)),to=Math.min(pages,from+4);
   const numbers=new Set([1,pages]);for(let p=from;p<=to;p++)numbers.add(p);
   let previous=0;
   const cells=[...numbers].sort((x,y)=>x-y).map(n=>{
    const dots=n>previous+1?'<span class="ut-page-gap" aria-hidden="true">…</span>':'';
    previous=n;
    return dots+'<button class="ut-page" type="button" data-ut-page="'+n+'" aria-label="Page '+n+'"'+(current===n?' aria-current="page"':'')+'>'+n+'</button>';
   }).join("");
   elements.pages.innerHTML='<button class="ut-page" type="button" data-ut-page="prev" aria-label="Previous utilities page"'+(current===1?' disabled':'')+'>'+PAGE_LEFT+'</button>'+
    cells+'<button class="ut-page" type="button" data-ut-page="next" aria-label="Next utilities page"'+(current===pages?' disabled':'')+'>'+PAGE_RIGHT+'</button>';
  }
  syncActive();renderDetail();
 }
 async function loadPage(index=0,cursor=null){
  if(s.updateMode)return false;
  const serial=++s.requestSeq;
  s.loading=true;busy(true);
  if(!s.loaded)skeletons();
  setSummaryLoading(true);
  report("");
  try{
   const query=clean(elements.query.value).slice(0,160);
   const args={action:"list",query,sort:elements.sort.value,page_size:s.pageSize,
    include:s.include,exclude:s.exclude,...s.numericFilters,...(index>0?{offset:index*s.pageSize}:{})};
   const result=await api(args);if(serial!==s.requestSeq)return;
   if(!Array.isArray(result.utilities))throw Error("The catalog returned an unexpected listing.");
   s.utilities=result.utilities.filter(x=>UID.test(x?.uid));s.detailCache.clear();s.page=index;
   s.query=query;s.sort=args.sort;s.nextCursor=result.next_cursor||null;
   if(Number.isSafeInteger(result.total_utilities)&&result.total_utilities>=0)s.total=result.total_utilities;
   s.updatedAt=new Date();s.revision=result.catalog_revision||"-";s.loaded=true;
   s.activeUid=null;s.detail=null;s.detailError=null;s.detailSeq++;
   // Preserve transient selections and rename drafts when changing pages.
   // Neither is persisted until the owner confirms the operation.
   summary();renderList();report("");return true;
  }catch(error){if(serial===s.requestSeq){actionError(error);if(!s.loaded){s.utilities=[];renderList();}}}
  finally{if(serial===s.requestSeq){s.loading=false;setSummaryLoading(false);busy(false);syncModes();}}
 }
 async function loadDetails(uid,{force=false}={}){
  if(!UID.test(uid))return;
  const seq=++s.detailSeq;
  if(!force&&s.detailCache.has(uid)){s.detail=s.detailCache.get(uid);renderDetail();return;}
  try{
   const utility=s.updateMode?{found:true,utility:selectedUtility(),preview:isPortedRebuild(selectedUtility())?null:await api({action:"update_preview",ticket:s.updateTickets.get(uid)})}:await api({action:"get",uid,files_limit:30,files_offset:0});
   if(seq!==s.detailSeq||s.activeUid!==uid)return;
   if(!utility.found)throw Error("This utility no longer exists in the catalog.");
   s.detail=utility;s.detailError=null;s.detailCache.set(uid,utility);renderDetail();
  }catch(error){if(seq===s.detailSeq&&s.activeUid===uid){actionError(error);s.detail=null;s.detailError=error.message||String(error);renderDetail();}}
 }
 function choose(uid){
  if(s.selectionMode||s.editMode||s.selectionTransitioning||s.editTransitioning)return;
  s.activeUid=s.activeUid===uid?null:uid;
  report("");
  s.detail=null;s.detailError=null;s.detailSeq++;
  syncActive();renderDetail();
  if(s.activeUid)void loadDetails(s.activeUid);
 }
 function renderFilterControls(){
  elements.fields.innerHTML=FILTER_GROUPS.flatMap(([field,label,choices])=>
   ["include","exclude"].map(mode=>
    '<label class="ut-filter-field" data-ut-filter-side="'+mode+'"><span>'+esc(label)+'</span>'+
    (choices?
      '<select data-ut-filter-field="'+field+'" data-ut-filter-mode="'+mode+'"><option value="">Any</option>'+
       choices.map(value=>'<option value="'+esc(value)+'">'+esc(value.replaceAll("_"," "))+'</option>').join("")+'</select>':
      '<input type="text" data-ut-filter-field="'+field+'" data-ut-filter-mode="'+mode+'" placeholder="Comma-separated values" autocomplete="off">')+
    '</label>')).join("");
  const sizes=(id,label)=>'<label class="ut-filter-field"><span>'+label+'</span><span class="ut-size-input"><input type="number" min="0" step="any" inputmode="decimal" placeholder="Any" data-ut-numeric="'+id+'" aria-label="'+label+'"><select data-ut-numeric="'+id+'Unit" aria-label="'+label+' unit">'+Object.keys(SIZE_FILTER_UNITS).map(unit=>'<option value="'+unit+'"'+(unit==="MiB"?" selected":"")+'>'+unit+'</option>').join("")+'</select></span></label>';
  elements.fields.insertAdjacentHTML("beforeend",'<div class="ut-numeric-filters"><div class="ut-filter-field ut-filter-relationship"><span>Match included filters</span><select data-ut-numeric="match" aria-label="Filter relationship"><option value="and">AND - all conditions</option><option value="or">OR - any condition</option></select></div>'+
   sizes("min","Minimum total size")+sizes("max","Maximum total size")+
   '<label class="ut-filter-field"><span>Minimum stars</span><select data-ut-numeric="stars"><option value="">Any rating</option>'+Array.from({length:10},(_,i)=>(i+1)/2).map(n=>'<option value="'+n+'">'+n.toFixed(1)+' stars or higher</option>').join("")+'</select></label>'+
   '<p class="ut-numeric-help">Size uses the complete linked file manifest. Both size bounds form one range. Exclusions and search always apply. Unrated utilities do not match a minimum rating.</p></div>');
 }
 // Load collection choices only on first opening of filter controls.
 async function loadCollectionChoices(){
  if(s.collectionChoices||s.collectionChoicePending)return;
  s.collectionChoicePending=true;
  try{
   const choices=[],seen=new Set();
   let cursor=null;
   for(let batch=0;batch<20;batch++){
    const response=await fetch("/api/colosseum/collections",{
     method:cursor?"POST":"GET",credentials:"same-origin",cache:"no-store",
     ...(cursor?{headers:{"Content-Type":"application/json"},
       body:JSON.stringify({action:"list",page_size:100,cursor})}:{})
    });
    if(!response.ok)throw Error("Could not load the live Collections registry (HTTP "+response.status+").");
    const result=await response.json();
    if(!Array.isArray(result.collections))throw Error("Invalid live Collections registry response.");
    choices.push(...result.collections.filter(utility=>typeof utility?.name==="string"));
    if(!result.next_cursor){cursor=null;break;}
    if(seen.has(result.next_cursor))throw Error("Repeated Collections pagination cursor.");
    seen.add(result.next_cursor);cursor=result.next_cursor;
   }
   if(cursor)throw Error("The Collections registry exceeded the bounded page limit.");
   s.collectionChoices=choices.sort((a,b)=>a.name.localeCompare(b.name));
   for(const select of elements.fields.querySelectorAll('select[data-ut-filter-field="collections"]')){
    const previous=select.value;
    select.innerHTML='<option value="">Any collection</option>'+
      s.collectionChoices.map(collection=>'<option value="'+esc(collection.name)+'">'+esc(collection.name)+'</option>').join("");
    select.value=previous;
   }
  }catch(error){actionError(error);}
  finally{s.collectionChoicePending=false;}
 }
 function gatherFilters(){
  const rows=[...elements.fields.querySelectorAll("[data-ut-filter-field]")].map(el=>({
   field:el.dataset.utFilterField,mode:el.dataset.utFilterMode,value:el.value
  }));
  return utilityFiltersFromFields(rows);
 }
 function filterDot(){
  elements.filterToggle.dataset.active=String(Object.keys(s.include).length+Object.keys(s.exclude).length>0||numericActive());
 }
 function fieldsMarkup(utility={}){
  const val=(key,fallback="")=>esc(utility[key]??fallback);
  const input=(key,label,options={})=>'<label class="ut-field'+(options.wide?" ut-wide":"")+'">'+esc(label)+
   (options.select?'<select name="'+key+'">'+options.select.map(x=>'<option value="'+esc(x)+'"'+(x===(utility[key]??options.def)?" selected":"")+'>'+esc(x.replaceAll("_"," "))+'</option>').join("")+'</select>':
   options.area?'<textarea name="'+key+'" rows="3" maxlength="2048">'+val(key,options.def)+'</textarea>':
   '<input name="'+key+'" type="text" value="'+val(key,options.def)+'" maxlength="'+(options.max||512)+'"'+(options.required?" required":"")+' autocomplete="off" spellcheck="false">')+
   '</label>';
  const tags=(key)=>parseTags(utility[key+"_json"]).join(", ");
  return input("uid","UID (six hexadecimal characters)",{required:true,max:6})+
    input("route","Route",{select:["cloud","direct","local"],def:"cloud"})+
    input("name","Name",{required:true})+
    input("label","Description",{area:true,wide:true,def:""})+
    input("class","Class (e.g. software/tool)",{required:true,def:"software/tool"})+
    input("reference","Source reference",{required:true,wide:true})+
    input("revision","Revision",{required:true,def:"1.0.0"})+
    input("type","Catalog type",{select:["resource","tool","server"],def:"resource"})+
    input("cardinality","Cardinality",{select:["solo","registry","router","index","directory"],def:"solo"})+
    input("source_mode","Source mode",{select:["user_update","manual_update","safe_update","remote"],def:"user_update"})+
    '<p class="ut-action-note ut-wide">Safe update: website or automatic client updates. Manual update: website updates only. User update: custom website changes or an explicitly selected Git revision only. Remote: external reference.</p>'+
    input("platform","Platform",{select:["agnostic","apple","linux","microsoft"],def:"agnostic"})+
    input("author","Author",{select:["self","official","third_party"],def:"self"})+
    input("runtime","Runtime",{def:"web"})+
    input("dependencies","Dependencies",{area:true,wide:true,def:"none"})+
    input("size","Size",{def:"unknown"})+
    input("ecosystems","Ecosystems (comma-separated)",{def:tags("ecosystems")||"Web Platform"})+
    input("vendors","Vendors (comma-separated)",{def:tags("vendors")||"Independent"})+
    input("subjects","Subjects (comma-separated)",{def:tags("subjects")||"Catalog"})+
    input("languages","Languages (comma-separated)",{def:tags("languages")||"Unknown"});
 }
 function editorData(){
  const data=Object.fromEntries(new FormData(elements.editorForm).entries());
  const uid=clean(data.uid).toLowerCase(),route=data.route||s.editorItem?.route;
  if(!UID.test(uid))throw Error("UID must be exactly six lowercase hexadecimal digits.");
  if(!["cloud","direct","local"].includes(route))throw Error("Unsupported utility route.");
  for(const k of ["name","label","class","reference","revision"])
   if(!clean(data[k]))throw Error(k+" is required.");
  if(!/^[a-z][a-z0-9-]*(\/[a-z0-9-]+)?$/.test(data.class))
    throw Error("Class must be a canonical category such as software/tool.");
  const record={};
  for(const key of ["route","name","label","class","reference","revision","type","cardinality",
    "source_mode","platform","author","runtime","dependencies","size"])record[key]=clean(data[key]??(s.editorItem?.[key]??""));
  record.route=route;
  for(const key of ["ecosystems","vendors","subjects","languages"])
   record[key]=clean(data[key]).split(",").map(x=>x.trim()).filter(Boolean);
  for(const key of ["ecosystems","vendors","subjects","languages"])
   if(!record[key].length)throw Error(key+" must contain at least one value.");
  return {uid,record};
 }
 async function assetChanges(){
  const files=[...elements.files.files];
  if(files.length>24)throw Error("Select at most 24 files.");
  let total=0;const add_files=[],asset_payloads={};
  for(const file of files){
   if(!file.name||/[\\/]/.test(file.name)||file.name==="."||file.name==="..")throw Error("Invalid asset filename.");
   total+=file.size;if(total>8388608)throw Error("Selected files exceed 8 MiB.");
   const binary=!/^(text\/|application\/(json|javascript|xml))/.test(file.type)&&
    !/\.(txt|md|js|mjs|ts|tsx|json|css|html|svg|xml|yaml|yml|py|sh|rs|go|toml)$/i.test(file.name);
   add_files.push({relative_path:file.name,media_kind:binary?"bin":"txt",library_key:"iii"});
   asset_payloads[file.name]=b64bytes(new Uint8Array(await file.arrayBuffer()));
  }
  const remove_files=[...elements.existingFiles.querySelectorAll('input[data-ut-remove-file]:checked')]
   .map(el=>el.dataset.utRemoveFile);
  return {add_files,remove_files,asset_payloads};
 }
 function randomUid(){
  const bytes=crypto.getRandomValues(new Uint8Array(3));
  return Array.from(bytes,x=>x.toString(16).padStart(2,"0")).join("");
 }
 function editorInputsLocked(locked){
  elements.editorForm.querySelectorAll("input,textarea,select").forEach(input=>input.disabled=locked||input.dataset.utFixed==="true");
 }
 function resetPlan(){
  if(!s.planned)return;
  s.planned=null;elements.publish.hidden=true;elements.plan.hidden=false;
  elements.plan.textContent="Review changes";elements.editorError.textContent="";
  editorInputsLocked(false);
 }
 function openEditor(mode,utility=null){
  if(s.working)return;
  if(mode==="edit"&&!utilityCanEdit(utility)){report("Only local/cloud safe, manual and user update utilities can be edited.",true);return;}
  s.editorMode=mode;s.editorItem=utility;s.planned=null;
  elements.editorTitle.textContent=mode==="add"?"Add utility":"Edit "+utility.name;
  elements.editorCopy.textContent=mode==="add"?
    "Define a new cloud, local or direct catalog utility. Review the read-only GitHub-first mutation plan before publishing.":
    "Edit this existing catalog record. Changes must pass revision checks and a read-only plan before publishing.";
  elements.editorFields.innerHTML=fieldsMarkup(utility||{uid:randomUid()});
  if(mode==="edit")elements.editorFields.querySelector('[name="uid"]').readOnly=true;
  if(mode==="edit"){for(const key of ["route","author"]){const field=elements.editorFields.querySelector('[name="'+key+'"]');field.dataset.utFixed="true";field.disabled=true;} }
  const disabled=mode==="edit"&&utility?.route!=="cloud";
  elements.assets.hidden=disabled;
  elements.files.value="";elements.existingFiles.replaceChildren();
  if(mode==="edit"&&utility?.route==="cloud"){
   const files=s.detail?.utility?.uid===utility.uid?s.detail.files||[]:[];
   elements.existingFiles.innerHTML=files.map(f=>
    '<label class="ut-file"><span><input type="checkbox" data-ut-remove-file="'+esc(f.relative_path)+'"> Remove <code>'+esc(f.relative_path)+'</code></span><small>'+
    Number(f.size_bytes||0).toLocaleString()+' B</small></label>').join("");
   if(s.detail?.files_has_more)elements.existingFiles.insertAdjacentHTML("beforeend",
    '<p class="ut-action-note">Only the first '+String(files.length)+' assets are listed here. Load more in the details panel before editing them.</p>');
  }
  elements.editorError.textContent="";elements.plan.hidden=false;elements.publish.hidden=true;
  elements.plan.textContent="Review changes";editorInputsLocked(false);
  elements.editor.showModal();
 }
 async function reviewEditor(){
  if(s.working)return;
  elements.editorError.textContent="";
  try{
   const base=editorData();
   const mode=s.editorMode;
   if(mode==="edit"&&base.uid!==s.editorItem.uid)throw Error("Cannot change a utility UID.");
   const record=mode==="edit"?Object.fromEntries(Object.entries(base.record).filter(([k])=>!["route","author"].includes(k))):base.record;
   const assets=await assetChanges();
   if(base.record.route==="direct"&&(assets.add_files.length||assets.remove_files.length))
    throw Error("Direct references cannot have managed static assets.");
   if(mode==="edit"&&base.record.route!=="cloud"&&(assets.add_files.length||assets.remove_files.length))
    throw Error("Static assets are available only for cloud utilities.");
   const body={uid:base.uid,record,phase:"plan"};
   if(assets.add_files.length){body.add_files=assets.add_files;body.asset_payloads=assets.asset_payloads;}
   if(assets.remove_files.length)body.remove_files=assets.remove_files;
   if(mode==="edit"){
    body.expected_revision=s.editorItem.revision;
    body.expected_updated_at=s.editorItem.updated_at;
   }
   busy(true);elements.plan.disabled=true;
   const kind=mode==="add"?"add":"update";
   const result=await mutation(kind,body);
   if(!result?.manifest_digest)throw Error("Colosseum did not supply a reviewable catalog mutation plan.");
   s.planned={kind,body,result};
   elements.editorCopy.textContent="Reviewed "+kind+" plan - "+(result.manifest?.added_files?.length||0)+
    " files added - "+(result.manifest?.removed_files?.length||0)+" removed. Confirm to commit the GitHub-first catalog update.";
   elements.editorError.textContent="";
   elements.plan.hidden=true;elements.publish.hidden=false;
   editorInputsLocked(true);
  }catch(error){elements.editorError.textContent=error.message||String(error);}
  finally{busy(false);elements.plan.disabled=false;}
 }
 async function publishEditor(){
  if(!s.planned||s.working)return;
  const {kind,body}=s.planned;
  try{
   busy(true);elements.publish.disabled=true;
   const result=await mutation(kind,{...body,phase:"publish"});
   if(result?.phase!=="complete")throw Error("Mutation requires reconciliation: "+JSON.stringify({phase:result?.phase,mutation_id:result?.mutation_id,uid:body.uid}));
   elements.editor.close();s.planned=null;s.detailCache.clear();report("Catalog utility "+(kind==="add"?"created":"updated")+".");
   void loadPage(0,null);
  }catch(error){elements.editorError.textContent=error.message||String(error);}
  finally{busy(false);elements.publish.disabled=false;}
 }
 function openDelete(uid){
  const utility=s.utilities.find(x=>x.uid===uid);
  if(!utilityCanManage(utility)){report("Only cloud and direct utilities can be removed.",true);return;}
  s.pendingDelete={utility,planned:null};
  elements.deleteInput.value="";elements.deleteError.textContent="";
  elements.deletePlan.disabled=true;elements.deletePlan.hidden=false;elements.deletePublish.hidden=true;
  elements.deleteCopy.textContent='Remove "'+utility.name+'" ('+utility.uid+') from the catalog? Its reference associations will be updated through the GitHub-first transaction. Type the exact name to continue.';
  elements.deleteDialog.showModal();
 }
 async function reviewDelete(){
  const d=s.pendingDelete;if(!d||s.working||elements.deleteInput.value!==d.utility.name)return;
  try{
   busy(true);elements.deleteError.textContent="";
   const body={uid:d.utility.uid,phase:"plan",expected_revision:d.utility.revision,expected_updated_at:d.utility.updated_at};
   const plan=await mutation("remove",body);
   if(!plan?.manifest_digest)throw Error("Colosseum did not return a removal plan.");
   d.planned={body,plan};elements.deletePlan.hidden=true;elements.deletePublish.hidden=false;
   elements.deleteInput.disabled=true;elements.deleteCopy.textContent='Removal plan reviewed for "'+d.utility.name+'". Confirm removal to publish the catalog transaction.';
  }catch(error){elements.deleteError.textContent=error.message||String(error);}
  finally{busy(false);}
 }
 async function publishDelete(){
  const d=s.pendingDelete;if(!d?.planned||s.working)return;
  try{
   busy(true);
   const result=await mutation("remove",{...d.planned.body,phase:"publish"});
   if(result?.phase!=="complete")throw Error("Removal requires reconciliation: "+JSON.stringify({phase:result?.phase,mutation_id:result?.mutation_id,uid:d.utility.uid}));
   elements.deleteDialog.close();s.pendingDelete=null;s.detailCache.clear();
   report('Removed "'+d.utility.name+'" from the catalog.');
   void loadPage(0,null);
  }catch(error){elements.deleteError.textContent=error.message||String(error);}
  finally{busy(false);}
 }
 async function moreFiles(){
  if(!s.activeUid||!s.detail?.files_has_more)return;
  try{
   const offset=s.detail.files_next_offset;
   const response=await api({action:"get",uid:s.activeUid,files_limit:30,files_offset:offset});
   if(s.activeUid!==response.utility?.uid||!response.found)return;
   s.detail={...response,file_statistics:response.file_statistics??(response.asset_count===s.detail.asset_count?s.detail.file_statistics:null),files:[...(s.detail.files||[]),...(response.files||[])]};
   s.detailCache.set(s.activeUid,s.detail);renderDetail();
  }catch(error){actionError(error);}
 }
 const updateEligible=utility=>["local","cloud"].includes(utility?.route)&&["official","third_party"].includes(utility?.author)&&["safe_update","manual_update"].includes(utility?.source_mode);
 function clearUpdateDetail(){
  s.activeUid=null;s.detail=null;s.detailError=null;s.detailSeq++;s.detailCache.clear();
 }
 async function checkUpdates(){
  if(s.working||s.editMode||s.editTransitioning||s.selectionTransitioning)return;
  s.selection.clear();s.selectionMode=false;s.updateMode=true;clearUpdateDetail();
  s.utilities=[];s.page=0;s.updateTickets.clear();s.updateContinuations.clear();s.updateFailures.clear();s.loaded=true;
  renderList();syncModes();busy(true);
  let checked=0,unverified=0,afterUid=null;const seen=new Set();
  try{
   do{
    elements.updateResults.textContent="Checking upstream revisions… "+checked+" checked.";
    const body={action:"updates",limit:30};
    if(afterUid)body.after_uid=afterUid;
    const data=await api(body);
    if(!Array.isArray(data?.results))throw Error("Invalid update-check response.");
    for(const candidate of data.results){
     checked++;
     if(candidate.status==="update_available"&&isPortedRebuild({...candidate,uid:candidate.inventory_uid})&&typeof candidate.ported_update_ticket==="string"){
      const u={...candidate,uid:candidate.inventory_uid,revision:candidate.saved_revision};
      s.utilities.push(u);
     }else if(candidate.status==="update_available"&&typeof candidate.update_ticket==="string"&&UID.test(candidate.inventory_uid)&&updateEligible(candidate)){
      s.updateTickets.set(candidate.inventory_uid,candidate.update_ticket);
      s.utilities.push({...candidate,uid:candidate.inventory_uid,revision:candidate.saved_revision});
     }else if(!["unchanged","pinned_reference","upstream_older"].includes(candidate.status))unverified++;
    }
    afterUid=data.next_after_uid;
    if(afterUid!==null&&(!UID.test(afterUid||"")||seen.has(afterUid)))throw Error("Invalid update pagination.");
    if(afterUid)seen.add(afterUid);
   }while(afterUid);
   try{
    const saved=JSON.parse(sessionStorage.getItem("dofinances:shadcn-rebuild")||"null");
    if(saved&&isPortedRebuild(saved.utility)&&typeof saved.utility.ported_update_ticket==="string"){
     const fresh=s.utilities.find(u=>u.uid===saved.utility.uid);
     if(!fresh)s.utilities.push(saved.utility);
     else if(saved.state&&saved.state.phase!=="complete")Object.assign(fresh,saved.utility);
     if(saved.state)s.portedBuilds.set(saved.utility.uid,saved.state);
    }
   }catch{}
   s.utilities.sort((a,b)=>String(a.name).localeCompare(String(b.name))||a.uid.localeCompare(b.uid));
   elements.updateResults.textContent=checked+" checked | "+s.utilities.length+" verified update"+(s.utilities.length===1?"":"s")+(unverified?" | "+unverified+" unverified or unavailable":"");
  }catch(error){elements.updateResults.textContent="Update check incomplete: "+(error.message||String(error));}
  finally{busy(false);renderList();syncModes();}
 }
 async function exitUpdateMode(){
  if(s.working)return;
  s.updateMode=false;s.selectionMode=false;s.selection.clear();s.updateTickets.clear();s.updateContinuations.clear();s.updateFailures.clear();clearUpdateDetail();
  elements.updateResults.textContent="";syncModes();await loadPage(0,null);
 }
 function updateCard(){
  const utility=selectedUtility();if(!utility)return "";
  if(isPortedRebuild(utility))return portedUpdateCard(utility);
  if(s.detailError)return '<section class="ut-card" role="alert"><p>'+esc(s.detailError)+'</p></section>';
  const preview=s.detail?.preview;
  if(!preview)return '<section class="ut-card" role="status"><p>Loading pinned revision diff…</p></section>';
  const files=(preview.files||[]).map(f=>'<button class="ut-diff-file" type="button" data-ut-diff="'+esc(f.relative_path)+'"><span class="ut-diff-'+esc(f.status)+'">'+esc(f.status)+'</span><code>'+esc(f.relative_path)+'</code></button>').join("");
  const file=s.detail?.diff;
  const text=file?'<div class="ut-diff-text"><h3>'+esc(file.relative_path)+'</h3>'+(file.text_available?
   '<div class="ut-unified-diff" role="region" aria-label="Line differences"><pre>'+utilityLineDiff(file.before_text,file.after_text).map(line=>'<span class="ut-diff-line ut-diff-'+line.kind+'">'+(line.kind==="added"?"+ ":line.kind==="removed"?"− ":"  ")+esc(line.text)+'</span>').join("")+'</pre></div>':
   '<p>Binary or large file: content identity and size differ; text preview unavailable.</p>')+'</div>':'';
  return '<section class="ut-card ut-update-card"><div class="ut-card-header"><div><p class="ut-overline">'+(utility.explicit_version?"Selected Git version":"Pinned upstream update")+'</p><h2>'+esc(utility.name)+'</h2></div><button class="ut-small-button ut-primary" type="button" data-ut-apply="'+esc(utility.uid)+'"'+(s.working||s.selectionMode?' disabled':'')+'>Update</button></div>'+
   '<dl class="ut-meta">'+metadata("From",preview.saved_revision)+metadata("To",preview.observed_revision)+'</dl>'+
   (preview.edited?'<p class="ut-action-note">This utility has been edited. The upstream update replaces its managed snapshot.</p>':'')+
   (preview.route==="local"?'<p class="ut-action-note">Updates the catalog source revision, not the independently managed native installation.</p>':'')+
   '<div class="ut-diff-summary"><span class="ut-diff-added">+'+Number(preview.counts?.added||0)+' added</span><span class="ut-diff-removed">−'+Number(preview.counts?.removed||0)+' removed</span><span>'+Number(preview.counts?.modified||0)+' modified</span></div>'+
   '<div class="ut-diff-list">'+(files||'<p>No file differences within the declared scope.</p>')+'</div>'+
   (preview.next_offset!==null?'<button type="button" class="ut-small-button" data-ut-more-diff>Load more changes</button>':'')+text+'</section>';
 }
 const portedPhases={preparing:"Reading the immutable production source",busy:"Builder is active; continue explicitly",promoting:"Candidate qualified; ready to publish",verify:"Verifying the production deployment",catalog:"Publishing catalog metadata",cleanup:"Removing staged candidate",rolled_back:"Production rolled back",staged:"Source staged",awaiting_stage:"Confirm staged source",planning:"Planning acquisition",acquiring:"Acquiring changed files",awaiting_acquisition:"Confirm acquisition",building:"Building in Apps Script",ready:"Candidate ready",candidate_deployed:"Private candidate deployed",qualifying:"Qualifying candidate",promotion_pending:"Verifying promoted deployment",published:"Published; cleaning up",blocked:"Build blocked",recovery_required:"Recovery required",discarded:"Candidate discarded"};
 function portedUpdateCard(u){
  const state=s.portedBuilds.get(u.uid),phase=state?.phase,started=!!phase&&phase!=="discarded";
  const rows=(u.sources||[]).map(x=>'<p><strong>'+esc(x.repo)+'</strong> '+(x.changed?'Changed':'Unchanged')+'<br><code>'+esc(x.observed_revision)+'</code></p>').join("");
  const progress=state?.pages!==undefined?'<p>Acquisition '+Number(state.page||0)+' / '+Number(state.pages)+' batches</p>':state?.passed!==undefined?'<p>'+Number(state.passed)+' / 24 functional tests passed</p>':'';
  const canDiscard=started&&["preparing","staged","awaiting_stage","planning","acquiring","awaiting_acquisition","building","ready","qualifying","promoting","blocked","rolled_back"].includes(phase);
  return '<section class="ut-card ut-update-card"><div class="ut-card-header"><div><p class="ut-overline">Pinned multi-repository update</p><h2>'+esc(u.name)+'</h2></div><button class="ut-small-button ut-primary" type="button" data-ut-ported="advance" data-ut-ported-uid="'+esc(u.uid)+'"'+(s.working||s.selectionMode?' disabled':'')+'>'+(started?"Continue update":"Build update")+'</button></div>'+
   '<p class="ut-action-note">Builds on private Google Apps Script using server-side WASM. The live deployment is unchanged until the candidate passes qualification. Continue explicitly when a long build is running; no polling.</p>'+
   '<p role="status">'+esc(portedPhases[phase]||"Review the pinned revisions before starting.")+'</p>'+progress+(state?.detail?'<p>'+esc(state.detail)+'</p>':'')+(state?.reason?'<p>'+esc(state.reason.replaceAll("_"," "))+'</p>':'')+
   '<div class="ut-diff-list">'+rows+'</div>'+(canDiscard?'<button type="button" class="ut-small-button" data-ut-ported="discard" data-ut-ported-uid="'+esc(u.uid)+'"'+(s.working?' disabled':'')+'>Discard candidate</button>':'')+'</section>';
 }
 async function advancePorted(uid,operation="advance"){
  const u=s.utilities.find(x=>x.uid===uid);if(s.working||!isPortedRebuild(u)||typeof u.ported_update_ticket!=="string")return;
  if(operation==="discard"&&!confirm("Discard the staged ShadCN candidate? The production deployment is not changed."))return;
  busy(true);
  try{
   // Persist only the signed owner-bound ticket and display receipt. A tab
   // refresh never automatically starts or checks a build.
   try{sessionStorage.setItem("dofinances:shadcn-rebuild",JSON.stringify({utility:u,state:s.portedBuilds.get(uid)||null}));}catch{}
   const result=await api(utilityPortedRequest(u.ported_update_ticket,operation));
   if(result?.uid!==uid||typeof result.phase!=="string")throw Error("Unexpected ported update response.");
   s.portedBuilds.set(uid,result);
   if(result.phase==="complete"){
    try{sessionStorage.removeItem("dofinances:shadcn-rebuild");}catch{}
    s.utilities=s.utilities.filter(x=>x.uid!==uid);if(s.activeUid===uid)clearUpdateDetail();
    elements.updateResults.textContent="ShadCN update verified and published.";
   }else{
    if(result.phase==="discarded"){try{sessionStorage.removeItem("dofinances:shadcn-rebuild");}catch{}}
    else{try{sessionStorage.setItem("dofinances:shadcn-rebuild",JSON.stringify({utility:u,state:result}));}catch{}}
    elements.updateResults.textContent=portedPhases[result.phase]||result.phase;
   }
  }catch(error){elements.updateResults.textContent="ShadCN update stopped: "+(error.message||String(error))+". Continue explicitly to reconcile."; }
  finally{busy(false);renderList();syncModes();renderDetail();}
 }
 async function loadDiff(path){
  const uid=s.activeUid,ticket=s.updateTickets.get(uid);if(!ticket||s.working)return;
  const seq=s.detailSeq;try{const diff=await api({action:"update_diff",ticket,relative_path:path});if(seq!==s.detailSeq||uid!==s.activeUid)return;s.detail={...s.detail,diff};renderDetail();}catch(error){actionError(error);}
 }
 async function moreDiff(){
  const uid=s.activeUid,offset=s.detail?.preview?.next_offset,ticket=s.updateTickets.get(uid);if(!ticket||offset===null||offset===undefined||s.working)return;
  const seq=s.detailSeq;try{const page=await api({action:"update_preview",ticket,offset});if(seq!==s.detailSeq||uid!==s.activeUid)return;s.detail={...s.detail,preview:{...page,files:[...s.detail.preview.files,...page.files]}};renderDetail();}catch(error){actionError(error);}
 }
 function updateClick(event){
  const ported=event.target.closest("[data-ut-ported]");
  if(ported){void advancePorted(ported.dataset.utPortedUid,ported.dataset.utPorted);return true;}
  const apply=event.target.closest("[data-ut-apply]");
  if(apply){if(!s.selectionMode){const uid=apply.dataset.utApply;
   const utility=s.utilities.find(u=>u.uid===uid);
   if(isPortedRebuild(utility)){if(s.activeUid!==uid)choose(uid);else void advancePorted(uid);}
   else if(utility?.explicit_version)confirmUpdate([uid]);else void applyUpdates([uid]);}return true;}
  const file=event.target.closest("[data-ut-diff]");
  if(file){void loadDiff(file.dataset.utDiff);return true;}
  if(event.target.closest("[data-ut-more-diff]")){void moreDiff();return true;}
  return false;
 }
 function confirmUpdate(ids){
  if(s.working||!ids.length)return;
  s.pendingUpdates=ids.slice();elements.updateConfirmCopy.textContent="Update "+ids.length+" selected utilit"+(ids.length===1?"y":"ies")+" to the pinned Git revisions? Managed snapshots will be replaced.";
  elements.updateConfirm.showModal();
 }
 async function reviewExactVersion(button){
  if(s.working||s.updateMode||s.editMode||s.selectionMode)return;
  const utility=s.detail?.utility;if(!utilityCanEdit(utility)||utility.uid!==button.dataset.utVersion)return;
  const target=clean(button.closest(".ut-exact-version")?.querySelector("[data-ut-target-revision]")?.value).toLowerCase();
  if(!/^[a-f0-9]{40}$/.test(target)||target===utility.revision){report("Enter a different, full 40-character Git commit SHA.",true);return;}
  busy(true);
  try{
   const candidate=await api({action:"update_version",uid:utility.uid,target_revision:target,expected_revision:utility.revision,expected_updated_at:utility.updated_at});
   if(candidate.uid!==utility.uid||candidate.observed_revision!==target||typeof candidate.update_ticket!=="string"||candidate.explicit_version!==true)throw Error("Invalid exact-version response.");
   clearUpdateDetail();s.updateMode=true;s.selectionMode=false;s.selection.clear();
   s.updateTickets.clear();s.updateContinuations.clear();s.updateFailures.clear();
   s.updateTickets.set(candidate.uid,candidate.update_ticket);s.utilities=[{...utility,...candidate,revision:candidate.saved_revision}];s.page=0;
   elements.updateResults.textContent="Review the selected Git revision before confirming.";
   renderList();syncModes();choose(candidate.uid);
  }catch(error){actionError(error);}finally{busy(false);syncModes();}
 }
 async function applyUpdates(ids){
  if(s.working||!s.updateMode)return;
  const targets=[...new Set(ids)].filter(uid=>s.updateTickets.has(uid));
  if(!targets.length)return;
  busy(true);let completed=0,blocked=0,recovery=false;
  try{
   // Explicit user action, no background polling: each server response
   // advances one bounded transaction or file staging batch.
   let tickets=targets.map(uid=>s.updateTickets.get(uid));
   while(tickets.length&&!recovery){
     const first=tickets[0],uid=[...s.updateTickets].find(([,v])=>v===first)?.[0];
     const continuation=s.updateContinuations.get(first);
     elements.updateResults.textContent="Updating "+completed+" of "+targets.length+"…";
     const request=utilityUpdateRequest(tickets,continuation);
     const batch=await api(request);
     if(!Array.isArray(batch.results)||batch.results.length!==1||!Array.isArray(batch.remaining_tickets))throw Error("Invalid update batch response.");
     const result=batch.results[0];
     if(result.uid!==uid)throw Error("Unexpected update identity.");
     const expected=result.phase==="staging"?request.tickets:request.tickets.slice(1);
     if(JSON.stringify(batch.remaining_tickets)!==JSON.stringify(expected))throw Error("Unexpected update batch continuation.");
     if(result.phase==="staging"){
      if(typeof batch.continuation!=="string"||batch.remaining_tickets[0]!==first)throw Error("Invalid staging continuation.");
      s.updateContinuations.set(first,batch.continuation);
      elements.updateResults.textContent="Preparing "+uid+" | "+result.remaining_files+" files remaining";
     }else{
      if(batch.remaining_tickets.includes(first))throw Error("Update batch did not advance.");
      s.updateContinuations.delete(first);
      if(result.phase==="complete"){completed++;s.updateTickets.delete(uid);s.selection.delete(uid);s.updateFailures.delete(uid);s.utilities=s.utilities.filter(u=>u.uid!==uid);if(s.activeUid===uid)clearUpdateDetail();}
      else{blocked++;s.updateFailures.set(uid,result.reason||result.phase);}
     }
     tickets=[...batch.remaining_tickets,...tickets.slice(request.tickets.length)];
     if(batch.recovery_required){recovery=true;throw Error("Update requires journal reconciliation: "+(result.mutation_id||uid));}
   }
   elements.updateResults.textContent=completed+" updated"+(blocked?" | "+blocked+" blocked; inspect or recheck":"");
  }catch(error){elements.updateResults.textContent="Update stopped: "+(error.message||String(error));}
  finally{busy(false);renderList();syncModes();}
 }
 elements.updateCheck.addEventListener("click",()=>void checkUpdates());
 elements.updateExit.addEventListener("click",()=>void exitUpdateMode());
 elements.selectAll.addEventListener("click",()=>{if(s.updateMode&&s.selectionMode&&!s.working){for(const uid of s.updateTickets.keys())s.selection.add(uid);syncModes();}});
 elements.deselectAll.addEventListener("click",()=>{s.selection.clear();syncModes();});
 elements.updateAll.addEventListener("click",()=>{
  if(!s.updateMode||!s.selectionMode||s.working||!s.selection.size)return;
  confirmUpdate([...s.selection]);
 });
 elements.updateConfirmNo.addEventListener("click",()=>elements.updateConfirm.close());
 elements.updateConfirmYes.addEventListener("click",()=>{const ids=s.pendingUpdates.slice();elements.updateConfirm.close();void applyUpdates(ids);});
 elements.updateConfirm.addEventListener("close",()=>{s.pendingUpdates=[];});
 elements.list.addEventListener("click",event=>{
  if(s.updateMode&&updateClick(event))return;
  const version=event.target.closest("[data-ut-version]");if(version){void reviewExactVersion(version);return;}
  const units=event.target.closest("[data-ut-unit]");
  if(units&&["binary","decimal"].includes(units.dataset.utUnit)){
   s.fileUnits=units.dataset.utUnit;
   const host=units.closest(".ut-file-stats");
   const markup=utilityFileStatsMarkup(s.detail?.file_statistics,s.fileUnits,s.detail?.asset_count??null);
   root.querySelectorAll(".ut-file-stats").forEach(el=>{el.outerHTML=markup;});
   (host?.isConnected?host:event.currentTarget).querySelector('[data-ut-unit="'+s.fileUnits+'"]')?.focus({preventScroll:true});
   return;
  }
  const pick=event.target.closest("[data-ut-pick]");
  if(pick){toggleRowPick(pick.dataset.utPick);return;}
  const pencil=event.target.closest("[data-ut-start-rename]");
  if(pencil){startInlineRename(pencil.dataset.utStartRename);return;}
  const confirm=event.target.closest("[data-ut-confirm-rename]");
  if(confirm){finishInlineRename();return;}
  const cancel=event.target.closest("[data-ut-cancel-rename]");
  if(cancel){finishInlineRename(true);return;}
  const open=event.target.closest("[data-ut-open]");
  if(open){choose(open.dataset.utOpen);return;}
  const edit=event.target.closest("[data-ut-edit]");
  if(edit){const utility=s.utilities.find(x=>x.uid===edit.dataset.utEdit);if(utility)openEditor("edit",s.detail?.utility?.uid===utility.uid?s.detail.utility:utility);return;}
  const remove=event.target.closest("[data-ut-remove]");
  if(remove){openDelete(remove.dataset.utRemove);return;}
  if(event.target.closest("[data-ut-more-files]"))void moreFiles();
 });
 elements.inspector.addEventListener("transitionend",event=>{
  if(event.target===elements.inspector&&event.propertyName==="opacity"&&!s.activeUid)
   elements.inspector.replaceChildren();
 });
 elements.inspector.addEventListener("click",event=>{
  if(s.updateMode&&updateClick(event))return;
  const version=event.target.closest("[data-ut-version]");if(version){void reviewExactVersion(version);return;}
  const units=event.target.closest("[data-ut-unit]");
  if(units&&["binary","decimal"].includes(units.dataset.utUnit)){
   s.fileUnits=units.dataset.utUnit;
   const host=units.closest(".ut-file-stats");
   const markup=utilityFileStatsMarkup(s.detail?.file_statistics,s.fileUnits,s.detail?.asset_count??null);
   root.querySelectorAll(".ut-file-stats").forEach(el=>{el.outerHTML=markup;});
   (host?.isConnected?host:event.currentTarget).querySelector('[data-ut-unit="'+s.fileUnits+'"]')?.focus({preventScroll:true});
   return;
  }
  const edit=event.target.closest("[data-ut-edit]");
  if(edit){const utility=s.utilities.find(x=>x.uid===edit.dataset.utEdit);if(utility)openEditor("edit",s.detail?.utility?.uid===utility.uid?s.detail.utility:utility);return;}
  const remove=event.target.closest("[data-ut-remove]");
  if(remove){openDelete(remove.dataset.utRemove);return;}
  if(event.target.closest("[data-ut-more-files]"))void moreFiles();
 });
 elements.list.addEventListener("input",event=>{
  const field=event.target.closest(".ut-name-field");
  if(field&&s.renamingUid===field.dataset.utNameField)sizeInlineName(field);
 });
 elements.list.addEventListener("keydown",event=>{
  if(!event.target.matches?.("[data-ut-name]"))return;
  if(event.key==="Escape"){event.preventDefault();finishInlineRename(true);}
  else if(event.key==="Enter"){event.preventDefault();finishInlineRename();}
 });
 elements.pages.addEventListener("click",event=>{
  const action=event.target.closest("[data-ut-page]")?.dataset.utPage;
  if(!action||s.working||s.loading||s.selectionTransitioning||s.editTransitioning)return;
  const page=action==="prev"?s.page-1:action==="next"?s.page+1:Number(action)-1;
  if(!Number.isSafeInteger(page)||page<0||page===s.page)return;
  const filtered=!!s.query||!!Object.keys(s.include).length||!!Object.keys(s.exclude).length||numericActive();
  const max=filtered?s.page+(s.nextCursor?1:0):Math.max(0,Math.ceil((s.total??0)/s.pageSize)-1);
  if(page>max)return;
  // Stage an active inline edit before the page's row DOM is replaced.
  if(s.renamingUid&&!finishInlineRename())return;
  void loadPage(page,null);
 });
 elements.submit.addEventListener("click",()=>{if(!elements.query.disabled)elements.query.focus({preventScroll:true});});
 elements.query.addEventListener("keydown",event=>{if(event.key==="Enter"){event.preventDefault();void loadPage(0,null);}});
 elements.query.addEventListener("search",()=>void loadPage(0,null));
 elements.sort.addEventListener("change",()=>void loadPage(0,null));
 async function refreshCatalog(){
  if(s.working||s.updateMode)return;
  s.collectionChoices=null;elements.updateResults.textContent="";await loadPage(0,null);
 }
 elements.refresh.addEventListener("click",()=>void refreshCatalog());
 elements.filterToggle.addEventListener("click",()=>{
  const open=elements.filters.hidden;elements.filters.hidden=!open;elements.filterToggle.setAttribute("aria-expanded",String(open));
  if(open)void loadCollectionChoices();
 });
 elements.filters.addEventListener("click",event=>{
  const tab=event.target.closest("[data-ut-filter-tab]");
  if(!tab)return;
  const mode=tab.dataset.utFilterTab;
  if(mode!=="include"&&mode!=="exclude")return;
  elements.filters.dataset.mode=mode;
  for(const button of elements.filters.querySelectorAll("[data-ut-filter-tab]"))
    button.setAttribute("aria-pressed",String(button.dataset.utFilterTab===mode));
 });
 elements.filters.addEventListener("submit",event=>{event.preventDefault();
  const filters=gatherFilters();
  try{s.numericFilters=utilityNumericFilters(Object.fromEntries([...elements.fields.querySelectorAll("[data-ut-numeric]")].map(el=>[el.dataset.utNumeric,el.value])));}catch(error){report(error.message,true);return;}
  s.include=filters.include;s.exclude=filters.exclude;filterDot();
  elements.filters.hidden=true;elements.filterToggle.setAttribute("aria-expanded","false");
  void loadPage(0,null);
 });
 elements.clear.addEventListener("click",()=>{
  elements.fields.querySelectorAll("input,select").forEach(x=>x.value="");
  elements.fields.querySelectorAll("[data-ut-numeric]").forEach(el=>{el.value=el.dataset.utNumeric==="match"?"and":el.dataset.utNumeric.endsWith("Unit")?"MiB":"";});
  s.include={};s.exclude={};s.numericFilters={filter_match:"and"};filterDot();void loadPage(0,null);
 });
 
 elements.add.addEventListener("click",()=>openEditor("add"));
 elements.edit.addEventListener("click",toggleEditMode);
 elements.select.addEventListener("click",toggleSelectMode);
 // Match Collections' route-scoped ⇧⌘F / ⇧⌘N / ⇧⌘E shortcuts.
 // Refresh includes the read-only update check (⌃⇧R). Never intercept inputs, dialogs,
 // other workspace routes or an unfinished asynchronous catalog mutation.
 window.addEventListener("keydown",event=>{
  if(event.defaultPrevented||event.isComposing||event.repeat||event.altKey||
     root.closest(".view")?.hidden||document.querySelector("dialog[open]"))return;
  const code=event.code||"",letter=(event.key||"").toLowerCase();
  const editable=event.target instanceof Element&&
   !!event.target.closest('input,textarea,select,[contenteditable="true"],[role="textbox"]');
  if(event.metaKey&&event.shiftKey&&!event.ctrlKey){
   if((code==="KeyF"||letter==="f")&&!elements.query.disabled){
    event.preventDefault();elements.query.focus({preventScroll:true});elements.query.select();return;
   }
   if(editable&&!s.editMode)return;
   if((code==="KeyN"||letter==="n")&&!elements.add.disabled&&!editable){
    event.preventDefault();openEditor("add");return;
   }
   if((code==="KeyE"||letter==="e")&&!elements.edit.disabled){
    event.preventDefault();toggleEditMode();return;
   }
  }else if(event.ctrlKey&&event.shiftKey&&!event.metaKey&&!editable&&
           (code==="KeyR"||letter==="r")&&!elements.refresh.disabled){
   event.preventDefault();void refreshCatalog();
  }
 },{capture:true});
 elements.editorCancel.addEventListener("click",()=>elements.editor.close());
 elements.editor.addEventListener("close",()=>{s.planned=null;});
 elements.editorForm.addEventListener("submit",event=>{event.preventDefault();void publishEditor();});
 elements.plan.addEventListener("click",()=>void reviewEditor());
 elements.editorForm.addEventListener("input",()=>resetPlan());
 elements.editorForm.addEventListener("change",()=>resetPlan());
 elements.editorFields.addEventListener("change",event=>{
  if(event.target?.name==="route")elements.assets.hidden=event.target.value!=="cloud";
 });
 elements.deleteCancel.addEventListener("click",()=>elements.deleteDialog.close());
 elements.deleteInput.addEventListener("input",()=>{elements.deletePlan.disabled=elements.deleteInput.value!==s.pendingDelete?.utility?.name;});
 elements.deletePlan.addEventListener("click",()=>void reviewDelete());
 elements.deletePublish.addEventListener("click",()=>void publishDelete());
 elements.deleteDialog.addEventListener("close",()=>{s.pendingDelete=null;elements.deleteInput.disabled=false;});
 renderFilterControls();filterDot();summary();skeletons();setSummaryLoading(true);
 // Request D1 only upon actual Utilities route entry, never on other workspace pages.
 // Navigation commits view.hidden before emitting hashchange/popstate; no observer or timer.
 let routeVisible=false;
 const onRouteVisibility=()=>{
  const visible=!root.closest(".view")?.hidden;
  if(visible&&!routeVisible){routeVisible=true;void loadPage(0,null);}
  else if(!visible){
   routeVisible=false;
   if(!s.working){
    // Collections clears transient edit/select sessions on navigation away.
    s.renamingUid=null;s.renameInitial="";s.renameDrafts.clear();
    s.selectionMode=false;s.selectionTransitioning=false;s.editMode=false;s.editTransitioning=false;
    s.selection.clear();s.updateMode=false;s.updateTickets.clear();s.updateContinuations.clear();s.updateFailures.clear();
    root.classList.remove("ut-entering-selection","ut-leaving-selection","ut-entering-edit","ut-leaving-edit");
    syncModes();
    if(elements.editor.open)elements.editor.close();
    if(elements.deleteDialog.open)elements.deleteDialog.close();
   }
  }
 };
 window.addEventListener("hashchange",onRouteVisibility);
 window.addEventListener("popstate",onRouteVisibility);
 onRouteVisibility();
}
