// Studio Controls only: consume the original authored image, not the
// viewport-resolution source-painter raster. The same immutable mapping
// and encoded veil are delivered to the mounted LP26 ContinuousScene.
const VEIL_RGB=Object.freeze([19,20,21]);
// Only this SHA-addressed original exceeds the published LP26 shell budget.
// 12,332,100 pixels leaves a 250,812-pixel margin below 12,582,912.
// Keep the original catalog URL, crop and non-Controls rendering intact.
const FJORD_URL="https://dofinances.com/wallpapers/937fc1cdf4756a9ceb0da7772e4a8fcff3b197f3ed8904d898e3923ccb29b386.jpg";
export function controlBackdropSize(url,width,height){
 return url===FJORD_URL&&width===3856&&height===3474?[3700,3333]:[width,height];
}
const shader=`
struct Inputs { uv:vec4<f32>, veil:vec4<f32> }
@group(0) @binding(0) var source:texture_2d<f32>;
@group(0) @binding(1) var<uniform> p:Inputs;
struct Vertex { @builtin(position) position:vec4<f32>, @location(0) uv:vec2<f32> }
@vertex fn vertex(@builtin(vertex_index) i:u32)->Vertex{
 let uv=vec2<f32>(f32((i<<1u)&2u),f32(i&2u));
 var o:Vertex;o.uv=uv;o.position=vec4<f32>(uv.x*2.0-1.0,1.0-uv.y*2.0,0.0,1.0);return o;
}
fn linearTexel(q:vec2<i32>)->vec3<f32>{
 let raw=textureLoad(source,q,0).rgb;
 let c=raw*(1.0-p.veil.a)+p.veil.rgb*p.veil.a;
 return select(c/12.92,pow((c+vec3<f32>(0.055))/1.055,vec3<f32>(2.4)),c>vec3<f32>(0.04045));
}
@fragment fn fragment(v:Vertex)->@location(0) vec4<f32>{
 let uv=v.uv*p.uv.xy+p.uv.zw;
 let dims=vec2<f32>(textureDimensions(source));
 let q=clamp(uv*dims-vec2<f32>(0.5),vec2<f32>(0.0),dims-vec2<f32>(1.0));
 let lo=vec2<i32>(floor(q));let hi=min(lo+vec2<i32>(1),vec2<i32>(dims)-vec2<i32>(1));
 let t=q-vec2<f32>(lo);
 // Match ContinuousScene's texel-center, clamped, linear-light bilinear
 // sample. The compositor's f32 and rgba16float presentation remain explicit.
 let rgb=(1.0-t.x)*(1.0-t.y)*linearTexel(lo)+(1.0-t.x)*t.y*linearTexel(vec2<i32>(lo.x,hi.y))
     +t.x*(1.0-t.y)*linearTexel(vec2<i32>(hi.x,lo.y))+t.x*t.y*linearTexel(hi);
 let c=clamp(rgb,vec3<f32>(0.0),vec3<f32>(1.0));
 let encoded=select(c*12.92,1.055*pow(c,vec3<f32>(1.0/2.4))-vec3<f32>(0.055),c>vec3<f32>(0.0031308));
 return vec4<f32>(encoded,1.0);
}
`;
const rectOf=node=>{const r=node.getBoundingClientRect();return [r.left,r.top,r.width,r.height];};
export function controlBackdropRect(visible,width,height,fit,coverUV=null){
 const [left,top,w,h]=visible;
 if(![...visible,width,height].every(Number.isFinite)||w<=0||h<=0||width<=0||height<=0)throw RangeError("Invalid authored backdrop rectangle");
 let mappedWidth=w,mappedHeight=h;
 if(coverUV){if(coverUV.length!==2||!coverUV.every(v=>Number.isFinite(v)&&v>0))throw RangeError("Invalid cover mapping");mappedWidth=w/coverUV[0];mappedHeight=h/coverUV[1];}
 else if(fit==="cover"){const scale=Math.max(w/width,h/height);mappedWidth=width*scale;mappedHeight=height*scale;}
 return [left+(w-mappedWidth)/2,top+(h-mappedHeight)/2,mappedWidth,mappedHeight];
}
export function createCanvasControlSource(device,defaultImage,onReady,onError){
 let current=null,owned=null,ownedURL=null,pixels=null,pipeline=null,pipelinePending=null,pipelineError=null,uniform=null,group=null,bound=null,disposed=false;
 function releaseImage(){if(owned){owned.destroy();owned=null;ownedURL=null;}pixels=null;group=null;bound=null;}
 function clear(){releaseImage();current=null;}
 function upload(image,width,height){
  if(width>device.limits.maxTextureDimension2D||height>device.limits.maxTextureDimension2D)throw RangeError("Authored backdrop exceeds GPU texture dimensions");
  // One authoritative decode at the admitted source size for both renderers. In
  // particular, do not import a mutable HTMLImageElement into WebGPU
  // independently of the CPU scene; some browsers retain the previous
  // decoded image when a rapidly changed SVG is externally imported.
  const c=document.createElement("canvas");c.width=width;c.height=height;
  let raw;
  try{
   const ctx=c.getContext("2d",{willReadFrequently:true,colorSpace:"srgb"});if(!ctx)throw Error("Original backdrop decode unavailable");
   if(width!==image.naturalWidth||height!==image.naturalHeight){ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality="high";}
   ctx.drawImage(image,0,0,width,height);raw=ctx.getImageData(0,0,width,height).data;
  }finally{c.width=c.height=0;}
  const texture=device.createTexture({label:"Original Controls backdrop",size:[width,height,1],format:"rgba8unorm",usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST});
  try{
   // queue.writeTexture accepts rows aligned to the texel block rather
   // than the 256-byte buffer-copy alignment. Upload the exact RGBA8
   // bytes retained for LP26, with no padding or color re-encoding.
   device.queue.writeTexture({texture},raw,{bytesPerRow:width*4,rowsPerImage:height},[width,height,1]);
   return {texture,pixels:Object.freeze({width,height,bytes:raw})};
  }catch(error){texture.destroy();throw error;}
 }
 function prepare({active,revision,ready,node,canvas,coverUV,veilOpacity,viewport}){
  if(!active){if(current)clear();return null;}
  // Continue displaying the preceding original while a replacement decodes.
  // The mounted control is hidden until a new compositor receipt is complete.
  if(!revision||!ready)return current;
  if(pipelineError){onError(pipelineError);return current;}
  if(!pipeline){
   if(!pipelinePending){
    pipelinePending=(async()=>{
     const module=device.createShaderModule({label:"Canvas original source linear-light sampling",code:shader});
     const info=await module.getCompilationInfo(),errors=info.messages.filter(m=>m.type==="error");
     if(errors.length)throw Error(errors.map(m=>m.message).join("; "));
     const next=await device.createRenderPipelineAsync({layout:"auto",vertex:{module,entryPoint:"vertex"},fragment:{module,entryPoint:"fragment",targets:[{format:"rgba16float"}]},primitive:{topology:"triangle-list"}});
     if(disposed)return;
     pipeline=next;uniform=device.createBuffer({size:32,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});onReady();
    })().catch(e=>{if(!disposed){pipelineError=e;onError(e);}});
   }
   return current;
  }
  const custom=node&&!node.hidden,image=custom?node:defaultImage;
  if(!image.complete||!image.naturalWidth||!image.naturalHeight)return current;
  const visibleRect=rectOf(custom?node:canvas),box=rectOf(canvas);
  if(!(visibleRect[2]>0&&visibleRect[3]>0&&box[2]>0&&box[3]>0))return current;
  const rect=controlBackdropRect(visibleRect,image.naturalWidth,image.naturalHeight,custom?getComputedStyle(node).objectFit:"cover",custom?null:coverUV);
  const url=image.currentSrc||image.src,sourceSize=controlBackdropSize(url,image.naturalWidth,image.naturalHeight);
  const resized=sourceSize[0]!==image.naturalWidth||sourceSize[1]!==image.naturalHeight;
  const receipt={revision,url,fit:"fill",rect,visibleRect,veil:custom?null:{opacity:veilOpacity,rgb:[...VEIL_RGB]},viewport,sourceSize,sampling:resized?"downsampled-texel-linear-light":"original-texel-linear-light"};
  const key=JSON.stringify(receipt);
  if(current?.key===key)return current;
  if(ownedURL!==receipt.url||!owned){
   const next=upload(image,...sourceSize);releaseImage();owned=next.texture;pixels=next.pixels;ownedURL=receipt.url;
  }
  const texture=owned;
  if(!pipeline)throw Error("Original backdrop pipeline not prepared");
  if(bound!==texture){group=device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:[{binding:0,resource:texture.createView()},{binding:1,resource:{buffer:uniform}}]});bound=texture;}
  device.queue.writeBuffer(uniform,0,new Float32Array([box[2]/rect[2],box[3]/rect[3],(box[0]-rect[0])/rect[2],(box[1]-rect[1])/rect[3],...VEIL_RGB.map(x=>x/255),receipt.veil?.opacity??0]));
  current={key,receipt,pixels,draw(pass){pass.setPipeline(pipeline);pass.setBindGroup(0,group);pass.draw(3);}};
  return current;
 }
 return {prepare,dispose(){disposed=true;clear();uniform?.destroy();uniform=null;pipeline=null;}};
}
