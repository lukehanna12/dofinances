(()=>{
  "use strict";
  const button=document.getElementById("studio-preview-toggle"),sidebar=document.getElementById("studio-preview-sidebar"),collapse=document.getElementById("studio-preview-collapse");
  if(!button||!sidebar||!collapse)return;
  const key="dofinances.studio.navigation.v1",reduced=matchMedia("(prefers-reduced-motion: reduce)");
  let saved={};try{saved=JSON.parse(sessionStorage.getItem(key)||"{}")||{}}catch{}
  let phase="closed",timer=0,notificationAnimation=0;
  const notificationModule=()=>import("./studio-notification.mjs");
  const detailBacks=()=>[...document.querySelectorAll(".public-project-detail [data-project-detail-back],[data-studio-template-dock-back]")];
  const detailBack=()=>document.body.hasAttribute("data-studio-template-docked")?document.querySelector("[data-studio-template-dock-back]"):document.querySelector(".public-project-detail [data-project-detail-back]");
  function clearNotificationPose(b,clearState=true){
    if(!b)return;
    b.style.removeProperty("opacity");b.style.removeProperty("transform");
    if(clearState){delete b.dataset.lp26NotificationClose;delete b.dataset.lp26NotificationProgress;delete b.dataset.lp26NotificationDuration;}
  }
  function resetDetailBack(){for(const b of detailBacks()){clearNotificationPose(b);}}
  function syncDetailBack(){const active=detailBack();for(const b of detailBacks()){b.inert=phase!=="closed"||b!==active;b.hidden=phase==="open"||phase==="closing";}}
  function restoreSidebar(open){
    document.body.dataset.studioNavRestoring="";
    if(open)showSidebar();else{sidebar.dataset.open="false";sidebar.inert=true;showButton();}
    sidebar.getBoundingClientRect();
    delete document.body.dataset.studioNavRestoring;
  }
  // A route selection can occur during the first drawer expansion. Finish
  // that transition synchronously; the persistent shell must arrive open,
  // never carry an in-flight expansion into the next detail route.
  sidebar.addEventListener("click",event=>{
    const link=event.target.closest("a[href]");
    if(phase!=="open"||!link||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||link.target==="_blank"||new URL(link.href).origin!==location.origin)return;
    document.body.dataset.studioNavRestoring="";
    sidebar.getBoundingClientRect();
    delete document.body.dataset.studioNavRestoring;
  },true);
  const persist=open=>{try{sessionStorage.setItem(key,JSON.stringify({open}))}catch{}};
  const wake=()=>window.dispatchEvent(new CustomEvent("dofinances:studio-mosaic-change",{detail:{urgent:true}}));
  function syncCurrentPage(){
    const current=location.pathname.replace(/\/+$/,"")||"/";
    let update=sidebar.querySelector('a[href*="update-lp26.yml"]');
    if(current==="/themes"&&!update){
      update=document.createElement("a");update.href="https://github.com/lukehanna12/dofinances/actions/workflows/update-lp26.yml";update.target="_blank";update.rel="noopener noreferrer";update.title="Open the authenticated manual GitHub update workflow";update.textContent="Update LP26 ↗";sidebar.querySelector("nav")?.append(update);
    }else if(current!=="/themes")update?.remove();
    for(const link of sidebar.querySelectorAll("a")){
      if(new URL(link.href).pathname.replace(/\/+$/,"")===current)link.setAttribute("aria-current","page");
      else link.removeAttribute("aria-current");
    }
  }
  syncCurrentPage();
  window.addEventListener("popstate",syncCurrentPage);
  window.addEventListener("pageshow",syncCurrentPage);
  window.addEventListener("dofinances:public-route-mounted",syncCurrentPage);
  window.addEventListener("dofinances:home-restore",syncCurrentPage);
  function setPhase(next){
    phase=next;document.body.dataset.studioNavPhase=next;
  }
  function resetGlyph(){
    for(const glyph of button.querySelectorAll("svg")){
      glyph.style.removeProperty("opacity");glyph.style.removeProperty("filter");glyph.style.removeProperty("transform");delete glyph.dataset.projectDismissBaseAlpha;
    }
  }
  function showButton(focus=false){
    clearNotificationPose(button);resetGlyph();
    button.hidden=false;button.inert=false;button.setAttribute("aria-expanded","false");
    setPhase("closed");resetDetailBack();syncDetailBack();wake();if(focus)(detailBack()||button).focus({preventScroll:true});
  }
  function hideButton(){
    button.hidden=true;button.inert=true;
    const glass=document.getElementById("studio-sidebar-glass");if(glass)glass.hidden=true;
    wake();
  }
  function showSidebar(focus=false){
    clearTimeout(timer);timer=0;
    // Never let the moving drawer occlude a still-visible optical chip.
    hideButton();clearNotificationPose(button,false);resetGlyph();
    setPhase("open");sidebar.dataset.open="true";sidebar.inert=false;
    button.setAttribute("aria-expanded","true");persist(true);syncDetailBack();
    if(focus)collapse.focus({preventScroll:true});
  }
  function openSidebar(){void dismissNotification(button);}
  function closeSidebar(){
    if(phase==="dismissing"){notificationAnimation++;clearTimeout(timer);timer=0;showButton(true);persist(false);return;}
    if(phase!=="open")return;
    setPhase("closing");sidebar.inert=true;sidebar.dataset.open="false";button.setAttribute("aria-expanded","false");persist(false);
    const finish=()=>{if(phase!=="closing")return;clearTimeout(timer);timer=0;showButton(true);};
    if(reduced.matches){finish();return;}
    timer=setTimeout(finish,350);
  }
  sidebar.addEventListener("transitionend",e=>{
    if(e.target===sidebar&&e.propertyName==="transform"&&phase==="closing"){clearTimeout(timer);timer=0;showButton(true);}
  });
  // Both the standalone Studio opener and its detail counterpart use the
  // pinned LP26 notification close state, timing and pose. Host presentation
  // only transports that pose to the DOM and the shared GPU geometry reader.
  async function dismissNotification(b){
    if(phase!=="closed"||!b||b.hidden||!b.isConnected)return;
    setPhase("dismissing");b.inert=true;
    if(reduced.matches){showSidebar(true);return;}
    const token=++notificationAnimation,detail=b!==button,root=detail?document.querySelector(".public-project-detail"):null;
    // A deep-link scroll or responsive reflow can hand the same logical
    // back action from the hero to its docked counterpart mid-dismissal.
    // Retain the native animation state and transfer only the DOM pose.
    const current=()=>token===notificationAnimation&&phase==="dismissing"&&(detail?root?.isConnected&&root===document.querySelector(".public-project-detail")&&!!detailBack():button.isConnected);
    function activeBack(){
      const next=detail?detailBack():button;
      if(next!==b){clearNotificationPose(b);b=next;b.inert=true;}
      return b;
    }
    try{
      const lp=await notificationModule();
      if(!current()){if(token===notificationAnimation&&phase==="dismissing")showSidebar(true);return;}
      activeBack();
      let state=lp.advanceNotification(lp.advanceNotification(lp.notificationState(),"show"),"arrive");
      state=lp.advanceNotification(state,"close");
      const duration=lp.notificationDuration(state.reason),rect=b.getBoundingClientRect();
      if(!(rect.width>0&&rect.height>0)){showSidebar(true);return;}
      const start=performance.now();
      let previous=start,elapsed=0;
      b.dataset.lp26NotificationDuration=String(duration);
      b.dataset.lp26NotificationClose="active";
      function step(now){
        if(!current()){if(token===notificationAnimation&&phase==="dismissing")showSidebar(true);return;}
        activeBack();
        // Preserve the LP26 duration at normal refresh rates. If a frame is
        // stalled (software GPU, resumed tab, etc.), do not jump directly
        // from the resting chip to its hidden endpoint before an intermediate
        // pose can be presented. The transition clock advances only on frames.
        elapsed+=Math.min(80,Math.max(0,now-previous));previous=now;
        const progress=Math.min(1,elapsed/duration),pose=lp.notificationPose(state,progress,rect.width,rect.height);
        b.dataset.lp26NotificationDuration=String(duration);
        b.dataset.lp26NotificationClose="active";
        b.style.opacity=String(pose.opacity);
        b.style.transform="translate("+pose.translation[0]+"px,"+pose.translation[1]+"px) scale("+pose.scale.join(",")+")";
        b.dataset.lp26NotificationProgress=String(progress);
        wake();
        if(progress<1)requestAnimationFrame(step);
        else{
          state=lp.advanceNotification(state,"finish");
          // Both physical representations describe the completed logical
          // action; a later dock handoff must not erase its receipt.
          for(const n of detail?detailBacks():[b]){n.dataset.lp26NotificationClose=state.phase;n.dataset.lp26NotificationProgress="1";n.dataset.lp26NotificationDuration=String(duration);}
          showSidebar(true);
        }
      }
      step(start);
    }catch(error){console.error("LP26 notification animation unavailable",error);if(token===notificationAnimation&&phase==="dismissing")showSidebar(true);}
  }
  function openDetailSidebar(event){
    const b=event.detail?.button;
    if(b&&detailBacks().includes(b))void dismissNotification(detailBack());
  }
  window.addEventListener("dofinances:studio-detail-back",openDetailSidebar);
  window.addEventListener("dofinances:public-route-mounted",syncDetailBack);
  // Preload the exact same package module for every Studio route.
  void notificationModule().catch(()=>{});
  button.addEventListener("click",openSidebar);
  collapse.addEventListener("click",closeSidebar);
  document.addEventListener("keydown",e=>{if(e.key==="Escape"&&(phase==="open"||phase==="dismissing")){e.preventDefault();closeSidebar();}});
  window.addEventListener("pageshow",e=>{
    if(!e.persisted)return;notificationAnimation++;clearTimeout(timer);timer=0;
    let open=false;try{open=JSON.parse(sessionStorage.getItem(key)||"{}").open===true}catch{}
    restoreSidebar(open);
  });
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
  // Touch feedback for the centered utility row only. The CSS transform
  // changes the actual DOM bounds; the shared GPU resolver reads those
  // bounds and scales the corner radii in every optical frame.
  let utilitiesMounted=false;
  function mountUtilityFeedback(){
    if(utilitiesMounted||document.body.dataset.studioPreview!=="landing-page"||document.body.dataset.studioCanvas==="true")return;
    utilitiesMounted=true;
    const utilities=[...document.querySelectorAll(".cta6-bottom-action > .studio-utility-square,.cta6-bottom-action > a[data-home-cta-glass]")];
    let held=null;
    const clearUtility=()=>{
      if(!held)return;
      delete held.node.dataset.studioUtilityHeld;held=null;wake();
    };
    for(const node of utilities){
      node.addEventListener("pointerdown",event=>{
        if(event.pointerType!=="touch"||!event.isPrimary||event.button!==0||document.body.dataset.homeLayout!=="centered")return;
        clearUtility();held={node,id:event.pointerId};node.dataset.studioUtilityHeld="";wake();
      },{passive:true});
      // Prevent the link-preview callout only during a touch hold. Mouse
      // context menus and keyboard behavior keep their normal semantics.
      node.addEventListener("contextmenu",event=>{if(held?.node===node)event.preventDefault();});
      node.addEventListener("lostpointercapture",event=>{if(held?.id===event.pointerId)clearUtility();});
      for(const type of ["transitionrun","transitionend","transitioncancel"])
        node.addEventListener(type,event=>{if(event.propertyName==="transform"||event.propertyName==="--home-cta-tint")wake();});
    }
    window.addEventListener("pointermove",event=>{
      if(held?.id!==event.pointerId)return;
      const r=held.node.getBoundingClientRect();
      if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)clearUtility();
    },{passive:true});
    for(const type of ["pointerup","pointercancel"])
      window.addEventListener(type,event=>{if(held?.id===event.pointerId)clearUtility();},{passive:true});
    for(const type of ["blur","pagehide","dofinances:public-route-mounted"])window.addEventListener(type,clearUtility);
    document.addEventListener("visibilitychange",()=>{if(document.hidden)clearUtility();});
    new MutationObserver(()=>{if(document.body.dataset.homeLayout!=="centered")clearUtility();})
      .observe(document.body,{attributes:true,attributeFilter:["data-home-layout"]});
  }
  mountUtilityFeedback();window.addEventListener("dofinances:studio-surface-changed",mountUtilityFeedback);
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
  restoreSidebar(saved.open===true);
})();
