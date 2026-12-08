// Explicit retained C-stage successor arithmetic. No native raster or display claim.
// Signed products and sums use three u32 limbs on the exact 2^-48 grid.
// First successor's half product is exactly representable in f32; final sum rounds to f32.
struct Query { a:vec4<u32>, b:vec4<u32>, c:vec4<u32>, d:vec4<u32> }
struct Output { color0:vec4<u32>, color1:vec4<u32> }
@group(0) @binding(0) var<storage,read> rows:array<Query>;
@group(0) @binding(1) var<storage,read_write> outputs:array<Output>;
fn value(w:u32)->f32{return unpack2x16float(w).x;}
fn bits(x:f32)->u32{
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
fn sig(w:u32)->u32{return (w&1023u)+select(0u,1024u,((w>>10u)&31u)!=0u);}
fn expShift(w:u32)->u32{return max(1u,(w>>10u)&31u)-1u;}
fn shifted(m:u32,s:u32)->vec3<u32>{
 var r=vec3<u32>(0u);let k=s/32u;let b=s%32u;
 r[k]=m<<b;
 if(b>0u&&k<2u){r[k+1u]=m>>(32u-b);}
 return r;
}
fn add(a:vec3<u32>,b:vec3<u32>)->vec3<u32>{
 let lo=a.x+b.x;let carry=select(0u,1u,lo<a.x);
 let mid0=a.y+b.y;let mid=mid0+carry;
 let c=select(0u,1u,mid0<a.y||mid<mid0);
 return vec3<u32>(lo,mid,a.z+b.z+c);
}
fn less(a:vec3<u32>,b:vec3<u32>)->bool{
 return a.z<b.z||(a.z==b.z&&(a.y<b.y||(a.y==b.y&&a.x<b.x)));
}
fn sub(a:vec3<u32>,b:vec3<u32>)->vec3<u32>{
 let lo=a.x-b.x;let carry=select(0u,1u,a.x<b.x);
 let mid=a.y-b.y-carry;let c=select(0u,1u,a.y<b.y||(a.y==b.y&&carry==1u));
 return vec3<u32>(lo,mid,a.z-b.z-c);
}
fn right(a:vec3<u32>,s:u32)->u32{
 let k=s/32u;let b=s%32u;var r=a[k]>>b;
 if(b>0u&&k<2u){r|=a[k+1u]<<(32u-b);}
 return r;
}
fn sticky(a:vec3<u32>,s:u32)->bool{
 let k=s/32u;let b=s%32u;
 for(var i=0u;i<k;i++){if(a[i]!=0u){return true;}}
 return b>0u&&(a[k]&((1u<<b)-1u))!=0u;
}
fn nearest(a:vec3<u32>,s:u32)->u32{
 let q=right(a,s);let guard=(right(a,s-1u)&1u)!=0u;
 return q+select(0u,1u,guard&&(sticky(a,s-1u)||(q&1u)!=0u));
}
fn pack48(a:vec3<u32>,sign:u32)->u32{
 if(all(a==vec3<u32>(0u))){return 0u;}
 var leading=firstLeadingBit(a.x);
 if(a.z!=0u){leading=64u+firstLeadingBit(a.z);}
 else if(a.y!=0u){leading=32u+firstLeadingBit(a.y);}
 var e=i32(leading)-48;
 if(e< -14){return sign|nearest(a,24u);}
 if(e>15){return sign|0x7c00u;}
 var m=nearest(a,u32(e+38));
 if(m==2048u){e+=1;m=1024u;}
 if(e>15){return sign|0x7c00u;}
 return sign|(u32(e+15)<<10u)|(m-1024u);
}
fn fused(inv:u32,d:u32,s:u32)->u32{
 let a=shifted(sig(inv)*sig(d),expShift(inv)+expShift(d));
 let b=shifted(sig(s),expShift(s)+24u);
 let sa=(inv^d)&0x8000u;let sb=s&0x8000u;
 if(sa==sb){return pack48(add(a,b),sa);}
 if(less(a,b)){return pack48(sub(b,a),sb);}
 return pack48(sub(a,b),sa);
}
// Inactive opaque tint center: derive the neutral matrix from scheme,
// not a host-supplied arbitrary matrix. Exact dyadic half FMA.
fn tintFused(a:u32,b:u32,c:u32)->u32{
 // Exact-zero RNE FMA preserves negative zero only when both summands are negative zero.
 if(((a&0x7fffu)==0u||(b&0x7fffu)==0u)&&(c&0x7fffu)==0u){
  return ((a^b)&c)&0x8000u;
 }
 return fused(a,b,c);
}
// Encoded byte code transport: exact half values round to UNORM8
// nearest-even, and the normalized byte is sampled as a half word.
fn byteCode(w:u32)->u32{
 let x=clamp(value(w),0.0,1.0)*255.0;let n=u32(floor(x));let f=x-f32(n);
 return min(255u,n+select(0u,1u,f>0.5||(f==0.5&&(n&1u)!=0u)));
}
fn byteHalf(b:u32)->u32{return bits(f32(b)/255.0);}
fn inactiveTint(q:Query)->Output{
 let byte=q.a.x==4u||q.a.x==5u;
 var d=q.b;let a=q.a.z;let dark=q.a.y!=0u;
 if((a&0x7fffu)==0u){return Output(d,vec4<u32>(0u));}
 let mr=array<u32,9>(0x3f438716u,0x3e5ba804u,0x3cb1dd2eu,0x3d82a470u,0x3f6a2071u,0x3cb16024u,0x3d828c18u,0x3e5bbf20u,0x3f38beb6u);
 var inv=bits(1.0-value(a));
 var out=d;
 if(byte){
  for(var i=0u;i<4u;i++){d[i]=byteHalf(d[i]);}
  inv=bits(1.0-value(byteHalf(byteCode(a))));
 }
 for(var i=0u;i<3u;i++){
  let bias=select(0xbdccccd0u,select(0x3dccccc8u,0x3dccccd0u,i==0u),dark);
  var v=bits(bitcast<f32>(bias));
  v=tintFused(bits(bitcast<f32>(mr[i*3u+1u])),d.y,v);
  v=tintFused(bits(bitcast<f32>(mr[i*3u])),d.x,v);
  v=tintFused(bits(bitcast<f32>(mr[i*3u+2u])),d.z,v);
  let srcBits=bits(value(v)*value(a));
  var src=select(srcBits,(v^a)&0x8000u,(srcBits&0x7fffu)==0u);
  if(byte){src=byteHalf(byteCode(src));}
  out[i]=tintFused(inv,d[i],src);
  if(byte){out[i]=byteCode(out[i]);}
 }
 return Output(out,vec4<u32>(0u));
}
fn uniformDiamond(w:u32)->u32{
 let x=value(w);
 let g=bits(value(bits(value(bits(x+x))+x))+x);
 var v=bits(x*0.10546875);
 v=tintFused(g,bits(0.07708740234375),v);
 v=tintFused(g,bits(0.0902099609375),v);
 return tintFused(g,bits(0.05633544921875),v);
}
// Independent sparse native affine constructor with resolved animation operands.
// Explicit f32 FMA order; no assertion of automatic timeline/clock generation.
fn resolvedFaceRows(q:Query)->array<u32,12>{
 let white=bitcast<f32>(q.c.x);let black=bitcast<f32>(q.c.y);let sat=bitcast<f32>(q.c.z);
 let fill=vec4<f32>(bitcast<f32>(q.c.w),bitcast<f32>(q.d.x),bitcast<f32>(q.d.y),bitcast<f32>(q.d.z));
 let t=white-black;let z=0.5-0.5*sat;let hh=fma(sat,0.5,z);
 let a=fma(t,bitcast<f32>(0x3e59b3d0u),0.0);let b=fma(t,bitcast<f32>(0x3f371759u),0.0);let c=fma(t,bitcast<f32>(0x3d93dd98u),0.0);
 let u=fma(sat,bitcast<f32>(0xbdeab368u),0.0);let v=fma(sat,bitcast<f32>(0xbec55326u),0.0);let w=fma(sat,0.5,0.0);
 let x=w;let y=fma(sat,bitcast<f32>(0xbee88ce7u),0.0);let zz=fma(sat,bitcast<f32>(0xbd3b98c8u),0.0);
 let rr=bitcast<f32>(0x3fc9930cu);let gb=bitcast<f32>(0xbe3fd1ddu);let gr=bitcast<f32>(0xbeefadf3u);let bb=bitcast<f32>(0x3fed844du);
 var m=array<f32,12>(
  fma(1.0,a,fma(rr,x,0.0)),fma(1.0,b,fma(rr,y,0.0)),fma(1.0,c,fma(rr,zz,0.0)),fma(1.0,black,fma(rr,hh,bitcast<f32>(0xbf49930cu))),
  fma(1.0,a,fma(gb,u,fma(gr,x,0.0))),fma(1.0,b,fma(gb,v,fma(gr,y,0.0))),fma(1.0,c,fma(gb,w,fma(gr,zz,0.0))),fma(1.0,black,fma(gb,hh,fma(gr,hh,bitcast<f32>(0x3ea7cb71u)))),
  fma(1.0,a,fma(bb,u,0.0)),fma(1.0,b,fma(bb,v,0.0)),fma(1.0,c,fma(bb,w,0.0)),fma(bb,hh,fma(1.0,black,bitcast<f32>(0xbf6d844du))));
 var out:array<u32,12>;let scale=1.0-fill.a;
 for(var i=0u;i<12u;i++){
  let scaled=m[i]*scale;
  // Force the multiply to round before the fill addition.
  var val=bitcast<f32>(bitcast<u32>(scaled));
  if(i%4u==3u){val=val+fill[i/4u];}
  out[i]=bits(val);
 }
 return out;
}
// Static qualified face rows, independently selected in the shader.
fn inactiveUniformTint(q:Query)->Output{
 var r=array<u32,12>(0x3898u,0xb417u,0xa698u,0x3966u,0xacddu,0x364fu,0xa69du,0x3966u,0xacdeu,0xb417u,0x38feu,0x3966u);
 if(q.a.y==1u){r=array<u32,12>(0x3889u,0xb477u,0xa732u,0x3029u,0xad4eu,0x35f0u,0xa736u,0x3029u,0xad4fu,0xb476u,0x38fau,0x3029u);}
 if(q.a.w==1u){
  r=array<u32,12>(0x3ad1u,0xb127u,0xa424u,0x347bu,0xaa1fu,0x39eau,0xa42au,0x347bu,0xaa21u,0xb126u,0x3b12u,0x347bu);
  if(q.a.y==1u){r=array<u32,12>(0x3b32u,0xb170u,0xa45fu,0x2e3du,0xaa76u,0x3a3eu,0xa465u,0x2e3du,0xaa78u,0xb16fu,0x3b76u,0x2e3du);}
 }
 if(q.a.x==6u){r=resolvedFaceRows(q);}
 let byte=q.a.x==5u;
 var source=q.b;
 for(var j=0u;j<3u;j++){
  if(byte){source[j]=byteHalf(source[j]);}else{if(q.a.w==0u&&source[j]<0x068eu){source[j]=0u;}source[j]=uniformDiamond(source[j]);if(q.a.w==1u&&source[j]<0x068eu){source[j]=0u;}}
 }
 var face=vec4<u32>(select(0x3c00u,255u,byte));
 for(var i=0u;i<3u;i++){
  var v=0u;
  for(var j=0u;j<3u;j++){v=tintFused(r[i*4u+j],source[j],v);}
  face[i]=bits(clamp(value(bits(value(v)+value(r[i*4u+3u]))),-0.75,1.0));
  if(byte){face[i]=byteCode(face[i]);}
 }
 return inactiveTint(Query(q.a,face,q.c,q.d));
}
fn evaluate(q:Query)->Output{
 let mode=q.a.x;
 if(mode==2u||mode==4u){return inactiveTint(q);}
 if(mode==3u||mode==5u||mode==6u){return inactiveUniformTint(q);}
 let s=vec4<u32>(q.a.yzw,q.b.x);let d=vec4<u32>(q.b.yzw,q.c.x);
 let other=vec4<u32>(q.c.yzw,q.d.x);
 var out=d;
 if(mode==7u||mode==8u){
  if(q.d.z==0u){return Output(d,other);}
  if(mode==8u){
   for(var i=0u;i<4u;i++){
    let w=bits(value(d[i])*value(s.a));
    out[i]=select(w,(d[i]^s.a)&0x8000u,(w&0x7fffu)==0u);
   }
  }else{
   let inv=value(bits(1.0-value(s.a)));
   for(var i=0u;i<4u;i++){
    var v=fma(value(d[i]),inv,value(s[i]));
    if(i==3u){v=clamp(v,0.0,1.0);}
    out[i]=bits(v);
   }
  }
  return Output(out,other);
 }
 if(mode==0u){
  let inv=value(bits(1.0-value(s.a)));
  for(var i=0u;i<4u;i++){
   var v=fma(value(d[i]),inv,value(s[i]));
   if(i==3u){v=clamp(v,0.0,1.0);}
   out[i]=bits(v);
  }
  return Output(out,vec4<u32>(0u));
 }
 if(q.d.z==0u){return Output(d,other);}
 let mask=value(q.d.y);var src=vec4<u32>(0u);
 for(var i=0u;i<4u;i++){src[i]=bits(mask*value(s[i]));}
 let inv=bits(1.0-value(src.a));
 for(var i=0u;i<4u;i++){out[i]=fused(inv,d[i],src[i]);}
 if((out.a&0x8000u)!=0u){out.a=0u;}else if(out.a>0x3c00u){out.a=0x3c00u;}
 return Output(out,other);
}
@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) gid:vec3<u32>){
 if(gid.x<arrayLength(&rows)){outputs[gid.x]=evaluate(rows[gid.x]);}
}

