/* WebGPU glass: actual GPU mip sampling of the GPU-owned live backdrop.
 * Research authority: liquid-plexiglass-oracle @ 3fd32ed3, 25F80/M2/G14G.
 *
 * Source-backed mathematical stages:
 *   airSupercircleSDF / mode4SDF / mode5SDF: canonical AIR SSA corpus
 *   refractionEnvelope: glass_background_sdf_no_bleed_lph AIR 256-271,
 *                       352-366
 *   blur distribution: same AIR 290-321, refraction-adjusted distance
 *   LOD: same AIR 329-337 / 388-396 / 443-452
 *   geometry fields: foundation/model/geometry_331_compact.json (10 finite)
 *   blur selected input: 52 heldout public geometry, 8 exact encoder joins.
 *
 * GAPS: the precise native mip producer/filter kernel, native LPH shader
 *       full half/f32/G14G rounding equivalence, public clear-state joint
 *       fields, SDF corner writer,
 *       browser presentation colorspace/Q, and universal writer/selection
 *       paths are NOT proven. Constants from separate finite families are
 *       not claimed to be a real joined public clear-style material.
 * We never infer pixel identity from visual matching.
 */
struct Globals {
  viewport: vec4<f32>, // physical W,H,elapsed seconds,DPR
  fit: vec4<f32>,
  pointer: vec4<f32>,  // x,y,enabled,unused
  tint: vec4<f32>,     // matrix-projected RGB and native Float32 opacity lane
  tintMeta: vec4<f32>, // tint enabled, dark scheme, +1 diagnostic overlay / -1 optical-only underlay / 0 display, vertical offset
  homeAperture: vec4<f32>, // CSS scene geometry; negative z selects corner clearing
};
struct Tile {
  rect: vec4<f32>,     // x,y,width,height (physical pixels)
  properties: vec4<f32>,   // radius, entrance delay, selected blur word, SDF mode
  cornerRadii: vec4<f32>,  // native logical corner lane order: TL,TR,BR,BL
  interaction: vec4<f32>,  // browser-only hover, press, local X, local Y
  motion: vec4<f32>,       // velocity XY, browser track opacity Z, spare W
};
@group(0) @binding(0) var backdrop: texture_2d<f32>;
@group(0) @binding(1) var<storage,read> tiles: array<Tile>;
@group(0) @binding(2) var<uniform> state: Globals;
@group(0) @binding(3) var<storage,read> tintTiles: array<vec4<f32>>;
// A one-channel, DOM-font-rasterized GLYPH SHAPE only, never a sampled
// wallpaper or pre-rendered glass image. All optical work stays in fsGlass.
@group(0) @binding(4) var titleGlyphAlpha: texture_2d<f32>;
// Independent material lanes, never overloaded with a route or delay tag.
struct MaterialProfile { optics:vec4<f32>, face0:vec4<f32>, face1:vec4<f32>, face2:vec4<f32> };
@group(0) @binding(5) var<storage,read> materialProfiles:array<MaterialProfile>;
// Height, blur word, artwork layer+1, photo alpha; then optics
// (optics.x: expanded artwork fade strength; optics.y: dedicated hero), face0.rgb: detail fade color, reserved face rows, UV map.
struct GlassRegion { params:vec4<f32>, optics:vec4<f32>, face0:vec4<f32>, face1:vec4<f32>, face2:vec4<f32>, artUV:vec4<f32> };
@group(0) @binding(6) var<storage,read> regions:array<GlassRegion>;
@group(0) @binding(7) var artwork: texture_2d_array<f32>;
// Half-resolution raw project backdrop, built BEFORE any glass draw. It never
// contains a Clear or Regular rendered surface.
@group(0) @binding(8) var projectRegionBackdrop: texture_2d<f32>;
// One native-aspect detail source per exposed pane. The upper artwork and
// lower glass are resolved in the SAME fragment, never two clipped layers.
@group(0) @binding(9) var projectArtworkDetail: texture_2d<f32>;
@group(0) @binding(10) var projectArtworkSampler: sampler;
// Optional authored arbitrary silhouette per owner; no route tags.
struct GlassSilhouette { rect:vec4<f32>, params:vec4<f32>, tint:vec4<f32>, coverageRect:vec4<f32>, coverageMeta:vec4<f32> };
@group(0) @binding(11) var<storage,read> silhouettes:array<GlassSilhouette>;
@group(0) @binding(12) var silhouetteMaskTexture:texture_2d_array<f32>;
@group(0) @binding(13) var silhouetteHazeTexture:texture_2d_array<f32>;
@group(0) @binding(14) var silhouetteVectorCoverage:texture_2d_array<f32>;

struct Full {
  @builtin(position) position: vec4<f32>,
  @location(0) uv: vec2<f32>,
};
@vertex
fn vsCopy(@builtin(vertex_index) i:u32) -> Full {
  var out:Full;
  let uv=vec2<f32>(f32((i<<1u)&2u),f32(i&2u));
  out.uv=uv;
  out.position=vec4<f32>(2.0*uv.x-1.0,1.0-2.0*uv.y,0.0,1.0);
  return out;
}
@fragment
fn fsCopy(input:Full)->@location(0) vec4<f32>{
  let coord=clamp(vec2<i32>(input.position.xy),vec2<i32>(0),
    vec2<i32>(textureDimensions(backdrop,0))-vec2<i32>(1));
  return textureLoad(backdrop,coord,0);
}

struct GlassOut {
  @builtin(position) position: vec4<f32>,
  @location(0) local:vec2<f32>,
  @location(1) @interpolate(flat) tileIndex:u32,
  @location(2) introAlpha:f32,
  @location(3) @interpolate(flat) clockTintBackdropWeights:vec3<f32>,
};
fn ease(t:f32)->f32 {
  // GAP INTERACTION: visual entrance timing approximates original CSS
  // cubic-bezier(.2,.78,.2,1); not a native glass parameter.
  return t*t*(3.0-2.0*t);
}
@vertex
fn vsGlass(@builtin(vertex_index) vertex:u32,
           @builtin(instance_index) instance:u32)->GlassOut{
  var corners=array<vec2<f32>,6>(
    vec2<f32>(0.0,0.0),vec2<f32>(1.0,0.0),vec2<f32>(0.0,1.0),
    vec2<f32>(0.0,1.0),vec2<f32>(1.0,0.0),vec2<f32>(1.0,1.0)
  );
  let tile=tiles[instance];
  let uv=corners[vertex];
  // A negative delay identifies a route-owned DOM glass pane (card or form
  // control). It shares EXACTLY this mosaic shader/pipeline, but not the
  // squares' own intro or dismissal geometry. The DOM Motion transform is
  // already reflected in its live rect from the renderer.
  let authPane=tile.properties.y<0.0;
  let progress=clamp((state.viewport.z-tile.properties.y)/0.4,0.0,1.0);
  let a=select(ease(progress),1.0,authPane);
  let scale=select(0.85+0.15*a,1.0,authPane);
  // Only a slight local expansion; underlying Oracle material coordinates
  // remain unchanged, and no invented large smoke cloud is emitted.
  // Route-owned panes normally keep motion.w=0, preserving sign-in and
  // Projects card optics. The Projects header explicitly reuses the *same*
  // local square dissolution lane while its own route is exiting.
  let dismiss=clamp(tile.motion.w,0.0,1.0);
  let bloom=dismiss*dismiss*(3.0-2.0*dismiss);
  let diffuseScale=vec2<f32>(1.0+0.085*bloom,1.0+0.065*bloom);
  let center=tile.rect.xy+tile.rect.zw*0.5;
  // Allow a narrow fringe beyond the glyph bounds during dissolution.
  let titleGuard=select(vec2<f32>(0.0),vec2<f32>(8.0*state.viewport.w),tile.properties.y==-8.0&&dismiss>0.0);
  let local=uv*tile.rect.zw+(uv*2.0-vec2<f32>(1.0))*titleGuard;
  let p=center+(local-tile.rect.zw*.5)*scale*diffuseScale-vec2<f32>(0.0,state.tintMeta.w);
  var out:GlassOut;
  out.position=vec4<f32>(2.0*p.x/state.viewport.x-1.0,
    1.0-2.0*p.y/state.viewport.y,0.0,1.0);
  out.local=local;
  out.tileIndex=instance;
  out.introAlpha=a;
  out.clockTintBackdropWeights=vec3<f32>(.5,.5,0.0);
  if(tile.properties.y==-8.0 && tintTiles[instance].w>0.0){
    let tint=tintTiles[instance].rgb;
    if(max(tint.r,max(tint.g,tint.b))>.5 && min(tint.r,min(tint.g,tint.b))<1.0){
      out.clockTintBackdropWeights=clockTintBackdrop(tile,regions[instance]);
    }
  }
  return out;
}

// AIR supercircle_sdf returns a <3 x half> vector. If adapter.shader-f16
// is available, round at this actual source conversion point. The fallback
// is Float32 and does NOT claim to reproduce native half arithmetic.
// __ORACLE_HALF_BODY__ is replaced with a WGSL body before compilation.
fn nativeHalf3(v:vec3<f32>)->vec3<f32> {
  __ORACLE_HALF_BODY__
}
// AIR LPH explicit half-to-float boundaries. Keeping these as explicit
// conversions prevents WGSL fast-math from silently eliding source casts.
// G14G precise half operation semantics still requires native validation.
fn nativeHalf1(v:f32)->f32 {
  return nativeHalf3(vec3<f32>(v,0.0,0.0)).x;
}
fn nativeHalf2(v:vec2<f32>)->vec2<f32> {
  return nativeHalf3(vec3<f32>(v,0.0)).xy;
}
fn supercircleSDF(ax:f32,ay:f32,hw:f32,hh:f32,
                  r:f32,bx:f32,by:f32)->vec3<f32>{
  if(r==0.0){
    let d=max(ax-hw,ay-hh);
    return nativeHalf3(vec3<f32>(d,select(0.0,1.0,ax>=hw),
                           select(0.0,1.0,ay>=hh)));
  }
  let ar=abs(r);
  let k=ar*1.5286649465560913;
  let qx=ax-hw;
  let qy=ay-hh;
  let cornerAdj=mix(k,ar,max(bx,by));
  let hx=qx+cornerAdj;
  let hy=qy+cornerAdj;
  let nx0=max(0.0,(qx+k)/k);
  let ny0=max(0.0,(qy+k)/k);
  let rad=length(vec2<f32>(nx0,ny0));
  let big=max(nx0,ny0);
  let small=min(nx0,ny0);
  var u:f32=0.0;
  if(big>0.0){u=clamp(small/big,0.0,1.0);}
  let polynomial=
    (((3.1560099124908447-u*0.9260540008544922)*u
    -3.6412200927734375)*u+1.268030047416687)*u
    +0.2685309946537018;
  let denom=1.0-u*u*clamp(rad,0.0,1.0)*polynomial;
  var inverse:f32=0.0;
  if(denom!=0.0){inverse=1.0/denom;}
  let rounded=rad+1.0-inverse;
  let q2x=max(0.0,nx0*1.5286649465560913-0.5286650061607361);
  let q2y=max(0.0,ny0*1.5286649465560913-0.5286650061607361);
  let smoothValue=length(vec2<f32>(q2x,q2y))*0.6541655659675598+
      0.3458344340324402;
  let a=mix(rounded,smoothValue,bx);
  let b=mix(rounded,smoothValue,by);
  let sign=select(-1.0,1.0,ny0>nx0);
  let control=clamp(0.5-sign+sign*u,0.0,1.0);
  let signed=k*(mix(a,b,control)-1.0);
  let d=min(max(hx,hy),0.0)+signed;
  let n=vec2<f32>(max(hx,0.0),max(hy,0.0));
  let nlen=length(n);
  if(nlen>0.0){
    return nativeHalf3(vec3<f32>(d,n.x/nlen,n.y/nlen));
  }
  return nativeHalf3(vec3<f32>(d,select(0.0,1.0,hx>hy),select(1.0,0.0,hx>hy)));
}
fn cornerFactor(radius:f32,halfSize:f32)->f32{
  if(radius>=0.0){return 1.0;}
  return clamp((-1.5286649465560913-halfSize/radius)*
               -1.891557216644287,0.0,1.0);
}
/* Source: glass_background_sdf_no_bleed_lph AIR lines 864-937.
 * For mode 4, native arg2.z is one positive scalar radius, and arg2.xy
 * are the supercircle blend controls. The 8 retained native same-event joins
 * have (blendX,blendY)=(0,0), transform=identity, normalBlend=0.
 * GAP: public CSS radius -> native scalar producer still not proven.
 */
