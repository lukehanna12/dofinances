// Host transport only: reconstruct the actual selected Canvas source in
// logical coordinates, then invoke the package's unmodified control renderer.
import {ContinuousScene,nativeControlOptics,renderNativeControlFrame,presentationRGBA8,decodeSRGB,shellSourceFromScene,nativeControlForegroundQuery,vibrantColorMatrix,validateViewport} from "./studio-control-library.mjs";
import {createControlSolidEvaluator} from "./studio-control-solids.mjs";
let source=null,cache=null,sourceBuilds=0,solidGPU=null,solidGPUFailed=false;
const frames=new Map();
// Reuse the library's actual immutable mip source across camera zooms.
// Scaling the source rectangle changes the coordinate mapping, not its texels.
function sceneFor(){
 if(cache)return cache;
 const start=performance.now(),{width,height,screenWidth,screenHeight,bytes,veil=0}=source,raw=new Uint8ClampedArray(bytes),data=new Float64Array(raw.length);
 const lut=Array.from({length:3},(_,k)=>Float64Array.from({length:256},(_,v)=>decodeSRGB((v*(1-veil)+(19+k)*veil)/255)));
 for(let i=0;i<raw.length;i+=4){data[i]=lut[0][raw[i]];data[i+1]=lut[1][raw[i+1]];data[i+2]=lut[2][raw[i+2]];data[i+3]=raw[i+3]/255;}
 const step=[screenWidth/width,screenHeight/height],scene=new ContinuousScene(width,height,data,{origin:step.map(v=>v/2),step});
 cache={scene,prepared:null,decodeMs:performance.now()-start};return cache;
}
function preparedFor(zoom){
 const c=sceneFor();
 if(!c.prepared){const start=performance.now();c.prepared=shellSourceFromScene(c.scene);c.prepareMs=performance.now()-start;sourceBuilds++;}
 return {...c.prepared,sourceRect:c.prepared.sourceRect.map(v=>v/zoom)};
}
// The library's own solid evaluator is reused for motion frames where no
// optical layer is active. Its GPU device isn't recreated on every drag.
if(globalThis.navigator?.gpu)createControlSolidEvaluator().then(g=>{if(g.adapter.isFallbackAdapter){g.dispose();solidGPUFailed=true;}else solidGPU=g;}).catch(()=>{solidGPUFailed=true;});
function buttonForeground(layout,prepared){
 if(layout.kind!=="button"||!layout.appearance?.text||!prepared)return null;
 const [x,y,w,h]=layout.rect,[rx,ry,rw,rh]=prepared.sourceRect;
 const sampled=prepared.source.sample([(x+w/2-rx)/rw,(y+h/2-ry)/rh],0);
 const q=nativeControlForegroundQuery(layout,"text",{sourceAlpha:1,sampled,destination:[0,0,0,0]});
 if(!q)return null;
 return Array.from(presentationRGBA8(Float32Array.from(vibrantColorMatrix(q)),1,1));
}
function layoutWithoutGlass(layout,cfg){
 const toggle=layout.kind==="toggle"||layout.kind==="glass-toggle",retainThumb=toggle?cfg.glassLift:cfg.glass;
 const remove=l=>l.profile==="slider-thumb"?!retainThumb:!cfg.glass;
 if(cfg.glass&&retainThumb||!layout.backdrop&&!layout.glass.some(remove))return layout;
 // Explicit user opt-out; a plain host solid is not a native glass producer.
 const solid=layout.solid.slice();
 for(const l of layout.glass.filter(remove)){
  const thumb=l.profile==="slider-thumb";
  solid.push({id:"host-solid-"+l.id,kind:"solid",rect:l.rect,radius:l.radius,color:thumb?[.95,.95,.95,1]:layout.scheme==="dark"?[.22,.24,.28,1]:[.86,.88,.91,1],opacity:l.opacity});
 }
 return {...layout,solid,glass:layout.glass.filter(l=>!remove(l)),backdrop:cfg.glass?layout.backdrop:null,appearance:cfg.glass?layout.appearance:null};
}
function bindings(layout,cfg,scene,zoom){
 const o=cfg.optics;
 // No overrides at default settings: library chooses every native operand.
 if(cfg.sourceScale===0&&cfg.edr===1&&cfg.captured&&Object.values(o).every(v=>v===1))return {};
 const result={};
 for(const layer of [...layout.glass,...(layout.backdrop?[layout.backdrop]:[])]){
  const opts={sourceRect:[0,0,source.screenWidth/zoom,source.screenHeight/zoom],size:layer.rect.slice(2),pressed:layer.pressed,edr:cfg.edr,captured:cfg.captured};
  if(cfg.sourceScale>0)opts.selectedSurfaceScale=cfg.sourceScale;
  const b=nativeControlOptics(layer.profile,layout.scheme,opts),u=b.uniforms;
  result[layer.id]={...b,uniforms:{...u,innerAmount:u.innerAmount*o.refraction,innerHeight:u.innerHeight*o.depth,outerAmount:u.outerAmount*o.outer,outerHeight:u.outerHeight*o.outerDepth,blurWord:u.blurWord*o.blur,faceOpacity:u.faceOpacity*o.face,shadowOpacity:u.shadowOpacity*o.shadow},bleed:b.bleed?{...b.bleed,opacity:b.bleed.opacity*o.bleed}:null};
 }
 return result;
}
self.onmessage=async({data:m})=>{
 if(m.type==="source"){source=m;cache=null;frames.clear();return;}
 try{
  if(!source||source.key!==m.sourceKey)throw Error("Canvas source generation mismatch");
  const started=performance.now(),{zoom,origin}=m.view,ratio=m.ratio,width=Math.max(1,Math.round(m.width*ratio)),height=Math.max(1,Math.round(m.height*ratio)),density=ratio*zoom;
  const layout=layoutWithoutGlass(m.layout,m.cfg),optical=!!layout.backdrop||layout.glass.length>0;
  const scene=sceneFor().scene,prepared=optical?preparedFor(zoom):null,viewport={width,height,origin,density,samples:m.interactive?1:2},overrides=bindings(layout,m.cfg,scene,zoom);
  const key=JSON.stringify([layout,viewport,overrides]);
  let rgba,bytes,foreground,backend="cpu",cached=false;
  const prior=frames.get(key);
  if(prior){bytes=prior.bytes.slice();foreground=prior.foreground;backend=prior.backend;cached=true;}
  else{
   if(m.interactive&&!optical&&solidGPU&&!solidGPUFailed&&layout.kind!=="glass-segmented"){
    try{rgba=await solidGPU.evaluate(layout.solid,new Float32Array(width*height*4),validateViewport(viewport));backend="persistent-gpu";}catch{solidGPUFailed=true;solidGPU.dispose();solidGPU=null;}
   }
   // The qualified reference renderer remains the source of truth for
   // every optical layer and all settled frames. During motion only the
   // presentation sampling budget changes, not native geometry or optics.
   if(!rgba)rgba=await renderNativeControlFrame(layout,scene,viewport,{backend:"cpu",source:prepared,bindings:overrides});
   bytes=presentationRGBA8(rgba,width,height);foreground=buttonForeground(layout,prepared);
   // Bound frame cache memory; keep pressed/rest endpoints and repeated
   // stationary frames, not a history of unique drag samples.
   if(!m.interactive&&bytes.byteLength<=2_000_000){frames.set(key,{bytes:bytes.slice(),foreground,backend});if(frames.size>10)frames.delete(frames.keys().next().value);}
  }
  self.postMessage({id:m.id,card:m.card,revision:m.revision,epoch:m.epoch,sourceKey:m.sourceKey,width,height,bytes:bytes.buffer,view:m.view,cfg:m.cfg,foreground,receipt:{layout,viewport,interactive:m.interactive,sourceBuilds,source:{width:source.width,height:source.height,screenWidth:source.screenWidth,screenHeight:source.screenHeight},defaultBindings:Object.keys(overrides).length===0,backend,cached,renderMs:performance.now()-started}},[bytes.buffer]);
 }catch(e){self.postMessage({id:m.id,card:m.card,revision:m.revision,epoch:m.epoch,sourceKey:m.sourceKey,error:String(e.message||e)});}
};
