// Dedicated Studio Themes host. The optical operations are imported unchanged
// from the verified LP26 browser distribution, not the old site shader.
import {mountStudioThemes} from "./themes-detail-entry.js";
import {alphaContours,contourDeviation} from "./home-dashboard/dashboard-glass-local-title.js";
const body=document.body,base=body.dataset.lp26Default,storageKey="studio.themes.lp26.release.v1";
const valid=x=>x&&/^[a-f0-9]{40}$/.test(x.sourceCommit)&&typeof x.version==="string";
let selected={sourceCommit:base,version:body.dataset.lp26Version};
try{const p=JSON.parse(localStorage.getItem(storageKey));if(valid(p))selected=p;}catch{}
const pathFor=p=>p.sourceCommit===base?"/assets/themes-lp26/"+base+"/":"/themes-library/"+p.sourceCommit+"/";
const load=p=>import(pathFor(p)+"index.mjs");
const outlet=document.querySelector("#public-route-content");
outlet.hidden=false;
const host=outlet.firstElementChild;
const mounted=mountStudioThemes(host,{onBack:()=>location.assign("/landing-page"),onExitComplete:()=>location.assign("/landing-page")});
Object.defineProperty(window,"__dofPublicRouter",{value:Object.freeze({state:"themes",route:"/themes"})});
addEventListener("popstate",()=>mounted.syncLocation());addEventListener("hashchange",()=>mounted.syncLocation());

