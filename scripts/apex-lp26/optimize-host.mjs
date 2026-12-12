/* These optimizations are applied exclusively to the packaged apex artifact.
 * The original source, Studio package, authenticated app and visual timing
 * remain independent. Fail closed if the promoted host contract changes.
 */
import {readFileSync,writeFileSync} from "node:fs";
import {join} from "node:path";
import {addAuthCache} from "./auth-cache-host.mjs";
const once=(s,a,b)=>{
 if(s.split(a).length!==2)throw Error("Apex LP26 host contract changed: "+a.slice(0,140));
 return s.replace(a,()=>b);
};
export function specializeApexLink(source,variant){
 if(variant==="rgb-hybrid-cache")variant="rgb-hybrid";
 if(!["rgb-hybrid-form","rgb-form-stencil","rgb-hybrid-stencil","rgb-direct-stencil","rgb-hybrid","rgb-joint-route-direct","rgb-joint-emission","rgb-joint-retain-card","rgb-card-cull","rgb-dims","rgb-endpoints","rgb-dims-endpoints","rgb-direct","rgb-matrix","rgb-direct-matrix","rgb-unroll","rgb-clip-retain","rgb-retain","rgb-apex-only","rgb-fetch","rgb-fetch-occlusion","rgb-packed","rgb-specialized","rgb-joint","rgb-joint-exact","rgb-specialized-stable","rgb-joint-stable","rgb-occlusion","rgb-joint-occlusion","rgb-split"].includes(variant))return source;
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
 if(["rgb-dims","rgb-dims-endpoints"].includes(variant)){
  // WebGPU mip dimensions are floor(base / 2^level), clamped to one.
  // Avoid a dynamic texture metadata lookup on every source sample.
  for(const texture of ["backdrop","projectRegionBackdrop"]){
   const a="let dims=vec2<i32>(textureDimensions("+texture+",level));";
   const b="let dims=max(vec2<i32>(1),vec2<i32>(textureDimensions("+texture+",0))>>vec2<u32>(u32(level)));";
   source=once(source,a,b);
  }
 }
 if(["rgb-endpoints","rgb-dims-endpoints"].includes(variant)){
  // The clamped envelope endpoints admit exact finite results without
  // sqrt/division. Preserve negative zero by multiplying the input by 0.
  source=once(source,"let t=lpAir_sat(-d/h);let v=1.0-t;return a*v*v/(1.0+sqrt(t*(2.0-t)));",
   "let t=lpAir_sat(-d/h);if(t==1.0){return a*0.0;}if(t==0.0){return a;}let v=1.0-t;return a*v*v/(1.0+sqrt(t*(2.0-t)));");
 }
 if(["rgb-direct","rgb-direct-matrix","rgb-joint-route-direct","rgb-direct-stencil","rgb-form-stencil"].includes(variant)){
  // Route the identical package evaluator through concrete texture sources.
  // The source-density bias and interpolation remain unchanged; avoid
  // carrying mutable private source selection through every texture read.
  const extract=(str,name)=>{
   const start=str.indexOf("fn "+name+"(");
   if(start<0)throw Error("Missing "+name);
   const open=str.indexOf("{",start);let depth=1,end=open+1;
   while(depth&&end<str.length){if(str[end]==="{")depth++;if(str[end]==="}")depth--;end++;}
   if(depth)throw Error("Unbalanced "+name);
   return str.slice(start,end);
  };
  const original=extract(source,"lpAir_evaluateOpaqueRgbSource");
  const concrete=(name,sample)=>{
   let fn=once(original,"lpAir_evaluateOpaqueRgbSource(q:lpAir_Query)",name+"(q:lpAir_Query,bias:f32)");
   return fn.replace(/lpAir_sampleAir\(([^,]+),([^,]+),q\.flags\.y\)/g,(_,uv,lod)=>sample+"("+uv+","+lod+"+bias)");
  };
  const variants=[concrete("lpApexBackdrop","mipSample"),concrete("lpApexRaw","projectRegionCaptureSample")];
  source=once(source,original,original+"\n"+variants.join("\n")+
   "\nfn lpApexDispatch(q:lpAir_Query)->lpAir_Result{if(lpSourceCanvas"+(variant==="rgb-joint-route-direct"?"||state.fit.w<=0.0":"")+"){return lpAir_evaluateOpaqueRgbSource(q);}if(lpSourceRaw){return lpApexRaw(q,lpSourceBias);}return lpApexBackdrop(q,lpSourceBias);}");
  // Keep the package's generic route for canvas and all original operands.
  for(const name of ["lpThemeSurface","lpThemeClockBase","composeGlassSilhouette"]){
   const f=extract(source,name);
   source=once(source,f,once(f,"lpAir_evaluateOpaqueRgbSource(q)","lpApexDispatch(q)"));
  }
 }
 if(["rgb-matrix","rgb-direct-matrix"].includes(variant)){
  const original=` var rows:array<vec4<f32>,4>;var bias:vec4<f32>;
 for(var i=0u;i<4u;i++){
  let k=i*5u;
  rows[i]=vec4<f32>(select(lpClockMatrix0[k],lpClockMatrix1[k],which==1u),select(lpClockMatrix0[k+1u],lpClockMatrix1[k+1u],which==1u),select(lpClockMatrix0[k+2u],lpClockMatrix1[k+2u],which==1u),select(lpClockMatrix0[k+3u],lpClockMatrix1[k+3u],which==1u));
  bias[i]=select(lpClockMatrix0[k+4u],lpClockMatrix1[k+4u],which==1u);
 }`;
  const sel=k=>"select(lpClockMatrix0["+k+"u],lpClockMatrix1["+k+"u],which==1u)";
  source=once(source,original," let rows=array<vec4<f32>,4>("+[0,5,10,15].map(k=>"vec4<f32>("+[0,1,2,3].map(i=>sel(k+i)).join(",")+")").join(",")+");\n let bias=vec4<f32>("+[4,9,14,19].map(sel).join(",")+");");
 }
 if(variant==="rgb-unroll"){
  // Preserve each branch and each subtraction in its original order;
  // expose the three known constant indices to the shader compiler.
  const loop="var w=weights.x;for(var i=0u;i<3u;i++){let a=weights[i+1u];if(a!=0.0){let lo=distances[i];let hi=distances[i+1u];if(hi==lo){w-=a*select(0.0,1.0,d>lo);}else{w-=a*lpAir_sat((d-lo)/(hi-lo));}}}return w;";
  const component=["x","y","z","w"];
  const unrolled="var w=weights.x;"+[0,1,2].map(i=>"{let a=weights."+component[i+1]+";if(a!=0.0){let lo=distances."+component[i]+";let hi=distances."+component[i+1]+";if(hi==lo){w-=a*select(0.0,1.0,d>lo);}else{w-=a*lpAir_sat((d-lo)/(hi-lo));}}}").join("")+"return w;";
  source=once(source,loop,unrolled);
 }
 if(variant==="rgb-apex-only"){
  // Apex region tags never select Studio exposure, native-window bindings,
  // or canvas clocks. Eliminate these branches without touching the AIR
  // evaluator, the query construction arithmetic, or interpolation.
  source=once(source,"let lod=select(z+lpSourceBias,studioBlur(z+lpSourceBias),lpSourceCanvas);","let lod=z+lpSourceBias;");
  source=once(source," if(lpSourceCanvas){c=vec4<f32>(studioExposure(c.rgb),c.a);}","");
  source=once(source," if(windowTag>2.5){q=lpWindowQuery(windowTag,signed,normal,uv,extent,scale*max(windowScale,.0001));}","");
  source=once(source," if(windowTag>2.5){return c;}","");
  source=once(source," if(canvas){q.lens.x*=studioValue(5u,1.0);q.lens.y*=max(.05,studioValue(6u,1.0));}","");
  source=once(source," if(canvas){q.bleedParameters.x*=studioValue(5u,1.0);q.bleedParameters.y*=max(.05,studioValue(6u,1.0));}","");
  source=once(source,"lpSourceCanvas=canvas;lpSourceRaw=rawArtwork&&!canvas;","lpSourceCanvas=false;lpSourceRaw=rawArtwork;");
  source=once(source,"let w=select(1.0,max(.05,studioValue(1u,1.0)),canvas);","let w=1.0;");
  source=once(source," if(canvas){a=clamp(studioValue(0u,1.0)*pow(a,studioValue(2u,1.0))*studioCurve(9u,-signed/(scale*.75*w)),0.0,1.0);}","");
 }
 if(["rgb-fetch","rgb-fetch-occlusion"].includes(variant)){
  // The admitted opaque source is finite and nonnegative. The original
  // interpolation at an integral LOD is exactly the lower texel blend.
  // Isolate this optimization from every previous arithmetic experiment.
  source=once(source,"return mix(levelBilinear(uv,lo),levelBilinear(uv,hi),fract(chosen));",
   "let a=levelBilinear(uv,lo);let f=fract(chosen);if(f==0.0||lo==hi){return a;}return mix(a,levelBilinear(uv,hi),f);");
  source=once(source,"return mix(projectRegionCaptureLevel(uv,lo),projectRegionCaptureLevel(uv,hi),fract(chosen));",
   "let a=projectRegionCaptureLevel(uv,lo);let f=fract(chosen);if(f==0.0||lo==hi){return a;}return mix(a,projectRegionCaptureLevel(uv,hi),f);");
 }
 if(["rgb-fetch-occlusion","rgb-occlusion","rgb-joint-occlusion","rgb-split"].includes(variant)){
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
 if(["rgb-hybrid-form","rgb-hybrid-stencil","rgb-hybrid","rgb-joint-route-direct","rgb-joint-emission","rgb-joint-retain-card","rgb-joint","rgb-joint-exact","rgb-joint-stable","rgb-joint-occlusion","rgb-split"].includes(variant)){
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
 if(["rgb-hybrid","rgb-hybrid-cache","rgb-hybrid-stencil","rgb-hybrid-form"].includes(variant))source+="\n// APEX_ROUTE_DIRECT_PIPELINE\n";
 if(["rgb-hybrid-stencil","rgb-hybrid-form"].includes(variant))source+="\n// APEX_STENCIL_CARD_PIPELINE\n";
 if(variant==="rgb-hybrid-form")source+="\n// APEX_SPECIAL_FORM_PIPELINE\n";
 if(variant==="rgb-form-stencil"){
  // This module is used only for the admitted ordinary form pass, not
  // Home, detail, route captures or transition frames. Keep the exact
  // concrete-source math and remove unreachable material families.
  const extract=(str,name)=>{
   const start=str.indexOf("fn "+name+"(");if(start<0)throw Error("Missing "+name);
   const open=str.indexOf("{",start);let depth=1,end=open+1;
   while(depth&&end<str.length){if(str[end]==="{")depth++;if(str[end]==="}")depth--;end++;}
   if(depth)throw Error("Unbalanced "+name);return str.slice(start,end);
  };
  const branch=(str,condition,keep)=>{
   const start=str.indexOf("if("+condition+"){");if(start<0)throw Error("Missing form branch "+condition);
   const open=str.indexOf("{",start);let depth=1,end=open+1;
   while(depth&&end<str.length){if(str[end]==="{")depth++;if(str[end]==="}")depth--;end++;}
   const body=str.slice(open+1,end-1);let finish=end;
   if(str.slice(end,end+5)==="else{"){depth=1;finish=end+5;while(depth&&finish<str.length){if(str[finish]==="{")depth++;if(str[finish]==="}")depth--;finish++;}}
   return str.slice(0,start)+(keep?"{"+body+"}":"")+str.slice(finish);
  };
  const f=extract(source,"fsGlass");
  let g=once(f,"let split=region.params.x>0.0 && in.local.y>=tile.rect.w-region.params.x;","let split=false;");
  g=once(g,"let dropdown=profile.optics.x>1.5 && profile.optics.x<2.5;","let dropdown=false;");
  g=once(g,"let clockText=profile.optics.x>2.5;","let clockText=false;");
  g=once(g,"let authPane=tile.properties.y<0.0;","let authPane=true;");
  g=once(g,"let routePane=authPane && state.fit.w>0.0;","let routePane=true;");
  g=g.replaceAll("region.face2.w>2.5","false").replaceAll("region.face2.w>1.5","false");
  source=once(source,f,g);
  const optical=extract(source,"lpApexBackdrop");
  let form=once(optical,"lpApexBackdrop(q:lpAir_Query,bias:f32)","lpApexForm(q:lpAir_Query,bias:f32)");
  form=branch(form,"q.holding.y==1.0",true);
  for(const c of ["q.flags.z==1.0&&q.bleedParameters.w!=0.0","q.holding.z>0.0","q.output.z>0.0"])form=branch(form,c,false);
  form=branch(form,"q.opacity.z!=0.0",true);
  source=once(source,optical,optical+"\n"+form);
  const surface=extract(source,"lpThemeSurface");
  let simple=branch(surface,"windowTag>2.5",false);
  simple=branch(simple,"windowTag>2.5",false);
  simple=once(simple,"lpApexDispatch(q)","lpApexForm(q,lpSourceBias)");
  source=once(source,surface,simple);
 }
 if(["rgb-direct-stencil","rgb-form-stencil"].includes(variant))source+=`
@fragment fn fsApexMask(in:GlassOut)->@location(0) vec4<f32>{
 let tile=tiles[in.tileIndex];let dimensions=tile.rect.zw;
 var field:vec3<f32>;
 if(tile.properties.w==6.0){field=cssCapsuleSDF(in.local,dimensions);}
 else if(tile.properties.w==4.0){field=mode4SDF(in.local,dimensions,tile.properties.x);}
 else{field=mode5SDF(in.local,dimensions,tile.cornerRadii);}
 let nativeWidth=max(nativeHalf1(fwidth(field.x)),nativeHalf1(0.0001));
 let signedRatio=nativeHalf1(-field.x/nativeWidth);
 // A deep opaque interior is deliberately stricter than the source's
 // 0.5 ratio coverage saturation. No antialias or transition pixels enter.
 if(signedRatio<4.0||tile.properties.y>=0.0||tile.properties.y==-8.0||tile.motion.z!=1.0||tile.motion.w!=0.0){discard;}
 return vec4<f32>(0.0);
}
`;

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
 // Conservative retained route experiment. Same shader and source textures;
 // only scissored redraw of changed instances may replace full redraw.
 s=once(s,'  const retainRouteEnabled=new URLSearchParams(location.search).get("glass-route-retain")!=="off";',`  const retainRouteEnabled=new URLSearchParams(location.search).get("glass-route-retain")!=="off";
  const apexKernel=new URLSearchParams(location.search).get("apex-lp26-kernel");
  const apexRetainVariant=["rgb-retain","rgb-clip-retain","rgb-joint-retain-card","rgb-joint-emission","rgb-joint-route-direct","rgb-hybrid","rgb-hybrid-cache","rgb-hybrid-stencil","rgb-hybrid-form"].includes(apexKernel);
  let apexNativeClip=apexKernel==="rgb-clip-retain";
  const apexClipProof=apexNativeClip&&new URLSearchParams(location.search).has("apex-clip-proof");
  const apexJointEmissionProof=["rgb-joint-emission","rgb-joint-route-direct","rgb-hybrid","rgb-hybrid-cache","rgb-hybrid-stencil","rgb-hybrid-form"].includes(apexKernel)&&new URLSearchParams(location.search).has("apex-joint-emission-proof");
  let apexJointEmissionPending=false,apexJointEmissionFailed=false;const apexJointEmissionReceipts=[];
  let apexClipFailed=false,apexClipPending=false,apexClockProofEntries=null;const apexClipReceipts=[];
  const apexRetainProof=apexRetainVariant&&new URLSearchParams(location.search).has("apex-retain-proof");
  let apexRetainFailed=false,apexRetainPending=false;
  const apexRetainReceipts=[];
  function compareRetainedRoute(encoder,plan){
    if(!apexRetainProof||apexRetainFailed||apexRetainPending||plan.full||!plan.rects.length||apexRetainReceipts.length>=24)return;
    apexRetainPending=true;
    const width=physicalWidth,height=physicalAuthHeight,stride=Math.ceil(width*4/256)*256,length=stride*height;
    const full=device.createTexture({label:"Independent full route redraw proof",size:[width,height,1],format,usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.COPY_SRC});
    const read=device.createBuffer({size:length*2,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
    const pass=encoder.beginRenderPass({label:"Independent full route redraw proof",colorAttachments:[{view:full.createView(),loadOp:"clear",clearValue:[0,0,0,0],storeOp:"store"}]});
    drawRoutePanes(pass);pass.end();
    encoder.copyTextureToBuffer({texture:retainedRoute},{buffer:read,bytesPerRow:stride,rowsPerImage:height},[width,height,1]);
    encoder.copyTextureToBuffer({texture:full},{buffer:read,offset:length,bytesPerRow:stride,rowsPerImage:height},[width,height,1]);
    // renderAuthOnly submits synchronously before this microtask maps.
    const frame=audit.frameCount,dirty=plan.area||0,rects=plan.rects.length;
    queueMicrotask(async()=>{
      try{
        await read.mapAsync(GPUMapMode.READ);const bytes=new Uint8Array(read.getMappedRange());let differences=0,nonzero=0;
        for(let y=0;y<height;y++)for(let x=0;x<width*4;x++){const i=y*stride+x;differences+=bytes[i]!==bytes[i+length];nonzero+=bytes[i+length]!==0;}
        apexRetainReceipts.push({frame,dirty,rects,width,height,bytes:width*height*4,differences,nonzero});
        if(differences||!nonzero)apexRetainFailed=true;
      }catch(error){apexRetainFailed=true;apexRetainReceipts.push({error:String(error)});}
      finally{read.destroy();full.destroy();apexRetainPending=false;audit.apexRetainedProof={failed:apexRetainFailed,receipts:[...apexRetainReceipts]};if(apexRetainFailed){retainedRouteSnapshot=null;requestRender();}}
    });
  }`);
 s=once(s,"  function retainedProjectPlan(panes){\n    const project=fixedProjectRoot();",`  function retainedProjectPlan(panes){
    const project=fixedProjectRoot();
    if(apexRetainProof)audit.apexRetainAdmission={enabled:retainRouteEnabled,variant:apexRetainVariant,failed:apexRetainFailed,project:!!project,grid:!!project?.querySelector(".project-showcase-grid"),className:project?.className,layers:routeActiveLayers.length,sourceEntries:routeSourceEntries.map(a=>a.length),offset:authUniform[11],translation:authUniform[19],tileCount,activeRoutePaneCount,panes:panes.length,compositor:authUsesCompositor(),dropdown:dropdownSlots.some(Boolean),tags:panes.map((_,i)=>tileData[(tileCount+i)*TILE_FLOATS+5]),dismiss:panes.map((_,i)=>tileData[(tileCount+i)*TILE_FLOATS+19])};`);
 s=once(s,'if(!retainRouteEnabled||!continuous||dpr<.5||dpr>4||!project||!project.querySelector(".project-showcase-grid")||',`if(!retainRouteEnabled||(!continuous&&(!apexRetainVariant||apexRetainFailed))||dpr<.5||dpr>4||!project||!project.querySelector(".project-showcase-grid")||`);
 s=once(s,'    const globals=[audit.sceneBuilds,glyphMaskKey,...authUniform.slice(0,2),...authUniform.slice(3,8),...authUniform.slice(11)].join("|");',`    // In the analytical renderer, explicitly invalidate on any actual source
    // upload/capture. An unchanged atlas view alone cannot prove unchanged bytes.
    if(apexRetainVariant&&(tileCount!==0||activeRoutePaneCount!==panes.length||authUsesCompositor()||dropdownSlots.some((v,i)=>v&&tileData[(tileCount+i)*TILE_FLOATS+18]>0)||panes.some((_,i)=>tileData[(tileCount+i)*TILE_FLOATS+5]>=0))){retainedRouteSnapshot=null;return null;}
    const sourceEpoch=apexRetainVariant?[projectRegionCaptureFrames,audit.glassSilhouettes?.uploads,audit.glassSilhouettes?.coverageUploads,glyphMaskGeometryKey]:[];
    const globals=[audit.sceneBuilds,glyphMaskKey,...sourceEpoch,...authUniform.slice(0,2),...authUniform.slice(3,8),...authUniform.slice(11)].join("|");`);
 s=once(s,'coverage:silhouetteAtlas.coverageView,field:continuous?.fieldView,glyph:glyphMaskTexture};','coverage:silhouetteAtlas.coverageView,field:continuous?.fieldView,glyph:glyphMaskTexture,source:projectRegionSceneView,backdrop:sceneView};');
 s=once(s,'prior.coverage!==next.coverage||prior.field!==next.field||prior.glyph!==next.glyph||','prior.coverage!==next.coverage||prior.field!==next.field||prior.glyph!==next.glyph||prior.source!==next.source||prior.backdrop!==next.backdrop||');
 s=once(s,'if(!plan.full&&!plan.rects.length){retainedStats.unchangedFrames++;','if(!plan.full&&!plan.rects.length){compareRetainedRoute(encoder,plan);retainedStats.unchangedFrames++;');
 s=once(s,'    encoder.copyTextureToTexture({texture:retainedRoute},{texture:authContext.getCurrentTexture()},[physicalWidth,physicalAuthHeight,1]);','    compareRetainedRoute(encoder,plan);\n    encoder.copyTextureToTexture({texture:retainedRoute},{texture:authContext.getCurrentTexture()},[physicalWidth,physicalAuthHeight,1]);');
 // Only settled, fully opaque child interiors can hide the form
 // card. Draw the original card shader over the complement of these
 // even-pixel rectangles; all upper panes retain the original draw.
 s=once(s,'  function renderRetainedProject(encoder,plan){',`  function apexCardPlan(){
    if(!["rgb-card-cull","rgb-joint-retain-card","rgb-joint-emission","rgb-joint-route-direct","rgb-hybrid","rgb-hybrid-cache","rgb-hybrid-stencil","rgb-hybrid-form"].includes(audit.apexLP26?.kernelVariant)||tileCount!==0||!audit.authGlass||audit.authGlass.opacity!==1||
      authUsesCompositor()||!authCanvasFixed()||authUniform[11]!==0||authUniform[19]!==0||routeActiveLayers.length||
      routeSourceEntries.some(a=>a.length)||dropdownSlots.some((v,i)=>v&&tileData[i*TILE_FLOATS+18]>0)||
      activeRoutePaneCount<2||tileData[18]!==1||tileData[19]!==0)return null;
    const W=physicalWidth,H=physicalAuthHeight;
    const evenUp=x=>Math.ceil(x/2)*2,evenDown=x=>Math.floor(x/2)*2;
    const x0=Math.max(0,evenDown(tileData[0]-4)),y0=Math.max(0,evenDown(tileData[1]-4));
    const x1=Math.min(W,evenUp(tileData[0]+tileData[2]+4)),y1=Math.min(H,evenUp(tileData[1]+tileData[3]+4));
    if(x1<=x0||y1<=y0)return null;
    const holes=[];
    for(let i=1;i<activeRoutePaneCount;i++){
      const p=i*TILE_FLOATS;
      const [x,y,w,h,r,tag,blur,mode]=tileData.subarray(p,p+8);
      if(![x,y,w,h,r,tag,blur,mode].every(Number.isFinite)||w<=0||h<=0||tag>=0||tag===-8||
        tileData[p+18]!==1||tileData[p+19]!==0||materialData[i*MATERIAL_FLOATS]>1||paneDetailViews[i])continue;
      // At >= k + guard from the long ends, all rounded corner
      // evaluations reduce to the straight side. Cover only the deep
      // central rectangle (including a conservative 8px AA guard).
      const radius=mode===6?Math.min(w,h)*.5:mode===4?Math.abs(r)*1.528665:mode===5?Math.max(...Array.from(tileData.subarray(p+8,p+12),Math.abs))*1.528665:Infinity;
      const gx=w>=h?radius+8:8,gy=w>=h?8:radius+8;
      const l=Math.max(x0,evenUp(x+gx)),t=Math.max(y0,evenUp(y+gy));
      const rr=Math.min(x1,evenDown(x+w-gx)),bb=Math.min(y1,evenDown(y+h-gy));
      if(rr>l&&bb>t)holes.push([l,t,rr,bb]);
    }
    if(!holes.length)return null;
    const ys=[...new Set([y0,y1,...holes.flatMap(r=>[r[1],r[3]])])].sort((a,b)=>a-b);
    const rects=[];
    for(let j=1;j<ys.length;j++){
      const y=ys[j-1],bottom=ys[j];
      const spans=holes.filter(r=>r[1]<=y&&r[3]>=bottom).map(r=>[r[0],r[2]]).sort((a,b)=>a[0]-b[0]);
      let x=x0;
      for(const [l,r] of spans){if(l>x)rects.push([x,y,l-x,bottom-y]);x=Math.max(x,r);}
      if(x<x1)rects.push([x,y,x1-x,bottom-y]);
    }
    const area=rects.reduce((n,r)=>n+r[2]*r[3],0),total=(x1-x0)*(y1-y0);
    if(area>=total*.90||rects.length>48)return null;
    return {rects,removed:total-area,total};
  }
  function apexDrawCard(pass,plan){
    pass.setPipeline(glassPipeline);pass.setBindGroup(0,authGlassGroup);
    for(const r of plan.rects){pass.setScissorRect(...r);pass.draw(6,1,0,0);}
    pass.setScissorRect(0,0,physicalWidth,physicalAuthHeight);
    pass.draw(6,activeRoutePaneCount-1,0,1);
  }
  let apexCardPending=false,apexCardFailed=false;const apexCardReceipts=[];
  function compareApexCard(encoder,plan){
    if(!sourceDiagnostics.has("apex-card-proof")||apexCardPending||apexCardFailed||apexCardReceipts.length>=24)return;
    apexCardPending=true;
    const width=physicalWidth,height=physicalAuthHeight,stride=Math.ceil(width*4/256)*256,length=stride*height;
    const target=device.createTexture({size:[width,height],format,usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.COPY_SRC});
    const read=device.createBuffer({size:length*2,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
    for(let mode=0;mode<2;mode++){
      const pass=encoder.beginRenderPass({label:"Independent covered-card comparison",colorAttachments:[{view:target.createView(),loadOp:"clear",clearValue:[0,0,0,0],storeOp:"store"}]});
      if(mode)apexDrawCard(pass,plan);else{pass.setPipeline(glassPipeline);pass.setBindGroup(0,authGlassGroup);pass.draw(6,activeRoutePaneCount,0,0);}
      pass.end();encoder.copyTextureToBuffer({texture:target},{buffer:read,offset:length*mode,bytesPerRow:stride,rowsPerImage:height},[width,height,1]);
    }
    const frame=audit.frameCount,removed=plan.removed,total=plan.total;
    queueMicrotask(async()=>{
      try{await read.mapAsync(GPUMapMode.READ);const data=new Uint8Array(read.getMappedRange());let differences=0,nonzero=0;
        for(let y=0;y<height;y++)for(let x=0;x<width*4;x++){const i=y*stride+x;differences+=data[i]!==data[i+length];nonzero+=data[i]!==0;}
        apexCardReceipts.push({frame,removed,total,bytes:width*height*4,differences,nonzero});
        if(differences||!nonzero)apexCardFailed=true;
      }catch(error){apexCardFailed=true;apexCardReceipts.push({error:String(error)});}
      finally{read.destroy();target.destroy();apexCardPending=false;audit.apexCardProof={failed:apexCardFailed,receipts:[...apexCardReceipts]};if(apexCardFailed)requestRender();}
    });
  }
  function drawApexCardOrFull(pass,encoder){
    const plan=apexCardFailed?null:apexCardPlan();
    if(!plan){drawApexRange(pass,glassPipeline,authGlassGroup,tileCount,activeRoutePaneCount);return null;}
    apexDrawCard(pass,plan);audit.apexCardCull={frames:(audit.apexCardCull?.frames||0)+1,removed:plan.removed,total:plan.total,rects:plan.rects.length};
    return plan;
  }
  function renderRetainedProject(encoder,plan){`);
 // The LP26 clock is the only consumer of the completed lower layer
 // whenever the Home CTAs have zero tint and no extra clocks are present.
 // Its two displacement envelopes are <=60/64 CSS points. Both actual
 // destination glyph producers normalize their normals to length <=1;
 // LOD bias 2 + bleed log2(8) = 5, so levels 0..7 conservatively cover
 // every trilinear footprint and both derivative quads. Keep dimensions
 // and the exact mip producer. Only skip unobservable source fragments.
 s=once(s,'    if(rendererProfile.createTemplateTopbar){templateTopbarEntries=entries;templateTopbar?.invalidate();}',`    if(apexClipProof||apexJointEmissionProof)apexClockProofEntries=entries;
    if(rendererProfile.createTemplateTopbar){templateTopbarEntries=entries;templateTopbar?.invalidate();}`);
 s=once(s,'    if(extraClocks.size)studioClip=null;',`    const clockClipContract=(slot,screen)=>{
      if(slot<0||screen?.format!=="rgba32float")return false;
      const p=slot*TILE_FLOATS,m=slot*MATERIAL_FLOATS,r=slot*REGION_FLOATS;
      return tileData[p+19]===0&&tileData[p+5]===-8&&materialData[m]===3&&materialData[m+1]===-60&&materialData[m+2]===6&&materialData[m+3]===2&&regionData[r+6]===0&&regionData[r+19]<=1.5;
    };
    const apexConsumers=[[brandIndex,studioScreenBrand],...(actionVisible?[[actionIndex,studioClock]]:[]),...[...extraClocks.values()].filter(c=>homeVisibleRuns(tileCount+c.receipt.slot,1).length).map(c=>[tileCount+c.receipt.slot,c])];
    const apexClipCandidate=apexNativeClip&&!apexClipFailed&&(!fullStudioUnderlay||apexClipProof)&&dismissStart===null&&restoreStart===null&&!continuous&&studioBrand&&!homeCompositeActive&&!canvasStudy&&
      !routeActiveLayers.length&&compositeScene&&uniform[7]<=0&&uniform[11]===0&&uniform[19]===0&&
      compositeScene.width===physicalWidth&&compositeScene.height===physicalHeight&&apexConsumers.every(([slot,screen])=>clockClipContract(slot,screen));
    let nativeClipRects=null;
    if(apexClipCandidate){
      const clips=apexConsumers.map(([slot])=>studioEmission.clip({rect:Array.from(tileData.subarray(slot*TILE_FLOATS,slot*TILE_FLOATS+4)),dismiss:0,dpr,viewport:[physicalWidth,physicalHeight],source:[compositeScene.width,compositeScene.height],nativeLattice:true}));
      if(clips.every(Boolean)){
        // Split the rectangle union into disjoint, even-pixel strips.
        // A source fragment must not be blended twice at intersections.
        const xs=[...new Set(clips.flatMap(r=>[r[0],r[0]+r[2]]))].sort((a,b)=>a-b);
        const rects=[];
        for(let i=1;i<xs.length;i++){
          const x=xs[i-1],w=xs[i]-x;
          const ys=clips.filter(r=>r[0]<=x&&r[0]+r[2]>=x+w).map(r=>[r[1],r[1]+r[3]]).sort((a,b)=>a[0]-b[0]);
          const merged=[];
          for(const y of ys){const last=merged.at(-1);if(last&&y[0]<=last[1])last[1]=Math.max(last[1],y[1]);else merged.push(y);}
          for(const [top,bottom] of merged)rects.push([x,top,w,bottom-top]);
        }
        if(rects.reduce((n,r)=>n+r[2]*r[3],0)<physicalWidth*physicalHeight*.9)nativeClipRects=rects;
      }
    }
    if(apexClipProof)audit.apexClipAdmission={candidate:apexClipCandidate,consumers:apexConsumers.map(([slot,screen])=>({slot,format:screen?.format,tile:Array.from(tileData.subarray(slot*TILE_FLOATS,(slot+1)*TILE_FLOATS)),material:Array.from(materialData.subarray(slot*MATERIAL_FLOATS,(slot+1)*MATERIAL_FLOATS)),region:Array.from(regionData.subarray(slot*REGION_FLOATS,(slot+1)*REGION_FLOATS)),contract:clockClipContract(slot,screen)})),rects:nativeClipRects};
    if(extraClocks.size)studioClip=null;`);
 s=once(s,'source:[compositeScene.width,compositeScene.height]});\n      if(!other)studioClip=null;', 'source:[compositeScene.width,compositeScene.height],nativeLattice:apexClipCandidate});\n      if(!other)studioClip=null;');
 s=once(s,'    if(liveComposite&&compositeScene&&homeCapsuleGroup){',`    if(nativeClipRects)audit.apexNativeClipFrames=(audit.apexNativeClipFrames||0)+1;
    if(liveComposite&&compositeScene&&homeCapsuleGroup){`);
 s=once(s,'      if(studioClip)underlay.setScissorRect(...studioClip);',`      if(nativeClipRects){
        for(const rect of nativeClipRects){
          underlay.setScissorRect(...rect);
          if(tileCount&&!mosaicLayoutDirty){underlay.setPipeline(compositeGlassPipeline);underlay.setBindGroup(0,compositeGlassGroup);drawHomeRuns(underlay, homeRuns);}
          if(studioBrand && !homeCompositeActive && !canvasStudy)studioEmission.draw(underlay,"underlay");
        }
      }
      if(studioClip)underlay.setScissorRect(...studioClip);`);
 s=once(s,'      if(tileCount&&!mosaicLayoutDirty){\n        underlay.setPipeline(compositeGlassPipeline);','      if(!nativeClipRects&&tileCount&&!mosaicLayoutDirty){\n        underlay.setPipeline(compositeGlassPipeline);');
 s=once(s,'      if(studioBrand&&!homeCompositeActive&&!canvasStudy)studioEmission.draw(underlay,"underlay");','      if(!nativeClipRects&&studioBrand&&!homeCompositeActive&&!canvasStudy)studioEmission.draw(underlay,"underlay");');
 s=once(s,'    renderRouteDropdownBackdrop(encoder,panes);\n    const displayView=',`    if(apexClipProof&&nativeClipRects)compareApexClippedFrame(encoder,{homeRuns,brandIndex,actionVisible,actionIndex,studioClip:nativeClipRects});
    renderRouteDropdownBackdrop(encoder,panes);
    const displayView=`);
 // Compare two complete color attachments in the same GPU submission.
 // Both use the real live square buffers and source textures. Full
 // reference mips are independently produced, not copied from the clip.
 s=once(s,'  function render(){',`  function compareApexClippedFrame(encoder,{homeRuns,brandIndex,actionVisible,actionIndex,studioClip}){
    if(!audit.track?.introComplete||!apexClockProofEntries||apexClipPending||apexClipFailed||apexClipReceipts.length>=24)return;
    apexClipPending=true;
    const width=physicalWidth,height=physicalHeight,stride=Math.ceil(width*4/256)*256,length=stride*height;
    const full=rgba16Texture(device,width,height);
    const groups=[];
    for(let level=1;level<full.mipLevelCount;level++)groups.push(device.createBindGroup({layout:mipPipeline.getBindGroupLayout(0),entries:[
      {binding:0,resource:full.createView({baseMipLevel:level-1,mipLevelCount:1})},{binding:1,resource:full.createView({baseMipLevel:level,mipLevelCount:1})}]}));
    const under=encoder.beginRenderPass({label:"Independent unculled LP26 reference",colorAttachments:[{view:full.createView({baseMipLevel:0,mipLevelCount:1}),loadOp:"clear",clearValue:[0,0,0,1],storeOp:"store"}]});
    under.setPipeline(compositeBackdropPipeline);under.setBindGroup(0,compositeBackdropGroup);under.draw(3);
    under.setPipeline(compositeGlassPipeline);under.setBindGroup(0,compositeGlassGroup);drawHomeRuns(under,homeRuns);
    studioEmission.draw(under,"underlay");under.end();mipStudioLowerLayer(encoder,full,groups);
    const view=full.createView(),layout=glassPipeline.getBindGroupLayout(0);
    const fullBrand=device.createBindGroup({layout,entries:apexClockProofEntries(globalsBuffer,view)});
    const fullAction=actionVisible?device.createBindGroup({layout,entries:apexClockProofEntries(globalsBuffer,view,emptyDetailView,false,studioClock.texture)}):null;
    const target=device.createTexture({label:"Exact full Home output comparison",size:[width,height,1],format,usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.COPY_SRC});
    const read=device.createBuffer({size:length*2,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
    for(let mode=0;mode<2;mode++){
      const pass=encoder.beginRenderPass({colorAttachments:[{view:target.createView(),loadOp:"clear",clearValue:[0,0,0,1],storeOp:"store"}]});
      pass.setPipeline(copyPipeline);pass.setBindGroup(0,copyGroup);pass.draw(3);
      pass.setPipeline(glassPipeline);pass.setBindGroup(0,glassGroup);drawHomeRuns(pass,homeRuns);
      studioEmission.draw(pass,"display");
      pass.setPipeline(glassPipeline);pass.setBindGroup(0,glassGroup);drawHomeRuns(pass,homeVisibleRuns(tileCount, audit.homeCtaGlass.count));
      pass.setPipeline(glassPipeline);pass.setBindGroup(0,mode?fullBrand:homeCapsuleGroup);pass.draw(6,1,0,brandIndex);
      for(const [owner,clock] of extraClocks){const slot=tileCount+clock.receipt.slot,group=mode?device.createBindGroup({layout,entries:apexClockProofEntries(globalsBuffer,view,emptyDetailView,false,clock.texture)}):extraGroups.get(owner)?.composite;if(group&&homeVisibleRuns(slot,1).length){pass.setBindGroup(0,group);pass.draw(6,1,0,slot);}}
      if(actionVisible){pass.setBindGroup(0,mode?fullAction:studioClockCompositeGroup);pass.draw(6,1,0,actionIndex);}
      pass.end();encoder.copyTextureToBuffer({texture:target},{buffer:read,offset:mode*length,bytesPerRow:stride,rowsPerImage:height},[width,height,1]);
    }
    const frame=audit.frameCount,phase=audit.mosaicStream?.phase,clip=[...studioClip],glows=audit.streamEmission?.active||0;
    queueMicrotask(async()=>{
      try{
        await read.mapAsync(GPUMapMode.READ);const bytes=new Uint8Array(read.getMappedRange());let differences=0,nonzero=0;
        for(let y=0;y<height;y++)for(let x=0;x<width*4;x++){const i=y*stride+x;differences+=bytes[i]!==bytes[i+length];nonzero+=bytes[i+length]!==0;}
        apexClipReceipts.push({frame,phase,clip,glows,width,height,bytes:width*height*4,differences,nonzero});
        if(differences||!nonzero)apexClipFailed=true;
      }catch(error){apexClipFailed=true;apexClipReceipts.push({error:String(error)});}
      finally{read.destroy();target.destroy();full.destroy();apexClipPending=false;audit.apexClipProof={failed:apexClipFailed,receipts:[...apexClipReceipts]};if(apexClipFailed)requestRender();}
    });
  }
  function render(){`);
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
 s=once(s,'      else drawApexRange(authPass,glassPipeline,authGlassGroup,tileCount,activeRoutePaneCount);\n      authPass.end();',`      else {const plan=drawApexCardOrFull(authPass,encoder);authPass.end();if(plan)compareApexCard(encoder,plan);}
      if(audit.projectGlass||dropdownSlots.some(Boolean)||routeSourceEntries.some(a=>a.length))authPass.end();`);
 s=once(s,'      else drawApexRange(pass,glassPipeline,authGlassGroup,tileCount,activeRoutePaneCount);\n      pass.end();',`      else {const plan=drawApexCardOrFull(pass,encoder);pass.end();if(plan)compareApexCard(encoder,plan);}
      if(audit.projectGlass||dropdownSlots.some(Boolean)||routeSourceEntries.some(a=>a.length))pass.end();`);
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
 // Both attachments use the same source emission shader and blend.
 // In the admitted non-CTA case, combine the two identical source
 // emissions into the already-open dual-target pass. The distinct
 // late-CTA case continues to use both original draws.
 s=once(s,'    if(jointHome){\n      const both=',`    const jointEmission=jointHome&&!apexJointEmissionFailed&&["rgb-joint-emission","rgb-joint-route-direct","rgb-hybrid","rgb-hybrid-cache","rgb-hybrid-stencil","rgb-hybrid-form"].includes(apexKernel)&&studioBrand&&!homeCompositeActive&&!canvasStudy&&Boolean(emission.active)&&studioEmission?.hasJoint;
    if(jointHome){
      const both=`);
 s=once(s,'      both.end();\n      audit.apexJointFrames=',`      if(jointEmission){studioEmission.draw(both,"joint");audit.apexJointEmissionFrames=(audit.apexJointEmissionFrames||0)+1;}
      both.end();
      audit.apexJointFrames=`);
 s=once(s,'if(!jointHome||studioBrand&&!homeCompositeActive&&!canvasStudy&&Boolean(emission.active)){','if(!jointHome||!jointEmission&&studioBrand&&!homeCompositeActive&&!canvasStudy&&Boolean(emission.active)){');
 s=once(s,'      if(!canvasStudy)studioEmission?.draw(pass,"display");','      if(!canvasStudy&&!jointEmission)studioEmission?.draw(pass,"display");');
 // Same-submission dual versus independent emission render. Compare
 // actual completed composite mips and independently rebuilt displays
 // including the unchanged clock draws. Do not admit non-emitting frames.
 s=once(s,'    renderRouteDropdownBackdrop(encoder,panes);\n    const pass=encoder.beginRenderPass({',`    if(apexJointEmissionProof&&jointEmission)compareApexJointEmission(encoder,{homeRuns,brandIndex,actionVisible,actionIndex,emission});
    renderRouteDropdownBackdrop(encoder,panes);
    const pass=encoder.beginRenderPass({`);
 s=once(s,'  function compareApexClippedFrame(encoder,',`  function compareApexJointEmission(encoder,{homeRuns,brandIndex,actionVisible,actionIndex,emission}){
    if(!audit.track?.introComplete||!apexClockProofEntries||apexJointEmissionPending||apexJointEmissionFailed||apexJointEmissionReceipts.length>=24)return;
    apexJointEmissionPending=true;
    const W=physicalWidth,H=physicalHeight,stride=Math.ceil(W*4/256)*256,displayBytes=stride*H;
    const full=rgba16Texture(device,W,H),dummy=rgba16Texture(device,W,H),target=device.createTexture({size:[W,H],format,usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.COPY_SRC});
    const mips=[];let length=displayBytes;
    for(let level=0;level<full.mipLevelCount;level++){
      const width=Math.max(1,W>>level),height=Math.max(1,H>>level),pitch=Math.ceil(width*8/256)*256;
      mips.push({level,width,height,pitch,offset:length});length+=pitch*height;
    }
    const read=device.createBuffer({size:length*2,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
    const groups=[];
    for(let level=1;level<full.mipLevelCount;level++)groups.push(device.createBindGroup({layout:mipPipeline.getBindGroupLayout(0),entries:[{binding:0,resource:full.createView({baseMipLevel:level-1,mipLevelCount:1})},{binding:1,resource:full.createView({baseMipLevel:level,mipLevelCount:1})}]}));
    const attachment=(t,level=0)=>({view:t.createView({baseMipLevel:level,mipLevelCount:1}),loadOp:"clear",clearValue:[0,0,0,1],storeOp:"store"});
    const under=encoder.beginRenderPass({colorAttachments:[attachment(full)]});
    under.setPipeline(compositeBackdropPipeline);under.setBindGroup(0,compositeBackdropGroup);under.draw(3);
    under.setPipeline(compositeGlassPipeline);under.setBindGroup(0,compositeGlassGroup);drawHomeRuns(under, homeRuns);
    studioEmission.draw(under,"underlay");under.end();mipStudioLowerLayer(encoder,full,groups);
    const fullView=full.createView(),layout=glassPipeline.getBindGroupLayout(0);
    const bind=texture=>device.createBindGroup({layout,entries:apexClockProofEntries(globalsBuffer,fullView,emptyDetailView,false,texture)});
    const brand=bind(null),action=actionVisible?bind(studioClock.texture):null;
    const extras=new Map([...extraClocks].map(([owner,c])=>[owner,bind(c.texture)]));
    for(let mode=0;mode<2;mode++){
      const isDual=mode===1;
      if(isDual){
        const both=encoder.beginRenderPass({colorAttachments:[attachment(target),attachment(dummy)]});
        both.setPipeline(jointCopyPipeline);both.setBindGroup(0,jointCopyGroup);both.draw(3);
        both.setPipeline(jointGlassPipeline);both.setBindGroup(0,jointGlassGroup);drawHomeRuns(both, homeRuns);
        studioEmission.draw(both,"joint");both.end();
      }
      const pass=encoder.beginRenderPass({colorAttachments:[{...attachment(target),loadOp:isDual?"load":"clear"}]});
      if(!isDual){
        pass.setPipeline(copyPipeline);pass.setBindGroup(0,copyGroup);pass.draw(3);
        pass.setPipeline(glassPipeline);pass.setBindGroup(0,glassGroup);drawHomeRuns(pass, homeRuns);
        studioEmission.draw(pass,"display");
      }
      pass.setPipeline(glassPipeline);pass.setBindGroup(0,glassGroup);drawHomeRuns(pass,homeVisibleRuns(tileCount, audit.homeCtaGlass.count));
      pass.setPipeline(glassPipeline);pass.setBindGroup(0,isDual?homeCapsuleGroup:brand);pass.draw(6,1,0,brandIndex);
      for(const [owner,clock] of extraClocks){const slot=tileCount+clock.receipt.slot,group=isDual?extraGroups.get(owner)?.composite:extras.get(owner);if(group&&homeVisibleRuns(slot,1).length){pass.setBindGroup(0,group);pass.draw(6,1,0,slot);}}
      if(actionVisible){pass.setBindGroup(0,isDual?studioClockCompositeGroup:action);pass.draw(6,1,0,actionIndex);}
      pass.end();encoder.copyTextureToBuffer({texture:target},{buffer:read,offset:mode*length,bytesPerRow:stride,rowsPerImage:H},[W,H,1]);
      for(const m of mips)encoder.copyTextureToBuffer({texture:isDual?compositeScene:full,mipLevel:m.level},{buffer:read,offset:mode*length+m.offset,bytesPerRow:m.pitch,rowsPerImage:m.height},[m.width,m.height,1]);
    }
    const frame=audit.frameCount,active=emission.active,phase=audit.track?.phase;
    queueMicrotask(async()=>{
      try{await read.mapAsync(GPUMapMode.READ);const data=new Uint8Array(read.getMappedRange());let differences=0,nonzero=0,bytes=0;
        const attachments=[{name:"display",width:W,height:H,pitch:stride,offset:0,bpp:4},...mips.map(m=>({...m,name:"composite."+m.level,bpp:8}))];
        const detail={};
        for(const a of attachments){let diff=0;for(let y=0;y<a.height;y++)for(let x=0;x<a.width*a.bpp;x++){const i=a.offset+y*a.pitch+x;diff+=data[i]!==data[i+length];nonzero+=data[i]!==0;}detail[a.name]=diff;differences+=diff;bytes+=a.width*a.height*a.bpp;}
        apexJointEmissionReceipts.push({frame,phase,active,bytes,differences,nonzero,detail});
        if(differences||!nonzero)apexJointEmissionFailed=true;
      }catch(error){apexJointEmissionFailed=true;apexJointEmissionReceipts.push({error:String(error)});}
      finally{read.destroy();target.destroy();full.destroy();dummy.destroy();apexJointEmissionPending=false;audit.apexJointEmissionProof={failed:apexJointEmissionFailed,receipts:[...apexJointEmissionReceipts]};if(apexJointEmissionFailed)requestRender();}
    });
  }
  function compareApexClippedFrame(encoder,`);
 // Same-document frozen GPU timing discriminator. This is not a
 // release benchmark: exact source parity, visible startup and input
 // response remain separate gates.
 s=once(s,'      async seekMosaicPhaseForProof(phase){',`      async apexLP26KernelTiming(names,trials=3){
        if(!OFFSCREEN_CI||!opticalAuditPaused||!reducedMotion.matches||!window.__apexBench?.startGpuTiming)throw Error("Frozen native timing proof required");
        const saved=[glassPipeline,compositeGlassPipeline,jointGlassPipeline,jointCopyPipeline,simpleGlassPipeline,simpleCompositePipeline,simpleJointPipeline],savedBatch=apexBatchMips;
        const pairs=new Map(),records=[];
        try{
          for(const name of names){
            const source=name==="legacy"?baseGlassSource:await rendererProfile.linkVariant(baseGlassSource,{device,continuous:!!continuous,audit:{}},name);
            const module=device.createShaderModule({label:"Matched-state "+name,code:source});await compileCheck(module,"Matched-state "+name);
            const split=apexSplitLayout(source,!!continuous),next=createGlassPipelinePair(device,module,format,split);
            const pair=await Promise.all([next.glassPipeline,next.compositeGlassPipeline,...createApexJointPair(module,source,next.glassBlend,!!continuous,split),...apexSimplePair(module,next.glassBlend,split,source.includes("fn fsApexJointGlass("))]);
            pairs.set(name,pair);
          }
          for(let trial=0;trial<trials;trial++){
            const order=trial%2?[...names].reverse():names;
            for(const name of order){
              [glassPipeline,compositeGlassPipeline,jointGlassPipeline,jointCopyPipeline,simpleGlassPipeline,simpleCompositePipeline,simpleJointPipeline]=pairs.get(name);
              apexBatchMips=name!=="legacy";retainedRouteSnapshot=null;rebindGlassGroups();
              render();await device.queue.onSubmittedWorkDone();
              await window.__apexBench.startGpuTiming();
              const before=audit.frameCount,joint=audit.apexJointFrames||0;
              for(let i=0;i<6;i++){render();await device.queue.onSubmittedWorkDone();}
              const result=await window.__apexBench.finishGpuTiming();
              if(result.renderedFrames!==6||result.truncated||audit.frameCount-before!==6)throw Error("Unexpected extra frames");
              records.push({name,trial,msPerFrame:result.totalGpuPassMs/6,jointFrames:(audit.apexJointFrames||0)-joint,passes:result.passes});
            }
          }
          return {route:location.pathname,packageVersion:audit.apexLP26?.version,records,errors:audit.errors};
        }finally{apexBatchMips=savedBatch;[glassPipeline,compositeGlassPipeline,jointGlassPipeline,jointCopyPipeline,simpleGlassPipeline,simpleCompositePipeline,simpleJointPipeline]=saved;retainedRouteSnapshot=null;rebindGlassGroups();}
      },
      async seekMosaicPhaseForProof(phase){`);
 // Separate route shader modules isolate compiler arithmetic from the
 // exact Home module. Bind groups are created against their own pipeline
 // layouts; preserve the same material/storage/source ABI.
 s=once(s,'  async function createPublicPipelines(candidate){',`  async function createApexRoutePair(source,continuous){
    if(continuous||!source.includes("APEX_ROUTE_DIRECT_PIPELINE"))return [null,null];
    const code=await rendererProfile.linkVariant(baseGlassSource,{device,continuous:false,audit:{}},"rgb-direct");
    const module=device.createShaderModule({label:"Independent LP26 route source specialization",code});
    const pair=createGlassPipelinePair(device,module,format);
    const [g,c]=await Promise.all([pair.glassPipeline,pair.compositeGlassPipeline,compileCheck(module,"Independent route optics")]);
    return [g,c];
  }
  async function createPublicPipelines(candidate){`);
 s=once(s,'  const pending={backdropPipeline,mipPipeline,detailMipPipeline,copyPipeline,glassPipeline,compositeBackdropPipeline,compositeGlassPipeline,projectRegionCapturePipeline,jointGlassPipeline,jointCopyPipeline,simpleGlassPipeline,simpleCompositePipeline,simpleJointPipeline};',`  const routePair=createApexRoutePair(glassSource,!!candidate);
  const pending={backdropPipeline,mipPipeline,detailMipPipeline,copyPipeline,glassPipeline,compositeBackdropPipeline,compositeGlassPipeline,projectRegionCapturePipeline,jointGlassPipeline,jointCopyPipeline,simpleGlassPipeline,simpleCompositePipeline,simpleJointPipeline,routeDirectPipeline:routePair.then(p=>p[0]),routeDirectCompositePipeline:routePair.then(p=>p[1])};`);
 s=once(s,'let {glassPipeline,compositeGlassPipeline,jointGlassPipeline,jointCopyPipeline,simpleGlassPipeline,simpleCompositePipeline,simpleJointPipeline}=pipelines;',`let {glassPipeline,compositeGlassPipeline,jointGlassPipeline,jointCopyPipeline,simpleGlassPipeline,simpleCompositePipeline,simpleJointPipeline,routeDirectPipeline,routeDirectCompositePipeline}=pipelines;
  const routePipeline=()=>routeDirectPipeline||glassPipeline,routeUnderlayPipeline=()=>routeDirectCompositePipeline||compositeGlassPipeline;`);
 s=once(s,'    authGlassGroup=device.createBindGroup({\n      layout:glassPipeline.getBindGroupLayout(0),entries:entries(authGlobalsBuffer)','    authGlassGroup=device.createBindGroup({\n      layout:routePipeline().getBindGroupLayout(0),entries:entries(authGlobalsBuffer)');
 s=once(s,'routeCompositeBaseGroup=device.createBindGroup({layout:compositeGlassPipeline.getBindGroupLayout(0),','routeCompositeBaseGroup=device.createBindGroup({layout:routeUnderlayPipeline().getBindGroupLayout(0),');
 s=once(s,'routeMenuGroup=compositeSceneView?device.createBindGroup({layout:glassPipeline.getBindGroupLayout(0),','routeMenuGroup=compositeSceneView?device.createBindGroup({layout:routePipeline().getBindGroupLayout(0),');
 s=once(s,'const pipeline=underlay?compositeGlassPipeline:glassPipeline;','const pipeline=underlay?routeUnderlayPipeline():routePipeline();');
 s=s.replaceAll('setPipeline(glassPipeline);pass.setBindGroup(0,authGlassGroup)','setPipeline(routePipeline());pass.setBindGroup(0,authGlassGroup)');
 s=s.replaceAll('setPipeline(glassPipeline);authPass.setBindGroup(0,authGlassGroup)','setPipeline(routePipeline());authPass.setBindGroup(0,authGlassGroup)');
 s=s.replaceAll('drawApexRange(pass,glassPipeline,authGlassGroup','drawApexRange(pass,routePipeline(),authGlassGroup');
 // The two independent proof hooks compile and swap all actual pipelines.
 s=s.replaceAll('[glassPipeline,compositeGlassPipeline,jointGlassPipeline,jointCopyPipeline,simpleGlassPipeline,simpleCompositePipeline,simpleJointPipeline]','[glassPipeline,compositeGlassPipeline,jointGlassPipeline,jointCopyPipeline,simpleGlassPipeline,simpleCompositePipeline,simpleJointPipeline,routeDirectPipeline,routeDirectCompositePipeline]');
 s=s.replaceAll('...apexSimplePair(module,next.glassBlend,split,source.includes("fn fsApexJointGlass("))])','...apexSimplePair(module,next.glassBlend,split,source.includes("fn fsApexJointGlass(")),...(await createApexRoutePair(source,!!continuous))])');
 // Optional independent GENERAL package reference for dynamic proofs.
 // It is compiled only in explicit proof sessions, never timing or
 // normal pages. Use the actual current source/mask/instance buffers.
 s=once(s,'  async function createPublicPipelines(candidate){',`  async function createApexGeneralProofPair(continuous){
    const q=new URLSearchParams(location.search);
    if(continuous||!q.has("apex-general-reference")||!["apex-joint-emission-proof","apex-retain-proof","apex-card-proof"].some(k=>q.has(k)))return [null,null];
    const code=await rendererProfile.linkVariant(baseGlassSource,{device,continuous:false,audit:{}},"general");
    const module=device.createShaderModule({label:"Independent general LP26 proof",code});
    const pair=createGlassPipelinePair(device,module,format);
    const [g,c]=await Promise.all([pair.glassPipeline,pair.compositeGlassPipeline,compileCheck(module,"General LP26 proof")]);
    return [g,c];
  }
  async function createPublicPipelines(candidate){`);
 s=once(s,'  const routePair=createApexRoutePair(glassSource,!!candidate);','  const routePair=createApexRoutePair(glassSource,!!candidate),generalProofPair=createApexGeneralProofPair(!!candidate);');
 s=once(s,'routeDirectCompositePipeline:routePair.then(p=>p[1])};','routeDirectCompositePipeline:routePair.then(p=>p[1]),apexGeneralProofPipeline:generalProofPair.then(p=>p[0]),apexGeneralProofComposite:generalProofPair.then(p=>p[1])};');
 s=once(s,'  const routePipeline=()=>routeDirectPipeline||glassPipeline,routeUnderlayPipeline=()=>routeDirectCompositePipeline||compositeGlassPipeline;',`  const routePipeline=()=>routeDirectPipeline||glassPipeline,routeUnderlayPipeline=()=>routeDirectCompositePipeline||compositeGlassPipeline;
  const {apexGeneralProofPipeline,apexGeneralProofComposite}=pipelines;
  function withGeneralRouteProof(draw){
    if(!apexGeneralProofPipeline)return draw();
    const save=[routeDirectPipeline,routeDirectCompositePipeline];
    try{routeDirectPipeline=apexGeneralProofPipeline;routeDirectCompositePipeline=apexGeneralProofComposite;rebindGlassGroups();return draw();}
    finally{[routeDirectPipeline,routeDirectCompositePipeline]=save;rebindGlassGroups();}
  }`);
 s=once(s,'    drawRoutePanes(pass);pass.end();\n    encoder.copyTextureToBuffer({texture:retainedRoute}', '    withGeneralRouteProof(()=>drawRoutePanes(pass));pass.end();\n    encoder.copyTextureToBuffer({texture:retainedRoute}');
 s=once(s,'if(mode)apexDrawCard(pass,plan);else{pass.setPipeline(routePipeline());pass.setBindGroup(0,authGlassGroup);pass.draw(6,activeRoutePaneCount,0,0);}','if(mode)apexDrawCard(pass,plan);else withGeneralRouteProof(()=>{pass.setPipeline(routePipeline());pass.setBindGroup(0,authGlassGroup);pass.draw(6,activeRoutePaneCount,0,0);});');
 s=once(s,'audit.apexRetainedProof={failed:apexRetainFailed,receipts:', 'audit.apexRetainedProof={reference:apexGeneralProofPipeline?"general":"same-kernel",failed:apexRetainFailed,receipts:');
 s=once(s,'audit.apexCardProof={failed:apexCardFailed,receipts:', 'audit.apexCardProof={reference:apexGeneralProofPipeline?"general":"same-kernel",failed:apexCardFailed,receipts:');
 // Home general comparison uses independently linked pipeline layouts.
 s=once(s,'    const under=encoder.beginRenderPass({colorAttachments:[attachment(full)]});',`    const referenceGlass=apexGeneralProofPipeline||glassPipeline,referenceComposite=apexGeneralProofComposite||compositeGlassPipeline;
    const referenceBase=device.createBindGroup({layout:referenceGlass.getBindGroupLayout(0),entries:apexClockProofEntries(globalsBuffer,sceneView)});
    const referenceUnder=device.createBindGroup({layout:referenceComposite.getBindGroupLayout(0),entries:apexClockProofEntries(homeCompositeGlobalsBuffer,sceneView,emptyDetailView,!!continuous)});
    const under=encoder.beginRenderPass({colorAttachments:[attachment(full)]});`);
 s=once(s,'    under.setPipeline(compositeGlassPipeline);under.setBindGroup(0,compositeGlassGroup);drawHomeRuns(under, homeRuns);','    under.setPipeline(referenceComposite);under.setBindGroup(0,referenceUnder);drawHomeRuns(under, homeRuns);');
 s=once(s,'const fullView=full.createView(),layout=glassPipeline.getBindGroupLayout(0);','const fullView=full.createView(),layout=referenceGlass.getBindGroupLayout(0);');
 s=once(s,'        pass.setPipeline(glassPipeline);pass.setBindGroup(0,glassGroup);drawHomeRuns(pass, homeRuns);\n        studioEmission.draw(pass,"display");','        pass.setPipeline(referenceGlass);pass.setBindGroup(0,referenceBase);drawHomeRuns(pass, homeRuns);\n        studioEmission.draw(pass,"display");');
 s=once(s,'      pass.setPipeline(glassPipeline);pass.setBindGroup(0,glassGroup);drawHomeRuns(pass,homeVisibleRuns(tileCount, audit.homeCtaGlass.count));\n      pass.setPipeline(glassPipeline);pass.setBindGroup(0,isDual?homeCapsuleGroup:brand);','      pass.setPipeline(isDual?glassPipeline:referenceGlass);pass.setBindGroup(0,isDual?glassGroup:referenceBase);drawHomeRuns(pass,homeVisibleRuns(tileCount, audit.homeCtaGlass.count));\n      pass.setBindGroup(0,isDual?homeCapsuleGroup:brand);');
 s=once(s,'audit.apexJointEmissionProof={failed:apexJointEmissionFailed,receipts:', 'audit.apexJointEmissionProof={reference:apexGeneralProofPipeline?"general":"same-kernel",failed:apexJointEmissionFailed,receipts:');
 // Coverage-only stencil prepass, then the original optical shader.
 // Stencil memory is transient; store nothing. Keep separate exact
 // optical pipelines for the card and upper panes, and only admit fully
 // settled ordinary form surfaces (no source layering or dismissal).
 s=once(s,'  async function createApexGeneralProofPair(continuous){',`  async function createApexStencilPair(source,continuous){
    if(continuous||!source.includes("APEX_STENCIL_CARD_PIPELINE"))return null;
    const form=source.includes("APEX_SPECIAL_FORM_PIPELINE");
    const code=await rendererProfile.linkVariant(baseGlassSource,{device,continuous:false,audit:{}},form?"rgb-form-stencil":"rgb-direct-stencil");
    const module=device.createShaderModule({label:"Original LP26 optics with exact covered-card stencil",code});
    const blend={color:{srcFactor:"src-alpha",dstFactor:"one-minus-src-alpha",operation:"add"},alpha:{srcFactor:"one",dstFactor:"one-minus-src-alpha",operation:"add"}};
    const make=(entry,compare,passOp,writeMask)=>device.createRenderPipelineAsync({
      label:"Covered-card "+entry+" "+compare,layout:"auto",vertex:{module,entryPoint:"vsGlass"},
      fragment:{module,entryPoint:entry,targets:[{format,blend,writeMask}]},primitive:{topology:"triangle-list"},
      depthStencil:{format:"stencil8",stencilFront:{compare,passOp},stencilBack:{compare,passOp},stencilReadMask:255,stencilWriteMask:entry==="fsApexMask"?255:0}
    });
    const [mask,card,upper]=await Promise.all([make("fsApexMask","always","replace",0),make("fsGlass","equal","keep",GPUColorWrite.ALL),make("fsGlass","always","keep",GPUColorWrite.ALL),compileCheck(module,"Covered-card stencil")]);
    return {mask,card,upper,form};
  }
  async function createApexGeneralProofPair(continuous){`);
 s=once(s,'apexGeneralProofComposite:generalProofPair.then(p=>p[1])};','apexGeneralProofComposite:generalProofPair.then(p=>p[1]),apexStencilPipelines:createApexStencilPair(glassSource,!!candidate)};');
 s=once(s,'const {apexGeneralProofPipeline,apexGeneralProofComposite}=pipelines;',`const {apexGeneralProofPipeline,apexGeneralProofComposite,apexStencilPipelines}=pipelines;
  let apexStencilTexture=null,apexStencilGroups=null,apexStencilEntries=null;
  function stencilAttachment(){
    if(!apexStencilTexture||apexStencilTexture.width!==physicalWidth||apexStencilTexture.height!==physicalAuthHeight){
      apexStencilTexture?.destroy();apexStencilTexture=device.createTexture({label:"Transient covered-card stencil",size:[physicalWidth,physicalAuthHeight],format:"stencil8",usage:GPUTextureUsage.RENDER_ATTACHMENT});
    }
    return {view:apexStencilTexture.createView(),stencilClearValue:0,stencilLoadOp:"clear",stencilStoreOp:"discard"};
  }
  function apexStencilPlan(){
    if(!apexStencilPipelines||apexCardFailed||!apexStencilGroups)return null;
    const plan=apexCardPlan();if(!plan)return null;
    if(apexStencilPipelines.form){
      if(authUniform[7]<=0)return null;
      for(let i=0;i<activeRoutePaneCount;i++){
        const p=i*TILE_FLOATS,m=i*MATERIAL_FLOATS,r=i*REGION_FLOATS;
        if(tileData[p+5]>=0||tileData[p+5]===-8||tileData[p+19]!==0||![0,1].includes(materialData[m])||regionData[r]!==0||regionData[r+3]!==0||regionData[r+4]!==0||regionData[r+18]!==0||regionData[r+19]>1.5)return null;
      }
    }
    const slots=[];
    for(let i=1;i<activeRoutePaneCount;i++){
      const p=i*TILE_FLOATS,mode=tileData[p+7],material=materialData[i*MATERIAL_FLOATS];
      if(tileData[p+5]<0&&tileData[p+5]!==-8&&tileData[p+18]===1&&tileData[p+19]===0&&[4,5,6].includes(mode)&&(material===0||material===1)&&!paneDetailViews[i])slots.push(i);
    }
    return slots.length?{...plan,slots,stencil:true}:null;
  }
  function drawApexStencil(pass,plan){
    const p=apexStencilPipelines,g=apexStencilGroups;
    pass.setStencilReference(1);pass.setPipeline(p.mask);pass.setBindGroup(0,g.mask);
    for(const i of plan.slots)pass.draw(6,1,0,i);
    pass.setStencilReference(0);pass.setPipeline(p.card);pass.setBindGroup(0,g.card);pass.draw(6,1,0,0);
    pass.setPipeline(p.upper);pass.setBindGroup(0,g.upper);pass.draw(6,activeRoutePaneCount-1,0,1);
    audit.apexCardCull={frames:(audit.apexCardCull?.frames||0)+1,stencil:true,slots:plan.slots.length,removed:plan.removed,total:plan.total};
  }`);
 s=once(s,'    authDetailEntries=detail=>entries(authGlobalsBuffer,sceneView,detail);',`    if(apexStencilPipelines){
      const entriesForStencil=entries(authGlobalsBuffer);
      const maskBindings=new Set([0,1,2,3,6,8,11]);
      const make=(pipeline,entries)=>device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries});
      apexStencilGroups={mask:make(apexStencilPipelines.mask,entriesForStencil.filter(e=>maskBindings.has(e.binding))),card:make(apexStencilPipelines.card,entriesForStencil),upper:make(apexStencilPipelines.upper,entriesForStencil)};
    }
    authDetailEntries=detail=>entries(authGlobalsBuffer,sceneView,detail);`);
 s=once(s,'      const authPass=encoder.beginRenderPass({\n        colorAttachments:[{view:(OFFSCREEN_CI?offscreenRouteFrame:authContext.getCurrentTexture()).createView(),',`      const stencilPlan=apexStencilPlan();
      const authPass=encoder.beginRenderPass({
        ...(stencilPlan?{depthStencilAttachment:stencilAttachment()}:{}),
        colorAttachments:[{view:(OFFSCREEN_CI?offscreenRouteFrame:authContext.getCurrentTexture()).createView(),`);
 s=once(s,'      authPass.setPipeline(routePipeline());authPass.setBindGroup(0,authGlassGroup);','      if(stencilPlan){drawApexStencil(authPass,stencilPlan);authPass.end();compareApexCard(encoder,stencilPlan);}else{\n      authPass.setPipeline(routePipeline());authPass.setBindGroup(0,authGlassGroup);');
 s=once(s,'      if(audit.projectGlass||dropdownSlots.some(Boolean)||routeSourceEntries.some(a=>a.length))authPass.end();','      if(audit.projectGlass||dropdownSlots.some(Boolean)||routeSourceEntries.some(a=>a.length))authPass.end();\n      }');
 s=once(s,'      const pass=encoder.beginRenderPass({\n        colorAttachments:[{view:authContext.getCurrentTexture().createView(),',`      const stencilPlan=apexStencilPlan();
      const pass=encoder.beginRenderPass({
        ...(stencilPlan?{depthStencilAttachment:stencilAttachment()}:{}),
        colorAttachments:[{view:authContext.getCurrentTexture().createView(),`);
 s=once(s,'      pass.setPipeline(routePipeline());pass.setBindGroup(0,authGlassGroup);\n      if(audit.projectGlass','      if(stencilPlan){drawApexStencil(pass,stencilPlan);pass.end();compareApexCard(encoder,stencilPlan);}else{\n      pass.setPipeline(routePipeline());pass.setBindGroup(0,authGlassGroup);\n      if(audit.projectGlass');
 s=once(s,'      if(audit.projectGlass||dropdownSlots.some(Boolean)||routeSourceEntries.some(a=>a.length))pass.end();','      if(audit.projectGlass||dropdownSlots.some(Boolean)||routeSourceEntries.some(a=>a.length))pass.end();\n      }');
 s=once(s,'const pass=encoder.beginRenderPass({label:"Independent covered-card comparison",colorAttachments:', 'const pass=encoder.beginRenderPass({label:"Independent covered-card comparison",...(mode&&plan.stencil?{depthStencilAttachment:stencilAttachment()}:{}),colorAttachments:');
 s=once(s,'if(mode)apexDrawCard(pass,plan);else withGeneralRouteProof','if(mode){if(plan.stencil)drawApexStencil(pass,plan);else apexDrawCard(pass,plan);}else withGeneralRouteProof');
 s=once(s,'    scene?.destroy();compositeScene?.destroy();','    apexStencilTexture?.destroy();scene?.destroy();compositeScene?.destroy();');
 s=addAuthCache(s,once);
 writeFileSync(renderer,s);

 const emissionPath=join(assets,"home-dashboard/dashboard-studio-logo-emission.js");
 let clipSource=readFileSync(emissionPath,"utf8");
 clipSource=once(clipSource,"studioLogoUnderlayClip({rect,dismiss,dpr,viewport,source})","studioLogoUnderlayClip({rect,dismiss,dpr,viewport,source,nativeLattice=false})");
 clipSource=once(clipSource,"if([sw*dpr/(2*vw),sh*dpr/(2*vh)].some(v=>v<.99||v>1.01))return null;","if(nativeLattice?(sw!==vw||sh!==vh):[sw*dpr/(2*vw),sh*dpr/(2*vh)].some(v=>v<.99||v>1.01))return null;");
 clipSource=once(clipSource,"const pad=68*dpr+4;","const pad=nativeLattice?70*dpr+8:68*dpr+4;");
 clipSource=once(clipSource,"...input.viewport,...input.source];","...input.viewport,...input.source,Boolean(input.nativeLattice)];");
 // Same blend operation, independent hardware quantization to each
 // original attachment format. Never sample either render target.
 clipSource=once(clipSource,'@fragment fn fs(v:V)->@location(0) vec4<f32>{\n  return textureSample(emission,smp,v.uv)*p.opacity.x;\n}',`fn emissionColor(v:V)->vec4<f32>{return textureSample(emission,smp,v.uv)*p.opacity.x;}
@fragment fn fs(v:V)->@location(0) vec4<f32>{return emissionColor(v);}
struct DualEmission{@location(0) display:vec4<f32>,@location(1) underlay:vec4<f32>}
@fragment fn fsJoint(v:V)->DualEmission{let c=emissionColor(v);return DualEmission(c,c);}`);
 clipSource=once(clipSource,'  const [display,underlay]=await Promise.all([make(displayFormat),make("rgba16float")]);',`  const wantJoint=["rgb-joint-emission","rgb-joint-route-direct","rgb-hybrid","rgb-hybrid-cache","rgb-hybrid-stencil","rgb-hybrid-form"].includes(new URLSearchParams(location.search).get("apex-lp26-kernel"));
  const [display,underlay,joint]=await Promise.all([make(displayFormat),make("rgba16float"),wantJoint?device.createRenderPipelineAsync({label:"Exact dual-target authored emission",layout:pipelineLayout,
    vertex:{module:shader,entryPoint:"vs"},fragment:{module:shader,entryPoint:"fsJoint",targets:[{format:displayFormat,blend:screenEmissionBlend},{format:"rgba16float",blend:screenEmissionBlend}]},primitive:{topology:"triangle-list"}}):null]);`);
 clipSource=once(clipSource,'pass.setPipeline(target==="underlay"?underlay:display);','pass.setPipeline(target==="joint"?joint:target==="underlay"?underlay:display);');
 clipSource=once(clipSource,'return {sync,draw,baseView:memo.baseView','return {sync,draw,hasJoint:Boolean(joint),baseView:memo.baseView');
 writeFileSync(emissionPath,clipSource);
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
