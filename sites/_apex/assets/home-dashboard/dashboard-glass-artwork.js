/* GPU-resident original image sources for shared glass regions, never
 * screen/DOM capture. A bounded 512² source grid with real GPU mip levels
 * projects the raw artwork into the browser backdrop transport. */
import {PROJECT_SHOWCASE} from "../public-projects-catalog.js";
export const ART_SIZE=512;
export const ART_LAYERS=PROJECT_SHOWCASE.length;
const PROJECT_SLUGS=new Set(PROJECT_SHOWCASE.map(p=>p.slug));
export const REGION_FLOATS=24;
export function artworkCoverTransform(width,height,iw,ih,sx=1,sy=1,tx=0,ty=0,
 positionX=.5,positionY=.5,originX=.5,originY=.5){
 const fit=Math.max(width/iw,height/ih);
 const x=width/(iw*fit*sx),y=height/(ih*fit*sy);
 // Preserve object-fit:cover's layout crop before applying the CSS
 // transform about its chosen origin. Both GPU art passes use this UV.
 return [x,y,
   positionX*(1-x*sx)+(sx-1)*originX*x-tx/width*x,
   positionY*(1-y*sy)+(sy-1)*originY*y-ty/height*y];
}
// Rebase the same cover map from the moving hero to the fixed route
// viewport. Both display and raw optical capture use this exact map.
export function fixedArtworkUV(uv,height,heroTop,viewportTop){
 return [uv[0],uv[1],uv[2],uv[3]+(heroTop-viewportTop)/height*uv[1]];
}
// Computed object-position is a percentage pair for these authored
// cards; computed transform-origin is a pixel pair in the photo box.
// Keep the original centered default for all other cards.
export function artworkCSSAlignment(style){
 const position=String(style.objectPosition||"50% 50%").split(/\s+/);
 const origin=String(style.transformOrigin||"").split(/\s+/);
 const percent=value=>/^[-+.\d]+%$/.test(value||"")?Number.parseFloat(value)/100:.5;
 const ratio=(value,extent)=>{
   const n=Number.parseFloat(value),size=Number.parseFloat(extent);
   return Number.isFinite(n)&&size>0?n/size:.5;
 };
 return [percent(position[0]),percent(position[1]),ratio(origin[0],style.width),ratio(origin[1],style.height)];
}
// Preserve source aspect and detail up to a bounded 8 MP / 4096px texture.
// Unlike the 512² optical input, this is a display source, never a blur.
export function artworkDetailSize(width,height,limit=4096){
 const scale=Math.min(1,limit/width,limit/height,Math.sqrt(8*1024*1024/(width*height)));
 return [Math.max(1,Math.floor(width*scale)),Math.max(1,Math.floor(height*scale))];
}
export function createGlassArtworkAtlas(device,mipPipeline,wake,detailMipPipeline){
 const levels=Math.log2(ART_SIZE)+1;
 let texture=null,view=null,capacity=0,revision=0,allocations=0,galleryReserved=false;
 const slots=new Map(),layers=new Map();
 function ensureAtlas(required=1){
  if(texture&&capacity>=required)return;
  const previous=texture,oldCapacity=capacity;
  capacity=galleryReserved?ART_LAYERS:Math.min(ART_LAYERS,2**Math.ceil(Math.log2(Math.max(1,required))));
  allocations++;
  texture=device.createTexture({label:"Public artwork source layers (lazy upload)",
   size:[ART_SIZE,ART_SIZE,capacity],mipLevelCount:levels,format:"rgba16float",
   usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST|GPUTextureUsage.COPY_SRC|
     GPUTextureUsage.STORAGE_BINDING|GPUTextureUsage.RENDER_ATTACHMENT});
  view=texture.createView({dimension:"2d-array"});
  if(previous){
   // Copy every original mip and layer exactly; no resampling or re-decode.
   const encoder=device.createCommandEncoder({label:"Grow exact artwork source atlas"});
   for(let mipLevel=0;mipLevel<levels;mipLevel++){
    const side=Math.max(1,ART_SIZE>>mipLevel);
    encoder.copyTextureToTexture({texture:previous,mipLevel},{texture,mipLevel},[side,side,oldCapacity]);
   }
   device.queue.submit([encoder.finish()]);
   for(const [layer,record] of slots)if(record.detailFailed&&record.detailView)
    record.detailView=texture.createView({dimension:"2d",baseArrayLayer:layer,arrayLayerCount:1});
   previous.destroy();
  }
  revision++;
 }
 function decodedSource(card){
  const photo=card.querySelector(".project-showcase-photo");
  const source=photo?.currentSrc||photo?.getAttribute("src");
  return PROJECT_SLUGS.has(card.dataset.studioArtworkOwner||card.dataset.projectSlug)&&source&&photo.complete&&photo.naturalWidth?{photo,source}:null;
 }
 // Gallery entry reserves a stable atlas once, before any card interaction.
 // A cold dedicated project keeps its single-layer allocation until the
 // gallery is entered. Home and login still allocate no artwork storage.
 function reserveGallery(){
  if(galleryReserved)return;
  galleryReserved=true;
  ensureAtlas(ART_LAYERS);
 }
 let disposed=false,clock=0;
 const DETAIL_BUDGET=256*1024*1024;
 function releaseDetail(record){
  const view=record.detailView;
  record.detailTexture?.destroy();
  record.detailTexture=null;record.detailView=null;record.detailSize=null;record.detailBytes=0;
  return view;
 }
 function ensureDetail(record,photo,layer,directNativeSize=false){
  if(record.detailView||record.detailPending||record.detailFailed)return;
  record.detailPending=true;
  const size=artworkDetailSize(photo.naturalWidth,photo.naturalHeight,
    Math.min(4096,device.limits.maxTextureDimension2D));
  const makeBitmap=()=>createImageBitmap(photo,{resizeWidth:size[0],resizeHeight:size[1],resizeQuality:"high"});
  const direct=directNativeSize&&size[0]===photo.naturalWidth&&size[1]===photo.naturalHeight;
  // The Studio illustration is already decoded at its display dimensions.
  // Keep the exact resizing path for other artwork and a fallback if direct upload throws.
  (direct?Promise.resolve(null):makeBitmap()).then(async bitmap=>{
   let detail;
   try{
    if(disposed||slots.get(layer)!==record)return;
    const count=1+Math.floor(Math.log2(Math.max(...size)));
    detail=device.createTexture({label:"Original-aspect project artwork: "+layer,
      size,mipLevelCount:count,format:"rgba8unorm",
      usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST|
        GPUTextureUsage.STORAGE_BINDING|GPUTextureUsage.RENDER_ATTACHMENT});
    if(direct){
     try{device.queue.copyExternalImageToTexture({source:photo},{texture:detail},size);record.detailUploadMode="decoded-image";}
     catch(error){bitmap=await makeBitmap();if(disposed||slots.get(layer)!==record)return;device.queue.copyExternalImageToTexture({source:bitmap},{texture:detail},size);record.detailUploadMode="bitmap-fallback";}
    }else{device.queue.copyExternalImageToTexture({source:bitmap},{texture:detail},size);record.detailUploadMode="resized-bitmap";}
    const encoder=device.createCommandEncoder({label:"Artwork display mip chain"});
    for(let level=1;level<count;level++){
     const sub=mip=>detail.createView({baseMipLevel:mip,mipLevelCount:1});
     const group=device.createBindGroup({layout:detailMipPipeline.getBindGroupLayout(0),entries:[
       {binding:0,resource:sub(level-1)},{binding:1,resource:sub(level)}]});
     const pass=encoder.beginComputePass();pass.setPipeline(detailMipPipeline);pass.setBindGroup(0,group);
     pass.dispatchWorkgroups(Math.ceil(Math.max(1,size[0]>>level)/8),
       Math.ceil(Math.max(1,size[1]>>level)/8));pass.end();
    }
    device.queue.submit([encoder.finish()]);
    record.detailTexture=detail;record.detailView=detail.createView();record.detailSize=size;
    record.detailBytes=Math.ceil(size[0]*size[1]*4*4/3);
    detail=null;record.detailUse=++clock;
   }finally{detail?.destroy();bitmap?.close();}
  }).catch(error=>{
   // Keep the same single-fragment ownership if a display upload fails.
   if(disposed||slots.get(layer)!==record)return;
   record.detailFailed=true;record.detailView=texture.createView({dimension:"2d",baseArrayLayer:layer,arrayLayerCount:1});
   record.detailSize=[ART_SIZE,ART_SIZE];record.detailBytes=0;
   console.warn("Project artwork detail source",String(error));
  }).finally(()=>{record.detailPending=false;wake();});
 }
 function sync(card,needsDetail=false,gpuArtwork=true){
  const decoded=decodedSource(card);
  if(!decoded)return null;
  const {photo,source}=decoded,slug=card.dataset.studioArtworkOwner||card.dataset.projectSlug;
  let layer=layers.get(slug);
  if(layer===undefined){layer=layers.size;ensureAtlas(layer+1);layers.set(slug,layer);}
  else ensureAtlas(layer+1);
  let record=slots.get(layer);
  if(record?.source!==source){
   if(record)releaseDetail(record);
   record={source,ready:false,failed:false,detailUse:0,detailBytes:0};
   slots.set(layer,record);
   card.removeAttribute("data-project-art-gpu-ready");
   createImageBitmap(photo,{resizeWidth:ART_SIZE,resizeHeight:ART_SIZE,resizeQuality:"high"}).then(bitmap=>{
    try{
     if(disposed||slots.get(layer)!==record)return;
     device.queue.copyExternalImageToTexture({source:bitmap},
      {texture,origin:[0,0,layer]},[ART_SIZE,ART_SIZE,1]);
     const encoder=device.createCommandEncoder({label:"Original project artwork mip chain"});
     for(let level=1;level<levels;level++){
      const sub=(mip)=>texture.createView({dimension:"2d",baseArrayLayer:layer,arrayLayerCount:1,baseMipLevel:mip,mipLevelCount:1});
      const group=device.createBindGroup({layout:mipPipeline.getBindGroupLayout(0),entries:[
       {binding:0,resource:sub(level-1)},{binding:1,resource:sub(level)}]});
      const pass=encoder.beginComputePass();pass.setPipeline(mipPipeline);pass.setBindGroup(0,group);
      const size=Math.max(1,ART_SIZE>>level);pass.dispatchWorkgroups(Math.ceil(size/8),Math.ceil(size/8));pass.end();
     }
     device.queue.submit([encoder.finish()]);
     record.ready=true;record.revision=++revision;wake();
    }finally{bitmap.close();}
   }).catch(error=>{record.failed=true;console.warn("Project artwork GPU source",String(error));wake();});
  }
  // Both uploads consume the same decoded source. Prepare the original
  // display texture concurrently with the optical mip atlas, not after it.
  if(gpuArtwork&&needsDetail){
   record.detailUse=++clock;
   ensureDetail(record,photo,layer,card.dataset.studioArtworkOwner==="bootscript"&&source.endsWith("/bootscript-holsoe-still-life.v1.webp"));
  }
  if(!record.ready)return null;
  if(gpuArtwork&&needsDetail&&!record.detailView){
   card.removeAttribute("data-project-art-gpu-ready");return null;
  }
  if(!gpuArtwork||record.detailView){
   if(!card.hasAttribute("data-project-art-gpu-ready"))card.setAttribute("data-project-art-gpu-ready","");
  }else card.removeAttribute("data-project-art-gpu-ready");
  return {layer,photo,source,detailView:record.detailView,detailSize:record.detailSize,detailUploadMode:record.detailUploadMode};
 }
 function trimDetails(used){
  const released=[];
  let total=[...slots.values()].reduce((sum,r)=>sum+(r.detailBytes||0),0);
  for(const record of [...slots.values()].sort((a,b)=>a.detailUse-b.detailUse)){
   if(total<=DETAIL_BUDGET)break;
   if(!record.detailTexture||used.has(record.detailView)||record.detailPending)continue;
   // Do not evict a newly requested source while its reveal starts.
   if(clock-record.detailUse<2)continue;
   total-=record.detailBytes;released.push(releaseDetail(record));
  }
  return released;
 }
 const texels=Array.from({length:levels},(_,level)=>Math.max(1,ART_SIZE>>level)**2).reduce((a,b)=>a+b,0);
 return {get view(){ensureAtlas();return view;},get galleryReserved(){return galleryReserved;},reserveGallery,sync,trimDetails,
  layerRevision(layer){return slots.get(layer)?.revision||0;},
  stats(){return {capacity,allocations,assigned:layers.size,galleryReserved,opticalBytes:texels*capacity*8,detailBytes:[...slots.values()].reduce((n,r)=>n+(r.detailBytes||0),0)};},dispose(){
  disposed=true;for(const r of slots.values())releaseDetail(r);texture?.destroy();slots.clear();layers.clear();
 }};
}
