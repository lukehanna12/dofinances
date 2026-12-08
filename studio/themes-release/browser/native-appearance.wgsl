// Independent continuous f32 counterpart of retained QuartzCore AIR helpers.
// Explicit operands only; no inferred half packing, derivative or shader selection.
struct Query { lanes:array<vec4<f32>,10> }
struct Output { rgba:vec4<f32>, flags:vec4<f32> }
@group(0) @binding(0) var<storage,read> queries:array<Query>;
@group(0) @binding(1) var<storage,read_write> results:array<Output>;
const EPS:f32=1678.0/16777216.0;
fn sat(x:f32)->f32{return clamp(x,0.0,1.0);}
fn lane(q:Query,i:u32)->f32{return q.lanes[i/4u][i%4u];}
fn vibrant(q:Query)->Output{
 let sampled=q.lanes[1];let dest=q.lanes[2];let rgb=sampled.rgb/max(sampled.a,EPS);
 let v=vec4<f32>(rgb,sampled.a);var m=vec4<f32>(0.0);
 for(var i=0u;i<4u;i++){
  let k=12u+5u*i;
  m[i]=dot(vec4<f32>(lane(q,k),lane(q,k+1u),lane(q,k+2u),lane(q,k+3u)),v)+lane(q,k+4u);
 }
 let alpha=sat(m.a)*q.lanes[0].y;var color=m.rgb*alpha;
 let limit=q.lanes[0].z;
 if(limit>0.0){
  var straight=color/max(alpha,EPS);
  if(q.lanes[0].w>0.0){let peak=max(straight.r,max(straight.g,straight.b));if(peak>limit){straight*=limit/peak;}}
  else{straight=clamp(straight,vec3<f32>(-.75),vec3<f32>(limit));}
  color=straight*alpha;
 }
 return Output(vec4<f32>(color,alpha)+(1.0-alpha)*dest,vec4<f32>(0.0));
}
fn weight(d:f32,w:f32,n:vec2<f32>,width:f32,threshold:f32,dir:vec2<f32>,falloff:f32)->f32{
 if(d< -5.0){return 0.0;}
 let q=sat(d/width);let gate=mix(select(0.0,1.0,q<1.0),1.0-q,falloff);
 return sat(d/w+.5)*gate*sat((width-d)/w+.5)*sat((dot(dir,n)-threshold)/max(1.0-threshold,EPS));
}
fn highlight(q:Query)->Output{
 let f=q.lanes[1];let k=q.lanes[2];let t=q.lanes[3];let s=q.lanes[4];
 let len=length(f.yz);if(len==0.0){return Output(vec4<f32>(0.0),vec4<f32>(-1.0));}
 let d=-(f.x+s.w)/len;let n=f.yz/len;let w=max(q.lanes[0].y,.0001);
 let a=weight(d,w,n,k.x,k.y,vec2<f32>(k.w,t.x),s.z);
 let b=weight(d,w,n,t.y,t.z,s.xy,s.z);
 if(a+b<EPS){return Output(vec4<f32>(0.0),vec4<f32>(1.0,0.0,0.0,0.0));}
 let u=a/max(1.0+(1.0-a)*k.z,EPS);let v=b/max(1.0+(1.0-b)*t.w,EPS);
 return Output(u*q.lanes[5]+v*q.lanes[6],vec4<f32>(0.0));
}
@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) gid:vec3<u32>){
 if(gid.x>=arrayLength(&queries)){return;}
 let q=queries[gid.x];
 if(q.lanes[0].x==0.0){results[gid.x]=vibrant(q);}else{results[gid.x]=highlight(q);}
}

