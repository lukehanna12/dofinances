// Independent continuous LPH background, edge bleed and foreground base stages.
// Mip texels and private parameters supplied by caller; no native ISA claim.
struct Query { point:vec4<f32>, shape:vec4<f32>, normalMatrix:vec4<f32>,
 face0:vec4<f32>,face1:vec4<f32>,face2:vec4<f32>,shadow0:vec4<f32>,shadow1:vec4<f32>,shadow2:vec4<f32>,
 weights:vec4<f32>,distances:vec4<f32>,lens:vec4<f32>,blurShadow:vec4<f32>,
 opacity:vec4<f32>,outer:vec4<f32>,holding:vec4<f32>,output:vec4<f32>,flags:vec4<f32>,bleed0:vec4<f32>,bleed1:vec4<f32>,bleed2:vec4<f32>,bleedParameters:vec4<f32>,bleedEdge:vec4<f32> }
struct Result {rgba:vec4<f32>,diagnostics:vec4<f32>,status:vec4<f32>}
@group(0) @binding(0) var<storage,read> queries:array<Query>;
@group(0) @binding(1) var<storage,read> texels:array<vec4<u32>>;
@group(0) @binding(2) var<storage,read> levels:array<vec4<u32>>;
@group(0) @binding(3) var<storage,read_write> results:array<Result>;
const EPS:f32=1678.0/16777216.0;
fn sat(x:f32)->f32{return clamp(x,0.0,1.0);}
fn envelope(d:f32,a:f32,h:f32)->f32{let t=sat(-d/h);let v=1.0-t;return a*v*v/(1.0+sqrt(t*(2.0-t)));}
fn lod(x:f32)->f32{let v=select(x,.5*x+1.0,x<2.0);if(v<=0.0){return -2.0;}return max(0.0,log2(v));}
fn mipAt(uv:vec2<f32>,index:u32)->vec4<f32>{
 let l=levels[index];let dim=vec2<f32>(l.xy);let xy=clamp(uv*dim-.5,vec2<f32>(0.0),dim-1.0);
 let a=vec2<u32>(floor(xy));let b=min(a+vec2<u32>(1u),l.xy-vec2<u32>(1u));let t=fract(xy);
 let v0=mix(bitcast<vec4<f32>>(texels[l.z+a.y*l.x+a.x]),bitcast<vec4<f32>>(texels[l.z+a.y*l.x+b.x]),t.x);
 let v1=mix(bitcast<vec4<f32>>(texels[l.z+b.y*l.x+a.x]),bitcast<vec4<f32>>(texels[l.z+b.y*l.x+b.x]),t.x);
 return mix(v0,v1,t.y);
}
fn sampleMip(uv:vec2<f32>,z:f32)->vec4<f32>{
 let last=arrayLength(&levels)-1u;let t=clamp(z,0.0,f32(last));let a=u32(floor(t));let b=min(a+1u,last);
 return mix(mipAt(uv,a),mipAt(uv,b),fract(t));
}
// Retained RGBA16Float sampler. Shared integer algorithm from half-sampler.wgsl.
struct HalfQuery { a:vec4<u32>, b:vec4<u32>, weights:vec4<u32>, flags:vec4<u32> }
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
fn halfWeighted(kx:u32,ky:u32,r:u32)->vec4<u32>{
 let a=((256u-kx)*(256u-ky)*r+32u)/64u;
 let b=(kx*(256u-ky)*r+32u)/64u;
 return vec4<u32>(a,b,(256u-kx)*r*4u-a,kx*r*4u-b);
}
fn halfRebase(a:HalfAligned,e:i32)->i32{
 let shift=e-a.exponent;
 if(shift>=32){return 0;}
 let m=u32(abs(a.sum))>>u32(shift);
 return select(i32(m),-i32(m),a.sum<0);
}
fn halfBlend(q:HalfQuery)->u32{
 if(any(q.weights>vec4<u32>(256u))||q.flags.x>63u){return 0xffffffffu;}
 let r=q.flags.x;
 let a=halfAlign(q.a,halfWeighted(q.weights.x,q.weights.y,64u-r));
 let b=halfAlign(q.b,halfWeighted(q.weights.z,q.weights.w,r));
 let e=max(a.exponent,b.exponent);
 if(e==128){return 0xffffffffu;}
 return halfPack(halfRebase(a,e)+halfRebase(b,e),e-17);
}
struct HalfAxis { lo:u32, hi:u32, weight:u32 }
fn halfAxis(u:f32,n:u32)->HalfAxis{
 // Observe the rounded f32 product's bits before the half-texel shift.
 // Integer Q8 extraction prevents backend FMA contraction from moving ties.
 if(u<=0.0){return HalfAxis(0u,min(1u,n-1u),0u);}
 if(u>=1.0){return HalfAxis(n-1u,n-1u,0u);}
 let bits=bitcast<u32>(u*f32(n));
 if(bits<0x3f000000u){return HalfAxis(0u,min(1u,n-1u),0u);}
 let shift=142u-(bits>>23u);
 let mantissa=(bits&0x7fffffu)|0x800000u;
 let limit=(n-1u)*256u;
 let fixed=min((mantissa>>shift)-128u,limit);
 let rounded=min(((mantissa+(1u<<(shift-1u)))>>shift)-128u,limit);
 let i=fixed>>8u;
 return HalfAxis(i,min(i+1u,n-1u),rounded-i*256u);
}
struct HalfTaps { words:vec4<u32>, weights:vec2<u32> }
fn halfTaps(uv:vec2<f32>,index:u32,c:u32)->HalfTaps{
 let l=levels[index];let x=halfAxis(uv.x,l.x);let y=halfAxis(uv.y,l.y);
 let a=texels[l.z+y.lo*l.x+x.lo][c];let b=texels[l.z+y.lo*l.x+x.hi][c];
 let d=texels[l.z+y.hi*l.x+x.lo][c];let e=texels[l.z+y.hi*l.x+x.hi][c];
 // All stored channels are exact finite binary16 words.
 return HalfTaps(vec4<u32>(a,b,d,e),vec2<u32>(x.weight,y.weight));
}
fn nativeHalfMip(uv:vec2<f32>,z:f32)->vec4<f32>{
 let last=arrayLength(&levels)-1u;
 let l=clamp(z,0.0,f32(last));
 let q=u32(floor(unpack2x16float(pack2x16float(vec2<f32>(l,0.0))).x*64.0));
 let a=q/64u;let b=min(a+1u,last);let r=q%64u;
 var out=vec4<f32>(0.0);
 for(var c=0u;c<4u;c++){
  let ta=halfTaps(uv,a,c);let tb=halfTaps(uv,b,c);
  let w=halfBlend(HalfQuery(ta.words,tb.words,vec4<u32>(ta.weights,tb.weights),vec4<u32>(r,0u,0u,0u)));
  if(w>65535u){return vec4<f32>(0.0,0.0,0.0,-1.0);}
  out[c]=unpack2x16float(select(w,0u,(w&32767u)==0u)).x;
 }
 return out;
}
// Finite G14G encoded BGRA8Unorm sampler: Q8 spatial, Q6 LOD,
// conserved Q16 weights, Q4 intensity and ties-even half return.
fn bgraWeighted(uv:vec2<f32>,index:u32,r:u32)->vec4<u32>{
 let l=levels[index];let x=halfAxis(uv.x,l.x);let y=halfAxis(uv.y,l.y);
 let w=halfWeighted(x.weight,y.weight,r);
 return texels[l.z+y.lo*l.x+x.lo]*w.x+texels[l.z+y.lo*l.x+x.hi]*w.y+
  texels[l.z+y.hi*l.x+x.lo]*w.z+texels[l.z+y.hi*l.x+x.hi]*w.w;
}
fn bgraHalfWord(code:u32)->u32{
 let a=code*65536u;let b=(a%4080u)*256u;
 let q=(a/4080u)*256u+b/4080u;let r=b%4080u;
 let s=max(10u,31u-countLeadingZeros(max(q,1u)))-10u;
 let step=1u<<s;let base=q>>s;
 let twice=2u*((q&(step-1u))*4080u+r);let mid=step*4080u;
 let v=(base+select(0u,1u,twice>mid||(twice==mid&&(base&1u)==1u)))<<s;
 if(v<1024u){return v;}
 let msb=31u-countLeadingZeros(v);
 return ((msb-9u)<<10u)|((v>>(msb-10u))&1023u);
}
fn nativeBGRA8Mip(uv:vec2<f32>,z:f32)->vec4<f32>{
 let last=arrayLength(&levels)-1u;
 let l=clamp(z,0.0,f32(last));
 let q=u32(floor(unpack2x16float(pack2x16float(vec2<f32>(l,0.0))).x*64.0));
 let a=q/64u;let b=min(a+1u,last);let r=q%64u;
 let v=(bgraWeighted(uv,a,64u-r)+bgraWeighted(uv,b,r)+vec4<u32>(2048u))/vec4<u32>(4096u);
 return vec4<f32>(unpack2x16float(bgraHalfWord(v.z)).x,unpack2x16float(bgraHalfWord(v.y)).x,
  unpack2x16float(bgraHalfWord(v.x)).x,unpack2x16float(bgraHalfWord(v.w)).x);
}
fn sampleAir(uv:vec2<f32>,z:f32,native:f32)->vec4<f32>{
 if(native==2.0){return nativeBGRA8Mip(uv,z);}
 if(native==1.0){return nativeHalfMip(uv,z);}
 return sampleMip(uv,z);
}
fn snap(x:vec3<f32>)->vec3<f32>{return select(x,vec3<f32>(0.0),abs(x)<vec3<f32>(EPS));}
fn distribution(d:f32,q:Query)->f32{
 var w=q.weights.x;for(var i=0u;i<3u;i++){let a=q.weights[i+1u];if(a!=0.0){let lo=q.distances[i];let hi=q.distances[i+1u];if(hi==lo){w-=a*select(0.0,1.0,d>lo);}else{w-=a*sat((d-lo)/(hi-lo));}}}return w;
}
fn evaluate(q:Query)->Result{
 let d=q.shape.x;let coverage=q.shape.z;let n=vec2<f32>(dot(q.normalMatrix.xy,q.point.zw),dot(q.normalMatrix.zw,q.point.zw));
 var shadow=vec4<f32>(0.0);var face=vec4<f32>(0.0);var diag=vec4<f32>(-1.0,-1.0,-1.0,0.0);
 if(coverage<1.0){
  let offset=envelope(d+q.blurShadow.w,q.blurShadow.y,q.blurShadow.z);
  let t=4.0*sat(.25*q.opacity.x*q.shape.y+.5)-2.0;let z=t*t;
  let w=((((.0029544830322265625*z-.034454345703125)*z+.168212890625)*z-.560546875)*t+.5)*q.shape.w*q.opacity.w;
  diag.w=w;
  if(w<EPS&&coverage==0.0){return Result(vec4<f32>(0.0),diag,vec4<f32>(1.0,1.0,0.0,0.0));}
  var rgb=vec3<f32>(q.shadow0.w,q.shadow1.w,q.shadow2.w);var alpha=q.outer.y;
  if(q.outer.x>EPS){
   let z0=lod(q.opacity.y);diag.z=z0;let src=sampleAir(q.point.xy+n*offset,z0,q.flags.y);if(src.a<0.0||src.a>1.0){return Result(vec4<f32>(0.0),diag,vec4<f32>(0.0));}
   let c=snap(src.rgb/max(src.a,EPS));
   rgb+=q.outer.x*vec3<f32>(dot(q.shadow0.xyz,c),dot(q.shadow1.xyz,c),dot(q.shadow2.xyz,c));
   alpha=mix(q.outer.y,1.0,q.outer.x);
  }
  shadow=vec4<f32>(rgb,alpha)*w;
 }
 if(coverage>0.0){
  var src=vec4<f32>(0.0);
  if(q.holding.y==1.0){
   let offset=envelope(d,q.lens.x,q.lens.y);let z0=lod(q.blurShadow.x*distribution(d+offset,q));
   if(z0<0.0){return Result(vec4<f32>(0.0),diag,vec4<f32>(0.0));}
   diag.x=z0;let a=sampleAir(q.point.xy+n*offset,z0,q.flags.y);if(a.a<0.0||a.a>1.0){return Result(vec4<f32>(0.0),diag,vec4<f32>(0.0));}src=vec4<f32>(snap(a.rgb),a.a);
   if(q.outer.z>0.0){
    let s=envelope(d,q.lens.z,q.lens.w);let z1=lod(q.blurShadow.x*distribution(d+s,q));
    if(z1<0.0){return Result(vec4<f32>(0.0),diag,vec4<f32>(0.0));}
    diag.y=z1;let b=sampleAir(q.point.xy+n*s,z1,q.flags.y);if(b.a<0.0||b.a>1.0){return Result(vec4<f32>(0.0),diag,vec4<f32>(0.0));}let t=q.outer.z*sat((d-q.outer.w)/(q.holding.x-q.outer.w));
    src=mix(src,vec4<f32>(snap(b.rgb),b.a),t);
   }
  }else{
   let z0=lod(q.blurShadow.x);diag.x=z0;let a=sampleAir(q.point.xy,z0,q.flags.y);if(a.a<0.0||a.a>1.0){return Result(vec4<f32>(0.0),diag,vec4<f32>(0.0));}src=vec4<f32>(snap(a.rgb),a.a);
  }
  let rgb=src.rgb/max(src.a,EPS);
  let mapped=vec3<f32>(dot(q.face0.xyz,rgb)+q.face0.w,dot(q.face1.xyz,rgb)+q.face1.w,dot(q.face2.xyz,rgb)+q.face2.w);
  face=vec4<f32>(mix(rgb,mapped,q.opacity.z),1.0);
  if(q.flags.z==1.0&&q.bleedParameters.w!=0.0){
   let s=envelope(d,q.bleedParameters.x,q.bleedParameters.y);
   let b=sampleAir(q.point.xy+n*s,lod(q.bleedParameters.z),q.flags.y);
   if(b.a<0.0||b.a>1.0){return Result(vec4<f32>(0.0),diag,vec4<f32>(0.0));}
   let straight=snap(b.rgb/max(b.a,EPS));
   let mapped=vec3<f32>(dot(q.bleed0.xyz,straight)+q.bleed0.w,dot(q.bleed1.xyz,straight)+q.bleed1.w,dot(q.bleed2.xyz,straight)+q.bleed2.w);
   let t=sat((d-q.bleedEdge.x)/(q.bleedEdge.y-q.bleedEdge.x));
   let dark=q.bleedEdge.z*sat(dot(face.rgb,vec3<f32>(0.2125244140625,0.71533203125,0.07208251953125)))+q.bleedEdge.w;
   let w=dark*dark*t;
   face=vec4<f32>(mix(face.rgb,mapped,w*w*q.bleedParameters.w),1.0);
  }
 }
 var m=mix(shadow,face,coverage);
 if(q.holding.z>0.0){
  var ramp=0.0;if(d<q.holding.w){ramp=1.0;}else if(d<q.output.x){ramp=1.0-(d-q.holding.w)/(q.output.x-q.holding.w);}
  let alpha=sat(m.a);let candidate=vec4<f32>(q.output.y*m.rgb*alpha/max(m.a,EPS),alpha);
  m=mix(m,candidate,ramp*q.holding.z);
 }
 if(q.output.z>0.0){
  var rgb=m.rgb/max(m.a,EPS);
  if(q.flags.x==1.0){let peak=max(rgb.x,max(rgb.y,rgb.z));if(peak>q.output.z){rgb*=q.output.z/peak;}}
  else{rgb=clamp(rgb,vec3<f32>(-.75),vec3<f32>(q.output.z));}
  m=vec4<f32>(rgb*m.a,m.a);
 }
 return Result(vec4<f32>(m.rgb*q.output.w,m.a),diag,vec4<f32>(0.0,1.0,0.0,0.0));
}
// Foreground base AIR lines 21-243: seven samples and edge attenuation.
fn foregroundShift(d:f32,params:vec4<f32>)->f32{
 let t=sat((-d-params.z)*params.y);let v=1.0-t;
 return params.x*v*v/(1.0+sqrt(t*(2.0-t)));
}
fn foregroundTransform(n:vec2<f32>,angle:vec2<f32>,m:vec4<f32>)->vec2<f32>{
 let r=vec2<f32>(n.x*angle.x-n.y*angle.y,n.x*angle.y+n.y*angle.x);
 return vec2<f32>(dot(r,m.xy),dot(r,m.zw));
}
fn foreground(q:Query)->Result{
 let diag=vec4<f32>(-1.0,-1.0,-1.0,0.0);
 if(q.shape.z<.001){return Result(vec4<f32>(0.0),diag,vec4<f32>(0.0,1.0,0.0,0.0));}
 let d=q.shape.x;let coverage=sat(.5-d/max(q.shape.y,.0001));
 let center=q.point.xy+foregroundShift(d,q.face0)*foregroundTransform(q.point.zw,q.face2.xy,q.normalMatrix);
 let delta=foregroundShift(d,q.face1)*foregroundTransform(q.point.zw,q.face2.zw,q.normalMatrix).yx;
 var acc=vec4<f32>(0.0);var k=1.0;
 for(var i=0u;i<3u;i++){
  let c=sampleAir(center+k*delta,0.0,q.flags.y);
  if(c.a<0.0||c.a>1.0){return Result(vec4<f32>(0.0),diag,vec4<f32>(0.0));}
  acc.r+=k*c.r/max(c.a,EPS);acc.g+=(1.0-k)*c.g/max(c.a,EPS);acc.a+=c.a;k-=1.0/3.0;
 }
 k=0.0;
 for(var i=0u;i<4u;i++){
  let c=sampleAir(center-k*delta,0.0,q.flags.y);
  if(c.a<0.0||c.a>1.0){return Result(vec4<f32>(0.0),diag,vec4<f32>(0.0));}
  acc.g+=(1.0-k)*c.g/max(c.a,EPS);acc.b+=k*c.b/max(c.a,EPS);acc.a+=c.a;k+=1.0/3.0;
 }
 let a=q.shape.z*(1.0/7.0)*coverage*acc.a;let t=sat((d-q.shadow0.x)/(q.shadow0.y-q.shadow0.x));
 let attenuation=1.0-mix(q.shadow0.z,q.shadow0.w,t);
 return Result(vec4<f32>(acc.rgb*vec3<f32>(.5,.333251953125,.5)*q.shadow1.x*a,a)*attenuation,diag,vec4<f32>(0.0,1.0,0.0,0.0));
}
@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) gid:vec3<u32>){if(gid.x<arrayLength(&queries)){let q=queries[gid.x];if(q.flags.w==4.0){results[gid.x]=finiteForeground(q,q.flags.y);}else if(q.flags.w==1.0){results[gid.x]=foreground(q);}else if(q.flags.w>=5.0){results[gid.x]=finiteBackground(q,q.flags.y);}else if(q.flags.w>=2.0){results[gid.x]=evaluateFiniteRefraction(q);}else{results[gid.x]=evaluate(q);}}}

