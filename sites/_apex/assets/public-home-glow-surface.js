// Studio-only optical emission renderer. All geometry is defined in tile
// units; the canvas samples the resulting continuous surface at display scale.
// The final, composited light (not a moving opacity mask) has a persistent
// per-channel history. No focus, diffusion or highlight change can bypass it.
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const smooth=v=>{v=clamp(v);return v*v*(3-2*v)};
const mix=(a,b,t)=>a+(b-a)*t;
const PAD=.15,SPAN=1+2*PAD,ICON=.49,R=ICON/24,WIRE=R*.31;
const DECAY_MS=3000;
// A uniform disk, measured in full square-width units. A center sample
// and six balanced ring samples integrate the disk, with weights and
// second radial moment equal to those of a uniform continuous disk.
export const AREA_LIGHT_DIAMETER=1;
const DISK_RADIUS=AREA_LIGHT_DIAMETER/2;
const ring=DISK_RADIUS*Math.sqrt(2/3);
const diskSamples=Object.freeze([[0,0,.25],...Array.from({length:6},(_,i)=>[ring*Math.cos(i*Math.PI/3),ring*Math.sin(i*Math.PI/3),.125])]);
const SVG_NS="http://www.w3.org/2000/svg";
const surfaceStates=new WeakMap();
const geometryCache=new Map();
const remoteStates=new Map();
const pendingInputs=new Map();
let opticalWorker=null,workerFailed=false,workerBusy=false,flushQueued=false,nextSurfaceId=1;
const batchIds=new Set();

// Only two chronologically ordered inputs per tile can be queued while
// a worker batch runs: preserve the strongest skipped exposure (including
// a quick tap), then the latest input. Never accumulate an unbounded
// pointer-event backlog. No approximation is made to the optical solve.
export function mergeOpticalInput(previous,next){
  if(!previous)return {peak:next,latest:next};
  const strength=v=>Math.min(v.power,v.target);
  return {peak:strength(next)>=strength(previous.peak)?next:previous.peak,latest:next};
}
export function canSkipOpticalSolve(values,peak,index,upper,fall){
  for(let ch=0;ch<3;ch++)if(peak[index+ch]>0&&values[index+ch]-fall<upper)return false;
  return true;
}
function flushRemoteInputs(){
  flushQueued=false;
  if(!opticalWorker||workerBusy||!pendingInputs.size)return;
  const batch=[];
  for(const [id,input] of pendingInputs){
    const state=remoteStates.get(id);
    if(!state?.ready)continue;
    batch.push({id,peak:input.peak,latest:input.latest,size:state.desiredSize,radius:state.radius});
    pendingInputs.delete(id);batchIds.add(id);
  }
  if(!batch.length)return;
  workerBusy=true;opticalWorker.postMessage({kind:"batch",batch});
}
function queueFlush(){
  if(!flushQueued&&!workerBusy){flushQueued=true;queueMicrotask(flushRemoteInputs);}
}
function requestHistory(state){
  if(!state.remote||state.audit)return;
  state.audit=true;
  opticalWorker?.postMessage({kind:"audit",id:state.id});
}
function receiveOptical(event){
  const m=event.data;
  if(m.kind==="done"){workerBusy=false;batchIds.clear();queueFlush();return;}
  const state=remoteStates.get(m.id);
  if(!state)return;
  if(m.kind==="error"){state.canvas.dataset.surfaceError=m.error;failWorker();return;}
  if(m.kind==="ready"||m.kind==="frame"||m.kind==="audit"){
    if(m.size!==state.size){
      state.size=m.size;state.canvas.width=state.canvas.height=m.size;
      state.values=null;state.peak=null;
    }
    state.bevelAudit=m.bevel;state.maximum=m.maximum;state.time=m.time;
    if(m.peak)state.peak=m.peak;
    if(m.values)state.values=m.values;
    if(m.pixels)state.ctx.putImageData(new ImageData(m.pixels,m.size,m.size),0,0);
    state.ready=true;state.tile.dataset.studioSurfaceReady="true";
    state.stats=m.stats;
    if(m.kind==="ready")queueFlush();
  }
}
function failWorker(){
  if(workerFailed)return;
  workerFailed=true;opticalWorker?.terminate();opticalWorker=null;
  workerBusy=false;batchIds.clear();pendingInputs.clear();
  for(const state of remoteStates.values()){
    state.remote=false;state.ready=false;state.maximum=0;state.saturated=false;
    state.size=0;state.values=null;state.peak=null;state.time=0;
    if(state.segments)state.resize();
  }
  remoteStates.clear();
}
function getOpticalWorker(){
  if(workerFailed||typeof Worker==="undefined")return null;
  if(!opticalWorker)try{
    // Self-contained module: the content-hashed URL also versions the
    // worker, with no additional asset, network dependency, or glass code.
    opticalWorker=new Worker(import.meta.url,{type:"module",name:"studio-optical-emission"});
    opticalWorker.onmessage=receiveOptical;
    opticalWorker.onerror=failWorker;
    opticalWorker.onmessageerror=failWorker;
  }catch{workerFailed=true;return null;}
  return opticalWorker;
}

