// Homepage-only clock glass adapter. Geometry uses the pinned Liquid
// Plexiglass 26 vector preparation, not a pixel-sized optical field.
// Font outlines are browser-local approximations; no font or glyph asset is
// exported. Native browser coverage remains independent of the optical field.
import {prepareVectorPath} from "./dashboard-clock-vector-reference.js";
import {alphaContours,contourDeviation} from "./dashboard-glass-local-title.js";
export const HOME_CLOCK_REFERENCE_SIZE=63;
export const HOME_CLOCK_MAX_GLYPHS=10;
export function homeClockSupported(text,style,platform=globalThis.navigator?.platform||""){
 return text==="DoFinances"&&platform.includes("Mac")&&style.direction==="ltr"&&style.fontWeight==="550"&&style.fontStyle==="normal"&&style.fontFamily.includes("system-ui")&&Math.abs(parseFloat(style.letterSpacing)+.035*parseFloat(style.fontSize))<.006;
}
function configure(ctx,style){
 ctx.font=style.fontStyle+" "+style.fontWeight+" "+style.fontSize+" "+style.fontFamily;
 ctx.letterSpacing=style.letterSpacing;ctx.fontKerning=style.fontKerning||"auto";ctx.direction="ltr";ctx.textAlign="left";ctx.textBaseline="alphabetic";
}
function metrics(ctx,text,style,height){
 configure(ctx,style);const m=ctx.measureText(text),base=(height-m.fontBoundingBoxAscent-m.fontBoundingBoxDescent)*.5+m.fontBoundingBoxAscent;
 return {width:m.width,base,glyphs:[...text].map((ch,i)=>{
  const b=ctx.measureText(ch),x=ctx.measureText(text.slice(0,i+1)).width-b.width;
  return [x-b.actualBoundingBoxLeft,base-b.actualBoundingBoxAscent,x+b.actualBoundingBoxRight,base+b.actualBoundingBoxDescent];
 })};
}
function sample(text,style,height,scale){
 const canvas=document.createElement("canvas"),ctx=canvas.getContext("2d",{willReadFrequently:true}),m=metrics(ctx,text,style,height),pad=4;
 canvas.width=Math.ceil((m.width+pad*2)*scale);canvas.height=Math.ceil((height+pad*2)*scale);
 if(canvas.width*canvas.height>10000000)throw Error("Clock reference budget");
 try{
  configure(ctx,style);ctx.scale(scale,scale);ctx.fillStyle="#fff";ctx.fillText(text,pad,pad+m.base);
  const data=ctx.getImageData(0,0,canvas.width,canvas.height).data,alpha=new Uint8Array(canvas.width*canvas.height);
  for(let i=0;i<alpha.length;i++)alpha[i]=data[i*4+3];
  return {...alphaContours(alpha,canvas.width,canvas.height,scale,.025,[pad,pad]),metrics:m};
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
export function prepareHomeClock(text,style){
 const size=HOME_CLOCK_REFERENCE_SIZE,ref={fontFamily:style.fontFamily,fontStyle:style.fontStyle,fontWeight:style.fontWeight,fontKerning:style.fontKerning,fontSize:size+"px",letterSpacing:(-.035*size)+"px"},height=size*1.12;
 const coarse=sample(text,ref,height,8),fine=sample(text,ref,height,16);
 const deviation=Math.max(contourDeviation(coarse.contours,fine.contours),contourDeviation(fine.contours,coarse.contours));
 if(coarse.contours.length!==fine.contours.length||deviation>.18)throw Error("Clock reference convergence failed");
 const groups=groupClockContours(fine.contours,fine.metrics.glyphs);
 const glyphs=groups.map((contours,i)=>{
  const model=prepareVectorPath(contours,{fillRule:"evenodd",tolerance:.003}),curves=model.curves;
  const items=Array.from({length:curves.length/12},(_,j)=>Array.from(curves.subarray(j*12,(j+1)*12)));
  if(items.some(c=>c[8]!==1))throw Error("Unsupported clock reference curve");
  const pts=items.flatMap(c=>[[c[0],c[1]],[c[6],c[7]]]);
  return {origin:model.origin,scale:model.scale,reference:fine.metrics.glyphs[i],items,lo:[Math.min(...pts.map(p=>p[0])),Math.min(...pts.map(p=>p[1]))],hi:[Math.max(...pts.map(p=>p[0])),Math.max(...pts.map(p=>p[1]))]};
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
export function homeClockPlacement(model,text,style,height,dpr){
 const canvas=document.createElement("canvas"),ctx=canvas.getContext("2d"),m=metrics(ctx,text,style,height/dpr);
 return model.glyphs.flatMap((g,i)=>[...clockGlyphTransform(g,m.glyphs[i],dpr),...g.lo,...g.hi,g.root,0,0,0]);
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
 let first=homeClockPath((local-seed.a)/seed.b,seed.b,u32(seed.degreeInfo.x),1e30);
 var best=abs(first);var inside=first<0.0;
 for(var i=0u;i<count;i++){
  if(i==nearest){continue;}
  let g=curves[start+i];let p=(local-g.a)/g.b;
  if(homeClockBox2(g.c,g.d,p,g.b)>best*best){continue;}
  let d=homeClockPath(p,g.b,u32(g.degreeInfo.x),best*best);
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
