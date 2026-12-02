// Mac Chromium hardware qualification of the Home-only continuous clock.
// Serve with the site's original modules at /assets/home-dashboard/.
// No displayed-page readback; all tests use owned glyph geometry and buffers.
export async function runHomeClockQualification(base="/assets/home-dashboard/",text="DoFinances"){
 const {loadContinuousGlass}=await import(base+"dashboard-glass-continuous.js");
 const {prepareHomeClock,homeClockPlacement,HOME_CLOCK_WGSL,clockReferenceSize}=await import(base+"dashboard-home-clock-vector.js");
 const {alphaContours,contourDeviation}=await import(base+"dashboard-glass-local-title.js");
 const style0=getComputedStyle(document.querySelector(text==="Projects"?".public-projects-title":"#dashboard-title"));
 const style=size=>({fontFamily:style0.fontFamily,fontStyle:"normal",fontWeight:"550",fontKerning:style0.fontKerning,direction:"ltr",fontSize:size+"px",letterSpacing:(-.035*size)+"px",lineHeight:size*1.12+"px"});
 const master=prepareHomeClock(text,style(63)),samples=[];let builds=0,lastReference=null;
 const context=(canvas,st)=>{const c=canvas.getContext("2d",{willReadFrequently:true});c.font=st.fontStyle+" "+st.fontWeight+" "+st.fontSize+" "+st.fontFamily;c.letterSpacing=st.letterSpacing;c.fontKerning=st.fontKerning||"auto";c.textBaseline="alphabetic";c.textAlign="left";c.direction="ltr";return c;};
 function fresh(st,height,scale){
  const canvas=document.createElement("canvas"),c=context(canvas,st),m=c.measureText(text),pad=4;
  const baseline=(height-m.fontBoundingBoxAscent-m.fontBoundingBoxDescent)*.5+m.fontBoundingBoxAscent;
  canvas.width=Math.ceil((m.width+2*pad)*scale);canvas.height=Math.ceil((height+2*pad)*scale);
  context(canvas,st);c.scale(scale,scale);c.fillText(text,pad,pad+baseline);
  const rgba=c.getImageData(0,0,canvas.width,canvas.height).data,a=new Uint8Array(canvas.width*canvas.height);
  for(let i=0;i<a.length;i++)a[i]=rgba[i*4+3];
  return alphaContours(a,canvas.width,canvas.height,scale,.025,[pad,pad]).contours;
 }
 // Independent segment distance and half-open parity, no spatial index.
 function distance(segments,p){
  let d=Infinity,inside=false;
  for(const [a,b] of segments){
   const x=b[0]-a[0],y=b[1]-a[1],q=x*x+y*y,t=q?Math.max(0,Math.min(1,((p[0]-a[0])*x+(p[1]-a[1])*y)/q)):0;
   d=Math.min(d,(a[0]+t*x-p[0])**2+(a[1]+t*y-p[1])**2);
   if((a[1]<=p[1]&&b[1]>p[1]||b[1]<=p[1]&&a[1]>p[1])&&a[0]+(p[1]-a[1])*x/y>p[0])inside=!inside;
  }
  return (inside?-1:1)*Math.sqrt(d);
 }
 const adapter=await navigator.gpu.requestAdapter({powerPreference:"high-performance"}),device=await adapter.requestDevice(),B=GPUBufferUsage;
 const vectors=await loadContinuousGlass(device,base),geometry=await(await fetch(base+"dashboard-glass-continuous.wgsl")).text();
 const code="struct GlassSilhouette { rect:vec4<f32>,params:vec4<f32>,tint:vec4<f32>,coverageRect:vec4<f32>,coverageMeta:vec4<f32> };\n"+geometry+HOME_CLOCK_WGSL+`
 @group(0) @binding(0) var<uniform> title:GlassSilhouette;
 @group(0) @binding(1) var<storage,read> queries:array<vec2<f32>>;
 @group(0) @binding(2) var<storage,read_write> results:array<vec4<f32>>;
 @compute @workgroup_size(64) fn run(@builtin(global_invocation_id) id:vec3<u32>){
  if(id.x>=arrayLength(&queries)){return;}
  let p=queries[id.x];let d=homeClockDistance(title,p);
  results[id.x]=vec4<f32>(homeClockField(title,p,d),0.0);
 }`;
 const module=device.createShaderModule({code}),info=await module.getCompilationInfo();
 if(info.messages.some(m=>m.type==="error"))throw Error(info.messages.map(m=>m.message).join(";"));
 const pipeline=await device.createComputePipelineAsync({layout:"auto",compute:{module,entryPoint:"run"}});
 const make=(data,usage)=>{const buffer=device.createBuffer({size:data.byteLength,usage:usage|B.COPY_DST});device.queue.writeBuffer(buffer,0,data);return buffer;};
 const errors=[];device.addEventListener("uncapturederror",e=>errors.push(e.error.message));
 try{
  for(const size of (text==="Projects"?[51.75,55,60,63,65,69.75]:text==="See Projects"?[19.8178,24,27.75,28,33.464,39.375,40,49.2081,63,78.75]:[25,35,45,63,70,80,90,110,133.262,157.5])){
   const st=style(size),m=context(document.createElement("canvas"),st).measureText(text),logicalHeight=size*1.12;
   const referenceSize=clockReferenceSize(st,text),start=performance.now();
   const reference=referenceSize===63?master:prepareHomeClock(text,st);
   const geometryMs=performance.now()-start;
   if(referenceSize!==lastReference){builds++;lastReference=referenceSize;}
   const placed=homeClockPlacement(reference,text,st,logicalHeight,1);
   const logicalSegments=reference.glyphs.map((g,i)=>{const [x,y,sx,sy]=placed.slice(i*12,i*12+4);return g.items.map(c=>[[x+c[0]*sx,y+c[1]*sy],[x+c[6]*sx,y+c[7]*sy]]);});
   const actual=fresh(st,logicalHeight,referenceSize!==63?24:size<=80?16:8),deviation=Math.max(contourDeviation(logicalSegments,actual),contourDeviation(actual,logicalSegments));
   if(deviation>.18)throw Error("Clock contour deviation at "+size+": "+deviation);
   const points=[];
   for(let j=0;j<15;j++)for(let i=0;i<51;i++)points.push([m.width*(i+.37)/51,logicalHeight*(j+.31)/15]);
   // Probe counter holes, medial axes, and points outside ink boxes as well.
   const result={size,referenceSize,geometryMs,contourDeviation:deviation,densities:[]};
   for(const dpr of [1,2,3]){
    const width=Math.ceil(m.width*dpr),height=Math.ceil(logicalHeight*dpr),model=vectors.homeClock(text,st,width,height,dpr);
    if(!model||model.geometryBuilds!==builds||model.referenceFallback||model.referenceSize!==referenceSize)throw Error("Persistent geometry was rebuilt");
    const placement=homeClockPlacement(reference,text,st,height,dpr);
    const segments=reference.glyphs.flatMap((g,i)=>{const [x,y,sx,sy]=placement.slice(i*12,i*12+4);return g.items.map(c=>[[x+c[0]*sx,y+c[1]*sy],[x+c[6]*sx,y+c[7]*sy]]);});
    const q=Float32Array.from(points.flatMap(p=>p.map(x=>x*dpr)));
    const u=make(Float32Array.of(0,0,width,height,dpr,1,0,0,0,0,0,0,0,0,0,0,0,0,0,model.index),B.UNIFORM),queries=make(q,B.STORAGE),out=device.createBuffer({size:points.length*16,usage:B.STORAGE|B.COPY_SRC}),read=device.createBuffer({size:out.size,usage:B.COPY_DST|B.MAP_READ});
    const bind=device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:[{binding:0,resource:{buffer:u}},{binding:1,resource:{buffer:queries}},{binding:2,resource:{buffer:out}},{binding:15,resource:{buffer:vectors.buffer}}]});
    const e=device.createCommandEncoder(),pass=e.beginComputePass();pass.setPipeline(pipeline);pass.setBindGroup(0,bind);pass.dispatchWorkgroups(Math.ceil(points.length/64));pass.end();e.copyBufferToBuffer(out,0,read,0,out.size);device.queue.submit([e.finish()]);
    await read.mapAsync(GPUMapMode.READ);const data=new Float32Array(read.getMappedRange());
    let distanceError=0,normalError=0;
    for(let i=0;i<points.length;i++){
     const x=q[i*2],y=q[i*2+1],step=.5*dpr,d=distance(segments,[x,y]),gx=distance(segments,[x+step,y])-distance(segments,[x-step,y]),gy=distance(segments,[x,y+step])-distance(segments,[x,y-step]),n=Math.max(2*step,Math.hypot(gx,gy));
     distanceError=Math.max(distanceError,Math.abs(data[i*4]-d)/dpr);
     normalError=Math.max(normalError,Math.abs(data[i*4+1]-gx/n),Math.abs(data[i*4+2]-gy/n));
    }
    read.unmap();[u,queries,out,read].forEach(b=>b.destroy());
    if(distanceError>.002||normalError>.005)throw Error("Direct field disagrees with CPU reference: "+JSON.stringify({size,dpr,distanceError,normalError}));
    result.densities.push({dpr,distanceError,normalError,geometryBuilds:model.geometryBuilds,placementWrites:model.placementWrites});
   }
   samples.push(result);
  }
  if(errors.length)throw Error(errors.join(";"));
  return {samples,geometryBuilds:vectors.stats().homeGeometryBuilds,placementWrites:vectors.stats().homePlacementWrites,contourSegments:master.segments,referenceConvergence:master.deviation};
 }finally{vectors.dispose();device.destroy();}
}
