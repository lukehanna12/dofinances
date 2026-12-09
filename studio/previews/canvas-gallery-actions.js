// Host-owned gallery navigation; all glass optics and close poses come from
// the exact versioned LP26 package. Only authored thumbnail pixels are sampled.
const api=()=>import("./studio-notification.mjs");
const make=(tag,props={})=>Object.assign(document.createElement(tag),props);
const button=(name,label,path)=>{
 const b=make("button",{type:"button",className:"canvas-wallpaper-action canvas-wallpaper-action--"+name,ariaLabel:label});
 b.dataset.galleryAction=name;b.dataset.studioTooltipDisabled="";
 b.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+path+'</svg>';
 return b;
};
export function galleryActionInset(drawerRight,galleryRight){return Math.max(0,drawerRight-galleryRight)*1.25;}
export function mountWallpaperGalleryActions(gallery,{onReturn,signal}={}){
 const root=make("div",{className:"canvas-wallpaper-viewport"});
 const back=button("back","Return to previous inspector page",'<path d="M5 12h13m-6-6 6 6-6 6"/>');
 const confirm=button("confirm","Confirm image and return",'<path d="m5 12 4.5 4.5L19 7"/>');
 const glass=make("canvas",{ariaHidden:"true"});back.prepend(glass);confirm.hidden=true;confirm.inert=true;
 root.append(gallery,back,confirm);
 const drawer=document.getElementById("studio-mosaic-drawer"),reduced=matchMedia("(prefers-reduced-motion: reduce)");
 const source=make("canvas"),ctx=source.getContext("2d",{willReadFrequently:true}),output=glass.getContext("2d");
 let active=false,selected=false,token=0,frame=0,timer=0,worker=null,sequence=0,inFlight=false,dirty=false;
 function releaseWorker(){worker?.terminate();worker=null;inFlight=false;sequence++;dirty=false;}
 function reset(){
  token++;selected=false;back.hidden=false;back.inert=false;confirm.hidden=true;confirm.inert=true;
  for(const b of [back,confirm]){b.style.removeProperty("opacity");b.style.removeProperty("transform");delete b.dataset.lp26NotificationProgress;delete b.dataset.lp26NotificationDuration;delete b.dataset.lp26NotificationPhase;}
  delete back.dataset.lp26GlassReady;delete back.dataset.lp26GlassError;output?.clearRect(0,0,glass.width,glass.height);
 }
 function isActive(){return !signal?.aborted&&drawer?.dataset.section==="backdrop"&&!root.hidden;}
 function position(){
  if(!isActive())return;
  const d=drawer.getBoundingClientRect(),r=gallery.getBoundingClientRect();
  if(r.width>0)root.style.setProperty("--gallery-action-inset",galleryActionInset(d.right,r.right)+"px");
 }
 function schedule(){
  if(!active||selected||signal?.aborted)return;
  dirty=true;clearTimeout(timer);
  timer=setTimeout(()=>{timer=0;render();},70);
 }
 function render(){
  if(!active||selected||signal?.aborted||!dirty||inFlight||!ctx||!output)return;
  position();
  const r=back.getBoundingClientRect(),g=gallery.getBoundingClientRect();
  if(!r.width||!r.height||!g.width||!g.height)return;
  dirty=false;
  const density=devicePixelRatio||1,size=160,sw=Math.ceil(size*density),step=size/sw;
  const origin=[r.left+r.width/2-size/2,r.top+r.height/2-size/2];
  source.width=source.height=sw;ctx.setTransform(1/step,0,0,1/step,-origin[0]/step,-origin[1]/step);
  const background=getComputedStyle(drawer).backgroundColor;
  ctx.fillStyle=background;ctx.fillRect(origin[0],origin[1],size,size);
  ctx.save();ctx.beginPath();ctx.rect(g.left,g.top,g.width,g.height);ctx.clip();
  // Reconstruct the actual scroll viewport from its known image and border
  // sources (not a screenshot, CSS backdrop-filter, or invented glass).
  for(const card of gallery.children){
   if(!card.classList.contains("canvas-wallpaper-card"))continue;
   const img=card.querySelector("img"),b=card.getBoundingClientRect(),q=img.getBoundingClientRect();
   if(b.right<origin[0]||b.left>origin[0]+size||b.bottom<origin[1]||b.top>origin[1]+size)continue;
   const cs=getComputedStyle(card),border=parseFloat(cs.borderTopWidth)||0;
   ctx.beginPath();ctx.roundRect(b.left,b.top,b.width,b.height,parseFloat(cs.borderRadius)||0);
   ctx.fillStyle=cs.backgroundColor;ctx.fill();
   if(border){ctx.lineWidth=border;ctx.strokeStyle=cs.borderTopColor;ctx.stroke();}
   if(!img.complete||!img.naturalWidth||!q.width||!q.height)continue;
   const z=Math.max(q.width/img.naturalWidth,q.height/img.naturalHeight);
   ctx.save();ctx.beginPath();ctx.roundRect(q.left,q.top,q.width,q.height,parseFloat(getComputedStyle(img).borderRadius)||0);ctx.clip();
   ctx.drawImage(img,q.left+(q.width-img.naturalWidth*z)/2,q.top+(q.height-img.naturalHeight*z)/2,img.naturalWidth*z,img.naturalHeight*z);ctx.restore();
  }
  ctx.restore();
  try{
   const pixels=ctx.getImageData(0,0,sw,sw).data,job=++sequence;
   if(!worker){
    worker=new Worker(new URL("./canvas-gallery-glass-worker.js",import.meta.url),{type:"module"});
    worker.onmessage=e=>{
     const m=e.data;inFlight=false;
     if(active&&!selected&&m.job===sequence){
      if(m.error){back.dataset.lp26GlassError=m.error;delete back.dataset.lp26GlassReady;}
      else{
       glass.width=m.width;glass.height=m.height;glass.style.width=m.width/m.density+"px";glass.style.height=m.height/m.density+"px";
       output.putImageData(new ImageData(new Uint8ClampedArray(m.pixels),m.width,m.height),0,0);
       back.dataset.lp26GlassReady="regular-dark";delete back.dataset.lp26GlassError;
      }
     }
     if(dirty)schedule();
    };
    worker.onerror=()=>{releaseWorker();back.dataset.lp26GlassError="worker unavailable";delete back.dataset.lp26GlassReady;};
   }
   inFlight=true;
   worker.postMessage({job,pixels:pixels.buffer,sw,step,density,rect:[r.left-origin[0],r.top-origin[1],r.width,r.height],radius:parseFloat(getComputedStyle(back).borderRadius)},[pixels.buffer]);
  }catch(e){back.dataset.lp26GlassError=String(e);delete back.dataset.lp26GlassReady;inFlight=false;}
 }
 function sync(){
  const next=isActive();
  if(next!==active){
   active=next;reset();if(!active){clearTimeout(timer);releaseWorker();}
  }
  if(active){position();schedule();}
 }
 async function select(){
  if(!active||selected)return;
  selected=true;clearTimeout(timer);releaseWorker();
  const id=++token;back.inert=true;confirm.hidden=false;confirm.inert=true;
  confirm.style.opacity="0";
  const done=()=>{if(id!==token)return;back.hidden=true;confirm.inert=false;confirm.style.removeProperty("opacity");confirm.style.removeProperty("transform");confirm.dataset.lp26NotificationPhase="visible";};
  if(reduced.matches){done();return;}
  try{
   const lp=await api();if(id!==token)return;
   const state=lp.advanceNotification(lp.advanceNotification(lp.advanceNotification(lp.notificationState(),"show"),"arrive"),"close");
   const duration=lp.notificationDuration(state.reason),r=confirm.getBoundingClientRect(),start=performance.now();
   confirm.dataset.lp26NotificationDuration=String(duration);confirm.dataset.lp26NotificationPhase="materializing";
   function tick(now){
    if(id!==token)return;
    const t=Math.max(0,Math.min(1,(now-start)/duration)),reverse=1-t;
    const p=lp.notificationPose(state,reverse,r.width,r.height),fade=lp.notificationPose(state,t,r.width,r.height);
    back.style.opacity=String(fade.opacity);
    confirm.style.opacity=String(p.opacity);
    confirm.style.transform="translate("+p.translation[0]+"px,"+p.translation[1]+"px) scale("+p.scale.join(",")+")";
    confirm.dataset.lp26NotificationProgress=String(reverse);
    if(t<1)requestAnimationFrame(tick);else done();
   }
   tick(start);
  }catch(e){console.error("LP26 gallery notification unavailable",e);done();}
 }
 back.onclick=confirm.onclick=()=>onReturn?.();
 const observer=new ResizeObserver(()=>{if(active){position();schedule();}});observer.observe(gallery);if(drawer)observer.observe(drawer);
 gallery.addEventListener("scroll",schedule,{passive:true,signal});
 gallery.addEventListener("load",schedule,{capture:true,signal});
 window.addEventListener("dofinances:canvas-panel-moved",sync,{signal});
 window.addEventListener("resize",()=>{if(active){position();schedule();}},{signal});
 signal?.addEventListener("abort",()=>{token++;clearTimeout(timer);observer.disconnect();releaseWorker();},{once:true});
 void api().catch(()=>{});
 return {root,select};
}