// Independent raw LPH ABI packing. One invocation per declared field or
// padding tail. Field offsets/widths and route record flags are derived here,
// never provided by the host. All 32-bit and 16-bit words remain uninterpreted.
fn bindingField(q:Query)->Output{
 let layoutId=q.a.x;let field=q.a.y;let bleed=q.a.z;
 let sdf=layoutId==1u||layoutId==2u||layoutId==4u;
 let fg=layoutId>=3u;
 let base=select(0u,48u,sdf);
 let prefix=select(0u,3u,sdf);
 let sizes=array<u32,5>(224u,264u,272u,80u,128u);
 let size=sizes[layoutId];
 let total=prefix+select(51u,15u,fg);
 var off=0u;var width=0u;var lanes=0u;
 if(field==total){
  off=base+select(210u,72u,fg);width=1u;lanes=size-off;
 }else if(field<prefix){off=16u*field;width=4u;lanes=4u;}
 else{
  let k=field-prefix;
  if(fg){
   off=base+select(12u+k*4u,0u,k==0u);width=4u;lanes=select(1u,4u,k==0u);
  }else if(k<16u){
   // Float32 prefix, with float4 and float2 exceptions.
   off=base+select(12u+4u*k,0u,k==0u);
   if(k>=14u){off+=4u;}
   width=4u;lanes=select(select(1u,2u,k==13u),4u,k==0u);
  }else if(k<25u){
   off=base+80u+(k-16u)*8u;width=2u;lanes=4u;
  }else if(k<27u){off=base+152u+(k-25u)*4u;width=4u;lanes=1u;}
  else{
   off=base+160u+(k-27u)*2u;
   if(k>39u){off+=2u;}
   width=2u;lanes=select(1u,2u,k==39u);
  }
 }
 var payload=vec4<u32>(0u);
 if(width==4u){for(var i=0u;i<lanes;i++){payload[i]=q.b[i];}}
 else if(width==2u){
  for(var i=0u;i<lanes;i++){payload[i/2u]|=(q.b[i]&65535u)<<((i%2u)*16u);}
 }else{
  // Tail bytes arrive as individual unsigned values, not prepacked words.
  let bytes=array<u32,16>(q.b.x,q.b.y,q.b.z,q.b.w,q.c.x,q.c.y,q.c.z,q.c.w,q.d.x,q.d.y,q.d.z,q.d.w,0u,0u,0u,0u);
  // 14-byte padding: last two bytes travel in header lanes w and a.z
  // only in the padding record. Route predicate is separately in d.w.
  for(var i=0u;i<lanes;i++){
   var v=0u;
   if(i<12u){v=bytes[i];}
   else if(i==12u){v=q.a.w;}
   else if(i==13u){v=q.a.z;}
   payload[i/4u]|=(v&255u)<<((i%4u)*8u);
  }
 }
 // For the padding record, q.a.z is a byte. Its route metadata is
 // deliberately absent; ordinary field records carry the real predicate.
 let id=0x44u+select(2u*select(1u,0u,bleed==1u),4u,fg)+u32(sdf);
 return Output(payload,vec4<u32>(off,width*lanes,select(id,0u,field==total),select(6u,7u,sdf)));
}
@compute @workgroup_size(64)
fn bindingMain(@builtin(global_invocation_id) gid:vec3<u32>){
 if(gid.x<arrayLength(&rows)){outputs[gid.x]=bindingField(rows[gid.x]);}
}
fn envelopeReference(q:Query)->Output{
 let d=value(q.a.x);let a=value(q.a.y);let inv=value(q.a.z);
 let tv=clamp(value(bits(-d*inv)),0.0,1.0);let t=bits(select(tv,0.0,tv==0.0));
 let rad=bits(value(bits(2.0-value(t)))*value(t));
 let root=bits(clamp(value(bits(sqrt(value(rad)))),0.0,1.0));
 let shift=bits(a-value(bits(value(root)*a)));
 let dist=bits(value(shift)+d);
 return Output(vec4<u32>(t,rad,root,shift),vec4<u32>(dist,0u,0u,0u));
}
@compute @workgroup_size(64)
fn envelopeMain(@builtin(global_invocation_id) gid:vec3<u32>){
 if(gid.x<arrayLength(&rows)){outputs[gid.x]=envelopeReference(rows[gid.x]);}
}

