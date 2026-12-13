// Shared public landing optical emission renderer. Geometry and history live in
// a conforming adaptive vector mesh in normalized material space. Native
// display pixels are generated only for presentation, never for simulation.
// The controller retains one scalar light power. The same optical field is
// evaluated on both rise and release: chromatic and white components follow
// their original response curves rather than fading independently.
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const smooth=v=>{v=clamp(v);return v*v*(3-2*v)};
const mix=(a,b,t)=>a+(b-a)*t;
const PAD=.15,SPAN=1+2*PAD,ICON=.49,R=ICON/24,WIRE=R*.31;
const DECAY_MS=3000;
// Match the existing rapid peak-appearance interval. Only the perimeter
// reflection uses this independent symmetric envelope.
export const PERIMETER_FADE_MS=90;
export function perimeterTarget(target){return smooth((clamp(target)-.57)/.27);}
export function advancePerimeterStrength(previous,target,elapsedMs){
  const step=Math.max(0,elapsedMs)/PERIMETER_FADE_MS;
  return clamp(target,Math.max(0,previous-step),Math.min(1,previous+step));
}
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
const pendingInits=new Map();
const pendingResizes=new Map(),liveSurfaces=new Set();
let resolutionQuery=null;
function watchSurfaceResolution(){
  resolutionQuery?.removeEventListener("change",resolutionChanged);
  resolutionQuery=matchMedia("(resolution: "+(devicePixelRatio||1)+"dppx)");
  resolutionQuery.addEventListener("change",resolutionChanged);
}
function resolutionChanged(){
  watchSurfaceResolution();
  for(const state of liveSurfaces)refreshSurfaceWidth(state,state.width);
}
function setSurfaceSize(state,size){
  if(state.desiredSize===size)return;
  state.desiredSize=size;
  // Reconstruct the contributing field independently of pointer RAFs,
  // sampling the existing material history without advancing its clock.
  if(!state.ready||(!state.maximum&&!pendingInputs.has(state.id)&&!batchIds.has(state.id)))return;
  if(state.remote){pendingResizes.set(state.id,state);queueFlush();}
  else if(state.segments){const from=state.size,previousMaximum=state.maximum;state.resize();if(state.maximum&&from!==state.size){writeFrame(state);state.resizeProof={from,to:state.size,previousMaximum,maximum:state.maximum,mesh:state.meshAudit,presented:state.canvas.width};}}
}
// One observer for the landing mosaic. Its delivery already follows layout;
// dark emitters need only their border-box width, not a computed-style read.
const surfaceByTile=new WeakMap();
let surfaceResizeObserver=null;
function refreshSurfaceWidth(state,width){
  const next=Math.max(1,width);
  state.width=next;
  state.radiusDirty=true;
  setSurfaceSize(state,Math.max(1,Math.ceil(state.width*SPAN*(devicePixelRatio||1))));
}
function measureSurfaceRadius(state){
  if(!state.radiusDirty)return;
  state.radius=(parseFloat(getComputedStyle(state.tile).borderTopLeftRadius)||0)/state.width;
  state.radiusDirty=false;
}
function observeSurface(state){
  surfaceByTile.set(state.tile,state);
  if(typeof ResizeObserver==="undefined")return;
  surfaceResizeObserver??=new ResizeObserver(entries=>{
    for(const entry of entries){
      const state=surfaceByTile.get(entry.target);
      if(!state)continue;
      const box=Array.isArray(entry.borderBoxSize)?entry.borderBoxSize[0]:entry.borderBoxSize;
      refreshSurfaceWidth(state,entry.target.hasAttribute("data-mosaic-mobile-geometry")?Number.parseFloat(entry.target.style.width):box?Math.round(box.inlineSize):entry.target.offsetWidth);
      if(state.maximum>0||pendingInputs.has(state.id)||batchIds.has(state.id))measureSurfaceRadius(state);
    }
  });
  surfaceResizeObserver.observe(state.tile,{box:"border-box"});
}
function setSurfaceVisible(canvas,visible){
  // A transparent 1px backing canvas has zero optical contribution.
  // Do not keep a full tile-sized screen-blend layer in the compositor.
  if(visible){if(!canvas.hasAttribute("data-surface-lit"))canvas.dataset.surfaceLit="";}
  else if(canvas.hasAttribute("data-surface-lit"))canvas.removeAttribute("data-surface-lit");
}
let opticalWorker=null,workerFailed=false,workerBusy=false,flushQueued=false,nextSurfaceId=1;
const batchIds=new Set();
let initInFlight=null,idleInitQueued=false,prewarmEnabled=true;
// The persistent shell stays mounted on login and Projects. Cold light
// geometry has no consumer there. Pending real exposures and decay retain
// priority and continue to use the exact worker path.
export function setOpticalPrewarmEnabled(enabled){
  prewarmEnabled=Boolean(enabled);
  if(prewarmEnabled)queueFlush();
}

// Only two chronologically ordered inputs per tile can be queued while
// a worker batch runs: preserve the strongest skipped exposure (including
// a quick tap), then the latest input. Never accumulate an unbounded
// pointer-event backlog. No approximation is made to the optical solve.
export function mergeOpticalInput(previous,next){
  if(!previous)return {peak:next,latest:next};
  const strength=v=>v.power;
  return {peak:strength(next)>=strength(previous.peak)?next:previous.peak,latest:next};
}
export function canSkipOpticalSolve(values,peak,index,upper,fall){
  for(let ch=0;ch<3;ch++)if(peak[index+ch]>0&&values[index+ch]-fall<upper)return false;
  return true;
}
// Do not fill the worker's FIFO with all sixteen expensive cold meshes.
 // An actual pointer/touch input (including a completed short tap) can
 // promote its geometry ahead of untouched background emitters.
