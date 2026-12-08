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
let library,disposed=false,renderers=[],frame=0,running=false,dirty=false,scene,sourceKey="",vectorKey="",vectors=[],sharedRenderer=null,sharedTarget=null,sharedScene=null;
async function verifyApi(p){
 const l=await load(p);
 for(const k of ["ContinuousScene","Glass","glassEffect","createCanvasRenderer","prepareVectorPath","render","presentationRGBA8","nativeClockGlassVibrantLayer"])if(typeof l[k]!=="function")throw Error("Incompatible LP26 browser API: "+k);
 return l;
}
button.addEventListener("click",async()=>{
 button.disabled=true;status.textContent="Checking qualified releases…";
 try{
  const response=await fetch("https://dofinances.com/api/studio/themes-library/update",{method:"POST",credentials:"include",cache:"no-store",headers:{"Content-Type":"application/json"},body:"{}"});
  const result=await response.json();
  if(!response.ok)throw Error(result.error||"Update failed");
  if(!valid(result))throw Error("Invalid release metadata");
  if(result.sourceCommit===selected.sourceCommit){label();status.textContent+=" · current";return;}
  // Fetch and import only on explicit click; retain the previous release if
  // propagation, compatibility, or storage fails. Reload starts a new run.
  const next=await verifyApi(result);
  const files=Array.isArray(result.files)?result.files:["vector-path.wgsl","continuous.wgsl","canvas.wgsl"];
  if(files.length>40||files.some(name=>!(/^[A-Za-z0-9_-]+\.(?:mjs|wgsl)$/).test(name)))throw Error("Invalid release asset list");
  const available=await Promise.all(files.map(name=>fetch(pathFor(result)+name,{method:"HEAD",cache:"no-store"})));
  if(available.some(r=>!r.ok))throw Error("Release assets are not yet available; retry the update button.");
  const probeScene=new next.ContinuousScene(2,2,new Float32Array([.2,.2,.2,1,.2,.2,.2,1,.2,.2,.2,1,.2,.2,.2,1]));
  const probe=await next.createCanvasRenderer({width:4,height:4},probeScene,{offscreen:true});
  try{probe.draw(next.glassEffect({rect:[0,0,4,4],shape:"rectangle",glass:next.Glass.regular}),{samples:1});await probe.idle();if((await probe.readPixels()).length!==64)throw Error("New release render probe failed");}
  finally{probe.dispose();}
  localStorage.setItem(storageKey,JSON.stringify(result));
  location.reload();
 }catch(e){status.textContent="Update failed: "+e.message;}finally{button.disabled=false;}
});
const linear=Float32Array.from({length:256},(_,i)=>{const v=i/255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;});
const wallpaper=new Image();wallpaper.src="/assets/home-dashboard/dashboard-cloud-veiled-colorful-fields.avif";
const hero=host.querySelector(".project-detail-hero"),back=host.querySelector(".public-projects-back"),photo=hero?.querySelector(".project-showcase-photo"),boundary=hero?.querySelector(".project-showcase-regular-boundary");
function sceneFromRGBA(rgba,width,height,w,h){const f=new Float32Array(rgba.length);for(let i=0;i<rgba.length;i+=4){f[i]=linear[rgba[i]];f[i+1]=linear[rgba[i+1]];f[i+2]=linear[rgba[i+2]];f[i+3]=rgba[i+3]/255;}return new library.ContinuousScene(width,height,f,{origin:[w/width/2,h/height/2],step:[w/width,h/height]});}
let rawScene;
function source(w,h,bandHeight,top){
 const canvas=document.createElement("canvas");canvas.width=Math.min(1024,Math.max(1,Math.ceil(w)));canvas.height=Math.min(640,Math.max(1,Math.ceil(h)));
 const x=canvas.getContext("2d",{willReadFrequently:true});x.fillStyle="#262521";x.fillRect(0,0,canvas.width,canvas.height);
 // Match the existing Studio route's original fixed scene: wallpaper
 // covers the viewport BELOW the 44px navigation, not the hero itself.
 const sceneTop=document.querySelector("#global-menu").getBoundingClientRect().bottom,sceneHeight=Math.max(1,innerHeight-sceneTop);
 if(wallpaper.naturalWidth){
  const scale=Math.max(innerWidth/wallpaper.naturalWidth,sceneHeight/wallpaper.naturalHeight);
  const dw=wallpaper.naturalWidth*scale,dh=wallpaper.naturalHeight*scale;
  x.save();x.scale(canvas.width/w,canvas.height/h);
  x.drawImage(wallpaper,(innerWidth-dw)/2,(sceneHeight-dh)/2-(top-sceneTop),dw,dh);
  x.fillStyle="rgba(19,20,21,.12)";x.fillRect(0,0,w,h);x.restore();
 }
 // The original route does not reveal the artwork until its registered
 // artwork attachment is ready. Preserve that observed resting scene,
 // rather than forcing a different photograph into the hero.

 const raw=x.getImageData(0,0,canvas.width,canvas.height);rawScene=sceneFromRGBA(raw.data,canvas.width,canvas.height,w,h);const carrier=hero.querySelector(".lp26-wallpaper")||document.createElement("div");carrier.className="lp26-wallpaper";const cover=Math.max(innerWidth/wallpaper.naturalWidth,sceneHeight/wallpaper.naturalHeight),dw=wallpaper.naturalWidth*cover,dh=wallpaper.naturalHeight*cover;
 carrier.style.backgroundSize="100% 100%, "+dw+"px "+dh+"px";carrier.style.backgroundPosition="0 0, "+(innerWidth-dw)/2+"px "+((sceneHeight-dh)/2+sceneTop-top)+"px";if(!carrier.isConnected)hero.prepend(carrier);
 const fade=bandHeight/h*canvas.height,gradient=x.createLinearGradient(0,canvas.height-fade,0,canvas.height);
 for(const [t,a] of [[0,0],[.125,.043],[.25,.15625],[.375,.316],[.5,.5],[.625,.684],[.75,.84375],[.875,.957],[1,1]])gradient.addColorStop(t,"rgba(38,37,33,"+a+")");
 x.fillStyle=gradient;x.fillRect(0,canvas.height-fade,canvas.width,fade);
 return sceneFromRGBA(x.getImageData(0,0,canvas.width,canvas.height).data,canvas.width,canvas.height,w,h);
}
function teardown(){sharedRenderer?.dispose();sharedRenderer=null;sharedTarget=null;sharedScene=null;for(const r of renderers){r.canvas.remove();r.element.classList.remove("lp26-active");}renderers=[];for(const v of vectors){v.canvas.remove();v.element.classList.remove("lp26-vector-active");delete v.element.dataset.lp26VectorRoute;delete v.element.dataset.lp26PaintedPixels;}vectors=[];vectorKey="";}
const title=hero?.querySelector(".project-showcase-title"),icon=hero?.querySelector(".project-showcase-lucide");
function glyphImage(element,scale,pad=0){
 const b=element.getBoundingClientRect(),w=b.width,h=b.height;
 const c=document.createElement("canvas");c.width=Math.ceil((w+pad*2)*scale);c.height=Math.ceil((h+pad*2)*scale);
 if(c.width*c.height>10000000)throw Error("Vector host contour budget exceeded");
 const x=c.getContext("2d",{willReadFrequently:true});x.scale(scale,scale);
 if(element===icon)x.drawImage(icon,pad,pad,w,h);
 else{
  const style=getComputedStyle(element);x.font=style.fontStyle+" "+style.fontWeight+" "+style.fontSize+" "+style.fontFamily;
  x.letterSpacing=style.letterSpacing==="normal"?"0px":style.letterSpacing;x.fontKerning=style.fontKerning||"auto";x.fillStyle="#fff";
  const lines=[...element.querySelectorAll(".project-showcase-title-line")].map(e=>e.textContent);
  const words=lines.length?lines:[element.textContent],lineHeight=h/words.length;
  for(let i=0;i<words.length;i++){const m=x.measureText(words[i]),a=m.fontBoundingBoxAscent||m.actualBoundingBoxAscent,d=m.fontBoundingBoxDescent||m.actualBoundingBoxDescent;
   x.fillText(words[i],pad,pad+(lineHeight-a-d)/2+a+i*lineHeight);}
 }
 const result=x.getImageData(0,0,c.width,c.height);c.width=c.height=0;return result;
}
function contour(element,scale){
 const img=glyphImage(element,scale,3);
 return alphaContours(img.data,img.width,img.height,scale,.035,[3,3],4).contours;
}
function vectorPath(element){
 const a=contour(element,4),b=contour(element,8);
 if(a.length!==b.length||Math.max(contourDeviation(a,b),contourDeviation(b,a))>.4)throw Error("Host vector contour did not converge");
 const r=element.getBoundingClientRect();
 // LP26 field() evaluates path in the rect-centered local coordinate space.
 return library.prepareVectorPath(b.map(c=>c.map(segment=>segment.map(([x,y])=>[x-r.width/2,y-r.height/2]))),{fillRule:"evenodd",tolerance:.015});
}
function clockPixels(pixels,coverage,w,h){
 // Compose the library's native settled clock gradient on the optical
 // sample, using browser coverage as the one final antialiasing mask.
 const rgba=new Float32Array(pixels.length);
 for(let i=0;i<w*h;i++){
  const k=i*4,coverageAlpha=coverage.data[k+3]/255,a=pixels[k+3];
  if(!coverageAlpha||a<=0)continue;
  const sampled=[pixels[k]/a,pixels[k+1]/a,pixels[k+2]/a,1];
  const color=library.nativeClockGlassVibrantLayer("settled","gradient",{sourceAlpha:1,sampled,destination:sampled,preserveHue:false,clampLimit:1.2});
  for(let j=0;j<3;j++)rgba[k+j]=color[j]*coverageAlpha;
  rgba[k+3]=coverageAlpha;
 }
 return rgba;
}
async function drawVectors(box,dpr){
 const key=[sourceKey,dpr,...[title,icon].flatMap(e=>{const b=e?.getBoundingClientRect();return b?[b.left-box.left,b.top-box.top,b.width,b.height]:[];}),icon?.naturalWidth].join("|");
 if(vectorKey===key)return;
 const previous=vectors;const next=[];
 const failures=[];
 for(const element of [title,icon]){
  if(!element||element===icon&&!icon.naturalWidth)continue;
  try{
   const b=element.getBoundingClientRect();if(!b.width||!b.height)continue;
   const x=b.left-box.left,y=b.top-box.top,w=Math.max(1,Math.ceil(b.width*dpr)),h=Math.max(1,Math.ceil(b.height*dpr));
   const view={width:w,height:h,origin:[x,y],density:dpr,magnification:1,samples:2},glass=new library.Glass({style:"clear",scheme:"dark"});
   let pixels,route="vector";
   try{
    const path=vectorPath(element);
    pixels=await library.render(library.glassEffect({rect:[x,y,b.width,b.height],shape:"path",path,glass}),scene,view,undefined,{backend:"gpu"});
   }catch(error){
    // The qualified GPU route can reject complex glyph boundary samples.
    // Do not hang the main thread running the unbounded CPU vector route.
    // Use library-rendered optical source + native clock vibrancy + exact
    // browser glyph coverage; explicitly report the bounded projection.
    route="coverage-projection";
    pixels=await library.render(library.glassEffect({rect:[x-4,y-4,b.width+8,b.height+8],shape:"rectangle",glass}),scene,view,undefined,{backend:"auto"});
   }
   const coverage=glyphImage(element,dpr);
   if(element===title)pixels=clockPixels(pixels,coverage,w,h);
   else if(route==="coverage-projection"){for(let i=0;i<w*h;i++){const a=coverage.data[i*4+3]/255;for(let j=0;j<4;j++)pixels[i*4+j]*=a;}}
   let painted=0;for(let i=3;i<pixels.length;i+=4)if(pixels[i]>.05)painted++;
   if(painted<Math.max(1,Math.floor(w*h*.005)))throw Error("Insufficient optical foreground coverage");
   element.dataset.lp26VectorRoute=route;element.dataset.lp26PaintedPixels=String(painted);
   if(disposed)return;
   const canvas=document.createElement("canvas");canvas.className="lp26-vector";canvas.dataset.lp26Route=route;canvas.width=w;canvas.height=h;canvas.style.cssText="left:"+x+"px;top:"+y+"px;width:"+b.width+"px;height:"+b.height+"px";canvas.setAttribute("aria-hidden","true");
   canvas.getContext("2d").putImageData(new ImageData(library.presentationRGBA8(pixels,w,h),w,h),0,0);
   next.push({element,canvas});
  }catch(e){failures.push((element===title?"Title":"Icon")+": "+e.message);}
 }
 for(const v of previous){v.canvas.remove();v.element.classList.remove("lp26-vector-active");if(!next.some(n=>n.element===v.element)){delete v.element.dataset.lp26VectorRoute;delete v.element.dataset.lp26PaintedPixels;}}
 for(const v of next){hero.append(v.canvas);v.element.classList.add("lp26-vector-active");}
 vectors=next;vectorKey=key;body.dataset.lp26VectorLayers=String(vectors.length);
 if(failures.length){body.dataset.lp26VectorError=failures.join("; ");status.textContent="LP26 "+selected.sourceCommit.slice(0,8)+" · "+failures.join("; ");}
 else delete body.dataset.lp26VectorError;
}
async function draw(){
 if(disposed||running||!library||!hero||!back||!wallpaper.naturalWidth)return;
 running=true;dirty=false;
 try{
  const box=hero.getBoundingClientRect(),b=back.getBoundingClientRect(),height=boundary?.getBoundingClientRect().height||Math.min(112,box.height),dpr=devicePixelRatio*(visualViewport?.scale||1);
  if(box.width<=0||box.height<=0||b.width<=0||b.height<=0||box.bottom<=0)return;
  const dimensions=[box.width,box.height,height].join("|"),key=[dimensions,box.top,innerHeight,wallpaper.naturalWidth].join("|");
  if(sourceKey!==key){
   scene=source(box.width,box.height,height,box.top);sourceKey=key;
   if(renderers[0]?.key!==dimensions){teardown();
   for(const [element,cls] of [[hero,"lp26-upper"],[hero,"lp26-band"],[back,"lp26-chip"]]){
    const canvas=document.createElement("canvas");canvas.className=cls;canvas.setAttribute("aria-hidden","true");element.prepend(canvas);
    const item={canvas,element,key:dimensions};renderers.push(item);
   }}
  }
  const specs=[{x:0,y:0,w:box.width,h:box.height-height,r:0,style:"clear"},{x:0,y:box.height-height,w:box.width,h:height,r:0,style:"clear"},{x:b.left-box.left,y:b.top-box.top,w:b.width,h:b.height,r:10,style:"regular"}];
  for(let i=0;i<renderers.length;i++){
   const {canvas,element}=renderers[i],s=specs[i],w=Math.max(1,Math.round(s.w*dpr)),h=Math.max(1,Math.round(s.h*dpr));
   if(canvas.width!==w)canvas.width=w;if(canvas.height!==h)canvas.height=h;canvas.style.height=s.h+"px";
   const rect=i<2?[0,0,box.width,box.height]:[s.x,s.y,s.w,s.h];
   // The original band is a clipped portion of the *hero* geometry,
   // not a new rectangular glass surface with its own top rim.
   const surface=library.glassEffect({rect,shape:s.r?"rounded-rectangle":"rectangle",radii:[s.r,s.r,s.r,s.r],glass:new library.Glass({style:s.style,scheme:"dark"}),windowActive:i===1?false:null});
   const input=i===1?scene:rawScene;
   if(!sharedRenderer){sharedTarget={width:w,height:h};sharedRenderer=await library.createCanvasRenderer(sharedTarget,input,{offscreen:true});sharedScene=input;}
   else if(sharedScene!==input){sharedRenderer.updateScene(input);sharedScene=input;}
   sharedTarget.width=w;sharedTarget.height=h;
   sharedRenderer.draw(surface,{origin:[s.x,s.y],density:dpr,magnification:1,samples:2});
   await sharedRenderer.idle();
   const bytes=await sharedRenderer.readPixels();
   if(bytes.length!==w*h*4)throw Error("Incomplete LP26 presentation frame");
   // LP26 readPixels returns encoded, premultiplied RGBA8; the carrier is
   // opaque in these rectangular views except at the chip's rounded edge.
   const straight=new Uint8ClampedArray(bytes);
   for(let k=0;k<straight.length;k+=4){const a=straight[k+3];if(a>0&&a<255)for(let j=0;j<3;j++)straight[k+j]=Math.round(straight[k+j]*255/a);}
   canvas.getContext("2d").putImageData(new ImageData(straight,w,h),0,0);
   element.classList.add("lp26-active");
  }
  delete body.dataset.lp26Error;body.dataset.lp26Rendered=selected.sourceCommit;
  await drawVectors(box,dpr);
 }catch(e){teardown();sourceKey="";delete body.dataset.lp26Rendered;status.textContent="LP26 render failed: "+e.message;body.dataset.lp26Error=e.message;}
 finally{running=false;if(dirty)schedule();}
}
function schedule(){dirty=true;if(!running&&!frame)frame=requestAnimationFrame(()=>{frame=0;void draw();});}
const observer=new ResizeObserver(schedule);for(const n of [hero,back,title,icon])if(n)observer.observe(n);
addEventListener("resize",schedule);visualViewport?.addEventListener("resize",schedule);
wallpaper.addEventListener("load",schedule);outlet.addEventListener("scroll",schedule,{passive:true});icon?.addEventListener("load",schedule);document.fonts?.ready.then(schedule);addEventListener("pagehide",event=>{if(event.persisted)return;disposed=true;observer.disconnect();cancelAnimationFrame(frame);teardown();mounted.unmount();});
try{
 library=await verifyApi(selected);
}catch(e){
 selected={sourceCommit:base,version:body.dataset.lp26Version};try{localStorage.removeItem(storageKey);}catch{}status.textContent="Selected release unavailable; using "+base.slice(0,8);
 try{library=await verifyApi(selected);}catch(err){status.textContent="LP26 unavailable: "+err.message;}
}
if(library)schedule();
