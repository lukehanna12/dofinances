// Both optical variants share the exact descriptor and blend ABI.
export function createGlassPipelinePair(device,module,format){
  const glassBlend={
    color:{srcFactor:"src-alpha",dstFactor:"one-minus-src-alpha",operation:"add"},
    alpha:{srcFactor:"one",dstFactor:"one-minus-src-alpha",operation:"add"}
  };
  const glassPipeline=device.createRenderPipelineAsync({
    label:"Oracle refraction per instanced tile; manual trilinear mip sampling",
    layout:"auto",
    vertex:{module:module,entryPoint:"vsGlass"},
    fragment:{module:module,entryPoint:"fsGlass",targets:[{
      format,blend:glassBlend
    }]},primitive:{topology:"triangle-list"}
  });
  const compositeGlassPipeline=device.createRenderPipelineAsync({
    label:"Original moving squares -> live Home glass underlay",
    layout:"auto",
    vertex:{module:module,entryPoint:"vsGlass"},
    fragment:{module:module,entryPoint:"fsGlass",targets:[{
      format:"rgba16float",blend:glassBlend
    }]},primitive:{topology:"triangle-list"}
  });

 return {glassPipeline,compositeGlassPipeline,glassBlend};
}
