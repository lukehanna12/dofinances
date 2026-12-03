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
`;
function replaceOnce(s,a,b){if(s.split(a).length!==2)throw Error("Studio shader contract changed: "+a);return s.replace(a,b);}
export function prepareMosaicShader(raw){
 let s=raw;
 const pairs=[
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
 return s+"\n"+helpers;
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
