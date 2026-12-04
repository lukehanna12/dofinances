// Canvas-only visual qualification. The source image is registered in the
// actual WebGPU scene, never painted over a finished glass result.
import {setMosaicStudy} from "./mosaic-interaction.js";
const KEY="dofinances.studio.canvas.study.v1";
export const BACKDROPS=Object.freeze(["photo","black","charcoal","gray","white","color","gradient","bands","checker","detail","spectrum"]);
const W=1600,H=900;
const hex=value=>/^#[0-9a-f]{6}$/i.test(value)?value:"#61758c";
export function backdropSVG(name,color="#61758c"){
 const solid={black:"#000000",charcoal:"#202020",gray:"#808080",white:"#ffffff",color:hex(color)};
 const rect=(x,y,w,h,fill)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>`;
 let body="";
 if(Object.hasOwn(solid,name))body=rect(0,0,W,H,solid[name]);
 else if(name==="gradient")body='<defs><linearGradient id="g"><stop stop-color="#000"/><stop offset="1" stop-color="#fff"/></linearGradient></defs>'+rect(0,0,W,H,"url(#g)");
 else if(name==="bands")body=Array.from({length:8},(_,i)=>rect(i*200,0,200,H,"#"+Math.round(i*255/7).toString(16).padStart(2,"0").repeat(3))).join("");
 else if(name==="checker"||name==="detail"){
  const n=name==="checker"?50:12,cols=Math.ceil(W/n),rows=Math.ceil(H/n);
  body='<defs><pattern id="p" width="'+(2*n)+'" height="'+(2*n)+'" patternUnits="userSpaceOnUse">'+rect(0,0,2*n,2*n,"#eee")+rect(0,0,n,n,"#202020")+rect(n,n,n,n,"#202020")+'</pattern></defs>'+rect(0,0,W,H,"url(#p)");
  if(name==="detail")body+=Array.from({length:18},(_,i)=>`<circle cx="${(i*317)%W}" cy="${(i*193)%H}" r="${34+(i*29)%100}" fill="${["#f9b845","#2755a5","#070707","#eeece6","#bb2f69","#149a8a"][i%6]}" opacity=".82"/>`).join("");
 }else if(name==="spectrum")body=Array.from({length:8},(_,i)=>rect(i*200,0,200,H,["#17131b","#a72a42","#f6bc39","#f4f3e7","#247d58","#2d73c7","#6744b2","#1b1a22"][i])).join("");
 else return null;
 return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">${body}</svg>`;
}
const make=(tag,props={})=>Object.assign(document.createElement(tag),props);
function select(label,options){const node=make("select");node.setAttribute("aria-label",label);for(const [value,text] of options)node.append(make("option",{value,textContent:text}));return node;}
function field(label,node){const root=make("label");root.append(make("span",{textContent:label}),node);return root;}
export function mountCanvasStudy({target,owners}){
 if(document.getElementById("mosaic-canvas-study"))return;
 const defaults={mode:"specimen",backdrop:"gradient",color:"#61758c",size:"auto",state:"live"};
 let saved={};try{saved=JSON.parse(sessionStorage.getItem(KEY)||"{}")||{};}catch{}
 const cfg={...defaults,...saved};
 if(!["specimen","landing"].includes(cfg.mode))cfg.mode=defaults.mode;
 if(!BACKDROPS.includes(cfg.backdrop))cfg.backdrop=defaults.backdrop;
 if(!["auto","16","24","40","64","96","144","216"].includes(cfg.size))cfg.size="auto";
 if(!["live","rest","hover","hold","click"].includes(cfg.state))cfg.state="live";
 cfg.color=hex(cfg.color);
 const root=make("section",{id:"mosaic-canvas-study"});root.setAttribute("aria-label","Mosaic visual evaluation");
 const head=make("header"),title=make("div");title.append(make("strong",{textContent:"Mosaic | Canvas"}),make("small",{textContent:"Liquid Plexiglass 26 | Optical evaluation"}));head.append(title);
 const mode=select("Evaluation mode",[["specimen","Specimen"],["landing","Landing composition"]]);
 const modeWrap=field("View",mode);head.append(modeWrap);root.append(head);
 const bar=make("div",{className:"mosaic-study-fields"});
 const specimen=select("Specimen",Object.entries({action:"Projects",brand:"DoFinances",signin:"Sign in",downloads:"Downloads",settings:"Settings"}).filter(([k])=>owners[k]));
 const backdrop=select("Backdrop",BACKDROPS.map(k=>[k,({photo:"Original photograph",black:"Pure black",charcoal:"Charcoal",gray:"Mid gray",white:"Pure white",color:"Custom color",gradient:"Luminance ramp",bands:"Grayscale steps",checker:"Checkerboard",detail:"Dense detail",spectrum:"Color boundaries"})[k]]));
 const color=make("input",{type:"color",value:cfg.color});color.setAttribute("aria-label","Custom backdrop color");
 const size=select("Specimen size",[["auto","Authored / auto"],...["16","24","40","64","96","144","216"].map(x=>[x,x+" px"])]);
 const state=select("Interaction state",[["live","Live pointer"],["rest","Rest"],["hover","Hover"],["hold","Hold"],["click","Click"]]);
 const reset=make("button",{type:"button",textContent:"Reset"});
 reset.title="Reset evaluation view";reset.setAttribute("aria-label","Reset evaluation view");
 const colorWrap=field("Color",color);bar.append(field("Specimen",specimen),field("Backdrop",backdrop),colorWrap,field("Size",size),field("State",state),reset);root.append(bar);
 const receipt=make("p",{className:"mosaic-study-receipt",role:"status"});root.append(receipt);
 const image=make("img",{id:"mosaic-canvas-backdrop",alt:"",draggable:false});image.setAttribute("aria-hidden","true");
 document.body.prepend(image);document.body.append(root);
 const drawer=document.getElementById("studio-mosaic-drawer");
 // Recenter the real optical specimen in the free space, not under controls.
 // Measure only on layout/visibility changes, never per animation frame.
 function positionSpecimen(){
  const top=root.getBoundingClientRect().bottom+8;
  const bottom=drawer?.dataset.open==="true"?innerHeight-drawer.offsetHeight:innerHeight-46;
  document.body.style.setProperty("--canvas-live-center",Math.max(top,top+(bottom-top)/2)+"px");
 }
 const observer=new ResizeObserver(positionSpecimen);observer.observe(root);if(drawer){observer.observe(drawer);new MutationObserver(positionSpecimen).observe(drawer,{attributes:true,attributeFilter:["data-open"]});}
 window.addEventListener("resize",positionSpecimen,{passive:true});positionSpecimen();
 let sourceKey="",revision=0;
 const syncControls=()=>{mode.value=cfg.mode;backdrop.value=cfg.backdrop;color.value=cfg.color;size.value=cfg.size;state.value=cfg.state;specimen.value=target.value;};
 function apply(){
  const active=cfg.mode==="specimen",selected=target.value;
  document.body.dataset.canvasStudy=cfg.mode;document.body.dataset.canvasBackdrop=active?cfg.backdrop:"photo";document.body.dataset.canvasTarget=selected;
  bar.hidden=!active;colorWrap.hidden=cfg.backdrop!=="color";
  for(const [k,node] of Object.entries(owners))node.toggleAttribute("data-canvas-specimen",active&&k===selected);
  setMosaicStudy(active?selected:null,active&&cfg.size!=="auto"?Number(cfg.size):null,active?cfg.state:null);
  const next=active?backdropSVG(cfg.backdrop,cfg.color):null;
  if(next!==sourceKey){sourceKey=next;const token=++revision;
   image.removeAttribute("data-glass-paint");image.hidden=true;
   if(next){image.onload=()=>{if(token!==revision)return;image.hidden=false;image.setAttribute("data-glass-paint","scene");window.__dashboardGpuControls?.invalidateBackdrop();};image.src="data:image/svg+xml;charset=utf-8,"+encodeURIComponent(next);}
   else {image.onload=null;image.removeAttribute("src");}
  }
  window.__dashboardGpuControls?.invalidateBackdrop();
  try{sessionStorage.setItem(KEY,JSON.stringify(cfg));}catch{}
  const actual=owners[selected];receipt.textContent=active?"Actual Mosaic shader | "+(cfg.size==="auto"?"Authored size":cfg.size+" CSS px")+" | "+(cfg.state==="live"?"Interactive":cfg.state+" state pinned")+" | "+(actual?.textContent||selected):"Original landing preview | material edits remain live";
 }
 syncControls();apply();
 for(const [node,key] of [[mode,"mode"],[backdrop,"backdrop"],[color,"color"],[size,"size"],[state,"state"]])node.addEventListener("change",()=>{cfg[key]=node.value;apply();});
 specimen.addEventListener("change",()=>{target.value=specimen.value;target.dispatchEvent(new Event("change"));});
 target.addEventListener("change",()=>{specimen.value=target.value;apply();});
 reset.onclick=()=>{Object.assign(cfg,defaults);syncControls();apply();};
 const updateStatus=()=>{root.dataset.gpu=document.body.dataset.gpuScene||"pending";};
 new MutationObserver(updateStatus).observe(document.body,{attributes:true,attributeFilter:["data-gpu-scene"]});updateStatus();
 // Editing the material or typography continues to update the chosen specimen.
}
