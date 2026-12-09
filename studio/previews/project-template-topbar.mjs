// Stationary Project Template strip. The scrollport starts at y=44.
// Black is a host substrate projection, not a certified native active-black
// tint matrix. Use the active Regular window AIR and bleed operands.
// The infinite-width limit is the middle of a rectangle with distant ends,
// evaluated over the constant opaque black substrate. No CSS gradient.
export const TOPBAR_HEIGHT=44;
export const TOPBAR_BLEED=12;
export const TOPBAR_DENSITY=4;
export async function projectTemplateTopbar(api){
 const {Glass,glassEffect,AirMipSource,nativeWindowCapturedBinding,renderAirFrame,encodeSRGB}=api;
 const tint=[0,0,0,1],rect=[-2048,0,4096,TOPBAR_HEIGHT];
 const surface=glassEffect({rect,shape:"rectangle",radii:[0,0,0,0],glass:Glass.regular.appearance("dark").tint(tint),windowActive:true});
 const sourceRect=[-4096,-64,8192,172];
 const source=new AirMipSource([{width:1,height:1,values:tint}]);
 const binding=nativeWindowCapturedBinding({style:"regular",scheme:"dark",active:true,sourceRect});
 const height=(TOPBAR_HEIGHT+TOPBAR_BLEED)*TOPBAR_DENSITY;
 const viewport={width:1,height,origin:[-.5/TOPBAR_DENSITY,0],density:TOPBAR_DENSITY,magnification:1,samples:1};
 const {rgba,backend}=await renderAirFrame(surface,source,binding.uniforms,viewport,{sourceRect,backend:"cpu",bleed:binding.bleed});
 if(rgba.length!==height*4||!rgba.every(Number.isFinite)||backend!=="cpu")throw Error("Invalid LP26 Project Template top-bar output");
 const clamp=n=>Math.max(0,Math.min(1,n));
 const rows=Array.from({length:height},(_,y)=>{
  const p=y*4,a=clamp(rgba[p+3]);
  const rgb=[0,1,2].map(c=>Math.round(255*encodeSRGB(clamp(a>0?rgba[p+c]/a:0))));
  return '<rect x="0" y="'+y+'" width="1" height="1" fill="rgb('+rgb.join(",")+')" fill-opacity="'+a+'"/>';
 }).join("");
 return {surface,backend,svg:'<svg xmlns="http://www.w3.org/2000/svg" width="1" height="'+(TOPBAR_HEIGHT+TOPBAR_BLEED)+'" viewBox="0 0 1 '+height+'" preserveAspectRatio="none" shape-rendering="crispEdges">'+rows+'</svg>\n'};
}
