import {EDITABLE_NAMES,MATERIAL_DEFAULTS,MATERIAL_CURVES,materialCurve,readMosaicMaterial,readMosaicEdits,functionRange,applyMosaicEdits} from "./mosaic-shader-tools.js";
export const STATE_KEY="dofinances.studio.mosaic.states.v1";
export const TARGETS=["action","signin","downloads","settings","brand"];
export const STATES=["rest","hover","hold","click"];
const read=key=>{try{return JSON.parse(localStorage.getItem(key)||"{}")||{};}catch{return {};}};
const middleTarget=name=>name!=="brand"&&TARGETS.includes(name);
const LEGACY_UI_KEY="dofinances.studio.mosaic.ui.v1";
const MIDDLE_INTERACTION_REVISION="dofinances.studio.mosaic.middle-interaction.v1";
// Adopt the requested interaction defaults once for existing Studio users.
// Preserve all authored material, tint, typography, rest scale and gains;
// subsequent edits in the Mosaic lab remain independent and persistent.
export function normalizeMiddleInteraction(config,legacy){
 for(const name of TARGETS.filter(middleTarget)){
  const target=config[name];
  if(target){
   for(const state of ["hover","hold","click"]){
    if(target.timings)delete target.timings[state];
    if(target[state]?.fields)delete target[state].fields.scale;
   }
  }
  if(legacy[name])for(const key of ["hover","press","hoverScale","pressScale"])delete legacy[name][key];
 }
 return {config,legacy};
}
export function readStates(){
 const config=read(STATE_KEY);
 try{
  if(!localStorage.getItem(MIDDLE_INTERACTION_REVISION)){
   const legacy=read(LEGACY_UI_KEY);
   normalizeMiddleInteraction(config,legacy);
   localStorage.setItem(STATE_KEY,JSON.stringify(config));
   localStorage.setItem(LEGACY_UI_KEY,JSON.stringify(legacy));
   localStorage.setItem(MIDDLE_INTERACTION_REVISION,"1");
  }
 }catch{}
 return config;
}
export const shaderSignature=config=>JSON.stringify(TARGETS.flatMap(t=>STATES.flatMap(k=>Object.entries(config[t]?.[k]?.edits||{}).sort(([a],[b])=>a.localeCompare(b)).map(([name,body])=>[t,k,name,body]))));
const names={action:"Projects",signin:"Sign in",downloads:"Downloads",settings:"Settings",brand:"DoFinances"};
export const targetName=name=>names[name];
export const variantId=(name,state)=>1+TARGETS.indexOf(name)*4+STATES.indexOf(state);
export const timing=(config,name,state)=>{
 const defaults=middleTarget(name)?({hover:{start:90,end:90},hold:{start:45,end:85},click:{start:35,end:85}}[state]||{start:180,end:180}):{start:180,end:180};
 return {enabled:state!=="click"||middleTarget(name),...defaults,...config[name]?.timings?.[state]};
};
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
const num=(v,fallback)=>typeof v==="number"&&Number.isFinite(v)?v:fallback;
export function resolvedState(config,name,state,{legacy={},material={},edits={},tint={}}={}){
 const rest=config[name]?.rest||{},layer=state==="rest"?{}:config[name]?.[state]||{};
 const old=legacy[name]||{},baseScale=name==="brand"?1:1.039,baseGain=name==="brand"?0:1;
 const defaults={scale:baseScale,gain:baseGain,text:names[name],font:"Default",weight:"Default",bold:false};
 const base={...defaults,...Object.fromEntries(Object.entries(old).filter(([k])=>["size","font","weight","bold","text"].includes(k))),...rest.fields};
 // Legacy "See Projects" default was a label, not a user-defined font.
 if(name==="action"&&base.text==="See Projects")base.text="Projects";
 const h=old.hover===false?1:num(old.hoverScale,1.04),p=old.press===false?1:num(old.pressScale,.97);
 const inherited=state==="hover"?{scale:base.scale*h,gain:old.hover===false?base.gain:num(old.hoverGain,1.4)}:(state==="hold"||state==="click"&&middleTarget(name))?{scale:base.scale*h*p,gain:old.press===false?base.gain:num(old.pressGain,1.8)}:{};
 const fields={...base,...inherited,...layer.fields};
 if(state!=="rest"&&Number.isFinite(layer.fields?.scale))fields.scale=base.scale*layer.fields.scale;
 const mat={...MATERIAL_DEFAULTS,...material,...rest.material,...layer.material};
 for(const k of MATERIAL_CURVES)mat[k]=materialCurve(mat,k);
 const color={hex:"#ffffff",alpha:1,enabled:false,...tint[name],...rest.tint,...layer.tint};
 return {fields,material:mat,tint:color,edits:{...edits,...rest.edits,...layer.edits},variant:variantId(name,state)};
}
export function stateDefaults(){return {legacy:read("dofinances.studio.mosaic.ui.v1"),material:readMosaicMaterial(),edits:readMosaicEdits(),tint:read("dofinances.studio.clock-tint.v2")};}
const mix=(a,b,t)=>a+(b-a)*t;
const rgb=x=>[1,3,5].map(i=>parseInt((/^#[a-f0-9]{6}$/i.test(x.hex)?x.hex:"#ffffff").slice(i,i+2),16)/255);
export function interpolateState(a,b,t){
 t=clamp(t,0,1);
 const fields={...(t<.5?a.fields:b.fields)};
 for(const k of ["scale","gain","size","weight"]){const av=Number(a.fields[k]),bv=Number(b.fields[k]);if(a.fields[k]!=null&&b.fields[k]!=null&&Number.isFinite(av)&&Number.isFinite(bv))fields[k]=mix(av,bv,t);}
 const material={};
 for(const k of Object.keys(MATERIAL_DEFAULTS))material[k]=mix(num(a.material[k],MATERIAL_DEFAULTS[k]),num(b.material[k],MATERIAL_DEFAULTS[k]),t);
 for(const k of MATERIAL_CURVES)material[k]=a.material[k].map((v,i)=>mix(v,b.material[k][i],t));
 const ar=a.rgba||[...rgb(a.tint),a.tint.enabled?a.tint.alpha:0],br=b.rgba||[...rgb(b.tint),b.tint.enabled?b.tint.alpha:0];
 return {fields,material,tint:t<.5?a.tint:b.tint,rgba:ar.map((v,i)=>mix(v,br[i],t)),variant:t<.5?a.variant:b.variant};
}
export function materialLanes(value){
 const m=value.material;
 return [...Object.keys(MATERIAL_DEFAULTS).map(k=>num(m[k],MATERIAL_DEFAULTS[k])),...MATERIAL_CURVES.flatMap(k=>materialCurve(m,k)),value.variant,0,0,0,0,1];
}
// Two extra GlassSilhouette records per instance provide 40 floats without
// introducing a binding or changing the qualified silhouette ABI. The shader
// reads these only for destination-sampled Studio clock glyphs.
export function liveMosaicShader(source,config=readStates(),defaults=stateDefaults()){
 // Canvas uses the untouched shader with independent dynamic material lanes.
 if(typeof document!=="undefined"&&document.body?.dataset.studioCanvas==="true"){config={};defaults={};}
 const baseEdits=defaults.edits||{};
 let s=applyMosaicEdits(source,baseEdits);
 // Distinct user-authored bodies are statically validated and compiled once.
 // At runtime a discrete state index selects a body, never recompiles.
 for(const name of Object.keys(baseEdits).concat(Object.keys(config).flatMap(t=>STATES.flatMap(k=>Object.keys(config[t]?.[k]?.edits||{})))).filter((n,i,a)=>EDITABLE_NAMES.includes(n)&&a.indexOf(n)===i)){
  let range;try{range=functionRange(s,name);}catch{continue;}
  const [,start,end]=range;
  const cases=[];
  for(const target of TARGETS)for(const state of STATES){
   const value=resolvedState(config,target,state,defaults).edits[name];
   if(typeof value==="string"&&value!==baseEdits[name]){
    if(value.length>24000)throw Error("Invalid function body "+name);
    cases.push("if(studioStateActive && studioValues[34]=="+variantId(target,state)+".0){"+value+"}");
   }
  }
  if(cases.length)s=s.slice(0,start+1)+"\n"+cases.join("\n")+"\n"+s.slice(start+1,end)+s.slice(end);
 }
 const vars=`
var<private> studioStateActive:bool;
var<private> studioValues:array<f32,40>;
fn studioValue(i:u32,d:f32)->f32{if(studioStateActive){return studioValues[i];}return d;}
fn studioCurve(i:u32,x:f32)->f32{let p=clamp(x,0.0,1.0)*4.0;let k=min(u32(floor(p)),3u);return mix(studioValue(i+k,1.0),studioValue(i+k+1u,1.0),p-f32(k));}
fn studioReadState(slot:u32){
 let count=arrayLength(&silhouettes)/3u;
 let a=silhouettes[count+slot*2u];let b=silhouettes[count+slot*2u+1u];
 let blocks=array<vec4<f32>,10>(a.rect,a.params,a.tint,a.coverageRect,a.coverageMeta,b.rect,b.params,b.tint,b.coverageRect,b.coverageMeta);
 for(var i=0u;i<40u;i++){studioValues[i]=blocks[i/4u][i%4u];}
 studioStateActive=studioValues[39]==1.0;
}
`;
 // The original glyph field, antialiasing and discard do not depend on
 // Mosaic material lanes. Read the 40 lanes only for surviving fragments,
 // after derivative evaluation; vertex backdrop analysis is unchanged.
 s=s.replace("  // The inactive Clear region has a straight upper refraction edge but retains","  if((glassTitle&&silhouettes[in.tileIndex].params.y>=2.0)||region.face2.w>2.5){studioReadState(in.tileIndex);}\n  // The inactive Clear region has a straight upper refraction edge but retains");
 s=s.replace("out.clockTintBackdropWeights=clockTintBackdrop(tile,regions[instance]);","if(silhouettes[instance].params.y>=2.0){studioReadState(instance);}out.clockTintBackdropWeights=clockTintBackdrop(tile,regions[instance]);");
 function wrap(name,signature,ret,body){
  const [start]=functionRange(s,name);const n=name+"_stateBase";
  s=s.slice(0,start)+s.slice(start).replace(new RegExp("^fn\\s+"+name+"\\s*\\("),"fn "+n+"(");
  s+="\nfn "+name+"("+signature+")->"+ret+"{"+body(n)+"}\n";
 }
 wrap("clockHighlightLobe","distance:f32,aa:f32,normal:vec2<f32>,direction:vec2<f32>","f32",n=>"if(!studioStateActive || (studioValue(0u,1.0)==1.0 && studioValue(1u,1.0)==1.0 && studioValue(2u,1.0)==1.0 && studioCurve(9u,distance/.75)==1.0)){return "+n+"(distance,aa,normal,direction);}let w=max(.05,studioValue(1u,1.0));return clamp(studioValue(0u,1.0)*pow(max(0.0,"+n+"(distance/w,aa/w,normal,direction)),studioValue(2u,1.0))*studioCurve(9u,distance/(.75*w)),0.0,1.0);");
 wrap("studioRetention","darkness:f32,exposure:f32,mixed:f32","f32",n=>"return clamp("+n+"(darkness,exposure,mixed)*studioCurve(14u,exposure)*studioCurve(19u,mixed)*studioCurve(24u,darkness),0.0,1.0);");
 wrap("studioScale","size:f32","f32",n=>"return clamp("+n+"(size)*studioCurve(29u,(size-10.0)/86.0),0.0,4.0);");
 wrap("studioAlpha","alpha:f32,white:f32","f32",n=>"return clamp("+n+"(alpha,white)*studioValue(3u,1.0),0.0,1.0);");
 wrap("studioEdgeScale","t:vec3<f32>,value:f32,retention:f32","vec3<f32>",n=>"if(studioValue(4u,1.0)==1.0){return "+n+"(t,value,retention);}return max(vec3<f32>(0.0),mix(vec3<f32>(retention),"+n+"(t,value,retention),studioValue(4u,1.0)));");
 wrap("studioRefraction","d:f32,amount:f32,invHeight:f32","f32",n=>"return "+n+"(d,amount*studioValue(5u,1.0),invHeight/max(.05,studioValue(6u,1.0)));");
 wrap("studioBlur","lod:f32","f32",n=>"if(studioValue(7u,0.0)==0.0){return "+n+"(lod);}return max(0.0,"+n+"(lod)+studioValue(7u,0.0));");
 wrap("studioExposure","c:vec3<f32>","vec3<f32>",n=>"return "+n+"(c)*studioValue(8u,1.0);");
 return s+"\n"+vars;
}