// Replays retained native sampler controls through the same optical kernel.
@compute @workgroup_size(64)
fn bgra8Witness(@builtin(global_invocation_id) gid:vec3<u32>){
 if(gid.x<arrayLength(&queries)){
  let p=queries[gid.x].point;results[gid.x]=Result(sampleAir(p.xy,p.z,2.0),vec4<f32>(0.0),vec4<f32>(0.0));
 }
}

// Explicit owned source-return witness, independent of optical uniforms.
@compute @workgroup_size(64)
fn halfSourceWitness(@builtin(global_invocation_id) gid:vec3<u32>){
 let i=gid.x;if(i>=arrayLength(&queries)){return;}
 let q=queries[i];
 let c=nativeHalfMip(q.point.xy,q.point.z);
 results[i]=Result(c,vec4<f32>(0.0),vec4<f32>(0.0));
}

// V2 bound execution: eight point/shape lanes followed by the original
// LPH argument words (up to 272 bytes), then layout/program/EDR/source
// metadata. This entry consumes raw F32/half lanes independently; existing
// portable normalized-query dispatch remains unchanged.
fn bf(raw:array<vec4<u32>,17>,base:u32,off:u32)->f32{
 let i=base+off/4u;return bitcast<f32>(raw[i/4u][i%4u]);
}
fn bh(raw:array<vec4<u32>,17>,base:u32,off:u32)->f32{
 let i=base+off/4u;return unpack2x16float(raw[i/4u][i%4u])[(off%4u)/2u];
}
fn bf4(raw:array<vec4<u32>,17>,base:u32,off:u32)->vec4<f32>{
 return vec4<f32>(bf(raw,base,off),bf(raw,base,off+4u),bf(raw,base,off+8u),bf(raw,base,off+12u));
}
fn bh4(raw:array<vec4<u32>,17>,base:u32,off:u32)->vec4<f32>{
 return vec4<f32>(bh(raw,base,off),bh(raw,base,off+2u),bh(raw,base,off+4u),bh(raw,base,off+6u));
}
fn boundHeight(amount:f32,inv:f32)->f32{
 // Mirrors the separately validated dormant inverse-height contract.
 if(amount==0.0 && (!(inv>0.0) || bitcast<u32>(inv)==0x7f800000u)){return 1.0;}
 return 1.0/inv;
}
// Explicit Pass 18 finite identity-face, no-bleed route; raw inverse heights.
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
 if(sa==sb){return nrPack48(nrAdd(a,b),sa);}
 if(nrLess(a,b)){return nrPack48(nrSub(b,a),sb);}
 return nrPack48(nrSub(a,b),sa);
}
fn nrh(x:f32)->f32{return unpack2x16float(nrBits(x)).x;}
fn nrValue(w:u32)->f32{return unpack2x16float(w).x;}
fn nrHalfFma(a:f32,b:f32,c:f32)->f32{return nrValue(nrFused(nrBits(a),nrBits(b),nrBits(c)));}
fn nrMix(a:f32,b:f32,w:f32,wide:bool)->f32{
 let aw=nrBits(a);let bw=nrBits(b);let ww=nrBits(w);
 let x=nrShifted(nrSig(aw),nrExpShift(aw)+24u);
 let y=nrShifted(nrSig(aw)*nrSig(ww),nrExpShift(aw)+nrExpShift(ww));
 // a*(1-w) is exact on the half product grid, even when 1-w is not half.
 let left=nrSub(x,y);let sa=aw&0x8000u;let sb=bw&0x8000u;
 if(!wide){return nrHalfFma(b,w,nrValue(nrPack48(left,sa)));}
 let right=nrShifted(nrSig(bw)*nrSig(ww),nrExpShift(bw)+nrExpShift(ww));
 if(sa==sb){return nrValue(nrPack48(nrAdd(left,right),sa));}
 if(nrLess(left,right)){return nrValue(nrPack48(nrSub(right,left),sb));}
 return nrValue(nrPack48(nrSub(left,right),sa));
}
fn nrRamp(d:f32,a:f32,b:f32)->f32{return nrh(sat(fma(d,1.0/(b-a),-a/(b-a))));}
fn nrShift(d:f32,a:f32,inv:f32)->f32{
 if(a==0.0){return 0.0;}
 let t=sat(nrh(-d*nrh(inv)));let r=nrh(sqrt(nrh(nrh(2.0-t)*t)));
 return nrHalfFma(-nrh(a),r,nrh(a));
}
fn nrLod(x:f32)->f32{let v=nrh(x);let a=select(v,nrh(.5*v+1.0),v<2.0);if(a<=0.0){return -2.0;}return max(0.0,nrh(log2(a)));}
fn nrDistribution(d:f32,q:Query)->f32{
 var r=vec3<f32>(0.0);
 for(var i=0u;i<3u;i++){if(q.weights[i+1u]!=0.0){r[i]=nrh(q.weights[i+1u]*nrRamp(d,q.distances[i],q.distances[i+1u]));}}
 return nrh(q.weights.x-nrh(r.x+nrh(r.y+r.z)));
}
fn nrRead(uv:vec2<f32>,z:f32,kind:f32)->vec4<f32>{let v=sampleAir(uv,z,kind);return vec4<f32>(snap(v.rgb),v.a);}
fn evaluateFiniteRefraction(q:Query)->Result{
 let d=q.shape.x;let c=q.shape.z;var diag=vec4<f32>(-1.0,-1.0,-1.0,0.0);
 if(c==0.0){return Result(vec4<f32>(0.0),diag,vec4<f32>(1.0,1.0,0.0,0.0));}
 let n=vec2<f32>(nrh(q.normalMatrix.x*q.point.z+q.normalMatrix.y*q.point.w),nrh(q.normalMatrix.z*q.point.z+q.normalMatrix.w*q.point.w));
 var a=vec4<f32>(0.0);
 if(q.holding.y==1.0){
  let s=nrShift(d,q.lens.x,q.lens.y);diag.x=nrLod(q.blurShadow.x*nrDistribution(nrh(d+s),q));
  if(diag.x<0.0){return Result(vec4<f32>(0.0),diag,vec4<f32>(0.0));}
  a=nrRead(q.point.xy+n*s,diag.x,q.flags.y);
  if(a.a<0.0||a.a>1.0){return Result(vec4<f32>(0.0),diag,vec4<f32>(0.0));}
  if(q.outer.z>0.0){
   let t=nrShift(d,q.lens.z,q.lens.w);diag.y=nrLod(q.blurShadow.x*nrDistribution(nrh(d+t),q));
   if(diag.y<0.0){return Result(vec4<f32>(0.0),diag,vec4<f32>(0.0));}
   let b=nrRead(q.point.xy+n*t,diag.y,q.flags.y);if(b.a<0.0||b.a>1.0){return Result(vec4<f32>(0.0),diag,vec4<f32>(0.0));}let w=nrh(q.outer.z*nrRamp(d,q.outer.w,q.holding.x));
   for(var i=0u;i<4u;i++){a[i]=nrMix(a[i],b[i],w,q.flags.w==3.0);}
  }
 }else{diag.x=nrLod(q.blurShadow.x);if(diag.x<0.0){return Result(vec4<f32>(0.0),diag,vec4<f32>(0.0));}a=nrRead(q.point.xy,diag.x,q.flags.y);if(a.a<0.0||a.a>1.0){return Result(vec4<f32>(0.0),diag,vec4<f32>(0.0));}}
 var rgb=vec3<f32>(0.0);
 for(var i=0u;i<3u;i++){let v=nrh(a[i]/max(a.a,EPS));let p=nrh(v*c);rgb[i]=nrh(clamp(nrh(p/max(c,EPS)),-.75,1.0)*c);}
 return Result(vec4<f32>(rgb,c),diag,vec4<f32>(0.0,1.0,0.0,0.0));
}
fn decodeBound(q0:Query)->Query{
 let raw=array<vec4<u32>,17>(
 bitcast<vec4<u32>>(q0.normalMatrix),bitcast<vec4<u32>>(q0.face0),bitcast<vec4<u32>>(q0.face1),bitcast<vec4<u32>>(q0.face2),
 bitcast<vec4<u32>>(q0.shadow0),bitcast<vec4<u32>>(q0.shadow1),bitcast<vec4<u32>>(q0.shadow2),
 bitcast<vec4<u32>>(q0.weights),bitcast<vec4<u32>>(q0.distances),bitcast<vec4<u32>>(q0.lens),bitcast<vec4<u32>>(q0.blurShadow),
 bitcast<vec4<u32>>(q0.opacity),bitcast<vec4<u32>>(q0.outer),bitcast<vec4<u32>>(q0.holding),bitcast<vec4<u32>>(q0.output),
 bitcast<vec4<u32>>(q0.flags),bitcast<vec4<u32>>(q0.bleed0));
 let m=bitcast<vec4<u32>>(q0.bleed1);let base=m.x;let id=m.y;
 let edr=unpack2x16float(m.z).x;let source=f32(m.w);
 var q=q0;
 q.normalMatrix=bf4(raw,base,0u);
 if(id>=0x48u){
  q.face0=vec4<f32>(bf(raw,base,16u),bf(raw,base,20u),bf(raw,base,24u),0.0);
  q.face1=vec4<f32>(bf(raw,base,28u),bf(raw,base,32u),bf(raw,base,36u),0.0);
  q.face2=vec4<f32>(bf(raw,base,64u),bf(raw,base,68u),bf(raw,base,40u),bf(raw,base,44u));
  q.shadow0=bf4(raw,base,48u);q.shadow1=vec4<f32>(edr,0.0,0.0,0.0);
  q.flags=vec4<f32>(0.0,source,0.0,select(1.0,4.0,bitcast<u32>(q0.bleed2.x)==2u));
  return q;
 }
 q.face0=bh4(raw,base,80u);q.face1=bh4(raw,base,88u);q.face2=bh4(raw,base,96u);
 q.shadow0=bh4(raw,base,128u);q.shadow1=bh4(raw,base,136u);q.shadow2=bh4(raw,base,144u);
 q.weights=bh4(raw,base,160u);q.distances=bh4(raw,base,168u);
 let inner=bf(raw,base,16u);let outer=bf(raw,base,24u);let shadow=bf(raw,base,56u);
 q.lens=vec4<f32>(inner,boundHeight(inner,bf(raw,base,20u)),outer,boundHeight(outer,bf(raw,base,28u)));
 q.blurShadow=vec4<f32>(bf(raw,base,40u),shadow,boundHeight(shadow,bf(raw,base,60u)),bh(raw,base,188u));
 let so=bh(raw,base,190u);let inv=bf(raw,base,76u);
 q.opacity=vec4<f32>(select(inv,0.0,so==0.0&&bitcast<u32>(inv)==0x7f800000u),bf(raw,base,72u),bh(raw,base,182u),so);
 q.outer=vec4<f32>(bf(raw,base,152u),bf(raw,base,156u),bh(raw,base,192u),bf(raw,base,32u));
 q.holding=vec4<f32>(bf(raw,base,36u),bh(raw,base,208u),bh(raw,base,194u),bh(raw,base,196u));
 q.output=vec4<f32>(bh(raw,base,198u),bh(raw,base,204u),bh(raw,base,200u),edr);
 let enabled=id==0x44u||id==0x45u;
 q.flags=vec4<f32>(bh(raw,base,202u),source,select(0.0,1.0,enabled),0.0);
 q.bleed0=bh4(raw,base,104u);q.bleed1=bh4(raw,base,112u);q.bleed2=bh4(raw,base,120u);
 let amount=bf(raw,base,48u);let binv=bf(raw,base,52u);let opacity=bh(raw,base,180u);
 var height=1.0/binv;
 if(opacity==0.0&&(!(binv>0.0)||(amount==0.0&&bitcast<u32>(binv)==0x7f800000u))){height=1.0;}
 q.bleedParameters=vec4<f32>(amount,height,bf(raw,base,44u),opacity);
 q.bleedEdge=vec4<f32>(bh(raw,base,176u),bh(raw,base,178u),bh(raw,base,184u),bh(raw,base,186u));
 if(bitcast<u32>(q0.bleed2.x)==1u){q.lens.y=bf(raw,base,20u);q.lens.w=bf(raw,base,28u);q.flags.w=2.0+bh(raw,base,206u);}
 if(bitcast<u32>(q0.bleed2.x)==3u){q.lens.y=bf(raw,base,20u);q.lens.w=bf(raw,base,28u);q.blurShadow.z=bf(raw,base,60u);q.bleedParameters.y=binv;q.flags.w=5.0+bh(raw,base,206u);}
 return q;
}
@compute @workgroup_size(64)
fn bindingMain(@builtin(global_invocation_id) gid:vec3<u32>){
 if(gid.x<arrayLength(&queries)){
  let q=decodeBound(queries[gid.x]);
  if(q.flags.w==4.0){results[gid.x]=finiteForeground(q,q.flags.y);}else if(q.flags.w==1.0){results[gid.x]=foreground(q);}else if(q.flags.w>=5.0){results[gid.x]=finiteBackground(q,q.flags.y);}else if(q.flags.w>=2.0){results[gid.x]=evaluateFiniteRefraction(q);}else{results[gid.x]=evaluate(q);}
 }
}

