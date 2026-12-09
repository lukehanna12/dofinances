// CPU transport of the same captured LP26 endpoint, analytic strip and
// host black pigment film. Source values match the site's RGBA8 -> RGBA16F
// normalized channels; build the same box-reduced mip pyramid explicitly.
import {AirMipSource,evaluateAirBackground,nativeWindowCapturedBinding} from "./studio-topbar-window-api.mjs";
import {TEMPLATE_TOPBAR_WINDOW} from "./project-template-topbar.mjs";
export function stripPoint(x,y,w,h,extent){
 const scale=h/TEMPLATE_TOPBAR_WINDOW.referenceHeight,distance=Math.max(-y,y-h)/scale;
 return {uv:[x/w,y/extent],normal:[0,y<=h/2?-1:1],distance,shadowDistance:distance,coverage:1,shadowShapeOpacity:1};
}
function mips(pixels,w,h){
 let values=Float32Array.from(pixels,x=>x/255),levels=[{width:w,height:h,values}];
 while((w>1||h>1)&&levels.length<12){
  const nw=Math.max(1,w>>1),nh=Math.max(1,h>>1),next=new Float32Array(nw*nh*4);
  for(let y=0;y<nh;y++)for(let x=0;x<nw;x++)for(let c=0;c<4;c++){
   const a=(Math.min(h-1,2*y)*w+Math.min(w-1,2*x))*4+c,b=(Math.min(h-1,2*y)*w+Math.min(w-1,2*x+1))*4+c;
   const d=(Math.min(h-1,2*y+1)*w+Math.min(w-1,2*x))*4+c,e=(Math.min(h-1,2*y+1)*w+Math.min(w-1,2*x+1))*4+c;
   next[(y*nw+x)*4+c]=(values[a]+values[b]+values[d]+values[e])*.25;
  }
  levels.push({width:nw,height:nh,values:next});w=nw;h=nh;values=next;
 }
 return new AirMipSource(levels);
}
self.onmessage=({data:{w,h,hh,sw,sh,pixels}})=>{
 try{
  const source=mips(new Uint8ClampedArray(pixels),sw,sh),extent=hh+h,scale=h/TEMPLATE_TOPBAR_WINDOW.referenceHeight;
  const b=nativeWindowCapturedBinding({style:"regular",active:true,scheme:TEMPLATE_TOPBAR_WINDOW.scheme});
  // The Canvas GPU bridge uses a positive screen-y displacement mapping.
  const u={...b.uniforms,displacementMatrix:[scale/w,0,0,scale/extent]};
  const sample=(uv,lod)=>source.sample(uv,lod);
  // CSS-pixel fallback lattice; GPU keeps the full destination DPR.
  const width=w,height=h,out=new Uint8ClampedArray(width*height*4);let min=255,max=0;
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
   const p=stripPoint(x+.5,y+.5,w,h,extent),rgba=evaluateAirBackground(p,u,sample,b.bleed).rgba,i=(y*width+x)*4;
   for(let c=0;c<3;c++){out[i+c]=Math.round(255*Math.max(0,Math.min(1,rgba[c]*.4)));min=Math.min(min,out[i+c]);max=Math.max(max,out[i+c]);}out[i+3]=255;
  }
  self.postMessage({width,height,pixels:out.buffer,range:[min,max]},[out.buffer]);
 }catch(e){self.postMessage({error:String(e)});}
};