// Exact dyadic half helpers shared in arithmetic contract with the optical shader.
fn nrBits(x:f32)->u32{
 let raw=bitcast<u32>(x);let sign=(raw>>16u)&0x8000u;
 let ex=(raw>>23u)&255u;let e=i32(ex)-127;
 if(ex==255u){return sign|select(0x7c00u,0x7e00u,(raw&0x7fffffu)!=0u);}
 if(e>15){return sign|0x7c00u;}
 if(e< -25){return sign;}
 let subnormal=e< -14;let shift=select(13u,u32(-e-1),subnormal);
 let n=select(raw&0x7fffffu,(raw&0x7fffffu)|0x800000u,subnormal);
 let q=n>>shift;let rem=n&((1u<<shift)-1u);let halfway=1u<<(shift-1u);
 let rounded=q+select(0u,1u,rem>halfway||(rem==halfway&&(q&1u)==1u));
 return sign|(select(u32(e+15)<<10u,0u,subnormal)+rounded);
}
fn nrSig(w:u32)->u32{return (w&1023u)+select(0u,1024u,((w>>10u)&31u)!=0u);}
fn nrExpShift(w:u32)->u32{return max(1u,(w>>10u)&31u)-1u;}
fn nrShifted(m:u32,s:u32)->vec3<u32>{
 var r=vec3<u32>(0u);let k=s/32u;let b=s%32u;
 r[k]=m<<b;
 if(b>0u&&k<2u){r[k+1u]=m>>(32u-b);}
 return r;
}
fn nrAdd(a:vec3<u32>,b:vec3<u32>)->vec3<u32>{
 let lo=a.x+b.x;let carry=select(0u,1u,lo<a.x);
 let mid0=a.y+b.y;let mid=mid0+carry;
 let c=select(0u,1u,mid0<a.y||mid<mid0);
 return vec3<u32>(lo,mid,a.z+b.z+c);
}
fn nrLess(a:vec3<u32>,b:vec3<u32>)->bool{
 return a.z<b.z||(a.z==b.z&&(a.y<b.y||(a.y==b.y&&a.x<b.x)));
}
fn nrSub(a:vec3<u32>,b:vec3<u32>)->vec3<u32>{
 let lo=a.x-b.x;let carry=select(0u,1u,a.x<b.x);
 let mid=a.y-b.y-carry;let c=select(0u,1u,a.y<b.y||(a.y==b.y&&carry==1u));
 return vec3<u32>(lo,mid,a.z-b.z-c);
}
fn nrRight(a:vec3<u32>,s:u32)->u32{
 let k=s/32u;let b=s%32u;var r=a[k]>>b;
 if(b>0u&&k<2u){r|=a[k+1u]<<(32u-b);}
 return r;
}
fn nrSticky(a:vec3<u32>,s:u32)->bool{
 let k=s/32u;let b=s%32u;
 for(var i=0u;i<k;i++){if(a[i]!=0u){return true;}}
 return b>0u&&(a[k]&((1u<<b)-1u))!=0u;
}
fn nrNearest(a:vec3<u32>,s:u32)->u32{
 let q=nrRight(a,s);let guard=(nrRight(a,s-1u)&1u)!=0u;
 return q+select(0u,1u,guard&&(nrSticky(a,s-1u)||(q&1u)!=0u));
}
fn nrPack48(a:vec3<u32>,sign:u32)->u32{
 if(all(a==vec3<u32>(0u))){return 0u;}
 var leading=firstLeadingBit(a.x);
 if(a.z!=0u){leading=64u+firstLeadingBit(a.z);}
 else if(a.y!=0u){leading=32u+firstLeadingBit(a.y);}
 var e=i32(leading)-48;
 if(e< -14){return sign|nrNearest(a,24u);}
 if(e>15){return sign|0x7c00u;}
 var m=nrNearest(a,u32(e+38));
 if(m==2048u){e+=1;m=1024u;}
 if(e>15){return sign|0x7c00u;}
 return sign|(u32(e+15)<<10u)|(m-1024u);
}
fn nrFused(inv:u32,d:u32,s:u32)->u32{
 let a=nrShifted(nrSig(inv)*nrSig(d),nrExpShift(inv)+nrExpShift(d));
 let b=nrShifted(nrSig(s),nrExpShift(s)+24u);
 let sa=(inv^d)&0x8000u;let sb=s&0x8000u;
 if(sa==sb){if(all(a==vec3<u32>(0u))&&all(b==vec3<u32>(0u))){return sa;}return nrPack48(nrAdd(a,b),sa);}
 if(nrLess(a,b)){return nrPack48(nrSub(b,a),sb);}
 return nrPack48(nrSub(a,b),sa);
}
fn nrh(x:f32)->f32{return unpack2x16float(nrBits(x)).x;}
fn nrValue(w:u32)->f32{if((w&0x7fffu)==0u){return bitcast<f32>((w&0x8000u)<<16u);}return unpack2x16float(w).x;}
fn nrHalfMul(a:f32,b:f32)->f32{
 let aw=nrBits(a);let bw=nrBits(b);
 if((aw&0x7fffu)==0u||(bw&0x7fffu)==0u){return nrValue((aw^bw)&0x8000u);}
 return nrh(a*b);
}
fn nrHalfDiv(a:f32,b:f32)->f32{
 let aw=nrBits(a);let bw=nrBits(b);
 if((aw&0x7fffu)==0u){return nrValue((aw^bw)&0x8000u);}
 return nrh(a/b);
}
fn nrHalfFma(a:f32,b:f32,c:f32)->f32{return nrValue(nrFused(nrBits(a),nrBits(b),nrBits(c)));}

