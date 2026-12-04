// Studio-only source transformations, shared by graph and landing renderer.
// Nothing is written back to the library or canonical apex shader.
export const SHADER_KEY="dofinances.studio.mosaic.shader.v1";
export function functionRange(source,name){
 const match=new RegExp("\\bfn\\s+"+name+"\\s*\\(").exec(source);
 if(!match)throw Error("Missing shader function "+name);
 const start=source.indexOf("{",match.index);let depth=1,end=start+1;
 for(;end<source.length&&depth;end++){if(source[end]==="{")depth++;if(source[end]==="}")depth--;}
 if(depth)throw Error("Unbalanced shader function "+name);
 return [match.index,start,end];
}
export function functionBody(source,name){const [,start,end]=functionRange(source,name);return source.slice(start+1,end-1).trim();}
const helpers=`
fn studioDensity(value:f32,tl:f32)->f32{return clamp(1.0-value+.22*value*(1.0-tl),0.0,1.0);}
fn studioWhite(t:vec3<f32>)->f32{return smoothstep(.85,1.0,min(t.r,min(t.g,t.b)));}
fn studioDarkness(value:f32,tl:f32)->f32{return .85*(1.0-smoothstep(.10,.95,value))+.15*(1.0-smoothstep(.10,.95,tl));}
fn studioRetention(darkness:f32,exposure:f32,mixed:f32)->f32{return 1.0-.85*darkness*smoothstep(.15,.55,clamp(exposure,0.0,1.0))*(1.0-.15*mixed);}
fn studioEdgeScale(t:vec3<f32>,value:f32,retention:f32)->vec3<f32>{
 let pigment=.18*(value-min(t.r,min(t.g,t.b)));
 return retention*(vec3<f32>(1.0)-pigment*(vec3<f32>(1.0)-t/max(value,.000001)));
}
fn studioBackdropWeights(mean:f32,spread:f32)->vec3<f32>{
 let mixed=smoothstep(.055,.17,spread);let light=smoothstep(.25,.70,mean);
 return vec3<f32>((1.0-mixed)*(1.0-light),(1.0-mixed)*light,mixed);
}
fn studioProbe(i:u32)->vec2<f32>{return vec2<f32>(.16+.34*f32(i%3u),.20+.30*f32(i/3u));}
fn studioScale(size:f32)->f32{return clamp((size-10.0)/86.0,0.0,1.0)*4.0;}
fn studioGain(gain:f32,rho:f32,h:f32,edgeScale:vec3<f32>)->vec3<f32>{
 return .075*gain*(vec3<f32>(mix(1.0,.20,rho))+.80*h*rho*edgeScale);
}
fn studioAlpha(alpha:f32,white:f32)->f32{return clamp(alpha,0.0,1.0)*(1.0-white);}
fn studioBlur(lod:f32)->f32{return lod;}
fn studioExposure(c:vec3<f32>)->vec3<f32>{return c;}
fn studioRefraction(d:f32,amount:f32,invHeight:f32)->f32{return refractionEnvelope(d,amount,invHeight);}
`;
function replaceOnce(s,a,b){if(s.split(a).length!==2)throw Error("Studio shader contract changed: "+a);return s.replace(a,b);}
export function prepareMosaicShader(raw){
 let s=raw;
 const pairs=[
 ["    if(abs(titleScale-1.0)>0.00001){glyph=scaledTitleGlyphField(in.local/titleScale,in.tileIndex);}","    if(silhouettes[in.tileIndex].params.y>=2.0){glyph=studioScreenGlyphField(in.position.xy,in.local,in.tileIndex,titleScale);}else if(abs(titleScale-1.0)>0.00001){glyph=scaledTitleGlyphField(in.local/titleScale,in.tileIndex);}"],
 ["let titleScale=select(1.0,max(tile.properties.x,0.7),glassTitle);","let titleScale=select(1.0,max(tile.properties.x,0.000001),glassTitle);"],
 ["let signedRatio=nativeHalf1(-signed/nativeWidth);","let signedRatio=nativeHalf1(-signed/nativeWidth);\n  // For the action glyph, derive highlight width from the current pixel footprint and the local normal. Empty-neighbor sentinel distances cannot widen its rim.\n  let actionFootprint=max(dot(abs(field.yz),fwidth(in.local)),0.0001);\n  let clockEdgeWidth=select(nativeWidth,actionFootprint,glassTitle&&silhouettes[in.tileIndex].params.y==3.0);"],
 ["clockTextVibrancy(base,signed,field.yz,pointScale,nativeWidth)","clockTextVibrancy(base,signed,field.yz,pointScale,clockEdgeWidth)"],
 ["adaptiveClockTint(base,color,signed,field.yz,pointScale,nativeWidth,clockTint,","adaptiveClockTint(base,color,signed,field.yz,pointScale,clockEdgeWidth,clockTint,"],
 ["let inner=refractionEnvelope(d,profile.optics.y,1.0/profile.optics.z);","let inner=studioRefraction(d,profile.optics.y,1.0/profile.optics.z);"],
 ["let bleed=refractionEnvelope(d,64.0,0.125);","let bleed=studioRefraction(d,64.0,0.125);"],
 ["let white=smoothstep(.85,1.0,min(t.r,min(t.g,t.b)));","let white=studioWhite(t);"],
 ["let rho=clamp(1.0-value+.22*value*(1.0-tl),0.0,1.0);","let rho=studioDensity(value,tl);"],
 ["let pos=clamp((size-10.0)/86.0,0.0,1.0)*4.0;","let pos=studioScale(size);"],
 ["let darkness=.85*(1.0-smoothstep(.10,.95,value))+.15*(1.0-smoothstep(.10,.95,tl));","let darkness=studioDarkness(value,tl);"],
 ["let retention=1.0-.85*darkness*smoothstep(.15,.55,clamp(clockTintLum(base),0.0,1.0))*(1.0-.15*bg.z);","let retention=studioRetention(darkness,clockTintLum(base),bg.z);"],
 ["let pigment=.18*(value-min(t.r,min(t.g,t.b)));\n let edgeScale=retention*(vec3<f32>(1.0)-pigment*(vec3<f32>(1.0)-t/max(value,.000001)));","let edgeScale=studioEdgeScale(t,value,retention);"],
 ["let mixed=smoothstep(.055,.17,spread);\n let light=smoothstep(.25,.70,mean);\n return vec3<f32>((1.0-mixed)*(1.0-light),(1.0-mixed)*light,mixed);","return studioBackdropWeights(mean,spread);"],
 ["let xy=vec2<f32>(.16+.34*f32(i%3u),.20+.30*f32(i/3u));","let xy=studioProbe(i);"],
 ["(.075*gain*(vec3<f32>(mix(1.0,.20,rho))+.80*h*rho*edgeScale))","studioGain(gain,rho,h,edgeScale)"],
 ["clamp(tint.a,0.0,1.0)*(1.0-white)","studioAlpha(tint.a,white)"],
 ["clockBackdrop(uv,lod,rawArtwork)","clockBackdrop(uv,studioBlur(lod),rawArtwork)"],
 ["clockBackdrop(buv,glassLOD(8.0,1.0)+profile.optics.w,rawArtwork)","clockBackdrop(buv,studioBlur(glassLOD(8.0,1.0)+profile.optics.w),rawArtwork)"],
 ["let source=nativeHalf3(clockBackdrop(uv,studioBlur(lod),rawArtwork));","let source=nativeHalf3(studioExposure(clockBackdrop(uv,studioBlur(lod),rawArtwork)));"],
 ["let raw=nativeHalf3(clockBackdrop(buv,studioBlur(glassLOD(8.0,1.0)+profile.optics.w),rawArtwork));","let raw=nativeHalf3(studioExposure(clockBackdrop(buv,studioBlur(glassLOD(8.0,1.0)+profile.optics.w),rawArtwork)));"]
 ];
 for(const [a,b] of pairs)s=replaceOnce(s,a,b);
 return prepareRouteScreenShader(s+"\n"+helpers+`
fn studioScreenGlyphField(position:vec2<f32>,local:vec2<f32>,tileIndex:u32,scale:f32)->vec4<f32>{
 let title=silhouettes[tileIndex];
 let p=vec2<i32>(floor(position-title.coverageRect.xy));
 // Only the uploaded destination sample rectangle is valid. Padding is
 // allocation capacity, never glyph data; retain exact former bounds.
 let dims=min(vec2<i32>(textureDimensions(titleGlyphAlpha,0)),vec2<i32>(title.coverageMeta.yz));
 if(any(p<vec2<i32>(0))||any(p>=dims)){return vec4<f32>(1000.0,0.0,0.0,0.0);}
 let g=textureLoad(titleGlyphAlpha,p,0);
 return vec4<f32>(g.x/scale,g.yzw);
}
`);
}
// Shared destination coverage for public route headings, without enabling
// Studio material overrides in the project-example shader.
export function prepareRouteScreenShader(s){
 const prefix=s.includes("fn studioScreenGlyphField(")?"    if(silhouettes[in.tileIndex].params.y>=2.0)":"    if(abs(titleScale-1.0)>0.00001)";
 s=replaceOnce(s,prefix,"    if(silhouettes[in.tileIndex].params.y==4.0){glyph=publicRouteScreenGlyphField(in.position.xy,in.local,in.tileIndex,titleScale);}else "+prefix.trimStart());
 return s+"\n"+`
fn publicRouteScreenGlyphField(position:vec2<f32>,local:vec2<f32>,tileIndex:u32,scale:f32)->vec4<f32>{
 let title=silhouettes[tileIndex];
 let ratio=max(title.params.z,0.000001);
 // Both passes address their own destination pixels, not a scaled mask.
 var samplePosition=position-title.coverageRect.xy;
 if(tiles[tileIndex].motion.w>0.0){samplePosition=(local+title.coverageRect.zw)*ratio-title.rect.xy;}
 let p=vec2<i32>(floor(samplePosition));
 let dims=min(vec2<i32>(textureDimensions(titleGlyphAlpha,0)),vec2<i32>(title.coverageMeta.yz));
 if(any(p<vec2<i32>(0))||any(p>=dims)){return vec4<f32>(1000.0,0.0,0.0,0.0);}
 let routeGlyph=textureLoad(titleGlyphAlpha,p,0);
 return vec4<f32>(routeGlyph.x/(scale*ratio),routeGlyph.yzw);
}
`;
}
export const EDITABLE_NAMES=Object.freeze(["studioDensity","studioWhite","studioDarkness","studioRetention","studioEdgeScale","studioBackdropWeights","studioProbe","studioScale","studioGain","studioAlpha","studioBlur","studioExposure","clockBlurDistribution","clockHighlightLobe","clockTextVibrancy","clockTintLum","clockTintGamut","clockTintChroma","clockTintRecolor","clockTintVibrant","clockTintAtten","clockTintDye","clockTintShapedLuma","clockTintReserve","clockTintHue","clockTintCandidate","clockTintAdd","clockTintAtScale","adaptiveClockTint"]);
export function applyMosaicEdits(source,edits){
 for(const name of EDITABLE_NAMES){
  if(!Object.hasOwn(edits,name))continue;
  const body=edits[name];if(typeof body!=="string"||body.length>24000)throw Error("Invalid function body "+name);
  const [,start,end]=functionRange(source,name);source=source.slice(0,start+1)+"\n"+body+"\n"+source.slice(end-1);
 }
 return source;
}
export function readMosaicEdits(){try{return JSON.parse(localStorage.getItem(SHADER_KEY)||"{}")||{};}catch{return {};}}

