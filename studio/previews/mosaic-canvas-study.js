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
// Keep the optical specimen centered in the unobstructed rectangle, not
// in the full viewport and not beneath a hidden inspector.
export function canvasStageBounds({width,height,headerBottom,footerTop,railRight,inspector,mobile}){
 const left=railRight+12,top=headerBottom+10;
 const right=Math.max(left+40,inspector&&!mobile?inspector.left-12:width-12);
 const bottom=Math.max(top+40,inspector&&mobile?inspector.top-10:Math.min(height,footerTop)-10);
 return {width:right-left,height:bottom-top,x:(left+right)/2,y:(top+bottom)/2};
}
const make=(tag,props={})=>Object.assign(document.createElement(tag),props);
export function mountCanvasStudy({toggle,reviewButton,backdropHost}={}){
 if(document.getElementById("mosaic-canvas-study"))return;
 const defaults={backdrop:"gradient",color:"#61758c"};
 let saved={};try{saved=JSON.parse(sessionStorage.getItem(KEY)||"{}")||{};}catch{}
 const cfg={...defaults,...saved};
 if(!BACKDROPS.includes(cfg.backdrop)){const old={black:"#000000",charcoal:"#202020",gray:"#808080",white:"#ffffff"};if(old[cfg.backdrop]){cfg.color=old[cfg.backdrop];cfg.backdrop="color";}else cfg.backdrop=defaults.backdrop;}
 cfg.color=hex(cfg.color);
 const root=make("section",{id:"mosaic-canvas-study"});root.setAttribute("aria-label","Mosaic evaluation backdrop");
 const title=make("strong",{textContent:"Canvas"});
 const backdrop=make("select");backdrop.setAttribute("aria-label","Backdrop");
 for(const k of BACKDROPS)backdrop.append(make("option",{value:k,textContent:({photo:"Original photograph",black:"Pure black",charcoal:"Charcoal",gray:"Mid gray",white:"Pure white",color:"Custom color",gradient:"Luminance ramp",bands:"Grayscale steps",checker:"Checkerboard",spectrum:"Color boundaries"})[k]}));
 const label=make("label");label.append(make("span",{textContent:"Backdrop"}),backdrop);
 const color=make("input",{type:"color",value:cfg.color});color.setAttribute("aria-label","Custom backdrop color");
 const actions=make("div",{className:"canvas-header-actions"});if(reviewButton)actions.append(reviewButton);if(toggle)actions.append(toggle);
 root.append(title,label,color,actions);
 // Both selectors operate on the same authored backdrop state and actual
 // GPU scene source. The inspector is not a separate preview.
 const inspectorSelect=backdrop.cloneNode(true),inspectorColor=color.cloneNode(true);
 const inspectorLabel=make("label",{className:"canvas-inspector-field"}),inspectorColorLabel=make("label",{className:"canvas-inspector-field"});
 inspectorLabel.append(make("span",{textContent:"Backdrop"}),inspectorSelect);
 inspectorColorLabel.append(make("span",{textContent:"Custom color"}),inspectorColor);
 const reset=make("button",{type:"button",textContent:"Reset scene",ariaLabel:"Reset backdrop"});
 if(backdropHost)backdropHost.append(inspectorLabel,inspectorColorLabel,reset);
 const image=make("img",{id:"mosaic-canvas-backdrop",alt:"",draggable:false});image.setAttribute("aria-hidden","true");image.hidden=true;
 document.body.prepend(image);document.body.append(root);
 let revision=0,sourceKey=null;
 function sync(){
  backdrop.value=inspectorSelect.value=cfg.backdrop;color.value=inspectorColor.value=cfg.color;color.hidden=inspectorColorLabel.hidden=cfg.backdrop!=="color";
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
 for(const n of [backdrop,inspectorSelect])n.onchange=()=>{cfg.backdrop=n.value;sync();};
 for(const n of [color,inspectorColor])n.onchange=()=>{cfg.color=n.value;sync();};
 reset.onclick=()=>{Object.assign(cfg,defaults);sync();};sync();
 const drawer=document.getElementById("studio-mosaic-drawer"),toolbar=document.getElementById("canvas-text-panel"),rail=document.getElementById("canvas-tool-rail");
 let last="";
 function positionSpecimen(){
  const headerRect=root.getBoundingClientRect();
  document.body.style.setProperty("--studio-nav-center",(headerRect.top+headerRect.height/2)+"px");
  const top=headerRect.bottom+10;
  document.body.style.setProperty("--canvas-header-bottom",headerRect.bottom+"px");
  const toolbarRect=toolbar.getBoundingClientRect();
  document.body.style.setProperty("--canvas-footer-height",Math.max(0,innerHeight-toolbarRect.top)+"px");
  const stage=canvasStageBounds({width:innerWidth,height:innerHeight,headerBottom:headerRect.bottom,footerTop:toolbarRect.top,railRight:rail.getBoundingClientRect().right,inspector:drawer?.dataset.open==="true"?drawer.getBoundingClientRect():null,mobile:matchMedia("(max-width:720px)").matches});
  const values=[stage.width,stage.height,stage.y,stage.x];
  const next=values.join(",");if(last===next)return;last=next;
  for(const [key,value] of Object.entries({"--canvas-stage-width":values[0],"--canvas-stage-height":values[1],"--canvas-live-center":values[2],"--canvas-specimen-x":values[3]+"px"}))document.body.style.setProperty(key,typeof value==="number"?value+"px":value);
  window.dispatchEvent(new Event("dofinances:canvas-layout"));
 }
 const observer=new ResizeObserver(positionSpecimen);for(const n of [root,drawer,toolbar,rail])if(n)observer.observe(n);
 if(drawer)new MutationObserver(positionSpecimen).observe(drawer,{attributes:true,attributeFilter:["data-open","data-review"]});
 window.addEventListener("dofinances:canvas-panel-moved",positionSpecimen);
 window.addEventListener("resize",positionSpecimen,{passive:true});positionSpecimen();
}