fn finiteVibrant(q:Query)->Output{
 let a=q.lanes[1];let dest=q.lanes[2];let v=vec4<f32>(nrHalfDiv(a.r,max(a.a,EPS)),nrHalfDiv(a.g,max(a.a,EPS)),nrHalfDiv(a.b,max(a.a,EPS)),a.a);
 var m=vec4<f32>(0.0);
 for(var i=0u;i<4u;i++){
  let k=12u+5u*i;
  var t=lane(q,k+4u);
  t=nrHalfFma(v.g,lane(q,k+1u),t);t=nrHalfFma(v.r,lane(q,k),t);
  t=nrHalfFma(v.b,lane(q,k+2u),t);m[i]=nrHalfFma(v.a,lane(q,k+3u),t);
 }
 let alpha=nrh(sat(m.a)*q.lanes[0].y);var rgb=vec3<f32>(nrHalfMul(m.r,alpha),nrHalfMul(m.g,alpha),nrHalfMul(m.b,alpha));
 let limit=q.lanes[0].z;
 if(limit>0.0){
  var straight=vec3<f32>(nrHalfDiv(rgb.r,max(alpha,EPS)),nrHalfDiv(rgb.g,max(alpha,EPS)),nrHalfDiv(rgb.b,max(alpha,EPS)));
  if(q.lanes[0].w>0.0){let peak=max(straight.r,max(straight.g,straight.b));if(peak>limit){let t=nrh(limit/peak);straight=vec3<f32>(nrHalfMul(straight.r,t),nrHalfMul(straight.g,t),nrHalfMul(straight.b,t));}}
  else{for(var i=0u;i<3u;i++){if(straight[i]<-.75){straight[i]=-.75;}else if(straight[i]>limit){straight[i]=limit;}}}
  rgb=vec3<f32>(nrHalfMul(straight.r,alpha),nrHalfMul(straight.g,alpha),nrHalfMul(straight.b,alpha));
 }
 var color=vec4<f32>(rgb,alpha);let t=nrh(1.0-alpha);
 for(var i=0u;i<4u;i++){color[i]=nrHalfFma(dest[i],t,color[i]);}
 color.a=sat(color.a);return Output(color,vec4<f32>(0.0));
}
// Correctly rounded division of finite normal f32 operands in the admitted
// highlight domain. Integer quotient avoids backend reciprocal approximation.
fn spatialDiv(a:f32,b:f32)->f32{
 let aw=bitcast<u32>(a);let bw=bitcast<u32>(b);
 let sign=(aw^bw)&0x80000000u;
 if(a==0.0){return bitcast<f32>(sign);}
 let ma=(aw&0x7fffffu)|0x800000u;let mb=(bw&0x7fffffu)|0x800000u;
 var e=i32((aw>>23u)&255u)-i32((bw>>23u)&255u);
 var rem=ma;
 if(ma<mb){rem=ma*2u;e-=1;}
 rem-=mb;var q=1u;
 for(var i=0u;i<23u;i++){rem*=2u;q*=2u;if(rem>=mb){rem-=mb;q+=1u;}}
 let twice=rem*2u;
 if(twice>mb||(twice==mb&&(q&1u)!=0u)){q+=1u;}
 if(q==0x1000000u){q>>=1u;e+=1;}
 return bitcast<f32>(sign|(u32(e+127)<<23u)|(q&0x7fffffu));
}
// Exact saturating f32 product plus 1/2, with one rounding. Only products
// in (-1/2,1/2) need integer accumulation; smaller than 2^-26 rounds to 1/2.
fn spatialRamp(a:f32,b:f32)->f32{
 let aw=bitcast<u32>(a);let bw=bitcast<u32>(b);
 if(a==0.0){return 0.5;}
 let ea=i32((aw>>23u)&255u)-127;let eb=i32((bw>>23u)&255u)-127;
 let es=ea+eb;
 if(es>=0){return select(1.0,0.0,a<0.0);}
 if(es< -27){return 0.5;}
 let ma=(aw&0x7fffffu)|0x800000u;let mb=(bw&0x7fffffu)|0x800000u;
 let al=ma&4095u;let ah=ma>>12u;let bl=mb&4095u;let bh=mb>>12u;
 let prod=nrAdd(nrAdd(nrShifted(al*bl,0u),nrShifted(al*bh+ah*bl,12u)),nrShifted(ah*bh,24u));
 let half=nrShifted(1u,u32(45-es));
 if(!nrLess(prod,half)){return select(1.0,0.0,a<0.0);}
 let v=select(nrAdd(half,prod),nrSub(half,prod),a<0.0);
 var lead=firstLeadingBit(v.x);
 if(v.z!=0u){lead=64u+firstLeadingBit(v.z);}else if(v.y!=0u){lead=32u+firstLeadingBit(v.y);}
 var e=i32(lead)+es-46;
 var m=0u;
 if(lead>23u){m=nrNearest(v,lead-23u);}else{m=v.x<<(23u-lead);}
 if(m==0x1000000u){m>>=1u;e+=1;}
 return bitcast<f32>((u32(e+127)<<23u)|(m&0x7fffffu));
}
fn spatialMul(a:f32,b:f32)->f32{
 let aw=bitcast<u32>(a);let bw=bitcast<u32>(b);
 if(a==0.0||b==0.0){return bitcast<f32>((aw^bw)&0x80000000u);}
 let ea=i32((aw>>23u)&255u)-127;let eb=i32((bw>>23u)&255u)-127;
 let ma=(aw&0x7fffffu)|0x800000u;let mb=(bw&0x7fffffu)|0x800000u;
 let al=ma&4095u;let ah=ma>>12u;let bl=mb&4095u;let bh=mb>>12u;
 let v=nrAdd(nrAdd(nrShifted(al*bl,0u),nrShifted(al*bh+ah*bl,12u)),nrShifted(ah*bh,24u));
 let lead=32u+firstLeadingBit(v.y);var e=i32(lead)+ea+eb-46;
 var m=nrNearest(v,lead-23u);
 if(m==0x1000000u){m>>=1u;e+=1;}
 if(e< -126){return a*b;}
 return bitcast<f32>(((aw^bw)&0x80000000u)|(u32(e+127)<<23u)|(m&0x7fffffu));
}
fn finiteWeight(d:f32,w:f32,n:vec2<f32>,width:f32,threshold:f32,dir:vec2<f32>,falloff:f32)->f32{
 if(d< -5.0){return 0.0;}
 let t=sat(spatialDiv(d,width));
 let gate=spatialMul(select(0.0,1.0,t<1.0),1.0-falloff)+spatialMul(1.0-t,falloff);
 let recip=spatialDiv(1.0,w);let lo=spatialRamp(d,recip);let hi=spatialRamp(width-d,recip);
 let dot=nrHalfFma(dir.y,n.y,nrh(dir.x*n.x));
 return nrh(spatialMul(spatialMul(spatialMul(lo,gate),hi),sat(spatialDiv(dot-threshold,max(nrh(1.0-threshold),EPS)))));
}
fn finiteHighlight(q:Query)->Output{
 let f=q.lanes[1];let k=q.lanes[2];let t=q.lanes[3];let s=q.lanes[4];
 let dot=nrh(nrh(f.y*f.y)+nrh(f.z*f.z));
 if(dot<=0.0){return Output(vec4<f32>(0.0),vec4<f32>(-1.0));}
 let inv=nrh(spatialDiv(1.0,sqrt(dot)));let d=-nrh(f.x+s.w)*inv;let n=vec2<f32>(nrh(f.y*inv),nrh(f.z*inv));let w=max(q.lanes[0].y,.0001);
 let a=finiteWeight(d,w,n,k.x,k.y,vec2<f32>(k.w,t.x),s.z);
 let b=finiteWeight(d,w,n,t.y,t.z,s.xy,s.z);
 if(nrh(a+b)<EPS){return Output(vec4<f32>(0.0),vec4<f32>(1.0,0.0,0.0,0.0));}
 let u=nrh(spatialDiv(a,max(nrh(1.0+(1.0-a)*k.z),EPS)));let v=nrh(spatialDiv(b,max(nrh(1.0+(1.0-b)*t.w),EPS)));
 var out=vec4<f32>(0.0);for(var i=0u;i<4u;i++){out[i]=nrHalfFma(v,q.lanes[6][i],nrh(u*q.lanes[5][i]));}
 return Output(out,vec4<f32>(0.0));
}
@compute @workgroup_size(64)
fn finite_vibrancy(@builtin(global_invocation_id) gid:vec3<u32>){if(gid.x<arrayLength(&queries)){results[gid.x]=finiteVibrant(queries[gid.x]);}}
@compute @workgroup_size(64)
fn finite_key_fill(@builtin(global_invocation_id) gid:vec3<u32>){if(gid.x<arrayLength(&queries)){results[gid.x]=finiteHighlight(queries[gid.x]);}}
