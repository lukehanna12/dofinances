// Draw LP26 control frames off the UI thread using its qualified reference
// backend. Labels, focus semantics and the sample backdrop belong to the host.
import {ContinuousScene,nativeControlOptics,renderNativeControlFrame,presentationRGBA8,decodeSRGB} from "./studio-control-library.mjs";
const scenes=new Map();
function source(W,H,scheme){
 const key=[W,H,scheme].join(",");if(scenes.has(key))return scenes.get(key);
 const w=24,h=16,data=new Float64Array(w*h*4),step=[W/w,H/h];
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const t=x/(w-1),s=y/(h-1),base=scheme==="dark"?[.12,.14,.19]:[.78,.81,.86],other=scheme==="dark"?[.24,.32,.43]:[.53,.68,.83],f=Math.max(0,Math.min(1,.8*t+.2*s));
  data.set(base.map((v,i)=>decodeSRGB(v+(other[i]-v)*f)).concat(1),(y*w+x)*4);
 }
 const scene=new ContinuousScene(w,h,data,{origin:step.map(x=>x/2),step});
 scenes.set(key,scene);if(scenes.size>16)scenes.delete(scenes.keys().next().value);return scene;
}
function layoutWithoutGlass(layout,cfg){
 const toggle=layout.kind==="toggle"||layout.kind==="glass-toggle",retainThumb=toggle?cfg.glassLift:cfg.glass;
 const remove=l=>l.profile==="slider-thumb"?!retainThumb:!cfg.glass;
 if(cfg.glass&&retainThumb)return layout;
 // Explicit host opt-out; unwrapped native toggles retain their own lift
 // unless the separate glass-lift switch is disabled.
 const solid=layout.solid.slice();
 for(const l of layout.glass.filter(remove)){
  const thumb=l.profile==="slider-thumb";
  solid.push({id:"host-solid-"+l.id,kind:"solid",rect:l.rect,radius:l.radius,color:thumb?[.95,.95,.95,1]:layout.scheme==="dark"?[.22,.24,.28,1]:[.86,.88,.91,1],opacity:l.opacity});
 }
 return {...layout,solid,glass:layout.glass.filter(l=>!remove(l)),backdrop:cfg.glass?layout.backdrop:null,appearance:cfg.glass?layout.appearance:null};
}
function bindings(layout,cfg,W,H){
 const result={};
 for(const layer of [...layout.glass,...(layout.backdrop?[layout.backdrop]:[])]){
  const opts={sourceRect:[0,0,W,H],size:layer.rect.slice(2),pressed:layer.pressed,edr:cfg.edr,captured:cfg.captured};
  if(cfg.sourceScale>0)opts.selectedSurfaceScale=cfg.sourceScale;
  const b=nativeControlOptics(layer.profile,layout.scheme,opts),o=cfg.optics,u=b.uniforms;
  result[layer.id]={...b,uniforms:{...u,innerAmount:u.innerAmount*o.refraction,innerHeight:u.innerHeight*o.depth,outerAmount:u.outerAmount*o.outer,outerHeight:u.outerHeight*o.outerDepth,blurWord:u.blurWord*o.blur,faceOpacity:u.faceOpacity*o.face,shadowOpacity:u.shadowOpacity*o.shadow},bleed:b.bleed?{...b.bleed,opacity:b.bleed.opacity*o.bleed}:null};
 }
 return result;
}
self.onmessage=async({data:m})=>{
 try{
  const W=m.width,H=m.height,ratio=m.ratio,width=Math.round(W*ratio),height=Math.round(H*ratio),density=width/W;
  const scene=source(W,H,m.layout.scheme),layout=layoutWithoutGlass(m.layout,m.cfg);
  const rgba=await renderNativeControlFrame(layout,scene,{width,height,density,samples:1},{backend:"cpu",bindings:bindings(layout,m.cfg,W,H)});
  // Composite the same authored source behind the actual rendered layers.
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){const i=4*(y*width+x),bg=scene.box((x+.5)/density,(y+.5)/density,0,0),a=Math.max(0,Math.min(1,rgba[i+3]));for(let k=0;k<3;k++)rgba[i+k]+=bg[k]*(1-a);rgba[i+3]=1;}
  const bytes=presentationRGBA8(rgba,width,height);
  self.postMessage({id:m.id,card:m.card,revision:m.revision,width,height,bytes:bytes.buffer},[bytes.buffer]);
 }catch(e){self.postMessage({id:m.id,card:m.card,revision:m.revision,error:String(e.message||e)});}
};
