/* Studio-only authored emission attachment. The worker's actual presented
 * canvas is an owned source, not a screenshot of DOM or browser glass.
 * Upload only changed sources; both draw destinations share one texture
 * and the same normalized placement / screen blend.
 */
export const studioLogoSampling=body=>body?.dataset.studioPreview==="landing-page";
export function emissionPlacement(rect,sceneTop,width,height,opacity){
  if(!(width>0&&height>0&&rect.width>0&&rect.height>0&&opacity>0))return null;
  const x=rect.left/width,y=(rect.top-sceneTop)/height,w=rect.width/width,h=rect.height/height;
  if(x+w<=0||y+h<=0||x>=1||y>=1)return null;
  return [x,y,w,h,Math.min(1,opacity),0,0,0];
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
  const entries=new Map();
  let uploads=0,active=[];
  function release(canvas,e){canvas.removeAttribute("data-studio-gpu-emission");e.texture?.destroy();e.buffer.destroy();entries.delete(canvas);}
  function sync(tiles,sceneTop,width,height){
    active=[];
    const seen=new Set();
    for(const tile of tiles){
      const canvas=tile.querySelector(".studio-surface-light");
      if(!canvas)continue;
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
      const packed=new Float32Array(placement);
      if(!e.placement||packed.some((v,i)=>v!==e.placement[i])){
        device.queue.writeBuffer(e.buffer,0,packed);e.placement=packed;
      }
      active.push(e);
      if(!canvas.hasAttribute("data-studio-gpu-emission"))canvas.dataset.studioGpuEmission="";
    }
    for(const [canvas,e] of entries)if(!seen.has(canvas))release(canvas,e);
    return {active:active.length,uploads};
  }
  function draw(pass,target){
    if(!active.length)return;
    pass.setPipeline(target==="underlay"?underlay:display);
    for(const e of active){pass.setBindGroup(0,e.group);pass.draw(6);}
  }
  return {sync,draw,dispose(){for(const [canvas,e] of entries)release(canvas,e);active=[];}};
}