const bar=document.createElement("div");bar.className="lp26-update";
const button=document.createElement("button");button.type="button";button.textContent="Update LP26";
const status=document.createElement("output");status.setAttribute("aria-live","polite");bar.append(status,button);body.append(bar);
function label(){status.textContent="LP26 "+selected.version+" · "+selected.sourceCommit.slice(0,8);}
label();
let library,disposed=false,renderers=[],frame=0,running=false,dirty=false,scene,sourceKey="",vectorKey="",vectors=[];
async function verifyApi(p){
 const l=await load(p);
 for(const k of ["ContinuousScene","Glass","glassEffect","createCanvasRenderer","prepareVectorPath","render","presentationRGBA8"])if(typeof l[k]!=="function")throw Error("Incompatible LP26 browser API: "+k);
 return l;
}
button.addEventListener("click",async()=>{
 button.disabled=true;status.textContent="Checking qualified releases…";
 try{
  const response=await fetch("https://dofinances.com/api/studio/themes-library/update",{method:"POST",credentials:"include",headers:{"Content-Type":"application/json"},body:"{}"});
  const result=await response.json();
  if(!response.ok)throw Error(result.error||"Update failed");
  if(!valid(result))throw Error("Invalid release metadata");
  if(result.sourceCommit===selected.sourceCommit){label();status.textContent+=" · current";return;}
  // Fetch and import only on explicit click; retain the previous release if
  // propagation, compatibility, or storage fails. Reload starts a new run.
  const next=await verifyApi(result);
  for(const name of ["vector-path.wgsl","continuous.wgsl","canvas.wgsl"]){const r=await fetch(pathFor(result)+name);if(!r.ok)throw Error("Release assets are not yet available");}
  const probeScene=new next.ContinuousScene(2,2,new Float32Array([.2,.2,.2,1,.2,.2,.2,1,.2,.2,.2,1,.2,.2,.2,1]));
  const probe=await next.createCanvasRenderer({width:4,height:4},probeScene,{offscreen:true});
  try{probe.draw(next.glassEffect({rect:[0,0,4,4],shape:"rectangle",glass:next.Glass.regular}),{samples:1});await probe.idle();if((await probe.readPixels()).length!==64)throw Error("New release render probe failed");}
  finally{probe.dispose();}
  localStorage.setItem(storageKey,JSON.stringify(result));
  location.reload();
 }catch(e){status.textContent="Update failed: "+e.message;}finally{button.disabled=false;}
});
const linear=Float32Array.from({length:256},(_,i)=>{const v=i/255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;});
const hero=host.querySelector(".project-detail-hero"),back=host.querySelector(".public-projects-back"),photo=hero?.querySelector(".project-showcase-photo"),boundary=hero?.querySelector(".project-showcase-regular-boundary");
function source(w,h,bandHeight){
 const canvas=document.createElement("canvas");canvas.width=Math.min(1024,Math.max(1,Math.ceil(w)));canvas.height=Math.min(640,Math.max(1,Math.ceil(h)));
 const x=canvas.getContext("2d",{willReadFrequently:true});x.fillStyle="#262521";x.fillRect(0,0,canvas.width,canvas.height);
 if(photo?.naturalWidth){const scale=Math.max(canvas.width/photo.naturalWidth,canvas.height/photo.naturalHeight);const dw=photo.naturalWidth*scale,dh=photo.naturalHeight*scale;x.drawImage(photo,(canvas.width-dw)/2,(canvas.height-dh)/2,dw,dh);}
 const fade=bandHeight/h*canvas.height,gradient=x.createLinearGradient(0,canvas.height-fade,0,canvas.height);
 for(const [t,a] of [[0,0],[.125,.043],[.25,.15625],[.375,.316],[.5,.5],[.625,.684],[.75,.84375],[.875,.957],[1,1]])gradient.addColorStop(t,"rgba(38,37,33,"+a+")");
 x.fillStyle=gradient;x.fillRect(0,canvas.height-fade,canvas.width,fade);
 const rgba=x.getImageData(0,0,canvas.width,canvas.height).data,f=new Float32Array(rgba.length);
 for(let i=0;i<rgba.length;i+=4){f[i]=linear[rgba[i]];f[i+1]=linear[rgba[i+1]];f[i+2]=linear[rgba[i+2]];f[i+3]=rgba[i+3]/255;}
 return new library.ContinuousScene(canvas.width,canvas.height,f,{origin:[w/canvas.width/2,h/canvas.height/2],step:[w/canvas.width,h/canvas.height]});
}
function teardown(){for(const r of renderers){r.renderer?.dispose();r.canvas.remove();r.element.classList.remove("lp26-active");}renderers=[];for(const v of vectors){v.canvas.remove();v.element.classList.remove("lp26-vector-active");}vectors=[];vectorKey="";}
const title=hero?.querySelector(".project-showcase-title"),icon=hero?.querySelector(".project-showcase-lucide");
function contour(element,box,scale){
 const b=element.getBoundingClientRect(),w=b.width,h=b.height,pad=3;
 const c=document.createElement("canvas");c.width=Math.ceil((w+pad*2)*scale);c.height=Math.ceil((h+pad*2)*scale);
 if(c.width*c.height>10000000)throw Error("Vector host contour budget exceeded");
 const x=c.getContext("2d",{willReadFrequently:true});x.scale(scale,scale);
 if(element===icon)x.drawImage(icon,pad,pad,w,h);
 else{
  const style=getComputedStyle(element);x.font=style.fontStyle+" "+style.fontWeight+" "+style.fontSize+" "+style.fontFamily;
  x.letterSpacing=style.letterSpacing==="normal"?"0px":style.letterSpacing;x.fontKerning=style.fontKerning||"auto";x.fillStyle="#fff";
  const m=x.measureText(element.textContent),y=(h-m.fontBoundingBoxAscent-m.fontBoundingBoxDescent)/2+m.fontBoundingBoxAscent;
  x.fillText(element.textContent,pad,pad+y);
 }
 const result=alphaContours(x.getImageData(0,0,c.width,c.height).data,c.width,c.height,scale,.06,[pad,pad],4);c.width=c.height=0;
 return result.contours;
}
function vectorPath(element,box){
 const a=contour(element,box,4),b=contour(element,box,8);
 if(a.length!==b.length||Math.max(contourDeviation(a,b),contourDeviation(b,a))>.4)throw Error("Host vector contour did not converge");
 const r=element.getBoundingClientRect(),dx=r.left-box.left,dy=r.top-box.top;
 return library.prepareVectorPath(b.map(c=>c.map(segment=>segment.map(([x,y])=>[x+dx,y+dy]))),{fillRule:"evenodd",tolerance:.015});
}
async function drawVectors(box,dpr){
 const key=[sourceKey,dpr,...[title,icon].flatMap(e=>{const b=e?.getBoundingClientRect();return b?[b.left-box.left,b.top-box.top,b.width,b.height]:[];}),icon?.naturalWidth].join("|");
 if(vectorKey===key)return;
 for(const v of vectors){v.canvas.remove();v.element.classList.remove("lp26-vector-active");}vectors=[];
 const failures=[];
 for(const element of [title,icon]){
  if(!element||element===icon&&!icon.naturalWidth)continue;
  try{
   const b=element.getBoundingClientRect();if(!b.width||!b.height)continue;
   const path=vectorPath(element,box),x=b.left-box.left,y=b.top-box.top,w=Math.max(1,Math.round(b.width*dpr)),h=Math.max(1,Math.round(b.height*dpr));
   const surface=library.glassEffect({rect:[x,y,b.width,b.height],shape:"path",path,glass:new library.Glass({style:"clear",scheme:"dark",tint:element===icon?[1,1,1,.2]:null})});
   const pixels=await library.render(surface,scene,{width:w,height:h,origin:[x,y],density:dpr,magnification:1,samples:1},undefined,{backend:"auto"});
   if(disposed)return;
   const canvas=document.createElement("canvas");canvas.className="lp26-vector";canvas.width=w;canvas.height=h;canvas.style.cssText="left:"+x+"px;top:"+y+"px;width:"+b.width+"px;height:"+b.height+"px";canvas.setAttribute("aria-hidden","true");
   canvas.getContext("2d").putImageData(new ImageData(library.presentationRGBA8(pixels,w,h),w,h),0,0);
   hero.append(canvas);element.classList.add("lp26-vector-active");vectors.push({element,canvas});
  }catch(e){failures.push((element===title?"Title":"Icon")+": "+e.message);}
 }
 vectorKey=key;body.dataset.lp26VectorLayers=String(vectors.length);
 if(failures.length){body.dataset.lp26VectorError=failures.join("; ");status.textContent="LP26 "+selected.sourceCommit.slice(0,8)+" · "+failures.join("; ");}
 else delete body.dataset.lp26VectorError;
}
async function draw(){
 if(disposed||running||!library||!hero||!back)return;
 running=true;dirty=false;
 try{
  const box=hero.getBoundingClientRect(),b=back.getBoundingClientRect(),height=boundary?.getBoundingClientRect().height||Math.min(112,box.height),dpr=devicePixelRatio*(visualViewport?.scale||1);
  if(box.width<=0||box.height<=0||b.width<=0||b.height<=0)return;
  const key=[box.width,box.height,height,photo?.naturalWidth,photo?.naturalHeight,photo?.currentSrc].join("|");
  if(renderers[0]?.key!==key){
   teardown();scene=source(box.width,box.height,height);sourceKey=key;
   for(const [element,cls] of [[hero,"lp26-band"],[back,"lp26-chip"]]){
    const canvas=document.createElement("canvas");canvas.className=cls;canvas.setAttribute("aria-hidden","true");element.prepend(canvas);
    const item={canvas,element,key,renderer:null};renderers.push(item);item.renderer=await library.createCanvasRenderer(canvas,scene);
   }
  }
  const specs=[{x:0,y:box.height-height,w:box.width,h:height,r:0,style:"clear"},{x:b.left-box.left,y:b.top-box.top,w:b.width,h:b.height,r:10,style:"regular"}];
  for(let i=0;i<renderers.length;i++){
   const {canvas,element,renderer}=renderers[i],s=specs[i],w=Math.max(1,Math.round(s.w*dpr)),h=Math.max(1,Math.round(s.h*dpr));
   if(canvas.width!==w)canvas.width=w;if(canvas.height!==h)canvas.height=h;canvas.style.height=s.h+"px";
   const surface=library.glassEffect({rect:[s.x,s.y,s.w,s.h],shape:s.r?"rounded-rectangle":"rectangle",radii:[s.r,s.r,s.r,s.r],glass:new library.Glass({style:s.style,scheme:"dark"})});
   renderer.draw(surface,{origin:[s.x,s.y],density:dpr,magnification:1,samples:2});
   await renderer.idle();element.classList.add("lp26-active");
  }
  body.dataset.lp26Rendered=selected.sourceCommit;
  await drawVectors(box,dpr);
 }catch(e){teardown();status.textContent="LP26 render failed: "+e.message;body.dataset.lp26Error=e.message;}
 finally{running=false;if(dirty)schedule();}
}
function schedule(){dirty=true;if(!running&&!frame)frame=requestAnimationFrame(()=>{frame=0;void draw();});}
const observer=new ResizeObserver(schedule);for(const n of [hero,back,title,icon])if(n)observer.observe(n);
addEventListener("resize",schedule);visualViewport?.addEventListener("resize",schedule);
photo?.addEventListener("load",schedule);icon?.addEventListener("load",schedule);document.fonts?.ready.then(schedule);addEventListener("pagehide",()=>{disposed=true;observer.disconnect();cancelAnimationFrame(frame);teardown();mounted.unmount();},{once:true});
try{
 library=await verifyApi(selected);
}catch(e){
 selected={sourceCommit:base,version:body.dataset.lp26Version};status.textContent="Selected release unavailable; using "+base.slice(0,8);
 try{library=await verifyApi(selected);}catch(err){status.textContent="LP26 unavailable: "+err.message;}
}
if(library)schedule();
