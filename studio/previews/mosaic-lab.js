import {SHADER_KEY,EDITABLE_NAMES,functionBody,applyMosaicEdits,readMosaicEdits} from "./mosaic-shader-tools.js";
const PAGE="landing-page", UI_KEY="dofinances.studio.mosaic.ui.v1", TINT_KEY="dofinances.studio.clock-tint.v2";
const el=(tag,props={},...children)=>{const e=document.createElement(tag);Object.assign(e,props);e.append(...children);return e;};
const FONTS=["Default","system-ui","-apple-system","Helvetica Neue","Arial","Avenir Next","SF Pro Display","SF Pro Text","Georgia","Times New Roman","Menlo","Monaco","Courier New","serif","sans-serif","monospace"];
const COLORS=["#ef868a","#80d7a4","#89b5ff","#c5a1ff","#ffd18b","#72dce4","#ed9bd3","#acbdcf","#d6d775","#d39f83","#93a5ed","#b7df8a","#f5b0a3","#a0d8d0","#c4a1c7","#e4c58c","#b1b7c8"];
const IDS=[3,9,11,13,14,15,16,17,19,25,26,27,28,29,30,31,32];
// All plots call the same function bodies as the renderer. Curves are
// one-dimensional slices, with other operands held at the selected context.
const specs=[
 ["studioDensity","Absorption density","Tint value",0,1,["density"]],
 ["studioWhite","Neutral white bypass","Minimum RGB (gray)",0,1,["neutral weight"]],
 ["studioDarkness","Dark tint protection","Tint value",0,1,["darkness"]],
 ["studioRetention","Edge retention","Optical base luminance",0,1,["retained edge"]],
 ["studioEdgeScale","Spectral edge dye","Tint value",0,1,["R","G","B"]],
 ["studioBackdropWeights","Backdrop classification","Mean luminance",0,1,["dark","light","mixed"]],
 ["studioProbe","Backdrop probe positions","Probe index",0,8,["x","y"]],
 ["studioScale","Scale calibration coordinate","Size (logical px)",1,130,["knot position"]],
 ["studioGain","Interaction gain","Gain",0,1.8,["R","G","B"]],
 ["studioAlpha","Effective tint interpolation","Alpha",0,1,["mix weight"]],
 ["studioBlur","Optical source blur","Input mip LOD",0,8,["output LOD"]],
 ["studioExposure","Optical source exposure","Source brightness",0,1,["R","G","B"]],
 ["clockBlurDistribution","Clock blur distribution","Signed distance (points)",-24,1,["blur"]],
 ["clockHighlightLobe","Directional highlight lobe","Inward distance (points)",-.5,1.5,["lobe"]],
 ["clockTextVibrancy","Native gradient + highlight","Inward distance (points)",-.5,2,["R","G","B"]],
 ["clockTintLum","Display luminance","RGB channel intensity",0,1,["red","green","blue"]],
 ["clockTintGamut","Gamut mapping","Target luminance",0,1,["R","G","B"]],
 ["clockTintChroma","Chroma injection","Amount",0,1,["R","G","B"]],
 ["clockTintRecolor","Body recoloration","Amount",0,1,["R","G","B"]],
 ["clockTintVibrant","Vibrancy matrix","Base brightness",0,1,["R","G","B"]],
 ["clockTintAtten","Absorption attenuation","Density",0,1,["R","G","B"]],
 ["clockTintDye","Pigment transmission","Dye amount",0,1,["R","G","B"]],
 ["clockTintShapedLuma","Luminance shaping","Target luminance",0,1,["R","G","B"]],
 ["clockTintReserve","Highlight reservation","Highlight mask",0,1,["R","G","B"]],
 ["clockTintHue","Opponent hue masks","Hue angle (degrees)",0,360,["deep","warm","cyan"]],
 ["clockTintCandidate","All 17 material recipes","Base brightness",0,1,IDS.map(x=>"R"+x)],
 ["clockTintAdd","Recipe coefficients at value anchors","Value regime (0, 1, 2)",0,2,IDS.map(x=>"R"+x)],
 ["clockTintAtScale","Recipe weights by tint value","Tint value",0,1,IDS.map(x=>"R"+x)],
 ["adaptiveClockTint","Complete tinted material","Optical base brightness",0,1,["R","G","B"]],
 ["studioBackdropWeights","Backdrop classification","Luminance standard deviation",0,.25,["dark","light","mixed"]],
 ["studioRetention","Edge retention","Mixed backdrop weight",0,1,["retained edge"]],
 ["studioRetention","Edge retention","Tint darkness",0,1,["retained edge"]],
 ["studioDensity","Absorption density","Tint luminance",0,1,["density"]],
 ["studioDarkness","Dark tint protection","Tint luminance",0,1,["darkness"]],
 ["studioEdgeScale","Spectral edge dye","Tint hue angle (degrees)",0,360,["R","G","B"]],
 ["studioGain","Interaction gain","Absorption density",0,1,["R","G","B"]],
 ["studioGain","Interaction gain","Highlight mask",0,1,["R","G","B"]],
 ["studioAlpha","Effective tint interpolation","Near-white neutral weight",0,1,["mix weight"]],
 ["clockHighlightLobe","Directional highlight lobe","Normal angle (degrees)",-180,180,["key","fill"]],
 ["clockHighlightLobe","Directional highlight lobe","Derivative width (points)",.01,2,["lobe"]],
 ["clockTintHue","Opponent hue masks","Saturation",0,1,["deep","warm","cyan"]],
 ["clockTintCandidate","All 17 material recipes","Highlight mask",0,1,IDS.map(x=>"R"+x)],
 ["clockTintCandidate","All 17 material recipes","Tint value",0,1,IDS.map(x=>"R"+x)],
 ["clockTintAtScale","Recipe weights by tint value","Scale (logical px)",1,130,IDS.map(x=>"R"+x)],
 ["clockTintAtScale","Recipe weights by tint value","Hue angle (degrees)",0,360,IDS.map(x=>"R"+x)],
 ["clockTintAtScale","Recipe weights by tint value","Backdrop luminance",0,1,IDS.map(x=>"R"+x)],
 ["clockTintAtScale","Recipe weights by tint value","Backdrop variation",0,.25,IDS.map(x=>"R"+x)],
 ["adaptiveClockTint","Complete tinted material","Scale (logical px)",1,130,["R","G","B"]],
 ["adaptiveClockTint","Complete tinted material","Tint value",0,1,["R","G","B"]],
 ["adaptiveClockTint","Complete tinted material","Hue angle (degrees)",0,360,["R","G","B"]],
 ["adaptiveClockTint","Complete tinted material","Alpha",0,1,["R","G","B"]],
 ["adaptiveClockTint","Complete tinted material","Inward distance (points)",-.5,4,["R","G","B"]],
 ["adaptiveClockTint","Complete tinted material","Interaction gain",0,1.8,["R","G","B"]],
 ["adaptiveClockTint","Complete tinted material","Backdrop variation",0,.25,["R","G","B"]]
];
const N=81,STRIDE=17;
// Same GPU functions and half-conversion path as the landing shader.
const graphWGSL=`
@group(0) @binding(31) var<storage,read> studioGraphInput:array<f32>;
@group(0) @binding(32) var<storage,read_write> studioGraphOutput:array<f32>;
fn studioGraphState(b:vec3<f32>,t:vec3<f32>,h:f32)->ClockTintState{
 let c=nativeHalf3(b+vec3<f32>(.25));let v=clockTintVibrant(c);
 let value=max(t.r,max(t.g,t.b));let tl=clamp(clockTintLum(t),0.0,1.0);let rho=studioDensity(value,tl);let y=clamp(clockTintLum(c),0.0,1.0);
 let bias=vec3<f32>(.25)+(t-vec3<f32>(tl))*.25;
 return ClockTintState(b,c,v,t,clockTintChroma(c,t,.5),clockTintRecolor(c,t,.85),clockTintChroma(b,t,.28)+bias,bias,h,y,rho,4.0*y*(1.0-y),tl,value,(value-min(t.r,min(t.g,t.b)))/max(value,.000001));
}
fn studioGraphHue(angle:f32)->vec3<f32>{
 let a=angle*0.017453292519943295;
 let p=vec3<f32>(cos(a),cos(a-2.09439510239),cos(a+2.09439510239));
 return (p-vec3<f32>(min(p.r,min(p.g,p.b))))/max(max(p.r,max(p.g,p.b))-min(p.r,min(p.g,p.b)),.00001);
}
fn studioGraphWeights(b:vec3<f32>,t:vec3<f32>,h:f32,size:f32,bg:vec3<f32>)->array<f32,17>{
 let a=studioGraphState(b,t,h);let pos=studioScale(size);let lo=min(u32(floor(pos)),3u);let q=smoothstep(0.0,1.0,pos-f32(lo));let hue=clockTintHue(t,a.value,a.sat);
 var w:array<f32,17>;clockTintAtScale(&w,lo,1.0-q,a,bg,hue);clockTintAtScale(&w,lo+1u,q,a,bg,hue);return w;
}
fn studioGraphComposite(b:vec3<f32>,t:vec3<f32>,distance:f32,size:f32,bg:vec3<f32>,gain:f32,alpha:f32)->vec3<f32>{
 let n=vec2<f32>(.70710678,-.70710678);let neutral=clamp(clockTextVibrancy(b,-distance,n,1.0,.75)+vec3<f32>(.075*gain),vec3<f32>(-.75),vec3<f32>(1.2));
 return adaptiveClockTint(b,neutral,-distance,n,1.0,.75,vec4<f32>(t,alpha),size,bg,gain);
}
@compute @workgroup_size(64) fn studioGraph(@builtin(global_invocation_id) id:vec3<u32>){
 let index=id.x;if(index>=${specs.length*N}u){return;}
 let mode=index/${N}u;let step=f32(index%${N}u)/f32(${N-1}u);
 let x=mix(studioGraphInput[mode*2u],studioGraphInput[mode*2u+1u],step);
 let off=${specs.length*2}u;
 let t=vec3<f32>(studioGraphInput[off],studioGraphInput[off+1u],studioGraphInput[off+2u]);
 let b=vec3<f32>(studioGraphInput[off+3u]);let spread=studioGraphInput[off+4u];let size=studioGraphInput[off+5u];let h=studioGraphInput[off+6u];let gain=studioGraphInput[off+7u];let alpha=studioGraphInput[off+8u];
 let n=vec2<f32>(.70710678,-.70710678);
 let s=studioGraphState(b,t,h);let bg=studioBackdropWeights(b.r,spread);
 let edge=studioEdgeScale(t,s.value,studioRetention(studioDarkness(s.value,s.tl),b.r,bg.z));
 let tintShape=select(t/max(s.value,.000001),vec3<f32>(1.0),s.value<.000001);let tv=tintShape*x;
 var v=vec3<f32>(0.0);var w:array<f32,17>;
 switch mode{
 case 0u:{v.x=studioDensity(x,clockTintLum(tv));}
 case 1u:{v.x=studioWhite(vec3<f32>(x));}
 case 2u:{v.x=studioDarkness(x,clockTintLum(tv));}
 case 3u:{v.x=studioRetention(studioDarkness(s.value,s.tl),x,bg.z);}
 case 4u:{v=studioEdgeScale(tv,x,studioRetention(studioDarkness(x,clockTintLum(tv)),b.r,bg.z));}
 case 5u:{v=studioBackdropWeights(x,spread);}
 case 6u:{v=vec3<f32>(studioProbe(u32(round(x))),0.0);}
 case 7u:{v.x=studioScale(x);}
 case 8u:{v=studioGain(x,s.rho,h,edge);}
 case 9u:{v.x=studioAlpha(x,studioWhite(t));}
 case 10u:{v.x=studioBlur(x);}
 case 11u:{v=studioExposure(vec3<f32>(x));}
 case 12u:{v.x=clockBlurDistribution(x);}
 case 13u:{v.x=clockHighlightLobe(x,.75,n,n);}
 case 14u:{v=clockTextVibrancy(b,-x,n,1.0,.75);}
 case 15u:{v=vec3<f32>(clockTintLum(vec3<f32>(x,0,0)),clockTintLum(vec3<f32>(0,x,0)),clockTintLum(vec3<f32>(0,0,x)));}
 case 16u:{v=clockTintGamut(t,x);}
 case 17u:{v=clockTintChroma(s.c,t,x);}
 case 18u:{v=clockTintRecolor(s.c,t,x);}
 case 19u:{v=clockTintVibrant(vec3<f32>(x));}
 case 20u:{v=clockTintAtten(s.c,x,.08);}
 case 21u:{v=clockTintDye(b,t,x,.08,1.0);}
 case 22u:{v=clockTintShapedLuma(s.c,x);}
 case 23u:{v=clockTintReserve(s.c,s.v,x,edge);}
 case 24u:{v=clockTintHue(studioGraphHue(x),1.0,1.0);}
 case 25u:{let a=studioGraphState(vec3<f32>(x),t,h);for(var i=0u;i<17u;i++){w[i]=clockTintLum(clockTintCandidate(CLOCK_TINT_IDS[i],a,edge));}}
 case 26u:{clockTintAdd(&w,u32(clamp(round(studioScale(size)),0.0,4.0)),u32(round(x)),1.0,bg,clockTintHue(t,s.value,s.sat),h);}
 case 27u:{let a=studioGraphState(b,tv,h);let pos=studioScale(size);let lo=min(u32(floor(pos)),3u);let q=smoothstep(0.0,1.0,pos-f32(lo));let hue=clockTintHue(tv,a.value,a.sat);clockTintAtScale(&w,lo,1.0-q,a,bg,hue);clockTintAtScale(&w,lo+1u,q,a,bg,hue);}
 case 28u:{v=studioGraphComposite(vec3<f32>(x),t,mix(2.0,0.0,h),size,studioBackdropWeights(x,spread),gain,alpha);}
 case 29u:{v=studioBackdropWeights(b.r,x);}
 case 30u:{v.x=studioRetention(studioDarkness(s.value,s.tl),b.r,x);}
 case 31u:{v.x=studioRetention(x,b.r,bg.z);}
 case 32u:{v.x=studioDensity(s.value,x);}
 case 33u:{v.x=studioDarkness(s.value,x);}
 case 34u:{let q=studioGraphHue(x)*s.value;v=studioEdgeScale(q,s.value,studioRetention(studioDarkness(s.value,clockTintLum(q)),b.r,bg.z));}
 case 35u:{v=studioGain(gain,x,h,edge);}
 case 36u:{v=studioGain(gain,s.rho,x,edge);}
 case 37u:{v.x=studioAlpha(alpha,x);}
 case 38u:{let a=x*.017453292519943295;let q=vec2<f32>(cos(a),sin(a));v=vec3<f32>(clockHighlightLobe(.21,.75,q,n),clockHighlightLobe(.21,.75,q,-n),0.0);}
 case 39u:{v.x=clockHighlightLobe(.21,x,n,n);}
 case 40u:{let q=mix(vec3<f32>(1.0),tintShape,x);v=clockTintHue(q,1.0,x);}
 case 41u:{let a=studioGraphState(b,t,x);for(var i=0u;i<17u;i++){w[i]=clockTintLum(clockTintCandidate(CLOCK_TINT_IDS[i],a,edge));}}
 case 42u:{let a=studioGraphState(b,tv,h);for(var i=0u;i<17u;i++){w[i]=clockTintLum(clockTintCandidate(CLOCK_TINT_IDS[i],a,edge));}}
 case 43u:{w=studioGraphWeights(b,t,h,x,bg);}
 case 44u:{w=studioGraphWeights(b,studioGraphHue(x)*s.value,h,size,bg);}
 case 45u:{w=studioGraphWeights(vec3<f32>(x),t,h,size,studioBackdropWeights(x,spread));}
 case 46u:{w=studioGraphWeights(b,t,h,size,studioBackdropWeights(b.r,x));}
 case 47u:{v=studioGraphComposite(b,t,mix(2.0,0.0,h),x,bg,gain,alpha);}
 case 48u:{v=studioGraphComposite(b,tv,mix(2.0,0.0,h),size,bg,gain,alpha);}
 case 49u:{v=studioGraphComposite(b,studioGraphHue(x)*s.value,mix(2.0,0.0,h),size,bg,gain,alpha);}
 case 50u:{v=studioGraphComposite(b,t,mix(2.0,0.0,h),size,bg,gain,x);}
 case 51u:{v=studioGraphComposite(b,t,x,size,bg,gain,alpha);}
 case 52u:{v=studioGraphComposite(b,t,mix(2.0,0.0,h),size,bg,x,alpha);}
 case 53u:{v=studioGraphComposite(b,t,mix(2.0,0.0,h),size,studioBackdropWeights(b.r,x),gain,alpha);}
 default:{}
 }
 let out=index*17u;
 if((mode>=25u&&mode<=27u)||(mode>=41u&&mode<=46u)){for(var i=0u;i<17u;i++){studioGraphOutput[out+i]=w[i];}}
 else{for(var i=0u;i<3u;i++){studioGraphOutput[out+i]=v[i];}}
}
`;
function plot(canvas,spec,values){
 const ctx=canvas.getContext("2d"),W=canvas.width=720,H=canvas.height=246, left=70,right=14,top=18,bottom=42, w=W-left-right,h=H-top-bottom,lines=spec[5];
 const finite=values.flat().filter(Number.isFinite),lo=Math.min(0,...finite),hi=Math.max(1,...finite),span=Math.max(hi-lo,1e-8);
 ctx.clearRect(0,0,W,H);ctx.font="20px system-ui";ctx.fillStyle="#aaa";ctx.strokeStyle="#383838";ctx.lineWidth=1;
 for(let i=0;i<=4;i++){const y=top+h*i/4;ctx.beginPath();ctx.moveTo(left,y);ctx.lineTo(W-right,y);ctx.stroke();ctx.fillText((hi-span*i/4).toFixed(2),0,y+6);}
 for(let i=0;i<=4;i++){const x=left+w*i/4;ctx.beginPath();ctx.moveTo(x,top);ctx.lineTo(x,top+h);ctx.stroke();const label=(spec[3]+(spec[4]-spec[3])*i/4).toFixed(spec[4]>8?0:2);ctx.textAlign=i===0?"left":i===4?"right":"center";ctx.fillText(label,x,H-10);}
 ctx.textAlign="left";lines.forEach((_,k)=>{ctx.strokeStyle=COLORS[k];ctx.lineWidth=2.5;ctx.beginPath();let started=false;values.forEach((row,i)=>{const q=row[k];if(!Number.isFinite(q)){started=false;return;}const px=left+w*i/(values.length-1),py=top+h*(hi-q)/span;if(started)ctx.lineTo(px,py);else{ctx.moveTo(px,py);started=true;}});ctx.stroke();});
}
async function mount(){
 const sidebar=document.getElementById("studio-preview-sidebar"),tint=document.getElementById("studio-clock-tint");if(!sidebar||!tint)return;
 const target=tint.querySelector("[data-clock-target]"), owners={action:document.querySelector("[data-studio-projects-clock]"),brand:document.getElementById("dashboard-title")};
 let settings={};try{settings=JSON.parse(localStorage.getItem(UI_KEY)||"{}")||{};}catch{}
 let edits=readMosaicEdits(),base=null,device=null,revision=0,active=false;
 const pipelines=new Map();
 const originalText=Object.fromEntries(Object.entries(owners).map(([k,v])=>[k,v.textContent]));
 const panel=el("section",{id:"studio-mosaic-lab"}),heading=el("h2",{textContent:"Mosaic rendering lab"}),status=el("p",{role:"status",textContent:"Loading shader controls…"});
 const fullReset=el("button",{type:"button",textContent:"Full reset",className:"mosaic-reset-all"}),close=el("button",{type:"button",textContent:"Close sidebar"});
 close.onclick=()=>document.getElementById("studio-preview-toggle").click();
 fullReset.onclick=()=>{for(const key of [SHADER_KEY,UI_KEY,TINT_KEY,"dofinances.studio.clock-tint.v1"])localStorage.removeItem(key);location.reload();};
 panel.append(heading,el("div",{className:"mosaic-actions"},fullReset,close),status);sidebar.append(panel);
 function persist(){localStorage.setItem(UI_KEY,JSON.stringify(settings));}
 const fields=[];
 function setting(label,key,type,options){
  const input=type==="select"?el("select"):el("input",{type:type==="number"?"text":type});
  if(type==="number"){input.inputMode="decimal";input.placeholder="Default";}if(type==="select")for(const v of options)input.add(el("option",{value:v,textContent:v}));
  const reset=el("button",{type:"button",textContent:"Reset"});
  const row=el("div",{className:"mosaic-field"},el("label",{},label,input),reset);panel.append(row);
  fields.push({key,input,type});
  function commit(){let state=settings[target.value]??(settings[target.value]={});if(type==="number"){const n=Number(input.value);if(!input.value.trim()||!Number.isFinite(n)||(key==="size"||key.endsWith("Scale"))&&n<=0){input.setCustomValidity("Enter a finite positive number");input.reportValidity();return;}state[key]=n;}else state[key]=type==="checkbox"?input.checked:input.value;input.setCustomValidity("");persist();apply(target.value);}
  input.addEventListener(type==="text"?"input":"change",commit);
  reset.onclick=()=>{delete (settings[target.value]??{})[key];persist();apply(target.value);paintFields();};
 }
 panel.append(el("h3",{textContent:"Typography and interaction"}));
 setting("Text","text","text");
 setting("Scale / logical font size (px)","size","number");
 setting("Font family","font","select",FONTS);
 setting("Font weight","weight","select",["Default",...Array.from({length:10},(_,i)=>String(i===9?950:(i+1)*100))]);
 setting("Embolden glyph contour","bold","checkbox");
 setting("Enable hover effect","hover","checkbox");
 setting("Hover scale multiplier","hoverScale","number");
 setting("Hover optical gain (0–1.8)","hoverGain","number");
 setting("Enable press effect","press","checkbox");
 setting("Press scale multiplier","pressScale","number");
 setting("Press optical gain (0–1.8)","pressGain","number");
 const defaults={hover:true,press:true,hoverScale:1.04,pressScale:.97,hoverGain:1.4,pressGain:1.8};
 function paintFields(){const x=settings[target.value]||{};for(const {key,input,type} of fields){const v=x[key]??(key==="text"?originalText[target.value]:defaults[key]??(type==="select"?"Default":type==="checkbox"?false:""));if(type==="checkbox")input.checked=v;else input.value=String(v);input.setCustomValidity("");}}
 function apply(name){
  const owner=owners[name],x=settings[name]||{};if(!owner)return;
  if(owner.textContent!==(x.text??originalText[name]))owner.textContent=x.text??originalText[name];
  for(const [prop,val] of [["font-size",x.size===undefined?null:x.size+"px"],["font-family",x.font&&x.font!=="Default"?x.font:null],["font-weight",x.weight&&x.weight!=="Default"?x.weight:null],["--studio-embolden",x.bold?"1":null]]){if(val===null)owner.style.removeProperty(prop);else owner.style.setProperty(prop,val,"important");}
  for(const key of ["hover","press"])owner.toggleAttribute("data-mosaic-no-"+key,x[key]===false);
  const custom=["hover","press","hoverScale","pressScale","hoverGain","pressGain"].some(k=>Object.hasOwn(x,k));
  owner.toggleAttribute("data-mosaic-interaction",custom);
  const rest=name==="action"?1.039:1,restGain=name==="action"?1:0;
  for(const [k,v] of Object.entries({rest,restGain,hoverScale:rest*(x.hover===false?1:x.hoverScale??1.04),pressScale:rest*(x.press===false?1:x.pressScale??.97),bothScale:rest*(x.hover===false?1:x.hoverScale??1.04)*(x.press===false?1:x.pressScale??.97),hoverGain:x.hover===false?restGain:Math.max(0,Math.min(1.8,x.hoverGain??1.4)),pressGain:x.press===false?restGain:Math.max(0,Math.min(1.8,x.pressGain??1.8))}))owner.style.setProperty("--mosaic-"+k,v);
  window.dispatchEvent(new Event("dofinances:studio-mosaic-change"));
 }
 target.addEventListener("change",()=>{paintFields();refresh();});
 for(const name of Object.keys(owners))apply(name);paintFields();
 panel.append(el("h3",{textContent:"Optical background"}),el("p",{textContent:"Optional changes are applied to the glass's sampled backdrop, not to the rest of the landing page."}));
 function optical(name,label,def,min,max,body){
  const input=el("input",{type:"number",value:String(settings[name]??def),min:String(min),max:String(max),step:".1"});
  const enabled=el("input",{type:"checkbox",checked:!!settings[name+"Enabled"]}),reset=el("button",{type:"button",textContent:"Reset"});
  const applyButton=el("button",{type:"button",textContent:"Apply"});
  panel.append(el("div",{className:"mosaic-field"},el("label",{},label,enabled,input),reset,applyButton));
  const fn=name==="blur"?"studioBlur":"studioExposure";
  applyButton.onclick=()=>{const v=Number(input.value);if(!Number.isFinite(v)||v<min||v>max){input.reportValidity();return;}const next={...edits};if(enabled.checked)next[fn]=body(v);else delete next[fn];validateAndSave(next,()=>{settings[name]=v;settings[name+"Enabled"]=enabled.checked;persist();});};
  reset.onclick=()=>{const next={...edits};delete next[fn];validateAndSave(next,()=>{delete settings[name];delete settings[name+"Enabled"];persist();});};
 }
 optical("blur","Override mip LOD offset",0,-8,8,v=>"return max(0.0,lod+("+v.toFixed(4)+"));");
 optical("exposure","Darken / lighten (RGB factor)",1,0,4,v=>"return c*"+v.toFixed(4)+";");
 panel.append(el("h3",{textContent:"Graph context"}),el("p",{textContent:"The curves are GPU-evaluated slices, with other operands fixed. Tint comes from the selected text's tint controls."}));
 const context={};
 for(const [key,label,value,min,max,step] of [["base","Base luminance",.45,0,1,.01],["spread","Backdrop variation",.08,0,.5,.005],["size","Calibration size",53,1,200,1],["highlight","Highlight mask",.7,0,1,.01],["gain","Interaction gain",1,0,1.8,.01]]){
  const input=el("input",{type:"number",value:String(value),min:String(min),max:String(max),step:String(step)});context[key]=input;input.onchange=refresh;panel.append(el("label",{className:"mosaic-context"},label,input));
 }
 const graphs=el("div",{className:"mosaic-graphs"});panel.append(el("h3",{textContent:"Rendering relationships"}),el("p",{textContent:"Expand a function to see its editable WGSL body and a graph of its actual output. Apply recompiles and reloads the local preview; reset restores only that function."}),graphs);
 base=await fetch("/assets/home-dashboard/studio-mosaic-glass.wgsl",{cache:"no-cache"}).then(r=>{if(!r.ok)throw Error("Shader source unavailable");return r.text();});
 const entries=[];
 for(const name of EDITABLE_NAMES){
  const indices=specs.map((s,i)=>s[0]===name?i:-1).filter(i=>i>=0);if(!indices.length)continue;
  const spec=specs[indices[0]],detail=el("details"),canvas=el("canvas",{ariaLabel:spec[1]+" graph"}),textarea=el("textarea",{value:edits[name]??functionBody(base,name),spellcheck:false,rows:Math.min(14,Math.max(3,(edits[name]??functionBody(base,name)).split("\n").length+1))});
  const apply=el("button",{type:"button",textContent:"Apply function"}),reset=el("button",{type:"button",textContent:"Reset"}),legend=el("div",{className:"mosaic-legend"}),feedback=el("output",{className:"mosaic-feedback"});
  const axis=el("select",{className:"mosaic-axis"});axis.setAttribute("aria-label","Independent graph variable");
  for(const i of indices)axis.add(el("option",{value:String(i),textContent:specs[i][2]}));
  const entry={index:indices[0],canvas,detail};
  function paintLegend(){legend.replaceChildren(...specs[entry.index][5].map((l,i)=>{const chip=el("span",{textContent:l});chip.style.color=COLORS[i];return chip;}));}
  axis.onchange=()=>{entry.index=Number(axis.value);paintLegend();refresh();};paintLegend();
  detail.append(el("summary",{textContent:spec[1]}),axis,canvas,legend,el("code",{textContent:name}),textarea,el("div",{className:"mosaic-actions"},apply,reset),feedback);
  graphs.append(detail);entries.push(entry);detail.ontoggle=()=>{if(detail.open)refresh();};
  const clearPreset=()=>{const key=name==="studioBlur"?"blur":name==="studioExposure"?"exposure":null;if(key){delete settings[key];delete settings[key+"Enabled"];persist();}};
  apply.onclick=()=>validateAndSave({...edits,[name]:textarea.value},clearPreset,feedback);
  reset.onclick=()=>{const next={...edits};delete next[name];validateAndSave(next,clearPreset,feedback);};
 }
 // Keep the current tint panel and graph context in sync without polling.
 tint.addEventListener("input",()=>queueMicrotask(refresh));tint.addEventListener("change",()=>queueMicrotask(refresh));tint.addEventListener("click",()=>queueMicrotask(refresh));
 let f16=false,initializing=false;
 const shaderText=next=>(f16?"enable f16;\n":"")+applyMosaicEdits(base,next).replaceAll("__ORACLE_HALF_BODY__",f16?"return vec3<f32>(vec3<f16>(v));":"return v;");
 async function checkedModule(code,label){
  const module=device.createShaderModule({code,label});
  const info=await module.getCompilationInfo(),errors=info.messages.filter(m=>m.type==="error");
  if(errors.length)throw Error(errors.map(m=>m.lineNum+": "+m.message).join("\n"));
  return module;
 }
 // Specialize each slice before compilation: one graph's dependency
 // closure, not a 54-way shader with every recipe branch replicated.
 function graphSlice(i){
  const start=graphWGSL.indexOf(" switch mode{"),end=graphWGSL.indexOf(" let out=index*17u;",start);
  const line=graphWGSL.slice(start,end).split("\n").find(l=>l.startsWith(" case "+i+"u:"));
  if(!line)throw Error("Missing graph slice "+i);
  return (graphWGSL.slice(0,start)+line.slice(line.indexOf("{")+1,-1)+"\n"+graphWGSL.slice(end))
   .replace("let index=id.x;", "if(id.x>="+N+"u){return;}let index=id.x+"+(i*N)+"u;")
   .replace("let out=index*17u;","let out=(index%"+N+"u)*17u;")
   .replace("if((mode>=25u&&mode<=27u)||(mode>=41u&&mode<=46u))", (i>=25&&i<=27||i>=41&&i<=46)?"if(true)":"if(false)");
 }
 async function compileGraph(i,next=edits){
  const module=await checkedModule(shaderText(next)+graphSlice(i),"Mosaic graph "+specs[i][0]+" / "+specs[i][2]);
  return device.createComputePipelineAsync({layout:"auto",compute:{module,entryPoint:"studioGraph"}});
 }
 function graphPipeline(i){
  if(!pipelines.has(i)){
   const pending=compileGraph(i).catch(e=>{pipelines.delete(i);throw e;});
   pipelines.set(i,pending);
  }
  return pipelines.get(i);
 }
 async function validateRender(next){
  const module=await checkedModule(shaderText(next),"Studio Mosaic editable render shader");
  await device.createRenderPipelineAsync({layout:"auto",vertex:{module,entryPoint:"vsGlass"},fragment:{module,entryPoint:"fsGlass",targets:[{format:"rgba16float"}]},primitive:{topology:"triangle-list"}});
 }
 async function validateAndSave(next,after=()=>{},feedback=status){
  if(active)return;if(!device){status.textContent="WebGPU is required to validate edits.";return;}active=true;feedback.textContent=status.textContent="Validating edited shader…";
  try{await validateRender(next);await compileGraph(3,next);localStorage.setItem(SHADER_KEY,JSON.stringify(next));after();location.reload();}catch(e){feedback.textContent=status.textContent="Shader rejected: "+e.message;active=false;}
 }
 async function refresh(){
  if(!device||sidebar.dataset.open!=="true"||!entries.some(e=>e.detail.open))return;
  const rev=++revision;
  const tintHex=tint.querySelector("[data-clock-color]").value, rgb=[1,3,5].map(i=>parseInt(tintHex.slice(i,i+2),16)/255);
  const v=k=>Number(context[k].value);
  const input=new Float32Array([...specs.flatMap(s=>[s[3],s[4]]),...rgb,v("base"),v("spread"),v("size"),v("highlight"),v("gain"),Number(tint.querySelector("[data-clock-alpha]").value)]);
  const bytes=N*STRIDE*4;
  for(const entry of entries.filter(e=>e.detail.open)){
   const i=entry.index,buffers=[];
   try{
    const pipeline=await graphPipeline(i);if(rev!==revision)return;
    const make=(size,usage)=>{const b=device.createBuffer({size,usage});buffers.push(b);return b;};
    const a=make(input.byteLength,GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST),b=make(bytes,GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_SRC),r=make(bytes,GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ);
    device.queue.writeBuffer(a,0,input);const bind=device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:[{binding:31,resource:{buffer:a}},{binding:32,resource:{buffer:b}}]});
    const cmd=device.createCommandEncoder(),pass=cmd.beginComputePass();pass.setPipeline(pipeline);pass.setBindGroup(0,bind);
    // Dispatch only the selected graph's 81 samples.
    pass.dispatchWorkgroups(Math.ceil(N/64));pass.end();cmd.copyBufferToBuffer(b,0,r,0,bytes);device.queue.submit([cmd.finish()]);await r.mapAsync(GPUMapMode.READ);
    if(rev!==revision)return;const result=new Float32Array(r.getMappedRange()),spec=specs[i];
    plot(entry.canvas,spec,Array.from({length:N},(_,j)=>Array.from(result.subarray(j*STRIDE,j*STRIDE+spec[5].length))));
   }catch(e){status.textContent="Graph error: "+e.message;}finally{buffers.forEach(b=>b.destroy());}
  }
 }
 async function initialize(){
  if(sidebar.dataset.open!=="true")return;if(device){refresh();return;}if(initializing)return;initializing=true;
  try{
   const adapter=await navigator.gpu?.requestAdapter({powerPreference:"high-performance"});
   if(!adapter){status.textContent="WebGPU unavailable. Typography controls remain available; shader edits require WebGPU.";return;}
   f16=adapter.features.has("shader-f16");device=await adapter.requestDevice({requiredFeatures:f16?["shader-f16"]:[]});
   device.lost.then(info=>{status.textContent="Graph GPU device lost: "+info.message;panel.dataset.ready="false";device=null;pipelines.clear();initializing=false;});
   await graphPipeline(3);status.textContent="Ready | Studio-only material";panel.dataset.ready="true";entries[3].detail.open=true;refresh();
  }catch(e){status.textContent="Shader graph initialization failed: "+e.message;}
 }
 status.textContent="Open sidebar to initialize the GPU graphs.";
 new MutationObserver(initialize).observe(sidebar,{attributes:true,attributeFilter:["data-open"]});initialize();
}

if(document.body.dataset.studioPreview===PAGE)mount().catch(console.error);
