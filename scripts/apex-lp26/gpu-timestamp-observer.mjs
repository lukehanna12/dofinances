// Separate diagnostic run only: actual Metal GPU timestamp-query deltas.
// No synthetic timings, no additional work in the primary wall-time sweep.
export const gpuTimestampObserver=String.raw`
(()=>{
 const b=window.__apexBench,devices=new WeakMap(),request=GPUAdapter.prototype.requestDevice,createEncoder=GPUDevice.prototype.createCommandEncoder;
 GPUAdapter.prototype.requestDevice=async function(options={}){
   if(!this.features.has("timestamp-query"))throw Error("Timestamp-query unavailable");
   const device=await Reflect.apply(request,this,[{...options,requiredFeatures:[...new Set([...(options.requiredFeatures||[]),"timestamp-query"])]}]);
   b.timestampDevice=device;return device;
 };
 GPUDevice.prototype.createCommandEncoder=function(...args){
   const encoder=Reflect.apply(createEncoder,this,args);devices.set(encoder,this);return encoder;
 };
 const originalCompute=GPUCommandEncoder.prototype.beginComputePass;
 for(const method of ["beginRenderPass","beginComputePass"]){
   const begin=GPUCommandEncoder.prototype[method];
   GPUCommandEncoder.prototype[method]=function(descriptor={}){
     const c=b.gpuCapture;
     if(!c||c.device!==devices.get(this))return Reflect.apply(begin,this,[descriptor]);
     if(descriptor.timestampWrites)throw Error("Existing timestamp descriptor cannot be replaced");
     if(c.passes.length>=c.capacity/2){c.truncated=true;return Reflect.apply(begin,this,[descriptor]);}
     const index=c.passes.length*2;
     c.passes.push({kind:method,label:descriptor.label||this.label||"unnamed",encoder:this.label,index});
     return Reflect.apply(begin,this,[{...descriptor,timestampWrites:{querySet:c.query,beginningOfPassWriteIndex:index,endOfPassWriteIndex:index+1}}]);
   };
 }
 // Timestamp both sides of actual transfer commands, not the CPU
 // encoder call. Empty compute passes write only timestamps. This
 // includes retained copies in GPU work instead of counting them as 0.
 for(const method of ["copyTextureToTexture","copyBufferToTexture","copyTextureToBuffer","copyBufferToBuffer"]){
   const copy=GPUCommandEncoder.prototype[method];
   GPUCommandEncoder.prototype[method]=function(...args){
     const c=b.gpuCapture;
     if(!c||c.device!==devices.get(this))return Reflect.apply(copy,this,args);
     if(c.passes.length>=c.capacity/2){c.truncated=true;return Reflect.apply(copy,this,args);}
     const index=c.passes.length*2;
     c.passes.push({kind:method,label:method,encoder:this.label,index});
     const before=Reflect.apply(originalCompute,this,[{label:"Timestamp before transfer",timestampWrites:{querySet:c.query,endOfPassWriteIndex:index}}]);before.setPipeline(c.markerPipeline);before.setBindGroup(0,c.markerGroup);before.dispatchWorkgroups(1);before.end();
     const result=Reflect.apply(copy,this,args);
     const after=Reflect.apply(originalCompute,this,[{label:"Timestamp after transfer",timestampWrites:{querySet:c.query,beginningOfPassWriteIndex:index+1}}]);after.setPipeline(c.markerPipeline);after.setBindGroup(0,c.markerGroup);after.dispatchWorkgroups(1);after.end();
     return result;
   };
 }
 b.startGpuTiming=async()=>{
   const device=b.timestampDevice;
   if(!device||b.gpuCapture)throw Error("GPU timestamp device not ready");
   await device.queue.onSubmittedWorkDone();
   const markerBuffer=device.createBuffer({size:4,usage:GPUBufferUsage.STORAGE});
   const markerModule=device.createShaderModule({code:"@group(0) @binding(0) var<storage,read_write> value:atomic<u32>;@compute @workgroup_size(1) fn main(){atomicAdd(&value,1u);}"});
   const markerPipeline=await device.createComputePipelineAsync({layout:"auto",compute:{module:markerModule,entryPoint:"main"}});
   const markerGroup=device.createBindGroup({layout:markerPipeline.getBindGroupLayout(0),entries:[{binding:0,resource:{buffer:markerBuffer}}]});
   b.gpuCapture={device,markerBuffer,markerPipeline,markerGroup,capacity:4096,query:device.createQuerySet({type:"timestamp",count:4096}),passes:[],truncated:false,frameStart:window.__dashboardWebGPU?.frameCount??0};
 };
 b.finishGpuTiming=async()=>{
   const c=b.gpuCapture;if(!c)throw Error("No active timestamp capture");
   b.gpuCapture=null;
   const {device,query,passes,truncated}=c,count=passes.length*2,bytes=count*8;
   const renderedFrames=(window.__dashboardWebGPU?.frameCount??0)-c.frameStart;
   if(!count){c.markerBuffer.destroy();query.destroy();throw Error("No timestamped work");}
   const dst=device.createBuffer({size:bytes,usage:GPUBufferUsage.QUERY_RESOLVE|GPUBufferUsage.COPY_SRC});
   const read=device.createBuffer({size:bytes,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
   try{
     const enc=device.createCommandEncoder({label:"Benchmark query resolve"});
     enc.resolveQuerySet(query,0,count,dst,0);enc.copyBufferToBuffer(dst,0,read,0,bytes);device.queue.submit([enc.finish()]);
     await read.mapAsync(GPUMapMode.READ);
     const values=new BigUint64Array(read.getMappedRange()),times=passes.map(p=>({...p,ms:Number(values[p.index+1]-values[p.index])/1e6,begin:values[p.index].toString(),end:values[p.index+1].toString()}));
     if(times.some(p=>!Number.isFinite(p.ms)||p.ms<0))throw Error("Invalid GPU timestamp");
     return {passes:times,renderedFrames,totalGpuPassMs:times.reduce((n,p)=>n+p.ms,0),truncated,quantizedByBrowser:true,includesCopies:true};
   }finally{dst.destroy();read.destroy();query.destroy();c.markerBuffer.destroy();}
 };
})()
`;