fn mode4SDF(local:vec2<f32>,size:vec2<f32>,radius:f32)->vec3<f32>{
  let xy=vec2<f32>(local.x-size.x*.5,size.y*.5-local.y);
  let v=supercircleSDF(abs(xy.x),abs(xy.y),size.x*.5,size.y*.5,
                       max(0.0,radius),0.0,0.0);
  let signX=select(-1.0,1.0,xy.x>=0.0);
  let signY=select(-1.0,1.0,xy.y>=0.0);
  // AIR lines 880-933: original Cartesian normal reflection, half
  // multiply and transform, then Y-up -> CSS Y-down.
  return nativeHalf3(vec3<f32>(v.x,v.y*signX,-v.z*signY));
}
/* Source: AIR lines 940-1041 and exact mode-5 CPU state producer.
 * Four signed corner radii are NOT equivalent to four CSS radii by proof.
 * The source signed order is TL,TR,BR,BL and follows native shuffle/order.
 */
fn mode5SDF(local:vec2<f32>,size:vec2<f32>,radii:vec4<f32>)->vec3<f32>{
  let xy=vec2<f32>(local.x-size.x*.5,size.y*.5-local.y);
  let hw=size.x*.5;
  let hh=size.y*.5;
  let r0=radii.x; // top left
  let r1=radii.y; // top right
  let r2=radii.z; // bottom right
  let r3=radii.w; // bottom left
  // AIR lines 943-954: four pairwise signed-radius means followed by
  // exact factor selection (factor=1 for nonnegative pair).
  let f0=cornerFactor((r0+r1)*.5,hw);
  let f1=cornerFactor((r0+r3)*.5,hh);
  let f2=cornerFactor((r3+r2)*.5,hw);
  let f3=cornerFactor((r1+r2)*.5,hh);
  var chosen=supercircleSDF( xy.x, xy.y,hw,hh,r1,f0,f3);
  let topLeft=supercircleSDF(-xy.x, xy.y,hw,hh,r0,f0,f1);
  if(topLeft.x>chosen.x){chosen=vec3<f32>(topLeft.x,-topLeft.y,topLeft.z);}
  let bottomRight=supercircleSDF( xy.x,-xy.y,hw,hh,r2,f2,f3);
  if(bottomRight.x>chosen.x){
    chosen=vec3<f32>(bottomRight.x,bottomRight.y,-bottomRight.z);
  }
  let bottomLeft=supercircleSDF(-xy.x,-xy.y,hw,hh,r3,f2,f1);
  if(bottomLeft.x>chosen.x){
    chosen=vec3<f32>(bottomLeft.x,-bottomLeft.y,-bottomLeft.z);
  }
  // Mode5 AIR lines 994-1039: native normalBlend=0 in retained 8 joins;
  // nonzero normal blend requires its own exact public-state producer.
  return nativeHalf3(vec3<f32>(chosen.x,chosen.y,-chosen.z));
}

/* Analytic CSS round-ended silhouette, not an Apple-native SDF mode.
 * For a square bounds this is a circle; for oblong bounds a capsule.
 * The SAME refraction, LOD, tint and interaction stages consume its
 * normal and signed distance; native mode4/mode5 remain untouched. */
fn cssCapsuleSDF(local:vec2<f32>,size:vec2<f32>)->vec3<f32>{
  let radius=0.5*min(size.x,size.y);
  let segment=max(vec2<f32>(0.0),0.5*(size-vec2<f32>(2.0*radius)));
  let delta=local-0.5*size;
  let offset=delta-clamp(delta,-segment,segment);
  let magnitude=length(offset);
  let normal=select(vec2<f32>(0.0),offset/max(magnitude,0.00001),
    magnitude>0.00001);
  return nativeHalf3(vec3<f32>(magnitude-radius,normal));
}
/* AIR glass_background_sdf_no_bleed_lph lines 256-271 and 352-366:
 * uniform float -> HALF, multiply/saturate in HALF, 2-t, multiply, HALF
 * sqrt/saturate, amount*root, amount-difference; return HALF displacement.
 * The AIR adds d after this for refraction-adjusted blur distance, not UV.
 */
fn refractionEnvelope(d:f32,amount:f32,invHeight:f32)->f32{
  let halfInv=nativeHalf1(invHeight);
  let halfAmount=nativeHalf1(amount);
  let halfDistance=nativeHalf1(d);
  let t=clamp(nativeHalf1(nativeHalf1(-halfDistance)*halfInv),0.0,1.0);
  let twoMinus=nativeHalf1(2.0-t);
  let root=nativeHalf1(sqrt(nativeHalf1(twoMinus*t)));
  let clipped=clamp(root,0.0,1.0);
  let weighted=nativeHalf1(clipped*halfAmount);
  return nativeHalf1(halfAmount-weighted);
}
fn thresholdMix(d:f32)->f32{
  // 0.300048828125, -1, -.5 retained from ONE joint PRIVATE diagnostic.
  // GAP PUBLIC-CLEAR-MATERIAL: not an established public Clear selection.
  return 0.300048828125*clamp((d+1.0)*2.0,0.0,1.0);
}
fn ramp(d:f32,a:f32,b:f32)->f32{
  if(a==b){
    return select(0.0,1.0,d>a);
  }
  return clamp((d-a)/(b-a),0.0,1.0);
}
fn blurDistribution(distance:f32,minDimension:f32)->f32{
  // AIR 290-320, 369-380: 3 Float32 FMA+saturate ramps become half,
  // then half alpha multiplication, ordered half addition, half subtraction.
  // Native alpha=(1,.5,0,-.5); distances=(-.5*d,-1,0,0).
  // Zero-span last ramp uses the retained NaN->0/Inf->clamp branch.
  let near=nativeHalf1(ramp(distance,-0.5*minDimension,-1.0));
  let far=nativeHalf1(ramp(distance,0.0,0.0));
  let weightedNear=nativeHalf1(near*.5);
  let weightedFar=nativeHalf1(far*(-.5));
  let sum=nativeHalf1(nativeHalf1(weightedNear+0.0)+weightedFar);
  return nativeHalf1(1.0-sum);
}
/* AIR 321-337 and 379-397: float blur-word × half distribution -> half,
 * half branch, HALF log2, HALF max(0), then convert to Float32 sampler LOD.
 * In native G14G, exact log2/rounding semantics remain an open SR proof.
 */
fn glassLOD(blurWord:f32,dist:f32)->f32{
  let t=nativeHalf1(blurWord*nativeHalf1(dist));
  let selected=select(t,nativeHalf1(1.0+0.5*t),t<2.0);
  return nativeHalf1(max(0.0,nativeHalf1(log2(max(selected,0.000001)))));
}

/* Fully explicit bilinear+trilinear texture loads. This removes dependence
 * on driver-selected sampleLevel filtering/mipmap generation. The native
 * G14G shader's interpolation/precision is not yet proven equal to these
 * Float32 operations. GAP R-SAMPLING remains documented.
 */
fn levelBilinear(uvIn:vec2<f32>,level:i32)->vec4<f32>{
  let dims=vec2<i32>(textureDimensions(backdrop,level));
  let maxCoord=vec2<f32>(dims-vec2<i32>(1));
  let texel=clamp(uvIn*vec2<f32>(dims)-vec2<f32>(0.5),
                  vec2<f32>(0.0),maxCoord);
  let origin=vec2<i32>(floor(texel));
  let next=min(origin+vec2<i32>(1),dims-vec2<i32>(1));
  let weight=fract(texel);
  let a=textureLoad(backdrop,origin,level);
  let b=textureLoad(backdrop,vec2<i32>(next.x,origin.y),level);
  let c=textureLoad(backdrop,vec2<i32>(origin.x,next.y),level);
  let d=textureLoad(backdrop,next,level);
  let upper=mix(a,b,weight.x);
  let lower=mix(c,d,weight.x);
  return mix(upper,lower,weight.y);
}
fn mipSample(uv:vec2<f32>,lod:f32)->vec4<f32>{
  let maxLevel=f32(textureNumLevels(backdrop)-1u);
  let chosen=clamp(lod,0.0,maxLevel);
  let lo=i32(floor(chosen));
  let hi=min(lo+1,i32(maxLevel));
  return mix(levelBilinear(uv,lo),levelBilinear(uv,hi),fract(chosen));
}

// Same explicit bilinear/trilinear interpolation for original artwork.
fn artLevel(uv:vec2<f32>,layer:i32,level:i32)->vec4<f32>{
  let dims=vec2<i32>(textureDimensions(artwork,level));
  let p=clamp(uv*vec2<f32>(dims)-vec2<f32>(0.5),vec2<f32>(0.0),vec2<f32>(dims-vec2<i32>(1)));
  let o=vec2<i32>(floor(p));let n=min(o+vec2<i32>(1),dims-vec2<i32>(1));let t=fract(p);
  let a=textureLoad(artwork,o,layer,level);
  let b=textureLoad(artwork,vec2<i32>(n.x,o.y),layer,level);
  let c=textureLoad(artwork,vec2<i32>(o.x,n.y),layer,level);
  let d=textureLoad(artwork,n,layer,level);
  return mix(mix(a,b,t.x),mix(c,d,t.x),t.y);
}
fn artSample(uv:vec2<f32>,layer:i32,lod:f32)->vec4<f32>{
  let maxLevel=f32(textureNumLevels(artwork)-1u);
  let chosen=clamp(lod,0.0,maxLevel);
  let lo=i32(floor(chosen));let hi=min(lo+1,i32(maxLevel));
  return mix(artLevel(uv,layer,lo),artLevel(uv,layer,hi),fract(chosen));
}

