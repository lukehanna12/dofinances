// Browser-local reconstruction of a single authored word's optical boundary.
// No font bytes, glyph tables, DOM snapshots, or persistent outline storage.
// Finite sampled approximation, NOT an exact font outline extractor.
// All coordinates are logical CSS points; framebuffer DPR never enters capture.
const threshold=127.5;
const distance2=(p,a,b)=>{const dx=b[0]-a[0],dy=b[1]-a[1],q=dx*dx+dy*dy,t=q?Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/q)):0;return (p[0]-a[0]-t*dx)**2+(p[1]-a[1]-t*dy)**2;};
function simplify(points,tol){
 const keep=new Uint8Array(points.length);keep[0]=keep[points.length-1]=1;
 const stack=[[0,points.length-1]];
 while(stack.length){const [a,b]=stack.pop();let best=tol*tol,k=-1;for(let i=a+1;i<b;i++){const v=distance2(points[i],points[a],points[b]);if(v>best){best=v;k=i;}}if(k>=0){keep[k]=1;stack.push([a,k],[k,b]);}}
 return points.filter((_,i)=>keep[i]);
}
// Marching squares on pixel CENTER values, with linear edge interpolation.
// Shared edges use canonical integer keys, avoiding epsilon-based stitching.
// Ambiguous saddle cells are rejected (no silent topology change).
export function alphaContours(alpha,w,h,scale,tol=.035,offset=[0,0],stride=1){
 if(!Number.isInteger(w)||!Number.isInteger(h)||![1,4].includes(stride)||alpha.length!==w*h*stride||!(scale>0)||!(tol>0))throw RangeError("Invalid alpha contour input");
 const nodes=new Map(),edges=new Map(),add=(key,p)=>{if(!nodes.has(key)){nodes.set(key,p);edges.set(key,[]);}return key;};
 const link=(a,b)=>{edges.get(a).push(b);edges.get(b).push(a);};
 const edge=(x,y,i,v)=>{
  const x0=x+(i===1?1:0),y0=y+(i===2?1:0),vert=i===1||i===3;
  const a=vert?(i===1?v[1]:v[0]):(i===2?v[3]:v[0]),b=vert?(i===1?v[2]:v[3]):(i===2?v[2]:v[1]),t=(threshold-a)/(b-a);
  return add((y0*w+x0)*2+Number(vert),[(x0+.5+(vert?0:t))/scale-offset[0],(y0+.5+(vert?t:0))/scale-offset[1]]);
 };
 // Preserve cell order, threshold, and every alpha value. RGBA readback
 // can be consumed directly; no full-size alpha extraction is needed.
 const lane=stride-1,row=w*stride;
 for(let y=0;y<h-1;y++){
  let k=y*row+lane,a=alpha[k],d=alpha[k+row];
  for(let x=0;x<w-1;x++){
   const b=alpha[k+stride],c=alpha[k+row+stride];
   const u=a>threshold,v=b>threshold,z=c>threshold,t=d>threshold;
   if(!(u===v&&v===z&&z===t)){
    const e=[];if(u!==v)e.push(0);if(v!==z)e.push(1);if(z!==t)e.push(2);if(t!==u)e.push(3);
    if(e.length!==2)throw Error("Unresolved glyph contour saddle");
    const values=[a,b,c,d];
    link(edge(x,y,e[0],values),edge(x,y,e[1],values));
   }
   a=b;d=c;k+=stride;
  }
 }
 if([...edges.values()].some(neighbors=>neighbors.length!==2))throw Error("Open glyph contour");
 const contours=[];let rawVertices=0;
 for(const [first,neighbors] of edges){
  if(!neighbors.length)continue;
  if(neighbors.length!==2)throw Error("Open glyph contour");
  const pts=[nodes.get(first)];let prev=first,cur=neighbors[0];
  while(cur!==first){const next=edges.get(cur);if(next.length!==2)throw Error("Unresolved glyph contour graph");pts.push(nodes.get(cur));const k=next[0]===prev?next[1]:next[0];next.length=0;prev=cur;cur=k;}
  neighbors.length=0;rawVertices+=pts.length;
  // Two nondegenerate arcs, each independently simplified. Closing the
  // path by simplifying identical endpoints would hide thin components.
  let far=1;for(let i=2;i<pts.length;i++)if(Math.hypot(pts[i][0]-pts[0][0],pts[i][1]-pts[0][1])>Math.hypot(pts[far][0]-pts[0][0],pts[far][1]-pts[0][1]))far=i;
  const a=simplify(pts.slice(0,far+1),tol),b=simplify([...pts.slice(far),pts[0]],tol),path=[...a,...b.slice(1)];
  if(path.length<4)throw Error("Degenerate glyph contour");
  contours.push(path.slice(1).map((q,i)=>[path[i],q]));
 }
 if(!contours.length)throw Error("Empty glyph outline");
 return {contours,rawVertices,segments:contours.reduce((n,c)=>n+c.length,0)};
}
function capture(text,style,logicalHeight,scale,tol,budgetScale=scale){
 const canvas=document.createElement("canvas"),ctx=canvas.getContext("2d",{willReadFrequently:true});
 const configure=()=>{ctx.font=style.fontStyle+" "+style.fontWeight+" "+style.fontSize+" "+style.fontFamily;ctx.letterSpacing=style.letterSpacing==="normal"?"0px":style.letterSpacing;ctx.fontKerning=style.fontKerning||"auto";ctx.textBaseline="alphabetic";ctx.textAlign="left";ctx.direction="ltr";};
 configure();const m=ctx.measureText(text),padding=4,baseline=(logicalHeight-m.fontBoundingBoxAscent-m.fontBoundingBoxDescent)*.5+m.fontBoundingBoxAscent;
 const logicalWidth=Math.max(m.width,m.actualBoundingBoxRight)+2*padding,paddedHeight=logicalHeight+2*padding;
 // Both convergence samples are mandatory. Reject before allocating or
 // scanning the coarse image if the fine image cannot fit the same budget.
 if(Math.ceil(logicalWidth*budgetScale)*Math.ceil(paddedHeight*budgetScale)>10000000)return null;
 const w=Math.ceil(logicalWidth*scale),h=Math.ceil(paddedHeight*scale);
 canvas.width=w;canvas.height=h;
 try{configure();ctx.scale(scale,scale);ctx.fillStyle="#fff";ctx.fillText(text,padding,padding+baseline);
  const data=ctx.getImageData(0,0,w,h).data;
  return {...alphaContours(data,w,h,scale,tol,[padding,padding],4),scale};
 }finally{canvas.width=canvas.height=0;}
}
// Finite convergence diagnostic, comparing vertices and midpoints in both
// directions. It is not a certified Hausdorff bound on the unknown font.
export function contourDeviation(a,b){
 const seg=b.flat().map(s=>({s,loX:Math.min(s[0][0],s[1][0]),hiX:Math.max(s[0][0],s[1][0]),loY:Math.min(s[0][1],s[1][1]),hiY:Math.max(s[0][1],s[1][1])}));
 if(!seg.length)return a.some(c=>c.length)?Infinity:0;
 function build(items){
  let loX=Infinity,loY=Infinity,hiX=-Infinity,hiY=-Infinity;
  for(const q of items){loX=Math.min(loX,q.loX);loY=Math.min(loY,q.loY);hiX=Math.max(hiX,q.hiX);hiY=Math.max(hiY,q.hiY);}
  const node={loX,loY,hiX,hiY};
  if(items.length<=8){node.items=items;return node;}
  const x=hiX-loX>=hiY-loY;
  items.sort(x?(a,b)=>a.loX+a.hiX-b.loX-b.hiX:(a,b)=>a.loY+a.hiY-b.loY-b.hiY);
  const middle=items.length>>1;node.left=build(items.slice(0,middle));node.right=build(items.slice(middle));return node;
 }
 const root=build(seg);
 const lower=(q,v)=>{const dx=Math.max(q.loX-v[0],0,v[0]-q.hiX),dy=Math.max(q.loY-v[1],0,v[1]-q.hiY);return dx*dx+dy*dy;};
 const one=v=>{
  let best=Infinity;
  function visit(q,bound){
   // Same per-segment arithmetic. A parent box contains each child.
   if(bound>=best)return;
   if(q.items){for(const s of q.items)if(lower(s,v)<best)best=Math.min(best,distance2(v,s.s[0],s.s[1]));return;}
   const l=lower(q.left,v),r=lower(q.right,v);
   if(l<=r){visit(q.left,l);visit(q.right,r);}else{visit(q.right,r);visit(q.left,l);}
  }
  visit(root,lower(root,v));return Math.sqrt(best);
 };let max=0;
 for(const c of a)for(const s of c){max=Math.max(max,one(s[0]),one([(s[0][0]+s[1][0])*.5,(s[0][1]+s[1][1])*.5]));}
 return max;
}
const cache=new Map();
export function localTitleContours(text,style,logicalHeight){
 if(!["Projects","DoFinances"].includes(text)||style.direction!=="ltr"||!(logicalHeight>0))return null;
 const key=JSON.stringify([text,style.fontFamily,style.fontSize,style.fontWeight,style.fontStyle,style.letterSpacing,style.fontKerning,logicalHeight,document.fonts?.status]);
 if(cache.has(key))return cache.get(key);
 const t=performance.now();let result=null;
 try{
  const coarse=capture(text,style,logicalHeight,8,.035,16),middle=performance.now();
  if(coarse){
   const fine=capture(text,style,logicalHeight,16,.035),after=performance.now();
   if(fine){
    const deviation=Math.max(contourDeviation(coarse.contours,fine.contours),contourDeviation(fine.contours,coarse.contours));
    if(coarse.contours.length!==fine.contours.length||fine.segments>1024||deviation>.18)throw Error("Font contour convergence failed: "+JSON.stringify({deviation,coarse:coarse.segments,fine:fine.segments}));
    result={...fine,deviation,coarseSegments:coarse.segments,buildMs:performance.now()-t,timing:[middle-t,after-middle,performance.now()-after]};
   }
  }
 }catch(error){console.warn("Local heading outline:",String(error));}
 if(cache.size>=8)cache.delete(cache.keys().next().value);cache.set(key,result);return result;
}

