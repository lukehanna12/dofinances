// Host transport only: reconstruct the actual selected Canvas source in
// logical coordinates, then invoke the package's unmodified control renderer.
import {ContinuousScene,nativeControlOptics,renderNativeControlFrame,presentationRGBA8,decodeSRGB} from "./studio-control-library.mjs";
let source=null,cache=null;
function sceneFor(zoom){
 if(cache?.zoom===zoom)return cache.scene;
 const {width,height,screenWidth,screenHeight,bytes,veil=0}=source,raw=new Uint8ClampedArray(bytes),data=new Float64Array(raw.length);
 // Match the Canvas base scene's authored 12% graphite veil for the
 // original wallpaper; registered replacement sources have no veil.
 for(let i=0;i<raw.length;i+=4){for(let k=0;k<3;k++)data[i+k]=decodeSRGB((raw[i+k]*(1-veil)+(19+k)*veil)/255);data[i+3]=raw[i+3]/255;}
 const step=[screenWidth/width/zoom,screenHeight/height/zoom],scene=new ContinuousScene(width,height,data,{origin:step.map(v=>v/2),step});
 cache={zoom,scene};return scene;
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
 if(m.type==="source"){source=m;cache=null;return;}
 try{
  if(!source||source.key!==m.sourceKey)throw Error("Canvas source generation mismatch");
  const {zoom,origin}=m.view,ratio=m.ratio,width=Math.round(m.width*ratio),height=Math.round(m.height*ratio),density=ratio*zoom;
  const scene=sceneFor(zoom),layout=layoutWithoutGlass(m.layout,m.cfg);
  const viewport={width,height,origin,density,samples:2},overrides=bindings(layout,m.cfg,scene,zoom);
  const rgba=await renderNativeControlFrame(layout,scene,viewport,{backend:"cpu",bindings:overrides});
  // Transparent RGBA only; the actual Canvas remains visible underneath.
  const bytes=presentationRGBA8(rgba,width,height);
  self.postMessage({id:m.id,card:m.card,revision:m.revision,sourceKey:m.sourceKey,width,height,bytes:bytes.buffer,receipt:{layout,viewport,source:{width:source.width,height:source.height,screenWidth:source.screenWidth,screenHeight:source.screenHeight},defaultBindings:Object.keys(overrides).length===0}},[bytes.buffer]);
 }catch(e){self.postMessage({id:m.id,card:m.card,revision:m.revision,sourceKey:m.sourceKey,error:String(e.message||e)});}
};