// Practical controls are independent of advanced function edits. Each wrapper
// preserves the underlying function and composes with it in the renderer.
export const MATERIAL_KEY="dofinances.studio.mosaic.material.v1";
export const MATERIAL_DEFAULTS=Object.freeze({intensity:1,thickness:1,falloff:1,tintStrength:1,colorPreservation:1,refractionStrength:1,refractionDepth:1,blur:0,exposure:1});
export const MATERIAL_CURVES=Object.freeze(["edge","brightness","busyness","darkness","scale"]);
export function readMosaicMaterial(){try{return JSON.parse(localStorage.getItem(MATERIAL_KEY)||"{}")||{};}catch{return {};}}
const number=(v,d,min,max)=>typeof v==="number"&&Number.isFinite(v)?Math.max(min,Math.min(max,v)):d;
export function materialCurve(state,key){const a=state[key];return Array.from({length:5},(_,i)=>number(Array.isArray(a)?a[i]:undefined,1,0,2));}
const f=v=>Number(v).toFixed(6);
export function applyMosaicMaterial(source,state={}){
 const v=(key,min,max)=>number(state[key],MATERIAL_DEFAULTS[key],min,max);
 const curve=key=>materialCurve(state,key);
 const changed=key=>curve(key).some(x=>x!==1);
 const makeCurve=key=>{
  const a=curve(key),name="studioControl_"+key;
  source+= "\nfn "+name+"(x:f32)->f32{let p=clamp(x,0.0,1.0)*4.0;let i=min(u32(floor(p)),3u);let values=array<f32,5>("+a.map(f).join(",")+");return mix(values[i],values[i+1u],p-f32(i));}\n";
  return name;
 };
 function wrap(name,signature,ret,body){
  const [start]=functionRange(source,name);
  const original=name+"_advanced";
  source=source.slice(0,start)+source.slice(start).replace(new RegExp("^fn\\s+"+name+"\\s*\\("),"fn "+original+"(");
  source+="\nfn "+name+"("+signature+")->"+ret+"{"+body(original)+"}\n";
 }
 const intensity=v("intensity",0,2),width=v("thickness",.05,4),fall=v("falloff",.1,4);
 if(intensity!==1||width!==1||fall!==1||changed("edge")){
  const multiplier=changed("edge")?makeCurve("edge")+"(clamp(distance/(.75*"+f(width)+"),0.0,1.0))":"1.0";
  wrap("clockHighlightLobe","distance:f32,aa:f32,normal:vec2<f32>,direction:vec2<f32>","f32",n=>"return clamp("+f(intensity)+"*pow(max(0.0,"+n+"(distance/"+f(width)+",aa/"+f(width)+",normal,direction)),"+f(fall)+")*"+multiplier+",0.0,1.0);");
 }
 if(["brightness","busyness","darkness"].some(changed)){
  const factor=[["brightness","exposure"],["busyness","mixed"],["darkness","darkness"]].filter(([k])=>changed(k)).map(([k,x])=>makeCurve(k)+"("+x+")").join("*");
  wrap("studioRetention","darkness:f32,exposure:f32,mixed:f32","f32",n=>"return clamp("+n+"(darkness,exposure,mixed)*"+factor+",0.0,1.0);");
 }
 if(changed("scale")){
  const fn=makeCurve("scale");
  wrap("studioScale","size:f32","f32",n=>"return clamp("+n+"(size)*"+fn+"(clamp((size-10.0)/86.0,0.0,1.0)),0.0,4.0);");
 }
 if(v("tintStrength",0,2)!==1)wrap("studioAlpha","alpha:f32,white:f32","f32",n=>"return clamp("+n+"(alpha,white)*"+f(v("tintStrength",0,2))+",0.0,1.0);");
 if(v("colorPreservation",0,2)!==1)wrap("studioEdgeScale","t:vec3<f32>,value:f32,retention:f32","vec3<f32>",n=>"return max(vec3<f32>(0.0),mix(vec3<f32>(retention),"+n+"(t,value,retention),"+f(v("colorPreservation",0,2))+"));");
 if(v("refractionStrength",0,3)!==1||v("refractionDepth",.05,4)!==1)wrap("studioRefraction","d:f32,amount:f32,invHeight:f32","f32",n=>"return "+n+"(d,amount*"+f(v("refractionStrength",0,3))+",invHeight/"+f(v("refractionDepth",.05,4))+");");
 if(v("blur",-8,8)!==0)wrap("studioBlur","lod:f32","f32",n=>"return max(0.0,"+n+"(lod)+"+f(v("blur",-8,8))+");");
 if(v("exposure",0,4)!==1)wrap("studioExposure","c:vec3<f32>","vec3<f32>",n=>"return "+n+"(c)*"+f(v("exposure",0,4))+";");
 return source;
}
