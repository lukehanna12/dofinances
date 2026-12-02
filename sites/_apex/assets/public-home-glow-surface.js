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

export function advanceSurfaceEmission(previous,target,elapsedMs){
  return Math.max(clamp(target),clamp(previous)-Math.max(0,elapsedMs)/DECAY_MS,0);
}
// The cross section of an extruded glass stroke is a rounded tube. The
// nearest vector centerline defines the outward lateral normal; the cap
// bends continuously into the front-facing normal. An elliptical depth
// profile keeps the stroke's 2D silhouette intact.
export function tubeSurfaceNormal(dx,dy,radius=R){
  const d=Math.hypot(dx,dy),s=clamp(d/radius),nz=Math.sqrt(Math.max(0,1-s*s));
  if(d===0)return [0,0,1];
  const nx=dx/d*s,ny=dy/d*s,n=Math.hypot(nx,ny,nz);
  return [nx/n,ny/n,nz/n];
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
export function diskSurfaceLighting(nx,ny,nz,tx,ty,tz,lx,ly,depth){
  const z=Math.max(.20,depth),z2=z*z;
  let energy=0,diffuse=0,specular=0,tileDiffuse=0,tileSpecular=0;
  for(const [ox,oy,w] of diskSamples){
    const x=lx+ox,y=ly+oy,n2=x*x+y*y+z2,n=Math.sqrt(n2),a=x/n,b=y/n,c=z/n;
    const h=1/Math.sqrt(2+2*c),weight=w*(z2/n2)**2;
    const incidence=clamp(nx*a+ny*b+nz*c),tileIncidence=clamp(tx*a+ty*b+tz*c);
    const half=clamp((nx*a+ny*b+nz*(c+1))*h),tileHalf=clamp((tx*a+ty*b+tz*(c+1))*h);
    energy+=weight;diffuse+=weight*(.28+.72*incidence);specular+=weight*half**18;
    tileDiffuse+=weight*(.28+.72*tileIncidence);tileSpecular+=weight*tileHalf**18;
  }
  const norm=.25+.75*(z2/(z2+ring*ring))**2;
  const fresnel=n=>.38+.62*(.04+.96*(1-clamp(n))**5);
  return {beam:clamp(energy/norm),diffuse:diffuse/energy,specular:specular/energy*fresnel(nz),
    tileDiffuse:tileDiffuse/energy,tileSpecular:tileSpecular/energy*fresnel(tz)};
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
  for(let iy=0;iy<size;iy++)for(let ix=0;ix<size;ix++){
    const k=iy*size+ix,x=(ix+.5)*step-PAD,y=(iy+.5)*step-PAD,d=Math.sqrt(dist[k]);
    const tube=smooth((R+aa-d)/(2*aa)),wire=smooth((WIRE+aa-d)/(2*aa));
    const near=Math.exp(-.5*(d/.013)**2),halo=Math.exp(-.5*(d/.038)**2),spill=Math.exp(-.5*(d/.081)**2);
    const tile=roundedTileSurface(x,y,radius),inside=smooth((aa-tile.distance)/(2*aa));
    const rim=inside*Math.exp(-.5*((tile.distance+.009)/.018)**2);
    const spread=inside*Math.exp(-.5*((x-.5)/.27)**2-.5*((y-.5)/.23)**2);
    const color=colorAt(x,y,colors,field);
    const [nx,ny,nz]=tubeSurfaceNormal(dxs[k],dys[k]);
    // Canonical saturated field: thin white source, translucent glass
    // face, broad chromatic penumbra and weaker tile reflection/scatter.
    const cTube=clamp(.46*tube+.32*halo+.15*spill);
    const wTube=clamp(.84*tube+.20*near+.075*halo);
    const cTile=.10*spread+.14*rim,wTile=.036*spread+.13*rim;
    for(let ch=0;ch<3;ch++){
      const c=clamp(color[ch]*(cTube+cTile)),w=clamp(wTube+wTile);
      peak[k*3+ch]=1-(1-c)*(1-w);
    }
    if(peak[k*3]+peak[k*3+1]+peak[k*3+2]<.002){
      peak[k*3]=peak[k*3+1]=peak[k*3+2]=0;continue;
    }
    points.push({k,x,y,tube,wire,near,halo,spill,rim,spread,nx,ny,nz,tx:tile.nx,ty:tile.ny,tz:tile.nz,color});
  }
  return {size,points,peak};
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
  ctx.putImageData(image,0,0);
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
  const state={canvas,ctx,segments:null,colors:palette.map(c=>rgb(c,convert)),field,ready:false,time:0,maximum:0};
  surfaceStates.set(canvas,state);
  const resize=()=>{
    const size=Math.max(96,Math.min(256,Math.ceil(tile.offsetWidth*SPAN*Math.min(devicePixelRatio||1,3))));
    if(state.size&&state.maximum>0)return; // never resample an active afterglow
    if(!state.segments||size===state.size)return;
    const old=state.values,oldSize=state.size;
    const geometry=buildSurface(size,state.segments,(parseFloat(getComputedStyle(tile).borderTopLeftRadius)||0)/Math.max(1,tile.offsetWidth),state.colors,state.field);
    Object.assign(state,geometry);
    state.values=old?resample(old,oldSize,size):new Float32Array(size*size*3);
    canvas.width=canvas.height=size;state.image=ctx.createImageData(size,size);
    state.ready=true;tile.dataset.studioSurfaceReady="true";
  };
  state.resize=resize;
  segmentsFor(new URL(img.getAttribute("src"),document.baseURI).href).then(segments=>{state.segments=segments;resize()}).catch(e=>{canvas.dataset.surfaceError=String(e);console.error("Studio optical geometry",img.getAttribute("src"),e);});
  return state;
}
export function readSurfaceLight(canvas){
  const s=surfaceStates.get(canvas);
  return s?.ready?{values:s.values,peak:s.peak,size:s.size,time:s.time,maximum:s.maximum}:null;
}
export function updateSurfaceLight(state,power,target,focus,now){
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
  const {values,peak,points}=state;
  if(!requested){
    for(let i=0;i<values.length;i++){const v=Math.max(0,values[i]-dt/DECAY_MS);values[i]=v;if(v>max)max=v;}
  }else if(uniform>=1){
    for(let i=0;i<values.length;i++)values[i]=peak[i]>0?1:0;
    max=1;
  }else{
    for(const p of points){
      const {k,x,y,nx,ny,nz}=p,idx=k*3;
      const lx=fx-x,ly=fy-y;
      const surface=diskSurfaceLighting(nx,ny,nz,p.tx,p.ty,p.tz,lx,ly,depth);
      const broad=.18+.82*surface.beam;
      // The centerline is an emitter, the curved body a secondary
      // scatterer. Surface normals influence the glass and white glints,
      // not the position or thickness of the actual vector wire.
      const wire=clamp(p.wire+.43*p.near);
      const w=clamp((.65*wire+.24*p.near)*broad+diffuse*(.55*p.tube*surface.specular+.22*p.tube*surface.diffuse+.07*p.halo)*broad);
      const c=clamp((.72*wire+.38*p.halo+.12*p.spill)*broad+diffuse*(.48*p.tube*surface.diffuse+.14*p.spill)*broad);
      const ct=(.10*p.spread+.14*p.rim*surface.tileDiffuse)*broad*requested;
      const wt=(.036*p.spread+.13*p.rim*surface.tileSpecular)*broad*requested;
      for(let ch=0;ch<3;ch++){
        const a=clamp(p.color[ch]*(c+ct)),b=clamp(w+wt);
        const local=peak[idx+ch]>0?clamp((1-(1-a)*(1-b))/peak[idx+ch]):0;
        const goal=requested*mix(local,1,uniform);
        const v=advanceSurfaceEmission(values[idx+ch],goal,dt);
        values[idx+ch]=v;if(v>max)max=v;
      }
    }
  }
  state.maximum=max;state.saturated=uniform===1;writeFrame(state);return max>0;
}
