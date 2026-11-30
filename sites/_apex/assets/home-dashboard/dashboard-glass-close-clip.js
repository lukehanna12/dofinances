/* Conservative source dependency for the one Clear project close pane.
 * All other upper layers retain the complete lower scene. The source
 * lattice and all mip levels stay unchanged. Only lower-glass fragments
 * which cannot enter any sampled texel are omitted.
 *
 * Bound for the continuous Clear shader:
 * - each normal component is at most one; continuousEnvelope <= 60*dpr
 * - exp(-dot(relative,relative))*abs(relative) <= 1
 * - hover/press contribution <= 1.65 + 1.07*abs(motion)
 * - referenceDensity == dpr/2
 * - blurDistribution in [.5,1.5], blur word <= 4.01. The half rounding,
 *   LOD source bias and trilinear next-level load fit within mip 4.
 * Include the complete base support of both bilinear texels for each
 * possible mip, not just the refracted sample center. */
export function closeUnderlayClip({rect,dismiss,motion,blurWord,dpr,viewport,source,offset}){
 if(!Array.isArray(rect)||rect.length!==4||!Array.isArray(motion)||motion.length!==2||
    !Array.isArray(viewport)||viewport.length!==2||!Array.isArray(source)||source.length!==2||
    ![...rect,...motion,...viewport,...source,dismiss,blurWord,dpr,offset].every(Number.isFinite))return null;
 const [x,y,w,h]=rect,[vw,vh]=viewport,[sw,sh]=source;
 if(dpr<.25||dpr>8||w<=0||h<=0||w>128*dpr||h>128*dpr||
    dismiss<0||dismiss>1||blurWord<0||blurWord>4.01||
    motion.some(v=>Math.abs(v)>2)||[vw,vh,sw,sh].some(v=>v<1||v>32768||!Number.isInteger(v)))return null;
 const bias=sw*dpr/(2*vw);
 if(bias<.99||bias>1.01)return null;
 // Same dismissal bloom as vsGlass, with a conservative bound for the
 // extra raster guard and f32 coordinate rounding.
 const bloom=dismiss*dismiss*(3-2*dismiss);
 const bx=w*.085*bloom*.5,by=h*.065*bloom*.5;
 const pad=component=>60*dpr+(1.65+1.07*Math.abs(component))*dpr*.5+12;
 const range=(lo,hi,extent,size)=>{
  let start=size,end=0;
  const clamp=(n,min,max)=>Math.min(max,Math.max(min,n));
  const maxLevel=Math.min(4,Math.floor(Math.log2(Math.max(sw,sh))));
  for(let level=0;level<=maxLevel;level++){
   const stride=2**level,dim=Math.max(1,Math.floor(size/stride));
   const first=Math.floor(clamp(lo/extent*dim-.5,0,dim-1));
   const last=Math.min(dim-1,Math.floor(clamp(hi/extent*dim-.5,0,dim-1))+1);
   start=Math.min(start,Math.min(size-1,first*stride));
   end=Math.max(end,Math.min(size,(last+1)*stride));
  }
  // Guard at the scissor edge also keeps fragment derivative quads away
  // from the sampled region, including fractional pixel phases.
  return [Math.max(0,Math.floor((start-4)/2)*2),Math.min(size,Math.ceil((end+4)/2)*2)];
 };
 const [left,right]=range(x-bx-pad(motion[0]),x+w+bx+pad(motion[0]),vw,sw);
 const [top,bottom]=range(y-offset-by-pad(motion[1]),y-offset+h+by+pad(motion[1]),vh,sh);
 return right>left&&bottom>top?[left,top,right-left,bottom-top]:null;
}
