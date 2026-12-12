/* Retain unblended float32 outputs of disjoint form controls.
 * The real display still blends each source onto the card exactly once.
 * No quantized or premultiplied intermediate is admitted.
 */
export function addAuthCache(s,once){
 s=once(s,'  let baseGlassSource="",initialOpticsLinked=false;','  let baseGlassSource="",initialOpticsLinked=false,apexRouteModule=null;');
 s=once(s,'const module=device.createShaderModule({label:"Independent LP26 route source specialization",code});','const module=device.createShaderModule({label:"Independent LP26 route source specialization",code});apexRouteModule=module;');
 s=once(s,'  async function createApexGeneralProofPair(continuous){',`  async function createApexAuthCache(continuous){
    if(continuous||apexKernel!=="rgb-hybrid-cache")return null;
    if(!apexRouteModule)throw Error("Missing qualified route shader module");
    const module=apexRouteModule;
    const plain=device.createShaderModule({code:${JSON.stringify('@vertex fn vs(@builtin(vertex_index) i:u32)->@builtin(position) vec4<f32>{let uv=vec2<f32>(f32((i<<1u)&2u),f32(i&2u));return vec4<f32>(uv.x*2.0-1.0,1.0-2.0*uv.y,0.0,1.0);}@group(0) @binding(0) var cached:texture_2d<f32>;@fragment fn fs(@builtin(position) p:vec4<f32>)->@location(0) vec4<f32>{return textureLoad(cached,vec2<i32>(p.xy),0);}@fragment fn clear()->@location(0) vec4<f32>{return vec4<f32>(0.0);}') }});
    const blend={color:{srcFactor:"src-alpha",dstFactor:"one-minus-src-alpha",operation:"add"},alpha:{srcFactor:"one",dstFactor:"one-minus-src-alpha",operation:"add"}};
    const [raw,clear,copy]=await Promise.all([
      device.createRenderPipelineAsync({layout:"auto",vertex:{module,entryPoint:"vsGlass"},fragment:{module,entryPoint:"fsGlass",targets:[{format:"rgba32float"}]},primitive:{topology:"triangle-list"}}),
      device.createRenderPipelineAsync({layout:"auto",vertex:{module:plain,entryPoint:"vs"},fragment:{module:plain,entryPoint:"clear",targets:[{format:"rgba32float"}]},primitive:{topology:"triangle-list"}}),
      device.createRenderPipelineAsync({layout:"auto",vertex:{module:plain,entryPoint:"vs"},fragment:{module:plain,entryPoint:"fs",targets:[{format,blend}]},primitive:{topology:"triangle-list"}})
    ]);
    return {raw,clear,copy};
  }
  async function createApexGeneralProofPair(continuous){`);
 s=once(s,'const {apexGeneralProofPipeline,apexGeneralProofComposite,apexStencilPipelines}=pipelines;',`const {apexGeneralProofPipeline,apexGeneralProofComposite,apexStencilPipelines}=pipelines;
  let apexAuthCache=null,authCachePending=null,authCacheUnavailable=false;
  let cacheTexture=null,cacheBind=null,cacheSnapshot=null,cacheDisplay=null,cacheStats={frames:0,redrawn:0,reused:0,stable:0};
  function prepareAuthCache(){
    if(apexKernel!=="rgb-hybrid-cache"||continuous||apexAuthCache||authCachePending||authCacheUnavailable||window.__dofPublicRouter?.state!=="login")return;
    authCachePending=createApexAuthCache(false).then(p=>{
      if(stopped)return;
      if(!p)throw Error("Missing auth cache pipelines");
      apexAuthCache=p;audit.apexAuthCacheReady=true;requestRender();
    }).catch(error=>{authCacheUnavailable=true;audit.apexAuthCacheError=String(error);}).finally(()=>{authCachePending=null;});
  }
  function releaseAuthCache(){
    cacheTexture?.destroy();cacheDisplay?.destroy();cacheTexture=null;cacheDisplay=null;cacheSnapshot=null;cacheBind=null;
  }
  function planAuthCache(encoder,panes){
    prepareAuthCache();
    if(!apexAuthCache||apexCardFailed||OFFSCREEN_CI||!canReuseStaticAuthBackdrop()){cacheSnapshot=null;return null;}
    const plan=apexCardPlan();if(!plan){cacheSnapshot=null;return null;}
    const W=physicalWidth,H=physicalAuthHeight;
    if(W*H*16>64*1024*1024){cacheSnapshot=null;return null;}
    const records=[];
    for(let i=1;i<activeRoutePaneCount;i++){
      const p=i*TILE_FLOATS,r=i*REGION_FLOATS,m=i*MATERIAL_FLOATS,k=i*GLASS_ICON_FLOATS;
      if(![-4,-5,-6,-7,-2].includes(tileData[p+5])||tileData[p+19]!==0||regionData[r]!==0||regionData[r+3]!==0||regionData[r+4]!==0||paneDetailViews[i]||materialData[m]>1){cacheSnapshot=null;return null;}
      const x=Math.max(0,Math.floor(tileData[p]-2)),y=Math.max(0,Math.floor(tileData[p+1]-2)),right=Math.min(W,Math.ceil(tileData[p]+tileData[p+2]+2)),bottom=Math.min(H,Math.ceil(tileData[p+1]+tileData[p+3]+2));
      if(right<=x||bottom<=y){cacheSnapshot=null;return null;}
      const rect=[x,y,right-x,bottom-y];
      if(records.some(a=>a.rect[0]<right&&a.rect[0]+a.rect[2]>x&&a.rect[1]<bottom&&a.rect[1]+a.rect[3]>y)){cacheSnapshot=null;return null;}
      records.push({i,node:panes[i],rect,geometry:Array.from(tileData.subarray(p,p+12)).join("|"),
        key:[...tileData.subarray(p+12,p+20),...regionData.subarray(r,r+REGION_FLOATS),...materialData.subarray(m,m+MATERIAL_FLOATS),...tintData.subarray(i*4,i*4+4),...iconData.subarray(k,k+GLASS_ICON_FLOATS)].join("|")});
    }
    // The shader reads pointer.w only; interaction coordinates are per
    // instance. All other uniform and texture dependencies are explicit.
    const key=[audit.sceneBuilds,projectRegionCaptureFrames,glyphMaskGeometryKey,glyphMaskKey,audit.glassSilhouettes?.uploads,audit.glassSilhouettes?.coverageUploads,...authUniform.slice(0,8),...authUniform.slice(11)].join("|");
    const old=cacheSnapshot;
    const full=!old||old.key!==key||old.scene!==sceneView||old.project!==projectRegionSceneView||old.glyph!==glyphMaskTexture||old.coverage!==silhouetteAtlas.coverageView||old.records.length!==records.length||records.some((r,i)=>old.records[i].node!==r.node||old.records[i].geometry!==r.geometry);
    if(!cacheTexture||cacheTexture.width!==W||cacheTexture.height!==H){
      cacheTexture?.destroy();cacheTexture=device.createTexture({size:[W,H],format:"rgba32float",usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.TEXTURE_BINDING});
      cacheBind=device.createBindGroup({layout:apexAuthCache.copy.getBindGroupLayout(0),entries:[{binding:0,resource:cacheTexture.createView()}]});
    }
    // A moving control is drawn directly, not rendered to an
    // intermediate just to consume it once. Refresh only a control
    // whose full dependency key has survived a frame unchanged.
    const changed=full?records:records.filter((r,i)=>r.key!==old.records[i].key);
    const cardKey=[...tileData.subarray(0,TILE_FLOATS),...regionData.subarray(0,REGION_FLOATS),...materialData.subarray(0,MATERIAL_FLOATS),...tintData.subarray(0,4),...iconData.subarray(0,GLASS_ICON_FLOATS)].join("|");
    const idle=Array.from({length:activeRoutePaneCount},(_,i)=>i*TILE_FLOATS).every(p=>tileData[p+12]===0&&tileData[p+13]===0);
    const cacheKeys=full?new Map():old.cacheKeys;
    const stable=!full&&!changed.length&&old.cardNode===panes[0]&&old.cardKey===cardKey&&old.hasDisplay&&idle&&cacheDisplay?.width===W&&cacheDisplay?.height===H;
    const refresh=[],reused=[],direct=[];
    if(!stable){
      for(let j=0;j<records.length;j++){
        const r=records[j];
        if(cacheKeys.get(r.i)===r.key){reused.push(r);continue;}
        if(!full&&old.records[j].key===r.key){refresh.push(r);reused.push(r);cacheKeys.set(r.i,r.key);}
        else direct.push(r);
      }
    }
    const needsClear=full||!old.initialized;
    if(refresh.length){
      const rawBind=device.createBindGroup({layout:apexAuthCache.raw.getBindGroupLayout(0),entries:authDetailEntries(emptyDetailView)});
      const pass=encoder.beginRenderPass({label:"Refresh stable unblended controls",colorAttachments:[{view:cacheTexture.createView(),loadOp:needsClear?"clear":"load",clearValue:[0,0,0,0],storeOp:"store"}]});
      for(const r of refresh){
        if(!needsClear){pass.setScissorRect(...r.rect);pass.setPipeline(apexAuthCache.clear);pass.draw(3);}
        pass.setScissorRect(...r.rect);pass.setPipeline(apexAuthCache.raw);pass.setBindGroup(0,rawBind);pass.draw(6,1,0,r.i);
      }
      pass.end();
    }
    if(!cacheDisplay||cacheDisplay.width!==W||cacheDisplay.height!==H){
      cacheDisplay?.destroy();cacheDisplay=device.createTexture({label:"Exact completed authentication frame",size:[W,H],format,usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.COPY_SRC});
    }
    cacheSnapshot={key,scene:sceneView,project:projectRegionSceneView,glyph:glyphMaskTexture,coverage:silhouetteAtlas.coverageView,records,cardNode:panes[0],cardKey,cacheKeys,initialized:(!needsClear||refresh.length>0),hasDisplay:idle};
    cacheStats.frames++;cacheStats.redrawn+=refresh.length+direct.length;cacheStats.reused+=stable?records.length:reused.length;if(stable)cacheStats.stable++;audit.apexAuthCache={...cacheStats};
    return {...plan,cache:true,controls:records.length,changed:refresh.length+direct.length,stable,idle,records,reused,direct};
  }
  function presentAuthCache(encoder,target){
    encoder.copyTextureToTexture({texture:cacheDisplay},{texture:target},[physicalWidth,physicalAuthHeight,1]);
  }
  function drawAuthCache(pass,plan){
    pass.setPipeline(routePipeline());pass.setBindGroup(0,authGlassGroup);
    for(const r of plan.rects){pass.setScissorRect(...r);pass.draw(6,1,0,0);}
    pass.setScissorRect(0,0,physicalWidth,physicalAuthHeight);
    if(plan.reused.length){pass.setPipeline(apexAuthCache.copy);pass.setBindGroup(0,cacheBind);for(const r of plan.reused){pass.setScissorRect(...r.rect);pass.draw(3);}}
    pass.setScissorRect(0,0,physicalWidth,physicalAuthHeight);
    if(plan.direct.length){pass.setPipeline(routePipeline());pass.setBindGroup(0,authGlassGroup);for(const r of plan.direct)pass.draw(6,1,0,r.i);}
  }`);
 s=once(s,'  function render(){','  function render(){\n    if(window.__dofPublicRouter?.state==="login")prepareAuthCache();else if(cacheTexture)releaseAuthCache();');
 // Use only route-only frame; all transitions stay on the existing path.
 s=once(s,'    if(!renderRetainedProject(encoder,retainedProjectPlan(panes))){','    const cachePlan=planAuthCache(encoder,panes);\n    if(cachePlan){if(!cachePlan.stable){const pass=encoder.beginRenderPass({label:"Exact cached auth card and controls",colorAttachments:[{view:(cachePlan.idle?cacheDisplay:authContext.getCurrentTexture()).createView(),loadOp:"clear",clearValue:[0,0,0,0],storeOp:"store"}]});drawAuthCache(pass,cachePlan);pass.end();}if(cachePlan.idle)presentAuthCache(encoder,authContext.getCurrentTexture());compareApexCard(encoder,cachePlan);}\n    else if(!renderRetainedProject(encoder,retainedProjectPlan(panes))){');
 s=once(s,'const target=device.createTexture({size:[width,height],format,usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.COPY_SRC});','const target=device.createTexture({size:[width,height],format,usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.COPY_SRC|GPUTextureUsage.COPY_DST});');
 s=once(s,'    for(let mode=0;mode<2;mode++){\n      const pass=encoder.beginRenderPass({label:"Independent covered-card comparison",','    for(let mode=0;mode<2;mode++){\n      if(mode&&plan.cache&&plan.idle){presentAuthCache(encoder,target);encoder.copyTextureToBuffer({texture:target},{buffer:read,offset:length,bytesPerRow:stride,rowsPerImage:height},[width,height,1]);continue;}\n      const pass=encoder.beginRenderPass({label:"Independent covered-card comparison",');
 s=once(s,'if(mode){if(plan.stencil)drawApexStencil(pass,plan);else apexDrawCard(pass,plan);}','if(mode){if(plan.cache)drawAuthCache(pass,plan);else if(plan.stencil)drawApexStencil(pass,plan);else apexDrawCard(pass,plan);}');
 s=once(s,'apexCardReceipts.push({frame,removed,total,bytes:width*height*4,differences,nonzero});','apexCardReceipts.push({frame,removed,total,cache:!!plan.cache,controls:plan.controls,changed:plan.changed,stable:plan.stable,reused:plan.reused?.length,idle:plan.idle,bytes:width*height*4,differences,nonzero});');
 // No ordinary card receipts may satisfy this experiment's proof.
 s=once(s,'if(!sourceDiagnostics.has("apex-card-proof")||apexCardPending','if(apexKernel==="rgb-hybrid-cache"&&(!plan.cache||(sourceDiagnostics.has("apex-cache-idle-proof")?!plan.stable:!plan.reused.length)))return;\n    if(!sourceDiagnostics.has("apex-card-proof")||apexCardPending');
 s=once(s,'    apexStencilTexture?.destroy();scene?.destroy();','    cacheDisplay?.destroy();cacheTexture?.destroy();apexStencilTexture?.destroy();scene?.destroy();');
 return s;
}
