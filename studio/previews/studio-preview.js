(()=>{"use strict";
  const button=document.getElementById("studio-preview-toggle"),sidebar=document.getElementById("studio-preview-sidebar");
  if(!button||!sidebar)return;
  const key="dofinances.studio.navigation.v1",size=40,edge=2,gap=8;
  let saved={};
  try{saved=JSON.parse(sessionStorage.getItem(key)||"{}")||{}}catch{}
  let open=saved.open===true||new URLSearchParams(location.search).has("mosaic-popout"),position={x:Number.isFinite(saved.x)?saved.x:14,y:Number.isFinite(saved.y)?saved.y:Math.max(62,innerHeight-64)},drag=null,suppressClick=false;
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
  if(clock){
    // Local Studio preference only; no site-wide default color is invented.
    const panel=document.createElement("section");
    panel.id="studio-clock-tint";
    panel.innerHTML='<h2>Clock text tint</h2><label>Target <select data-clock-target><option value="action">See Projects</option><option value="brand">DoFinances</option></select></label><label>Color <input type="color" data-clock-color value="#ffffff"></label><label>RGB(A) / hex <input type="text" data-clock-hex value="#ffffffff" maxlength="100" spellcheck="false"></label><label>Alpha <output data-clock-alpha-output>100%</output><input type="range" data-clock-alpha min="0" max="1" step="0.001" value="1"></label><button type="button" data-clock-reset>Reset to untinted</button><p>Adaptive material | Requires WebGPU</p>';
    sidebar.append(panel);
    const q=name=>panel.querySelector("[data-clock-"+name+"]");
    const target=q("target"),color=q("color"),hex=q("hex"),alpha=q("alpha");
    const storageKey="dofinances.studio.clock-tint.v2",owners={action:clock,brand:document.getElementById("dashboard-title")};
    const defaults=()=>({hex:"#ffffff",alpha:1,enabled:false});
    const states={action:defaults(),brand:defaults()};
    const unit=v=>Math.max(0,Math.min(1,v));
    try{
      const current=localStorage.getItem(storageKey),legacy=current===null;
      const saved=JSON.parse(current??localStorage.getItem("dofinances.studio.clock-tint.v1")??"{}");
      for(const name of Object.keys(states)){
        const x=saved[name];
        if(x&&/^#[0-9a-f]{6}$/i.test(x.hex)&&Number.isFinite(x.alpha))
          states[name]={hex:x.hex,alpha:unit(x.alpha)*(legacy&&Number.isFinite(x.strength)?unit(x.strength):1),enabled:x.enabled===true};
      }
      if(legacy){localStorage.setItem(storageKey,JSON.stringify(states));localStorage.removeItem("dofinances.studio.clock-tint.v1");}
    }catch{}
    const byte=v=>Math.round(v*255).toString(16).padStart(2,"0");
    function apply(name){
      const node=owners[name],x=states[name];if(!node)return;
      if(x.enabled){
        // Floating alpha preserves slider precision independently of hex.
        const rgb=[1,3,5].map(i=>parseInt(x.hex.slice(i,i+2),16)/255);
        node.dataset.clockTint=[...rgb,x.alpha].join(" ");
      }else{
        delete node.dataset.clockTint;
      }
    }
    function paint(){
      const x=states[target.value];color.value=x.hex;hex.value=Math.abs(parseInt(byte(x.alpha),16)/255-x.alpha)<1e-12?x.hex+byte(x.alpha):"rgba("+[1,3,5].map(i=>parseInt(x.hex.slice(i,i+2),16)).join(", ")+", "+x.alpha+")";
      alpha.value=x.alpha;
      q("alpha-output").value=(x.alpha*100).toFixed(1)+"%";
      q("reset").disabled=!x.enabled;
    }
    function commit(patch){
      const name=target.value;Object.assign(states[name],patch);apply(name);paint();
      try{localStorage.setItem(storageKey,JSON.stringify(states))}catch{}
    }
    target.addEventListener("change",paint);
    window.addEventListener("storage",e=>{
      if(e.key!==storageKey&&e.key!==null)return;
      try{const saved=JSON.parse(e.newValue||"{}");for(const name of Object.keys(states)){const x=saved[name];states[name]=x&&/^#[0-9a-f]{6}$/i.test(x.hex)&&Number.isFinite(x.alpha)?{hex:x.hex,alpha:unit(x.alpha),enabled:x.enabled===true}:defaults();apply(name);}paint();panel.dispatchEvent(new Event("change"));}catch{}
    });
    color.addEventListener("input",()=>commit({hex:color.value,enabled:true}));
    hex.addEventListener("change",()=>{
      const v=hex.value.trim();
      if(/^#[0-9a-f]{6}(?:[0-9a-f]{2})?$/i.test(v))
        commit({hex:v.slice(0,7).toLowerCase(),alpha:v.length===9?parseInt(v.slice(7),16)/255:1,enabled:true});
      else{
        const m=/^(rgb|rgba)\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*((?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?))?\s*\)$/i.exec(v);
        if(m&&m.slice(2,5).every(c=>Number(c)<=255)&&(m[1].toLowerCase()==="rgba"?m[5]!==undefined:m[5]===undefined)&&Number(m[5]??1)<=1)
          commit({hex:"#"+m.slice(2,5).map(c=>Number(c).toString(16).padStart(2,"0")).join(""),alpha:Number(m[5]??1),enabled:true});
        else paint();
      }
    });
    alpha.addEventListener("input",()=>commit({alpha:Number(alpha.value),enabled:true}));
    q("reset").addEventListener("click",()=>commit({enabled:false}));
    for(const name of Object.keys(states))apply(name);
    paint();
    let finger=null;
    const pressed=value=>{
      if(clock.hasAttribute("data-studio-clock-touch-pressed")!==value)
        clock.toggleAttribute("data-studio-clock-touch-pressed",value);
    };
    clock.addEventListener("pointerdown",e=>{
      if(e.pointerType!=="touch"||!e.isPrimary||finger!==null)return;
      finger=e.pointerId;pressed(true);
    },{passive:true});
    window.addEventListener("pointermove",e=>{
      if(e.pointerId!==finger)return;
      const r=clock.getBoundingClientRect();
      pressed(e.clientX>=r.left&&e.clientX<=r.right&&e.clientY>=r.top&&e.clientY<=r.bottom);
    },{passive:true,capture:true});
    const finish=e=>{if(e.pointerId!==finger)return;finger=null;pressed(false);};
    for(const type of ["pointerup","pointercancel","lostpointercapture"])
      window.addEventListener(type,finish,{passive:true,capture:true});
    window.addEventListener("blur",()=>{finger=null;pressed(false);});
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