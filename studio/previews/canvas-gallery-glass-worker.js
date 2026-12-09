// Dedicated tiny LP26 final-pixel renderer. Never blocks the Canvas controls
// or creates a second GPU device. The host supplies actual thumbnail pixels.
import {Glass,glassEffect,ContinuousScene,renderReference,decodeSRGB,encodeSRGB} from "./studio-notification.mjs";
self.onmessage=({data:m})=>{
 try{
  const rgba=new Uint8ClampedArray(m.pixels),linear=new Float64Array(rgba.length);
  for(let i=0;i<rgba.length;i+=4){for(let c=0;c<3;c++)linear[i+c]=decodeSRGB(rgba[i+c]/255);linear[i+3]=rgba[i+3]/255;}
  const scene=new ContinuousScene(m.sw,m.sw,linear,{origin:[m.step/2,m.step/2],step:[m.step,m.step]});
  const surface=glassEffect({rect:m.rect,shape:"rounded-rectangle",radii:Array(4).fill(m.radius),glass:Glass.regular.appearance("dark")});
  const width=Math.ceil(m.rect[2]*m.density),height=Math.ceil(m.rect[3]*m.density);
  const frame=renderReference(surface,scene,{width,height,origin:m.rect.slice(0,2),density:m.density,magnification:1,samples:1});
  const pixels=new Uint8ClampedArray(frame.length);
  for(let i=0;i<frame.length;i+=4){const a=frame[i+3];for(let c=0;c<3;c++)pixels[i+c]=a?255*encodeSRGB(Math.max(0,Math.min(1,frame[i+c]/a))):0;pixels[i+3]=255*a;}
  self.postMessage({job:m.job,width,height,density:m.density,pixels:pixels.buffer},[pixels.buffer]);
 }catch(error){self.postMessage({job:m.job,error:String(error)});}
};
