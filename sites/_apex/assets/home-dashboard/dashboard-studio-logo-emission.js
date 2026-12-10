/* Shared public landing-page authored emission attachment. The worker's actual presented
 * canvas is an owned source, not a screenshot of DOM or browser glass.
 * Upload only changed sources; both draw destinations share one texture
 * and the same normalized placement / screen blend.
 */
// Both public landing shells own the same mosaic and optical emitters.
// Keep all other Studio previews and authenticated shells isolated.
export const studioLogoSampling=body=>body?.dataset.studioPreview==="landing-page"||
  Boolean(body?.classList?.contains("public-home")&&!body?.hasAttribute("data-studio-preview"));
export function emissionPlacement(rect,sceneTop,width,height,opacity){
  if(!(width>0&&height>0&&rect.width>0&&rect.height>0&&opacity>0))return null;
  const x=rect.left/width,y=(rect.top-sceneTop)/height,w=rect.width/width,h=rect.height/height;
  if(x+w<=0||y+h<=0||x>=1||y>=1)return null;
  return [x,y,w,h,Math.min(1,opacity),0,0,0];
}

// The continuous Home clock's normal components are bounded by one,
// its two displacement envelopes by 60 and 64 CSS points. Its finite
// clock LODs are <= 5 before the source-density bias; include mip 7
// conservatively (one extra level beyond trilinear support).
// Return the exact base-level dependency region, including both
// bilinear texels at EVERY possible mip and the full derivative quad.
// Outside this region the lower square and emission fragments cannot
// contribute to the displayed wordmark. Keep every texture dimension,
// mip level, kernel, shader, coordinate and draw order unchanged.
export function studioLogoUnderlayClip({rect,dismiss,dpr,viewport,source}){
  if(!Array.isArray(rect)||rect.length!==4||!Array.isArray(viewport)||viewport.length!==2||
    !Array.isArray(source)||source.length!==2||![...rect,...viewport,...source,dismiss,dpr].every(Number.isFinite))return null;
  const [x,y,w,h]=rect,[vw,vh]=viewport,[sw,sh]=source;
  if(dpr<.5||dpr>4||w<=0||h<=0||dismiss<0||dismiss>1||
    [vw,vh,sw,sh].some(v=>v<1||v>8192||!Number.isInteger(v)))return null;
  if([sw*dpr/(2*vw),sh*dpr/(2*vh)].some(v=>v<.99||v>1.01))return null;
  const bloom=dismiss*dismiss*(3-2*dismiss),guard=dismiss>0?8*dpr:0;
  const bx=(w*.5+guard)*(1+.085*bloom),by=(h*.5+guard)*(1+.065*bloom);
  // 64 CSS points for displacement, plus numerical and raster guard.
  const pad=68*dpr+4;
  const range=(lo,hi,extent,size)=>{
    let start=size,end=0;
    const maxLevel=Math.min(7,Math.floor(Math.log2(Math.max(sw,sh))));
    const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
    for(let level=0;level<=maxLevel;level++){
      const stride=2**level,dim=Math.max(1,Math.floor(size/stride));
      const first=Math.floor(clamp(lo/extent*dim-.5,0,dim-1));
      const last=Math.min(dim-1,Math.floor(clamp(hi/extent*dim-.5,0,dim-1))+1);
      start=Math.min(start,Math.min(size-1,first*stride));
      end=Math.max(end,Math.min(size,(last+1)*stride));
    }
    return [Math.max(0,Math.floor((start-4)/2)*2),Math.min(size,Math.ceil((end+4)/2)*2)];
  };
  const [left,right]=range(x+w*.5-bx-pad,x+w*.5+bx+pad,vw,sw);
  const [top,bottom]=range(y+h*.5-by-pad,y+h*.5+by+pad,vh,sh);
  if(right<=left||bottom<=top||(right-left)*(bottom-top)>=sw*sh*.98)return null;
  return [left,top,right-left,bottom-top];
}

// A view has no optical state of its own. Keep the exact mip-zero
// subresource view for the lifetime of its owning texture. The clip is
// memoized only when every input is identical, including resize/dismiss.
export function createStudioLogoSourceMemo(){
  const views=new WeakMap();
  let previous=null,clip=null;
  return {
    baseView(texture){
      let view=views.get(texture);
      if(!view){view=texture.createView({baseMipLevel:0,mipLevelCount:1});views.set(texture,view);}
      return view;
    },
    clip(input){
      const key=[...input.rect,input.dismiss,input.dpr,...input.viewport,...input.source];
      if(!previous||key.some((v,i)=>!Object.is(v,previous[i]))){previous=key;clip=studioLogoUnderlayClip(input);}
      return clip;
    }
  };
}