// Explicit finite SDF foreground consumer, Pass 19. Preserve the default
// continuous entry and distinct Pass18 background finite dispatch.
fn fgShift(d:f32,p:vec4<f32>)->f32{
 let t=nrh(nrh(-d-p.z)*nrh(p.y));let x=sat(t);
 let root=nrh(sqrt(nrh(nrh(2.0-x)*x)));
 return nrHalfFma(-root,nrh(p.x),nrh(p.x));
}
fn fgTransform(n:vec2<f32>,a:vec2<f32>,m:vec4<f32>)->vec2<f32>{
 let r=vec2<f32>(fma(n.x,a.x,-(n.y*a.y)),fma(n.x,a.y,n.y*a.x));
 return vec2<f32>(fma(r.x,m.x,r.y*m.y),fma(r.x,m.z,r.y*m.w));
}
// The seven-tap weights are Float32, not half. Preserve the required
// Float32 fused accumulation followed by nearest-even half even on
// implementations where WGSL fma is permitted to be nonfused.
// Nonzero fractional weights have binary exponent -2 or -1. On the
// 2^-49 grid, the 24x11-bit product and half accumulator fit in 96 bits.
fn fgLeading(a:vec3<u32>)->u32{
 if(a.z!=0u){return 64u+firstLeadingBit(a.z);}
 if(a.y!=0u){return 32u+firstLeadingBit(a.y);}
 return firstLeadingBit(a.x);
}
fn fgPack49(v:vec3<u32>,sign:u32)->u32{
 if(all(v==vec3<u32>(0u))){return 0u;}
 var a=v;let l=fgLeading(a);
 if(l>23u){let s=l-23u;a=nrShifted(nrNearest(a,s),s);}
 var e=i32(fgLeading(a))-49;
 if(e< -14){return sign|nrNearest(a,25u);}
 if(e>15){return sign|0x7c00u;}
 var m=nrNearest(a,u32(e+39));
 if(m==2048u){e+=1;m=1024u;}
 if(e>15){return sign|0x7c00u;}
 return sign|(u32(e+15)<<10u)|(m-1024u);
}
fn fgAccumulate(w:f32,v:f32,c:f32)->f32{
 let vw=nrBits(v);let cw=nrBits(c);
 if(w==0.0||w==1.0||((vw>>10u)&31u)==31u||((cw>>10u)&31u)==31u){return nrh(fma(w,v,c));}
 let b=bitcast<u32>(w);let ex=(b>>23u)&255u;
 // Only the seven-tap coefficient sequence reaches this helper.
 if(ex<125u||ex>126u||(b>>31u)!=0u){return nrh(fma(w,v,c));}
 let sig=(b&0x7fffffu)|0x800000u;let hs=nrSig(vw);
 let s=ex-125u+nrExpShift(vw);
 let a=nrAdd(nrShifted((sig&65535u)*hs,s),nrShifted((sig>>16u)*hs,s+16u));
 let z=nrShifted(nrSig(cw),nrExpShift(cw)+25u);
 let sa=vw&0x8000u;let sz=cw&0x8000u;
 if(all(a==vec3<u32>(0u))&&all(z==vec3<u32>(0u))){return nrValue(sa&sz);}
 if(sa==sz){return nrValue(fgPack49(nrAdd(a,z),sa));}
 if(nrLess(a,z)){return nrValue(fgPack49(nrSub(z,a),sz));}
 return nrValue(fgPack49(nrSub(a,z),sa));
}
fn finiteForeground(q:Query,kind:f32)->Result{
 let diag=vec4<f32>(-1.0,-1.0,-1.0,0.0);let valid=vec4<f32>(0.0,1.0,0.0,0.0);
 if(q.flags.y!=kind||(kind!=1.0&&kind!=2.0)){return Result(vec4<f32>(0.0),diag,vec4<f32>(0.0));}
 if(q.shape.z<.001){return Result(vec4<f32>(0.0),diag,valid);}
 let d=q.shape.x;let coverage=sat(.5-d/max(q.shape.y,.0001));
 if(coverage==0.0){return Result(vec4<f32>(0.0),diag,valid);}
 let r=fgShift(d,q.face0);let a=fgShift(d,q.face1);
 let refDir=fgTransform(q.point.zw,q.face2.xy,q.normalMatrix);
 let ab=fgTransform(q.point.zw,q.face2.zw,q.normalMatrix).yx;
 let center=fma(vec2<f32>(r),refDir,q.point.xy);let delta=a*ab;
 var acc=vec4<f32>(0.0);var k=1.0;
 let third=bitcast<f32>(0x3eaaaaabu);
 for(var i=0u;i<3u;i++){
  let c=sampleAir(fma(vec2<f32>(k),delta,center),0.0,kind);
  let v=vec2<f32>(nrh(c.r/max(c.a,EPS)),nrh(c.g/max(c.a,EPS)));
  acc.r=fgAccumulate(k,v.x,acc.r);acc.g=fgAccumulate(1.0-k,v.y,acc.g);acc.a=nrh(acc.a+c.a);k-=third;
 }
 k=0.0;
 for(var i=0u;i<4u;i++){
  let c=sampleAir(fma(vec2<f32>(-k),delta,center),0.0,kind);
  let v=vec2<f32>(nrh(c.g/max(c.a,EPS)),nrh(c.b/max(c.a,EPS)));
  acc.g=fgAccumulate(1.0-k,v.x,acc.g);acc.b=fgAccumulate(k,v.y,acc.b);acc.a=nrh(acc.a+c.a);k+=third;
 }
 let a0=nrh(q.shape.z*bitcast<f32>(0x3e124925u)*coverage*acc.a);
 let z=q.shadow0.y-q.shadow0.x;
 let t=sat(fma(d,1.0/z,-q.shadow0.x/z));
 let atten=nrh(1.0-fma(q.shadow0.w-q.shadow0.z,t,q.shadow0.z));
 let alpha=nrh(a0*atten);
 let w=vec3<f32>(nrh(.5*q.shadow1.x),nrh(.333251953125*q.shadow1.x),nrh(.5*q.shadow1.x));
 let rgb=vec3<f32>(nrh(acc.r*nrh(w.r*alpha)),nrh(acc.g*nrh(w.g*alpha)),nrh(acc.b*nrh(w.b*alpha)));
 return Result(vec4<f32>(rgb,alpha),diag,valid);
}