// A source-only draw into the half-resolution native-style capture.
// The same live card rect, original artwork UV and DOM opacity are used,
// but NO glass face, refraction, tint, hover light or previous glass draw.
@vertex
fn vsProjectRegionCapture(@builtin(vertex_index) vertex:u32,
                    @builtin(instance_index) instance:u32)->GlassOut{
  var corners=array<vec2<f32>,6>(
    vec2<f32>(0.0,0.0),vec2<f32>(1.0,0.0),vec2<f32>(0.0,1.0),
    vec2<f32>(0.0,1.0),vec2<f32>(1.0,0.0),vec2<f32>(1.0,1.0)
  );
  let tile=tiles[instance];
  let local=corners[vertex]*tile.rect.zw;
  let p=tile.rect.xy+local-vec2<f32>(0.0,state.pointer.w);
  let extent=vec2<f32>(state.viewport.x,max(1.0,state.fit.w));
  var out:GlassOut;
  out.position=vec4<f32>(2.0*p.x/extent.x-1.0,1.0-2.0*p.y/extent.y,0.0,1.0);
  out.local=local;out.tileIndex=instance;out.introAlpha=1.0;
  return out;
}
@fragment
fn fsProjectRegionCapture(in:GlassOut)->@location(0) vec4<f32>{
  let tile=tiles[in.tileIndex];
  let region=regions[in.tileIndex];
  let opacity=clamp(region.params.w,0.0,1.0);
  let uv=(in.local/max(tile.rect.zw,vec2<f32>(1.0)))*region.artUV.xy+region.artUV.zw;
  // Evaluate derivatives before any divergent discard or branch.
  let dx=length(dpdx(uv)*512.0);
  let dy=length(dpdy(uv)*512.0);
  var field:vec3<f32>;
  if(tile.properties.w==4.0){field=mode4SDF(in.local,tile.rect.zw,tile.properties.x);}
  else{field=mode5SDF(in.local,tile.rect.zw,tile.cornerRadii);}
  let coverage=clamp(0.5-field.x/max(fwidth(field.x),0.0001),0.0,1.0);
  if(region.params.x<=0.0||coverage<=0.0){discard;}
  // Keep the original decoded artwork unmodified above the partition.
  // Below it, the region color (black for gallery cards) is composited into the RAW backdrop before the glass
  // samples its mip chain. Nothing is painted on top of the glass.
  let bandTop=tile.rect.w-region.params.x;
  let fade=clamp(region.optics.x,0.0,1.0)*
    smoothstep(0.0,1.0,clamp((in.local.y-bandTop)/max(region.params.x,1.0),0.0,1.0));
  if((region.params.z<=0.0||opacity<=0.0)&&fade<=0.0){discard;}
  var paint=vec4<f32>(0.0);
  if(region.params.z>0.0&&opacity>0.0){
    paint=artSample(uv,i32(region.params.z)-1,log2(max(max(dx,dy),1.0)));
  }
  let alpha=clamp(paint.a*opacity,0.0,1.0);
  if(fade<=0.0){return vec4<f32>(paint.rgb,alpha*coverage);}
  let combined=alpha*(1.0-fade)+fade;
  let rgb=(paint.rgb*alpha*(1.0-fade)+region.face0.rgb*fade)/max(combined,0.00001);
  return vec4<f32>(rgb,combined*coverage);
}
fn projectRegionCaptureLevel(uvIn:vec2<f32>,level:i32)->vec4<f32>{
  let dims=vec2<i32>(textureDimensions(projectRegionBackdrop,level));
  let maxCoord=vec2<f32>(dims-vec2<i32>(1));
  let p=clamp(uvIn*vec2<f32>(dims)-vec2<f32>(0.5),vec2<f32>(0.0),maxCoord);
  let o=vec2<i32>(floor(p));let n=min(o+vec2<i32>(1),dims-vec2<i32>(1));let t=fract(p);
  return mix(mix(textureLoad(projectRegionBackdrop,o,level),
    textureLoad(projectRegionBackdrop,vec2<i32>(n.x,o.y),level),t.x),
    mix(textureLoad(projectRegionBackdrop,vec2<i32>(o.x,n.y),level),
    textureLoad(projectRegionBackdrop,n,level),t.x),t.y);
}
fn projectRegionCaptureSample(uv:vec2<f32>,lod:f32)->vec4<f32>{
  let maximum=f32(textureNumLevels(projectRegionBackdrop)-1u);
  let chosen=clamp(lod,0.0,maximum);
  let lo=i32(floor(chosen));let hi=min(lo+1,i32(maximum));
  return mix(projectRegionCaptureLevel(uv,lo),projectRegionCaptureLevel(uv,hi),fract(chosen));
}
// AIR 464..500: opaque source RGB, half dot3 against the actual native
// half4 row, then a separate half-rounded bias addition. G14G dot
// instruction internal accumulation and final output Q remain open.
// Menu-specific finite CAFilter face inputs. This is an explicit browser
// endpoint/fill projection, NOT a recovered native half4 face matrix.
fn dropdownFace(rgb:vec3<f32>,profile:MaterialProfile)->vec3<f32>{
 let face=vec3<f32>(profile.face0.z)+rgb*(profile.face0.w-profile.face0.z);
 return clamp(mix(face,vec3<f32>(profile.face1.x),profile.face1.y),vec3<f32>(0.0),vec3<f32>(1.0));
}
fn regularFace(rgb:vec3<f32>,profile:MaterialProfile)->vec3<f32>{
  let v=nativeHalf3(rgb);
  let r0=nativeHalf3(profile.face0.xyz);
  let r1=nativeHalf3(profile.face1.xyz);
  let r2=nativeHalf3(profile.face2.xyz);
  let dots=nativeHalf3(vec3<f32>(dot(v,r0),dot(v,r1),dot(v,r2)));
  return nativeHalf3(dots+nativeHalf3(vec3<f32>(profile.face0.w,profile.face1.w,profile.face2.w)));
}

/* Procedural multi-scale opacity field for dismissal only. Continuous
   interpolation prevents pixel-grid breakup. No native shader is claimed. */
fn dissolveHash(p:vec2<f32>)->f32{
  return fract(sin(dot(p,vec2<f32>(127.1,311.7)))*43758.5453);
}
fn dissolveNoise(p:vec2<f32>)->f32{
  let i=floor(p);
  let f=fract(p);
  let blend=f*f*(vec2<f32>(3.0)-2.0*f);
  let a=dissolveHash(i);
  let b=dissolveHash(i+vec2<f32>(1.0,0.0));
  let c=dissolveHash(i+vec2<f32>(0.0,1.0));
  let d=dissolveHash(i+vec2<f32>(1.0,1.0));
  return mix(mix(a,b,blend.x),mix(c,d,blend.x),blend.y);
}
fn dissolveField(p:vec2<f32>)->f32{
  let lower=dissolveNoise(p);
  let middle=dissolveNoise(p*2.03+vec2<f32>(11.3,4.7));
  let upper=dissolveNoise(p*4.07+vec2<f32>(6.2,17.4));
  return (lower*.52+middle*.31+upper*.17);
}
/* The title supplies a live alpha silhouette, not a separate glass
 * appearance. Its local alpha gradient estimates the letterform SDF normal,
 * so the *same* refraction envelope, blur LOD, glass face, rim and hover
 * calculations below apply at the edge of each individual glyph.
 * Normalized r8 input is from locally rasterizing the heading's font
 * (not a DOM screenshot, image capture, or mipmap).
 */
