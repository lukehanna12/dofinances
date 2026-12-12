import {makeLayoutData} from "./home-dashboard/dashboard-renderer-layout.js";
// The navigation background is ordinary black CSS. This auxiliary pass
// renders the original Projects Clear glass search controls and docked navigation buttons.
export function createProjectTemplateTopbar({device,format,continuous,offscreen,mipPipeline,wake}){
 const bar=document.getElementById("global-menu"),canvas=document.createElement("canvas");
 canvas.id="studio-template-search-glass";canvas.hidden=true;canvas.setAttribute("aria-hidden","true");
 bar.prepend(canvas);
 const context=offscreen?null:canvas.getContext("webgpu");
 context?.configure({device,format,alphaMode:"premultiplied"});
 if(!context&&!offscreen){canvas.remove();return null;}
 const buffer=(bytes,uniform=false)=>device.createBuffer({size:bytes,usage:(uniform?GPUBufferUsage.UNIFORM:GPUBufferUsage.STORAGE)|GPUBufferUsage.COPY_DST});
 const capacity=4,searchGlobals=buffer(continuous?112:96,true),searchTiles=buffer(capacity*80),searchTints=buffer(capacity*16),searchMaterial=buffer(capacity*64),searchRegions=buffer(capacity*96),searchIcons=buffer(capacity*240);
 device.queue.writeBuffer(searchTints,0,new Float32Array(capacity*4));
 device.queue.writeBuffer(searchMaterial,0,new Float32Array(capacity*16));
 const sr=new Float32Array(capacity*24);for(let i=0;i<capacity;i++)sr[i*24+19]=1;device.queue.writeBuffer(searchRegions,0,sr);
 device.queue.writeBuffer(searchIcons,0,new Float32Array(capacity*60));
 let source=null,searchGroup=null,attachment=null,frameKey="",lastPipeline=null,readbackKey="";
 function releaseSource(){source?.destroy();source=null;searchGroup=null;}
 function hide(){canvas.hidden=true;delete bar.dataset.studioTopbarSearchReady;frameKey="";readbackKey="";releaseSource();attachment?.destroy();attachment=null;}
 function draw(encoder,{pipeline,entries,dpr,audit,framePath}){
  const width=bar.clientWidth,height=bar.clientHeight;
  if(!(width>0&&height>0))return;
  const w=Math.max(1,Math.round(width*dpr)),h=Math.max(1,Math.round(height*dpr));
  if(lastPipeline!==pipeline){lastPipeline=pipeline;searchGroup=null;frameKey="";}
  const wrap=bar.querySelector(".studio-template-search"),controls=[wrap?.querySelector(".public-projects-search-field"),wrap?.querySelector(".public-projects-search-button"),bar.querySelector("[data-studio-template-dock-back]"),bar.querySelector("[data-studio-template-dock-github]")];
  const searchData=new Float32Array(capacity*20),barRect=bar.getBoundingClientRect();
  let count=0;
  controls.forEach((node,i)=>{
   if(!node)return;
   const style=getComputedStyle(node),rect=node.getBoundingClientRect(),opacity=Number(style.opacity);
   if(node.hidden||style.visibility==="hidden"||rect.width<.5||rect.height<.5||opacity<=.001)return;
   const p=i*20,lanes=makeLayoutData(node,dpr,barRect.top,{style,rect});
   searchData.set(lanes,p);searchData[p]-=barRect.left*dpr;searchData[p+5]=-2;
   searchData[p+12]=node.matches(":hover")?1:0;searchData[p+13]=node.matches(":active")?1:0;
   searchData[p+18]=opacity;count++;
  });
  if(!count){hide();return;}
  if(bar.getAnimations({subtree:true}).some(a=>a.playState==="running")||document.querySelector("[data-project-detail-back]")?.getAnimations().some(a=>a.playState==="running"))wake();
  const geometryKey=JSON.stringify([w,h,dpr]),next=JSON.stringify([geometryKey,...searchData]);
  if(next===frameKey&&!canvas.hidden)return;
  frameKey=next;
  if(canvas.width!==w)canvas.width=w;if(canvas.height!==h)canvas.height=h;
  canvas.hidden=false;
  if(offscreen&&(!attachment||attachment.width!==w||attachment.height!==h)){
   attachment?.destroy();attachment=device.createTexture({size:[w,h],format,usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.COPY_SRC});
  }
  // Constant opaque black is the actual CSS substrate. A single texel is
  // sufficient for every sample and LOD; no header optical surface exists.
  if(!source){
   source=device.createTexture({size:[1,1],format:"rgba16float",usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.RENDER_ATTACHMENT});
   const clear=encoder.beginRenderPass({label:"Solid black search substrate",colorAttachments:[{view:source.createView(),loadOp:"clear",clearValue:[0,0,0,1],storeOp:"store"}]});clear.end();
  }
  if(!searchGroup){
   const replacements=new Map([[1,searchTiles],[3,searchTints],[5,searchMaterial],[6,searchRegions],[11,searchIcons]]);
   searchGroup=device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:entries(searchGlobals,source.createView()).map(e=>replacements.has(e.binding)?{binding:e.binding,resource:{buffer:replacements.get(e.binding)}}:e)});
  }
  const su=new Float32Array(continuous?28:24);su.set([w,h,1,dpr]);su[17]=1;if(continuous){su[20]=w;su[21]=h;}
  device.queue.writeBuffer(searchGlobals,0,su);device.queue.writeBuffer(searchTiles,0,searchData);
  const draw=encoder.beginRenderPass({label:"Project Template search Clear glass only",colorAttachments:[{view:(offscreen?attachment:context.getCurrentTexture()).createView(),loadOp:"clear",clearValue:[0,0,0,1],storeOp:"store"}]});
  draw.setPipeline(pipeline);draw.setBindGroup(0,searchGroup);draw.draw(6,capacity);draw.end();
  if(offscreen&&readbackKey!==geometryKey){
   readbackKey=geometryKey;
   const sample=device.createBuffer({size:256*h,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
   encoder.copyTextureToBuffer({texture:attachment,origin:[Math.floor(w*.5),0]},{buffer:sample,bytesPerRow:256,rowsPerImage:h},[1,h]);
   queueMicrotask(()=>sample.mapAsync(GPUMapMode.READ).then(()=>{
    const bytes=new Uint8Array(sample.getMappedRange()),rows=Array.from({length:h},(_,y)=>Array.from(bytes.subarray(y*256,y*256+4)));
    audit.projectTemplateHeaderReadback={rows,format};sample.unmap();sample.destroy();
   },error=>{sample.destroy();audit.projectTemplateHeaderReadbackError=String(error);}));
  }
  canvas.hidden=false;bar.dataset.studioTopbarSearchReady="shared-projects-glass";
  audit.projectTemplateSearch={pipeline:"shared-webgpu-glassPipeline",material:"public-projects-clear",source:"solid black CSS substrate",instances:count,framePath,frames:(audit.projectTemplateSearch?.frames||0)+1};
 }
 return {draw,hide,invalidate(){searchGroup=null;frameKey="";},dispose(){hide();for(const b of [searchGlobals,searchTiles,searchTints,searchMaterial,searchRegions,searchIcons])b.destroy();canvas.remove();}};
}
