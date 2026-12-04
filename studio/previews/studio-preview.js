(()=>{"use strict";
  const button=document.getElementById("studio-preview-toggle"),sidebar=document.getElementById("studio-preview-sidebar");
  if(!button||!sidebar)return;
  const key="dofinances.studio.navigation.v1",size=40,edge=2,gap=8;
  let saved={};
  try{saved=JSON.parse(sessionStorage.getItem(key)||"{}")||{}}catch{}
  let open=saved.open===true,position={x:Number.isFinite(saved.x)?saved.x:14,y:Number.isFinite(saved.y)?saved.y:Math.max(62,innerHeight-64)},drag=null,suppressClick=false;
  const persist=()=>{try{sessionStorage.setItem(key,JSON.stringify({open,...position}))}catch{}};
  const current=location.pathname.replace(/\/+$/,"")||"/";
  for(const link of sidebar.querySelectorAll("a")){
    if(new URL(link.href).pathname.replace(/\/+$/,"")===current)link.setAttribute("aria-current","page");
  }
  function constrain(x,y){
    const maxX=Math.max(edge,innerWidth-size-edge),maxY=Math.max(edge,innerHeight-size-edge);
    const minX=open?Math.min(maxX,Math.ceil(sidebar.getBoundingClientRect().width)+gap):edge;
    return {x:Math.max(minX,Math.min(maxX,x)),y:Math.max(edge,Math.min(maxY,y))};
  }
  function place(x=position.x,y=position.y){
    position=constrain(x,y);
    button.style.setProperty("--studio-x",position.x+"px");
    button.style.setProperty("--studio-y",position.y+"px");
  }
  function render(){
    sidebar.dataset.open=String(open);sidebar.inert=!open;
    button.setAttribute("aria-expanded",String(open));
    button.setAttribute("aria-label",(open?"Close":"Open")+" Studio navigation");
    place();persist();
  }
  // Avoid firing a toggle when a pointer gesture was a drag.
  button.addEventListener("pointerdown",event=>{
    if(!event.isPrimary||event.button!==0)return;
    suppressClick=false;
    drag={id:event.pointerId,x:event.clientX,y:event.clientY,startX:position.x,startY:position.y,moved:false};
    button.setPointerCapture(event.pointerId);
  });
  button.addEventListener("pointermove",event=>{
    if(!drag||drag.id!==event.pointerId)return;
    const dx=event.clientX-drag.x,dy=event.clientY-drag.y;
    if(!drag.moved&&Math.hypot(dx,dy)<4)return;
    drag.moved=true;button.dataset.dragging="";
    place(drag.startX+dx,drag.startY+dy);
  });
  function finish(event){
    if(!drag||drag.id!==event.pointerId)return;
    suppressClick=drag.moved;drag=null;delete button.dataset.dragging;persist();
    if(button.hasPointerCapture(event.pointerId))button.releasePointerCapture(event.pointerId);
  }
  button.addEventListener("pointerup",finish);
  button.addEventListener("pointercancel",finish);
  button.addEventListener("lostpointercapture",finish);
  button.addEventListener("click",event=>{
    if(suppressClick&&event.detail!==0){suppressClick=false;event.preventDefault();return;}
    suppressClick=false;open=!open;render();
  });
  button.addEventListener("keydown",event=>{
    const d={ArrowLeft:[-12,0],ArrowRight:[12,0],ArrowUp:[0,-12],ArrowDown:[0,12]}[event.key];
    if(!d)return;event.preventDefault();place(position.x+d[0],position.y+d[1]);persist();
  });
  window.addEventListener("resize",()=>{place();persist()},{passive:true});
  window.addEventListener("pageshow",event=>{if(event.persisted){try{const s=JSON.parse(sessionStorage.getItem(key)||"{}");open=s.open===true;if(Number.isFinite(s.x)&&Number.isFinite(s.y))position={x:s.x,y:s.y}}catch{}render()}});
  // Touch browsers can defer :active until a tap is recognized. The clock
  // needs immediate optical feedback and cancellation on a drag, using
  // the existing renderer's pointer frame scheduling (no independent loop).
  const clock=document.querySelector("[data-studio-projects-clock]");
  const drawer=document.getElementById("studio-mosaic-drawer");
  if(clock&&drawer&&document.body.dataset.studioCanvas!=="true"){
    // Local Studio preference only; no site-wide default color is invented.
    const panel=document.createElement("section");
    panel.id="studio-clock-tint";
    panel.innerHTML='<h2>Clock text tint</h2><label>Target <select data-clock-target><option value="action">Projects</option><option value="signin">Sign in</option><option value="downloads">Downloads</option><option value="settings">Settings</option><option value="brand">DoFinances</option></select></label><label>Color <input type="color" data-clock-color value="#ffffff"></label><label>RGB(A) / hex <input type="text" data-clock-hex value="#ffffffff" maxlength="100" spellcheck="false"></label><label>Alpha <output data-clock-alpha-output>100%</output><input type="range" data-clock-alpha min="0" max="1" step="0.001" value="1"></label><button type="button" data-clock-reset>Reset to untinted</button><p>Adaptive material | Requires WebGPU</p>';
    drawer.append(panel);

  }
  // Keep original pointer/click effects: prevent only navigation default
  // actions. The copied public router also refuses every route push.
  if(document.body.dataset.studioPreview==="landing-page"||document.body.dataset.studioPreview==="project-example"){
    const stop=event=>{
      const a=event.target.closest?.("a[href]");
      if(!a||sidebar.contains(a))return;
      if(a.getAttribute("href")?.startsWith("#"))return;
      event.preventDefault();
    };
    document.addEventListener("click",stop,true);
    document.addEventListener("auxclick",stop,true);
  }
  render();
})();