// Clock glyph field: exact 10-bit code stored as half, normal, independent AA.
fn titleGlyphField(local:vec2<f32>)->vec4<f32>{
 let limit=vec2<i32>(textureDimensions(titleGlyphAlpha,0))-vec2<i32>(1);
 let p=clamp(vec2<i32>(floor(local)),vec2<i32>(0),limit);
 let glyph=textureLoad(titleGlyphAlpha,p,0);
 let signed=nativeHalf1(1.0-max(glyph.r,0.0)*(25.0/1023.0));
 return vec4<f32>(signed*max(state.viewport.w,1.0),glyph.gb,glyph.a);
}
// Reuse the original baseline glyph field at the transformed coordinates.
// Bilinear reconstruction avoids nearest-texel stepping during motion.
fn scaledTitleGlyphField(local:vec2<f32>,tileIndex:u32)->vec4<f32>{
 let limit=vec2<i32>(textureDimensions(titleGlyphAlpha,0))-vec2<i32>(1);
 let q=local-vec2<f32>(0.5);
 let i=vec2<i32>(floor(q));let f=fract(q);
 let a=textureLoad(titleGlyphAlpha,clamp(i,vec2<i32>(0),limit),0);
 let b=textureLoad(titleGlyphAlpha,clamp(i+vec2<i32>(1,0),vec2<i32>(0),limit),0);
 let c=textureLoad(titleGlyphAlpha,clamp(i+vec2<i32>(0,1),vec2<i32>(0),limit),0);
 let d=textureLoad(titleGlyphAlpha,clamp(i+vec2<i32>(1,1),vec2<i32>(0),limit),0);
 let g=mix(mix(a,b,f.x),mix(c,d,f.x),f.y);
 return vec4<f32>((1.0-g.r*(25.0/1023.0))*max(state.viewport.w,0.001),g.gb,g.a);
}
// The glyph union, including counters and inter-letter gaps, owns the
// dismissal distance. The baseline reuses its existing distance field.
fn titleDismissField(local:vec2<f32>,dimensions:vec2<f32>,tileIndex:u32,glyph:vec4<f32>)->vec4<f32>{
 let limit=vec2<i32>(textureDimensions(titleGlyphAlpha,0))-vec2<i32>(1);
 let samplePoint=clamp(vec2<i32>(floor(local)),vec2<i32>(0),limit);
 let raw=textureLoad(titleGlyphAlpha,samplePoint,0);
 let distance=select(glyph.x,(1.0-raw.r*(25.0/1023.0))*max(state.viewport.w,0.001),raw.r<0.0);
 let outside=length(local-clamp(local,vec2<f32>(0.0),dimensions));
 return vec4<f32>(select(distance,max(distance,0.0)+outside,outside>0.0),glyph.yz,select(glyph.w,0.0,outside>0.0));
}
// 25F80 finite clock binding, not the generic Clear blur or face.
fn clockBlurDistribution(d:f32)->f32{
 let near=nativeHalf1(ramp(d,-24.0,-1.0));
 let edge=nativeHalf1(ramp(d,-1.0,0.0));
 let far=nativeHalf1(ramp(d,0.0,0.0));
 return nativeHalf1(0.5-nativeHalf1(nativeHalf1(nativeHalf1(-0.5*near)+nativeHalf1(0.5*edge))+nativeHalf1(-0.5*far)));
}
fn clockBackdrop(uv:vec2<f32>,lod:f32,rawArtwork:bool)->vec3<f32>{
 if(rawArtwork){return projectRegionCaptureSample(uv,lod-1.0).rgb;}
 return mipSample(uv,lod).rgb;
}
fn clockTextBase(signed:f32,normal:vec2<f32>,baseUV:vec2<f32>,extent:vec2<f32>,pointScale:f32,profile:MaterialProfile,rawArtwork:bool)->vec3<f32>{
 // LP26 0f92757: RGB101010 content distance endpoints, independent of size.
 // Keep the geometric field unbounded for coverage and dismissal. Project
 // only the clock optical input; do not quantize the continuous field.
 let d=nativeHalf1(clamp(signed/pointScale,-24.0,1.0));
 let inner=refractionEnvelope(d,profile.optics.y,1.0/profile.optics.z);
 let uv=nativeHalf2(baseUV+nativeHalf2(normal*inner*pointScale/extent));
 let lod=glassLOD(1.2000000476837158,clockBlurDistribution(nativeHalf1(d+inner)))+profile.optics.w;
 let source=nativeHalf3(clockBackdrop(uv,lod,rawArtwork));
 let bleed=refractionEnvelope(d,64.0,0.125);
 let buv=nativeHalf2(baseUV+nativeHalf2(normal*bleed*pointScale/extent));
 let raw=nativeHalf3(clockBackdrop(buv,glassLOD(8.0,1.0)+profile.optics.w,rawArtwork));
 let bc=nativeHalf3(vec3<f32>(dot(raw,profile.face0.xyz)+profile.face0.w,dot(raw,profile.face1.xyz)+profile.face1.w,dot(raw,profile.face2.xyz)+profile.face2.w));
 let l=nativeHalf1(clamp(dot(source,vec3<f32>(0.2125244140625,0.71533203125,0.07208251953125)),0.0,1.0));
 let dark=nativeHalf1(1.0-l);
 let weighted=nativeHalf1(nativeHalf1(dark*dark)*nativeHalf1(ramp(d,1.0,0.0)));
 let color=nativeHalf3(mix(source,bc,nativeHalf1(weighted*weighted)));
 let hold=nativeHalf1(1.0-ramp(d,-1.0,-0.5));
 return nativeHalf3(clamp(mix(color,nativeHalf3(color*0.97021484375),hold),vec3<f32>(-0.75),vec3<f32>(1.0)));
}
// Static AIR sdf_key_fill_highlight structure. Native CA scalar inputs;
// private angle/amount uniform packing remains a browser projection.
fn clockHighlightLobe(distance:f32,aa:f32,normal:vec2<f32>,direction:vec2<f32>)->f32{
 let height=0.75;
 let t=clamp(distance/height,0.0,1.0);
 let curve=mix(select(0.0,1.0,t<1.0),1.0-t,0.7);
 let band=clamp(0.5+distance/aa,0.0,1.0)*curve*clamp(0.5+(height-distance)/aa,0.0,1.0);
 let spread=nativeHalf1(cos(0.8726646259971648));
 let angular=clamp((nativeHalf1(dot(normal,direction))-spread)/max(1.0-spread,0.0001),0.0,1.0);
 let a=nativeHalf1(band*angular);
 return nativeHalf1(a/max(nativeHalf1(1.0+(1.0-a)*1.0),0.0001));
}
fn clockTextVibrancy(base:vec3<f32>,signed:f32,normal:vec2<f32>,pointScale:f32,edgeWidth:f32)->vec3<f32>{
 // LP26 0f92757: native stops [-1,0,0], white/white/transparent.
 // The nonlinear timing function belongs to the coincident terminal
 // interval, not an invented finite-width fade. The browser's independent
 // glyph coverage is applied at output; do not apply a second edge mask.
 // Backdrop-aware vibrant matrix identity with RGB bias +.25.
 let gradient=nativeHalf3(base+vec3<f32>(0.25));
 let len=max(length(normal),0.0001);
 let dist=-signed/pointScale/len;
 let aa=max(edgeWidth/pointScale/len,0.0001);
 let n=normal/len;
 let k=clockHighlightLobe(dist,aa,n,vec2<f32>(0.7071067811865476,-0.7071067811865476));
 let f=clockHighlightLobe(dist,aa,n,vec2<f32>(-0.7071067811865476,0.7071067811865476));
 let highlight=clamp(nativeHalf1(k+f),0.0,1.0);
 let c=nativeHalf3(gradient);
 let v=nativeHalf3(vec3<f32>(
 dot(c,nativeHalf3(vec3<f32>(1.6030999422073364,-1.3351999521255493,-0.13459999859333038)))+nativeHalf1(1.1999999284744263),
 dot(c,nativeHalf3(vec3<f32>(-0.3967999815940857,0.6649999618530273,-0.1348000019788742)))+nativeHalf1(1.1999999284744263),
 dot(c,nativeHalf3(vec3<f32>(-0.3969999849796295,-1.3349000215530396,1.8651999235153198)))+nativeHalf1(1.1999999284744263)));
 // Opaque destination specialization of vibrant_color_matrix_sover.
 return nativeHalf3(mix(c,clamp(v,vec3<f32>(-0.75),vec3<f32>(nativeHalf1(1.2))),highlight));
}
const CLOCK_W=vec3<f32>(0.2126,0.7152,0.0722);
const CLOCK_ONE=vec3<f32>(1.0);
fn clockTintLum(c:vec3<f32>)->f32{return dot(c,CLOCK_W);}
fn clockTintGamut(c:vec3<f32>,y:f32)->vec3<f32>{
 let z=c-vec3<f32>(y);var s=1.0;
 for(var i=0u;i<3u;i++){if(z[i]>0.0){s=min(s,(1.0-y)/z[i]);}else if(z[i]<0.0){s=min(s,-y/z[i]);}}
 return vec3<f32>(y)+z*clamp(s,0.0,1.0);
}
fn clockTintChroma(c:vec3<f32>,t:vec3<f32>,a:f32)->vec3<f32>{let y=clamp(clockTintLum(c),0.0,1.0);return clockTintGamut(c+(t-vec3<f32>(clockTintLum(t)))*a,y);}
fn clockTintRecolor(c:vec3<f32>,t:vec3<f32>,a:f32)->vec3<f32>{let y=clamp(clockTintLum(c),0.0,1.0);return mix(c,clockTintGamut(vec3<f32>(y)+(t-vec3<f32>(clockTintLum(t)))*min(y*2.0,1.0),y),a);}
fn clockTintVibrant(c:vec3<f32>)->vec3<f32>{
 return clamp(nativeHalf3(vec3<f32>(
 dot(c,nativeHalf3(vec3<f32>(1.6030999422073364,-1.3351999521255493,-0.13459999859333038)))+nativeHalf1(1.1999999284744263),
 dot(c,nativeHalf3(vec3<f32>(-0.3967999815940857,0.6649999618530273,-0.1348000019788742)))+nativeHalf1(1.1999999284744263),
 dot(c,nativeHalf3(vec3<f32>(-0.3969999849796295,-1.3349000215530396,1.8651999235153198)))+nativeHalf1(1.1999999284744263))),vec3<f32>(-0.75),vec3<f32>(nativeHalf1(1.2)));
}

