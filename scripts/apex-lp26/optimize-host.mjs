/* These optimizations are applied exclusively to the packaged apex artifact.
 * The original source, Studio package, authenticated app and visual timing
 * remain independent. Fail closed if the promoted host contract changes.
 */
import {readFileSync,writeFileSync} from "node:fs";
import {join} from "node:path";
const once=(s,a,b)=>{
 if(s.split(a).length!==2)throw Error("Apex LP26 host contract changed: "+a.slice(0,140));
 return s.replace(a,()=>b);
};
export function specializeApexLink(source,variant){
 if(!["rgb-packed","rgb-specialized","rgb-joint","rgb-joint-exact","rgb-specialized-stable","rgb-joint-stable","rgb-occlusion","rgb-joint-occlusion","rgb-split"].includes(variant))return source;
 // Only the package's qualified full-coverage/opaque RGB path is used.
 // All host samples come from alpha-one wallpaper or its composited,
 // nonnegative RGBA16F mip chain. The proof checks actual source bytes.
 source=source.replaceAll("lpAir_evaluateOpaque(q)","lpAir_evaluateOpaqueRgbSource(q)");
 source=once(source,`fn lpThemeFace(rgb:vec3<f32>,dark:bool)->vec3<f32>{
 var q:lpAppearance_Query;
 q.lanes[0].y=1.0;q.lanes[1]=vec4<f32>(rgb,1.0);q.lanes[2]=q.lanes[1];
 let b=select(.20,.05,dark);
 q.lanes[3]=vec4<f32>(.75,0.0,0.0,0.0);q.lanes[4]=vec4<f32>(b,0.0,.75,0.0);
 q.lanes[5]=vec4<f32>(0.0,b,0.0,0.0);q.lanes[6]=vec4<f32>(.75,0.0,b,0.0);
 q.lanes[7]=vec4<f32>(0.0,0.0,1.0,0.0);
 return lpAppearance_vibrant(q).rgba.rgb;
}`,`fn lpThemeFace(rgb:vec3<f32>,dark:bool)->vec3<f32>{
 let b=select(.20,.05,dark);
 return lpAppearance_vibrantDiagonalOpaque(rgb,vec3<f32>(.75),vec3<f32>(b));
}`);
 source=once(source,` var q:lpAppearance_Query;
 q.lanes[0]=vec4<f32>(0.0,alpha,limit,0.0);
 q.lanes[1]=vec4<f32>(rgb,1.0);q.lanes[2]=q.lanes[1];
 for(var i=0u;i<20u;i++){q.lanes[3u+i/4u][i%4u]=select(lpClockMatrix0[i],lpClockMatrix1[i],which==1u);}
 return lpAppearance_vibrant(q).rgba.rgb;`,` let sampled=vec4<f32>(rgb,1.0);
 var rows:array<vec4<f32>,4>;var bias:vec4<f32>;
 for(var i=0u;i<4u;i++){
  let k=i*5u;
  rows[i]=vec4<f32>(select(lpClockMatrix0[k],lpClockMatrix1[k],which==1u),select(lpClockMatrix0[k+1u],lpClockMatrix1[k+1u],which==1u),select(lpClockMatrix0[k+2u],lpClockMatrix1[k+2u],which==1u),select(lpClockMatrix0[k+3u],lpClockMatrix1[k+3u],which==1u));
  bias[i]=select(lpClockMatrix0[k+4u],lpClockMatrix1[k+4u],which==1u);
 }
 return lpAppearance_vibrantRows(sampled,sampled,alpha,limit,0.0,rows,bias).rgba.rgb;`);
 if(["rgb-specialized","rgb-joint","rgb-specialized-stable","rgb-joint-stable"].includes(variant)){
  const stable=variant.endsWith("-stable");
  // Specialize the package evaluator only for query invariants established
  // by the three apex host constructors. Preserve the original operation
  // ordering in every branch which can actually execute.
  const extract=(str,name)=>{
   const start=str.indexOf("fn "+name+"(");
   if(start<0)throw Error("Missing "+name);
   const open=str.indexOf("{",start);let depth=1,end=open+1;
   while(depth&&end<str.length){if(str[end]==="{")depth++;if(str[end]==="}")depth--;end++;}
   if(depth)throw Error("Unbalanced "+name);
   return str.slice(start,end);
  };
  const branch=(str,condition,keep)=>{
   const start=str.indexOf("if("+condition+"){");
   if(start<0)throw Error("Missing branch "+condition);
   let open=str.indexOf("{",start),depth=1,end=open+1;
   while(depth&&end<str.length){if(str[end]==="{")depth++;if(str[end]==="}")depth--;end++;}
   if(depth)throw Error("Unbalanced branch "+condition);
   const body=str.slice(open+1,end-1);
   let finish=end;
   if(str.slice(end,end+5)==="else{"){
    let d=1;finish=end+5;
    while(d&&finish<str.length){if(str[finish]==="{")d++;if(str[finish]==="}")d--;finish++;}
    if(d)throw Error("Unbalanced else "+condition);
   }
   return str.slice(0,start)+(keep?"{"+body+"}":"")+str.slice(finish);
  };
  const original=extract(source,"lpAir_evaluateOpaqueRgbSource");
  const variants=[];
  for(const [name,outer,clock] of [["lpApexSingle",false,false],["lpApexRegular",false,false],["lpApexClear",true,false],["lpApexClock",false,true]]){
   let fn=original.replace("fn lpAir_evaluateOpaqueRgbSource(","fn "+name+"(");
   fn=branch(fn,"q.holding.y==1.0",true);
   if(!outer)fn=branch(fn,"q.outer.z>0.0",false);
   if(!clock){
    for(const c of ["q.flags.z==1.0&&q.bleedParameters.w!=0.0","q.holding.z>0.0","q.output.z>0.0"])fn=branch(fn,c,false);
    fn=branch(fn,"q.opacity.z!=0.0",true);
   }else{
    fn=branch(fn,"q.opacity.z!=0.0",false);
   }
   // The three face constructors always supply opacity 1 or 0 and
   // output scale 1. The Regular distribution is exactly its weight 1
   // (the other three weights are zero). Keep Clear and Clock weights.
   if(!stable)fn=once(fn,"face=mix(rgb,mapped,q.opacity.z);",clock?"face=rgb;":"face=mapped;");
   if(!stable&&name==="lpApexRegular")fn=once(fn,"lpAir_distribution(d+offset,q.weights,q.distances)","1.0");
   variants.push(fn);
  }
  source=once(source,original,original+"\n"+variants.join("\n"));
  // The apex profile emits tag 1. Studio Canvas and native window specimens
  // are not present in this renderer. Keep the complete general variant for
  // comparison, and reject changed host constructors rather than guessing.
  let surface=extract(source,"lpThemeSurface");
  let next=branch(surface,"windowTag>2.5",false);
  next=branch(next,"windowTag>2.5",false);
  next=once(next,"let c=lpAir_evaluateOpaqueRgbSource(q).rgba.rgb;","var c:vec3<f32>;if(regular){c=lpApexRegular(q).rgba.rgb;}else{c=lpApexClear(q).rgba.rgb;}");
  source=once(source,surface,next);
  const host=extract(source,"lpHostSource");
  if(!stable)source=once(source,host,`fn lpHostSource(uv:vec2<f32>,z:f32)->vec4<f32>{
 let lod=z+lpSourceBias;
 if(lpSourceRaw){return projectRegionCaptureSample(uv,lod);}
 return mipSample(uv,lod);
}`);
  const clock=extract(source,"lpThemeClockBase");
  let clockNext=branch(branch(clock,"canvas",false),"canvas",false);
  clockNext=once(clockNext,"lpSourceCanvas=canvas;lpSourceRaw=rawArtwork&&!canvas;","lpSourceCanvas=false;lpSourceRaw=rawArtwork;");
  source=once(source,clock,once(clockNext,"lpAir_evaluateOpaqueRgbSource(q)","lpApexClock(q)"));
  const vibrancy=extract(source,"lpThemeClockVibrancy");
  source=once(source,vibrancy,once(branch(vibrancy,"canvas",false),"let w=select(1.0,max(.05,studioValue(1u,1.0)),canvas);","let w=1.0;"));
  const icon=extract(source,"composeGlassSilhouette");
  source=once(source,icon,once(icon,"lpAir_evaluateOpaqueRgbSource(q)","lpApexSingle(q)"));
  // All source pixels are finite and nonnegative; at an exact mip level
  // interpolation is identity. Keep the original blend for fractional LOD.
  if(!stable)source=once(source,"return mix(levelBilinear(uv,lo),levelBilinear(uv,hi),fract(chosen));","let a=levelBilinear(uv,lo);let f=fract(chosen);if(f==0.0||lo==hi){return a;}return mix(a,levelBilinear(uv,hi),f);");
  if(!stable)source=once(source,"return mix(projectRegionCaptureLevel(uv,lo),projectRegionCaptureLevel(uv,hi),fract(chosen));","let a=projectRegionCaptureLevel(uv,lo);let f=fract(chosen);if(f==0.0||lo==hi){return a;}return mix(a,projectRegionCaptureLevel(uv,hi),f);");
 }
 if(["rgb-occlusion","rgb-joint-occlusion","rgb-split"].includes(variant)){
  // A fully opaque original artwork sample overwrites the optical face
  // before all foreground silhouettes, seams and dismissal. Compute that
  // exact existing sample first; do not shade an invisible lower surface.
  // Partial artwork reveal and all translucent pixels keep the full
  // package optical evaluation and original mix, in the original order.
  const original=`  if(region.params.x>0.0 && !split){
    let uv=(in.local/max(dimensions,vec2<f32>(1.0)))*region.artUV.xy+region.artUV.zw;
    if(region.params.z>0.0 && region.params.w>0.0){
      let texels=vec2<f32>(textureDimensions(projectArtworkDetail,0));
      let footprint=abs(region.artUV.xy)*texels/max(dimensions,vec2<f32>(1.0));
      let lod=log2(max(1.0,max(footprint.x,footprint.y)));
      let paint=textureSampleLevel(projectArtworkDetail,projectArtworkSampler,uv,lod);
      color=mix(color,paint.rgb,clamp(paint.a*region.params.w,0.0,1.0));
    }
  }`;
  source=once(source,original,`  if(paintWeight>0.0&&paintWeight<1.0){color=mix(color,artPaint.rgb,paintWeight);}
  }`);
  source=once(source,"  var color:vec3<f32>;\n  if(clockText){",`  var artPaint=vec4<f32>(0.0);
  var paintWeight=0.0;
  if(region.params.x>0.0 && !split && region.params.z>0.0 && region.params.w>0.0){
    let uv=(in.local/max(dimensions,vec2<f32>(1.0)))*region.artUV.xy+region.artUV.zw;
    let texels=vec2<f32>(textureDimensions(projectArtworkDetail,0));
    let footprint=abs(region.artUV.xy)*texels/max(dimensions,vec2<f32>(1.0));
    let lod=log2(max(1.0,max(footprint.x,footprint.y)));
    artPaint=textureSampleLevel(projectArtworkDetail,projectArtworkSampler,uv,lod);
    paintWeight=clamp(artPaint.a*region.params.w,0.0,1.0);
  }
  var color:vec3<f32>;
  if(paintWeight==1.0){color=artPaint.rgb;}else{
  if(clockText){`);
 }
 if(["rgb-joint","rgb-joint-exact","rgb-joint-stable","rgb-joint-occlusion","rgb-split"].includes(variant)){
  // Each identical square invocation writes both original attachment
  // formats. Independent blend/quantization still happens in hardware.
  source=once(source,"@fragment\nfn fsGlass(in:GlassOut)->@location(0) vec4<f32>{","fn apexGlassColor(in:GlassOut)->vec4<f32>{");
  source=once(source,"@fragment\nfn fsCopy(input:Full)->@location(0) vec4<f32>{","fn apexCopyColor(input:Full)->vec4<f32>{");
  source+="\nstruct ApexDualOutput{@location(0) display:vec4<f32>,@location(1) reference:vec4<f32>,}\n"
   +"@fragment fn fsGlass(in:GlassOut)->@location(0) vec4<f32>{return apexGlassColor(in);}\n"
   +"@fragment fn fsCopy(in:Full)->@location(0) vec4<f32>{return apexCopyColor(in);}\n"
   +"@fragment fn fsApexJointGlass(in:GlassOut)->ApexDualOutput{let c=apexGlassColor(in);return ApexDualOutput(c,c);}\n"
   +"@fragment fn fsApexJointCopy(in:Full)->ApexDualOutput{let c=apexCopyColor(in);return ApexDualOutput(c,c);}\n";
 }
 if(variant==="rgb-split"){
  // No new optical math. The WebGPU pipeline override removes clock and
  // dropdown code only for draw ranges whose live material records prove
  // that both branches are unreachable (including an internal Clear band).
  source=once(source,"fn apexGlassColor(in:GlassOut)->vec4<f32>{",
    "override apexSimpleMaterial:bool=false;\nfn apexGlassColor(in:GlassOut)->vec4<f32>{");
  source=once(source,"let dropdown=profile.optics.x>1.5 && profile.optics.x<2.5;","let dropdown=!apexSimpleMaterial && profile.optics.x>1.5 && profile.optics.x<2.5;");
  source=once(source,"let clockText=profile.optics.x>2.5;","let clockText=!apexSimpleMaterial && profile.optics.x>2.5;");
 }
 return source;
}