export const screenEmissionBlend={
  color:{srcFactor:"one",dstFactor:"one-minus-src",operation:"add"},
  alpha:{srcFactor:"zero",dstFactor:"one",operation:"add"}
};
const code=`
struct Placement { rect:vec4<f32>, opacity:vec4<f32> }
@group(0) @binding(0) var<uniform> p:Placement;
@group(0) @binding(1) var emission:texture_2d<f32>;
@group(0) @binding(2) var smp:sampler;
struct V { @builtin(position) pos:vec4<f32>, @location(0) uv:vec2<f32> }
@vertex fn vs(@builtin(vertex_index) i:u32)->V {
  let corners=array<vec2<f32>,6>(vec2(0.,0.),vec2(1.,0.),vec2(0.,1.),vec2(0.,1.),vec2(1.,0.),vec2(1.,1.));
  var v:V;v.uv=corners[i];let q=p.rect.xy+v.uv*p.rect.zw;
  v.pos=vec4(q.x*2.-1.,1.-q.y*2.,0.,1.);return v;
}
@fragment fn fs(v:V)->@location(0) vec4<f32>{
  return textureSample(emission,smp,v.uv)*p.opacity.x;
}`;
export async function createStudioLogoEmission(device,displayFormat){
  const shader=device.createShaderModule({label:"Studio authored optical emission",code});
  const info=await shader.getCompilationInfo();
  if(info.messages.some(m=>m.type==="error"))throw Error(info.messages.map(m=>m.message).join("; "));
  const layout=device.createBindGroupLayout({entries:[
    {binding:0,visibility:GPUShaderStage.VERTEX|GPUShaderStage.FRAGMENT,buffer:{type:"uniform"}},
    {binding:1,visibility:GPUShaderStage.FRAGMENT,texture:{sampleType:"float"}},
    {binding:2,visibility:GPUShaderStage.FRAGMENT,sampler:{type:"filtering"}}
  ]});
  const pipelineLayout=device.createPipelineLayout({bindGroupLayouts:[layout]});
  const make=format=>device.createRenderPipelineAsync({label:"Screen-composited Studio emission "+format,layout:pipelineLayout,
    vertex:{module:shader,entryPoint:"vs"},fragment:{module:shader,entryPoint:"fs",targets:[{format,blend:screenEmissionBlend}]},
    primitive:{topology:"triangle-list"}});
  const [display,underlay]=await Promise.all([make(displayFormat),make("rgba16float")]);
  const sampler=device.createSampler({magFilter:"linear",minFilter:"linear",addressModeU:"clamp-to-edge",addressModeV:"clamp-to-edge"});
  const entries=new Map(),canvasByTile=new WeakMap(),seen=new Set(),active=[];
  const memo=createStudioLogoSourceMemo();
  let uploads=0;
  function release(canvas,e){canvas.removeAttribute("data-studio-gpu-emission");e.texture?.destroy();e.buffer.destroy();entries.delete(canvas);}
  function sync(tiles,sceneTop,width,height){
    active.length=0;seen.clear();
    for(const tile of tiles){
      // Only icon tiles can own an authored optical canvas. Keep its
      // identity across frames, but re-resolve if the DOM is replaced.
      if(!tile.classList.contains("cta6-tile--icon"))continue;
      const cached=canvasByTile.get(tile);
      const canvas=cached?.parentElement===tile?cached:tile.querySelector(".studio-surface-light");
      if(!canvas)continue;
      if(canvas!==cached)canvasByTile.set(tile,canvas);
      seen.add(canvas);
      // Canvas size 1 is the optical worker's explicit fully-dark state.
      if(canvas.width<=1||canvas.height<=1||!canvas.__dofEmissionRevision){
        const old=entries.get(canvas);if(old)release(canvas,old);
        else if(canvas.hasAttribute("data-studio-gpu-emission"))canvas.removeAttribute("data-studio-gpu-emission");
        continue;
      }
      const style=getComputedStyle(tile);
      const opacity=Number(style.opacity)*Number(style.getPropertyValue("--public-icon-spatial-alpha")||1);
      const placement=emissionPlacement(canvas.getBoundingClientRect(),sceneTop,width,height,opacity);
      if(!placement){if(canvas.hasAttribute("data-studio-gpu-emission"))canvas.removeAttribute("data-studio-gpu-emission");continue;}
      let e=entries.get(canvas);
      if(!e){e={buffer:device.createBuffer({size:32,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST})};entries.set(canvas,e);}
      if(!e.texture||e.width!==canvas.width||e.height!==canvas.height){
        e.texture?.destroy();e.width=canvas.width;e.height=canvas.height;e.revision=0;
        e.texture=device.createTexture({label:"Owned Studio optical canvas",size:[e.width,e.height,1],format:"rgba8unorm",
          usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST|GPUTextureUsage.RENDER_ATTACHMENT});
        e.group=device.createBindGroup({layout,entries:[{binding:0,resource:{buffer:e.buffer}},{binding:1,resource:e.texture.createView()},{binding:2,resource:sampler}]});
      }
      if(e.revision!==canvas.__dofEmissionRevision){
        device.queue.copyExternalImageToTexture({source:canvas},{texture:e.texture,premultipliedAlpha:true,colorSpace:"srgb"},[e.width,e.height]);
        e.revision=canvas.__dofEmissionRevision;uploads++;
      }
      const packed=e.placement??new Float32Array(8);
      let changed=!e.placement;
      for(let i=0;i<packed.length;i++){
        const v=Math.fround(placement[i]);
        if(packed[i]!==v){packed[i]=v;changed=true;}
      }
      if(changed){device.queue.writeBuffer(e.buffer,0,packed);e.placement=packed;}
      active.push(e);
      if(!canvas.hasAttribute("data-studio-gpu-emission"))canvas.dataset.studioGpuEmission="";
    }
    for(const [canvas,e] of entries)if(!seen.has(canvas))release(canvas,e);
    return {active:active.length,allocated:entries.size,uploads};
  }
  function draw(pass,target){
    if(!active.length)return;
    pass.setPipeline(target==="underlay"?underlay:display);
    for(const e of active){pass.setBindGroup(0,e.group);pass.draw(6);}
  }
  return {sync,draw,baseView:memo.baseView,clip:memo.clip,dispose(){for(const [canvas,e] of entries)release(canvas,e);active.length=0;seen.clear();}};
}