// Explicit finite background: same retained source sampler, independently
// transcribed shadow/face/bleed and holding/clamp arithmetic. No auto route.
fn bgDot(r:vec3<f32>,v:vec3<f32>)->f32{
 return nrHalfFma(r.z,v.z,nrHalfFma(r.y,v.y,nrh(r.x*v.x)));
}
fn bgMat(r0:vec4<f32>,r1:vec4<f32>,r2:vec4<f32>,v:vec3<f32>,s:f32)->vec3<f32>{
 return vec3<f32>(nrHalfFma(bgDot(r0.xyz,v),s,r0.w),nrHalfFma(bgDot(r1.xyz,v),s,r1.w),nrHalfFma(bgDot(r2.xyz,v),s,r2.w));
}
fn bgStraight(a:vec4<f32>,pre:bool)->vec3<f32>{
 let den=max(a.a,EPS);var v=a.rgb;
 if(pre){v=snap(v);}
 v=vec3<f32>(nrh(v.r/den),nrh(v.g/den),nrh(v.b/den));
 if(!pre){v=snap(v);}return v;
}
fn bgSampleValid(a:vec4<f32>)->bool{return a.a>=0.0&&a.a<=1.0&&all(abs(a.rgb)<=vec3<f32>(4.0*max(a.a,EPS)));}
fn bgMix4(a:vec4<f32>,b:vec4<f32>,w:f32,wide:bool)->vec4<f32>{
 return vec4<f32>(nrMix(a.r,b.r,w,wide),nrMix(a.g,b.g,w,wide),nrMix(a.b,b.b,w,wide),nrMix(a.a,b.a,w,wide));
}
fn bgHalf4(a:vec4<f32>)->vec4<f32>{return vec4<f32>(nrh(a.r),nrh(a.g),nrh(a.b),nrh(a.a));}
fn finiteBackground(q:Query,kind:f32)->Result{
 let d=q.shape.x;let cov=q.shape.z;let wide=q.flags.w==6.0;
 var diag=vec4<f32>(-1.0,-1.0,-1.0,0.0);
 let invalid=Result(vec4<f32>(0.0),diag,vec4<f32>(0.0));
 if(q.flags.y!=kind||(kind!=1.0&&kind!=2.0)){return invalid;}
 let n=vec2<f32>(nrh(q.normalMatrix.x*q.point.z+q.normalMatrix.y*q.point.w),nrh(q.normalMatrix.z*q.point.z+q.normalMatrix.w*q.point.w));
 var shadow=vec4<f32>(0.0);var face=vec4<f32>(0.0);
 if(cov<1.0){
  let t=nrh(nrh(4.0*sat(nrh(nrh(.25*nrh(q.opacity.x*q.shape.y))+.5)))-2.0);let z=nrh(t*t);
  var poly=nrHalfFma(nrValue(0x1a0du),z,nrValue(0xa869u));
  poly=nrHalfFma(poly,z,nrValue(0x3162u));poly=nrHalfFma(poly,z,nrValue(0xb87cu));poly=nrHalfFma(poly,t,.5);
  let w=nrh(poly*q.opacity.w);diag.w=w;
  if(w<EPS&&cov==0.0){return Result(vec4<f32>(0.0),diag,vec4<f32>(1.0,1.0,0.0,0.0));}
  var rgb=vec3<f32>(q.shadow0.w,q.shadow1.w,q.shadow2.w);var a=q.outer.y;
  if(q.outer.x>EPS){
   let z0=nrLod(q.opacity.y);if(z0<0.0){return invalid;}diag.z=z0;
   let s=nrShift(nrh(d+q.blurShadow.w),q.blurShadow.y,q.blurShadow.z);
   let tex=sampleAir(fma(vec2<f32>(s),n,q.point.xy),z0,kind);if(!bgSampleValid(tex)){return invalid;}
   rgb=bgMat(q.shadow0,q.shadow1,q.shadow2,bgStraight(tex,false),q.outer.x);a=nrMix(a,1.0,q.outer.x,wide);
  }
  shadow=bgHalf4(vec4<f32>(rgb,a)*w);
 }
 if(cov>0.0){
  var a=vec4<f32>(0.0);
  if(q.holding.y==1.0){
   let s=nrShift(d,q.lens.x,q.lens.y);diag.x=nrLod(q.blurShadow.x*nrDistribution(nrh(d+s),q));
   if(diag.x<0.0){return invalid;}
   let tex=sampleAir(fma(vec2<f32>(s),n,q.point.xy),diag.x,kind);if(!bgSampleValid(tex)){return invalid;}
   a=vec4<f32>(snap(tex.rgb),tex.a);
   if(q.outer.z>0.0){
    let s1=nrShift(d,q.lens.z,q.lens.w);diag.y=nrLod(q.blurShadow.x*nrDistribution(nrh(d+s1),q));
    if(diag.y<0.0){return invalid;}
    let tex1=sampleAir(fma(vec2<f32>(s1),n,q.point.xy),diag.y,kind);if(!bgSampleValid(tex1)){return invalid;}
    let w=nrh(q.outer.z*nrRamp(d,q.outer.w,q.holding.x));
    a=bgMix4(a,vec4<f32>(snap(tex1.rgb),tex1.a),w,wide);
   }
  }else{
   diag.x=nrLod(q.blurShadow.x);if(diag.x<0.0){return invalid;}a=sampleAir(q.point.xy,diag.x,kind);
   if(!bgSampleValid(a)){return invalid;}
  }
  let v=bgStraight(a,true);let m=bgMat(q.face0,q.face1,q.face2,v,1.0);
  face=bgMix4(vec4<f32>(v,1.0),vec4<f32>(m,1.0),q.opacity.z,wide);face.a=1.0;
  if(q.flags.z==1.0&&q.bleedParameters.w>0.0){
   let s=nrShift(d,q.bleedParameters.x,q.bleedParameters.y);let z0=nrLod(q.bleedParameters.z);if(z0<0.0){return invalid;}
   let a0=sampleAir(fma(vec2<f32>(s),n,q.point.xy),z0,kind);if(!bgSampleValid(a0)){return invalid;}
   let m0=bgMat(q.bleed0,q.bleed1,q.bleed2,bgStraight(a0,false),1.0);
   let luma=vec3<f32>(nrValue(0x32cdu),nrValue(0x39b9u),nrValue(0x2c9du));
   let dark=nrh(nrh(q.bleedEdge.z*sat(bgDot(face.rgb,luma)))+q.bleedEdge.w);
   let v0=nrh(nrh(dark*dark)*nrRamp(d,q.bleedEdge.x,q.bleedEdge.y));
   let w=nrh(nrh(v0*v0)*q.bleedParameters.w);
   face=bgMix4(face,vec4<f32>(m0,1.0),w,wide);face.a=1.0;
  }
 }
 var m=bgMix4(shadow,face,cov,wide);
 if(q.holding.z>0.0){
  var t=0.0;if(d<q.holding.w){t=1.0;}else if(d<q.output.x){t=nrMix(1.0,0.0,nrh(nrh(d-q.holding.w)/nrh(q.output.x-q.holding.w)),wide);}
  let a=sat(m.a);let den=max(m.a,EPS);let k=nrh(q.output.y*a);
  let v=vec4<f32>(nrh(nrh(k*m.r)/den),nrh(nrh(k*m.g)/den),nrh(nrh(k*m.b)/den),a);
  m=bgMix4(m,v,nrh(t*q.holding.z),wide);
 }
 if(q.output.z>0.0){
  let a=m.a;let den=max(a,EPS);var rgb=vec3<f32>(nrh(m.r/den),nrh(m.g/den),nrh(m.b/den));
  if(q.flags.x==1.0){let peak=max(rgb.r,max(rgb.g,rgb.b));if(peak>q.output.z){let w=nrh(q.output.z/peak);rgb=vec3<f32>(nrh(rgb.r*w),nrh(rgb.g*w),nrh(rgb.b*w));}}
  else{rgb=clamp(rgb,vec3<f32>(-.75),vec3<f32>(q.output.z));}
  m=vec4<f32>(nrh(rgb.r*a),nrh(rgb.g*a),nrh(rgb.b*a),a);
 }
 return Result(vec4<f32>(nrh(m.r*q.output.w),nrh(m.g*q.output.w),nrh(m.b*q.output.w),m.a),diag,vec4<f32>(0.0,1.0,0.0,0.0));
}