// Explicit bounded RGBA16Float capture-copy and diamond stages.
struct HalfAligned { sum:i32, exponent:i32 }
fn halfRoundShift(x:u32,n:i32)->u32{
 if(n<=0){return x<<u32(-n);}
 if(n>=32){return 0u;}
 return (x+(1u<<u32(n-1)))>>u32(n);
}
fn halfPack(sum:i32,scale:i32)->u32{
 if(sum==0){return 0u;}
 let s=select(0u,32768u,sum<0);
 let m=u32(abs(sum));var e=i32(firstLeadingBit(m))+scale;
 if(e< -14){return s|halfRoundShift(m,-(scale+24));}
 var sig=halfRoundShift(m,e-scale-10);
 if(sig==2048u){e+=1;sig=1024u;}
 if(e>15){return 0xffffffffu;}
 return s|(u32(e+15)<<10u)|(sig-1024u);
}
fn halfAlign(taps:vec4<u32>,w:vec4<u32>)->HalfAligned{
 var products=vec4<u32>(0u);var scales=vec4<i32>(0);var sharedExponent=-128;
 for(var i=0u;i<4u;i++){
  let b=taps[i];let e=i32((b>>10u)&31u);
  if(b>65535u||e==31){return HalfAligned(0,128);}
  let m=(b&1023u)+select(0u,1024u,e!=0);
  if(m==0u||w[i]==0u){continue;}
  let scale=select(-24,e-25,e!=0);
  products[i]=m*w[i];scales[i]=scale;
  sharedExponent=max(sharedExponent,scale+i32(firstLeadingBit(m))+i32(firstLeadingBit(w[i]))-16);
 }
 if(sharedExponent==-128){return HalfAligned(0,-128);}
 var sum=0;
 for(var i=0u;i<4u;i++){
  if(products[i]==0u){continue;}
  let shift=scales[i]+1-sharedExponent;var v=0u;
  if(shift>=0){v=products[i]<<u32(shift);}
  else if(shift> -32){v=products[i]>>u32(-shift);}
  sum+=select(i32(v),-i32(v),(taps[i]&32768u)!=0u);
 }
 return HalfAligned(sum,sharedExponent);
}
@group(0) @binding(2) var<storage,read> mipSource:array<vec4<u32>>;
fn mipGet(x:i32,y:i32,w:i32,h:i32,c:u32)->u32{
 return mipSource[u32(clamp(y,0,h-1)*w+clamp(x,0,w-1))][c];
}
fn mipTap(q:Query,dx:i32,dy:i32,c:u32)->u32{
 let x=2*(i32(q.b.x)+dx);let y=2*(i32(q.b.y)+dy);
 let w=i32(q.a.y);let h=i32(q.a.z);
 if(q.a.x==1u){
  let xx=x+bitcast<i32>(q.b.z);let yy=y+bitcast<i32>(q.b.w);
  let a=value(mipGet(xx+1,yy,w,h,c));let b=value(mipGet(xx,yy,w,h,c));
  let d=value(mipGet(xx,yy+1,w,h,c));let e=value(mipGet(xx+1,yy+1,w,h,c));
  return bits(value(bits(value(bits(value(bits(a+b))+d))+e))*0.25);
 }
 // Even extent power-of-two stage: exact Q8 midpoint taps, clamp-to-edge.
 let t=vec4<u32>(mipGet(x,y,w,h,c),mipGet(x+1,y,w,h,c),mipGet(x,y+1,w,h,c),mipGet(x+1,y+1,w,h,c));
 let a=halfAlign(t,vec4<u32>(16384u));
 let z=halfPack(a.sum,a.exponent-17);
 return select(z,0u,(z&32767u)==0u);
}
fn mipSum(a:u32,b:u32,c:u32,d:u32)->u32{
 return bits(value(bits(value(bits(value(a)+value(b)))+value(c)))+value(d));
}
@compute @workgroup_size(64)
fn mipStageMain(@builtin(global_invocation_id) gid:vec3<u32>){
 if(gid.x>=arrayLength(&rows)){return;}
 let q=rows[gid.x];var out=vec4<u32>(0u);
 for(var c=0u;c<4u;c++){
  if(q.a.x==0u){out[c]=mipGet(i32(q.b.x)+bitcast<i32>(q.b.z),i32(q.b.y)+bitcast<i32>(q.b.w),i32(q.a.y),i32(q.a.z),c);continue;}
  let a=mipSum(mipTap(q,0,-2,c),mipTap(q,-2,0,c),mipTap(q,2,0,c),mipTap(q,0,2,c));
  let b=mipSum(mipTap(q,-1,-1,c),mipTap(q,1,-1,c),mipTap(q,-1,1,c),mipTap(q,1,1,c));
  let d=mipSum(mipTap(q,0,-1,c),mipTap(q,-1,0,c),mipTap(q,1,0,c),mipTap(q,0,1,c));
  var v=bits(value(mipTap(q,0,0,c))*value(0x2ec0u));
  v=tintFused(b,0x2cefu,v);v=tintFused(d,0x2dc6u,v);v=tintFused(a,0x2b36u,v);
  out[c]=select(v,0u,q.a.x==1u&&c<3u&&abs(value(v))<value(0x068eu));
 }
 outputs[gid.x]=Output(out,vec4<u32>(0u));
}
