// Canvas-only visual qualification. The source image is registered in the
// actual WebGPU scene, never painted over a finished glass result.
const KEY="dofinances.studio.canvas.backdrop.v2";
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
export function mountCanvasStudy(){
 if(document.getElementById("mosaic-canvas-study"))return;
 const defaults={backdrop:"gradient",color:"#61758c"};
 let saved={};try{saved=JSON.parse(sessionStorage.getItem(KEY)||"{}")||{};}catch{}
 const cfg={...defaults,...saved};
 if(!BACKDROPS.includes(cfg.backdrop))cfg.backdrop=defaults.backdrop;
 cfg.color=hex(cfg.color);
 const root=make("section",{id:"mosaic-canvas-study"});root.setAttribute("aria-label","Mosaic evaluation backdrop");
 const title=make("strong",{textContent:"Mosaic | Canvas"});
 const backdrop=make("select");backdrop.setAttribute("aria-label","Backdrop");
 for(const k of BACKDROPS)backdrop.append(make("option",{value:k,textContent:({photo:"Original photograph",black:"Pure black",charcoal:"Charcoal",gray:"Mid gray",white:"Pure white",color:"Custom color",gradient:"Luminance ramp",bands:"Grayscale steps",checker:"Checkerboard",detail:"Dense detail",spectrum:"Color boundaries"})[k]}));
 const label=make("label");label.append(make("span",{textContent:"Backdrop"}),backdrop);
 const color=make("input",{type:"color",value:cfg.color});color.setAttribute("aria-label","Custom backdrop color");
 const reset=make("button",{type:"button",textContent:"Reset backdrop"});reset.onclick=()=>{Object.assign(cfg,defaults);sync();};
 const receipt=make("span",{className:"mosaic-study-receipt",role:"status"});
 root.append(title,label,color,reset,receipt);
 const image=make("img",{id:"mosaic-canvas-backdrop",alt:"",draggable:false});image.setAttribute("aria-hidden","true");image.hidden=true;
 document.body.prepend(image);document.body.append(root);
 let revision=0,sourceKey=null;
 function sync(){
  backdrop.value=cfg.backdrop;color.value=cfg.color;color.hidden=cfg.backdrop!=="color";
  document.body.dataset.canvasBackdrop=cfg.backdrop;
  const next=backdropSVG(cfg.backdrop,cfg.color);
  if(next!==sourceKey){sourceKey=next;const token=++revision;
   image.removeAttribute("data-glass-paint");image.hidden=true;
   if(next){image.onload=()=>{if(token!==revision)return;image.hidden=false;image.setAttribute("data-glass-paint","scene");window.__dashboardGpuControls?.invalidateBackdrop();};image.src="data:image/svg+xml;charset=utf-8,"+encodeURIComponent(next);}
   else{image.onload=null;image.removeAttribute("src");}
   window.__dashboardGpuControls?.invalidateBackdrop();
  }
  try{sessionStorage.setItem(KEY,JSON.stringify(cfg));}catch{}
 }
 backdrop.onchange=()=>{cfg.backdrop=backdrop.value;sync();};color.onchange=()=>{cfg.color=color.value;sync();};sync();
 const updateStatus=()=>{const status=document.body.dataset.gpuScene;root.dataset.gpu=status||"pending";receipt.textContent=status==="ready"?"WebGPU":status==="fallback"?"GPU unavailable":"Starting renderer";};
 new MutationObserver(updateStatus).observe(document.body,{attributes:true,attributeFilter:["data-gpu-scene"]});updateStatus();
 const drawer=document.getElementById("studio-mosaic-drawer");
 function positionSpecimen(){const top=root.getBoundingClientRect().bottom+8,bottom=drawer?.dataset.open==="true"?innerHeight-drawer.offsetHeight:innerHeight-46;document.body.style.setProperty("--canvas-live-center",Math.max(top,(top+bottom)/2)+"px");}
 const observer=new ResizeObserver(positionSpecimen);observer.observe(root);if(drawer){observer.observe(drawer);new MutationObserver(positionSpecimen).observe(drawer,{attributes:true,attributeFilter:["data-open"]});}
 window.addEventListener("resize",positionSpecimen,{passive:true});positionSpecimen();
}
