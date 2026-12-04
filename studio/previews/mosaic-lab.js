import {STATE_KEY,STATES,readStates,stateDefaults,resolvedState,timing,liveMosaicShader,shaderSignature} from "./mosaic-states.js";
import {mosaicOwners,mountMosaicInteraction,refreshMosaicStates,previewMosaicState} from "./mosaic-interaction.js";
import {mountCanvasStudy} from "./mosaic-canvas-study.js";
import {SHADER_KEY,EDITABLE_NAMES,functionBody,applyMosaicEdits,readMosaicEdits,MATERIAL_KEY,MATERIAL_DEFAULTS,materialCurve,readMosaicMaterial,applyMosaicMaterial} from "./mosaic-shader-tools.js";
const UI_KEY="dofinances.studio.mosaic.ui.v1", TINT_KEY="dofinances.studio.clock-tint.v2";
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
 const drawerRoot=document.getElementById("studio-mosaic-drawer"),tint=document.getElementById("studio-clock-tint"),toggle=document.getElementById("studio-mosaic-toggle");if(!drawerRoot||!tint||!toggle)return;
 const target=tint.querySelector("[data-clock-target]"), owners=mosaicOwners();
 mountMosaicInteraction();
 let config=readStates(),legacy=stateDefaults(),selectedState="rest",previewing=false;
 const selected=()=>resolvedState(config,target.value,selectedState,legacy);
 const layer=()=>((config[target.value]??={})[selectedState]??={});
 const save=()=>{localStorage.setItem(STATE_KEY,JSON.stringify(config));refreshMosaicStates();if(previewing)showPreview();};
 let edits=selected().edits,base=null,device=null,revision=0,active=false;
 const pipelines=new Map();
 const originalText=Object.fromEntries(Object.entries(owners).map(([k,v])=>[k,v.textContent]));
 const panel=el("section",{id:"studio-mosaic-lab"}),heading=el("h2",{textContent:"Mosaic"}),status=el("p",{role:"status",textContent:"Loading controls…"});
 const popped=new URLSearchParams(location.search).has("mosaic-popout"),layoutKey="dofinances.studio.mosaic.drawers.v2";
 let drawerState={typography:true,edge:true},material=selected().material;
 try{drawerState=JSON.parse(sessionStorage.getItem(layoutKey)||"null")??drawerState;}catch{}
 if(popped)document.body.dataset.mosaicPopout="true";
 const openKey="dofinances.studio.canvas.drawer.v1";
 function setDrawerOpen(open){
  if(popped)open=true;
  if(!open&&drawerRoot.contains(document.activeElement))toggle.focus({preventScroll:true});
  drawerRoot.dataset.open=String(open);drawerRoot.inert=!open;
  toggle.setAttribute("aria-expanded",String(open));
  toggle.querySelector("span").textContent=open?"Hide Mosaic controls":"Mosaic controls";
  if(!popped)try{sessionStorage.setItem(openKey,String(open));}catch{}
 }
 let initiallyOpen=true;try{initiallyOpen=sessionStorage.getItem(openKey)!=="false";}catch{}
 setDrawerOpen(initiallyOpen);
 toggle.onclick=()=>setDrawerOpen(drawerRoot.dataset.open!=="true");
 drawerRoot.addEventListener("keydown",event=>{if(event.key==="Escape"&&!popped){event.preventDefault();setDrawerOpen(false);}});
 const fullReset=el("button",{type:"button",textContent:"Full reset",className:"mosaic-reset-all"}),close=el("button",{type:"button",textContent:popped?"Close window":"Close"}),pop=el("button",{type:"button",textContent:"Pop out",title:"Open controls in a separate window"});
 close.onclick=()=>{if(popped){window.close();return;}setDrawerOpen(false);};
 pop.onclick=()=>{const url=new URL("/canvas",location.origin);url.searchParams.set("mosaic-popout","1");url.searchParams.set("mosaic-target",target.value);url.searchParams.set("mosaic-state",selectedState);const win=window.open(url,"dofinances-mosaic-controls","popup,width=510,height=860,resizable=yes,scrollbars=yes");if(win){win.focus();if(drawerRoot.dataset.open==="true")setDrawerOpen(false);}else status.textContent="Allow pop-ups to open the control window.";};
 fullReset.onclick=()=>{for(const key of [STATE_KEY,SHADER_KEY,UI_KEY,MATERIAL_KEY,TINT_KEY,"dofinances.studio.clock-tint.v1"])localStorage.removeItem(key);reload();};
 const sectionJump=el("select",{className:"mosaic-section-jump",ariaLabel:"Jump to material section"});sectionJump.append(el("option",{value:"",textContent:"Jump to section"}));
 const toolbar=el("header",{className:"mosaic-toolbar"},el("div",{className:"mosaic-heading"},heading,el("span",{textContent:"Material controls"})),el("div",{className:"mosaic-actions"},sectionJump,fullReset,...(popped?[]:[pop]),close));
 const targetLabel=target.closest("label");
 const savedTarget=new URLSearchParams(location.search).get("mosaic-target")||sessionStorage.getItem(layoutKey+".target");if(savedTarget&&owners[savedTarget]){target.value=savedTarget;target.dispatchEvent(new Event("change"));}
 target.addEventListener("change",()=>{sessionStorage.setItem(layoutKey+".target",target.value);if(popped){const u=new URL(location.href);u.searchParams.set("mosaic-target",target.value);history.replaceState(null,"",u);}});targetLabel.classList.add("mosaic-target");
 const channel=typeof BroadcastChannel==="function"?new BroadcastChannel("dofinances-studio-mosaic-preview"):null;
 const showPreview=()=>{previewMosaicState(target.value,selectedState);channel?.postMessage({target:target.value,state:selectedState});};
 const stopPreview=()=>{refreshMosaicStates();channel?.postMessage({stop:true});};
 if(channel)channel.onmessage=e=>{if(e.data?.stop)refreshMosaicStates();else if(owners[e.data?.target]&&STATES.includes(e.data.state))previewMosaicState(e.data.target,e.data.state);};
 window.addEventListener("pagehide",()=>{if(previewing)channel?.postMessage({stop:true});channel?.close();});
 const stateTabs=el("div",{className:"mosaic-state-tabs",role:"group",ariaLabel:"Interaction state"});
 const stateButtons=STATES.map(k=>{const b=el("button",{type:"button",textContent:k[0].toUpperCase()+k.slice(1)});b.dataset.state=k;b.onclick=()=>switchState(k);stateTabs.append(b);return b;});
 const preview=el("button",{type:"button",textContent:"Preview state",className:"mosaic-preview-state"});
 preview.onclick=()=>{previewing=!previewing;preview.textContent=previewing?"Stop preview":"Preview state";if(previewing)showPreview();else stopPreview();};
 const resetState=el("button",{type:"button",textContent:"Reset state"});
 resetState.onclick=()=>{const before=shaderSignature(config);delete (config[target.value]||{})[selectedState];if(config[target.value]?.timings)delete config[target.value].timings[selectedState];save();if(before!==shaderSignature(config))reload();else syncEditor();};
 const stateHelp=el("small",{className:"mosaic-scope"});
 const stateTools=el("div",{className:"mosaic-state-tools"},preview,resetState);
 panel.append(toolbar,el("div",{className:"mosaic-editor-context"},targetLabel,stateTabs,stateTools),stateHelp,status);drawerRoot.append(panel);
 function switchState(k){selectedState=k;sessionStorage.setItem(layoutKey+".state",k);if(popped){const u=new URL(location.href);u.searchParams.set("mosaic-state",k);history.replaceState(null,"",u);}syncEditor();if(previewing)showPreview();}
 function resetLegacy(keys){if(selectedState!=="rest")return;const old=legacy.legacy[target.value];if(old){for(const k of keys)delete old[k];localStorage.setItem(UI_KEY,JSON.stringify(legacy.legacy));}}
 function clearFields(keys){const state=layer().fields??={};for(const k of keys)delete state[k];resetLegacy(keys);save();paintFields();}
 let host=panel;
 const sections={};
 sectionJump.onchange=()=>{const section=sections[sectionJump.value];if(!section)return;section.setOpen(true);section.root.scrollIntoView({block:"start",behavior:"instant"});sectionJump.value="";};
 function drawer(key,title,subtitle,reset){
  const body=el("div",{className:"mosaic-drawer-body"}),clip=el("div",{className:"mosaic-drawer-clip"},body),track=el("div",{className:"mosaic-drawer-track"},clip);
  const toggle=el("button",{type:"button",className:"mosaic-drawer-toggle"},el("span",{className:"mosaic-drawer-index",textContent:String(Object.keys(sections).length+1).padStart(2,"0")}),el("span",{className:"mosaic-drawer-label"},el("strong",{textContent:title}),el("small",{textContent:subtitle})),el("span",{className:"mosaic-chevron",ariaHidden:"true",innerHTML:'<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="m4 6 4 4 4-4"/></svg>'}));
  const resetButton=el("button",{type:"button",className:"mosaic-section-reset",textContent:"Reset",ariaLabel:"Reset "+title});
  const root=el("section",{className:"mosaic-drawer"},el("div",{className:"mosaic-drawer-head"},toggle,resetButton),track);root.dataset.section=key;track.id="mosaic-drawer-"+key;toggle.setAttribute("aria-controls",track.id);
  const setOpen=open=>{root.classList.toggle("is-open",open);toggle.setAttribute("aria-expanded",String(open));clip.inert=!open;drawerState[key]=open;sessionStorage.setItem(layoutKey,JSON.stringify(drawerState));if(open&&key==="advanced"&&panel.dataset.mounted==="true")queueMicrotask(()=>{initialize();refresh();});};
  toggle.onclick=()=>setOpen(!root.classList.contains("is-open"));resetButton.onclick=reset;panel.append(root);sections[key]={root,body,setOpen};sectionJump.append(el("option",{value:key,textContent:title}));setOpen(!!drawerState[key]);host=body;return body;
 }
 const saveMaterial=next=>{
  layer().material={...next};material=selected().material;save();paintMaterial();pipelines.clear();refresh();
  status.textContent="Applied | live material";
 };
 function resetMaterial(keys){const current=layer().material??={};for(const key of keys)delete current[key];material=selected().material;save();paintMaterial();pipelines.clear();refresh();}
 function reload(){sessionStorage.setItem(layoutKey+".scroll",String(drawerRoot.scrollTop));location.reload();}
 const materialPainters=[];
 function paintMaterial(){for(const paint of materialPainters)paint();}
 function parameter(label,key,min,max,step,description){
  const value=()=>material[key]??MATERIAL_DEFAULTS[key];
  const range=el("input",{type:"range",min:String(min),max:String(max),step:String(step),value:String(value()),ariaLabel:label});
  const input=el("input",{type:"number",min:String(min),max:String(max),step:String(step),value:String(value()),ariaLabel:label+" value"});
  const reset=el("button",{type:"button",textContent:"Reset"});
  const commit=n=>{if(!Number.isFinite(n))return;material={...material,[key]:Math.max(min,Math.min(max,n))};paintMaterial();saveMaterial({...layer().material,[key]:material[key]});};
  range.oninput=()=>{input.value=range.value;material={...material,[key]:Number(range.value)};for(const paint of curvePainters)paint();};
  range.onchange=()=>commit(Number(range.value));input.onchange=()=>commit(Number(input.value));reset.onclick=()=>resetMaterial([key]);
  const paint=()=>{range.value=input.value=String(value());};materialPainters.push(paint);
  host.append(el("div",{className:"mosaic-param"},el("div",{className:"mosaic-param-head"},el("label",{textContent:label},input),reset),range,el("small",{textContent:description})));
 }
 const curvePainters=[];
 function curveControl(key,title,xlabel,description){
  const canvas=el("canvas",{className:"mosaic-drag-curve",ariaLabel:title+" curve; use the five numeric controls below for keyboard editing"});
  const inputs=[],out=el("output",{className:"mosaic-curve-value"}),reset=el("button",{type:"button",textContent:"Reset"});
  const controls=el("div",{className:"mosaic-knot-inputs"});
  const W=720,H=240,L=52,R=20,T=20,B=40,gw=W-L-R,gh=H-T-B;
  const points=()=>materialCurve(material,key);
  function paint(){
   const a=points();canvas.width=W;canvas.height=H;const c=canvas.getContext("2d");c.font="19px system-ui";c.fillStyle="#8f939b";c.strokeStyle="#35383e";c.lineWidth=1;
   for(let j=0;j<5;j++){const x=L+gw*j/4,y=T+gh*j/4;c.beginPath();c.moveTo(x,T);c.lineTo(x,T+gh);c.moveTo(L,y);c.lineTo(L+gw,y);c.stroke();c.fillText(String(2-j*.5),0,y+6);}
   c.textAlign="center";c.fillText(xlabel,L+gw/2,H-7);
   c.strokeStyle="#62666d";c.setLineDash([7,6]);c.beginPath();c.moveTo(L,T+gh/2);c.lineTo(L+gw,T+gh/2);c.stroke();c.setLineDash([]);
   c.strokeStyle="#a8c6ff";c.lineWidth=4;c.beginPath();a.forEach((v,i)=>{const x=L+gw*i/4,y=T+gh*(1-v/2);i?c.lineTo(x,y):c.moveTo(x,y);});c.stroke();
   a.forEach((v,i)=>{const x=L+gw*i/4,y=T+gh*(1-v/2);c.beginPath();c.arc(x,y,8,0,Math.PI*2);c.fillStyle="#d7e5ff";c.fill();c.strokeStyle="#15233d";c.lineWidth=2;c.stroke();if(document.activeElement!==inputs[i])inputs[i].value=v.toFixed(2);});
  }
  function change(i,v){const a=points();a[i]=Math.round(Math.max(0,Math.min(2,v))*100)/100;material={...material,[key]:a};out.textContent="Point "+(i+1)+": "+a[i].toFixed(2)+"×";paint();}
  let drag=null;
  function position(e){const r=canvas.getBoundingClientRect();return [(e.clientX-r.left)*W/r.width,(e.clientY-r.top)*H/r.height];}
  canvas.onpointerdown=e=>{if(e.button!==0)return;e.preventDefault();const [x,y]=position(e);drag={id:e.pointerId,index:Math.max(0,Math.min(4,Math.round((x-L)/gw*4)))};canvas.setPointerCapture(e.pointerId);change(drag.index,2*(1-(y-T)/gh));};
  canvas.onpointermove=e=>{if(drag?.id===e.pointerId)change(drag.index,2*(1-(position(e)[1]-T)/gh));};
  canvas.onpointerup=e=>{if(drag?.id!==e.pointerId)return;drag=null;saveMaterial({...layer().material,[key]:material[key]});};
  canvas.onpointercancel=()=>{drag=null;material=selected().material;paintMaterial();};
  for(let i=0;i<5;i++){const input=el("input",{type:"number",min:"0",max:"2",step:".01",ariaLabel:title+" point "+(i+1)});inputs.push(input);input.onchange=()=>{if(!Number.isFinite(Number(input.value)))return;change(i,Number(input.value));saveMaterial({...layer().material,[key]:material[key]});};controls.append(el("label",{},String(i*25)+"%",input));}
  reset.onclick=()=>resetMaterial([key]);curvePainters.push(paint);materialPainters.push(paint);host.append(el("div",{className:"mosaic-curve-card"},el("div",{className:"mosaic-param-head"},el("strong",{textContent:title}),reset),el("small",{textContent:description}),canvas,controls,out));paint();
 }
 const fields=[];
 function setting(label,key,type,options){
  const input=type==="select"?el("select"):el("input",{type:type==="number"?"text":type});
  if(type==="number"){input.inputMode="decimal";input.placeholder="Default";}if(type==="select")for(const v of options)input.add(el("option",{value:v,textContent:v}));
  const reset=el("button",{type:"button",textContent:"Reset"});
  const row=el("div",{className:"mosaic-field"},el("label",{},label,input),reset);host.append(row);
  fields.push({key,input,type});
  function commit(){const state=layer().fields??={};if(type==="number"){const n=Number(input.value);if(!input.value.trim()||!Number.isFinite(n)||(key==="size"||key==="scale")&&n<=0){input.setCustomValidity("Enter a finite "+(key==="gain"?"":"positive ")+"number");input.reportValidity();return;}state[key]=key==="gain"?Math.max(0,Math.min(1.8,n)):n;}else state[key]=type==="checkbox"?input.checked:input.value;input.setCustomValidity("");save();}
  input.addEventListener(type==="text"?"input":"change",commit);
  reset.onclick=()=>{delete (layer().fields??={})[key];resetLegacy([key]);save();paintFields();};
 }
 drawer("typography","Typography","Text, size, font and weight",()=>clearFields(["text","size","font","weight","bold","scale"]));
 setting("Text","text","text");
 setting("Scale / logical font size (px)","size","number");
 setting("Scale multiplier","scale","number");
 setting("Font family","font","select",FONTS);
 setting("Font weight","weight","select",["Default",...Array.from({length:10},(_,i)=>String(i===9?950:(i+1)*100))]);
 setting("Embolden glyph contour","bold","checkbox");
 drawer("tint","Tint","Color, opacity and pigment",()=>{tint.querySelector("[data-clock-reset]").click();resetMaterial(["tintStrength","colorPreservation"]);});
 host.append(tint);tint.querySelector("h2").remove();
 const color=tint.querySelector("[data-clock-color]"),hex=tint.querySelector("[data-clock-hex]"),alpha=tint.querySelector("[data-clock-alpha]"),tintReset=tint.querySelector("[data-clock-reset]");
 function paintTint(){const t=selected().tint;color.value=t.hex;alpha.value=t.alpha;hex.value=t.hex+Math.round(t.alpha*255).toString(16).padStart(2,"0");tint.querySelector("[data-clock-alpha-output]").value=(t.alpha*100).toFixed(1)+"%";tintReset.disabled=!t.enabled;}
 function commitTint(patch){Object.assign(layer().tint??={},patch);save();paintTint();}
 color.oninput=()=>commitTint({hex:color.value,enabled:true});alpha.oninput=()=>commitTint({alpha:Number(alpha.value),enabled:true});
 hex.onchange=()=>{const v=hex.value.trim();if(/^#[a-f0-9]{6}([a-f0-9]{2})?$/i.test(v))commitTint({hex:v.slice(0,7),alpha:v.length===9?parseInt(v.slice(7),16)/255:1,enabled:true});else{const m=/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+))?\s*\)$/i.exec(v);if(m&&m.slice(1,4).every(x=>+x<=255)&&+(m[4]??1)<=1)commitTint({hex:"#"+m.slice(1,4).map(x=>(+x).toString(16).padStart(2,"0")).join(""),alpha:+(m[4]??1),enabled:true});else paintTint();}};
 tintReset.onclick=()=>commitTint({enabled:false,hex:"#ffffff",alpha:1});
 parameter("Tint strength","tintStrength",0,2,.01,"Multiplier on the effective tint alpha.");
 parameter("Edge color preservation","colorPreservation",0,2,.01,"Amount of the native spectral edge dye retained.");
 drawer("edge","Edge highlights","Intensity, thickness and falloff",()=>resetMaterial(["intensity","thickness","falloff","edge"]));
 parameter("Intensity","intensity",0,2,.01,"Multiply the directional highlight mask.");
 parameter("Thickness","thickness",.05,4,.01,"Scale the native highlight band width.");
 parameter("Falloff exponent","falloff",.1,4,.01,"Higher values concentrate the highlight into its brightest core.");
 curveControl("edge","Edge profile","Inward distance / band width","Multiply highlight intensity at five positions across the band.");
 drawer("adaptive","Adaptive behavior","Brightness, busyness, tint and scale",()=>resetMaterial(["brightness","busyness","darkness","scale"]));
 curveControl("brightness","Backdrop brightness","Dark → bright","Multiply native edge retention by optical base luminance.");
 curveControl("busyness","Backdrop busyness","Flat → mixed","Multiply edge retention by the native mixed-backdrop weight.");
 curveControl("darkness","Tint darkness","Light → dark","Multiply edge retention by the derived tint darkness.");
 curveControl("scale","Scale adaptation","10 → 96 logical px","Multiply the native recipe calibration coordinate (clamped to its valid range).");
 drawer("refraction","Refraction","Displacement strength and depth",()=>resetMaterial(["refractionStrength","refractionDepth"]));
 parameter("Displacement strength","refractionStrength",0,3,.01,"Scale the sampled backdrop displacement.");
 parameter("Refraction depth","refractionDepth",.05,4,.01,"Scale the optical envelope depth.");
 drawer("backdrop","Backdrop","Blur and exposure",()=>resetMaterial(["blur","exposure"]));
 parameter("Blur offset","blur",-8,8,.1,"Offset the sampled mip level; zero leaves native blur untouched.");
 parameter("Exposure","exposure",0,4,.01,"Multiply sampled backdrop RGB; one leaves exposure unchanged.");
 drawer("interaction","Interaction","State gain and timing",()=>{clearFields(["scale","gain"]);if(config[target.value]?.timings)delete config[target.value].timings[selectedState];save();paintTiming();});
 setting("Optical gain (0–1.8)","gain","number");
 const timingFields=el("div",{className:"mosaic-timing"}),enabled=el("input",{type:"checkbox"}),startDuration=el("input",{type:"number",min:"0",max:"60000",step:"1"}),endDuration=el("input",{type:"number",min:"0",max:"60000",step:"1"});
 timingFields.append(el("label",{},"Enable state",enabled),el("label",{},"Start animation (ms)",startDuration),el("label",{},"End animation (ms)",endDuration));host.append(timingFields);
 function paintTiming(){const v=timing(config,target.value,selectedState);timingFields.hidden=selectedState==="rest";enabled.checked=v.enabled;startDuration.value=v.start;endDuration.value=v.end;}
 function setTiming(key,value){const t=(config[target.value]??={}).timings??={};(t[selectedState]??={})[key]=value;save();}
 enabled.onchange=()=>setTiming("enabled",enabled.checked);
 for(const [field,key] of [[startDuration,"start"],[endDuration,"end"]])field.onchange=()=>{const n=Number(field.value);if(Number.isFinite(n)&&n>=0&&n<=60000)setTiming(key,n);else paintTiming();};
 function paintFields(){const x=selected().fields;for(const {key,input,type} of fields){const v=key==="scale"&&selectedState!=="rest"?x.scale/resolvedState(config,target.value,"rest",legacy).fields.scale:x[key]??(type==="select"?"Default":type==="checkbox"?false:"");if(type==="checkbox")input.checked=v;else input.value=String(v);input.setCustomValidity("");}}
 function syncEditor(){
  const r=selected();material=r.material;edits=r.edits;pipelines.clear();paintFields();paintMaterial();paintTint();paintTiming();
  for(const b of stateButtons)b.setAttribute("aria-pressed",String(b.dataset.state===selectedState));
  stateHelp.textContent=selectedState==="rest"?"Rest defines the baseline. Other states inherit unchanged settings.":"Edit "+selectedState+" independently. Unchanged settings inherit Rest. Use Preview state to inspect it."+(selectedState==="click"&&!timing(config,target.value,"click").enabled?" Enable Click in Interaction to activate it.":"");
  if(base)for(const entry of entries)entry.textarea.value=edits[entry.name]??functionBody(base,entry.name);
  if(panel.dataset.mounted==="true")refresh();
 }
 target.addEventListener("change",()=>{if(previewing)refreshMosaicStates();syncEditor();if(previewing)showPreview();});
 drawer("advanced","Advanced shader functions","29 function editors and 54 GPU relationship views",()=>validateAndSave({},()=>{},status,true));
 host.append(el("p",{textContent:"These are actual GPU-evaluated relationship slices. Use the practical controls above for direct curve editing. Advanced function changes compose with the material controls."}));
 const context={};
 for(const [key,label,value,min,max,step] of [["base","Base luminance",.45,0,1,.01],["spread","Backdrop variation",.08,0,.5,.005],["size","Calibration size",53,1,200,1],["highlight","Highlight mask",.7,0,1,.01],["gain","Interaction gain",1,0,1.8,.01]]){
  const input=el("input",{type:"number",value:String(value),min:String(min),max:String(max),step:String(step)});context[key]=input;input.onchange=refresh;host.append(el("label",{className:"mosaic-context"},label,input));
 }
 const graphs=el("div",{className:"mosaic-graphs"});host.append(el("h3",{textContent:"Rendering relationships"}),el("p",{textContent:"Expand a function to see its editable WGSL body and a graph of its actual output. Apply recompiles and reloads the local preview; reset restores only that function."}),graphs);
 base=await fetch("/assets/home-dashboard/studio-mosaic-glass.wgsl",{cache:"no-cache"}).then(r=>{if(!r.ok)throw Error("Shader source unavailable");return r.text();});
 const entries=[];
 for(const name of EDITABLE_NAMES){
  const indices=specs.map((s,i)=>s[0]===name?i:-1).filter(i=>i>=0);if(!indices.length)continue;
  const spec=specs[indices[0]],detail=el("details"),canvas=el("canvas",{ariaLabel:spec[1]+" graph"}),textarea=el("textarea",{value:edits[name]??functionBody(base,name),spellcheck:false,rows:Math.min(14,Math.max(3,(edits[name]??functionBody(base,name)).split("\n").length+1))});
  const apply=el("button",{type:"button",textContent:"Apply function"}),reset=el("button",{type:"button",textContent:"Reset"}),legend=el("div",{className:"mosaic-legend"}),feedback=el("output",{className:"mosaic-feedback"});
  const axis=el("select",{className:"mosaic-axis"});axis.setAttribute("aria-label","Independent graph variable");
  for(const i of indices)axis.add(el("option",{value:String(i),textContent:specs[i][2]}));
  const entry={name,index:indices[0],canvas,detail,textarea};
  function paintLegend(){legend.replaceChildren(...specs[entry.index][5].map((l,i)=>{const chip=el("span",{textContent:l});chip.style.color=COLORS[i];return chip;}));}
  axis.onchange=()=>{entry.index=Number(axis.value);paintLegend();refresh();};paintLegend();
  detail.append(el("summary",{textContent:spec[1]}),axis,canvas,legend,el("code",{textContent:name}),textarea,el("div",{className:"mosaic-actions"},apply,reset),feedback);
  graphs.append(detail);entries.push(entry);detail.ontoggle=()=>{if(detail.open)refresh();};
  const clearPreset=()=>{};
  apply.onclick=()=>validateAndSave({...layer().edits,[name]:textarea.value},clearPreset,feedback);
  reset.onclick=()=>{const next={...layer().edits};delete next[name];validateAndSave(next,clearPreset,feedback);};
 }
 // Keep the current tint panel and graph context in sync without polling.
 tint.addEventListener("input",()=>queueMicrotask(refresh));tint.addEventListener("change",()=>queueMicrotask(refresh));tint.addEventListener("click",()=>queueMicrotask(refresh));
 let f16=false,initializing=null;
 const shaderText=(next,mat=material)=>(f16?"enable f16;\n":"")+applyMosaicMaterial(applyMosaicEdits(base,next),mat).replaceAll("__ORACLE_HALF_BODY__",f16?"return vec3<f32>(vec3<f16>(v));":"return v;");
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
 async function validateRender(next,mat=material){
  const module=await checkedModule(shaderText(next,mat),"Studio Mosaic editable render shader");
  await device.createRenderPipelineAsync({layout:"auto",vertex:{module,entryPoint:"vsGlass"},fragment:{module,entryPoint:"fsGlass",targets:[{format:"rgba16float"}]},primitive:{topology:"triangle-list"}});
 }
 async function validateAndSave(next,after=()=>{},feedback=status,resetAll=false){
  if(active)return;if(!device){status.textContent="WebGPU is required to validate edits.";return;}active=true;feedback.textContent=status.textContent="Validating edited shader…";
  const candidate=structuredClone(config),record=((candidate[target.value]??={})[selectedState]??={});record.edits=next;
  try{
   const resolved=resolvedState(candidate,target.value,selectedState,legacy);
   await validateRender(resolved.edits,resolved.material);
   const code=(f16?"enable f16;\n":"")+liveMosaicShader(base,candidate,legacy).replaceAll("__ORACLE_HALF_BODY__",f16?"return vec3<f32>(vec3<f16>(v));":"return v;");
   const module=await checkedModule(code,"Studio state render shader");
   await device.createRenderPipelineAsync({layout:"auto",vertex:{module,entryPoint:"vsGlass"},fragment:{module,entryPoint:"fsGlass",targets:[{format:"rgba16float"}]},primitive:{topology:"triangle-list"}});
   config=candidate;localStorage.setItem(STATE_KEY,JSON.stringify(config));after();reload();
  }catch(e){feedback.textContent=status.textContent="Shader rejected: "+e.message;active=false;}
 }
 async function refresh(){
  if(!device||drawerRoot.dataset.open!=="true"||!sections.advanced.root.classList.contains("is-open")||!entries.some(e=>e.detail.open))return;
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
  if(drawerRoot.dataset.open!=="true")return;if(device){if(sections.advanced.root.classList.contains("is-open")&&!entries.some(e=>e.detail.open))entries[3].detail.open=true;refresh();return;}if(initializing)return initializing;
  initializing=(async()=>{try{
   const adapter=await navigator.gpu?.requestAdapter({powerPreference:"high-performance"});
   if(!adapter){status.textContent="WebGPU unavailable. Typography controls remain available; shader edits require WebGPU.";return;}
   f16=adapter.features.has("shader-f16");device=await adapter.requestDevice({requiredFeatures:f16?["shader-f16"]:[]});
   device.lost.then(info=>{status.textContent="Graph GPU device lost: "+info.message;panel.dataset.ready="false";device=null;pipelines.clear();initializing=null;});
   status.textContent="Ready | Studio-only material";panel.dataset.ready="true";if(sections.advanced.root.classList.contains("is-open")){entries[3].detail.open=true;refresh();}
  }catch(e){status.textContent="Shader graph initialization failed: "+e.message;}finally{initializing=null;}})();return initializing;
 }
 panel.dataset.mounted="true";
 const scroll=Number(sessionStorage.getItem(layoutKey+".scroll"));if(scroll>0)requestAnimationFrame(()=>{drawerRoot.scrollTop=scroll;});sessionStorage.removeItem(layoutKey+".scroll");
 window.addEventListener("storage",e=>{
  if(e.key===STATE_KEY){const before=shaderSignature(config);config=readStates();if(before!==shaderSignature(config)){reload();return;}syncEditor();}
  else if([MATERIAL_KEY,SHADER_KEY,UI_KEY,TINT_KEY,null].includes(e.key)){legacy=stateDefaults();if(e.key===SHADER_KEY||e.key===null){reload();return;}syncEditor();}
 });
 const remembered=new URLSearchParams(location.search).get("mosaic-state")||sessionStorage.getItem(layoutKey+".state");if(STATES.includes(remembered))selectedState=remembered;
 syncEditor();
 if(!popped)mountCanvasStudy({target,owners});
 status.textContent="Open Mosaic controls to initialize WebGPU.";

 new MutationObserver(initialize).observe(drawerRoot,{attributes:true,attributeFilter:["data-open"]});initialize();
}

if(document.body.dataset.studioCanvas==="true")mount().catch(console.error);
