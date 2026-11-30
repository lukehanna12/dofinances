// Exact separable integer squared-distance transform of the original browser
// glyph alpha, followed by the existing clock field's finite storage format.
// No scene capture, scaled glyph bitmap, or alternate optical material.
// Native f32 arithmetic can differ by one binary16 step from CPU packing.
// The original CPU producer remains available for other surfaces and devices.
export const CLOCK_GPU_MAX_PIXELS=2097152;
export function homeClockGpuEligible(width,height,fontSize,limits){
 return Number.isInteger(width)&&Number.isInteger(height)&&width>0&&height>0&&
  fontSize>=90&&width*height>=32768&&width+2<=16384&&height+2<=16384&&
  width<=limits.maxTextureDimension2D&&height<=limits.maxTextureDimension2D&&
  (width+2)*(height+2)<=CLOCK_GPU_MAX_PIXELS&&
  (width+2)*(height+2)*8<=Math.min(limits.maxBufferSize,limits.maxStorageBufferBindingSize);
}
export const CLOCK_FIELD_GPU_WGSL=`struct Params{width:u32,height:u32,dpr:f32,pad:u32}
@group(0) @binding(0) var<uniform> p:Params;
@group(0) @binding(1) var alpha:texture_2d<u32>;
@group(0) @binding(2) var<storage,read_write> rows:array<vec2<u32>>;
@group(0) @binding(3) var<storage,read_write> sites:array<vec2<i32>>;
@group(0) @binding(4) var<storage,read_write> field:array<f32>;
@group(0) @binding(5) var output:texture_storage_2d<rgba16float,write>;
@group(0) @binding(6) var<storage,read> distances:array<f32>;
fn sample(x:u32,y:u32)->u32{
 if(x==0u||y==0u||x+1u==p.width||y+1u==p.height){return 0u;}
 return textureLoad(alpha,vec2<i32>(i32(x)-1,i32(y)-1),0).r;
}
const INF=1000000000u;
fn sq(d:i32)->u32{return u32(d*d);}
fn distance(d:u32)->f32{
 // Use the original CPU-rounded square root in the glyph and its near fringe.
 if(d<arrayLength(&distances)){return distances[d];}
 return sqrt(f32(d))-.5;
}
// Horizontal nearest feature for both binary classes. Padded edges are empty.
@compute @workgroup_size(32) fn row(@builtin(global_invocation_id) id:vec3<u32>){
 let y=id.x;if(y>=p.height){return;}
 var left=vec2<i32>(-1);
 for(var x=0u;x<p.width;x++){
  let inside=sample(x,y)>=128u;
  if(inside){left.x=i32(x);}else{left.y=i32(x);}
  var d=vec2<u32>(INF);
  if(left.x>=0){d.x=sq(i32(x)-left.x);}
  if(left.y>=0){d.y=sq(i32(x)-left.y);}
  rows[y*p.width+x]=d;
 }
 var right=vec2<i32>(-1);
 for(var i=p.width;i>0u;i--){
  let x=i-1u;let inside=sample(x,y)>=128u;
  if(inside){right.x=i32(x);}else{right.y=i32(x);}
  var d=rows[y*p.width+x];
  if(right.x>=0){d.x=min(d.x,sq(right.x-i32(x)));}
  if(right.y>=0){d.y=min(d.y,sq(right.y-i32(x)));}
  rows[y*p.width+x]=d;
 }
}
// Vertical lower envelope of integer parabolas. The first integer strictly
// beyond an intersection is floor(n/d)+1, including negative intersections.
// Equal-cost sites produce identical squared distance; no JFA approximation.
fn col(x:u32,c:u32){
 let b=x*p.height;var k=0u;sites[b]=vec2<i32>(0,-2147483647);
 for(var q=1u;q<p.height;q++){
  var start=0;
  loop{
   let t=sites[b+k].x;
   let n=i32(rows[q*p.width+x][c])+i32(q*q)-i32(rows[u32(t)*p.width+x][c])-t*t;
   let d=2*(i32(q)-t);start=n/d+1;
   if(n<0&&n%d!=0){start-=1;}
   if(k==0u||start>sites[b+k].y){break;}k--;
  }
  k++;sites[b+k]=vec2<i32>(i32(q),start);
 }
 let last=k;k=0u;
 for(var y=0u;y<p.height;y++){
  while(k<last&&sites[b+k+1u].y<=i32(y)){k++;}
  let t=sites[b+k].x;let a=sample(x,y);let idx=y*p.width+x;
  if(c==0u){
   if(a==0u){field[idx]=distance(rows[u32(t)*p.width+x][c]+sq(i32(y)-t));}
   else if(a<255u){field[idx]=(127.5-f32(a))/255.0;}
  }else if(a==255u){field[idx]=-distance(rows[u32(t)*p.width+x][c]+sq(i32(y)-t));}
 }
}
@compute @workgroup_size(32) fn column(@builtin(global_invocation_id) id:vec3<u32>){
 if(id.x>=p.width){return;}col(id.x,0u);col(id.x,1u);
}
@compute @workgroup_size(8,8) fn pack(@builtin(global_invocation_id) id:vec3<u32>){
 if(id.x+2u>=p.width||id.y+2u>=p.height){return;}
 let k=(id.y+1u)*p.width+id.x+1u;
 let g=vec2<f32>(field[k+1u]-field[k-1u],field[k+p.width]-field[k-p.width])*.5;
 let n=length(g);var norm=vec2<f32>(0.0);if(n>1e-6){norm=g/n;}
 let d=field[k]/p.dpr;
 let code=select(floor(clamp((1.0-d)/25.0,0.0,1.0)*1023.0+.5),(1.0-d)*1023.0/25.0,d>1.0);
 // Round explicitly before storage, so the exact browser alpha is preserved.
 let lo=unpack2x16float(pack2x16float(vec2<f32>(code,norm.x)));
 let hi=unpack2x16float(pack2x16float(vec2<f32>(norm.y,f32(sample(id.x+1u,id.y+1u))/255.0)));
 textureStore(output,vec2<i32>(id.xy),vec4<f32>(lo,hi));
}`;
export async function createHomeClockGpu(device){
 const B=GPUBufferUsage,T=GPUTextureUsage,S=GPUShaderStage.COMPUTE;
 const module=device.createShaderModule({label:"Clock text exact squared distance",code:CLOCK_FIELD_GPU_WGSL});
 const info=await module.getCompilationInfo();
 if(info.messages.some(m=>m.type==="error"))throw Error(info.messages.map(m=>m.message).join("; "));
 const layout=device.createBindGroupLayout({entries:[
  {binding:0,visibility:S,buffer:{type:"uniform"}},
  {binding:1,visibility:S,texture:{sampleType:"uint"}},
  {binding:2,visibility:S,buffer:{type:"storage"}},
  {binding:3,visibility:S,buffer:{type:"storage"}},
  {binding:4,visibility:S,buffer:{type:"storage"}},
  {binding:5,visibility:S,storageTexture:{access:"write-only",format:"rgba16float"}},
  {binding:6,visibility:S,buffer:{type:"read-only-storage"}}
 ]});
 const pipelineLayout=device.createPipelineLayout({bindGroupLayouts:[layout]});
 const pipelines=await Promise.all(["row","column","pack"].map(entryPoint=>
  device.createComputePipelineAsync({label:"Clock "+entryPoint,layout:pipelineLayout,compute:{module,entryPoint}})));
 const param=device.createBuffer({size:16,usage:B.UNIFORM|B.COPY_DST});
 const distanceTable=Float32Array.from({length:65536},(_,i)=>Math.sqrt(i)-.5);
 const distances=device.createBuffer({size:distanceTable.byteLength,usage:B.STORAGE|B.COPY_DST});
 device.queue.writeBuffer(distances,0,distanceTable);
 let alphaTexture=null,rows=null,sites=null,field=null,capacity=0,builds=0;
 const maxPixels=Math.min(CLOCK_GPU_MAX_PIXELS,Math.floor(device.limits.maxBufferSize/8),Math.floor(device.limits.maxStorageBufferBindingSize/8));
 function ensure(width,height){
  const count=(width+2)*(height+2);
  if(count>capacity){
   const next=Math.min(maxPixels,Math.max(count,Math.ceil(capacity*1.5)));
   rows?.destroy();sites?.destroy();field?.destroy();
   rows=device.createBuffer({size:next*8,usage:B.STORAGE});
   sites=device.createBuffer({size:next*8,usage:B.STORAGE});
   field=device.createBuffer({size:next*4,usage:B.STORAGE});capacity=next;
  }
  if(!alphaTexture||alphaTexture.width<width||alphaTexture.height<height){
   const w=Math.max(width,alphaTexture?.width||0),h=Math.max(height,alphaTexture?.height||0);
   alphaTexture?.destroy();
   alphaTexture=device.createTexture({label:"Unscaled browser glyph alpha",size:[w,h],format:"r8uint",usage:T.TEXTURE_BINDING|T.COPY_DST});
  }
 }
 function render(alpha,width,height,dpr,output){
  if(alpha.length!==width*height||!Number.isFinite(dpr)||dpr<=0||
   (width+2)*(height+2)>maxPixels||output.width!==width||output.height!==height)
   throw RangeError("Invalid GPU clock field extent");
  ensure(width,height);
  const params=new ArrayBuffer(16);
  new Uint32Array(params).set([width+2,height+2]);new Float32Array(params)[2]=dpr;
  device.queue.writeBuffer(param,0,params);
  device.queue.writeTexture({texture:alphaTexture},alpha,{bytesPerRow:width,rowsPerImage:height},[width,height]);
  const group=device.createBindGroup({layout,entries:[
   {binding:0,resource:{buffer:param}},{binding:1,resource:alphaTexture.createView()},
   {binding:2,resource:{buffer:rows}},{binding:3,resource:{buffer:sites}},
   {binding:4,resource:{buffer:field}},{binding:5,resource:output.createView()},
   {binding:6,resource:{buffer:distances}}
  ]});
  const enc=device.createCommandEncoder({label:"Exact clock glyph field"});
  const dispatch=[[Math.ceil((height+2)/32)],[Math.ceil((width+2)/32)],[Math.ceil(width/8),Math.ceil(height/8)]];
  pipelines.forEach((pipeline,i)=>{
   const pass=enc.beginComputePass();pass.setPipeline(pipeline);pass.setBindGroup(0,group);
   pass.dispatchWorkgroups(...dispatch[i]);pass.end();
  });
  device.queue.submit([enc.finish()]);builds++;
 }
 return {render,stats:()=>({builds,capacity,scratchBytes:capacity*20}),dispose(){
  alphaTexture?.destroy();rows?.destroy();sites?.destroy();field?.destroy();param.destroy();distances.destroy();
 }};
}
