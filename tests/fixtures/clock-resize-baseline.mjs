// Frozen pre-optimization algorithms from 399ea04, test-only.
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
export function originalAlphaContours(alpha,w,h,scale,tol=.035,offset=[0,0]){
 if(!Number.isInteger(w)||!Number.isInteger(h)||alpha.length!==w*h||!(scale>0)||!(tol>0))throw RangeError("Invalid alpha contour input");
 const nodes=new Map(),edges=new Map(),add=(key,p)=>{if(!nodes.has(key)){nodes.set(key,p);edges.set(key,[]);}return key;};
 const link=(a,b)=>{edges.get(a).push(b);edges.get(b).push(a);};
 const edge=(x,y,i,v)=>{
  const x0=x+(i===1?1:0),y0=y+(i===2?1:0),vert=i===1||i===3;
  const a=vert?(i===1?v[1]:v[0]):(i===2?v[3]:v[0]),b=vert?(i===1?v[2]:v[3]):(i===2?v[2]:v[1]),t=(threshold-a)/(b-a);
  return add((vert?"v":"h")+":"+x0+":"+y0,[(x0+.5+(vert?0:t))/scale-offset[0],(y0+.5+(vert?t:0))/scale-offset[1]]);
 };
 for(let y=0;y<h-1;y++)for(let x=0;x<w-1;x++){
  const k=y*w+x,a=alpha[k],b=alpha[k+1],c=alpha[k+w+1],d=alpha[k+w];
  const u=a>threshold,v=b>threshold,z=c>threshold,t=d>threshold;
  if(u===v&&v===z&&z===t)continue;
  const e=[];if(u!==v)e.push(0);if(v!==z)e.push(1);if(z!==t)e.push(2);if(t!==u)e.push(3);
  if(e.length!==2)throw Error("Unresolved glyph contour saddle");
  link(edge(x,y,e[0],[a,b,c,d]),edge(x,y,e[1],[a,b,c,d]));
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

export function originalContourDeviation(a,b){
 const seg=b.flat().map(s=>({s,loX:Math.min(s[0][0],s[1][0]),hiX:Math.max(s[0][0],s[1][0]),loY:Math.min(s[0][1],s[1][1]),hiY:Math.max(s[0][1],s[1][1])}));
 const one=v=>{let best=Infinity;for(const q of seg){const dx=Math.max(q.loX-v[0],0,v[0]-q.hiX),dy=Math.max(q.loY-v[1],0,v[1]-q.hiY);if(dx*dx+dy*dy<best)best=Math.min(best,distance2(v,q.s[0],q.s[1]));}return Math.sqrt(best);};let max=0;
 for(const c of a)for(const s of c){max=Math.max(max,one(s[0]),one([(s[0][0]+s[1][0])*.5,(s[0][1]+s[1][1])*.5]));}
 return max;
}
const HOME_CLOCK_GRID=16,HOME_CLOCK_GRID_PAD=.125,HOME_CLOCK_GRID_RATIO=1.25;
export function originalGridCandidates(g,n=HOME_CLOCK_GRID){
 const pad=HOME_CLOCK_GRID_PAD,lo=g.lo.map(x=>x-pad),hi=g.hi.map(x=>x+pad);
 const dx=(hi[0]-lo[0])/n,dy=(hi[1]-lo[1])/n,radius=Math.hypot(dx,dy)*.5+1e-6;
 const distance=(c,x,y)=>{
  const a=c[0]-x,b=c[1]-y,u=c[6]-c[0],v=c[7]-c[1],q=u*u+v*v;
  const t=q?Math.max(0,Math.min(1,-(a*u+b*v)/q)):0;
  return Math.hypot(a+t*u,b+t*v);
 };
 const cells=[];
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const lx=lo[0]+x*dx,ly=lo[1]+y*dy,hx=lx+dx,hy=ly+dy;
  const distances=g.items.map(c=>distance(c,(lx+hx)*.5,(ly+hy)*.5));
  const upper=HOME_CLOCK_GRID_RATIO*(Math.min(...distances)+radius)+radius+1e-6;
  cells.push(g.items.flatMap((c,i)=>distances[i]<=upper||
   (Math.min(c[1],c[7])<=hy+1e-6&&Math.max(c[1],c[7])>=ly-1e-6&&Math.max(c[0],c[6])>=lx-1e-6)?[i]:[]));
 }
 return cells;
}
