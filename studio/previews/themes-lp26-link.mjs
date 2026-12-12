// Host-side WGSL linkage. The package supplies the complete optical and
// appearance modules; the only substituted function is the texture-source
// bridge, since the persistent site owns its GPU textures and mip pyramids.
// No LP26 optical equations are copied here.
import {functionRange} from "../mosaic-shader-tools.js";
function once(s,a,b){if(s.split(a).length!==2)throw Error("LP26 host contract changed: "+a.slice(0,100));return s.replace(a,b);}
function namespace(source,prefix,group){
 const names=new Set([...source.matchAll(/^(?:fn|struct|const)\s+(\w+)|^@group\(\d+\) @binding\(\d+\) var(?:<[^>]+>)?\s+(\w+)/gm)].map(m=>m[1]||m[2]));
 return source.replace(/@group\(0\)/g,"@group("+group+")").replace(/\b[A-Za-z_]\w*\b/g,n=>names.has(n)?prefix+n:n);
}
const vec=(a)=>"vec4<f32>("+a.map(x=>Number(x).toFixed(12)).join(",")+")";
function clockMatrices(p){return p.matrices.map((m,i)=>"const lpClockMatrix"+i+"=array<f32,20>("+m.map(x=>Number(x).toFixed(12)).join(",")+");").join("\n");}
// Map the package's explicit AIR uniform transport to its existing Query ABI.
// The linked kernel still performs every optical operation; only source
// coordinates and coverage are owned by the site's persistent renderer.
export function windowProfileWGSL(windows){
 if(!Array.isArray(windows)||windows.length!==8)throw Error("Missing LP26 window endpoints");
 const data=windows.flatMap(({uniforms:u,bleed:b},i)=>{
  const style=i<4?"clear":"regular",active=(i%4)>=2,scheme=i%2?"light":"dark";
  if(windows[i].style!==style||windows[i].active!==active||windows[i].scheme!==scheme)throw Error("LP26 window endpoint order");
  return [
   ...[0,4,8].map(j=>u.faceRows.slice(j,j+4)),
   ...[0,4,8].map(j=>u.shadowRows.slice(j,j+4)),
   u.blurWeights,u.blurDistances,
   [u.innerAmount,u.innerHeight,u.outerAmount,u.outerHeight],
   [u.blurWord,u.shadowAmount,u.shadowHeight,u.shadowDistanceOffset],
   [u.shadowCoverageScale,u.shadowBlurWord,u.faceOpacity,u.shadowOpacity],
   [u.shadowFaceOpacity,u.shadowBaseAlpha,u.outerOpacity,u.outerStart],
   [u.outerEnd,Number(u.complex),u.holdingOpacity,u.holdingStart],
   [u.holdingEnd,u.holdingWhite,u.clampLimit,u.edr],
   [Number(u.preserveHue),0,Number(b!==null),0],
   ...[0,4,8].map(j=>b?b.rows.slice(j,j+4):[0,0,0,0]),
   b?[b.amount,b.height,b.blurWord,b.opacity]:[0,1,0,0],
   b?[b.start,b.end,...b.darken]:[0,1,0,1]
  ];
 });
 if(data.some(v=>v.length!==4||!v.every(Number.isFinite)))throw Error("Invalid LP26 window operands");
 return `
const lpWindowBindings=array<vec4<f32>,${data.length}>(${data.map(vec).join(",")});
fn lpWindowQuery(tag:f32,signed:f32,normal:vec2<f32>,uv:vec2<f32>,extent:vec2<f32>,scale:f32)->lpAir_Query{
 let i=(u32(clamp(tag,3.0,10.0))-3u)*20u;
 var q:lpAir_Query;
 q.point=vec4<f32>(uv,normal);q.shape=vec4<f32>(signed/scale,signed/scale,1.0,1.0);
 q.normalMatrix=vec4<f32>(scale/extent.x,0.0,0.0,scale/extent.y);
 q.face0=lpWindowBindings[i];q.face1=lpWindowBindings[i+1u];q.face2=lpWindowBindings[i+2u];
 q.shadow0=lpWindowBindings[i+3u];q.shadow1=lpWindowBindings[i+4u];q.shadow2=lpWindowBindings[i+5u];
 q.weights=lpWindowBindings[i+6u];q.distances=lpWindowBindings[i+7u];
 q.lens=lpWindowBindings[i+8u];q.lens.x*=studioValue(5u,1.0);q.lens.y*=max(.05,studioValue(6u,1.0));
 q.lens.z*=studioValue(5u,1.0);q.lens.w*=max(.05,studioValue(6u,1.0));
 q.blurShadow=lpWindowBindings[i+9u];q.opacity=lpWindowBindings[i+10u];
 q.outer=lpWindowBindings[i+11u];q.holding=lpWindowBindings[i+12u];q.output=lpWindowBindings[i+13u];
 q.flags=lpWindowBindings[i+14u];
 q.bleed0=lpWindowBindings[i+15u];q.bleed1=lpWindowBindings[i+16u];q.bleed2=lpWindowBindings[i+17u];
 q.bleedParameters=lpWindowBindings[i+18u];q.bleedEdge=lpWindowBindings[i+19u];
 q.bleedParameters.x*=studioValue(5u,1.0);q.bleedParameters.y*=max(.05,studioValue(6u,1.0));
 lpSourceCanvas=true;lpSourceRaw=false;lpSourceBias=0.0;
 return q;
}
`;
}
export function linkThemesLP26(host,air,appearance,clock,continuous,prelinked=false,opaque=false,windows){
 if(!prelinked){
 const [,start,end]=functionRange(air,"sampleAir");
 // Replace only the package's resource transport with the site's existing
 // source sampling ABI. All downstream AIR kernels remain package code.
 air=air.slice(0,start+1)+"\n return lpHostSource(uv,z);\n"+air.slice(end-1);
 }
 const bridge=`
var<private> lpSourceRaw:bool;
var<private> lpSourceBias:f32;
var<private> lpSourceCanvas:bool;
fn lpHostSource(uv:vec2<f32>,z:f32)->vec4<f32>{
 let lod=select(z+lpSourceBias,studioBlur(z+lpSourceBias),lpSourceCanvas);
 var c:vec4<f32>;
 if(lpSourceRaw){c=projectRegionCaptureSample(uv,lod);}else{c=mipSample(uv,lod);}
 if(lpSourceCanvas){c=vec4<f32>(studioExposure(c.rgb),c.a);}
 return c;
}
fn lpAirQuery(distance:f32,normal:vec2<f32>,uv:vec2<f32>,extent:vec2<f32>,scale:f32,amount:f32,height:f32,blur:f32,dimension:f32,regular:bool)->lpAir_Query{
 var q:lpAir_Query;
 q.point=vec4<f32>(uv,normal);
 q.shape=vec4<f32>(distance/scale,distance/scale,1.0,1.0);
 q.normalMatrix=vec4<f32>(scale/extent.x,0.0,0.0,scale/extent.y);
 q.face0=vec4<f32>(1.0,0.0,0.0,0.0);q.face1=vec4<f32>(0.0,1.0,0.0,0.0);q.face2=vec4<f32>(0.0,0.0,1.0,0.0);
 q.weights=select(vec4<f32>(1.0,.5,0.0,-.5),vec4<f32>(1.0,0.0,0.0,0.0),regular);
 q.distances=vec4<f32>(min(-1.001,-.5*dimension/scale),-1.0,0.0,0.0);
 q.lens=vec4<f32>(amount/scale,max(height/scale,.001),0.0,1.0);
 q.blurShadow=vec4<f32>(blur,0.0,1.0,0.0);
 q.opacity.z=1.0;q.holding.y=1.0;q.output.w=1.0;
 return q;
}
fn lpFaceRows(q0:lpAir_Query,dark:bool)->lpAir_Query{
 var q=q0;let b=select(.20,.05,dark);
 // These are the site's established Clear material inputs, not its optical
 // algorithm. The linked package evaluates the face matrix.
 q.face0=vec4<f32>(.75,0.0,0.0,b);q.face1=vec4<f32>(0.0,.75,0.0,b);q.face2=vec4<f32>(0.0,0.0,.75,b);
 return q;
}
fn lpThemeFace(rgb:vec3<f32>,dark:bool)->vec3<f32>{
 var q:lpAppearance_Query;
 q.lanes[0].y=1.0;q.lanes[1]=vec4<f32>(rgb,1.0);q.lanes[2]=q.lanes[1];
 let b=select(.20,.05,dark);
 q.lanes[3]=vec4<f32>(.75,0.0,0.0,0.0);q.lanes[4]=vec4<f32>(b,0.0,.75,0.0);
 q.lanes[5]=vec4<f32>(0.0,b,0.0,0.0);q.lanes[6]=vec4<f32>(.75,0.0,b,0.0);
 q.lanes[7]=vec4<f32>(0.0,0.0,1.0,0.0);
 return lpAppearance_vibrant(q).rgba.rgb;
}
fn lpThemeSurface(signed:f32,normal:vec2<f32>,uv:vec2<f32>,extent:vec2<f32>,scale:f32,amount:f32,height:f32,outerAmount:f32,outerHeight:f32,blur:f32,dimension:f32,profile:MaterialProfile,regular:bool,dark:bool,raw:bool,edgeLight:f32,windowTag:f32,windowScale:f32)->vec3<f32>{
 let s=select(scale,${continuous?"referenceDensity()":"1.0"},!regular);
 var q=lpAirQuery(signed,normal,uv,extent,scale,amount,height,blur,dimension,regular);
 q.distances=vec4<f32>(min(-1.001*s/scale,-.5*dimension/scale),-s/scale,0.0,0.0);
 if(!regular){
  // Preserve the authored Clear secondary-lens selection as explicit
  // operands to LP26's outer-lens compositor.
  q.lens.z=outerAmount/scale;q.lens.w=max(outerHeight/scale,.001);
  q.outer.z=.300048828125;q.outer.w=-s/scale;q.holding.x=-.5*s/scale;
 }
 lpSourceCanvas=false;lpSourceRaw=raw;lpSourceBias=select(0.0,profile.optics.w,regular);
 if(regular){q.face0=profile.face0;q.face1=profile.face1;q.face2=profile.face2;}
 if(windowTag>2.5){q=lpWindowQuery(windowTag,signed,normal,uv,extent,scale*max(windowScale,.0001));}
 let c=lpAir_evaluate(q).rgba.rgb;
 if(windowTag>2.5){return c;}
 if(regular){return clamp(c+vec3<f32>(edgeLight*.75),vec3<f32>(0.0),vec3<f32>(1.0));}
 return lpThemeFace(clamp(c+vec3<f32>(edgeLight),vec3<f32>(0.0),vec3<f32>(1.0)),dark);
}
`;
 const c=clock.scalars;
 const n=k=>Number(c[k]).toFixed(12);
 const text=`
${clockMatrices(clock)}
fn lpThemeClockBase(signed:f32,normal:vec2<f32>,uv:vec2<f32>,extent:vec2<f32>,scale:f32,profile:MaterialProfile,canvas:bool,rawArtwork:bool)->vec3<f32>{
 let d=clamp(signed/scale,${n("element.contentsOneValueDistance")},${n("element.contentsZeroValueDistance")});
 var q=lpAirQuery(d*scale,normal,uv,extent,scale,${n("background.inputInnerRefractionAmount")}*scale,${n("background.inputInnerRefractionHeight")}*scale,1.2,48.0*scale,false);
 if(canvas){q.lens.x*=studioValue(5u,1.0);q.lens.y*=max(.05,studioValue(6u,1.0));}
 q.weights=vec4<f32>(.5,-.5,.5,-.5);q.distances=vec4<f32>(-24.0,-1.0,0.0,0.0);
 q.opacity.z=0.0;
 q.bleed0=profile.face0;q.bleed1=profile.face1;q.bleed2=profile.face2;
 q.bleedParameters=vec4<f32>(${n("background.inputBleedAmount")},${n("background.inputBleedHeight")},8.0,${n("background.inputBleedOpacity")});
 q.bleedEdge=vec4<f32>(1.0,0.0,-1.0,1.0);q.flags.z=1.0;
 q.holding.z=1.0;q.holding.w=-1.0;q.output.x=-.5;q.output.y=${n("background.inputSDRHoldingToneWhite")};q.output.z=1.0;
 if(canvas){q.bleedParameters.x*=studioValue(5u,1.0);q.bleedParameters.y*=max(.05,studioValue(6u,1.0));}
 // Only detail artwork owns the raw half-scale capture. Landing glyphs
 // and Canvas sample the live scene/mosaic source, not that capture.
 lpSourceCanvas=canvas;lpSourceRaw=rawArtwork&&!canvas;
 lpSourceBias=select(profile.optics.w,profile.optics.w${continuous?"":"-1.0"},lpSourceRaw);
 return lpAir_evaluate(q).rgba.rgb;
}
fn lpClockVibrant(rgb:vec3<f32>,alpha:f32,which:u32,limit:f32)->vec3<f32>{
 var q:lpAppearance_Query;
 q.lanes[0]=vec4<f32>(0.0,alpha,limit,0.0);
 q.lanes[1]=vec4<f32>(rgb,1.0);q.lanes[2]=q.lanes[1];
 for(var i=0u;i<20u;i++){q.lanes[3u+i/4u][i%4u]=select(lpClockMatrix0[i],lpClockMatrix1[i],which==1u);}
 return lpAppearance_vibrant(q).rgba.rgb;
}
fn lpThemeClockVibrancy(base:vec3<f32>,signed:f32,normal:vec2<f32>,scale:f32,width:f32,canvas:bool)->vec3<f32>{
 let grad=lpClockVibrant(base,1.0,0u,0.0);
 var q:lpAppearance_Query;
 let w=select(1.0,max(.05,studioValue(1u,1.0)),canvas);
 q.lanes[0].y=max(width/(scale*w),.0001);
 q.lanes[1]=vec4<f32>(signed/(scale*w),normal,0.0);
 q.lanes[2]=vec4<f32>(${n("highlight.keyHeight")},cos(${n("highlight.keySpread")}),1.0,cos(${n("highlight.keyAngle")}));
 q.lanes[3]=vec4<f32>(sin(${n("highlight.keyAngle")}),${n("highlight.fillHeight")},cos(${n("highlight.fillSpread")}),1.0);
 q.lanes[4]=vec4<f32>(cos(${n("highlight.fillAngle")}),sin(${n("highlight.fillAngle")}),${n("highlight.curvature")},0.0);
 q.lanes[5]=vec4<f32>(1.0);q.lanes[6]=vec4<f32>(1.0);
 var a=clamp(lpAppearance_highlight(q).rgba.a,0.0,1.0);
 if(canvas){a=clamp(studioValue(0u,1.0)*pow(a,studioValue(2u,1.0))*studioCurve(9u,-signed/(scale*.75*w)),0.0,1.0);}
 return lpClockVibrant(grad,a,1u,${n("highlightFilter.inputClamp")});
}
`;
 // This is a Studio-only shader. Every material fragment must enter the
 // qualified package, including the lower mosaic and Home glyphs. Keep
 // host geometry, compositing, custom pigment and motion outside it.
 // The Template hero's top-only optical boundary is a host geometry choice.
 // Preserve full silhouette coverage and the package's Clear lens evaluator.
 // The user-authored lens height spans the entire title band; this is a
 // custom input to native-derived dynamics, not a captured native preset.
 host=once(host,"  let silhouetteSigned=signed;","  let silhouetteSigned=signed;\n  let templateTopOnly=split && region.face0.w>0.5;");
 host=once(host,"if(topDistance>signed){signed=topDistance;field=vec3<f32>(signed,0.0,-1.0);}",
 "if(templateTopOnly || topDistance>signed){signed=topDistance;field=vec3<f32>(signed,0.0,-1.0);}");
 // The band height is already in the shader's device-coordinate space.
 // Extend the top lens envelope, leaving the amplitude, blur and face intact.
 host=once(host,"let clearInnerHeight=min(20.0,0.36*clearD)*pointScale;",
 "let clearInnerHeight=select(min(20.0,0.36*clearD)*pointScale,region.params.x,templateTopOnly);");
 // Preserve the continuous specialization's reference-density conversion.
 const rimExpression=continuous?"exp(-abs(silhouetteSigned)/referenceDensity()*1.16)":"exp(-abs(silhouetteSigned)*1.16)";
 host=once(host,"let rim="+rimExpression+";","let rim=select("+rimExpression+",0.0,templateTopOnly);");
 host=once(host,"let base=clockTextBase(signed,field.yz,baseUV,backdropExtent,pointScale,profile,region.optics.z>0.5);",
 "let base=lpThemeClockBase(signed,field.yz,baseUV,backdropExtent,pointScale,profile,region.face2.w>1.5,region.optics.z>0.5);");
 const vibrancy=/color=clockTextVibrancy\(base,signed,field.yz,pointScale,(\w+)\);/;
 const match=host.match(vibrancy);if(!match)throw Error("Missing clock composition");
 host=once(host,match[0],"if(region.face2.w>2.5){color=base;}else{color=lpThemeClockVibrancy(base,signed,field.yz,pointScale,"+match[1]+",region.face2.w>1.5);}");
 host=once(host,"if(gain>0.0){color=clamp(color+","if(gain>0.0 && region.face2.w<2.5){color=clamp(color+");
 // Remove the compositor-only imitation face and the legacy material
 // alternatives from the executable Studio fragment, not just its audit.
 const compositorStart=host.indexOf("  if(authPane && state.tintMeta.z>0.5 && !dropdown && !clockText){");
 const compositorEnd=host.indexOf("  // Regular's measured",compositorStart);
 if(compositorStart<0||compositorEnd<0)throw Error("Missing compositor material branch");
 host=host.slice(0,compositorStart)+host.slice(compositorEnd);
 const materialStart=host.indexOf("}else if(regular){\n    let source=mipSample(interactiveInnerUV,innerLOD);");
 const materialEnd=host.indexOf("\n  // Back button, card",materialStart);
 if(materialStart<0||materialEnd<0)throw Error("Missing legacy material branches");
 host=host.slice(0,materialStart)+
 "}else{\n    color=lpThemeSurface(signed,field.yz,select(baseUV+shiftUV,baseUV,region.face2.w>2.5),backdropExtent,pointScale,innerAmount,1.0/max(innerInvHeight,.000001),outerAmount,1.0/max(outerInvHeight,.000001),select(tile.properties.z,region.params.y,split),d,profile,regular,darkFace,split,edge+pointerLight,region.face2.w,region.face1.x);\n  }"+host.slice(materialEnd);
 // Window shapes have their own surface route, never the clock tint or
 // glyph field. The existing explicit user pigment control is composited
 // over the package material, including the user-authored dual-color split.
 host=once(host,"let localTint=tintTiles[in.tileIndex];",`var localTint=tintTiles[in.tileIndex];
  if(region.face2.w>2.5&&region.face0.w>0.5){
    let axis=vec2<f32>(cos(region.face1.y),sin(region.face1.y));
    let span=max(dot(abs(axis),tile.rect.zw),1.0);
    let pos=dot(in.local-tile.rect.zw*.5,axis)/span+.5;
    let width=clamp(region.face1.z,0.0,1.0);
    let center=clamp(region.face1.w,0.0,1.0);
    let t=select(step(center,pos),smoothstep(center-max(width*.5,.00001),center+max(width*.5,.00001),pos),width>.00001);
    localTint=vec4<f32>(mix(localTint.rgb,region.face0.rgb,t),localTint.a);
  }`);
 // Replace the legacy icon color evaluation for both artwork icons and
 // landing mosaics. Keep the host's independent vector coverage and haze.
 const iconStart=host.indexOf("  let inner=",host.indexOf("fn composeGlassSilhouette("));
 const iconEnd=host.indexOf("  return mix(shaded,glass,",iconStart);
 if(iconStart<0||iconEnd<0)throw Error("Missing silhouette optics");
 host=host.slice(0,iconStart)+`
  let rim=exp(-abs(signed)${continuous?"/referenceDensity()":""}*1.16);
  let edge=clamp(rim*0.28,0.0,0.28);
  var q=lpAirQuery(signed,normal,baseUV,backdropExtent,pointScale,max(-60.0,-clearD)*pointScale,min(20.0,.36*clearD)*pointScale,icon.params.z,d,false);
  q=lpFaceRows(q,darkFace);
  lpSourceCanvas=false;lpSourceRaw=region.optics.y>0.5;
  lpSourceBias=select(0.0,${continuous?"0.0":"-1.0"},lpSourceRaw);
  let refracted=lpAir_evaluate(q).rgba.rgb;
  let glass=clearTint(lpThemeFace(clamp(refracted+vec3<f32>(edge+hover*.075),vec3<f32>(0.0),vec3<f32>(1.0)),darkFace),icon.tint,.25);
`+host.slice(iconEnd);
 // Ensure the linked fragment cannot silently recover its historical
 // optical evaluator if a future host shader changes.
 const [fragmentStart,,fragmentEnd]=functionRange(host,"fsGlass");
 const fragment=host.slice(fragmentStart,fragmentEnd);
 if(/\b(?:clockTextBase|clockTextVibrancy|regularFace|clearFace)\s*\(/.test(fragment))throw Error("Studio fragment still calls legacy optics");
 // Only lpAirQuery constructs these full-coverage calls. External coverage
 // remains in the host compositor exactly as before.
 if(opaque&&!prelinked)throw Error("Opaque linkage requires the qualified library linker");
 const bodies=bridge+"\n"+text+"\n"+windowProfileWGSL(windows);
 const specialized=opaque?bodies.replaceAll("lpAir_evaluate(","lpAir_evaluateOpaque("):bodies;
 // The icon adapter is embedded into the host, and also uses full coverage.
 const shell=opaque?host.replaceAll("lpAir_evaluate(","lpAir_evaluateOpaque("):host;
 return shell+"\n"+(prelinked?air:namespace(air,"lpAir_",3))+"\n"+(prelinked?appearance:namespace(appearance,"lpAppearance_",2))+"\n"+specialized;
}