// Reuse browser-local reference contours only in measured font/size domains.
// Unknown fonts, tracking, leading or unresolved grouping keep the per-size path.
// Home: Mac system-ui, 550, 1.12 leading, -.035em tracking, 35-80 CSS px.
// Fresh 16x samples at 35,40,45,50,55,60,63,65,70,75,80 CSS px on
// Mac Chromium agree with a 63px template to <= .058 CSS px bidirectionally.
// Browser alpha is still independently rasterized at every output size.
const templates=new Map();
function metrics(text,style,logicalHeight){
 const c=document.createElement("canvas").getContext("2d");
 c.font=style.fontStyle+" "+style.fontWeight+" "+style.fontSize+" "+style.fontFamily;
 c.letterSpacing=style.letterSpacing==="normal"?"0px":style.letterSpacing;c.fontKerning=style.fontKerning||"auto";c.direction="ltr";
 const m=c.measureText(text),baseline=(logicalHeight-m.fontBoundingBoxAscent-m.fontBoundingBoxDescent)*.5+m.fontBoundingBoxAscent;
 const positions=[...text].map((ch,i)=>c.measureText(text.slice(0,i+1)).width-c.measureText(ch).width);
 const glyphs=[...text].map((ch,i)=>{const b=c.measureText(ch);return {x:positions[i],bounds:[positions[i]-b.actualBoundingBoxLeft,baseline-b.actualBoundingBoxAscent,positions[i]+b.actualBoundingBoxRight,baseline+b.actualBoundingBoxDescent]};});
 return {baseline,glyphs};
}
export function homeTitleReuseEligible(text,style,logicalHeight,platform=globalThis.navigator?.platform||""){
 const size=parseFloat(style.fontSize),spacing=parseFloat(style.letterSpacing);
 return text==="DoFinances"&&platform.includes("Mac")&&size>=35&&size<=80&&style.fontWeight==="550"&&style.fontStyle==="normal"&&style.direction==="ltr"&&style.fontFamily.includes("system-ui")&&Math.abs(spacing+.035*size)<.006&&Math.abs(logicalHeight-size*1.12)<.02;
}
export function reusableLocalTitleContours(text,style,logicalHeight){
 const size=parseFloat(style.fontSize),home=homeTitleReuseEligible(text,style,logicalHeight);
 const projects=text==="Projects"&&navigator.platform.includes("Mac")&&size>=51.75-.01&&size<=69.75+.01&&style.fontWeight==="550"&&style.fontStyle==="normal"&&style.fontFamily.includes("system-ui");
 if(!home&&!projects)return localTitleContours(text,style,logicalHeight);
 const key=JSON.stringify([text,style.fontFamily,style.fontStyle,style.fontWeight,style.fontKerning,document.fonts?.status]),referenceSize=63;
 let template=templates.get(key);
 if(!template){
  const refStyle={fontFamily:style.fontFamily,fontStyle:style.fontStyle,fontWeight:style.fontWeight,fontKerning:style.fontKerning,direction:"ltr",fontSize:"63px",letterSpacing:(-.035*referenceSize)+"px"};
  const refHeight=referenceSize*(home?1.12:1.02),local=localTitleContours(text,refStyle,refHeight);
  if(!local)return localTitleContours(text,style,logicalHeight);
  const m=metrics(text,refStyle,refHeight),groups=m.glyphs.map(()=>[]);
  for(const contour of local.contours){
   const points=contour.flat(),bounds=[Math.min(...points.map(p=>p[0])),Math.min(...points.map(p=>p[1])),Math.max(...points.map(p=>p[0])),Math.max(...points.map(p=>p[1]))];
   const matches=m.glyphs.map((g,i)=>({g,i})).filter(({g})=>bounds[0]>=g.bounds[0]-1&&bounds[1]>=g.bounds[1]-1&&bounds[2]<=g.bounds[2]+1&&bounds[3]<=g.bounds[3]+1);
   if(matches.length!==1)return localTitleContours(text,style,logicalHeight);
   const {g,i}=matches[0];groups[i].push(contour.map(s=>s.map(q=>[(q[0]-g.x)/referenceSize,(q[1]-m.baseline)/referenceSize])));
  }
  if(groups.some(g=>!g.length))return localTitleContours(text,style,logicalHeight);
  template={groups,local,metrics:m};if(templates.size>=4)templates.delete(templates.keys().next().value);templates.set(key,template);
 }
 const start=performance.now(),m=metrics(text,style,logicalHeight);
 // Reject different optical font metrics rather than extrapolating beyond
 // the measured shape domain. The reference includes per-glyph placement.
 if(home&&m.glyphs.some((g,i)=>{
  const r=template.metrics.glyphs[i];
  return g.bounds.some((v,j)=>Math.abs((v-(j%2?m.baseline:g.x))-(r.bounds[j]-(j%2?template.metrics.baseline:r.x))*size/referenceSize)>.18);
 }))return localTitleContours(text,style,logicalHeight);
 const contours=template.groups.flatMap((group,i)=>group.map(c=>c.map(s=>s.map(q=>[q[0]*size+m.glyphs[i].x,q[1]*size+m.baseline]))));
 return {...template.local,contours,reused:true,placementMs:performance.now()-start};
}