fn clockTintAtten(c:vec3<f32>,density:f32,floorv:f32)->vec3<f32>{
 return c*mix(1.0,floorv,clamp(density,0.0,1.0));
}
fn clockTintDye(c:vec3<f32>,t:vec3<f32>,a:f32,floorv:f32,power:f32)->vec3<f32>{
 return c*mix(CLOCK_ONE,vec3<f32>(floorv)+(1.0-floorv)*pow(clamp(t,vec3<f32>(0.0),CLOCK_ONE),vec3<f32>(power)),a);
}
fn clockTintShapedLuma(c:vec3<f32>,targetY:f32)->vec3<f32>{
 let y=clamp(clockTintLum(c),0.0,1.0);
 return clockTintGamut(vec3<f32>(targetY)+(c-vec3<f32>(y))*min(1.0,targetY/max(y,.001)),targetY);
}
fn clockTintReserve(c:vec3<f32>,v:vec3<f32>,h:f32,edgeScale:vec3<f32>)->vec3<f32>{return c+(v-c)*clamp(h,0.0,1.0)*edgeScale;}
// Authored adaptive tint fitted to Round 02 perceptual judgments.
// HSV values use the lab's normalized RGB domain, not linearized HSV.
struct ClockTintState {
 b:vec3<f32>, c:vec3<f32>, v:vec3<f32>, t:vec3<f32>,
 opponent:vec3<f32>, blend:vec3<f32>, transmission:vec3<f32>, bias:vec3<f32>,
 h:f32, y:f32, rho:f32, mid:f32, tl:f32, value:f32, sat:f32
};
fn clockTintCandidate(id:u32,x:ClockTintState,edgeScale:vec3<f32>)->vec3<f32>{
 let b=x.b;let c=x.c;let v=x.v;let t=x.t;let h=x.h;let y=x.y;let rho=x.rho;let mid=x.mid;let tl=x.tl;
 let A=x.opponent;let B=x.blend;let C=x.transmission;let bias=x.bias;
 switch id {
 case 3u: {return clockTintAtten(clockTintReserve(A,clockTintVibrant(A),h,edgeScale),rho,.075);}
 case 9u: {let g=clockTintDye(b,t,1.0,.12,.75)+clockTintAtten(A-b,rho,.20);return clockTintReserve(g,v,h*.75,edgeScale);}
 case 11u: {return clockTintReserve(B,v,h,edgeScale);}
 case 13u: {return clockTintReserve(clockTintAtten(B,rho,.055),v,h,edgeScale);}
 case 14u: {return clockTintReserve(clockTintAtten(B,rho*(.45+.55*mid),.055),v,h*.82,edgeScale);}
 case 15u: {return clockTintReserve(clockTintAtten(B,rho*(.25+.75*sqrt(1.0-y)),.04),v,h*.76,edgeScale);}
 case 16u: {return clockTintReserve(clockTintAtten(B,rho,.09),v,pow(h,1.8),edgeScale);}
 case 17u: {return clockTintReserve(clockTintAtten(B,rho,.08),mix(v,clockTintDye(v,t,1.0,.16,1.0),.55),h*.55,edgeScale);}
 case 19u: {let g=clockTintChroma(B,t,.08+.22*(1.0-tl));return clockTintReserve(clockTintAtten(g,rho,.12),v,h*.78,edgeScale);}
 case 25u: {let g=clockTintDye(b,t,1.0,.035,1.6)+bias*mix(1.0,.11,rho);return clockTintReserve(g,v,h*.78,edgeScale);}
 case 26u: {let g=clockTintDye(b,t,1.0,.07,1.0)+bias*mix(1.0,.13,rho);return clockTintReserve(g,v,min(1.0,h*1.25),edgeScale);}
 case 27u: {let g=clockTintChroma(clockTintDye(b,t,1.0,.09,.65)+bias*mix(1.0,.22,rho),t,.22);return clockTintReserve(g,v,h*.72,edgeScale);}
 case 28u: {let g=clockTintDye(b,t,1.0,.012,2.0)+bias*mix(1.0,.025,rho);return clockTintReserve(g,v,h*h*.82,edgeScale);}
 case 29u: {let g=clockTintDye(b,t,1.0,.14,.85)+bias*mix(1.0,.08,rho*(.52+.48*mid));return clockTintReserve(g,v,h*.64,edgeScale);}
 case 30u: {let targetY=clamp(clockTintLum(C),0.0,1.0)*mix(1.0,.13,rho);let g=clockTintShapedLuma(C,targetY);return clockTintReserve(g,v,h*.82,edgeScale);}
 // 26 softened: same body, softer highlight mixture toward 25.
 case 31u: {let g=clockTintDye(b,t,1.0,.07,1.0)+bias*mix(1.0,.13,rho);return clockTintReserve(g,v,mix(min(1.0,h*1.25),h*.78,.48),edgeScale);}
 // 03 structure + 09 brightness: retain 03 edge delta, re-anchor body
 // luminance to 09 without adding an extra rim.
 case 32u: {
  let body3=clockTintAtten(A,rho,.075);
  let edge3=clockTintAtten(clockTintVibrant(A),rho,.075);
  let body9=clockTintDye(b,t,1.0,.12,.75)+clockTintAtten(A-b,rho,.20);
  let body=clockTintShapedLuma(body3,clamp(clockTintLum(body9),0.0,1.0));
  return body+(edge3-body3)*h*edgeScale;
 }
 default: {return clockTintReserve(c,v,h,edgeScale);}
 }
}
// Circular hue coordinates with a continuous achromatic limit.
fn clockTintHue(t:vec3<f32>,value:f32,sat:f32)->vec3<f32>{
 if(value-min(t.r,min(t.g,t.b))<=.000001){return vec3<f32>(0.0);}
 let h=atan2(sqrt(3.0)*(t.g-t.b),2.0*t.r-t.g-t.b)*57.2957795131;
 let angle=h+select(0.0,360.0,h<0.0);
 let deep=smoothstep(195.0,228.0,angle)*(1.0-smoothstep(275.0,310.0,angle))*smoothstep(.35,.80,sat);
 let cyan=smoothstep(145.0,173.0,angle)*(1.0-smoothstep(195.0,226.0,angle));
 let warm=smoothstep(18.0,43.0,angle)*(1.0-smoothstep(145.0,176.0,angle));
 return vec3<f32>(deep,warm,cyan)*smoothstep(.03,.20,sat);
}
// Coefficients are accumulated before optical evaluation. A candidate
// shared by adjacent knots is evaluated once; zero-weight candidates
// never execute. This avoids a combinatorial expansion of shader paths.
const CLOCK_TINT_IDS=array<u32,17>(3u,9u,11u,13u,14u,15u,16u,17u,19u,25u,26u,27u,28u,29u,30u,31u,32u);
fn clockTintAdd(w:ptr<function,array<f32,17>>,k:u32,regime:u32,a:f32,bg:vec3<f32>,hue:vec3<f32>,h:f32){
 if(a<=0.0){return;}
 if(regime==0u){
  switch k {
   case 0u:{(*w)[0]+=a;}
   case 1u:{(*w)[15]+=.45*a;(*w)[9]+=.35*a;(*w)[3]+=.20*a;}
   case 2u:{(*w)[3]+=.40*a;(*w)[7]+=.35*a;(*w)[14]+=.25*a;}
   case 3u:{(*w)[4]+=a;}
   default:{(*w)[6]+=.85*a;(*w)[7]+=.15*a;}
  }
  return;
 }
 if(regime==1u){
  switch k {
   case 0u:{(*w)[2]+=a;}
   case 1u:{(*w)[7]+=a;}
   case 2u:{(*w)[8]+=.40*a;(*w)[13]+=.35*a;(*w)[1]+=.25*a;}
   case 3u:{(*w)[16]+=a;}
   default:{(*w)[6]+=a;}
  }
  return;
 }
 let deep=hue.x;let warm=hue.y;let cyan=hue.z;let cool=clamp(deep+cyan,0.0,1.0);
 switch k {
  case 0u:{let f=.7*deep+.5*cyan;(*w)[5]+=a*(1.0-f);(*w)[7]+=a*f;}
  case 1u:{
   let f=.55*bg.y+.40*bg.z;
   // Small indigo was too light on light backgrounds. Protect the rim.
   let b=a*mix(1.0,.68,deep*bg.y*(1.0-h));
   (*w)[7]+=b*(1.0-f);(*w)[14]+=b*f;
  }
  case 2u:{
   let w27=clamp(warm+.5*cyan,0.0,1.0-deep);
   (*w)[1]+=a*deep;(*w)[11]+=a*w27;(*w)[10]+=a*(1.0-deep-w27);
  }
  case 3u:{
   let w26=deep*.50+(1.0-deep)*(.60*bg.y+.25*bg.z);
   let w29=deep*.30+(1.0-deep)*(.50*bg.x+.25*bg.y+.40*bg.z);
   (*w)[10]+=a*w26;(*w)[13]+=a*w29;(*w)[9]+=a*(1.0-w26-w29);
  }
  default:{
   (*w)[13]+=a*bg.y*.55;(*w)[10]+=a*bg.y*.45;
   (*w)[11]+=a*bg.x*(.45-.20*deep);(*w)[8]+=a*bg.x*.30;(*w)[1]+=a*bg.x*(.25+.20*deep);
   (*w)[9]+=a*bg.z*(1.0-cool);(*w)[12]+=a*bg.z*cool;
  }
 }
}
fn clockTintAtScale(w:ptr<function,array<f32,17>>,k:u32,a:f32,x:ClockTintState,bg:vec3<f32>,hue:vec3<f32>){
 if(a<=0.0){return;}
 if(x.value<=.5){
  let q=smoothstep(0.0,.5,x.value);
  clockTintAdd(w,k,0u,a*(1.0-q),bg,hue,x.h);
  clockTintAdd(w,k,1u,a*q,bg,hue,x.h);
 }else{
  let q=smoothstep(.5,1.0,x.value);
  clockTintAdd(w,k,1u,a*(1.0-q),bg,hue,x.h);
  clockTintAdd(w,k,2u,a*q,bg,hue,x.h);
 }
}
fn clockTintBackdrop(tile:Tile,region:GlassRegion)->vec3<f32>{
 // Flat per-instance vertex calculation; no new render pass or texture.
 // Every probe lies within the glyph rect, inside existing optical guards.
 let route=tile.properties.y<0.0&&state.fit.w>0.0;
 var extent=state.viewport.xy;var origin=tile.rect.xy-vec2<f32>(0.0,state.tintMeta.w);
 if(route){extent.y=max(1.0,state.fit.w);origin.y-=state.pointer.w;}
 var sum=0.0;var sum2=0.0;
 for(var i=0u;i<9u;i++){
  let xy=vec2<f32>(.16+.34*f32(i%3u),.20+.30*f32(i/3u));
  let y=clamp(clockTintLum(clockBackdrop((origin+xy*tile.rect.zw)/extent,3.0,region.optics.z>0.5)),0.0,1.0);
  sum+=y;sum2+=y*y;
 }
 let mean=sum/9.0;let spread=sqrt(max(0.0,sum2/9.0-mean*mean));
 let mixed=smoothstep(.055,.17,spread);
 let light=smoothstep(.25,.70,mean);
 return vec3<f32>((1.0-mixed)*(1.0-light),(1.0-mixed)*light,mixed);
}
fn adaptiveClockTint(base:vec3<f32>,untinted:vec3<f32>,signed:f32,normal:vec2<f32>,pointScale:f32,edgeWidth:f32,tint:vec4<f32>,size:f32,bg:vec3<f32>,gain:f32)->vec3<f32>{
 let t=clamp(tint.rgb,vec3<f32>(0.0),CLOCK_ONE);
 let value=max(t.r,max(t.g,t.b));let sat=(value-min(t.r,min(t.g,t.b)))/max(value,.000001);
 // White is the neutral material, with a continuous near-white approach.
 let white=smoothstep(.85,1.0,min(t.r,min(t.g,t.b)));
 if(white>=1.0){return untinted;}
 let c=nativeHalf3(base+vec3<f32>(.25));let v=clockTintVibrant(c);
 let len=max(length(normal),.0001);let dist=-signed/pointScale/len;let aa=max(edgeWidth/pointScale/len,.0001);let n=normal/len;
 let h=clamp(nativeHalf1(clockHighlightLobe(dist,aa,n,vec2<f32>(.7071067811865476,-.7071067811865476))+clockHighlightLobe(dist,aa,n,vec2<f32>(-.7071067811865476,.7071067811865476))),0.0,1.0);
 let tl=clamp(clockTintLum(t),0.0,1.0);let rho=clamp(1.0-value+.22*value*(1.0-tl),0.0,1.0);
 let bias=vec3<f32>(.25)+(t-vec3<f32>(tl))*.25;let y=clamp(clockTintLum(c),0.0,1.0);
 let x=ClockTintState(base,c,v,t,clockTintChroma(c,t,.5),clockTintRecolor(c,t,.85),clockTintChroma(base,t,.28)+bias,bias,h,y,rho,4.0*y*(1.0-y),tl,value,sat);
 let pos=clamp((size-10.0)/86.0,0.0,1.0)*4.0;
 let lo=min(u32(floor(pos)),3u);let w=smoothstep(0.0,1.0,pos-f32(lo));
 let hue=clockTintHue(t,value,sat);
 var weights:array<f32,17>;
 clockTintAtScale(&weights,lo,1.0-w,x,bg,hue);
 clockTintAtScale(&weights,lo+1u,w,x,bg,hue);
 // Authored highlight-only correction; original mask and recipe weights are retained.
 let darkness=.85*(1.0-smoothstep(.10,.95,value))+.15*(1.0-smoothstep(.10,.95,tl));
 let retention=1.0-.85*darkness*smoothstep(.15,.55,clamp(clockTintLum(base),0.0,1.0))*(1.0-.15*bg.z);
 let pigment=.18*(value-min(t.r,min(t.g,t.b)));
 let edgeScale=retention*(vec3<f32>(1.0)-pigment*(vec3<f32>(1.0)-t/max(value,.000001)));
 var q=vec3<f32>(0.0);
 for(var i=0u;i<17u;i++){
  if(weights[i]>0.0){q+=weights[i]*clockTintCandidate(CLOCK_TINT_IDS[i],x,edgeScale);}
 }
 // Interaction was not part of the fit. Use R2's dark-body protection.
 q=clamp(q+(.075*gain*(vec3<f32>(mix(1.0,.20,rho))+.80*h*rho*edgeScale)),vec3<f32>(-.75),vec3<f32>(1.2));
 return mix(untinted,q,clamp(tint.a,0.0,1.0)*(1.0-white));
}

