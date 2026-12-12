// Studio-only destination-sampled browser glyph adapter. The browser shapes
// the font at the actual visible pixel footprint (including CSS transforms).
// No full-word bitmap is required, even when its logical extent is enormous.
import {distanceTo} from "./home-dashboard/dashboard-glass-silhouette.js";

export function clockScreenRegion(rect,naturalWidth,naturalHeight,inkBounds,dpr,scale,sceneTop,viewportWidth,viewportHeight,limit){
 const density=dpr*scale;
 if(![naturalWidth,naturalHeight,dpr,scale,viewportWidth,viewportHeight,limit].every(x=>Number.isFinite(x)&&x>0))throw RangeError("Invalid clock screen geometry");
 const origin=[rect.left*dpr,(rect.top-sceneTop)*dpr];
 // Match the native 24 logical point optical domain, with a derivative guard.
 const halo=Math.ceil(26*dpr)+3;
 const ink=Array.isArray(inkBounds)?inkBounds:[0,0,inkBounds,naturalHeight];
 const shift=[Math.min(0,ink[0])*density-1,Math.min(0,ink[1])*density-1];
 const extent=[Math.max(naturalWidth,ink[2])*density-shift[0]+1,Math.max(naturalHeight,ink[3])*density-shift[1]+1];
 const left=Math.max(Math.floor(origin[0]+shift[0]),-halo),top=Math.max(Math.floor(origin[1]+shift[1]),-halo);
 const right=Math.min(Math.ceil(origin[0]+shift[0]+extent[0]),viewportWidth+halo),bottom=Math.min(Math.ceil(origin[1]+shift[1]+extent[1]),viewportHeight+halo);
 if(right<=left||bottom<=top)return null;
 const width=right-left,height=bottom-top;
 if(width>limit||height>limit)throw RangeError("Visible clock region exceeds GPU limit");
 return {width,height,offset:[left-origin[0],top-origin[1]],pixelOrigin:[left,top],shift,extent,origin,density};
}
export function screenClockField(alpha,w,h,dpr){
 if(alpha.length!==w*h)throw RangeError("Invalid screen alpha");
 const outside=distanceTo(alpha,w,h,false),inside=distanceTo(alpha,w,h,true);
 const sd=new Float32Array(w*h),out=new Float32Array(w*h*4),limit=26*dpr;
 for(let i=0;i<sd.length;i++){
  const a=alpha[i],d=a>0&&a<255?.5-a/255:a>=128?-(Math.sqrt(outside[i])-.5):Math.sqrt(inside[i])-.5;
  sd[i]=Math.max(-limit,Math.min(limit,d));
 }
 for(let y=0;y<h;y++){
  const row=y*w,above=Math.max(0,y-1)*w,below=Math.min(h-1,y+1)*w;
  for(let x=0;x<w;x++){
   const i=row+x,p=i*4;
   const gx=(sd[row+Math.min(w-1,x+1)]-sd[row+Math.max(0,x-1)])*.5;
   const gy=(sd[below+x]-sd[above+x])*.5;
   out[p]=sd[i];out[p+3]=alpha[i]/255;
   // The initialized zero normals are exact on a flat/clamped field.
   if(gx===0&&gy===0)continue;
   const n=Math.hypot(gx,gy),inv=n>1e-6?1/n:0;
   out[p+1]=gx*inv;out[p+2]=gy*inv;
  }
 }
 return out;
}
function configureFont(ctx,style){
 ctx.font=style.fontStyle+" "+style.fontWeight+" "+style.fontSize+" "+style.fontFamily;
 ctx.direction=style.direction||"ltr";ctx.textAlign=style.direction==="rtl"?"right":"left";ctx.textBaseline="alphabetic";
 if("letterSpacing" in ctx)ctx.letterSpacing=style.letterSpacing==="normal"?"0px":style.letterSpacing;
 if("fontKerning" in ctx)ctx.fontKerning=style.fontKerning||"auto";
}
// Mixed-font titles use the actual line boxes and actual computed fonts.
// Retain normal glyph advances, not an anisotropic transform. Existing
// single-font vector and raster paths are untouched.
export function mixedClockLines(owner,rect,w,h){
 if(!owner.closest('[data-project-detail="project-template"]')||!owner.hasAttribute("data-project-detail-clock"))return null;
 const sx=rect.width/w,sy=rect.height/h;
 if(!(sx>0&&sy>0))return null;
 return [...owner.querySelectorAll(".project-showcase-title-line")].map(node=>{
  const r=node.getBoundingClientRect(),s=getComputedStyle(node);
  return {line:node.textContent,x:(r.left-rect.left)/sx,top:(r.top-rect.top)/sy,height:r.height/sy,
   style:{fontStyle:s.fontStyle,fontWeight:s.fontWeight,fontSize:s.fontSize,fontFamily:s.fontFamily,direction:s.direction,letterSpacing:s.letterSpacing,fontKerning:s.fontKerning}};
 });
}
function linePositions(ctx,text,style,naturalWidth,naturalHeight,mixed=null){
 if(mixed)return mixed.map(({line,x,top,height,style:s})=>{
  configureFont(ctx,s);
  const m=ctx.measureText(line),a=m.fontBoundingBoxAscent||m.actualBoundingBoxAscent||0,b=m.fontBoundingBoxDescent||m.actualBoundingBoxDescent||0;
  return {line,m,x,y:top+(height-a-b)*.5+a,style:s};
 });

 const grid=Number(style.getPropertyValue("--canvas-grid"))||1;
 if(grid>1){
  const m=ctx.measureText(text),a=m.fontBoundingBoxAscent||m.actualBoundingBoxAscent||0,b=m.fontBoundingBoxDescent||m.actualBoundingBoxDescent||0;
  const gx=parseFloat(style.columnGap)||0,gy=parseFloat(style.rowGap)||0;
  const w=(naturalWidth-gx*(grid-1))/grid,h=(naturalHeight-gy*(grid-1))/grid;
  return Array.from({length:grid*grid},(_,i)=>({
   line:text,m,x:(i%grid)*(w+gx)+(w-m.width)/2+(style.direction==="rtl"?m.width:0),
   y:Math.floor(i/grid)*(h+gy)+(h-a-b)/2+a
  }));
 }

 const lines=text.split("\n"),lineHeight=naturalHeight/lines.length;
 return lines.map((line,i)=>{const m=ctx.measureText(line),a=m.fontBoundingBoxAscent||m.actualBoundingBoxAscent||0,b=m.fontBoundingBoxDescent||m.actualBoundingBoxDescent||0;
 return {line,m,x:style.direction==="rtl"?naturalWidth:0,y:(lineHeight-a-b)*.5+a+i*lineHeight};});
}
function clockInkBounds(text,style,w,h,mixed=null){
 const ctx=document.createElement("canvas").getContext("2d");if(!ctx)return [0,0,w,h];configureFont(ctx,style);
 const pad=style.getPropertyValue("--studio-embolden")==="1"?parseFloat(style.fontSize)*.0175:0;
 const lines=linePositions(ctx,text,style,w,h,mixed);
 return [Math.min(0,...lines.map(({m,x})=>x-m.actualBoundingBoxLeft-pad)),Math.min(0,...lines.map(({m,y})=>y-m.actualBoundingBoxAscent-pad)),
 Math.max(w,...lines.map(({m,x})=>x+m.actualBoundingBoxRight+pad)),Math.max(h,...lines.map(({m,y})=>y+m.actualBoundingBoxDescent+pad))];
}
export function rasterScreenClock(text,style,region,naturalWidth,naturalHeight,dpr,vector=false,mixed=null,shapePath=null){
 const {width,height,offset,density}=region,canvas=document.createElement("canvas");
 canvas.width=width;canvas.height=height;
 const ctx=canvas.getContext("2d",{willReadFrequently:true});if(!ctx)throw Error("Clock glyph raster unavailable");
 try{
  if(region.affine){const [a,b,c,d,e,f]=region.affine;ctx.setTransform(a,b,c,d,e-offset[0],f-offset[1]);}else ctx.setTransform(density,0,0,density,-offset[0],-offset[1]);
  configureFont(ctx,style);
  ctx.fillStyle="#fff";ctx.strokeStyle="#fff";ctx.lineJoin="round";
  if(shapePath)ctx.fill(new Path2D(shapePath));
  else for(const {line,x,y,style:lineStyle} of linePositions(ctx,text,style,naturalWidth,naturalHeight,mixed)){
   if(lineStyle)configureFont(ctx,lineStyle);
   if(style.getPropertyValue("--studio-embolden")==="1"){ctx.lineWidth=parseFloat(style.fontSize)*.035;ctx.strokeText(line,x,y);}
   ctx.fillText(line,x,y);
   if(style.getPropertyValue("--canvas-underline")==="1"){
    const metrics=ctx.measureText(line),size=parseFloat(style.fontSize),left=style.direction==="rtl"?x-metrics.width:x;
    ctx.fillRect(left,y+size*.10,metrics.width,Math.max(.5,size*.055));
   }
  }
  const rgba=ctx.getImageData(0,0,width,height).data,alpha=new Uint8Array(width*height);let filled=0;
  for(let i=0;i<alpha.length;i++){alpha[i]=rgba[i*4+3];if(alpha[i])filled++;}
  return {pixels:vector?alpha:screenClockField(alpha,width,height,dpr),filled};
 }finally{canvas.width=canvas.height=0;}
}
// Keep small interactive clocks' allocations across exact sample-size
// changes. The shader uses the current logical sample rectangle, never the
// padded allocation. Limit retained memory after an extreme lab size change.
export function studioClockTextureExtent(width,height,format,previous,limit,reusable){
 if(!reusable)return [width,height];
 const old=previous?.format===format?previous.texture:null;
 if(old&&old.width>=width&&old.height>=height&&old.width*old.height<=4*width*height)return [old.width,old.height];
 const grow=n=>Math.min(limit,Math.ceil(n/64)*64);
 return [grow(width),grow(height)];
}
export function affineClockRegion(rect,w,h,ink,dpr,scale,sceneTop,viewportWidth,viewportHeight,limit,m){
 const a=m.a*dpr,b=m.b*dpr,c=m.c*dpr,d=m.d*dpr;
 const x=rect.width*dpr/2-a*w/2-c*h/2,y=rect.height*dpr/2-b*w/2-d*h/2;
 const corners=[[ink[0],ink[1]],[ink[2],ink[1]],[ink[0],ink[3]],[ink[2],ink[3]]].map(([u,v])=>[a*u+c*v+x,b*u+d*v+y]);
 const origin=[rect.left*dpr,(rect.top-sceneTop)*dpr],shift=[Math.min(0,...corners.map(p=>p[0]))-1,Math.min(0,...corners.map(p=>p[1]))-1];
 const extent=[Math.max(rect.width*dpr,...corners.map(p=>p[0]))-shift[0]+1,Math.max(rect.height*dpr,...corners.map(p=>p[1]))-shift[1]+1],halo=Math.ceil(26*dpr)+3;
 const left=Math.max(Math.floor(origin[0]+shift[0]),-halo),top=Math.max(Math.floor(origin[1]+shift[1]),-halo),right=Math.min(Math.ceil(origin[0]+shift[0]+extent[0]),viewportWidth+halo),bottom=Math.min(Math.ceil(origin[1]+shift[1]+extent[1]),viewportHeight+halo);
 if(right<=left||bottom<=top)return null;const width=right-left,height=bottom-top;if(width>limit||height>limit)throw RangeError("Visible affine clock region exceeds GPU limit");
 return {width,height,offset:[left-origin[0],top-origin[1]],pixelOrigin:[left,top],shift,extent,origin,density:dpr*scale,affine:[a,b,c,d,x,y]};
}
export function makeStudioScreenClock(device,owner,previous,{dpr,scale,sceneTop,physicalWidth,physicalHeight,continuous,geometry}){
 const style=geometry?.style||getComputedStyle(owner),rect=geometry?.rect||owner.getBoundingClientRect(),detail=owner.hasAttribute("data-project-detail-clock"),text=detail?[...owner.querySelectorAll(".project-showcase-title-line")].map(n=>n.textContent).join("\n"):owner.dataset.canvasText??owner.textContent;
 const naturalWidth=parseFloat(style.width),naturalHeight=parseFloat(style.height);
 const shape=owner.dataset.canvasShape,shapePath=shape&&shape!=="text"?owner.dataset.canvasShapePath:null;
 if((shape&&shape!=="text"?!shapePath:!text.trim())||!(naturalWidth>0&&naturalHeight>0))return null;
 const mixed=detail?mixedClockLines(owner,rect,naturalWidth,naturalHeight):null;
 const logicalKey=JSON.stringify([shapePath??text,naturalWidth,naturalHeight,mixed,style.fontFamily,style.fontSize,style.fontWeight,style.fontStyle,style.letterSpacing,style.lineHeight,style.direction,style.fontKerning,style.getPropertyValue("--studio-embolden"),style.getPropertyValue("--canvas-grid"),style.getPropertyValue("--canvas-underline"),style.columnGap,style.rowGap,document.fonts?.status]);
 const ink=previous?.logicalKey===logicalKey?previous.ink:shapePath?[0,0,naturalWidth,naturalHeight]:clockInkBounds(text,style,naturalWidth,naturalHeight,mixed);
 const affine=owner.dataset.canvasAffine==="true";
 const region=affine?affineClockRegion(rect,naturalWidth,naturalHeight,ink,dpr,scale,sceneTop,physicalWidth,physicalHeight,device.limits.maxTextureDimension2D,new DOMMatrixReadOnly(style.transform)):clockScreenRegion(rect,naturalWidth,naturalHeight,ink,dpr,scale,sceneTop,physicalWidth,physicalHeight,device.limits.maxTextureDimension2D);
 if(!region)return null;
 const layoutWidth=region.extent[0]/scale,layoutHeight=region.extent[1]/scale;
 // The existing optical vector adapter is valid only in its qualified font
 // domain. Do not magnify a finite contour approximation beyond its evidence:
 // beyond subpixel deviation, obtain a fresh full-precision destination field.
 const candidate=affine||shapePath||mixed||style.getPropertyValue("--studio-embolden")==="1"||Number(style.getPropertyValue("--canvas-grid"))>1||style.getPropertyValue("--canvas-underline")==="1"||owner.hasAttribute("data-canvas-specimen")&&style.fontStyle!=="normal"?null:continuous?.homeClock(text,style,Math.ceil(naturalWidth*dpr),Math.ceil(naturalHeight*dpr),dpr,detail);
 const projectedError=(candidate?.deviation??Infinity)*parseFloat(style.fontSize)/(candidate?.referenceSize||1)*region.density;
 const vector=candidate?.index&&!candidate.pending&&projectedError<=.5?candidate:null;
 const format=vector?"r8unorm":"rgba32float";
 const key=JSON.stringify([logicalKey,region.width,region.height,...region.offset,region.density,dpr,format,vector?.index??0,region.affine??null]);
 // A translation by whole output pixels changes only placement, not samples.
 if(previous?.key===key){previous.owner=owner;previous.region=region;previous.receipt.visibleRegion=[...region.offset,region.width,region.height];return previous;}
 const start=performance.now(),raster=rasterScreenClock(text,style,region,naturalWidth,naturalHeight,dpr,!!vector,mixed,shapePath);
 const reusable=detail||owner.hasAttribute("data-studio-projects-clock")||owner.hasAttribute("data-studio-extra-clock");
 const [allocWidth,allocHeight]=studioClockTextureExtent(region.width,region.height,format,previous,device.limits.maxTextureDimension2D,reusable);
 const reuse=previous?.format===format&&previous.texture.width===allocWidth&&previous.texture.height===allocHeight;
 const texture=reuse?previous.texture:device.createTexture({label:"Studio current-pixel glyph samples",size:[allocWidth,allocHeight],format,usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST});
 device.queue.writeTexture({texture},raster.pixels,{bytesPerRow:region.width*(vector?1:16),rowsPerImage:region.height},[region.width,region.height]);
 return {owner,key,logicalKey,ink,texture,format,vector,region,width:layoutWidth,height:layoutHeight,receipt:{
  material:"clock-text",pipeline:"shared-webgpu-glassPipeline",vector:!!vector,referenceSize:vector?.referenceSize??null,referenceFallback:!!candidate?.referenceFallback,geometryPending:!!candidate?.pending,geometryBuilds:previous?.logicalKey===logicalKey?previous.receipt.geometryBuilds:(previous?.receipt.geometryBuilds??0)+1,maskUploads:(previous?.receipt.maskUploads??0)+1,
  width:region.width,height:region.height,textureWidth:allocWidth,textureHeight:allocHeight,textureAllocations:(previous?.receipt.textureAllocations??0)+(reuse?0:1),fontSize:parseFloat(style.fontSize),lineFontSizes:mixed?.map(l=>parseFloat(l.style.fontSize))??null,layoutWidth:naturalWidth,layoutHeight:naturalHeight,maskDpr:dpr,sampleDensity:region.density,coverage:raster.filled,prepMs:performance.now()-start,scale,glow:0,
  coverageMode:"destination-pixel",edgeCoverage:(owner.hasAttribute("data-studio-projects-clock")||owner.hasAttribute("data-studio-extra-clock"))&&vector?"analytic-vector":"browser-destination",highlightFootprint:(owner.hasAttribute("data-studio-projects-clock")||owner.hasAttribute("data-studio-extra-clock"))?"local-normal":"legacy-derivative",distanceMode:vector?"continuous-vector":"destination-f32",visibleRegion:[...region.offset,region.width,region.height],projectedContourError:Number.isFinite(projectedError)?projectedError:null
 }};
}

 // Independently sampled route display and optical-underlay lattices.
export function routeScreenLanes(display,sample,dpr){
 const r=sample.region;
 const lanes=new Float32Array(20);
 lanes.set([...r.offset,display.width,display.height,dpr,4,sample.receipt.maskDpr/dpr],0);
 lanes.set([...r.pixelOrigin,...display.region.shift],12);
 lanes[17]=r.width;lanes[18]=r.height;lanes[19]=sample.vector?.index??0;
 return lanes;
}
