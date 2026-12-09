// Render the same LP26 window and fixed optical source if WebGPU is not
// available. The worker never reads or moves the scrolling DOM.
import {paintTemplateTopbarSource,TEMPLATE_TOPBAR_WINDOW} from "./project-template-topbar.mjs";
export function mountTemplateTopbarFallback(host){
 const bar=document.getElementById("global-menu"),hero=host.querySelector("[data-project-detail-hero]");
 if(!bar||!hero)return {dispose(){}};
 const target=document.createElement("canvas");target.id="studio-template-topbar-fallback";target.hidden=true;target.setAttribute("aria-hidden","true");bar.prepend(target);
 const image=hero.querySelector("img.project-showcase-photo"),source=document.createElement("canvas");
 let worker=null,disposed=false,sequence=0,last="",timer=0;
 const audit=()=>window.__dashboardWebGPU;
 const gpuReady=()=>bar.hasAttribute("data-studio-topbar-glass-ready");
 function schedule(){
  if(disposed)return;clearTimeout(timer);timer=setTimeout(render,80);
 }
 function render(){
  if(disposed||gpuReady()||!image?.complete||!image.naturalWidth)return;
  // During GPU startup, wait for its explicit final outcome. No simultaneous
  // full CPU and GPU optical work during ordinary device startup.
  if(!["unavailable","fallback","error"].includes(audit()?.status)&&!["unavailable","fallback"].includes(document.getElementById("cta6-mosaic")?.dataset.glassStartup)){timer=setTimeout(render,300);return;}
  const w=bar.clientWidth,h=bar.clientHeight,hh=hero.offsetHeight;
  if(!(w>0&&h>0&&hh>0))return;
  const density=Math.min(2,4096/w,4096/(h+hh)),sw=Math.round(w*density),sh=Math.round((hh+h)*density);
  const key=JSON.stringify([w,h,hh,sw,sh,image.currentSrc]);
  if(key===last)return;last=key;
  const ctx=paintTemplateTopbarSource(source,image,w,hh,h,sw,sh),data=ctx.getImageData(0,0,sw,sh).data;
  try{
   worker?.terminate();worker=new Worker(new URL("./project-template-topbar-worker.mjs",import.meta.url),{type:"module"});
   const id=++sequence;
   worker.onmessage=({data:m})=>{
    if(disposed||id!==sequence||gpuReady())return;
    if(m.error){console.error("LP26 header CPU fallback",m.error);return;}
    target.width=m.width;target.height=m.height;
    target.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(m.pixels),m.width,m.height),0,0);
    const receipt={...TEMPLATE_TOPBAR_WINDOW,sourceSize:[sw,sh],size:[w,h],backend:"cpu",range:m.range};
    bar.dataset.studioTopbarCpuReceipt=JSON.stringify(receipt);
    target.hidden=false;bar.dataset.studioTopbarCpuReady="";
    if(audit())audit().projectTemplateTopbarCPU=receipt;
    worker?.terminate();worker=null;
   };
   worker.onerror=e=>console.error("LP26 header CPU worker",e.message);
   worker.postMessage({w,h,hh,sw,sh,pixels:data.buffer},[data.buffer]);
  }catch(e){console.error("LP26 header CPU fallback",e);}
  source.width=source.height=0;
 }
 const resize=new ResizeObserver(schedule);resize.observe(bar);resize.observe(hero);
 const stateObserver=new MutationObserver(schedule);stateObserver.observe(bar,{attributes:true,attributeFilter:["data-studio-topbar-glass-ready"]});
 image?.addEventListener("load",schedule);window.addEventListener("dofinances:glass-startup",schedule);schedule();
 return {dispose(){disposed=true;clearTimeout(timer);resize.disconnect();stateObserver.disconnect();image?.removeEventListener("load",schedule);window.removeEventListener("dofinances:glass-startup",schedule);worker?.terminate();target.remove();delete bar.dataset.studioTopbarCpuReady;delete bar.dataset.studioTopbarCpuReceipt;if(audit())delete audit().projectTemplateTopbarCPU;}};
}