export function chooseOpticalInit(inits,inputs){
  for(const id of inputs.keys())if(inits.has(id))return id;
  return null;
}
function startOpticalInit(id){
  const state=pendingInits.get(id);
  if(!opticalWorker||workerBusy||initInFlight!==null||!state)return;
  pendingInits.delete(id);
  measureSurfaceRadius(state);
  initInFlight=id;
  opticalWorker.postMessage({kind:"init",id,segments:state.segments,colors:state.colors,field:state.field,size:state.desiredSize,radius:state.radius,geometrySource:state.geometrySource});
}
function scheduleIdleInit(){
  if(!prewarmEnabled||idleInitQueued||!pendingInits.size)return;
  idleInitQueued=true;
  const run=()=>{
    idleInitQueued=false;
    if(!prewarmEnabled||!opticalWorker||workerBusy||initInFlight!==null)return;
    const requested=chooseOpticalInit(pendingInits,pendingInputs);
    if(requested!==null){startOpticalInit(requested);return;}
    if([...pendingInputs.keys()].some(id=>remoteStates.get(id)?.ready)){queueFlush();return;}
    const next=pendingInits.keys().next();
    if(!next.done)startOpticalInit(next.value);
  };
  // Yield after each mesh to actual input and browser layout/presentation.
  // A bounded timeout preserves eventual readiness even on a busy page.
  if(typeof requestIdleCallback==="function")requestIdleCallback(run,{timeout:160});
  else setTimeout(run,16);
}
function flushRemoteInputs(){
  flushQueued=false;
  if(!opticalWorker||workerBusy||initInFlight!==null)return;
  const requested=chooseOpticalInit(pendingInits,pendingInputs);
  if(requested!==null){startOpticalInit(requested);return;}
  const batch=[];
  for(const [id,state] of pendingResizes){
    pendingResizes.delete(id);if(!state.ready)continue;
    measureSurfaceRadius(state);
    batch.push({id,size:state.desiredSize,radius:state.radius,resizeOnly:true});batchIds.add(id);
  }
  for(const [id,input] of pendingInputs){
    const state=remoteStates.get(id);
    if(!state?.ready)continue;
    batch.push({id,peak:input.peak,latest:input.latest,size:state.desiredSize,radius:state.radius});
    pendingInputs.delete(id);batchIds.add(id);
  }
  if(!batch.length){scheduleIdleInit();return;}
  workerBusy=true;opticalWorker.postMessage({kind:"batch",batch});
}
function queueFlush(){
  if(!flushQueued&&!workerBusy&&initInFlight===null){flushQueued=true;queueMicrotask(flushRemoteInputs);}
}
function requestHistory(state){
  if(!state.remote||state.audit)return;
  state.audit=true;
  opticalWorker?.postMessage({kind:"audit",id:state.id});
}
function noteEmissionFrame(canvas){
  canvas.__dofEmissionRevision=(canvas.__dofEmissionRevision||0)+1;
  // The completed worker frame must invalidate both public logo sources,
  // even when the reduced-motion square track is completely stationary.
  const body=canvas.ownerDocument?.body;
  if(body?.dataset.studioPreview==="landing-page"||
    (body?.classList.contains("public-home")&&!body.hasAttribute("data-studio-preview")))
    window.dispatchEvent(new Event("dofinances:studio-emission-frame"));
}
function receiveOptical(event){
  const m=event.data;
  if(m.kind==="done"){workerBusy=false;batchIds.clear();queueFlush();return;}
  if(m.kind==="ready"&&initInFlight===m.id)initInFlight=null;
  const state=remoteStates.get(m.id);
  if(!state){if(m.kind==="ready")queueFlush();return;}
  if(m.kind==="error"){state.canvas.dataset.surfaceError=m.error;failWorker();return;}
  if(m.kind==="ready"||m.kind==="frame"||m.kind==="audit"){
    // The desired backing extent can change while a worker frame is in flight.
    // Do not expose its clock or float audit as a committed canvas frame.
    if(m.kind!=="ready"&&m.size!==state.desiredSize){
      pendingResizes.set(state.id,state);queueFlush();return;
    }
    if(m.size!==state.size){
      state.size=m.size;state.values=null;state.peak=null;state.rendered=null;
    }
    state.bevelAudit=m.bevel;state.maximum=m.maximum;state.time=m.time;
    if(state.audit){if(m.peak)state.peak=m.peak;if(m.values)state.values=m.values;if(m.rendered)state.rendered=m.rendered;}
    if(m.pixels&&m.size===state.desiredSize){
      if(state.canvas.width!==m.size)state.canvas.width=state.canvas.height=m.size;
      state.ctx.putImageData(new ImageData(m.pixels,m.size,m.size),0,0);
      setSurfaceVisible(state.canvas,true);
      if(m.resizeProof)state.resizeProof={...m.resizeProof,presented:state.canvas.width};
      noteEmissionFrame(state.canvas);
    }else if(m.clear){
      setSurfaceVisible(state.canvas,false);
      if(state.canvas.width!==1||state.canvas.height!==1){state.canvas.width=state.canvas.height=1;noteEmissionFrame(state.canvas);}
    }
    state.meshAudit=m.mesh;state.perimeterStrength=m.perimeterStrength;
    state.ready=true;if(state.tile.dataset.studioSurfaceReady!=="true")state.tile.dataset.studioSurfaceReady="true";
    state.stats=m.stats;
    if(m.meshCache)state.meshCache=m.meshCache;
    if(m.kind==="ready")queueFlush();
  }
}
function failWorker(){
  if(workerFailed)return;
  workerFailed=true;opticalWorker?.terminate();opticalWorker=null;
  workerBusy=false;initInFlight=null;batchIds.clear();pendingInputs.clear();pendingInits.clear();pendingResizes.clear();
  for(const state of remoteStates.values()){
    state.remote=false;state.ready=false;state.maximum=0;state.saturated=false;
    state.size=0;state.vertices=null;state.values=null;state.peak=null;state.time=0;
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
// Mesh topology is chosen in material units, independently of the
// viewport or DPR. Refine the wire and curved stroke shoulders, not the
// large smooth halo and empty backdrop. The finest leaf is 1/256 of the
// domain; its center adds a further sample. No screen-pixel grid is stored.
export const OPTICAL_MESH_LATTICE=512;
const M=OPTICAL_MESH_LATTICE,GEOMETRY_FILTER=SPAN/256;
function nearestStroke(segments){
  const B=24,bins=Array.from({length:B*B},()=>[]);
  const bin=v=>clamp(Math.floor((v+PAD)/SPAN*B),0,B-1);
  for(const [ax,ay,bx,by] of segments){
    const vx=bx-ax,vy=by-ay,s=[ax,ay,vx,vy,1/(vx*vx+vy*vy||1)];
    for(let j=bin(Math.min(ay,by)-.15);j<=bin(Math.max(ay,by)+.15);j++)
      for(let i=bin(Math.min(ax,bx)-.15);i<=bin(Math.max(ax,bx)+.15);i++)bins[j*B+i].push(s);
  }
  const packed=bins.map(bin=>new Float64Array(bin.flat()));
  return (x,y)=>{
    let d2=Infinity,dx=0,dy=0;
    const chords=packed[bin(y)*B+bin(x)];
    for(let i=0;i<chords.length;i+=5){
      const ax=chords[i],ay=chords[i+1],vx=chords[i+2],vy=chords[i+3],inv=chords[i+4];
      const t=clamp(((x-ax)*vx+(y-ay)*vy)*inv);
      const a=x-ax-t*vx,b=y-ay-t*vy,v=a*a+b*b;
      if(v<d2){d2=v;dx=a;dy=b;}
    }
    // Match the compact support used by the previous optical field.
    return d2<=.15*.15?{d:Math.sqrt(d2),dx,dy}:{d:Infinity,dx:0,dy:0};
  };
}
export function buildOpticalMesh(segments,radius,colors,field){
  const nearest=nearestStroke(segments),leaves=[],rows=new Map(),cols=new Map();
  const material=v=>v/M*SPAN-PAD;
  // Subdivision centers also become triangulation vertices. Reuse the
  // exact nearest-chord result instead of solving the same point twice.
  const nearestCenters=new Map();
  const pointKey=(x,y)=>y*(M+1)+x;
  const lowerBound=(a,v)=>{let lo=0,hi=a.length;while(lo<hi){const mid=(lo+hi)>>>1;if(a[mid]<v)lo=mid+1;else hi=mid;}return lo;};
  const add=(map,a,b)=>{let set=map.get(a);if(!set)map.set(a,set=new Set());set.add(b);};
  const corner=(x,y)=>{add(rows,y,x);add(cols,x,y);};
  function split(x,y,w){
    const ix=x+w/2,iy=y+w/2,cx=material(ix),cy=material(iy),sample=nearest(cx,cy),d=sample.d;
    nearestCenters.set(pointKey(ix,iy),sample);
    const edge=Math.abs(roundedTileSurface(cx,cy,radius).distance),h=w/M*SPAN*Math.SQRT1_2;
    // Conservative distance bounds ensure thin strokes cannot fall
    // between cells. Coarse regions still have continuous interpolation.
    // The entire stroke and its analytic filter shoulder retain the
    // finest geometry. Smooth adjacent halo regions need less sampling.
    const limit=d-h<R+GEOMETRY_FILTER*1.5?2:d-h<.055?4:edge-h<.035?8:d-h<.12?8:16;
    if(w>limit){const q=w/2;split(x,y,q);split(x+q,y,q);split(x,y+q,q);split(x+q,y+q,q);return;}
    leaves.push([x,y,w]);corner(x,y);corner(x+w,y);corner(x,y+w);corner(x+w,y+w);
  }
  split(0,0,M);
  for(const [k,v] of rows)rows.set(k,[...v].sort((a,b)=>a-b));
  for(const [k,v] of cols)cols.set(k,[...v].sort((a,b)=>a-b));
  const vertices=[],pointIndices=[],materialData=[],peaks=[],rimPeaks=[],triangles=[],ids=new Map();
  const bevelAudit={model:"inward-quarter-circle",radius:R*STROKE_EDGE_RADIUS_RATIO,faceHeight:R*STROKE_EDGE_RADIUS_RATIO,strokeWidth:2*R,curvedSamples:0,faceSamples:0};
  const vertex=(ix,iy)=>{
    const key=iy*(M+1)+ix;
    if(ids.has(key))return ids.get(key);
    const k=vertices.length/2,x=material(ix),y=material(iy),{d,dx,dy}=nearestCenters.get(key)??nearest(x,y),aa=GEOMETRY_FILTER*.64;
    vertices.push(ix/M,iy/M);ids.set(key,k);
    const tube=smooth((R+aa-d)/(2*aa)),wire=smooth((WIRE+aa-d)/(2*aa));
    const near=Math.exp(-.5*(d/.013)**2),halo=Math.exp(-.5*(d/.038)**2),spill=Math.exp(-.5*(d/.081)**2);
    const tile=roundedTileSurface(x,y,radius),inside=smooth((aa-tile.distance)/(2*aa));
    const rim=inside*Math.exp(-.5*((tile.distance+.009)/.018)**2);
    const spread=inside*Math.exp(-.5*((x-.5)/.27)**2-.5*((y-.5)/.23)**2);
    const color=colorAt(x,y,colors,field),geometry=filteredStrokeSurface(dx,dy,d,GEOMETRY_FILTER);
    const [nx,ny,nz]=geometry.normal;
    if(tube>0&&nz>0&&nz<.999999)bevelAudit.curvedSamples++;
    if(tube>0&&nz>=.999999)bevelAudit.faceSamples++;
    const grazing=(1-nz)**5;
    const cTube=clamp(.46*tube*(.90+.10*nz)+.32*halo+.15*spill);
    const wTube=clamp(.84*tube*(.82+.18*nz)+.20*near+.075*halo+.08*tube*grazing);
    const cTile=.10*spread+.14*rim,wTile=.036*spread+.13*rim;
    const rgb=color.map(v=>1-(1-clamp(v*(cTube+cTile)))*(1-clamp(wTube+wTile)));
    if(rgb[0]+rgb[1]+rgb[2]<.002){peaks.push(0,0,0);rimPeaks.push(0,0,0);}
    else{
      peaks.push(...rgb);
      // Exact incremental contribution of the square's perimeter band
      // under the approved screen-compositing equation. The icon bevel,
      // wire, halo, spill and broad tile transmission stay in the base.
      const base=color.map(v=>1-(1-clamp(v*(cTube+.10*spread)))*(1-clamp(wTube+.036*spread)));
      rimPeaks.push(...rgb.map((v,i)=>Math.max(0,v-base[i])));
      pointIndices.push(k);
      materialData.push(x,y,tube,wire,near,halo,spill,rim,spread,nx,ny,nz,geometry.height,tile.nx,tile.ny,tile.nz,...color);
    }
    return k;
  };
  // Conforming triangulation: every shared edge uses the same ordered
  // vertices, including T-junctions introduced by a finer neighbor.
  // Consequently interpolation is continuous across every leaf boundary.
  for(const [x,y,w] of leaves){
    const cx=vertex(x+w/2,y+w/2),edge=[];
    // Sorted edge lists: visit just the incident vertices, in the same
    // order as the original complete row/column scans.
    const top=rows.get(y),right=cols.get(x+w),bottom=rows.get(y+w),left=cols.get(x);
    for(let i=lowerBound(top,x);i<top.length&&top[i]<x+w;i++)edge.push(vertex(top[i],y));
    for(let i=lowerBound(right,y);i<right.length&&right[i]<y+w;i++)edge.push(vertex(x+w,right[i]));
    for(let i=lowerBound(bottom,x+w+1)-1;i>=0&&bottom[i]>x;i--)edge.push(vertex(bottom[i],y+w));
    for(let i=lowerBound(left,y+w+1)-1;i>=0&&left[i]>y;i--)edge.push(vertex(x,left[i]));
    for(let i=0;i<edge.length;i++)triangles.push(cx,edge[i],edge[(i+1)%edge.length]);
  }
  const Index=vertices.length/2<=65536?Uint16Array:Uint32Array;
  const packed={vertices:new Float32Array(vertices),triangles:new Index(triangles),pointIndices:new Index(pointIndices),materialData:new Float32Array(materialData),peak:new Float32Array(peaks),rimPeak:new Float32Array(rimPeaks)};
  const bytes=Object.values(packed).reduce((n,a)=>n+a.byteLength,0)+packed.peak.byteLength;
  return {...packed,bevelAudit,
    meshAudit:{model:"continuous-adaptive-triangles",vertices:vertices.length/2,triangles:triangles.length/3,leaves:leaves.length,lattice:M,bytes,litVertices:pointIndices.length}};
}
// Native presentation is a sampling operation on a continuous piecewise
// linear field. Cache triangle lookup only for a lit or inspected icon;
// dark icons retain no display-sized raster or lookup buffer.
export function buildPresentationMap(mesh,size){
  const {vertices,triangles}=mesh,count=size*size;
  const faces=new Uint32Array(count);faces.fill(0xffffffff);
  const weights=new Float32Array(count*2);
  for(let i=0;i<triangles.length;i+=3){
    const a=triangles[i]*2,b=triangles[i+1]*2,c=triangles[i+2]*2;
    const ax=vertices[a]*size,ay=vertices[a+1]*size,bx=vertices[b]*size,by=vertices[b+1]*size,cx=vertices[c]*size,cy=vertices[c+1]*size;
    const minX=Math.max(0,Math.ceil(Math.min(ax,bx,cx)-.5)),maxX=Math.min(size-1,Math.floor(Math.max(ax,bx,cx)-.5));
    const minY=Math.max(0,Math.ceil(Math.min(ay,by,cy)-.5)),maxY=Math.min(size-1,Math.floor(Math.max(ay,by,cy)-.5));
    // Empty pixel-center bounds have no ownership candidates.
    if(minX>maxX||minY>maxY)continue;
    const den=(by-cy)*(ax-cx)+(cx-bx)*(ay-cy);
    if(!den)continue;
    for(let y=minY;y<=maxY;y++)for(let x=minX;x<=maxX;x++){
      const dx=x+.5-cx,dy=y+.5-cy,u=((by-cy)*dx+(cx-bx)*dy)/den,v=((cy-ay)*dx+(ax-cx)*dy)/den;
      if(u>=-1e-7&&v>=-1e-7&&u+v<=1+1e-7){
        const k=y*size+x;faces[k]=i;weights[2*k]=clamp(u);weights[2*k+1]=clamp(v,0,1-weights[2*k]);
      }
    }
  }
  return {size,faces,weights};
}
export function sampleOpticalPresentation(state,size,audit=false){
  // Small native outputs integrate four subpixel samples. Fine output
  // samples the very same mesh directly; AA is presentation-only.
  const ss=size<128?2:1,sampleSize=size*ss;
  const reused=state.presentation?.size===sampleSize;
  if(!reused)state.presentation=buildPresentationMap(state,sampleSize);
  const {faces,weights}=state.presentation,{triangles,peak,rimPeak,values,uniformStrength}=state;
  const suppression=1-(state.perimeterStrength??1);
  const actualPeak=i=>peak[i]-(rimPeak?.[i]??0)*suppression;
  const pixels=new Uint8ClampedArray(size*size*4);
  const samplePeak=audit?new Float32Array(size*size*3):null,sampleValues=audit?new Float32Array(size*size*3):null;
  const rendered=audit?new Float32Array(size*size*3):null;
  const factor=1/(ss*ss),uniform=uniformStrength!=null;
  // Material vertices are shared by many native output samples.
  // Cache suppressed peak channels in Float64 without quantization.
  const emitted=state.presentationVertexRGB?.length===peak.length?state.presentationVertexRGB:
    (state.presentationVertexRGB=new Float64Array(peak.length));
  if(state.presentationVertexPeak!==peak||state.presentationVertexSuppression!==suppression){
    for(let i=0;i<peak.length;i++)emitted[i]=actualPeak(i);
    state.presentationVertexPeak=peak;state.presentationVertexSuppression=suppression;
  }
  // Uniform saturation and darkness are exact scalar solutions.
  // Cache only the current presentation's
  // unscaled sums and invalidate on any size, geometry or rim change.
  // No display-resolution lookup is used for optical simulation.
  if(uniform&&!audit){
    let cache=state.presentationUniform;
    if(!cache||cache.size!==size||cache.peak!==peak||cache.suppression!==suppression){
      const sums=new Float64Array(size*size*3);
      for(let y=0;y<size;y++)for(let x=0;x<size;x++){
        let r=0,g=0,bl=0;
        for(let sy=0;sy<ss;sy++)for(let sx=0;sx<ss;sx++){
          const k=(y*ss+sy)*sampleSize+x*ss+sx,t=faces[k];if(t===0xffffffff)continue;
          const a=triangles[t]*3,b=triangles[t+1]*3,c=triangles[t+2]*3,u=weights[k*2],v=weights[k*2+1],w=1-u-v;
          r+=u*emitted[a]+v*emitted[b]+w*emitted[c];
          g+=u*emitted[a+1]+v*emitted[b+1]+w*emitted[c+1];
          bl+=u*emitted[a+2]+v*emitted[b+2]+w*emitted[c+2];
        }
        const p=(y*size+x)*3;sums[p]=r;sums[p+1]=g;sums[p+2]=bl;
      }
      cache=state.presentationUniform={size,peak,suppression,sums};
    }
    const sums=cache.sums;
    for(let k=0;k<size*size;k++){
      const p=k*3,r=sums[p]*uniformStrength*factor,g=sums[p+1]*uniformStrength*factor,bl=sums[p+2]*uniformStrength*factor;
      const alpha=Math.max(r,g,bl),j=k*4;
      if(alpha>0){pixels[j]=Math.round(255*r/alpha);pixels[j+1]=Math.round(255*g/alpha);pixels[j+2]=Math.round(255*bl/alpha);pixels[j+3]=Math.round(255*alpha);}
    }
    return {pixels,peak:null,values:null,rendered:null};
  }
  state.presentationUniform=null;
  // For a reused native
  // lattice, nonuniform presentation need not visit pixels whose exact
  // assigned subpixel triangles have all-zero peaks. Use the existing
  // triangle map rather than changing edge ownership or interpolation.
  let activePixels=null;
  if(!audit&&reused){
    const map=state.presentation;
    if(map.activeSize!==size||map.activePeak!==peak){
      const active=new Uint32Array(size*size);let count=0;
      const lit=new Uint8Array(peak.length/3);
      for(let i=0;i<lit.length;i++)lit[i]=Boolean(peak[i*3]||peak[i*3+1]||peak[i*3+2]);
      for(let y=0;y<size;y++)for(let x=0;x<size;x++){
        let nonzero=false;
        for(let sy=0;sy<ss&&!nonzero;sy++)for(let sx=0;sx<ss;sx++){
          const t=faces[(y*ss+sy)*sampleSize+x*ss+sx];
          if(t!==0xffffffff&&(lit[triangles[t]]||lit[triangles[t+1]]||lit[triangles[t+2]])){nonzero=true;break;}
        }
        if(nonzero)active[count++]=y*size+x;
      }
      // Dense fields retain the original complete traversal; do not
      // retain an unnecessary second native-sized map.
      map.activePixels=count<size*size*.85?active.slice(0,count):null;
      map.activeSize=size;map.activePeak=peak;
    }
    activePixels=map.activePixels;
  }
  const count=activePixels?activePixels.length:size*size;
  for(let i=0;i<count;i++){
    const pixel=activePixels?activePixels[i]:i,y=Math.floor(pixel/size),x=pixel-y*size;
    let r=0,g=0,bl=0,pr=0,pg=0,pb=0,slowR=0,slowG=0,slowB=0;
    for(let sy=0;sy<ss;sy++)for(let sx=0;sx<ss;sx++){
      const k=(y*ss+sy)*sampleSize+x*ss+sx,t=faces[k];if(t===0xffffffff)continue;
      const a=triangles[t]*3,b=triangles[t+1]*3,c=triangles[t+2]*3,u=weights[k*2],v=weights[k*2+1],w=1-u-v;
      if(uniform||audit){pr+=u*peak[a]+v*peak[b]+w*peak[c];pg+=u*peak[a+1]+v*peak[b+1]+w*peak[c+1];pb+=u*peak[a+2]+v*peak[b+2]+w*peak[c+2];}
      if(uniform){
        r+=u*emitted[a]+v*emitted[b]+w*emitted[c];
        g+=u*emitted[a+1]+v*emitted[b+1]+w*emitted[c+1];
        bl+=u*emitted[a+2]+v*emitted[b+2]+w*emitted[c+2];
      }else{
        r+=u*emitted[a]*values[a]+v*emitted[b]*values[b]+w*emitted[c]*values[c];
        g+=u*emitted[a+1]*values[a+1]+v*emitted[b+1]*values[b+1]+w*emitted[c+1]*values[c+1];
        bl+=u*emitted[a+2]*values[a+2]+v*emitted[b+2]*values[b+2]+w*emitted[c+2]*values[c+2];
        if(audit){
          slowR+=u*peak[a]*values[a]+v*peak[b]*values[b]+w*peak[c]*values[c];
          slowG+=u*peak[a+1]*values[a+1]+v*peak[b+1]*values[b+1]+w*peak[c+1]*values[c+1];
          slowB+=u*peak[a+2]*values[a+2]+v*peak[b+2]*values[b+2]+w*peak[c+2]*values[c+2];
        }
      }
    }
    if(uniform){r*=uniformStrength;g*=uniformStrength;bl*=uniformStrength;slowR=pr*uniformStrength;slowG=pg*uniformStrength;slowB=pb*uniformStrength;}
    r*=factor;g*=factor;bl*=factor;
    const k=y*size+x,alpha=Math.max(r,g,bl),j=k*4;
    if(alpha>0){pixels[j]=Math.round(255*r/alpha);pixels[j+1]=Math.round(255*g/alpha);pixels[j+2]=Math.round(255*bl/alpha);pixels[j+3]=Math.round(255*alpha);}
    if(audit){
      pr*=factor;pg*=factor;pb*=factor;
      samplePeak[k*3]=pr;samplePeak[k*3+1]=pg;samplePeak[k*3+2]=pb;
      sampleValues[k*3]=pr?clamp(slowR*factor/pr):0;sampleValues[k*3+1]=pg?clamp(slowG*factor/pg):0;sampleValues[k*3+2]=pb?clamp(slowB*factor/pb):0;
      rendered[k*3]=r;rendered[k*3+1]=g;rendered[k*3+2]=bl;
    }
  }
  return {pixels,peak:samplePeak,values:sampleValues,rendered};
}
function writeFrame(state){
  state.dirty=true;
  if(state.ctx){
    if(state.maximum){
      const frame=sampleOpticalPresentation(state,state.size);
      if(state.canvas.width!==state.size)state.canvas.width=state.canvas.height=state.size;
      state.ctx.putImageData(new ImageData(frame.pixels,state.size,state.size),0,0);
      setSurfaceVisible(state.canvas,true);
    }else{
      setSurfaceVisible(state.canvas,false);
      state.canvas.width=state.canvas.height=1;state.presentation=null;state.presentationUniform=null;
    }
    noteEmissionFrame(state.canvas);
  }
}
// Streamed occurrences of the same authored icon may share immutable
// geometry, but NEVER emission history, presentation pixels or worker IDs.
// A bounded exact-key cache remains useful after a square retires.
export function createOpticalMeshCache(maxBytes=24*1024*1024){
  if(!Number.isFinite(maxBytes)||maxBytes<0)throw new RangeError("Optical mesh cache budget");
  const meshes=new Map();let bytes=0,hits=0,builds=0;
  function get(source,segments,radius,colors,field){
    const key=JSON.stringify([source,radius,colors,field]);
    const old=meshes.get(key);
    if(old){meshes.delete(key);meshes.set(key,old);hits++;return old.mesh;}
    const mesh=buildOpticalMesh(segments,radius,colors,field);
    builds++;
    const size=Object.values(mesh).reduce((n,v)=>n+(ArrayBuffer.isView(v)?v.byteLength:0),0);
    if(size<=maxBytes){
      while(bytes+size>maxBytes&&meshes.size){const k=meshes.keys().next().value;bytes-=meshes.get(k).size;meshes.delete(k);}
      meshes.set(key,{mesh,size});bytes+=size;
    }
    return mesh;
  }
  return {get,stats:()=>({bytes,hits,builds,entries:meshes.size,maxBytes})};
}
const streamedMeshCache=createOpticalMeshCache();
function prepareMesh(state,size,radius){
  const rebuilt=!state.vertices||(!state.maximum&&Math.abs(radius-state.geometryRadius)>.002);
  if(rebuilt){
    Object.assign(state,state.geometrySource?streamedMeshCache.get(state.geometrySource,state.segments,radius,state.colors,state.field):
      buildOpticalMesh(state.segments,radius,state.colors,state.field));
    state.geometryRadius=radius;state.values=new Float32Array(state.peak.length);state.uniformStrength=0;state.perimeterStrength=0;
    state.presentation=null;state.presentationUniform=null;state.saturated=false;state.requestedPower=0;
  }
  const resized=state.size!==size;
  if(resized){state.size=size;state.presentation=null;state.presentationUniform=null;}
  state.ready=true;
  return rebuilt||resized;
}
export function createSurfaceLight(tile,img,palette,field,convert){
  const canvas=document.createElement("canvas");
  canvas.className="studio-surface-light";canvas.setAttribute("aria-hidden","true");
  canvas.width=canvas.height=1;
  const ctx=canvas.getContext("2d",{alpha:true});
  if(!ctx)return null;
  tile.append(canvas);
  const worker=getOpticalWorker();
  const state={canvas,ctx,tile,segments:null,colors:palette.map(c=>rgb(c,convert)),field,ready:false,time:0,maximum:0,remote:!!worker,id:nextSurfaceId++};
  if(tile.hasAttribute("data-mosaic-key"))state.geometrySource=new URL(img.getAttribute("src"),document.baseURI).href;
  surfaceStates.set(canvas,state);liveSurfaces.add(state);
  if(!resolutionQuery)watchSurfaceResolution();
  if(worker)remoteStates.set(state.id,state);
  refreshSurfaceWidth(state,tile.hasAttribute("data-mosaic-mobile-geometry")?Number.parseFloat(tile.style.width):tile.offsetWidth);
  measureSurfaceRadius(state);
  observeSurface(state);
  const resize=()=>{
    if(!state.segments)return;
    measureSurfaceRadius(state);
    prepareMesh(state,state.desiredSize,state.radius);
    tile.dataset.studioSurfaceReady="true";
  };
  state.resize=resize;
  segmentsFor(new URL(img.getAttribute("src"),document.baseURI).href).then(segments=>{
    if(!liveSurfaces.has(state))return;
    state.segments=segments;
    if(state.remote&&opticalWorker){pendingInits.set(state.id,state);queueFlush();}
    else resize();
  }).catch(e=>{canvas.dataset.surfaceError=String(e);console.error("Studio optical geometry",img.getAttribute("src"),e);});
  return state;
}
export function disposeSurfaceLight(state){
  if(!state)return;
  surfaceResizeObserver?.unobserve(state.tile);
  surfaceByTile.delete(state.tile);
  liveSurfaces.delete(state);remoteStates.delete(state.id);pendingInputs.delete(state.id);pendingInits.delete(state.id);pendingResizes.delete(state.id);
  if(!liveSurfaces.size&&resolutionQuery){resolutionQuery.removeEventListener('change',resolutionChanged);resolutionQuery=null;}
  if(state.remote)opticalWorker?.postMessage({kind:"dispose",id:state.id});
  state.remote=false;surfaceStates.delete(state.canvas);state.canvas.remove();
  state.canvas.width=state.canvas.height=1;delete state.tile.dataset.studioSurfaceReady;
}
// Diagnostic subscribers own their float fields only during an active audit.
export function stopSurfaceLightAudit(canvas){
  const state=surfaceStates.get(canvas);if(!state?.audit)return;
  state.audit=false;state.values=null;state.peak=null;state.rendered=null;
  opticalWorker?.postMessage({kind:"audit-stop",id:state.id});
}
export function readSurfaceLight(canvas,{history=true}={}){
  const s=surfaceStates.get(canvas);
  if(!s?.ready)return null;
  if(history)requestHistory(s);
  const data=!s.remote&&history?sampleOpticalPresentation(s,s.size,true):s;
  return {values:data.values,peak:data.peak,rendered:data.rendered,perimeterStrength:s.perimeterStrength,size:s.size,time:s.time,maximum:s.maximum,bevel:{...s.bevelAudit},mesh:{...s.meshAudit},
    backend:s.remote?"worker":"main-thread-fallback",stats:s.stats??null,resizeProof:s.resizeProof??null,
    ...(s.geometrySource?{meshCache:s.remote?s.meshCache:streamedMeshCache.stats()}:{})};
}
export function updateSurfaceLight(state,power,target,focus,now){
  if(!state)return false;
  // Only a contributing or queued emitter needs a current radius.
  if(!power&&!target&&!state.maximum&&!pendingInputs.has(state.id)&&!batchIds.has(state.id))return false;
  measureSurfaceRadius(state);
  // DPR changes update presentation only; never resample optical history.
  setSurfaceSize(state,Math.max(1,Math.ceil(state.width*SPAN*(devicePixelRatio||1))));
  if(state.remote){
    const next={power,target,focus:focus?{...focus}:null,now};
    pendingInputs.set(state.id,mergeOpticalInput(pendingInputs.get(state.id),next));
    queueFlush();return true;
  }
  const changed=state.segments&&prepareMesh(state,state.desiredSize,state.radius);
  const emitting=renderSurfaceLight(state,power,target,focus,now);
  if(changed&&emitting)writeFrame(state);
  return emitting;
}
export function renderSurfaceLight(state,power,target,focus,now){
  if(!state?.ready)return false;
  if(!state.maximum&&!power&&!target)return false;
  const dt=state.time?Math.max(0,now-state.time):0;
  state.time=now;
  const requested=clamp(power);
  // A free release has no new incident light. The last evaluated field
  // is its upper envelope, including when the worker coalesces several
  // pointer frames. Preserve the original transfer wherever it already
  // decreases; never allow an unobserved source-position change to
  // brighten an already fading material vertex.
  const freeRelease=Boolean(focus?.freeRelease)&&target<=0;
  const priorPower=state.requestedPower??0,priorUniform=state.uniformStrength;
  const releaseRatio=freeRelease&&priorPower>0?Math.min(1,requested/priorPower):1;
  const capRelease=freeRelease&&priorPower>0;
  state.requestedPower=requested;
  const oldPerimeter=state.perimeterStrength??0;
  state.perimeterStrength=advancePerimeterStrength(oldPerimeter,perimeterTarget(target),dt);
  // Power already includes the controller's three-second persistence.
  // Evaluate the same transfer function at that power in either direction.
  const uniform=smooth((requested-.82)/.18);
  // A fully saturated, stationary field does not need another pixel
  // upload. Still advance its clock so the next decay begins correctly.
  if(uniform===1&&state.saturated){
    if(state.perimeterStrength!==oldPerimeter)writeFrame(state);
    return true;
  }
  const proximity=focus?.proximity??1;
  const fx=focus?.sourceX??.5,fy=focus?.sourceY??.5;
  const depth=.24+.10*proximity;
  const diffuse=clamp(requested)**1.75;
  let max=0;
  const {values,peak,pointIndices,materialData}=state;
  let solved=0,skipped=0;
  // Saturation and darkness have exact uniform solutions. In between,
  // do not retain a uniformly fading copy of the saturated white field.
  if(uniform>=1||!requested){
    state.uniformStrength=uniform>=1?1:0;state.maximum=state.uniformStrength;
    state.saturated=uniform>=1;state.stats={solved:0,skipped:pointIndices.length,points:pointIndices.length,uniform:true,freeRelease};
    writeFrame(state);return state.maximum>0;
  }
  state.uniformStrength=null;
  // The seven-sample integral depends on geometry and focus, not power.
  // Reuse its exact coefficients across the centered release and any
  // stationary exposure, avoiding repeated expensive directional solves.
  let cache=state.lightCoefficients;
  if(!cache||cache.mesh!==materialData||cache.x!==fx||cache.y!==fy||cache.depth!==depth){
    cache={mesh:materialData,x:fx,y:fy,depth,coefficients:new Float64Array(pointIndices.length*6)};
    state.lightCoefficients=cache;
    for(let n=0;n<pointIndices.length;n++){
      const o=n*19,k=n*6;
      const x=materialData[o],y=materialData[o+1],tube=materialData[o+2],wireBase=materialData[o+3],near=materialData[o+4],halo=materialData[o+5],spill=materialData[o+6],rim=materialData[o+7],spread=materialData[o+8],
        nx=materialData[o+9],ny=materialData[o+10],nz=materialData[o+11],height=materialData[o+12],tx=materialData[o+13],ty=materialData[o+14],tz=materialData[o+15];
      const surface=diskSurfaceLighting(nx,ny,nz,tx,ty,tz,fx-x,fy-y,depth,height);
      const broad=.18+.82*surface.beam,tileBroad=.18+.82*surface.tileBeam;
      const wire=clamp(wireBase+.43*near),q=cache.coefficients;
      q[k]=(.65*wire+.24*near)*broad;
      q[k+1]=(.55*tube*surface.specular+.22*tube*surface.diffuse+.07*halo)*broad;
      q[k+2]=(.72*wire+.38*halo+.12*spill)*broad;
      q[k+3]=(.48*tube*surface.diffuse+.14*spill)*broad;
      q[k+4]=(.10*spread+.14*rim*surface.tileDiffuse)*tileBroad;
      q[k+5]=(.036*spread+.13*rim*surface.tileSpecular)*tileBroad;
    }
    solved=pointIndices.length;
  }else skipped=pointIndices.length;
  const q=cache.coefficients;
  for(let n=0;n<pointIndices.length;n++){
    const idx=pointIndices[n]*3,o=n*19,k=n*6;
    const w=clamp(q[k]+diffuse*q[k+1]);
    const c=clamp(q[k+2]+diffuse*q[k+3]);
    const ct=q[k+4]*requested,wt=q[k+5]*requested,b=clamp(w+wt);
    for(let ch=0;ch<3;ch++){
      const a=clamp(materialData[o+16+ch]*(c+ct));
      const local=peak[idx+ch]>0?clamp((1-(1-a)*(1-b))/peak[idx+ch]):0;
      const goal=peak[idx+ch]>0?requested*mix(local,1,uniform):0;
      const emitted=capRelease?Math.min(goal,(priorUniform??values[idx+ch])*releaseRatio):goal;
      values[idx+ch]=emitted;if(emitted>max)max=emitted;
    }
  }
  state.maximum=max;state.saturated=uniform===1;
  if(!max)state.uniformStrength=0;
  state.stats={solved,skipped,points:pointIndices.length,uniform:false,freeRelease};
  writeFrame(state);return max>0;
}

// The renderer runs unchanged in a dedicated worker. SVG extraction
// remains DOM-side, but nearest-chord construction, quarter-circle
// filtering, seven-sample shading, optical response and RGBA encoding
// all execute off the animation thread. Only completed pixel buffers
// cross to the canvas. Float fields are copied solely on explicit
// inspection, never for ordinary interaction.
if(typeof WorkerGlobalScope!=="undefined"&&globalThis instanceof WorkerGlobalScope){
  const surfaces=new Map();
  const send=(kind,state,pixels=false,includePeak=false,resizeProof=null)=>{
    const message={kind,id:state.id,size:state.size,maximum:state.maximum,time:state.time,perimeterStrength:state.perimeterStrength,bevel:state.bevelAudit,mesh:state.meshAudit,stats:state.stats??null};
    const transfers=[];
    if(resizeProof)message.resizeProof=resizeProof;
    if(state.geometrySource)message.meshCache=streamedMeshCache.stats();
    if((pixels&&state.maximum)||state.audit){
      const frame=sampleOpticalPresentation(state,state.size,state.audit);
      // An audited timestamp must describe the exact pixels transferred in
      // the same message, including stationary or audit-only frames.
      if((pixels||state.audit)&&state.maximum){message.pixels=frame.pixels;transfers.push(message.pixels.buffer);}
      if(state.audit){
        message.values=frame.values;message.rendered=frame.rendered;transfers.push(message.values.buffer,message.rendered.buffer);
        if(includePeak){message.peak=frame.peak;transfers.push(message.peak.buffer);}
      }
    }
    if((pixels||state.audit)&&!state.maximum){message.clear=true;if(!state.audit){state.presentation=null;state.presentationUniform=null;}}
    globalThis.postMessage(message,transfers);
  };
  const resize=prepareMesh;
  globalThis.onmessage=event=>{
    const m=event.data;
    try{
      if(m.kind==="init"){
        const state={...m,kind:undefined,size:0,time:0,maximum:0,ready:false,audit:false,dirty:false};
        resize(state,m.size,m.radius);surfaces.set(m.id,state);
        send("ready",state);state.dirty=false;
      }else if(m.kind==="audit"){
        const state=surfaces.get(m.id);
        if(state){state.audit=true;send("audit",state,false,true);}
      }else if(m.kind==="audit-stop"){
        const state=surfaces.get(m.id);if(state)state.audit=false;
      }else if(m.kind==="dispose"){
        surfaces.delete(m.id);
      }else if(m.kind==="batch"){
        for(const item of m.batch){
          const state=surfaces.get(item.id);
          if(!state)continue;
          const from=state.size,previousMaximum=state.maximum;
          const resized=resize(state,item.size,item.radius);
          if(item.resizeOnly){
            if(resized||state.audit)send("frame",state,true,true,resized?{from,to:state.size,previousMaximum,maximum:state.maximum,mesh:state.meshAudit}:null);
            continue;
          }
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
