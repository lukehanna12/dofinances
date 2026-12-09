import {makeLayoutData} from "./home-dashboard/dashboard-renderer-layout.js";
// One isolated draw through the SAME existing device, linked glassPipeline,
// active Regular window endpoint and window tint function as Canvas.
// No pre-rendered glass, no CSS backdrop-filter, no extra device or loop.
export const TEMPLATE_TOPBAR_WINDOW=Object.freeze({style:"regular",active:true,scheme:"light",tag:10,tint:Object.freeze([0,0,0,1]),referenceHeight:48});
export function templateTopbarSourceGeometry(width,heroHeight,headerHeight,iw,ih){
 const scale=Math.max(width/iw,heroHeight/ih),w=iw*scale,h=ih*scale;
 return {x:(width-w)/2,y:headerHeight+(heroHeight-h)/2,w,h,extent:[width,heroHeight+headerHeight]};
}
export function paintTemplateTopbarSource(canvas,image,width,heroHeight,height,sw,sh){
 canvas.width=sw;canvas.height=sh;
 const c=canvas.getContext("2d",{alpha:false,willReadFrequently:true});
 const g=templateTopbarSourceGeometry(width,heroHeight,height,image.naturalWidth,image.naturalHeight);
 c.setTransform(sw/width,0,0,sh/(heroHeight+height),0,0);
 c.drawImage(image,0,0,image.naturalWidth,1,g.x,0,g.w,Math.max(1,g.y));
 c.drawImage(image,g.x,g.y,g.w,g.h);
 return c;
}
export function createProjectTemplateTopbar({device,format,continuous,offscreen,copyPipeline,displayCopyPipeline,mipPipeline,wake}){
 const bar=document.getElementById("global-menu"),canvas=document.createElement("canvas");
 canvas.id="studio-template-topbar-glass";canvas.hidden=true;canvas.setAttribute("aria-hidden","true");
 bar.prepend(canvas);
 const context=offscreen?null:canvas.getContext("webgpu");
 context?.configure({device,format,alphaMode:"premultiplied"});
 if(!context&&!offscreen){canvas.remove();return null;}
 const buffer=(bytes,uniform=false)=>device.createBuffer({size:bytes,usage:(uniform?GPUBufferUsage.UNIFORM:GPUBufferUsage.STORAGE)|GPUBufferUsage.COPY_DST});
 const globals=buffer(continuous?112:96,true),tile=buffer(80),tint=buffer(16),material=buffer(64),region=buffer(96),icons=buffer(240);
 device.queue.writeBuffer(tint,0,new Float32Array(TEMPLATE_TOPBAR_WINDOW.tint));
 const headerMaterial=new Float32Array(16);headerMaterial[0]=1;device.queue.writeBuffer(material,0,headerMaterial);
 const headerRegion=new Float32Array(24);headerRegion[19]=TEMPLATE_TOPBAR_WINDOW.tag;
 device.queue.writeBuffer(icons,0,new Float32Array(60));
 // Two original Projects Clear control instances, using the actual CSS
 // dimensions and live morph geometry. Their source is the completed header,
 // not the original painting nor an approximation of the header pigment.
 const searchGlobals=buffer(continuous?112:96,true),searchTiles=buffer(160),searchTints=buffer(32),searchMaterial=buffer(128),searchRegions=buffer(192),searchIcons=buffer(480);
 device.queue.writeBuffer(searchTints,0,new Float32Array(8));
 device.queue.writeBuffer(searchMaterial,0,new Float32Array(32));
 const sr=new Float32Array(48);sr[19]=sr[43]=1;device.queue.writeBuffer(searchRegions,0,sr);
 device.queue.writeBuffer(searchIcons,0,new Float32Array(120));
 let headerSource=null,headerView=null,headerCopy=null,searchGroup=null,headerKey="";
 function releaseHeader(){headerSource?.destroy();headerSource=null;headerView=null;headerCopy=null;searchGroup=null;headerKey="";}
 function buildMips(encoder,texture){
  for(let level=1;level<texture.mipLevelCount;level++){
   const g=device.createBindGroup({layout:mipPipeline.getBindGroupLayout(0),entries:[{binding:0,resource:texture.createView({baseMipLevel:level-1,mipLevelCount:1})},{binding:1,resource:texture.createView({baseMipLevel:level,mipLevelCount:1})}]});
   const m=encoder.beginComputePass({label:"Completed glass header mip "+level});m.setPipeline(mipPipeline);m.setBindGroup(0,g);
   m.dispatchWorkgroups(Math.ceil(Math.max(1,texture.width>>level)/8),Math.ceil(Math.max(1,texture.height>>level)/8));m.end();
  }
 }
 const sourceCanvas=document.createElement("canvas");
 const image=new Image();image.decoding="async";image.addEventListener("load",wake);image.src="/assets/project-art/bootscript-holsoe-still-life.v1.webp";
 let source=null,upload=null,sourceView=null,sourceKey="",frameKey="",group=null,attachment=null,lastPipeline=null,readbackKey="";
 function releaseSource(){
  releaseHeader();source?.destroy();upload?.destroy();source=null;upload=null;sourceView=null;sourceKey="";group=null;sourceCanvas.width=sourceCanvas.height=0;
 }
 function hide(){canvas.hidden=true;delete bar.dataset.studioTopbarGlassReady;delete bar.dataset.studioTopbarSearchReady;frameKey="";readbackKey="";releaseSource();attachment?.destroy();attachment=null;}
 function draw(encoder,{pipeline,compositePipeline,entries,dpr,sourceDpr,audit}){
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
   paintTemplateTopbarSource(sourceCanvas,image,width,heroHeight,height,sw,sh);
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
  if(lastPipeline!==compositePipeline){lastPipeline=compositePipeline;group=null;searchGroup=null;headerKey="";frameKey="";}
  if(!group){
   const replacements=new Map([[1,tile],[3,tint],[5,material],[6,region],[11,icons]]);
   group=device.createBindGroup({layout:compositePipeline.getBindGroupLayout(0),entries:entries(globals,sourceView).map(e=>replacements.has(e.binding)?{binding:e.binding,resource:{buffer:replacements.get(e.binding)}}:e)});
  }
  const wrap=bar.querySelector(".studio-template-search"),controls=[wrap?.querySelector(".public-projects-search-field"),wrap?.querySelector(".public-projects-search-button")];
  const searchData=new Float32Array(40),barRect=bar.getBoundingClientRect();
  let count=0;
  controls.forEach((node,i)=>{
   if(!node)return;
   const style=getComputedStyle(node),rect=node.getBoundingClientRect(),opacity=Number(style.opacity);
   if(rect.width<.5||rect.height<.5||opacity<=.001)return;
   const p=i*20,lanes=makeLayoutData(node,dpr,barRect.top,{style,rect});
   searchData.set(lanes,p);searchData[p]-=barRect.left*dpr;searchData[p+5]=-2;
   searchData[p+12]=node.matches(":hover")?1:0;searchData[p+13]=node.matches(":active")?1:0;
   searchData[p+18]=opacity;count++;
  });
  // Do not spin a second renderer loop. Wake the existing frame scheduler
  // only while the original CSS field/radius/glyph transitions are running.
  if(wrap?.getAnimations({subtree:true}).some(a=>a.playState==="running"))wake();
  const geometryKey=JSON.stringify([key,w,h,dpr]);
  const next=JSON.stringify([geometryKey,...searchData]);
  if(next===frameKey&&!canvas.hidden)return;
  frameKey=next;
  if(canvas.width!==w)canvas.width=w;if(canvas.height!==h)canvas.height=h;
  if(offscreen&&(!attachment||attachment.width!==w||attachment.height!==h)){
   attachment?.destroy();attachment=device.createTexture({size:[w,h],format,usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.COPY_SRC});
  }
  const t=new Float32Array(20);t.set([0,0,w,h,0,-10,0,6]);t[18]=1;device.queue.writeBuffer(tile,0,t);
  headerRegion[12]=height/TEMPLATE_TOPBAR_WINDOW.referenceHeight;device.queue.writeBuffer(region,0,headerRegion);
  const u=new Float32Array(continuous?28:24);u.set([w,h,1,dpr]);u[7]=extent*dpr;u[17]=1;
  if(continuous){u[20]=w;u[21]=h;}
  device.queue.writeBuffer(globals,0,u);
  if(!headerSource||headerSource.width!==w||headerSource.height!==h){
   releaseHeader();
   headerSource=device.createTexture({size:[w,h],mipLevelCount:Math.floor(Math.log2(Math.max(w,h)))+1,format:"rgba16float",
    usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.STORAGE_BINDING});
   headerView=headerSource.createView();
   headerCopy=device.createBindGroup({layout:displayCopyPipeline.getBindGroupLayout(0),entries:[{binding:0,resource:headerSource.createView({baseMipLevel:0,mipLevelCount:1})}]});
  }
  if(headerKey!==geometryKey){
   const pass=encoder.beginRenderPass({label:"Project Template: Canvas Regular active black tint straight strip",colorAttachments:[{view:headerSource.createView({baseMipLevel:0,mipLevelCount:1}),loadOp:"clear",clearValue:[0,0,0,1],storeOp:"store"}]});
   pass.setPipeline(compositePipeline);pass.setBindGroup(0,group);pass.draw(6);pass.end();
   buildMips(encoder,headerSource);headerKey=geometryKey;
  }
  if(!searchGroup){
   const replacements=new Map([[1,searchTiles],[3,searchTints],[5,searchMaterial],[6,searchRegions],[11,searchIcons]]);
   searchGroup=device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:entries(searchGlobals,headerView).map(e=>replacements.has(e.binding)?{binding:e.binding,resource:{buffer:replacements.get(e.binding)}}:e)});
  }
  const su=new Float32Array(continuous?28:24);su.set([w,h,1,dpr]);su[17]=1;if(continuous){su[20]=w;su[21]=h;}
  device.queue.writeBuffer(searchGlobals,0,su);device.queue.writeBuffer(searchTiles,0,searchData);
  const draw=encoder.beginRenderPass({label:"Project Template header and original Projects search glass",colorAttachments:[{view:(offscreen?attachment:context.getCurrentTexture()).createView(),loadOp:"clear",clearValue:[0,0,0,0],storeOp:"store"}]});
  draw.setPipeline(displayCopyPipeline);draw.setBindGroup(0,headerCopy);draw.draw(3);
  if(count){draw.setPipeline(pipeline);draw.setBindGroup(0,searchGroup);draw.draw(6,2);}
  draw.end();
  if(offscreen&&readbackKey!==geometryKey){
   readbackKey=geometryKey;
   const sample=device.createBuffer({size:256*h,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
   encoder.copyTextureToBuffer({texture:attachment,origin:[Math.floor(w*.5),0]},{buffer:sample,bytesPerRow:256,rowsPerImage:h},[1,h]);
   queueMicrotask(()=>sample.mapAsync(GPUMapMode.READ).then(()=>{
    const bytes=new Uint8Array(sample.getMappedRange()),rows=Array.from({length:h},(_,y)=>Array.from(bytes.subarray(y*256,y*256+4)));
    audit.projectTemplateHeaderReadback={rows,format};sample.unmap();sample.destroy();
   },error=>{sample.destroy();audit.projectTemplateHeaderReadbackError=String(error);}));
  }
  canvas.hidden=false;bar.dataset.studioTopbarGlassReady="canvas-window";
  if(count)bar.dataset.studioTopbarSearchReady="shared-projects-glass";else delete bar.dataset.studioTopbarSearchReady;
  audit.projectTemplateSearch=count?{pipeline:"shared-webgpu-glassPipeline",material:"public-projects-clear",source:"completed header mip chain",instances:count}:null;
  audit.projectTemplateTopbar={...TEMPLATE_TOPBAR_WINDOW,shape:"infinite-horizontal-strip",source:"original project artwork, fixed cover extension",sourceSize:[sw,sh],size:[width,height],dpr,pipeline:"shared-webgpu-glassPipeline",tintStage:"Canvas window tint",frames:(audit.projectTemplateTopbar?.frames||0)+1};
 }
 return {draw,hide,invalidate(){group=null;searchGroup=null;},dispose(){hide();for(const b of [globals,tile,tint,material,region,icons,searchGlobals,searchTiles,searchTints,searchMaterial,searchRegions,searchIcons])b.destroy();canvas.remove();}};
}