export function advanceSurfaceEmission(previous,target,elapsedMs){
  return Math.max(clamp(target),clamp(previous)-Math.max(0,elapsedMs)/DECAY_MS,0);
}
// A raised stroke is a planar face with inward quarter-circle fillets,
// not a semicircular tube over its entire width. In the cross section
// (d,z), a fillet has circle center (r-b,0), radius b, and runs from
// (r,0) to (r-b,b). The top is tangent to the arc and the outer edge
// is vertical. The original XY silhouette is unchanged.
// b/r is dimensionless; choose 3/4 of the half-width for a broad bevel
// and a flat central quarter of the full stroke width.
export const STROKE_EDGE_RADIUS_RATIO=.75;
export function strokeEdgeSurface(dx,dy,radius=R){
  const r=Math.max(0,radius),b=r*STROKE_EDGE_RADIUS_RATIO;
  const d=Math.hypot(dx,dy);
  if(!b||d>=r)return {height:0,normal:d?[dx/d,dy/d,0]:[0,0,1],inside:d<=r,bevelRadius:b};
  const u=clamp((d-(r-b))/b);
  const nz=Math.sqrt(Math.max(0,1-u*u));
  return {height:b*nz,normal:u?[dx/d*u,dy/d*u,nz]:[0,0,1],inside:true,bevelRadius:b};
}
export function tubeSurfaceNormal(dx,dy,radius=R){
  return strokeEdgeSurface(dx,dy,radius).normal;
}
// Pixel footprints sample the continuous bevel, rather than replacing
// it with a fixed-pixel edge. Integrate the cross-section over the
// covered interval analytically; this preserves the narrow bevel's
// contribution at low display densities. The exact point normal above
// remains the reference geometry.
function filteredStrokeSurface(dx,dy,d,step){
  if(!Number.isFinite(d))return {height:0,normal:[0,0,1]};
  const b=R*STROKE_EDGE_RADIUS_RATIO,start=R-b;
  if(d===0)return strokeEdgeSurface(0,0);
  const ex=dx/d,ey=dy/d;
  const half=step*.5*(Math.abs(ex)+Math.abs(ey));
  const lo=Math.max(0,d-half),hi=Math.min(R,d+half);
  if(hi<=lo)return strokeEdgeSurface(dx,dy);
  const face=Math.max(0,Math.min(hi,start)-lo);
  const a=clamp((lo-start)/b),c=clamp((hi-start)/b);
  const integral=u=>.5*(u*Math.sqrt(Math.max(0,1-u*u))+Math.asin(u));
  const lateral=b*(c*c-a*a)*.5;
  const vertical=face+b*(integral(c)-integral(a));
  const length=Math.hypot(lateral,vertical)||1;
  return {height:b*vertical/(hi-lo),normal:[ex*lateral/length,ey*lateral/length,vertical/length]};
}
export function roundedTileSurface(x,y,radius=.17){
  const r=clamp(radius,.02,.49),qx=Math.abs(x-.5)-.5+r,qy=Math.abs(y-.5)-.5+r;
  const ox=Math.max(qx,0),oy=Math.max(qy,0),l=Math.hypot(ox,oy);
  const d=l+Math.min(Math.max(qx,qy),0)-r;
  let nx=0,ny=0;
  if(l>0){nx=ox/l*Math.sign(x-.5);ny=oy/l*Math.sign(y-.5);}
  else if(qx>qy)nx=Math.sign(x-.5);else ny=Math.sign(y-.5);
  const s=clamp(1+d/.07),z=Math.sqrt(Math.max(0,1-s*s));
  return {distance:d,nx:nx*s,ny:ny*s,nz:z};
}
export function surfaceLighting(nx,ny,nz,lx,ly,lz){
  const n=Math.hypot(lx,ly,lz)||1;lx/=n;ly/=n;lz/=n;
  const hn=Math.hypot(lx,ly,lz+1)||1;
  const incidence=clamp(nx*lx+ny*ly+nz*lz);
  const half=clamp((nx*lx+ny*ly+nz*(lz+1))/hn);
  // Schlick Fresnel approximation and a narrow specular lobe. This is
  // a dielectric surface model, not an arbitrary translated white spot.
  const fresnel=.04+.96*(1-clamp(nz))**5;
  return {diffuse:.28+.72*incidence,specular:half**18*(.38+.62*fresnel)};
}
// One distributed source illuminates both the curved icon and square.
// Integrate a smooth irradiance kernel over the disk; never use the
// cursor as a single narrow point ray or clamp it to the icon bounds.
export function diskSurfaceLighting(nx,ny,nz,tx,ty,tz,lx,ly,depth,height=0){
  // Both materials see one source plane. Raised icon points sit closer
  // to the disk than the tile; incidence and glints use that real depth.
  const tileZ=Math.max(.20,depth),tileZ2=tileZ*tileZ;
  const z=Math.max(.01,tileZ-height),z2=z*z;
  let energy=0,tileEnergy=0,diffuse=0,specular=0,tileDiffuse=0,tileSpecular=0;
  for(const [ox,oy,w] of diskSamples){
    const x=lx+ox,y=ly+oy,xy2=x*x+y*y,n2=xy2+z2,n=Math.sqrt(n2),a=x/n,b=y/n,c=z/n;
    const h=1/Math.sqrt(2+2*c),weight=w*(z2/n2)**2;
    const tn2=xy2+tileZ2,tn=height?Math.sqrt(tn2):n,ta=x/tn,tb=y/tn,tc=tileZ/tn;
    const th=height?1/Math.sqrt(2+2*tc):h,tw=height?w*(tileZ2/tn2)**2:weight;
    const incidence=clamp(nx*a+ny*b+nz*c),tileIncidence=clamp(tx*ta+ty*tb+tz*tc);
    const half=clamp((nx*a+ny*b+nz*(c+1))*h),tileHalf=clamp((tx*ta+ty*tb+tz*(tc+1))*th);
    energy+=weight;diffuse+=weight*(.28+.72*incidence);specular+=weight*half**18;
    tileEnergy+=tw;tileDiffuse+=tw*(.28+.72*tileIncidence);tileSpecular+=tw*tileHalf**18;
  }
  const norm=.25+.75*(z2/(z2+ring*ring))**2;
  const tileNorm=.25+.75*(tileZ2/(tileZ2+ring*ring))**2;
  const fresnel=n=>.38+.62*(.04+.96*(1-clamp(n))**5);
  return {beam:clamp(energy/norm),diffuse:diffuse/energy,specular:specular/energy*fresnel(nz),
    tileBeam:clamp(tileEnergy/tileNorm),tileDiffuse:tileDiffuse/tileEnergy,tileSpecular:tileSpecular/tileEnergy*fresnel(tz)};
}
const srgb=v=>v<=.0031308?12.92*v:1.055*v**(1/2.4)-.055;
function rgb(value,convert){
  const [l,c,h]=value.match(/[-+]?[0-9]*\.?[0-9]+/g).map(Number);
  return convert(l,c,h).map(v=>clamp(srgb(clamp(v))));
}
// Preserve the unique two elliptical palette lobes of each project,
// using the original endpoint colors and field parameters.
function colorAt(x,y,colors,field){
  const [a,b]=colors,[cx,cy,rx,ry,sx,sy,srx,sry,shoulder,strength]=field;
  const u=(x-.255)/ICON*100,v=(y-.255)/ICON*100;
  const t=smooth(Math.hypot((u-cx)/rx,(v-cy)/ry)/(shoulder*.01+.45));
  const l=smooth(1-Math.hypot((u-sx)/srx,(v-sy)/sry))*strength*.01;
  return a.map((c,i)=>mix(mix(c,b[i],t),b[i],l));
}
async function segmentsFor(src){
  if(!geometryCache.has(src))geometryCache.set(src,(async()=>{
    const response=await fetch(src);if(!response.ok)throw Error("Missing project icon geometry");
    const doc=new DOMParser().parseFromString(await response.text(),"image/svg+xml");
    const svg=document.createElementNS(SVG_NS,"svg");svg.setAttribute("viewBox","0 0 24 24");svg.setAttribute("width","24");svg.setAttribute("height","24");
    svg.setAttribute("aria-hidden","true");svg.style.cssText="position:fixed;left:-10000px;top:0;width:24px;height:24px;display:block;visibility:hidden;pointer-events:none";
    const elements=[];
    for(const source of doc.querySelectorAll("path,circle,rect,line,polyline,polygon,ellipse")){
      const e=document.createElementNS(SVG_NS,source.localName);
      for(const attr of ["d","cx","cy","r","rx","ry","x","y","width","height","x1","y1","x2","y2","points"]){
        if(source.hasAttribute(attr))e.setAttribute(attr,source.getAttribute(attr));
      }
      svg.append(e);elements.push(e);
    }
    document.body.append(svg);
    try{
      const out=[];
      for(const e of elements){
        const length=e.getTotalLength();
        if(!Number.isFinite(length)||length<=0)continue;
        const n=Math.max(1,Math.ceil(length/.18));
        let a=e.getPointAtLength(0);
        for(let j=1;j<=n;j++){
          const b=e.getPointAtLength(length*j/n);
          out.push([.255+a.x*ICON/24,.255+a.y*ICON/24,.255+b.x*ICON/24,.255+b.y*ICON/24]);a=b;
        }
      }
      if(!out.length)throw Error("Empty project icon geometry");
      return out;
    }finally{svg.remove();}
  })());
  return geometryCache.get(src);
}
function buildSurface(size,segments,radius,colors,field){
  const count=size*size,step=SPAN/size,aa=step*.64;
  const dist=new Float32Array(count);dist.fill(Infinity);
  const dxs=new Float32Array(count),dys=new Float32Array(count);
  // Exact nearest point on short vector chords. Chords are sampled in
  // the native SVG coordinate space, independently of canvas resolution.
  for(const [ax,ay,bx,by] of segments){
    const vx=bx-ax,vy=by-ay,den=vx*vx+vy*vy||1,support=.15;
    const xmin=Math.max(0,Math.floor((Math.min(ax,bx)-support+PAD)/step));
    const xmax=Math.min(size-1,Math.ceil((Math.max(ax,bx)+support+PAD)/step));
    const ymin=Math.max(0,Math.floor((Math.min(ay,by)-support+PAD)/step));
    const ymax=Math.min(size-1,Math.ceil((Math.max(ay,by)+support+PAD)/step));
    for(let iy=ymin;iy<=ymax;iy++){
      const y=(iy+.5)*step-PAD;
      for(let ix=xmin;ix<=xmax;ix++){
        const x=(ix+.5)*step-PAD,k=iy*size+ix;
        const t=clamp(((x-ax)*vx+(y-ay)*vy)/den);
        const dx=x-ax-t*vx,dy=y-ay-t*vy,d2=dx*dx+dy*dy;
        if(d2<dist[k]){dist[k]=d2;dxs[k]=dx;dys[k]=dy;}
      }
    }
  }
  const points=[],peak=new Float32Array(count*3);
  const bevelAudit={model:"inward-quarter-circle",radius:R*STROKE_EDGE_RADIUS_RATIO,faceHeight:R*STROKE_EDGE_RADIUS_RATIO,strokeWidth:2*R,curvedSamples:0,faceSamples:0};
  for(let iy=0;iy<size;iy++)for(let ix=0;ix<size;ix++){
    const k=iy*size+ix,x=(ix+.5)*step-PAD,y=(iy+.5)*step-PAD,d=Math.sqrt(dist[k]);
    const tube=smooth((R+aa-d)/(2*aa)),wire=smooth((WIRE+aa-d)/(2*aa));
    const near=Math.exp(-.5*(d/.013)**2),halo=Math.exp(-.5*(d/.038)**2),spill=Math.exp(-.5*(d/.081)**2);
    const tile=roundedTileSurface(x,y,radius),inside=smooth((aa-tile.distance)/(2*aa));
    const rim=inside*Math.exp(-.5*((tile.distance+.009)/.018)**2);
    const spread=inside*Math.exp(-.5*((x-.5)/.27)**2-.5*((y-.5)/.23)**2);
    const color=colorAt(x,y,colors,field);
    const geometry=filteredStrokeSurface(dxs[k],dys[k],d,step);
    const [nx,ny,nz]=geometry.normal;
    if(tube>0&&nz>0&&nz<.999999)bevelAudit.curvedSamples++;
    if(tube>0&&nz>=.999999)bevelAudit.faceSamples++;
    // Canonical saturated field: thin white source, translucent glass
    // face, broad chromatic penumbra and weaker tile reflection/scatter.
    // At saturation, directional contrast disappears, but the raised
    // face and curved edge still have different optical responses.
    // Preserve the existing white core and palette, with a symmetric
    // dielectric shoulder (grazing Fresnel) around the original outline.
    const grazing=(1-nz)**5;
    const cTube=clamp(.46*tube*(.90+.10*nz)+.32*halo+.15*spill);
    const wTube=clamp(.84*tube*(.82+.18*nz)+.20*near+.075*halo+.08*tube*grazing);
    const cTile=.10*spread+.14*rim,wTile=.036*spread+.13*rim;
    for(let ch=0;ch<3;ch++){
      const c=clamp(color[ch]*(cTube+cTile)),w=clamp(wTube+wTile);
      peak[k*3+ch]=1-(1-c)*(1-w);
    }
    if(peak[k*3]+peak[k*3+1]+peak[k*3+2]<.002){
      peak[k*3]=peak[k*3+1]=peak[k*3+2]=0;continue;
    }
    points.push({k,x,y,tube,wire,near,halo,spill,rim,spread,nx,ny,nz,height:geometry.height,tx:tile.nx,ty:tile.ny,tz:tile.nz,color});
  }
  return {size,points,peak,bevelAudit};
}
function writeFrame(state){
  const {peak,values,image,ctx}=state,data=image.data;
  for(let k=0;k<values.length;k+=3){
    const r=values[k]*peak[k],g=values[k+1]*peak[k+1],b=values[k+2]*peak[k+2],a=Math.max(r,g,b),j=k/3*4;
    if(a<=0){data[j]=data[j+1]=data[j+2]=data[j+3]=0;continue;}
    // A premultiplied screen-light contribution. Quantize only here, not
    // in the history; RGBA encoding never changes the decay controller.
    data[j]=Math.round(255*r/a);data[j+1]=Math.round(255*g/a);data[j+2]=Math.round(255*b/a);data[j+3]=Math.round(255*a);
  }
  state.dirty=true;
  if(ctx)ctx.putImageData(image,0,0);
}
function resample(old,oldSize,newSize){
  const next=new Float32Array(newSize*newSize*3);
  for(let y=0;y<newSize;y++)for(let x=0;x<newSize;x++){
    const u=clamp((x+.5)*oldSize/newSize-.5,0,oldSize-1),v=clamp((y+.5)*oldSize/newSize-.5,0,oldSize-1);
    const a=Math.floor(u),b=Math.floor(v),c=Math.min(a+1,oldSize-1),d=Math.min(b+1,oldSize-1);
    for(let j=0;j<3;j++)next[(y*newSize+x)*3+j]=mix(mix(old[(b*oldSize+a)*3+j],old[(b*oldSize+c)*3+j],u-a),mix(old[(d*oldSize+a)*3+j],old[(d*oldSize+c)*3+j],u-a),v-b);
  }return next;
}
export function createSurfaceLight(tile,img,palette,field,convert){
  const canvas=document.createElement("canvas");
  canvas.className="studio-surface-light";canvas.setAttribute("aria-hidden","true");
  const ctx=canvas.getContext("2d",{alpha:true});
  if(!ctx)return null;
  tile.append(canvas);
  const worker=getOpticalWorker();
  const state={canvas,ctx,tile,segments:null,colors:palette.map(c=>rgb(c,convert)),field,ready:false,time:0,maximum:0,remote:!!worker,id:nextSurfaceId++};
  surfaceStates.set(canvas,state);
  if(worker)remoteStates.set(state.id,state);
  const measure=()=>{
    const width=Math.max(1,tile.offsetWidth);
    state.desiredSize=Math.max(96,Math.min(256,Math.ceil(width*SPAN*Math.min(devicePixelRatio||1,3))));
    state.radius=(parseFloat(getComputedStyle(tile).borderTopLeftRadius)||0)/width;
  };
  measure();
  // Resize geometry only when actual layout dimensions change. Never
  // force layout on every dark frame or rebuild an active afterglow.
  const observer=typeof ResizeObserver!=="undefined"?new ResizeObserver(measure):null;
  observer?.observe(tile);state.observer=observer;
  const resize=()=>{
    const size=state.desiredSize;
    if(state.size&&state.maximum>0)return;
    if(!state.segments||size===state.size)return;
    const old=state.values,oldSize=state.size;
    Object.assign(state,buildSurface(size,state.segments,state.radius,state.colors,state.field));
    state.values=old?resample(old,oldSize,size):new Float32Array(size*size*3);
    canvas.width=canvas.height=size;state.image=ctx.createImageData(size,size);
    state.ready=true;tile.dataset.studioSurfaceReady="true";
  };
  state.resize=resize;
  segmentsFor(new URL(img.getAttribute("src"),document.baseURI).href).then(segments=>{
    state.segments=segments;
    if(state.remote&&opticalWorker)opticalWorker.postMessage({kind:"init",id:state.id,segments,colors:state.colors,field,size:state.desiredSize,radius:state.radius});
    else resize();
  }).catch(e=>{canvas.dataset.surfaceError=String(e);console.error("Studio optical geometry",img.getAttribute("src"),e);});
  return state;
}
export function disposeSurfaceLight(state){
  if(!state)return;
  state.observer?.disconnect();
  remoteStates.delete(state.id);pendingInputs.delete(state.id);
  if(state.remote)opticalWorker?.postMessage({kind:"dispose",id:state.id});
  state.remote=false;
}
export function readSurfaceLight(canvas,{history=true}={}){
  const s=surfaceStates.get(canvas);
  if(!s?.ready)return null;
  if(history)requestHistory(s);
  return {values:s.values,peak:s.peak,size:s.size,time:s.time,maximum:s.maximum,bevel:{...s.bevelAudit},
    backend:s.remote?"worker":"main-thread-fallback",stats:s.stats??null};
}
export function updateSurfaceLight(state,power,target,focus,now){
  if(!state)return false;
  if(state.remote){
    if(!target&&!state.maximum&&!pendingInputs.has(state.id)&&!batchIds.has(state.id))return false;
    const next={power,target,focus:focus?{...focus}:null,now};
    pendingInputs.set(state.id,mergeOpticalInput(pendingInputs.get(state.id),next));
    queueFlush();return true;
  }
  return renderSurfaceLight(state,power,target,focus,now);
}
function renderSurfaceLight(state,power,target,focus,now){
  if(!state?.ready)return false;
  if(!state.maximum)state.resize();
  if(!state.maximum&&!target)return false;
  const dt=state.time?Math.max(0,now-state.time):0;
  state.time=now;
  const requested=clamp(Math.min(power,target));
  // Neither a lower input target nor a change of direction replaces the
  // visible history. All channels fall by at most elapsedMs / 3000.
  const uniform=smooth((requested-.82)/.18);
  // A fully saturated, stationary field does not need another pixel
  // upload. Still advance its clock so the next decay begins correctly.
  if(uniform===1&&state.saturated)return true;
  const proximity=focus?.proximity??0;
  const fx=focus?.sourceX??.5,fy=focus?.sourceY??.5;
  const depth=.24+.10*proximity;
  const diffuse=clamp(requested)**1.75;
  let max=0;
  const {values,peak,points}=state,fall=dt/DECAY_MS;
  let solved=0,skipped=0;
  if(!requested){
    for(let i=0;i<values.length;i++){const v=Math.max(0,values[i]-dt/DECAY_MS);values[i]=v;if(v>max)max=v;}
  }else if(uniform>=1){
    for(let i=0;i<values.length;i++)values[i]=peak[i]>0?1:0;
    max=1;
  }else{
    for(const p of points){
      const {k,x,y,nx,ny,nz}=p,idx=k*3;
      // Every local goal is <= requested. While an existing channel's
      // linear afterglow exceeds that upper bound, the expensive disk
      // integral cannot possibly change the answer. This is exact, and
      // especially important immediately after leaving full brightness.
      if(canSkipOpticalSolve(values,peak,idx,requested,fall)){
        for(let ch=0;ch<3;ch++){const i=idx+ch,v=Math.max(0,values[i]-fall);values[i]=v;if(v>max)max=v;}
        skipped++;continue;
      }
      solved++;
      const lx=fx-x,ly=fy-y;
      const surface=diskSurfaceLighting(nx,ny,nz,p.tx,p.ty,p.tz,lx,ly,depth,p.height);
      const broad=.18+.82*surface.beam,tileBroad=.18+.82*surface.tileBeam;
      // The embedded centerline remains an emitter. The raised face and
      // its inward quarter-circle shoulders scatter the disk light;
      // their normals control glints, not the SVG outline or wire width.
      const wire=clamp(p.wire+.43*p.near);
      const w=clamp((.65*wire+.24*p.near)*broad+diffuse*(.55*p.tube*surface.specular+.22*p.tube*surface.diffuse+.07*p.halo)*broad);
      const c=clamp((.72*wire+.38*p.halo+.12*p.spill)*broad+diffuse*(.48*p.tube*surface.diffuse+.14*p.spill)*broad);
      const ct=(.10*p.spread+.14*p.rim*surface.tileDiffuse)*tileBroad*requested;
      const wt=(.036*p.spread+.13*p.rim*surface.tileSpecular)*tileBroad*requested;
      for(let ch=0;ch<3;ch++){
        const a=clamp(p.color[ch]*(c+ct)),b=clamp(w+wt);
        const local=peak[idx+ch]>0?clamp((1-(1-a)*(1-b))/peak[idx+ch]):0;
        const goal=requested*mix(local,1,uniform);
        const v=advanceSurfaceEmission(values[idx+ch],goal,dt);
        values[idx+ch]=v;if(v>max)max=v;
      }
    }
  }
  state.maximum=max;state.saturated=uniform===1;
  state.stats={solved,skipped,points:points.length};
  writeFrame(state);return max>0;
}

