// Integer-only finite RGBA16Float compatibility operator.
struct Query { a:vec4<u32>, b:vec4<u32>, weights:vec4<u32>, flags:vec4<u32> }
struct Aligned { sum:i32, exponent:i32 }
@group(0) @binding(0) var<storage,read> rows:array<Query>;
@group(0) @binding(1) var<storage,read_write> words:array<u32>;
fn roundShift(x:u32,n:i32)->u32{
 if(n<=0){return x<<u32(-n);}
 if(n>=32){return 0u;}
 return (x+(1u<<u32(n-1)))>>u32(n);
}
fn pack(sum:i32,scale:i32)->u32{
 if(sum==0){return 0u;}
 let s=select(0u,32768u,sum<0);
 let m=u32(abs(sum));var e=i32(firstLeadingBit(m))+scale;
 if(e< -14){return s|roundShift(m,-(scale+24));}
 var sig=roundShift(m,e-scale-10);
 if(sig==2048u){e+=1;sig=1024u;}
 if(e>15){return 0xffffffffu;}
 return s|(u32(e+15)<<10u)|(sig-1024u);
}
fn align(taps:vec4<u32>,w:vec4<u32>)->Aligned{
 var products=vec4<u32>(0u);var scales=vec4<i32>(0);var sharedExponent=-128;
 for(var i=0u;i<4u;i++){
  let b=taps[i];let e=i32((b>>10u)&31u);
  if(b>65535u||e==31){return Aligned(0,128);}
  let m=(b&1023u)+select(0u,1024u,e!=0);
  if(m==0u||w[i]==0u){continue;}
  let scale=select(-24,e-25,e!=0);
  products[i]=m*w[i];scales[i]=scale;
  sharedExponent=max(sharedExponent,scale+i32(firstLeadingBit(m))+i32(firstLeadingBit(w[i]))-16);
 }
 if(sharedExponent==-128){return Aligned(0,-128);}
 var sum=0;
 for(var i=0u;i<4u;i++){
  if(products[i]==0u){continue;}
  let shift=scales[i]+1-sharedExponent;var v=0u;
  if(shift>=0){v=products[i]<<u32(shift);}
  else if(shift> -32){v=products[i]>>u32(-shift);}
  sum+=select(i32(v),-i32(v),(taps[i]&32768u)!=0u);
 }
 return Aligned(sum,sharedExponent);
}
fn weighted(kx:u32,ky:u32,r:u32)->vec4<u32>{
 let a=((256u-kx)*(256u-ky)*r+32u)/64u;
 let b=(kx*(256u-ky)*r+32u)/64u;
 return vec4<u32>(a,b,(256u-kx)*r*4u-a,kx*r*4u-b);
}
fn rebase(a:Aligned,e:i32)->i32{
 let shift=e-a.exponent;
 if(shift>=32){return 0;}
 let m=u32(abs(a.sum))>>u32(shift);
 return select(i32(m),-i32(m),a.sum<0);
}
fn blend(q:Query)->u32{
 if(any(q.weights>vec4<u32>(256u))||q.flags.x>63u){return 0xffffffffu;}
 let r=q.flags.x;
 let a=align(q.a,weighted(q.weights.x,q.weights.y,64u-r));
 let b=align(q.b,weighted(q.weights.z,q.weights.w,r));
 let e=max(a.exponent,b.exponent);
 if(e==128){return 0xffffffffu;}
 return pack(rebase(a,e)+rebase(b,e),e-17);
}
@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) gid:vec3<u32>){
 if(gid.x<arrayLength(&rows)){words[gid.x]=blend(rows[gid.x]);}
}

// The independently submitted public blit stores zero as positive zero.
// The optical sampler main entry keeps its original signed-half behavior.
@compute @workgroup_size(64)
fn publicBlitHalf(@builtin(global_invocation_id) gid:vec3<u32>){
 if(gid.x<arrayLength(&rows)){
  let b=blend(rows[gid.x]);
  words[gid.x]=select(b,0u,(b&32767u)==0u);
 }
}