// Shared Clear face and pigment stages, also used by authored silhouettes.
fn clearFace(baseColor:vec3<f32>,darkFace:bool)->vec3<f32>{
  let faceBlack=select(0.20,0.05,darkFace);
  let faceWhite=select(0.95,0.80,darkFace);
  return vec3<f32>(faceBlack)+baseColor*(faceWhite-faceBlack);
}
fn clearTint(color:vec3<f32>,pigment:vec4<f32>,filmStrength:f32)->vec3<f32>{
  return mix(color,pigment.rgb,clamp(pigment.w,0.0,1.0)*filmStrength);
}
fn silhouetteMask(uv:vec2<f32>,layer:i32)->vec2<f32>{
  return textureSampleLevel(silhouetteMaskTexture,projectArtworkSampler,uv,layer,0.0).rg;
}
fn silhouetteHazeMask(uv:vec2<f32>,layer:i32)->f32{
  return textureSampleLevel(silhouetteHazeTexture,projectArtworkSampler,uv,layer,0.0).r;
}
// Read the original SVG's vector-painter coverage at its exact pixel grid.
fn finalSilhouetteCoverage(icon:GlassSilhouette,local:vec2<f32>,fallback:f32)->f32{
  if(icon.coverageMeta.x<=0.0){return fallback;}
  let pixel=vec2<i32>(floor((local-icon.coverageRect.xy)*icon.coverageRect.zw));
  let extent=vec2<i32>(icon.coverageMeta.yz);
  if(any(pixel<vec2<i32>(0))||any(pixel>=extent)){return 0.0;}
  return textureLoad(silhouetteVectorCoverage,pixel,i32(icon.coverageMeta.x)-1,0).r;
}
// Actual current composited pixel, including live artwork opacity and zoom.
fn silhouetteHaze(luminance:f32,distanceCSS:f32,hover:f32)->f32{
  let brightness=smoothstep(0.25,0.90,luminance);
  // Keep the narrow unfeathered margins and peak strength. Spread the
  // Gaussian and terminal feather for a gentler display-only edge.
  let x=max(0.0,distanceCSS-0.8/6.0)/6.5;
  let tail=1.0-smoothstep(5.0/6.0,5.0/6.0+9.0,distanceCSS);
  return 0.16*hover*brightness*exp(-0.5*x*x)*tail;
}
fn composeGlassSilhouette(color:vec3<f32>,icon:GlassSilhouette,local:vec2<f32>,
    dimensions:vec2<f32>,region:GlassRegion,parentInnerUV:vec2<f32>,baseUV:vec2<f32>,
    parentLOD:f32,backdropExtent:vec2<f32>,darkFace:bool,split:bool,pointScale:f32)->vec3<f32>{
  if(icon.params.x<=0.0||icon.params.w<=0.0||any(icon.rect.zw<=vec2<f32>(0.0))){return color;}
  // Same 256-content texels and encoded distances, with only redundant
  // outer padding removed. The narrower 11px haze fits the 64px gutter
  // on the fixed 45.5 CSS-pixel icon. Keep optics independent of this crop.
  let iconUV=(local-icon.rect.xy)/icon.rect.zw;
  let hazeUV=iconUV*(256.0/384.0)+vec2<f32>(64.0/384.0);
  let layer=i32(icon.params.x)-1;
  // Outside the smaller stored domain, distance can only increase.
  // Clamp to texel centers and add the distance beyond the sampled edge.
  // The normal fixed-size icon reaches zero haze well before that edge;
  // this also avoids a hard clip during unusual scaled layouts.
  let hazeSampleUV=clamp(hazeUV,vec2<f32>(0.5/384.0),vec2<f32>(383.5/384.0));
  let hazeMask=silhouetteHazeMask(hazeSampleUV,layer);
  let hazeScale=min(icon.rect.z,icon.rect.w)/256.0;
  let hover=clamp(icon.params.y,0.0,1.0)*icon.params.w;
  let hazeHover=clamp(abs(icon.params.y),0.0,1.0)*icon.params.w;
  let luminance=dot(color,vec3<f32>(0.2126,0.7152,0.0722));
  let hazeOutside=length((hazeUV-hazeSampleUV)*384.0);
  let hazeDistance=(hazeMask-0.5)*256.0*hazeScale/pointScale+hazeOutside*hazeScale/pointScale;
  // Display-only exposure adjustment. The offscreen lower-layer
  // attachments that become optical inputs never contain this haze.
  let haze=select(0.0,silhouetteHaze(luminance,hazeDistance,hazeHover),state.tintMeta.z>=0.0);
  var shaded=color*(1.0-haze);
  let glowDistance=max(hazeDistance,0.0)/1.8;
  shaded=clamp(shaded+vec3<f32>(0.018*hover*exp(-0.5*glowDistance*glowDistance)),
    vec3<f32>(0.0),vec3<f32>(1.0));
  let uv=iconUV*(512.0/544.0)+vec2<f32>(16.0/544.0);
  if(any(uv<vec2<f32>(0.0))||any(uv>vec2<f32>(1.0))){return shaded;}
  let mask=silhouetteMask(uv,layer);
  let iconCoverage=finalSilhouetteCoverage(icon,local,mask.r);
  if(iconCoverage<=0.001){return shaded;}
  // The doubled encoded range cancels the halved texel scale exactly:
  // original 128*size/256 == new 256*size/512, still 8-bit.
  let scale=min(icon.rect.z,icon.rect.w)/512.0;
  let signed=(mask.g-0.5)*256.0*scale;
  // Preserve the old physical central-difference footprint (one old
  // content texel = two new texels), not a new normal/optical model.
  let texelStep=2.0/544.0;
  let gx=silhouetteMask(uv+vec2<f32>(texelStep,0.0),layer).g-silhouetteMask(uv-vec2<f32>(texelStep,0.0),layer).g;
  let gy=silhouetteMask(uv+vec2<f32>(0.0,texelStep),layer).g-silhouetteMask(uv-vec2<f32>(0.0,texelStep),layer).g;
  let grad=vec2<f32>(gx,gy);
  let normal=grad/max(length(grad),0.00001);
  let d=min(icon.rect.z,icon.rect.w);
  let clearD=d/pointScale;
  let inner=refractionEnvelope(signed,max(-60.0,-clearD)*pointScale,
    1.0/max(min(20.0,0.36*clearD)*pointScale,0.001));
  let displacement=normal*inner;
  let lod=glassLOD(icon.params.z,blurDistribution(nativeHalf1(signed+inner),d));
  let sampleUV=nativeHalf2(parentInnerUV+nativeHalf2(displacement/backdropExtent));
  let rawUV=nativeHalf2(baseUV+nativeHalf2(displacement/backdropExtent));
  // Refract the parent's scene source with the shared Clear face/LOD.
  // Revealed art uses original detail mip levels and live cover transform.
  var source=clearFace(mipSample(sampleUV,max(parentLOD,lod)).rgb,darkFace);
  if(region.optics.y>0.5){
    // Detail icon samples the raw artwork capture directly, independent
    // of the inactive Clear band's displacement, blur and face.
    source=clearFace(projectRegionCaptureSample(rawUV,lod-1.0).rgb,darkFace);
  }else if(region.params.x>0.0&&!split&&region.params.z>0.0&&region.params.w>0.0){
    let artUV=((local+displacement)/max(dimensions,vec2<f32>(1.0)))*region.artUV.xy+region.artUV.zw;
    let texels=vec2<f32>(textureDimensions(projectArtworkDetail,0));
    let footprint=abs(region.artUV.xy)*texels/max(dimensions,vec2<f32>(1.0));
    let artLOD=log2(max(1.0,max(footprint.x,footprint.y)))+max(0.0,lod);
    let paint=textureSampleLevel(projectArtworkDetail,projectArtworkSampler,artUV,artLOD);
    source=mix(source,paint.rgb,clamp(paint.a*region.params.w,0.0,1.0));
  }
  let rim=exp(-abs(signed)*1.16);
  let edge=clamp(rim*0.28,0.0,0.28);
  // Optical source, refraction, LOD, face, tint and rim are independent
  // of haze. Only the uncovered background receives display darkening.
  let base=clamp(source+vec3<f32>(edge+hover*0.075),
    vec3<f32>(0.0),vec3<f32>(1.0));
  let glass=clearTint(clearFace(base,darkFace),icon.tint,0.25);
  return mix(shaded,glass,clamp(iconCoverage*icon.params.w,0.0,1.0));
}
@fragment
fn fsGlass(in:GlassOut)->@location(0) vec4<f32>{
  let tile=tiles[in.tileIndex];
  var profile=materialProfiles[in.tileIndex];
  let region=regions[in.tileIndex];
  let split=region.params.x>0.0 && in.local.y>=tile.rect.w-region.params.x;
  if(split){
    // Explicit Clear overrides any inherited whole-surface Regular choice.
    profile.optics=vec4<f32>(0.0);
  }
  let regular=profile.optics.x>0.5 && profile.optics.x<1.5;
  let dropdown=profile.optics.x>1.5 && profile.optics.x<2.5;
  let clockText=profile.optics.x>2.5;
  // Evaluate row derivatives before divergent material/coverage branches.
  // Non-dropdown profiles have no row; their value is never composited.
  let rowRadius=max(0.0,profile.face1.z);
  let rowQ=abs(in.local-profile.face2.xy-profile.face2.zw*0.5)-
    max(profile.face2.zw*0.5-vec2<f32>(rowRadius),vec2<f32>(0.0));
  let rowSD=length(max(rowQ,vec2<f32>(0.0)))+min(max(rowQ.x,rowQ.y),0.0)-rowRadius;
  let rowCoverage=clamp(0.5-rowSD/max(fwidth(rowSD),0.0001),0.0,1.0);
  let authPane=tile.properties.y<0.0;
  let dimensions=tile.rect.zw;
  // Exact CPU predicate: mode4 iff four NORMALIZED private lanes compare
  // equal using AArch64 FCMP/FCCMP; any inequality/NaN selects mode5.
  // Browser CSS-to-private-lane normalization remains a documented GAP.
  // AIR branches rather than evaluating both branches under eager select:
  // native compute_sdf_with_mode uses an i32 mode gate, so only the selected
  // path participates in arithmetic and its half-return rounding.
  let glassTitle=tile.properties.y == -8.0 && clockText;
  // The CPU has already resolved the live clock transform. Use that
  // same scale for glyph coordinates, optical distances and the quad.
  // A legacy 1.05 ceiling truncated the Studio hover scale (1.079521),
  // making its right edge move inward even as the DOM grew outward.
  let titleScale=select(1.0,max(tile.properties.x,0.7),glassTitle);
  var field:vec3<f32>;
  var glyphCoverage:f32=1.0;
  if(glassTitle){
    var glyph:vec4<f32>;
    if(abs(titleScale-1.0)>0.00001){glyph=scaledTitleGlyphField(in.local/titleScale,in.tileIndex);}
    else{
      glyph=titleGlyphField(in.local);
      if(tile.motion.w>0.0){glyph=titleDismissField(in.local,dimensions,in.tileIndex,glyph);}
    }
    field=vec3<f32>(glyph.x*titleScale,glyph.yz);
    glyphCoverage=glyph.w;
  }else if(tile.properties.w==6.0){
    field=cssCapsuleSDF(in.local,dimensions);
  }else if(tile.properties.w==4.0){
    field=mode4SDF(in.local,dimensions,tile.properties.x);
  }else{
    field=mode5SDF(in.local,dimensions,tile.cornerRadii);
  }
  var signed=field.x;
  // The material partition is an internal refraction boundary, not a new
  // exposed glass silhouette. Preserve the outer SDF for rim lighting.
  let silhouetteSigned=signed;
  // AIR lines 30-43: SDF is half, fwidth is half, the denominator is
  // max(fwidth,0xH068E), half division then Float32 +0.5/saturate and
  // final truncation to half. Derivatives' exact G14G rules remain open.
  let nativeWidth=max(nativeHalf1(fwidth(signed)),nativeHalf1(0.0001));
  let signedRatio=nativeHalf1(-signed/nativeWidth);
  // Negative coverage marks a directly evaluated transformed vector glyph.
  // Antialias against the actual target pixel footprint, not a scaled mask.
  let titleFootprint=max(dot(abs(field.yz),fwidth(in.local)),0.0001);
  if(glyphCoverage<0.0){glyphCoverage=clamp(0.5-signed/titleFootprint,0.0,1.0);}
  // For text, use the font rasterizer's own antialiased glyph coverage;
  // the estimated distance/normal still drives the identical glass optics.
  let coverage=select(nativeHalf1(clamp(0.5+signedRatio,0.0,1.0)),
    glyphCoverage,glassTitle);
  let dismiss=clamp(tile.motion.w,0.0,1.0);
  // Preserve the original rounded rect discard outside a transition.
  // During dismissal, a thin refractive edge extends into the expanded quad.
  if((coverage<=0.0&&dismiss<=0.0)||(tile.properties.y == -8.0&&!clockText)||
     (glassTitle&&dismiss>0.0&&coverage<=0.0&&signed>=8.0*state.viewport.w)){discard;}
  // The inactive Clear region has a straight upper refraction edge but retains
  // the original outer card coverage, hit geometry and dismissal.
  if(split){
    let topDistance=tile.rect.w-region.params.x-in.local.y;
    if(topDistance>signed){signed=topDistance;field=vec3<f32>(signed,0.0,-1.0);}
  }
  // The old geometry_331 family remains unchanged for mosaic squares.
  // Real target-native Clear (25F80/M2) CAFilter scalar inputs for a
  // 58.5pt capsule: innerAmount=-58.5pt, innerHeight=20pt, outer=0.
  // Public Clear panes use the same material shader with this family.
  // Native POINT values must be converted to SDF DEVICE PIXELS; the
  // previous model mistook points for pixels on 2x Retina backing.
  // Filter inputs do NOT establish final native GPU binding/Q numerics.
  let d=min(dimensions.x,select(dimensions.y,region.params.x,split));
  let pointScale=max(state.viewport.w,1.0);
  let clearD=d/pointScale;
  let clearInnerAmount=max(-60.0,-clearD)*pointScale;
  let clearInnerHeight=min(20.0,0.36*clearD)*pointScale;
  let innerAmount=select(select(max(-60.0,-0.8*d),clearInnerAmount,authPane),profile.optics.y,regular||dropdown);
  let innerInvHeight=select(select(1.0/min(20.0,0.25*d),
    1.0/max(clearInnerHeight,0.001),authPane),1.0/max(profile.optics.z,0.001),regular||dropdown);
  let outerAmount=select(select(0.2*d,0.0,authPane),profile.face0.x,dropdown);
  let outerInvHeight=select(select(1.0/(0.125*d),0.0,authPane),1.0/max(profile.face0.y,0.001),dropdown);
  let inner=refractionEnvelope(signed,innerAmount,innerInvHeight);
  let outer=refractionEnvelope(signed,select(outerAmount,0.0,regular),
    select(outerInvHeight,0.0,regular));
  // GAP NATIVE-UV-TO-CSS: normalized native displacement matrix
  // (+1/(4*texW),0,0,-1/(4*texH)) with selected input surfaceScale=.25
  // projects to 1 CSS px per material amount for equal-sized extents.
  // This cross-domain assumption is not a universal proof.
  let displacementFactor=1.0/(4.0*0.25);
  // AIR 323-328 / 383-387: convert base UV to half2, multiply native
  // half displacement × half2 matrix, HALF add, then promote to sample UV.
  // GAP NATIVE-UV-TO-CSS still applies to the CSS/texture scale mapping.
  // IMPORTANT: a negative material tag is NOT sufficient to classify
  // the draw target as the route-owned scrolling glass canvas. Home CTA
  // capsules use tag -9 but are drawn on the HOME canvas and must sample
  // the SAME viewport UVs as the moving squares they refract. The home
  // globals intentionally have fit.w=0 and pointer.w=0: the old
  // if(authPane) branch replaced backdropExtent.y with 1 pixel and
  // sampled the clamp-to-edge row for nearly every capsule fragment.
  //
  // Only actual /login and /projects panes use the scrolling backdrop
  // coordinates; they receive authGlobalsBuffer with a positive fit.w.
  // Keep the squares, their optical coefficients and the shared face/tint
  // entirely unchanged. The home capsules still use their own Clear
  // shape profile, but MUST use viewport-space backdrop sampling.
  // Material identity does not determine the coordinate space. The
  // Home clock wordmark shares tag -8 with the Projects title; both
  // Home and reference underlays must use their actual viewport extent.
  // Only scrolling route globals supply a nonzero fit.w.
  let routePane=authPane && state.fit.w>0.0;
  var backdropExtent=state.viewport.xy;
  var backdropPosition=in.position.xy;
  if(routePane){
    backdropExtent.y=max(1.0,state.fit.w);
    backdropPosition.y-=state.pointer.w;
  }
  let baseUV=nativeHalf2(backdropPosition/backdropExtent);
  let innerUV=nativeHalf2(baseUV+nativeHalf2(
    field.yz*inner*displacementFactor/backdropExtent));
  let outerUV=nativeHalf2(baseUV+nativeHalf2(
    field.yz*outer*displacementFactor/backdropExtent));
  // GAP INTERACTIVE-NATIVE: per-square browser-only perturbation, not an
  // Apple material coefficient. The base AIR SDF/refraction/LOD inputs above
  // remain untouched and the effect decays to exactly zero when inactive.
  let delta=in.local-tile.interaction.zw;
  let localRadius=max(24.0,d*.8);
  // Browser-authored elongated hotspot; aspect 1 preserves square law.
  let reach=localRadius*clamp(dimensions/max(d,1.0),
    vec2<f32>(1.0),vec2<f32>(2.4));
  let relative=delta/max(reach,vec2<f32>(1.0));
  let proximity=exp(-dot(relative,relative));
  // Inactive band: no pointer displacement, hover lighting or press
  // lighting, even when its parent card is being hovered or clicked.
  let hover=select(clamp(tile.interaction.x,0.0,1.0),0.0,split||dropdown);
  let pressed=select(clamp(tile.interaction.y,0.0,1.0),0.0,split||dropdown);
  let radial=relative;
  let shiftPx=proximity*(radial*(hover*0.55+pressed*1.1)+
    tile.motion.xy*(hover*0.42+pressed*0.65));
  let shiftUV=shiftPx/backdropExtent;
  let interactiveInnerUV=innerUV+shiftUV;
  let interactiveOuterUV=outerUV+shiftUV;
  // Only the real card perimeter reflects this authored edge highlight.
  // The split's straight top plane still controls refraction and LOD,
  // but must not introduce a second bright horizontal rim over artwork.
  let rim=exp(-abs(silhouetteSigned)*1.16);
  let edge=clamp(rim*0.28,0.0,0.28);
  // Explicitly provisional; not derived from Apple event-dependent light.
  // Only the hovered/pressed square changes, and lighting follows local
  // pointer coordinates instead of leaking to neighboring tiles.
  // Identical pointer/press lighting for squares AND Home capsules.
  // The negative Home material tag must not introduce an alternate
  // light response; capsule silhouette alone is set by the shared SDF.
  let pointerLight=proximity*(hover*0.075+pressed*0.06)+
    rim*proximity*pressed*0.035;
  // Native compositing owns the photographic pixels in this scrolling
  // route. Only the old shader's optical SDF rim and independent hover
  // spring remain in WebGPU, so the glass cannot carry an outdated view
  // of the stationary wallpaper into the next compositor scroll frame.
  // The unchanged full WebGPU refraction remains for the homepage squares
  // and the original full WebGPU sign-in default.
  if(authPane && state.tintMeta.z>0.5 && !dropdown && !clockText){
    var tintStrength=select(0.25,0.60,authPane);
    if(tile.properties.y == -4.0){tintStrength=0.82;}
    else if(tile.properties.y == -5.0){tintStrength=0.62;}
    else if(tile.properties.y == -6.0){tintStrength=0.40;}
    let pigment=tintTiles[in.tileIndex];
    let transmission=1.0-clamp(pigment.w,0.0,1.0)*tintStrength;
    let reflection=clamp((edge+pointerLight)*0.75*transmission,0.0,0.32);
    return vec4<f32>(vec3<f32>(1.0),
      coverage*clamp(tile.motion.z,0.0,1.0)*reflection);
  }
  // Regular's measured public blur distances are zero and all five
  // blur opacities are one; refraction mixing opacity is zero.
  // The Clear path retains its previous private-diagnostic ramp.
  let innerLOD=glassLOD(select(tile.properties.z,region.params.y,split),
    select(blurDistribution(nativeHalf1(signed+inner),d),1.0,regular))+select(0.0,profile.optics.w,regular||dropdown);
  let outerLOD=glassLOD(select(tile.properties.z,region.params.y,split),
    blurDistribution(nativeHalf1(signed+outer),d))+select(0.0,profile.optics.w,dropdown);
  // Mutually exclusive material evaluation. The title band samples the
  // raw half-resolution capture, never a previously rendered glass surface.
  let darkFace=split || state.tintMeta.y>0.5;
  var color:vec3<f32>;
  if(clockText){
    let base=clockTextBase(signed,field.yz,baseUV,backdropExtent,pointScale,profile,region.optics.z>0.5);
    color=clockTextVibrancy(base,signed,field.yz,pointScale,nativeWidth);
    // Interactive clock extension: neutral native-derived hover and press
    // light gains, on the existing vibrant glyph only, never a button face.
    let gain=clamp(region.optics.w,0.0,1.8);
    if(gain>0.0){color=clamp(color+vec3<f32>(0.075*min(gain,1.0)+0.075*max(gain-1.0,0.0)),vec3<f32>(-0.75),vec3<f32>(1.2));}
    var clockTint=tintTiles[in.tileIndex];
    if(region.face2.w>1.5&&region.face0.w>0.5){
      let axis=vec2<f32>(cos(region.face1.y),sin(region.face1.y));
      let span=max(dot(abs(axis),tile.rect.zw),1.0);
      let pos=dot(in.local-tile.rect.zw*.5,axis)/span+.5;
      let width=clamp(region.face1.z,0.0,1.0);
      let center=clamp(region.face1.w,0.0,1.0);
      let t=select(step(center,pos),smoothstep(center-max(width*.5,.00001),center+max(width*.5,.00001),pos),width>.00001);
      clockTint=vec4<f32>(mix(clockTint.rgb,region.face0.rgb,t),clockTint.a);
    }
    if(clockTint.w>0.0){
      color=adaptiveClockTint(base,color,signed,field.yz,pointScale,nativeWidth,clockTint,
        region.face1.x*titleScale,in.clockTintBackdropWeights,gain);
    }
  }else if(regular){
    let source=mipSample(interactiveInnerUV,innerLOD);
    // Source is opaque. No extra fill blend or endpoint color ramp:
    // both are already represented by the captured native matrix.
    let face=regularFace(source.rgb,profile);
    // Retain the established shared browser interaction/edge-light stage
    // after the face, independent of the captured static matrix.
    color=clamp(face+vec3<f32>((edge+pointerLight)*0.75),vec3<f32>(0.0),vec3<f32>(1.0));
  }else{
    var glass:vec4<f32>;
    if(split){
      // No interactive UV perturbation. The capture has Clear's half-scale
      // base, so no additional mip origin bias is applied.
      glass=mix(projectRegionCaptureSample(innerUV,innerLOD),
        projectRegionCaptureSample(outerUV,outerLOD),thresholdMix(signed));
    }else{
      glass=mix(mipSample(interactiveInnerUV,innerLOD),
        mipSample(interactiveOuterUV,outerLOD),select(thresholdMix(signed),0.0,regular));
    }
    // Preserve the established Clear appearance byte-for-byte in its path.
    let baseColor=clamp(glass.rgb+vec3<f32>(edge+pointerLight),vec3<f32>(0.0),vec3<f32>(1.0));
    color=clearFace(baseColor,darkFace);
    if(dropdown){color=dropdownFace(baseColor,profile);}
  }
  // Back button, card and homepage squares all use this exact untinted
  // material face. No extra back-arrow brightening is applied.
  let localTint=tintTiles[in.tileIndex];
  if(localTint.w>0.0 && !split && !dropdown && !clockText){
    // The shared square film is 0.25, including the tinted capsule (-9).
    // The dark green is a hue/opacity INPUT to the original tint mixer,
    // never a different film strength, transmission or color equation.
    // Other route-specific form controls retain their established films.
    let squareFilmStrength=0.25;
    var filmStrength=select(0.25,0.60,authPane);
    if(tile.properties.y == -9.0){filmStrength=squareFilmStrength;}
    else if(tile.properties.y == -4.0){filmStrength=0.82;}
    else if(tile.properties.y == -5.0){filmStrength=0.62;}
    else if(tile.properties.y == -6.0){filmStrength=0.40;}
    color=clearTint(color,localTint,filmStrength);
  }
  // Menu row: the native selection uses a monochrome backdrop, soft-light
  // accent tint and .75 accent fill. A GPU mip footprint projects the
  // Gaussian input; exact native row filter/color-space execution is open.
  if(dropdown && profile.face2.z>0.0 && profile.face2.w>0.0){
    let blurred=dropdownFace(mipSample(baseUV,profile.face1.w).rgb,profile);
    let luminance=dot(blurred,vec3<f32>(0.2126,0.7152,0.0722));
    let accent=select(vec3<f32>(0.0902000145,0.4134742870,0.9011678930),
      vec3<f32>(0.0392200053,0.5098000169,1.0),profile.face1.x>0.5);
    let b=clamp(luminance,0.0,1.0);
    let softD=select(((16.0*b-12.0)*b+4.0)*b,sqrt(b),b>0.25);
    let low=vec3<f32>(b)-(1.0-2.0*accent)*b*(1.0-b);
    let high=vec3<f32>(b)+(2.0*accent-1.0)*(softD-b);
    let soft=select(low,high,accent>vec3<f32>(0.5));
    color=mix(color,mix(soft,accent,0.75),rowCoverage);
  }
  // The DOM image is a decode/animation source, not a second visible layer.
  // Preserve its exact cover/zoom, source color and reveal opacity above the boundary.
  // Below the boundary, the original raw-artwork refraction remains intact.
  if(region.params.x>0.0 && !split){
    let uv=(in.local/max(dimensions,vec2<f32>(1.0)))*region.artUV.xy+region.artUV.zw;
    if(region.params.z>0.0 && region.params.w>0.0){
      let texels=vec2<f32>(textureDimensions(projectArtworkDetail,0));
      let footprint=abs(region.artUV.xy)*texels/max(dimensions,vec2<f32>(1.0));
      let lod=log2(max(1.0,max(footprint.x,footprint.y)));
      let paint=textureSampleLevel(projectArtworkDetail,projectArtworkSampler,uv,lod);
      color=mix(color,paint.rgb,clamp(paint.a*region.params.w,0.0,1.0));
    }
  }
  // Detail-only continuous join: retain the original material at the
  // top of the glass, and ease the remaining glass face/rim to the exact
  // project color across the lower 70% rather than the former 24%.
  // Blend before foreground silhouettes so the icon never dissolves with
  // the background. No change to the glass band or its layout geometry.
  if(region.optics.y>0.5){
    let seam=1.0-smoothstep(0.0,max(1.0,region.params.x*0.70),tile.rect.w-in.local.y);
    color=mix(color,region.face0.rgb,seam);
  }
  // Silhouette after live artwork and detail fade, before owner dismissal.
  if(!clockText){  color=composeGlassSilhouette(color,silhouettes[in.tileIndex],in.local,dimensions,region,
    interactiveInnerUV,baseUV,innerLOD,backdropExtent,darkFace,split,pointScale);}
  // Only route panes with the explicit motion.w dismissal lane enter the
  // homepage squares' identical SDF/noise/fringe dissolution below.
  // Sign-in and normal Projects panes preserve their original appearance.
  // Only the touch Home CTA has this paint-ownership flag. Other route
  // surfaces retain the original material and return path unchanged.
  if(tile.properties.y == -9.0 && region.optics.z>0.5){
    color=mix(vec3<f32>(0.0),color,clamp(region.optics.w,0.0,1.0));
  }
  if(authPane&&dismiss<=0.0){
    return vec4<f32>(color,coverage*clamp(tile.motion.z,0.0,1.0));
  }
  // Public homepage ONLY: attenuate the alpha of glass squares within
  // 0.75 square widths of the LEFT/RIGHT window edges, from 25% -> 100%.
  // Fragment position is in physical viewport pixels. This does not touch
  // the opaque scene copy, background photograph, Doof or button layers.
  // Authenticated Dashboard's separate shader is intentionally unchanged.
  let fadeWidth=max(1.0,0.75*tile.rect.z);
  let edgeDistance=min(in.position.x,state.viewport.x-in.position.x);
  let edgeOpacity=mix(0.25,1.0,clamp(edgeDistance/fadeWidth,0.0,1.0));
  let aperturePoint=in.position.xy/state.viewport.w;
  let a=state.homeAperture;
  var logoOpacity=1.0;
  if(a.z<0.0){
    let soft=-a.z;
    let q=vec2<f32>(aperturePoint.x-(a.x-soft),a.y+soft-aperturePoint.y);
    let t=clamp(length(max(q,vec2<f32>(0.0)))/soft,0.0,1.0);
    logoOpacity=t*t*(3.0-2.0*t);
  }else if(a.z>0.0 && a.w>0.0){
    let ovalUV=(aperturePoint-a.xy)/a.zw;
    let ovalDistance=clamp(length(ovalUV),0.0,1.0);
    logoOpacity=mix(0.48,1.0,ovalDistance*ovalDistance);
  }
  // The homepage spatial edge/brand fades do not belong on the Projects
  // header. The exact same local optical decoherence works at full alpha.
  let routeSpatialAlpha=select(edgeOpacity*logoOpacity,1.0,authPane);
  let baseAlpha=coverage*in.introAlpha*
    clamp(tile.motion.z,0.0,1.0)*routeSpatialAlpha;
  // Normal frames remain exactly the recovered SDF/refraction/color path.
  if(dismiss<=0.0){return vec4<f32>(color,baseAlpha);}
  if(dismiss>=1.0){return vec4<f32>(color,0.0);}
  // Dissolve the original refracting material instead of painting fake
  // gray clouds. Continuous value noise introduces soft local holes;
  // the model is browser-authored, NOT an extracted 26.5.1 effect.
  // One isotropic noise field spans the entire positioned glyph union.
  // Ordinary square and pane coordinates remain unchanged.
  let dissolveExtent=select(tile.rect.zw,vec2<f32>(min(tile.rect.z,tile.rect.w)),glassTitle);
  let uv=(in.local-tile.rect.zw*0.5)*2.0/dissolveExtent;
  let seed=f32(in.tileIndex)*0.367;
  let noiseField=dissolveField(uv*3.0+vec2<f32>(seed,seed*.49)+
    vec2<f32>(0.02*dismiss,-0.10*dismiss));
  let fine=dissolveNoise(uv*9.0+vec2<f32>(seed*1.7,seed*.53+0.5));
  let edgeExposure=1.0-clamp(-signed/11.0,0.0,1.0);
  let contourExposure=select(edgeExposure,1.0-clamp(-signed/(5.5*pointScale),0.0,1.0),glassTitle);
  let amount=clamp((dismiss-0.09+
    (noiseField-0.5)*0.30+(fine-0.5)*0.11+contourExposure*0.07)/0.82,0.0,1.0);
  let smoothAmount=amount*amount*(3.0-2.0*amount);
  let retained=1.0-smoothAmount;
  // Residual fringe samples the ORIGINAL glass color and vanishes early.
  let fringeWindow=smoothstep(0.12,0.28,dismiss)*
    (1.0-smoothstep(0.54,0.84,dismiss));
  let fringe=(1.0-coverage)*fringeWindow*0.09*
    (0.45+0.55*noiseField)*exp(-abs(signed)*0.18);
  // The fringe must die at the actual disconnected contours, never at
  // the word's rectangular bounds. Keep the square fringe unchanged.
  let titleFringe=(1.0-coverage)*fringeWindow*0.09*(0.45+0.55*noiseField)*
    exp(-abs(signed)*0.36/pointScale)*(1.0-smoothstep(5.0,8.0,max(signed,0.0)/pointScale));
  let alpha=(coverage*retained+select(fringe,titleFringe,glassTitle))*in.introAlpha*
    clamp(tile.motion.z,0.0,1.0)*routeSpatialAlpha;
  return vec4<f32>(color,clamp(alpha,0.0,1.0));
}
