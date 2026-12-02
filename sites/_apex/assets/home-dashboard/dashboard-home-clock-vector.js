// Persistent clock glass adapter for the two authored site headings. Geometry uses the pinned Liquid
// Plexiglass 26 vector preparation, not a pixel-sized optical field.
// Font outlines are browser-local approximations; no font or glyph asset is
// exported. Native browser coverage remains independent of the optical field.
import {prepareVectorPath} from "./dashboard-clock-vector-reference.js";
import {alphaContours,contourDeviation} from "./dashboard-glass-local-title.js";
export const HOME_CLOCK_REFERENCE_SIZE=63;
// LP26 native optical axis changes shape below 28 pt. The browser's
// independently measured See Projects domain needs a wider guard: the
// 63px reference differed at 28px but converged at 49.2081px and above.
export function clockReferenceSize(style,text){const size=parseFloat(style.fontSize);return size<(text==="See Projects"?40:28)?size:HOME_CLOCK_REFERENCE_SIZE;}
export const CLOCK_WORDS=Object.freeze(["DoFinances","Projects","See Projects"]);
export const HOME_CLOCK_GRID=16,HOME_CLOCK_GRID_PAD=.125,HOME_CLOCK_GRID_RATIO=1.25;
export function homeClockSupported(text,style,platform=globalThis.navigator?.platform||"",detail=false){
 const defaults=(!style.fontStretch||["normal","100%"].includes(style.fontStretch))&&(!style.fontVariationSettings||style.fontVariationSettings==="normal")&&(!style.fontFeatureSettings||style.fontFeatureSettings==="normal")&&(!style.fontOpticalSizing||style.fontOpticalSizing==="auto");
 const size=parseFloat(style.fontSize);
 return (detail?/^[A-Za-z0-9 ]+(?:\n[A-Za-z0-9 ]+)*$/.test(text)&&text.length<=32:CLOCK_WORDS.includes(text))&&platform.includes("Mac")&&defaults&&size>0&&style.direction==="ltr"&&style.fontWeight===(detail?"700":"550")&&style.fontStyle==="normal"&&style.fontFamily.includes("system-ui")&&Math.abs(parseFloat(style.letterSpacing)+.035*size)<.006;
}
function clockCanvas(){return typeof document!=="undefined"?document.createElement("canvas"):new OffscreenCanvas(1,1);}
function configure(ctx,style){
 ctx.font=style.fontStyle+" "+style.fontWeight+" "+style.fontSize+" "+style.fontFamily;
 ctx.letterSpacing=style.letterSpacing;ctx.fontKerning=style.fontKerning||"auto";ctx.direction="ltr";ctx.textAlign="left";ctx.textBaseline="alphabetic";
}
function metrics(ctx,text,style,height,withGlyphs=true){
 configure(ctx,style);const m=ctx.measureText(text),base=(height-m.fontBoundingBoxAscent-m.fontBoundingBoxDescent)*.5+m.fontBoundingBoxAscent;
 return {width:m.width,base,glyphs:withGlyphs?[...text].map((ch,i)=>{
  const b=ctx.measureText(ch),x=ctx.measureText(text.slice(0,i+1)).width-b.width;
  return [x-b.actualBoundingBoxLeft,base-b.actualBoundingBoxAscent,x+b.actualBoundingBoxRight,base+b.actualBoundingBoxDescent];
 }):[]};
}
function sample(text,style,height,scale,withGlyphs=true){
 const canvas=clockCanvas(),ctx=canvas.getContext("2d",{willReadFrequently:true}),m=metrics(ctx,text,style,height,withGlyphs),pad=4;
 canvas.width=Math.ceil((m.width+pad*2)*scale);canvas.height=Math.ceil((height+pad*2)*scale);
 if(canvas.width*canvas.height>10000000)throw Error("Clock reference budget");
 try{
  configure(ctx,style);ctx.scale(scale,scale);ctx.fillStyle="#fff";ctx.fillText(text,pad,pad+m.base);
  const data=ctx.getImageData(0,0,canvas.width,canvas.height).data;
  return {...alphaContours(data,canvas.width,canvas.height,scale,.025,[pad,pad],4),metrics:m};
 }finally{canvas.width=canvas.height=0;}
}
export function groupClockContours(contours,bounds){
 const groups=bounds.map(()=>[]);
 for(const c of contours){
  const p=c.flat(),b=[Math.min(...p.map(q=>q[0])),Math.min(...p.map(q=>q[1])),Math.max(...p.map(q=>q[0])),Math.max(...p.map(q=>q[1]))];
  const matches=bounds.map((g,i)=>({g,i})).filter(({g})=>b[0]>=g[0]-1&&b[1]>=g[1]-1&&b[2]<=g[2]+1&&b[3]<=g[3]+1);
  if(matches.length!==1)throw Error("Unresolved clock glyph grouping");groups[matches[0].i].push(c);
 }
 if(groups.some(g=>!g.length))throw Error("Empty clock glyph");
 return groups;
}
function preparedGlyph(contours,reference){
 const model=prepareVectorPath(contours,{fillRule:"evenodd",tolerance:.003}),curves=model.curves;
 const items=Array.from({length:curves.length/12},(_,j)=>Array.from(curves.subarray(j*12,(j+1)*12)));
 if(items.some(c=>c[8]!==1))throw Error("Unsupported clock reference curve");
 const pts=items.flatMap(c=>[[c[0],c[1]],[c[6],c[7]]]);
 return {origin:model.origin,scale:model.scale,reference,items,lo:[Math.min(...pts.map(p=>p[0])),Math.min(...pts.map(p=>p[1]))],hi:[Math.max(...pts.map(p=>p[0])),Math.max(...pts.map(p=>p[1]))]};
}
const detailGlyphCache=new Map();
function detailMetrics(ctx,text,style,height){
 const lines=text.split("\n"),h=height/lines.length;
 return lines.flatMap((line,i)=>metrics(ctx,line,style,h).glyphs.flatMap((g,j)=>line[j]===" "?[]:[[g[0],g[1]+i*h,g[2],g[3]+i*h]]));
}
// Sample the entire shaped line, not separate glyphs, at its actual small
// optical size. The resulting contours already represent the filled union.
// Only the continuous controls survive; no optical raster is retained.
// Split only disjoint contour bounds, not characters. Counters and
// intersecting bounds stay together; no internal overlap edge is invented.
// This also keeps the original per-path 1024-segment budget and small grids.
export function clockUnionGroups(contours){
 const groups=[];
 for(const c of contours){
  const pts=c.flat(),box=[Math.min(...pts.map(p=>p[0])),Math.min(...pts.map(p=>p[1])),Math.max(...pts.map(p=>p[0])),Math.max(...pts.map(p=>p[1]))];
  const g={box,contours:[c]};
  // Transitive bounding-box components; recheck after each merge.
  for(let i=0;i<groups.length;){
   const q=groups[i],a=g.box,b=q.box;
   if(a[2]<b[0]||b[2]<a[0]||a[3]<b[1]||b[3]<a[1]){i++;continue;}
   g.box=[Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.max(a[2],b[2]),Math.max(a[3],b[3])];
   g.contours.push(...q.contours);groups.splice(i,1);i=0;
  }
  groups.push(g);
 }
 return groups.map(g=>g.contours);
}
function prepareCurrentClock(text,style,detail){
 const size=parseFloat(style.fontSize),height=size*1.12;
 const ref={fontFamily:style.fontFamily,fontStyle:style.fontStyle,fontWeight:style.fontWeight,fontKerning:style.fontKerning,fontSize:size+"px",letterSpacing:style.letterSpacing};
 let deviation=0,segments=0;
 const lines=detail?text.split("\n"):[text];
 const glyphs=lines.flatMap((line,lineIndex)=>{
  // Admit the same 10M-pixel temporary budget as the prior reference.
  // Adjust sampling only, never logical glyph size or optical coefficients.
  const ctx=clockCanvas().getContext("2d"),m=metrics(ctx,line,ref,height,false);
  const fineScale=Math.min(32,Math.floor(Math.sqrt(10000000/((m.width+9)*(height+9)))));
  if(fineScale<16)throw Error("Current clock contour budget");
  const coarse=sample(line,ref,height,fineScale/2,false),fine=sample(line,ref,height,fineScale,false);
  const delta=Math.max(contourDeviation(coarse.contours,fine.contours),contourDeviation(fine.contours,coarse.contours));
  if(coarse.contours.length!==fine.contours.length||delta>.18)throw Error("Current clock contour convergence failed "+JSON.stringify({size,delta,coarse:coarse.contours.length,fine:fine.contours.length}));
  deviation=Math.max(deviation,delta);segments+=fine.segments;
  return clockUnionGroups(fine.contours).map(contours=>({...preparedGlyph(contours,[0,0,fine.metrics.width,height]),baseline:fine.metrics.base,lineIndex}));
 });
 return {glyphs,deviation,segments,detail,currentSize:size};
}
export function prepareDetailClock(text,style,referenceSize=clockReferenceSize(style,text)){
 if(referenceSize!==HOME_CLOCK_REFERENCE_SIZE)return prepareCurrentClock(text,style,true);
 const size=HOME_CLOCK_REFERENCE_SIZE,ref={fontFamily:style.fontFamily,fontStyle:style.fontStyle,fontWeight:style.fontWeight,fontKerning:style.fontKerning,fontSize:size+"px",letterSpacing:(-.035*size)+"px"},height=size*1.12;
 let deviation=0,segments=0;
 const glyphs=[...text].filter(ch=>ch!==" "&&ch!=="\n").map(ch=>{
  const key=JSON.stringify([ref,ch]);let cached=detailGlyphCache.get(key);
  if(!cached){
   const coarse=sample(ch,ref,height,8),fine=sample(ch,ref,height,16);
   const delta=Math.max(contourDeviation(coarse.contours,fine.contours),contourDeviation(fine.contours,coarse.contours));
   if(coarse.contours.length!==fine.contours.length||delta>.18)throw Error("Detail clock reference convergence failed");
   cached={glyph:preparedGlyph(fine.contours,fine.metrics.glyphs[0]),deviation:delta,segments:fine.segments};
   detailGlyphCache.set(key,cached);
  }
  deviation=Math.max(deviation,cached.deviation);segments+=cached.segments;
  return {...cached.glyph};
 });
 return {glyphs,deviation,segments,detail:true};
}
export function prepareHomeClock(text,style,referenceSize=clockReferenceSize(style,text)){
 if(referenceSize!==HOME_CLOCK_REFERENCE_SIZE)return prepareCurrentClock(text,style,false);
 const size=HOME_CLOCK_REFERENCE_SIZE,ref={fontFamily:style.fontFamily,fontStyle:style.fontStyle,fontWeight:style.fontWeight,fontKerning:style.fontKerning,fontSize:size+"px",letterSpacing:(-.035*size)+"px"},height=size*1.12;
 const coarse=sample(text,ref,height,8),fine=sample(text,ref,height,16);
 const deviation=Math.max(contourDeviation(coarse.contours,fine.contours),contourDeviation(fine.contours,coarse.contours));
 if(coarse.contours.length!==fine.contours.length||deviation>.18)throw Error("Clock reference convergence failed");
 const bounds=fine.metrics.glyphs.filter((_,i)=>text[i]!==" ");
 const groups=groupClockContours(fine.contours,bounds);
 if(!CLOCK_WORDS.includes(text)||groups.length!==[...text].filter(ch=>ch!==" ").length)throw Error("Unexpected clock glyph count");
 const glyphs=groups.map((contours,i)=>{
  const model=prepareVectorPath(contours,{fillRule:"evenodd",tolerance:.003}),curves=model.curves;
  const items=Array.from({length:curves.length/12},(_,j)=>Array.from(curves.subarray(j*12,(j+1)*12)));
  if(items.some(c=>c[8]!==1))throw Error("Unsupported clock reference curve");
  const pts=items.flatMap(c=>[[c[0],c[1]],[c[6],c[7]]]);
  return {origin:model.origin,scale:model.scale,reference:bounds[i],items,lo:[Math.min(...pts.map(p=>p[0])),Math.min(...pts.map(p=>p[1]))],hi:[Math.max(...pts.map(p=>p[0])),Math.max(...pts.map(p=>p[1]))]};
 });
 return {glyphs,deviation,segments:fine.segments};
}
// Transform each prepared glyph independently to current font ink metrics.
// This preserves actual browser shaping/optical advances and the anisotropic
// distance in physical coordinates; never scales an optical texture.
export function clockGlyphTransform(g,target,dpr){
 const r=g.reference,sx=(target[2]-target[0])/(r[2]-r[0]),sy=(target[3]-target[1])/(r[3]-r[1]);
 if(![sx,sy,dpr].every(x=>Number.isFinite(x)&&x>0))throw RangeError("Invalid clock glyph transform");
 return [(target[0]+(g.origin[0]-r[0])*sx)*dpr,(target[1]+(g.origin[1]-r[1])*sy)*dpr,g.scale*sx*dpr,g.scale*sy*dpr];
}
// A geometric spatial index, NOT a sampled distance/normal field. A cell
// stores original segment identifiers. For every point in the cell the
// triangle inequality bounds distance by its center distance +/- radius.
// A candidate cannot be removed if it can be closest under any admitted
// affine scale ratio. Retain every possible ray crossing independently.
export function clockGridCandidates(g,n=HOME_CLOCK_GRID){
 const pad=HOME_CLOCK_GRID_PAD,lo=g.lo.map(x=>x-pad),hi=g.hi.map(x=>x+pad);
 const dx=(hi[0]-lo[0])/n,dy=(hi[1]-lo[1])/n,radius=Math.hypot(dx,dy)*.5+1e-6;
 // Hoist segment invariants and reuse the scratch distances for every cell.
 // Keep Math.hypot, the same candidate threshold and the original ordering.
 const segments=g.items.map(c=>{const u=c[6]-c[0],v=c[7]-c[1];return {x:c[0],y:c[1],u,v,q:u*u+v*v,minY:Math.min(c[1],c[7]),maxY:Math.max(c[1],c[7]),maxX:Math.max(c[0],c[6])};});
 const distances=new Float64Array(segments.length),cells=[];
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const lx=lo[0]+x*dx,ly=lo[1]+y*dy,hx=lx+dx,hy=ly+dy,cx=(lx+hx)*.5,cy=(ly+hy)*.5;
  let best=Infinity;
  for(let i=0;i<segments.length;i++){
   const {x,y,u,v,q}=segments[i],a=x-cx,b=y-cy,t=q?Math.max(0,Math.min(1,-(a*u+b*v)/q)):0;
   const d=Math.hypot(a+t*u,b+t*v);distances[i]=d;best=Math.min(best,d);
  }
  const upper=HOME_CLOCK_GRID_RATIO*(best+radius)+radius+1e-6,cell=[];
  for(let i=0;i<segments.length;i++){
   const c=segments[i];
   if(distances[i]<=upper||(c.minY<=hy+1e-6&&c.maxY>=ly-1e-6&&c.maxX>=lx-1e-6))cell.push(i);
  }
  cells.push(cell);
 }
 return cells;
}
export function homeClockPlacement(model,text,style,height,dpr){
 const canvas=clockCanvas(),ctx=canvas.getContext("2d");
 if(model.currentSize!==undefined){
  if(parseFloat(style.fontSize)!==model.currentSize)throw Error("Stale current-size clock geometry");
  const lines=model.detail?text.split("\n"):[text],h=height/dpr/lines.length;
  const baselines=lines.map(line=>metrics(ctx,line,style,h,false).base);
  return model.glyphs.flatMap(g=>{
   const y=baselines[g.lineIndex]-g.baseline+g.lineIndex*h;
   return [g.origin[0]*dpr,(g.origin[1]+y)*dpr,g.scale*dpr,g.scale*dpr,...g.lo,...g.hi,g.root,g.gridStart||0,g.gridSize||0,g.pointerStart||0];
  });
 }
 const targets=model.detail?detailMetrics(ctx,text,style,height/dpr):metrics(ctx,text,style,height/dpr).glyphs.filter((_,i)=>text[i]!==" ");
 return model.glyphs.flatMap((g,i)=>[...clockGlyphTransform(g,targets[i],dpr),...g.lo,...g.hi,g.root,g.gridStart||0,g.gridSize||0,g.pointerStart||0]);
}
// Direct final-sample evaluation of the persistent prepared paths. The
// control-hull hierarchy is the site acceleration of LP26's monotone path
// solver; the line specialization evaluates the transformed segment exactly.
// Unlike a scalar rescale, distances and normals respect both affine axes.
export const HOME_CLOCK_WGSL=`
fn homeClockBox2(lo:vec2<f32>,hi:vec2<f32>,p:vec2<f32>,scale:vec2<f32>)->f32{
 let d=max(max(lo-p,p-hi),vec2<f32>(0.0))*scale;return dot(d,d);
}
fn homeClockPath(p:vec2<f32>,scale:vec2<f32>,root:u32,limit:f32)->f32{
 var best=limit;var inside=false;var stack:array<u32,24>;stack[0]=root;var count=1u;
 loop{
  if(count==0u){break;}count--;let node=curves[stack[count]];
  let ray=p.y>=node.a.y&&p.y<node.b.y&&p.x<=node.b.x;
  let close=homeClockBox2(node.a,node.b,p,scale)<=best;
  if(!ray&&!close){continue;}
  if(node.degreeInfo.x == -2.0){
   for(var i=0u;i<u32(node.d.y);i++){
    let c=curves[u32(node.d.x)+i];
    if(ray&&crossing(c,p)){inside=!inside;}
    if(close){
     let a=(c.a-p)*scale;let b=(c.d-p)*scale;let d=b-a;
     let t=clamp(-dot(a,d)/max(dot(d,d),1e-20),0.0,1.0);let near=a+t*d;
     best=min(best,dot(near,near));
    }
   }
  }else{
   let l=u32(node.c.x);let r=u32(node.c.y);let a=curves[l];let b=curves[r];
   if(homeClockBox2(a.a,a.b,p,scale)<homeClockBox2(b.a,b.b,p,scale)){stack[count]=r;stack[count+1u]=l;}
   else{stack[count]=l;stack[count+1u]=r;}count+=2u;
  }
 }
 return select(sqrt(best),-sqrt(best),inside);
}
fn homeClockPointer(start:u32,i:u32)->u32{
 let r=curves[start+i/12u];let k=i%12u;
 if(k<2u){return u32(r.a[k]);}
 if(k<4u){return u32(r.b[k-2u]);}
 if(k<6u){return u32(r.c[k-4u]);}
 if(k<8u){return u32(r.d[k-6u]);}
 return u32(r.degreeInfo[k-8u]);
}
fn homeClockGlyph(g:Curve,p:vec2<f32>,limit:f32)->f32{
 let n=u32(g.degreeInfo.z);let lo=g.c-vec2<f32>(.125);let hi=g.d+vec2<f32>(.125);
 let ratio=max(g.b.x,g.b.y)/min(g.b.x,g.b.y);
 if(n==0u||ratio>1.25||any(p<lo)||any(p>=hi)){
  return homeClockPath(p,g.b,u32(g.degreeInfo.x),limit);
 }
 let cell=min(vec2<u32>((p-lo)/(hi-lo)*f32(n)),vec2<u32>(n-1u));
 let entry=curves[u32(g.degreeInfo.y)+cell.y*n+cell.x];
 let first=u32(entry.a.x);let count=u32(entry.a.y);let pointerStart=u32(g.degreeInfo.w);
 var best=limit;var inside=false;
 for(var i=0u;i<count;i++){
  let c=curves[homeClockPointer(pointerStart,first+i)];
  if(crossing(c,p)){inside=!inside;}
  let a=(c.a-p)*g.b;let b=(c.d-p)*g.b;let d=b-a;
  let t=clamp(-dot(a,d)/max(dot(d,d),1e-20),0.0,1.0);let near=a+t*d;
  best=min(best,dot(near,near));
 }
 return select(sqrt(best),-sqrt(best),inside);
}
fn homeClockDistance(title:GlassSilhouette,local:vec2<f32>)->f32{
 let h=curves[u32(title.coverageMeta.w)-1u];let start=u32(h.c.x);let count=u32(h.c.y);
 // Seed the search from the closest ink box, not the first letter.
 // Otherwise a pixel in the final letter solves every intervening path.
 var nearest=0u;var bound=1e30;
 for(var i=0u;i<count;i++){
  let g=curves[start+i];let q=homeClockBox2(g.c,g.d,(local-g.a)/g.b,g.b);
  if(q<bound){bound=q;nearest=i;}
 }
 let seed=curves[start+nearest];
 let first=homeClockGlyph(seed,(local-seed.a)/seed.b,1e30);
 var best=abs(first);var inside=first<0.0;
 for(var i=0u;i<count;i++){
  if(i==nearest){continue;}
  let g=curves[start+i];let p=(local-g.a)/g.b;
  if(homeClockBox2(g.c,g.d,p,g.b)>best*best){continue;}
  let d=homeClockGlyph(g,p,best*best);
  if(d<0.0){inside=!inside;}
  best=min(best,abs(d));
 }
 return select(best,-best,inside);
}
fn homeClockField(title:GlassSilhouette,local:vec2<f32>,d:f32)->vec3<f32>{
 let step=.5*title.params.x;
 let dx=vec2<f32>(step,0.0);let dy=vec2<f32>(0.0,step);
 let grad=vec2<f32>(homeClockDistance(title,local+dx)-homeClockDistance(title,local-dx),homeClockDistance(title,local+dy)-homeClockDistance(title,local-dy));
 return vec3<f32>(d,grad/max(2.0*step,length(grad)));
}
`;