// The renderer runs unchanged in a dedicated worker. SVG extraction
// remains DOM-side, but nearest-chord construction, quarter-circle
// filtering, seven-sample shading, emission history and RGBA encoding
// all execute off the animation thread. Only completed pixel buffers
// cross to the canvas. Float history is copied solely on explicit
// inspection, never for ordinary interaction.
if(typeof WorkerGlobalScope!=="undefined"&&globalThis instanceof WorkerGlobalScope){
  const surfaces=new Map();
  const send=(kind,state,pixels=false,includePeak=false)=>{
    const message={kind,id:state.id,size:state.size,maximum:state.maximum,time:state.time,bevel:state.bevelAudit,stats:state.stats??null};
    const transfers=[];
    if(pixels){message.pixels=state.image.data.slice();transfers.push(message.pixels.buffer);}
    if(state.audit){
      message.values=state.values.slice();transfers.push(message.values.buffer);
      if(includePeak){message.peak=state.peak.slice();transfers.push(message.peak.buffer);}
    }
    globalThis.postMessage(message,transfers);
  };
  const resize=(state,size,radius)=>{
    if(state.size===size||state.maximum>0)return false;
    Object.assign(state,buildSurface(size,state.segments,radius,state.colors,state.field));
    state.values=new Float32Array(size*size*3);state.image={data:new Uint8ClampedArray(size*size*4)};
    state.ready=true;state.saturated=false;state.dirty=true;return true;
  };
  globalThis.onmessage=event=>{
    const m=event.data;
    try{
      if(m.kind==="init"){
        const state={...m,kind:undefined,size:0,time:0,maximum:0,ready:false,resize:()=>{},audit:false,dirty:false};
        resize(state,m.size,m.radius);surfaces.set(m.id,state);
        send("ready",state);state.dirty=false;
      }else if(m.kind==="audit"){
        const state=surfaces.get(m.id);
        if(state){state.audit=true;send("audit",state,false,true);}
      }else if(m.kind==="dispose"){
        surfaces.delete(m.id);
      }else if(m.kind==="batch"){
        for(const item of m.batch){
          const state=surfaces.get(item.id);
          if(!state)continue;
          const resized=resize(state,item.size,item.radius);
          const {peak,latest}=item;
          state.dirty=false;
          if(peak.now<latest.now&&peak.now>=state.time)renderSurfaceLight(state,peak.power,peak.target,peak.focus,peak.now);
          if(latest.now>=state.time)renderSurfaceLight(state,latest.power,latest.target,latest.focus,latest.now);
          if(state.dirty||resized)send("frame",state,true,resized);
          else if(state.audit)send("frame",state,false,resized);
        }
        globalThis.postMessage({kind:"done"});
      }
    }catch(error){globalThis.postMessage({kind:"error",id:m.id??m.batch?.[0]?.id,error:String(error)});if(m.kind==="batch")globalThis.postMessage({kind:"done"});}
  };
}