// Portable route-specialized entrypoints: no optical arithmetic change.
@compute @workgroup_size(64)
fn normalizedBackground(@builtin(global_invocation_id) gid:vec3<u32>){if(gid.x<arrayLength(&queries)){results[gid.x]=evaluate(queries[gid.x]);}}
@compute @workgroup_size(64)
fn boundBackground(@builtin(global_invocation_id) gid:vec3<u32>){if(gid.x<arrayLength(&queries)){results[gid.x]=evaluate(decodeBound(queries[gid.x]));}}
@compute @workgroup_size(64)
fn normalizedForeground(@builtin(global_invocation_id) gid:vec3<u32>){if(gid.x<arrayLength(&queries)){results[gid.x]=foreground(queries[gid.x]);}}
@compute @workgroup_size(64)
fn boundForeground(@builtin(global_invocation_id) gid:vec3<u32>){if(gid.x<arrayLength(&queries)){results[gid.x]=foreground(decodeBound(queries[gid.x]));}}
@compute @workgroup_size(64)
fn normalizedFiniteRefraction(@builtin(global_invocation_id) gid:vec3<u32>){if(gid.x<arrayLength(&queries)){results[gid.x]=evaluateFiniteRefraction(queries[gid.x]);}}
@compute @workgroup_size(64)
fn boundFiniteRefraction(@builtin(global_invocation_id) gid:vec3<u32>){if(gid.x<arrayLength(&queries)){results[gid.x]=evaluateFiniteRefraction(decodeBound(queries[gid.x]));}}
@compute @workgroup_size(64)
fn normalizedFiniteForeground(@builtin(global_invocation_id) gid:vec3<u32>){if(gid.x<arrayLength(&queries)){results[gid.x]=finiteForeground(queries[gid.x],1.0);}}
@compute @workgroup_size(64)
fn boundFiniteForeground(@builtin(global_invocation_id) gid:vec3<u32>){if(gid.x<arrayLength(&queries)){results[gid.x]=finiteForeground(decodeBound(queries[gid.x]),1.0);}}
@compute @workgroup_size(64)
fn normalizedFiniteBackground(@builtin(global_invocation_id) gid:vec3<u32>){if(gid.x<arrayLength(&queries)){results[gid.x]=finiteBackground(queries[gid.x],1.0);}}
@compute @workgroup_size(64)
fn boundFiniteBackground(@builtin(global_invocation_id) gid:vec3<u32>){if(gid.x<arrayLength(&queries)){results[gid.x]=finiteBackground(decodeBound(queries[gid.x]),1.0);}}
@compute @workgroup_size(64)
fn normalizedFiniteForegroundBGRA8(@builtin(global_invocation_id) gid:vec3<u32>){if(gid.x<arrayLength(&queries)){results[gid.x]=finiteForeground(queries[gid.x],2.0);}}
@compute @workgroup_size(64)
fn boundFiniteForegroundBGRA8(@builtin(global_invocation_id) gid:vec3<u32>){if(gid.x<arrayLength(&queries)){results[gid.x]=finiteForeground(decodeBound(queries[gid.x]),2.0);}}
@compute @workgroup_size(64)
fn normalizedFiniteBackgroundBGRA8(@builtin(global_invocation_id) gid:vec3<u32>){if(gid.x<arrayLength(&queries)){results[gid.x]=finiteBackground(queries[gid.x],2.0);}}
@compute @workgroup_size(64)
fn boundFiniteBackgroundBGRA8(@builtin(global_invocation_id) gid:vec3<u32>){if(gid.x<arrayLength(&queries)){results[gid.x]=finiteBackground(decodeBound(queries[gid.x]),2.0);}}
