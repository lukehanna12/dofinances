// One isolated draw through the SAME existing device, linked glassPipeline,
// active Regular window endpoint and window tint function as Canvas.
// No pre-rendered glass, no CSS backdrop-filter, no extra device or loop.
export const TEMPLATE_TOPBAR_WINDOW=Object.freeze({style:"regular",active:true,scheme:"dark",tag:9,tint:Object.freeze([0,0,0,1]),referenceHeight:48});
export function templateTopbarSourceGeometry(width,heroHeight,headerHeight,iw,ih){
 const scale=Math.max(width/iw,heroHeight/ih),w=iw*scale,h=ih*scale;
 return {x:(width-w)/2,y:headerHeight+(heroHeight-h)/2,w,h,extent:[width,heroHeight+headerHeight]};
}
export function createProjectTemplateTopbar({device,format,continuous,offscreen,copyPipeline,mipPipeline,wake}){
 const bar=document.getElementById("global-menu"),canvas=document.createElement("canvas");
 canvas.id="studio-template-topbar-glass";canvas.hidden=true;canvas.setAttribute("aria-hidden","true");
 bar.prepend(canvas);
 const context=offscreen?null:canvas.getContext("webgpu");
 context?.configure({device,format,alphaMode:"premultiplied"});
 if(!context&&!offscreen){canvas.remove();return null;}
 const buffer=(bytes,uniform=false)=>device.createBuffer({size:bytes,usage:(uniform?GPUBufferUsage.UNIFORM:GPUBufferUsage.STORAGE)|GPUBufferUsage.COPY_DST});
 const globals=buffer(continuous?112:96,true),tile=buffer(80),tint=buffer(16),material=buffer(64),region=buffer(96),icons=buffer(240);
 device.queue.writeBuffer(tint,0,new Float32Array(TEMPLATE_TOPBAR_WINDOW.tint));
 device.queue.writeBuffer(material,0,new Float32Array(16));
 device.queue.writeBuffer(region,0,new Float32Array(24));
 device.queue.writeBuffer(icons,0,new Float32Array(60));
 const sourceCanvas=document.createElement("canvas");
 const image=new Image();image.decoding="async";image.addEventListener("load",wake);image.src="/assets/project-art/bootscript-holsoe-still-life.v1.webp";
 let source=null,upload=null,sourceView=null,sourceKey="",frameKey="",group=null,attachment=null;
 function releaseSource(){
  source?.destroy();upload?.destroy();source=null;upload=null;sourceView=null;sourceKey="";group=null;sourceCanvas.width=sourceCanvas.height=0;
 }
 function hide(){canvas.hidden=true;delete bar.dataset.studioTopbarGlassReady;frameKey="";releaseSource();attachment?.destroy();attachment=null;}
 function draw(encoder,{pipeline,entries,dpr,sourceDpr,audit}){
  const hero=document.querySelector('[data-project-detail="project-template"] [data-project-detail-hero]');
  if(!hero||!image.complete||!image.naturalWidth)return;
  const width=bar.clientWidth,height=bar.clientHeight,heroHeight=hero.offsetHeight;
  if(!(width>0&&height>0&&heroHeight>0))return;
  const w=Math.max(1,Math.round(width*dpr)),h=Math.max(1,Math.round(height*dpr)),extent=heroHeight+height;
  const limit=device.limits.maxTextureDimension2D;
  const density=Math.min(sourceDpr||dpr,limit/width,limit/extent);
  const sw=Math.max(1,Math.round(width*density)),sh=Math.max(1,Math.round(extent*density));
  const key=JSON.stringify([width,height,heroHeight,sw,sh,image.currentSrc]);
  if(key!==sourceKey){
   releaseSource();sourceKey=key;
   sourceCanvas.width=sw;sourceCanvas.height=sh;
   const c=sourceCanvas.getContext("2d",{alpha:false});
   const g=templateTopbarSourceGeometry(width,heroHeight,height,image.naturalWidth,image.naturalHeight);
   c.setTransform(sw/width,0,0,sh/extent,0,0);
   // The original artwork is extended behind the fixed header, not a DOM screenshot.
   c.drawImage(image,0,0,image.naturalWidth,1,g.x,0,g.w,Math.max(1,g.y));
   c.drawImage(image,g.x,g.y,g.w,g.h);
   upload=device.createTexture({size:[sw,sh],format:"rgba8unorm",usage:GPUTextureUsage.COPY_DST|GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.TEXTURE_BINDING});
   device.queue.copyExternalImageToTexture({source:sourceCanvas},{texture:upload},[sw,sh]);
   source=device.createTexture({size:[sw,sh],mipLevelCount:Math.floor(Math.log2(Math.max(sw,sh)))+1,format:"rgba16float",
    usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.STORAGE_BINDING});
   sourceView=source.createView();
   const copy=device.createBindGroup({layout:copyPipeline.getBindGroupLayout(0),entries:[{binding:0,resource:upload.createView()}]});
   const pass=encoder.beginRenderPass({label:"Project Template original artwork source",colorAttachments:[{view:source.createView({baseMipLevel:0,mipLevelCount:1}),loadOp:"clear",clearValue:[0,0,0,1],storeOp:"store"}]});
   pass.setPipeline(copyPipeline);pass.setBindGroup(0,copy);pass.draw(3);pass.end();
   for(let level=1;level<source.mipLevelCount;level++){
    const group=device.createBindGroup({layout:mipPipeline.getBindGroupLayout(0),entries:[{binding:0,resource:source.createView({baseMipLevel:level-1,mipLevelCount:1})},{binding:1,resource:source.createView({baseMipLevel:level,mipLevelCount:1})}]});
    const m=encoder.beginComputePass({label:"Project Template authored source mip "+level});m.setPipeline(mipPipeline);m.setBindGroup(0,group);m.dispatchWorkgroups(Math.ceil(Math.max(1,sw>>level)/8),Math.ceil(Math.max(1,sh>>level)/8));m.end();
   }
   frameKey="";
  }
  if(!group){
   const replacements=new Map([[1,tile],[3,tint],[5,material],[6,region],[11,icons]]);
   group=device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:entries(globals,sourceView).map(e=>replacements.has(e.binding)?{binding:e.binding,resource:{buffer:replacements.get(e.binding)}}:e)});
  }
  const next=JSON.stringify([key,w,h,dpr]);
  if(next===frameKey&&!canvas.hidden)return;
  frameKey=next;
  if(canvas.width!==w)canvas.width=w;if(canvas.height!==h)canvas.height=h;
  if(offscreen&&(!attachment||attachment.width!==w||attachment.height!==h)){
   attachment?.destroy();attachment=device.createTexture({size:[w,h],format,usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.COPY_SRC});
  }
  const t=new Float32Array(20);t.set([0,0,w,h,0,-10,0,6]);t[18]=1;device.queue.writeBuffer(tile,0,t);
  const u=new Float32Array(continuous?28:24);u.set([w,h,1,dpr]);u[7]=extent*dpr;u[17]=1;
  if(continuous){u[20]=w;u[21]=h;}
  device.queue.writeBuffer(globals,0,u);
  const draw=encoder.beginRenderPass({label:"Project Template: Canvas Regular active black tint straight strip",colorAttachments:[{view:(offscreen?attachment:context.getCurrentTexture()).createView(),loadOp:"clear",clearValue:[0,0,0,0],storeOp:"store"}]});
  draw.setPipeline(pipeline);draw.setBindGroup(0,group);draw.draw(6);draw.end();
  canvas.hidden=false;bar.dataset.studioTopbarGlassReady="canvas-window";
  audit.projectTemplateTopbar={...TEMPLATE_TOPBAR_WINDOW,shape:"infinite-horizontal-strip",source:"original project artwork, fixed cover extension",sourceSize:[sw,sh],size:[width,height],dpr,pipeline:"shared-webgpu-glassPipeline",tintStage:"Canvas window tint",frames:(audit.projectTemplateTopbar?.frames||0)+1};
 }
 return {draw,hide,invalidate(){group=null;frameKey="";},dispose(){hide();for(const b of [globals,tile,tint,material,region,icons])b.destroy();canvas.remove();}};
}