export function optimizeApexHost(root){
 const assets=join(root,"assets"),renderer=join(assets,"home-dashboard/dashboard-gpu-renderer.js");
 let s=readFileSync(renderer,"utf8");
 // Dispatch-level WebGPU usage scopes allow the existing mip kernel and
 // strictly ordered subresources to run in a single compute pass. Reuse
 // the already-qualified Home mip batching function for the other paths.
 s=once(s,"  function mipComposite(encoder,texture,groups){","  let apexBatchMips=true;\n  function mipComposite(encoder,texture,groups){");
 s=once(s,`    for(let level=1;level<texture.mipLevelCount;level++){
      const mip=encoder.beginComputePass({label:"Completed authored lower-layer mip "+level});
      mip.setPipeline(mipPipeline);mip.setBindGroup(0,groups[level-1]);
      mip.dispatchWorkgroups(Math.ceil(Math.max(1,texture.width>>level)/8),
        Math.ceil(Math.max(1,texture.height>>level)/8),1);mip.end();
    }`,`    if(apexBatchMips){mipStudioLowerLayer(encoder,texture,groups);return;}
    for(let level=1;level<texture.mipLevelCount;level++){
      const mip=encoder.beginComputePass({label:"Completed authored lower-layer mip "+level});
      mip.setPipeline(mipPipeline);mip.setBindGroup(0,groups[level-1]);
      mip.dispatchWorkgroups(Math.ceil(Math.max(1,texture.width>>level)/8),
        Math.ceil(Math.max(1,texture.height>>level)/8),1);mip.end();
    }`);
 s=once(s,`    for(let level=1;level<projectRegionScene.mipLevelCount;level++){
      const mip=encoder.beginComputePass({label:"Raw Clear region backdrop mip "+level});
      mip.setPipeline(mipPipeline);mip.setBindGroup(0,projectRegionMips[level-1]);
      mip.dispatchWorkgroups(Math.ceil(Math.max(1,projectRegionWidth>>level)/8),
        Math.ceil(Math.max(1,projectRegionHeight>>level)/8),1);mip.end();
    }`,`    if(apexBatchMips)mipStudioLowerLayer(encoder,projectRegionScene,projectRegionMips);
    else for(let level=1;level<projectRegionScene.mipLevelCount;level++){
      const mip=encoder.beginComputePass({label:"Raw Clear region backdrop mip "+level});
      mip.setPipeline(mipPipeline);mip.setBindGroup(0,projectRegionMips[level-1]);
      mip.dispatchWorkgroups(Math.ceil(Math.max(1,projectRegionWidth>>level)/8),
        Math.ceil(Math.max(1,projectRegionHeight>>level)/8),1);mip.end();
    }`);
 // Independent exact-attachment comparison is available only in the
 // existing explicit offscreen source proof mode, not visible production.
 s=once(s,`      async seekMosaicPhaseForProof(phase){`,`      async apexLP26ParityProof(variant){
        if(!OFFSCREEN_CI||!opticalAuditPaused||!reducedMotion.matches||!rendererProfile.linkVariant)throw Error("Stationary apex offscreen proof required");
        const source=await rendererProfile.linkVariant(baseGlassSource,{device,continuous:!!continuous,audit:{}},variant);
        const module=device.createShaderModule({label:"Independent package variant "+variant,code:source});
        await compileCheck(module,"Apex LP26 parity "+variant);
        const next=createGlassPipelinePair(device,module,format);
        const pair=await Promise.all([next.glassPipeline,next.compositeGlassPipeline]);
        const saved=[glassPipeline,compositeGlassPipeline],savedBatch=apexBatchMips;
        async function capture(){
          captureDependencies.invalidate();render();await device.queue.onSubmittedWorkDone();
          const entries=[["scene",scene],["display",offscreenFrame],...(!routeOutlet?.hidden?[["route",offscreenRouteFrame]]:[]),...(routeOutlet?.hidden&&compositeScene?[["composite",compositeScene]]:[]),...(!routeOutlet?.hidden&&projectRegionScene?[["project",projectRegionScene]]:[])];
          const output={};
          for(const [name,t] of entries){
            if(!t)throw Error("Missing actual "+name+" attachment");
            const bpp=t.format==="rgba16float"?8:4;
            for(let level=0;level<t.mipLevelCount;level++){
              const width=Math.max(1,t.width>>level),height=Math.max(1,t.height>>level);
              const stride=Math.ceil(width*bpp/256)*256,b=device.createBuffer({size:stride*height,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
              try{
                const encoder=device.createCommandEncoder({label:"Exact "+name+" mip "+level+" bytes"});
                encoder.copyTextureToBuffer({texture:t,mipLevel:level},{buffer:b,bytesPerRow:stride,rowsPerImage:height},[width,height,1]);device.queue.submit([encoder.finish()]);
                await b.mapAsync(GPUMapMode.READ);
                const data=new Uint8Array(b.getMappedRange()),bytes=new Uint8Array(width*height*bpp);
                for(let y=0;y<height;y++)bytes.set(data.subarray(y*stride,y*stride+width*bpp),y*width*bpp);
                output[name+"."+level]=bytes;
              }finally{b.destroy();}
            }
          }
          return output;
        }
        const compare=(a,b)=>{
          const result={};
          for(const k of Object.keys(a)){
            if(!b[k]||a[k].length!==b[k].length)throw Error("Attachment changed "+k);
            let differences=0,maximum=0;
            for(let i=0;i<a[k].length;i++){const d=Math.abs(a[k][i]-b[k][i]);differences+=d!==0;maximum=Math.max(maximum,d);}
            result[k]={bytes:a[k].length,differences,maximum};
          }
          return result;
        };
        try{
          apexBatchMips=false;
          let first=await capture();const repeat=await capture(),repeated=compare(first,repeat);first=null;
          const sourceContract={pixels:0,nonUnitAlpha:0,negative:0,nonFinite:0};
          for(const [name,bytes] of Object.entries(repeat)){
            if(!/^(scene|composite|project)\\./.test(name))continue;
            const halves=new Uint16Array(bytes.buffer);
            for(let i=0;i<halves.length;i+=4){
              sourceContract.pixels++;sourceContract.nonUnitAlpha+=halves[i+3]!==0x3c00;
              for(let c=0;c<3;c++){const v=halves[i+c];sourceContract.negative+=Boolean(v&0x8000);sourceContract.nonFinite+=(v&0x7c00)===0x7c00;}
            }
          }
          apexBatchMips=true;glassPipeline=pair[0];compositeGlassPipeline=pair[1];retainedRouteSnapshot=null;rebindGlassGroups();
          const optimized=await capture();
          return {variant,route:location.pathname+location.search,repeat:repeated,optimized:compare(repeat,optimized),sourceContract,renderer:audit.glassRenderer,package:audit.apexLP26?.version};
        }finally{apexBatchMips=savedBatch;[glassPipeline,compositeGlassPipeline]=saved;retainedRouteSnapshot=null;rebindGlassGroups();}
      },
      async seekMosaicPhaseForProof(phase){`);
 // Candidate-only MRT. No joint render on a distinct lattice, split
 // reference resources, or a continuous renderer.
 s=once(s,'  let baseGlassSource="",initialOpticsLinked=false;',`  let baseGlassSource="",initialOpticsLinked=false;
  function createApexJointPair(module,source,blend,continuous){
    if(continuous||!source.includes("fn fsApexJointGlass("))return [null,null];
    const make=(vertex,fragment,withBlend)=>device.createRenderPipelineAsync({label:"Apex exact dual attachment "+fragment,layout:"auto",vertex:{module,entryPoint:vertex},fragment:{module,entryPoint:fragment,targets:[{format,...(withBlend?{blend}:{})},{format:"rgba16float",...(withBlend?{blend}:{})}]},primitive:{topology:"triangle-list"}});
    return [make("vsGlass","fsApexJointGlass",true),make("vsCopy","fsApexJointCopy",false)];
  }`);
 s=once(s,'  const pending={backdropPipeline,mipPipeline,detailMipPipeline,copyPipeline,glassPipeline,compositeBackdropPipeline,compositeGlassPipeline,projectRegionCapturePipeline};',`  const [jointGlassPipeline,jointCopyPipeline]=createApexJointPair(modules[2],glassSource,glassBlend,!!candidate);
  const pending={backdropPipeline,mipPipeline,detailMipPipeline,copyPipeline,glassPipeline,compositeBackdropPipeline,compositeGlassPipeline,projectRegionCapturePipeline,jointGlassPipeline,jointCopyPipeline};`);
 s=once(s,'  let {glassPipeline,compositeGlassPipeline}=pipelines;',`  let {glassPipeline,compositeGlassPipeline,jointGlassPipeline,jointCopyPipeline}=pipelines;
  let jointGlassGroup=null,jointCopyGroup=null;`);
 s=once(s,'    authGlassGroup=device.createBindGroup({',`    jointGlassGroup=jointGlassPipeline?device.createBindGroup({layout:jointGlassPipeline.getBindGroupLayout(0),entries:entries(globalsBuffer)}):null;
    jointCopyGroup=jointCopyPipeline?device.createBindGroup({layout:jointCopyPipeline.getBindGroupLayout(0),entries:[{binding:0,resource:sceneView}]}):null;
    authGlassGroup=device.createBindGroup({`);
 s=once(s,'    if(liveComposite&&compositeScene&&homeCapsuleGroup){',`    const displayView=OFFSCREEN_CI?offscreenFrame.createView():context.getCurrentTexture().createView();
    const jointHome=!!(jointGlassGroup&&jointCopyGroup&&!continuous&&liveComposite&&compositeScene&&homeCapsuleGroup&&!studioClip&&sourceWidth===physicalWidth&&sourceHeight===physicalHeight&&compositeScene.width===physicalWidth&&compositeScene.height===physicalHeight&&homeCompositeGlobalsBuffer===globalsBuffer&&!referenceIconBuffer&&!referenceBindingView);
    if(jointHome){
      const both=encoder.beginRenderPass({label:"Apex shared square evaluation",colorAttachments:[{view:displayView,loadOp:"clear",clearValue:[0,0,0,1],storeOp:"store"},{view:compositeScene.createView({baseMipLevel:0,mipLevelCount:1}),loadOp:"clear",clearValue:[0,0,0,1],storeOp:"store"}]});
      both.setPipeline(jointCopyPipeline);both.setBindGroup(0,jointCopyGroup);both.draw(3);
      if(tileCount&&!mosaicLayoutDirty){both.setPipeline(jointGlassPipeline);both.setBindGroup(0,jointGlassGroup);drawHomeRuns(both,homeRuns);}
      both.end();
      audit.apexJointFrames=(audit.apexJointFrames||0)+1;
    }
    if(liveComposite&&compositeScene&&homeCapsuleGroup){`);
 s=once(s,'        loadOp:"clear",clearValue:[0,0,0,1],storeOp:"store"\n      }]});\n      underlay.setPipeline(compositeBackdropPipeline);',`        loadOp:jointHome?"load":"clear",clearValue:[0,0,0,1],storeOp:"store"
      }]});
      if(!jointHome){
      underlay.setPipeline(compositeBackdropPipeline);`);
 s=once(s,'      // If a CTA also samples this attachment, preserve its original','      }\n      // If a CTA also samples this attachment, preserve its original');
 s=once(s,'      const underlay=encoder.beginRenderPass({colorAttachments:[{','      if(!jointHome||studioBrand&&!homeCompositeActive&&!canvasStudy&&Boolean(emission.active)){\n      const underlay=encoder.beginRenderPass({colorAttachments:[{');
 s=once(s,'      underlay.end();\n      if(studioBrand)mipStudioLowerLayer','      underlay.end();\n      }\n      if(studioBrand)mipStudioLowerLayer');
 s=once(s,'    renderRouteDropdownBackdrop(encoder,panes);\n    const displayView=OFFSCREEN_CI?offscreenFrame.createView():context.getCurrentTexture().createView();','    renderRouteDropdownBackdrop(encoder,panes);');
 s=once(s,'colorAttachments:[{view:displayView,loadOp:"clear",clearValue:[0,0,0,1],storeOp:"store"}]\n    });\n    pass.setPipeline(copyPipeline);pass.setBindGroup(0,copyGroup);\n    pass.draw(3);',`colorAttachments:[{view:displayView,loadOp:jointHome?"load":"clear",clearValue:[0,0,0,1],storeOp:"store"}]
    });
    if(!jointHome){pass.setPipeline(copyPipeline);pass.setBindGroup(0,copyGroup);pass.draw(3);}`);
 s=once(s,'      drawHomeRuns(pass,homeRuns);\n      if(!canvasStudy)','      if(!jointHome)drawHomeRuns(pass,homeRuns);\n      if(!canvasStudy)');
 // The proof compares original general single-target rendering against
 // the complete candidate, including the dual-target pipeline.
 s=once(s,'const pair=await Promise.all([next.glassPipeline,next.compositeGlassPipeline]);','const pair=await Promise.all([next.glassPipeline,next.compositeGlassPipeline,...createApexJointPair(module,source,next.glassBlend,!!continuous)]);');
 s=once(s,'const saved=[glassPipeline,compositeGlassPipeline],savedBatch=apexBatchMips;','const saved=[glassPipeline,compositeGlassPipeline,jointGlassPipeline,jointCopyPipeline],savedBatch=apexBatchMips;');
 s=once(s,'glassPipeline=pair[0];compositeGlassPipeline=pair[1];retainedRouteSnapshot=null;rebindGlassGroups();','[glassPipeline,compositeGlassPipeline,jointGlassPipeline,jointCopyPipeline]=pair;retainedRouteSnapshot=null;rebindGlassGroups();');
 s=once(s,'[glassPipeline,compositeGlassPipeline]=saved;','[glassPipeline,compositeGlassPipeline,jointGlassPipeline,jointCopyPipeline]=saved;');
 s=once(s,'sourceContract,renderer:audit.glassRenderer','sourceContract,jointFrames:audit.apexJointFrames||0,renderer:audit.glassRenderer');
 s=once(s,'    rendererProfile.finishRegions({panes,regions,regionData,tileCount,regionFloats:REGION_FLOATS,audit,sceneTop,geometry:framePaneGeometry,body:document.body});',`    rendererProfile.finishRegions({panes,regions,regionData,tileCount,regionFloats:REGION_FLOATS,audit,sceneTop,geometry:framePaneGeometry,body:document.body});
    if(["rgb-specialized","rgb-joint","rgb-specialized-stable","rgb-joint-stable"].includes(audit.apexLP26?.kernelVariant)){
      for(let i=0;i<tileCount+panes.length;i++)if(regionData[i*REGION_FLOATS+19]>1.5)throw Error("Unsupported apex specialized material tag");
    }`);
 // The split candidate uses one explicit layout for its two optical
 // pipelines and their MRT equivalents. All other variants retain their
 // original auto layouts. The renderer never changes material ordering.
 s=once(s,'  function createApexJointPair(module,source,blend,continuous){',`  function apexSplitLayout(source,continuous){
    if(continuous||!source.includes("override apexSimpleMaterial:bool"))return null;
    const stages=GPUShaderStage.VERTEX|GPUShaderStage.FRAGMENT;
    const texture=(binding,viewDimension="2d")=>({binding,visibility:stages,texture:{sampleType:"float",viewDimension}});
    const storage=binding=>({binding,visibility:stages,buffer:{type:"read-only-storage"}});
    const entries=[texture(0),storage(1),{binding:2,visibility:stages,buffer:{type:"uniform"}},storage(3),texture(4),storage(5),storage(6),texture(8),texture(9),{binding:10,visibility:stages,sampler:{type:"filtering"}},storage(11),texture(12,"2d-array"),texture(13,"2d-array"),texture(14,"2d-array")];
    const group=device.createBindGroupLayout({label:"Apex common exact glass ABI",entries});
    return device.createPipelineLayout({bindGroupLayouts:[group]});
  }
  function apexSimplePair(module,blend,layout,joint){
    if(!layout)return [null,null,null];
    const pipeline=(label,entryPoint,targets)=>device.createRenderPipelineAsync({label,layout,vertex:{module,entryPoint:"vsGlass"},fragment:{module,entryPoint,constants:{apexSimpleMaterial:true},targets},primitive:{topology:"triangle-list"}});
    return [pipeline("Apex ordinary material display","fsGlass",[{format,blend}]),pipeline("Apex ordinary material underlay","fsGlass",[{format:"rgba16float",blend}]),joint?pipeline("Apex ordinary material dual attachment","fsApexJointGlass",[{format,blend},{format:"rgba16float",blend}]):null];
  }
  function createApexJointPair(module,source,blend,continuous,layout=null){`);
 s=once(s,'layout:"auto",vertex:{module,entryPoint:vertex},fragment:{module,entryPoint:fragment,targets:',
   'layout:withBlend&&layout?layout:"auto",vertex:{module,entryPoint:vertex},fragment:{module,entryPoint:fragment,targets:');
 s=once(s,'  const {glassPipeline,compositeGlassPipeline,glassBlend}=createGlassPipelinePair(device,modules[2],format);',`  const splitLayout=apexSplitLayout(glassSource,!!candidate);
  const {glassPipeline,compositeGlassPipeline,glassBlend}=createGlassPipelinePair(device,modules[2],format,splitLayout);
  const [simpleGlassPipeline,simpleCompositePipeline,simpleJointPipeline]=apexSimplePair(modules[2],glassBlend,splitLayout,glassSource.includes("fn fsApexJointGlass("));`);
 s=once(s,'createApexJointPair(modules[2],glassSource,glassBlend,!!candidate);','createApexJointPair(modules[2],glassSource,glassBlend,!!candidate,splitLayout);');
 s=once(s,'projectRegionCapturePipeline,jointGlassPipeline,jointCopyPipeline};','projectRegionCapturePipeline,jointGlassPipeline,jointCopyPipeline,simpleGlassPipeline,simpleCompositePipeline,simpleJointPipeline};');
 s=once(s,'let {glassPipeline,compositeGlassPipeline,jointGlassPipeline,jointCopyPipeline}=pipelines;','let {glassPipeline,compositeGlassPipeline,jointGlassPipeline,jointCopyPipeline,simpleGlassPipeline,simpleCompositePipeline,simpleJointPipeline}=pipelines;');
 s=once(s,`  function drawHomeRuns(pass,runs){
    for(const [first,count] of runs)pass.draw(6,count,0,first);
  }`,`  function drawApexRange(pass,pipeline,group,first,count){
    const fast=pipeline===glassPipeline?simpleGlassPipeline:pipeline===compositeGlassPipeline?simpleCompositePipeline:pipeline===jointGlassPipeline?simpleJointPipeline:null;
    if(!fast){pass.setPipeline(pipeline);pass.setBindGroup(0,group);pass.draw(6,count,0,first);return;}
    const eligible=i=>{const mode=materialData[i*MATERIAL_FLOATS];return mode===0||mode===1;};
    for(let i=first;i<first+count;){
      const use=eligible(i);let end=i+1;
      while(end<first+count&&eligible(end)===use)end++;
      pass.setPipeline(use?fast:pipeline);pass.setBindGroup(0,group);pass.draw(6,end-i,0,i);
      if(use)audit.apexSpecializedDraws=(audit.apexSpecializedDraws||0)+end-i;
      i=end;
    }
  }
  function drawHomeRuns(pass,runs,pipeline=null,group=null){
    for(const [first,count] of runs){
      if(pipeline)drawApexRange(pass,pipeline,group,first,count);else pass.draw(6,count,0,first);
    }
  }`);
 s=once(s,'pass.setPipeline(pipeline);pass.setBindGroup(0,group);pass.draw(6,end-first,0,tileCount+first);','drawApexRange(pass,pipeline,group,tileCount+first,end-first);');
 s=once(s,'drawHomeRuns(both,homeRuns);','drawHomeRuns(both,homeRuns,jointGlassPipeline,jointGlassGroup);');
 s=once(s,'drawHomeRuns(underlay,homeRuns);','drawHomeRuns(underlay,homeRuns,compositeGlassPipeline,compositeGlassGroup);');
 s=once(s,'if(!jointHome)drawHomeRuns(pass,homeRuns);','if(!jointHome)drawHomeRuns(pass,homeRuns,glassPipeline,glassGroup);');
 s=once(s,'drawHomeRuns(pass,homeVisibleRuns(tileCount,audit.homeCtaGlass.count));','drawHomeRuns(pass,homeVisibleRuns(tileCount,audit.homeCtaGlass.count),glassPipeline,homeCompositeActive?homeCapsuleGroup:glassGroup);');
 // The general clock path follows the ordinary draws with the original
 // group/pipeline. It must never inherit a specialized pipeline.
 s=once(s,'drawHomeRuns(pass,homeVisibleRuns(tileCount,audit.homeCtaGlass.count),glassPipeline,homeCompositeActive?homeCapsuleGroup:glassGroup);','drawHomeRuns(pass,homeVisibleRuns(tileCount,audit.homeCtaGlass.count),glassPipeline,homeCompositeActive?homeCapsuleGroup:glassGroup);\n        pass.setPipeline(glassPipeline);');
 s=once(s,'else authPass.draw(6,activeRoutePaneCount,0,tileCount);','else drawApexRange(authPass,glassPipeline,authGlassGroup,tileCount,activeRoutePaneCount);');
 s=once(s,'else pass.draw(6,activeRoutePaneCount,0,tileCount);','else drawApexRange(pass,glassPipeline,authGlassGroup,tileCount,activeRoutePaneCount);');
 // Proof uses the same fully linked pipeline layout and dispatch.
 s=once(s,'const next=createGlassPipelinePair(device,module,format);','const split=apexSplitLayout(source,!!continuous),next=createGlassPipelinePair(device,module,format,split);');
 s=once(s,'...createApexJointPair(module,source,next.glassBlend,!!continuous)]);','...createApexJointPair(module,source,next.glassBlend,!!continuous,split),...apexSimplePair(module,next.glassBlend,split,source.includes("fn fsApexJointGlass("))]);');
 s=s.replaceAll('[glassPipeline,compositeGlassPipeline,jointGlassPipeline,jointCopyPipeline]','[glassPipeline,compositeGlassPipeline,jointGlassPipeline,jointCopyPipeline,simpleGlassPipeline,simpleCompositePipeline,simpleJointPipeline]');
 s=once(s,'jointFrames:audit.apexJointFrames||0,renderer:','jointFrames:audit.apexJointFrames||0,specializedDraws:audit.apexSpecializedDraws||0,renderer:');
 const pipelinePath=join(assets,"home-dashboard/dashboard-pipelines.js");
 let pipelines=readFileSync(pipelinePath,"utf8");
 pipelines=once(pipelines,"createGlassPipelinePair(device,module,format){","createGlassPipelinePair(device,module,format,sharedLayout=null){");
 if(pipelines.split('layout:"auto",').length!==3)throw Error("Glass pipeline layout contract");
 pipelines=pipelines.replaceAll('layout:"auto",','layout:sharedLayout||"auto",');
 writeFileSync(pipelinePath,pipelines);
 // Skip redundant Home background passes only after a settled, already
 // submitted signed-out auth scene. The route pass still uses full optics,
 // current native scroll coordinates and every active pane.
 s=once(s,'(authUsesCompositor()||fixedProjectRoot()||performance.now()<authScrollRefreshUntil)){',
   '(authUsesCompositor()||fixedProjectRoot()||performance.now()<authScrollRefreshUntil||engine.canReuseStaticAuthBackdrop?.())){');
 s=once(s,'  engine={rebuild,render,renderAuthOnly,flushResize,dispose,device,ensureOptics:optics.ensure};',`  function canReuseStaticAuthBackdrop(){
    return !OFFSCREEN_CI&&authCanvasFixed()&&!authUsesCompositor()&&
      window.__dofPublicRouter?.state==="login"&&audit.authGlass?.opacity===1&&
      audit.mosaicStream?.suspended===true&&tileCount===0&&!trackRunning&&
      dismissStart!==null&&performance.now()-dismissStart>=DISMISS_MS+90&&
      restoreStart===null&&!trackResumeRequested&&!scenePending&&!mosaicLayoutDirty&&
      !audit.resizePending&&authUniform[11]===0;
  }
  engine={rebuild,render,renderAuthOnly,flushResize,dispose,device,ensureOptics:optics.ensure,canReuseStaticAuthBackdrop};`);
 writeFileSync(renderer,s);

 const entry=join(assets,"public-projects-entry.js");
 s=readFileSync(entry,"utf8");
 s=once(s,`const preparedArtwork=new Map();`,`const preparedArtwork=new Map();
function prepareArtwork(project,priority="auto"){
 const projects=sortProjectShowcase(PROJECT_SHOWCASE),index=projects.indexOf(project);
 if(index<0)return;
 const src=publicProjectArtworkSource(project,index),prior=preparedArtwork.get(src);
 if(prior&&(!prior.complete||prior.naturalWidth>0))return prior;
 const image=new Image();image.loading="eager";image.decoding="async";image.fetchPriority=priority;
 image.src=src;preparedArtwork.delete(src);preparedArtwork.set(src,image);
 image.decode().catch(()=>{if(preparedArtwork.get(src)===image)preparedArtwork.delete(src);});
 while(preparedArtwork.size>8)preparedArtwork.delete(preparedArtwork.keys().next().value);
 return image;
}
export function prepareProjectArtworkForHref(href){
 const url=new URL(href,location.href),project=projectFromPublicLocation(url.pathname,url.hash);
 if(project)prepareArtwork(project);
}`);
 s=once(s,`    const src=publicProjectArtworkSource(project,projects.indexOf(project));
    if(preparedArtwork.has(src))return;
    const image=new Image();
    image.loading="eager";image.decoding="async";
    image.fetchPriority=index<2?"auto":"low";
    image.src=src;preparedArtwork.set(src,image);`,`    prepareArtwork(project,index<2?"auto":"low");`);
 s=once(s,`  const prepared=preparedArtwork.get(src);
  if(prepared)preparedArtwork.delete(src);`,`  let prepared=preparedArtwork.get(src);
  if(prepared){preparedArtwork.delete(src);if(prepared.complete&&!prepared.naturalWidth)prepared=null;}`);
 s=once(s,`    const action=card.querySelector(".project-showcase-action");
    action.addEventListener("click",event=>{`,`    const action=card.querySelector(".project-showcase-action");
    // Only a revealed, expanded action can express intent for its detail.
    for(const event of ["pointerenter","focusin","pointerdown"])action.addEventListener(event,()=>{
      if(card.classList.contains("is-expanded"))prepareProjectArtworkForHref(action.href);
    });
    action.addEventListener("click",event=>{`);
 s=once(s,`        history.pushState({...history.state,dofinancesProjectDetail:true},"",publicProjectHref(next));`,`        prepareProjectArtworkForHref(publicProjectHref(next));
        history.pushState({...history.state,dofinancesProjectDetail:true},"",publicProjectHref(next));`);
 writeFileSync(entry,s);

 const route=join(assets,"public-home-transition.js");
 s=readFileSync(route,"utf8");
 s=once(s,`const moduleCache=new Map();
async function loadModule(path){`,`const moduleCache=new Map(),routePrepares=new Map();
async function loadModule(path,detailHref=""){`);
 s=once(s,`        if(path==="/projects")loaded.prepareMobileProjectArtwork?.();`,`        if(path==="/projects"){
          routePrepares.set(path,loaded.prepareProjectArtworkForHref);
          if(detailHref)loaded.prepareProjectArtworkForHref?.(detailHref);
          else loaded.prepareMobileProjectArtwork?.();
        }`);
 s=once(s,`  const loaded=loadModule(path);`,`  const detailHref=path==="/projects"?(detailHash?path+detailHash:direct&&location.pathname!==path?location.pathname:""):"";
  const loaded=loadModule(path,detailHref).then(mount=>{
    // Use the existing dismissal barrier to decode the actual destination,
    // without blocking mount or changing any authored animation duration.
    if(detailHref)routePrepares.get(path)?.(detailHref);
    return mount;
  });`);
 writeFileSync(route,s);
}
