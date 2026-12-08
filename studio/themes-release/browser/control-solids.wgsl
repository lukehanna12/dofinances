struct Layer { rect: vec4<f32>, color: vec4<f32>, params: vec4<f32> }
struct Header { width: u32, height: u32, count: u32, pixel: f32 }
@group(0) @binding(0) var<storage,read> src: array<vec4<f32>>;
@group(0) @binding(1) var<storage,read> layers: array<Layer>;
@group(0) @binding(2) var<uniform> h: Header;
@group(0) @binding(3) var<storage,read_write> dst: array<vec4<f32>>;
@group(0) @binding(4) var<storage,read_write> ambiguous: array<u32>;
// Continuous bounded Gaussian capsule convolution, no raster mask.
fn normalCdf(x:f32)->f32 {
 let a=abs(x);let t=1.0/(1.0+0.2316419*a);
 let tail=0.3989422804014327*exp(-0.5*a*a)*t*(0.31938153+t*(-0.356563782+t*(1.781477937+t*(-1.821255978+t*1.330274429))));
 return select(tail,1.0-tail,x>=0.0);
}
fn shadowMask(p:vec2<f32>,l:Layer)->f32 {
 let w=l.rect.z;let h=l.rect.w;let r=min(w,h)*0.5;let sigma=l.params.z;
 let d=p-l.rect.xy-l.rect.zw*0.5;
 if(abs(d.x)>w*0.5+8.0*sigma||abs(d.y)>h*0.5+8.0*sigma){return 0.0;}
 let step=w/24.0;var a=0.0;
 for(var i=0u;i<24u;i++){
  let u=-w*0.5+(f32(i)+0.5)*step;
  let v=max(0.0,abs(u)-(w*0.5-r));let hh=h*0.5-r+sqrt(max(0.0,r*r-v*v));
  let z=(d.x-u)/sigma;
  a+=exp(-0.5*z*z)/sigma*0.3989422804014327*step*(normalCdf((hh-d.y)/sigma)-normalCdf((-hh-d.y)/sigma));
 }
 return clamp(a,0.0,1.0);
}
@compute @workgroup_size(8,8)
fn main(@builtin(global_invocation_id) id: vec3<u32>) {
 if(id.x>=h.width || id.y>=h.height){return;}
 let i=id.y*h.width+id.x;
 let p=(vec2<f32>(id.xy)+vec2<f32>(0.5))*h.pixel;
 var c=src[i];
 var uncertain=0u;
 for(var j=0u;j<h.count;j++){
  let l=layers[j];let r=l.params.x;
  let q=abs(p-l.rect.xy-l.rect.zw*0.5)-l.rect.zw*0.5+vec2<f32>(r);
  let d=length(max(q,vec2<f32>(0)))+min(max(q.x,q.y),0.0)-r;
  // Near-boundary f32 classification is resolved by the host f64 analytic field.
  let scale=max(1.0,max(max(abs(p.x),abs(p.y)),max(max(abs(l.rect.x),abs(l.rect.y)),max(l.rect.z,l.rect.w))));
  if(l.params.z>0.0){
   let a=l.color.a*l.params.y*shadowMask(p,l);c=vec4<f32>(l.color.rgb*a,a)+c*(1.0-a);
  }else{
   if(abs(d)<=scale*0.0000019073486328125){uncertain=1u;}
   if(d<=0.0){let a=l.color.a*l.params.y;c=vec4<f32>(l.color.rgb*a,a)+c*(1.0-a);}
  }
 }
 dst[i]=c;ambiguous[i]=uncertain;
}
