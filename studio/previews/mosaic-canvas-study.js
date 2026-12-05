// Canvas-only visual qualification. The source image is registered in the
// actual WebGPU scene, never painted over a finished glass result.
const KEY="dofinances.studio.canvas.backdrop.v2";
export const BACKDROPS=Object.freeze(["photo","color","gradient","bands","checker","spectrum"]);
const W=1600,H=900;
const hex=value=>/^#[0-9a-f]{6}$/i.test(value)?value:"#61758c";
export function backdropSVG(name,color="#61758c"){
 const solid={black:"#000000",charcoal:"#202020",gray:"#808080",white:"#ffffff",color:hex(color)};
 const rect=(x,y,w,h,fill)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>`;
 let body="";
 if(Object.hasOwn(solid,name))body=rect(0,0,W,H,solid[name]);
 else if(name==="gradient")body='<defs><linearGradient id="g"><stop stop-color="#000"/><stop offset="1" stop-color="#fff"/></linearGradient></defs>'+rect(0,0,W,H,"url(#g)");
 else if(name==="bands")body=Array.from({length:8},(_,i)=>rect(i*200,0,200,H,"#"+Math.round(i*255/7).toString(16).padStart(2,"0").repeat(3))).join("");
 else if(name==="checker"){
  const n=50;
  body='<defs><pattern id="p" width="'+(2*n)+'" height="'+(2*n)+'" patternUnits="userSpaceOnUse">'+rect(0,0,2*n,2*n,"#eee")+rect(0,0,n,n,"#202020")+rect(n,n,n,n,"#202020")+'</pattern></defs>'+rect(0,0,W,H,"url(#p)");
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
 if(!BACKDROPS.includes(cfg.backdrop)){const old={black:"#000000",charcoal:"#202020",gray:"#808080",white:"#ffffff"};if(old[cfg.backdrop]){cfg.color=old[cfg.backdrop];cfg.backdrop="color";}else cfg.backdrop=defaults.backdrop;}
 cfg.color=hex(cfg.color);
 const root=make("section",{id:"mosaic-canvas-study"});root.setAttribute("aria-label","Mosaic evaluation backdrop");
 const title=make("strong",{textContent:"Mosaic | Canvas"});
 const backdrop=make("select");backdrop.setAttribute("aria-label","Backdrop");
 for(const k of BACKDROPS)backdrop.append(make("option",{value:k,textContent:({photo:"Original photograph",black:"Pure black",charcoal:"Charcoal",gray:"Mid gray",white:"Pure white",color:"Custom color",gradient:"Luminance ramp",bands:"Grayscale steps",checker:"Checkerboard",spectrum:"Color boundaries"})[k]}));
 const label=make("label");label.append(make("span",{textContent:"Backdrop"}),backdrop);
 const color=make("input",{type:"color",value:cfg.color});color.setAttribute("aria-label","Custom backdrop color");
 root.append(title,label,color);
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
 const drawer=document.getElementById("studio-mosaic-drawer"),toolbar=document.getElementById("canvas-text-panel"),theme=document.getElementById("canvas-theme-panel"),side=document.getElementById("canvas-scale-panel");
 let last="";
 function positionSpecimen(){
  const headerRect=root.getBoundingClientRect();
  document.body.style.setProperty("--studio-nav-center",(headerRect.top+headerRect.height/2)+"px");
  const top=headerRect.bottom+10,bottom=drawer?.dataset.open==="true"?innerHeight-drawer.offsetHeight:innerHeight-44;
  document.body.style.setProperty("--canvas-tools-bottom",Math.max(8,innerHeight-bottom+6)+"px");
  const stageBottom=(toolbar?.getBoundingClientRect().top||bottom)-10;
  const left=side?side.getBoundingClientRect().right+12:12;
  const right=theme&&innerWidth>930?Math.min(innerWidth-12,theme.getBoundingClientRect().left-12):innerWidth-12;
  const values=[Math.max(40,right-left),Math.max(40,stageBottom-top),Math.max(top,(top+stageBottom)/2),(left+right)/2];
  const next=values.join(",");if(last===next)return;last=next;
  for(const [key,value] of Object.entries({"--canvas-stage-width":values[0],"--canvas-stage-height":values[1],"--canvas-live-center":values[2],"--canvas-specimen-x":values[3]+"px"}))document.body.style.setProperty(key,typeof value==="number"?value+"px":value);
  window.dispatchEvent(new Event("dofinances:canvas-layout"));
 }
 const observer=new ResizeObserver(positionSpecimen);for(const n of [root,drawer,toolbar,theme,side])if(n)observer.observe(n);
 if(drawer)new MutationObserver(positionSpecimen).observe(drawer,{attributes:true,attributeFilter:["data-open"]});
 window.addEventListener("dofinances:canvas-panel-moved",positionSpecimen);
 window.addEventListener("resize",positionSpecimen,{passive:true});positionSpecimen();
}
