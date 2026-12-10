import {projectFromPublicHash,publicProjectHref} from "./public-projects-catalog.js";
import {createSurfaceLight,updateSurfaceLight,disposeSurfaceLight,setOpticalPrewarmEnabled} from "./public-home-glow-surface.js";
export {readSurfaceLight,stopSurfaceLightAudit,advanceSurfaceEmission,tubeSurfaceNormal,roundedTileSurface,surfaceLighting} from "./public-home-glow-surface.js";
// Shared landing optical accent. The original glass silhouette remains owned
// by WebGPU; this masked SVG accent rides the same animated DOM tile.
// Broad neighboring / extended-analogous hues, deliberately separated
// by 58–95 degrees. Each tile has its own asymmetric, curved light field.
// The recipe is [base focal x,y, ellipse rx,ry, secondary focal x,y,
// secondary ellipse rx,ry, shoulder, secondary strength], in percentages.
export const ICON_GLOW_HUES=Object.freeze([
  [350,278],[32,92],[156,219],[264,333],
  [192,267],[307,17],[78,151],[218,291],
  [12,71],[126,196],[177,249],
  [50,350],[329,52],[239,174],[145,65]
].map(pair=>Object.freeze(pair)));
// Match perceived base lightness, not HSL's hue-dependent lightness.
// Reduce only chroma where needed to keep every endpoint in the sRGB
// gamut, avoiding display-dependent clipping (especially blue/yellow).
export const ICON_GLOW_LIGHTNESS=.82;
export const ICON_GLOW_REACH=2.25;
export const ICON_GLOW_CORE=.60;
export const GLOW_DECAY_MS=3000;
export const GLOW_PEAK_SPREAD_MS=90;
// A held input is a floor, never an easing curve. The elapsed-time
// descent has one absolute slope, independent of endpoints or frame rate.
export function advanceGlowStrength(strength,target,elapsedMs){
  return Math.max(Math.max(0,Math.min(1,target)),
    Math.max(0,Math.min(1,strength))-Math.max(0,elapsedMs)/GLOW_DECAY_MS);
}
// The narrow embedded source is visible first. The broad glass emission
// approaches the approved optical stack continuously and exactly at peak.
export function glassDiffusion(power){return Math.pow(Math.max(0,Math.min(1,power)),2.6);}
export function glowLinearRGB(lightness,chroma,hue){
  const angle=hue*Math.PI/180,a=chroma*Math.cos(angle),b=chroma*Math.sin(angle);
  const l=(lightness+.3963377774*a+.2158037573*b)**3;
  const m=(lightness-.1055613458*a-.0638541728*b)**3;
  const s=(lightness-.0894841775*a-1.2914855480*b)**3;
  return [
    4.0767416621*l-3.3077115913*m+.2309699292*s,
    -1.2684380046*l+2.6097574011*m-.3413193965*s,
    -.0041960863*l-.7034186147*m+1.7076147010*s
  ];
}
export function equalLightGlowColor(hue){
  let low=0,high=.20;
  for(let i=0;i<24;i++){
    const c=(low+high)/2;
    if(glowLinearRGB(ICON_GLOW_LIGHTNESS,c,hue).every(v=>v>=0&&v<=1))low=c;
    else high=c;
  }
  // Round down to stay inside gamut after serialization.
  const chroma=Math.floor(low*10000)/10000;
  return "oklch("+ICON_GLOW_LIGHTNESS+" "+chroma+" "+hue+")";
}
export const ICON_GLOW_PALETTES=Object.freeze(ICON_GLOW_HUES.map(([a,b])=>Object.freeze([
  equalLightGlowColor(a),equalLightGlowColor(b)
])));
export const ICON_GLOW_COLORS=Object.freeze(ICON_GLOW_PALETTES.map(pair=>pair[0]));
export const ICON_GLOW_FIELDS=Object.freeze([
  [17,19,86,75,82,78,46,67,48,82],
  [73,14,62,102,18,88,85,43,57,74],
  [8,53,103,55,91,13,57,82,39,88],
  [49,91,83,92,52,6,76,39,62,79],
  [88,43,89,58,10,66,45,95,45,86],
  [23,81,75,103,77,18,53,63,52,76],
  [48,8,97,83,72,91,63,48,42,83],
  [95,88,112,83,9,14,50,77,59,84],
  [6,12,92,109,77,73,75,45,46,73],
  [24,48,77,91,96,44,36,89,55,90],
  [91,9,111,65,18,81,49,84,43,87],
  [35,12,79,105,90,63,45,63,61,80],
  [12,87,94,78,64,4,77,42,49,85],
  [84,76,101,69,8,31,62,58,41,89],
  [54,43,69,54,49,99,94,43,53,77]
].map(field=>Object.freeze(field)));
export function iconGlowGradient(index){
  const [a,b]=ICON_GLOW_PALETTES[index];
  const [x,y,rx,ry,u,v,sx,sy,shoulder,strength]=ICON_GLOW_FIELDS[index];
  // Interpolate perceptually in OKLCH, following the shorter hue arc.
  // Non-uniform color stops approximate an eased optical falloff; the
  // second off-axis elliptical lobe bends the color boundary again.
  const mix=p=>"color-mix(in oklch shorter hue, "+a+" "+p+"%, "+b+")";
  const lobe=(p)=>"color-mix(in srgb, "+b+" "+p+"%, transparent)";
  const top="radial-gradient(ellipse "+sx+"% "+sy+"% at "+u+"% "+v+"%, "+
    lobe(strength)+" 0%, "+lobe(Math.round(strength*.82))+" 24%, "+
    lobe(Math.round(strength*.32))+" 57%, "+lobe(0)+" 100%)";
  const base="radial-gradient(ellipse "+rx+"% "+ry+"% at "+x+"% "+y+"%, "+
    a+" 0%, "+mix(94)+" 15%, "+mix(70)+" "+Math.round(shoulder*.70)+"%, "+
    mix(32)+" "+shoulder+"%, "+mix(6)+" "+Math.round(shoulder+(100-shoulder)*.68)+"%, "+b+" 100%)";
  return top+", "+base;
}
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const smooth=t=>{t=clamp(t);return t*t*(3-2*t);};
// Signed distance in presented CSS pixels, including rounded corners.
export function roundedSquareDistance(x,y,r,radius){
  const hw=r.width/2,hh=r.height/2,cr=clamp(radius,0,Math.min(hw,hh));
  const qx=Math.abs(x-r.left-hw)-hw+cr,qy=Math.abs(y-r.top-hh)-hh+cr;
  return Math.hypot(Math.max(qx,0),Math.max(qy,0))+Math.min(Math.max(qx,qy),0)-cr;
}
// Screen-plane distance is the controllable proxy for optical separation.
// A finite-source, inverse-square shoulder broadens the footprint near
// the glass without a linear ramp or a singularity at contact.
export function glowFocusGeometry(x,y,tile,icon){
  const unit=Math.max(1,Math.min(tile.width,tile.height));
  const distance=Math.max(0,roundedSquareDistance(x,y,icon,Math.min(icon.width,icon.height)*.10))/unit;
  const proximity=1/(1+(distance/.24)**2);
  return {x:.10+.80*clamp((x-icon.left)/Math.max(1,icon.width)),
    y:.10+.80*clamp((y-icon.top)/Math.max(1,icon.height)),
    squareX:clamp((x-tile.left)/Math.max(1,tile.width)),
    squareY:clamp((y-tile.top)/Math.max(1,tile.height)),
    // Disk center follows the actual input; diameter is a square width.
    sourceX:(x-tile.left)/Math.max(1,tile.width),
    sourceY:(y-tile.top)/Math.max(1,tile.width),
    proximity};
}
export function glowFocusOptics(focus,power){
  // Saturated glass loses its directional contrast. The C1 shoulder
  // spreads the source rapidly across the upper 18% of displayed power.
  const uniform=smooth((power-.82)/.18),direction=1-uniform;
  const mix=(a,b)=>a+(b-a)*uniform;
  const center=v=>mix(v,.5);
  const x=center(focus.x),y=center(focus.y);
  const rx=mix(25+48*focus.proximity,130),ry=mix(22+43*focus.proximity,130);
  const floor=.22+.13*focus.proximity;
  const alpha=v=>(1-direction*(1-v)).toFixed(5);
  // Sample a finite-source radial falloff. The second mask intersects
  // each true vector silhouette before blur, so light spreads from
  // inside the wire rather than from the outside of the icon.
  const field="radial-gradient(ellipse "+rx.toFixed(3)+"% "+ry.toFixed(3)+"% at "+(x*100).toFixed(3)+"% "+(y*100).toFixed(3)+"%, "+
    [[0,1],[22,.91],[45,.62],[72,.32],[100,0]].map(([stop,v])=>"rgba(0,0,0,"+alpha(floor+(1-floor)*v)+") "+stop+"%").join(", ")+")";
  return {uniform,x,y,squareX:center(focus.squareX),squareY:center(focus.squareY),rx,ry,field,
    hotspotX:mix(19+40*focus.proximity,65),hotspotY:mix(17+36*focus.proximity,60),
    coreX:mix(30+42*focus.proximity,90),coreY:mix(27+38*focus.proximity,85),
    specX:mix(12+26*focus.proximity,44),specY:mix(11+23*focus.proximity,39),
    scatterX:mix(19+26*focus.proximity,48),scatterY:mix(17+23*focus.proximity,43),
    reflectionX:mix(45+45*focus.proximity,105),reflectionY:mix(39+37*focus.proximity,88)};
}
// Immediate ordinary response; only the saturation shoulder gets a
// short continuous rise so even a very fast sweep spreads its focus
// rather than cutting directly to the fully diffuse state.
export function advanceGlowDisplay(power,oldTarget,target,dt){
  const held=Math.min(oldTarget,power);
  const decayed=advanceGlowStrength(power,held,dt);
  if(target<=decayed)return decayed;
  const shoulder=Math.max(decayed,Math.min(.82,target));
  return Math.min(target,shoulder+Math.max(0,dt)*.18/GLOW_PEAK_SPREAD_MS);
}
// The final directional light field belongs to the completed exposure,
// not to a new source at the center of the icon.
export function releaseGlowFocus(focus,power){
  const result=focus&&power>0?focus:{x:.5,y:.5,squareX:.5,squareY:.5,sourceX:.5,sourceY:.5,proximity:1,core:0};
  result.freeRelease=true;result.core=0;
  return result;
}
function scaledGlowRect(tile,scale){
  const width=tile.width*scale,height=tile.height*scale;
  return {left:tile.left-(width-tile.width)/2,top:tile.top-(height-tile.height)/2,width,height,
    right:tile.left+(tile.width+width)/2,bottom:tile.top+(tile.height+height)/2};
}
export function glowInteractionRect(tile){return scaledGlowRect(tile,ICON_GLOW_REACH);}
export function glowCoreRect(tile){return scaledGlowRect(tile,ICON_GLOW_CORE);}
export function glowCoreDistance(x,y,tile,radius){
  return roundedSquareDistance(x,y,glowCoreRect(tile),radius*ICON_GLOW_CORE);
}
export function glowCoreStrength(x,y,tile,radius){
  const half=Math.min(tile.width,tile.height)*ICON_GLOW_CORE/2;
  return half>0?smooth(-glowCoreDistance(x,y,tile,radius)/(half*.20)):0;
}
// Retain the icon argument for callers, but derive the interaction
// exclusively from the actual glass tile, not the SVG's layout rectangle.
export function iconGlowAt(x,y,tile,_icon,radius){
  if(!(tile.width>0&&tile.height>0))return 0;
  const region=glowInteractionRect(tile),core=glowCoreRect(tile);
  const distance=roundedSquareDistance(x,y,region,radius*ICON_GLOW_REACH);
  if(distance>=0)return 0;
  const coreDistance=glowCoreDistance(x,y,tile,radius);
  const half=Math.min(core.width,core.height)/2;
  const rim=Math.max(1,Math.min((region.width-core.width)/2,(region.height-core.height)/2));
  const proximity=1-smooth(Math.max(coreDistance,0)/rim);
  // The bright shoulder starts at the true rounded 60% contour.
  // It reaches the strong tier after just 3% of the full tile width,
  // avoiding a hard flash when the finger or cursor crosses the edge.
  const boost=.27*smooth(-coreDistance/(half*.10))+
    .16*smooth(-coreDistance/(half*.65));
  const edge=smooth(-distance/Math.max(1,rim*.34));
  return clamp(edge*(.12+.45*proximity+boost));
}
export function mountStudioIconGlow(root){
  const preview=document.body.dataset.studioPreview;
  if(!root||!document.body.classList.contains("public-home")||(preview&&preview!=="landing-page"))return;
  const navigable=!preview;
  // Both public landing surfaces use exactly the same optical controller.
  const linearDecay=!preview||preview==="landing-page";
  const lightStates=new Map();
  // Touch-first browsers can lift an href into a native link preview.
  // That snapshot omits the separately composited viewport glass canvas.
  // Keep a semantic, keyboard-operable link, but route touch-first
  // shortcuts in-page without an href that WebKit can detach.
  const touchOnly=window.matchMedia("(hover: none) and (pointer: coarse)");
  // Some touch-first browsers report a primary hover device transiently.
  // A coarse non-hovering surface or touch-capable device without any fine
  // pointing device must never expose a detachable native anchor preview.
  const finePointer=window.matchMedia("(any-pointer: fine)");
  const coarsePointer=window.matchMedia("(any-pointer: coarse)");
  const isTouchFirst=()=>touchOnly.matches||(navigator.maxTouchPoints>0&&!finePointer.matches&&coarsePointer.matches);
  let entries=[],pointer=null,frame=0,active=null,touchId=null,gesture=null;
  const excluded="#studio-preview-sidebar,#studio-preview-toggle,#global-menu,.cta6-bottom-action,#public-menu-panel,button,a:not([data-home-project-link]),input,select,textarea";
  const home=()=>preview==="landing-page"?document.body.dataset.studioCanvas!=="true"&&!document.body.dataset.studioDetailRoute&&document.getElementById("public-route-content")?.hidden:(!document.body.dataset.publicRoute?.includes("leaving")&&
    (location.pathname.replace(/\/+$/,"")||"/")==="/"&&document.getElementById("public-route-content")?.hidden);
  const linksAvailable=()=>home()&&root.dataset.glassStartup!=="pending"&&root.dataset.glassStartup!=="unavailable";
  const mosaicLinkContributes=tile=>!tile?.hasAttribute("data-mosaic-key")||tile.dataset.mosaicInteractive==="true";
  function coreHit(tile,x,y){
    const rect=tile.getBoundingClientRect(),s=getComputedStyle(tile);
    const alpha=Number(s.opacity)*Number(s.getPropertyValue("--public-icon-spatial-alpha")||1);
    const radius=(parseFloat(s.borderTopLeftRadius)||0)*rect.width/Math.max(1,tile.hasAttribute("data-mosaic-mobile-geometry")?Number.parseFloat(tile.style.width):tile.offsetWidth);
    return alpha>=.025&&glowCoreDistance(x,y,rect,radius)<=0;
  }
  function activateLink(link,event){
    // Native modifier clicks retain their ordinary new-tab behavior.
    if(!linksAvailable()||!mosaicLinkContributes(link.parentElement)){event.preventDefault();return;}
    if(event.detail!==0){
      const accepted=gesture?.link===link&&gesture.released&&!gesture.cancelled&&
        coreHit(link.parentElement,event.clientX,event.clientY);
      gesture=null;
      if(!accepted){event.preventDefault();return;}
    }
    if(event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
    event.preventDefault();
    dispatchEvent(new CustomEvent("dofinances:home-project",{detail:{href:link.dataset.projectHref}}));
  }
  function ensureProjectLink(tile){
    if(!navigable)return;
    const project=projectFromPublicHash(tile.dataset.homeProjectIcon);
    if(!project)return;
    let link=tile.querySelector("[data-home-project-link]");
    if(!link){
      link=document.createElement("a");
      link.className="public-home-project-link";link.dataset.homeProjectLink="";
      link.dataset.projectHref=publicProjectHref(project);
      link.href=publicProjectHref(project);
      link.setAttribute("aria-label","Open "+project.name+" project");
      link.draggable=false;
      link.addEventListener("click",event=>activateLink(link,event));
      // Middle clicks stay native; the anchor itself is rounded and clipped.
      link.addEventListener("dragstart",event=>event.preventDefault());
      link.addEventListener("keydown",event=>{
        if(!link.hasAttribute("href")&&event.key==="Enter"){
          event.preventDefault();link.click();
        }
      });
      link.addEventListener("contextmenu",event=>{
        if(isTouchFirst()||event.pointerType==="touch"||gesture?.pointerType==="touch"){
          event.preventDefault();if(gesture)gesture.cancelled=true;
        }
      });
      tile.append(link);
    }
    if(isTouchFirst()){
      if(link.hasAttribute("href"))link.removeAttribute("href");
      if(link.getAttribute("role")!=="link")link.setAttribute("role","link");
    }else{
      if(link.getAttribute("href")!==link.dataset.projectHref)link.href=link.dataset.projectHref;
      if(link.hasAttribute("role"))link.removeAttribute("role");
    }
    const available=linksAvailable()&&mosaicLinkContributes(tile);
    if(link.tabIndex!==(available?0:-1))link.tabIndex=available?0:-1;
    if(link.inert===available)link.inert=!available;
    // A one-pixel border surrounds the tile's absolute containing block.
    // Correct the percentage inset for the actual border-box dimensions.
    const s=getComputedStyle(tile),radius=parseFloat(s.borderTopLeftRadius)||0;
    const top=parseFloat(s.borderTopWidth)||0,right=parseFloat(s.borderRightWidth)||0,
      bottom=parseFloat(s.borderBottomWidth)||0,left=parseFloat(s.borderLeftWidth)||0;
    const inset=(near,far)=>{
      const offset=.20*(near+far)-near;
      return "calc(20% "+(offset<0?"- ":"+ ")+Math.abs(offset)+"px)";
    };
    const insets=[inset(top,bottom),inset(right,left),inset(bottom,top),inset(left,right)].join(" ");
    const borderRadius=tile.hasAttribute("data-mosaic-mobile-geometry")?
      "calc(var(--mosaic-square-radius) * "+ICON_GLOW_CORE+")":(radius*ICON_GLOW_CORE)+"px";
    if(link.style.inset!==insets)link.style.inset=insets;
    if(link.style.borderRadius!==borderRadius)link.style.borderRadius=borderRadius;
  }
  function syncLinks(){
    if(!navigable)return;
    const available=linksAvailable();
    // The mosaic was previously purely decorative. Expose its actual
    // project links as an accessible group only while Home is available.
    if(root.getAttribute("role")!=="group")root.setAttribute("role","group");
    if(root.getAttribute("aria-label")!=="Project shortcuts")root.setAttribute("aria-label","Project shortcuts");
    if(available){if(root.hasAttribute("aria-hidden"))root.removeAttribute("aria-hidden");}
    else if(root.getAttribute("aria-hidden")!=="true")root.setAttribute("aria-hidden","true");
    for(const link of root.querySelectorAll("[data-home-project-link]")){
      const eligible=available&&mosaicLinkContributes(link.parentElement);
      if(link.inert===eligible)link.inert=!eligible;
      if(link.tabIndex!==(eligible?0:-1))link.tabIndex=eligible?0:-1;
    }
  }
  const set=(tile,name,value)=>{if(tile.style.getPropertyValue(name)!==value)tile.style.setProperty(name,value);};
  function clear(){
    if(linearDecay){active=null;return;}
    if(active){
      active.layer.dataset.glowRelease="";
      active.glass.dataset.glowRelease="";
      set(active.tile,"--studio-icon-glow","0");active=null;
    }
  }
  function refresh(prepare=home()){
    // A direct route has a persistent but invisible Home mosaic. Keep
    // its semantic shortcuts, without constructing decorative light DOM,
    // canvases, SVG geometry requests or worker meshes for hidden content.
    if(!prepare){
      for(const old of entries.filter(e=>!e.tile.isConnected))disposeSurfaceLight(old.surface);
      entries=entries.filter(e=>e.tile.isConnected);
      for(const tile of lightStates.keys())if(!tile.isConnected)lightStates.delete(tile);
      if(navigable)for(const tile of root.querySelectorAll(".cta6-tile--icon"))ensureProjectLink(tile);
      syncLinks();return;
    }
    const before=entries,priorByTile=new Map(before.map(e=>[e.tile,e]));
    entries=[...root.querySelectorAll(".cta6-tile--icon")].map((tile,index)=>{
      const prior=priorByTile.get(tile);
      // Streamed tiles have stable palettes and percentage-based link geometry.
      if(prior&&tile.hasAttribute("data-mosaic-key"))return prior;
      const img=tile.querySelector("img.cta6-icon");if(!img)return null;
      let layer=tile.querySelector(".studio-icon-glow");
      let glass=tile.querySelector(".studio-square-glow");
      if(!glass){
        glass=document.createElement("span");glass.className="studio-square-glow";
        glass.setAttribute("aria-hidden","true");
        for(const kind of ["transmission","scatter","reflection"]){
          const element=document.createElement("span");
          element.className="studio-square-glow-"+kind;glass.append(element);
        }
        tile.append(glass);
      }
      if(!layer){
        layer=document.createElement("span");layer.className="studio-icon-glow";
        layer.setAttribute("aria-hidden","true");
        // Independent, non-cascaded optical layers: a broad color spill,
        // a narrow luminous edge, and an unblurred translucent glass face.
        layer.style.setProperty("--studio-icon-mask","url("+JSON.stringify(img.getAttribute("src"))+")");
        for(const kind of ["spill","rim"]){
          const halo=document.createElement("span");halo.className="studio-icon-glow-"+kind;
          const shape=document.createElement("span");shape.className="studio-icon-glow-mask";
          halo.append(shape);layer.append(halo);
        }
        for(const kind of linearDecay?["shape","white-bloom","white-core","specular"]:["shape","specular"]){
          const face=document.createElement("span");face.className="studio-icon-glow-mask studio-icon-glow-"+kind;
          layer.append(face);
        }
        if(linearDecay){
          // The shared landing packager derives this narrow vector from the original
          // SVG centerlines, not the perimeter of the glass silhouette.
          const filename=new URL(img.getAttribute("src"),document.baseURI).pathname.split("/").pop();
          layer.style.setProperty("--studio-filament-mask","url("+JSON.stringify("/assets/project-filaments/"+filename)+")");
          for(const kind of ["filament-halo","filament-color","filament-hotspot"]){
            const wire=document.createElement("span");
            wire.className="studio-icon-glow-"+kind;
            const mask=document.createElement("span");
            mask.className="studio-icon-filament-mask";
            wire.append(mask);layer.append(wire);
          }
        }
        tile.append(layer);
      }
      if(tile.hasAttribute("data-mosaic-icon-index"))index=Number(tile.dataset.mosaicIconIndex);
      const [primary,secondary]=ICON_GLOW_PALETTES[index%ICON_GLOW_PALETTES.length];
      set(tile,"--studio-icon-color",primary);
      set(tile,"--studio-icon-color-secondary",secondary);
      set(tile,"--studio-glow-gradient",iconGlowGradient(index%ICON_GLOW_FIELDS.length));
      ensureProjectLink(tile);
      const previous=priorByTile.get(tile);
      const surface=linearDecay?(previous?.surface||createSurfaceLight(tile,img,[primary,secondary],ICON_GLOW_FIELDS[index%ICON_GLOW_FIELDS.length],glowLinearRGB)):null;
      return {tile,img,layer,glass,surface};
    }).filter(Boolean);
    const retained=new Set(entries.map(e=>e.tile));
    for(const old of before)if(!retained.has(old.tile))disposeSurfaceLight(old.surface);
    for(const tile of lightStates.keys())if(!retained.has(tile))lightStates.delete(tile);
    syncLinks();
  }
  // Module runs after the shared mosaic may have populated; observe only
  // direct mosaic children, not renderer-owned styles or our accent layers.
  setOpticalPrewarmEnabled(home());
  refresh();
  const observer=new MutationObserver(()=>refresh());observer.observe(root,{childList:true});
  function tick(){
    frame=0;
    const now=performance.now();
    const available=pointer&&!document.hidden&&home();
    const {x,y}=available?pointer:{x:0,y:0};
    const hit=available?document.elementFromPoint(x,y):null;
    let best=null,value=0,iconRect=null,tileRect=null,tileRadius=0;
    const focusRects=new Map();
    if(hit&&!hit.closest(excluded))for(const entry of entries){
      const rect=entry.tile.getBoundingClientRect();
      const region=glowInteractionRect(rect);
      if(x<=region.left||x>=region.right||y<=region.top||y>=region.bottom)continue;
      const style=getComputedStyle(entry.tile);
      const alpha=Number(style.opacity)*Number(style.getPropertyValue("--public-icon-spatial-alpha")||1);
      if(alpha<.025)continue;
      const radius=parseFloat(style.borderTopLeftRadius)||0;
      const scaledRadius=radius*rect.width/Math.max(1,entry.tile.hasAttribute("data-mosaic-mobile-geometry")?Number.parseFloat(entry.tile.style.width):entry.tile.offsetWidth);
      const power=iconGlowAt(x,y,rect,null,scaledRadius);
      if(power>0&&lightStates.has(entry.tile))focusRects.set(entry.tile,rect);
      // The hit calculation is tile-only. Read the icon's geometry
      // once for the winner, not for every overlapping interaction area.
      if(power>value){best=entry;value=power;tileRect=rect;tileRadius=scaledRadius;}
    }
    if(best)iconRect=best.img.getBoundingClientRect();
    if(active!==best){clear();active=best;}
    if(linearDecay){
      // Advance each independent source under the previously held target,
      // then accept the new target. A new lower target starts a descent
      // now, rather than retroactively charging time before input changed.
      for(const entry of entries){
        const tile=entry.tile;
        const target=entry===best?value:0;
        let state=lightStates.get(tile);
        if(!state&&target===0)continue;
        if(!state){state={power:0,target:0,time:now};lightStates.set(tile,state);}
        const dt=Math.max(0,now-state.time);
        state.power=advanceGlowDisplay(state.power,state.target,target,dt);
        state.time=now;state.target=target;
        // A diagnostic sample uses the controller's clock, not the
        // observer's potentially delayed animation callback timestamp.
        tile.__dofGlowSampleTime=now;
        set(tile,"--studio-glow-target",target.toFixed(6));
        set(tile,"--studio-icon-glow",state.power.toFixed(6));
        set(tile,"--studio-glow-diffusion",glassDiffusion(state.power).toFixed(6));
        // A fading icon remains responsive throughout its own sensitivity
        // region, even if a neighboring tile wins the activation contest.
        // Outside that region there is no new light input. Keep the last
        // departing source geometry until the afterglow is dark; resetting
        // the disk to the center here used to cause a second bright flash.
        const focusRect=entry===best?tileRect:focusRects.get(tile);
        if(focusRect&&hit&&!hit.closest(excluded)){
          const rect=focusRect;
          const ir=entry===best?iconRect:entry.img.getBoundingClientRect();
          if(rect.width>0&&ir.width>0){
            const next=glowFocusGeometry(x,y,rect,ir);
            if(!state.focus)state.focus=next;
            else {
              const amount=-Math.expm1(-dt/42);
              for(const key of Object.keys(next))state.focus[key]+=(next[key]-state.focus[key])*amount;
            }
          }
        }else state.focus=releaseGlowFocus(state.focus,state.power);
        if(state.focus){
          // The worker can skip intermediate focus frames. Explicitly
          // distinguish free release from a live directional exposure.
          state.focus.freeRelease=!focusRect;
          const optics=glowFocusOptics(state.focus,state.power);
          set(tile,"--studio-focus-uniform",optics.uniform.toFixed(6));
          set(tile,"--studio-focus-field",optics.field);
          const percent=(name,v)=>set(tile,"--studio-"+name,(v*100).toFixed(3)+"%");
          percent("glow-x",optics.x);percent("glow-y",optics.y);
          percent("square-light-x",optics.squareX);percent("square-light-y",optics.squareY);
          for(const [name,v] of Object.entries(optics)){
            if(/^(hotspot|core|spec|scatter|reflection)[XY]$/.test(name))
              set(tile,"--studio-focus-"+name.replace(/[XY]$/,m=>"-"+m.toLowerCase()),v.toFixed(3)+"%");
          }
        }
        // Recover the original inner optical tier from displayed power,
        // so diffusion and highlight strength do not jump on departure.
        let lo=0,hi=.65;
        for(let i=0;i<18;i++){
          const d=(lo+hi)/2;
          if(.57+.27*smooth(d/.10)+.16*smooth(d/.65)<state.power)lo=d;else hi=d;
        }
        set(tile,"--studio-glow-inner",(state.power<=.57?0:smooth((lo+hi)/.40)).toFixed(6));
        // Persist the scalar power, then re-evaluate the original optics
        // with current focus. Rise and fall share the same material response.
        const emitting=updateSurfaceLight(entry.surface,state.power,target,state.focus,now);
        if(state.power===0&&target===0&&!emitting)lightStates.delete(tile);
      }
    }
    if(active&&!linearDecay){
      delete active.layer.dataset.glowRelease;
      delete active.glass.dataset.glowRelease;
      // All radii are proportional to the icon geometry; the sharp face
      // remains on the exact SVG outline, not a blurred duplicate.
      const localX=clamp((x-iconRect.left)/iconRect.width),localY=clamp((y-iconRect.top)/iconRect.height);
      const inner=glowCoreStrength(x,y,tileRect,tileRadius);
      if(!linearDecay){
        set(active.tile,"--studio-icon-glow",value.toFixed(4));
        set(active.tile,"--studio-glow-inner",inner.toFixed(4));
      }
      if(!linearDecay){
        set(active.tile,"--studio-glow-x",(localX*100).toFixed(1)+"%");
        set(active.tile,"--studio-glow-y",(localY*100).toFixed(1)+"%");
        set(active.tile,"--studio-square-light-x",(clamp((x-tileRect.left)/tileRect.width)*100).toFixed(1)+"%");
        set(active.tile,"--studio-square-light-y",(clamp((y-tileRect.top)/tileRect.height)*100).toFixed(1)+"%");
      }
      set(active.tile,"--studio-glow-unit",Math.max(.25,active.img.offsetWidth/40).toFixed(3)+"px");
    }
    // The squares move even under a stationary cursor. Continue sampling
    // presented transforms while the pointer is on the page.
    if((available&&pointer)||(linearDecay&&lightStates.size))frame=requestAnimationFrame(tick);
  }
  function sample(event){
    pointer={x:event.clientX,y:event.clientY};
    if(!frame)frame=requestAnimationFrame(tick);
  }
  function leave(){
    pointer=null;touchId=null;if(frame)cancelAnimationFrame(frame);frame=0;
    if(linearDecay)tick();else clear();
  }
  function down(event){
    if(!home())return;
    if(navigable){
      const link=event.target?.closest?.("[data-home-project-link]");
      gesture=event.isPrimary&&event.button===0&&link&&coreHit(link.parentElement,event.clientX,event.clientY)?
        {link,id:event.pointerId,pointerType:event.pointerType,started:event.timeStamp,x:event.clientX,y:event.clientY,released:false,cancelled:false}:null;
    }
    if(event.pointerType!=="touch")return;
    if(!event.isPrimary){leave();return;}
    if(event.target?.closest?.(excluded)||!event.target?.closest?.(".dashboard-home"))return;
    touchId=event.pointerId;
    // A short tap can start and end before the next animation frame,
    // especially while the glass renderer is busy on a phone. Resolve
    // its actual position now, including the expanded rounded margin.
    pointer={x:event.clientX,y:event.clientY};
    if(frame)cancelAnimationFrame(frame);
    tick();
    // Commit the illuminated opacity before a rapid release. This gives
    // a quick tap the same visible afterglow as a sustained contact.
    if(active){getComputedStyle(active.layer).opacity;getComputedStyle(active.glass).opacity;}
  }
  function move(event){
    if(gesture&&event.pointerId===gesture.id&&Math.hypot(event.clientX-gesture.x,event.clientY-gesture.y)>8)
      gesture.cancelled=true;
    if(event.pointerType==="touch"){if(touchId!==event.pointerId)return;}
    else {
      if(touchId!==null)return;
      // A compatibility mouse event following a released touch must not
      // acquire a new optical target. Real fine pointers on hybrid devices
      // retain their existing behavior.
      if(event.pointerType==="mouse"&&(event.sourceCapabilities?.firesTouchEvents||
        (isTouchFirst()&&!finePointer.matches)))return;
    }
    // Route-owned pointer movement must not start the Home RAF loop.
    if(!home())return;
    sample(event);
  }
  function end(event){
    if(gesture&&event.pointerId===gesture.id){
      gesture.released=true;
      const hit=document.elementFromPoint(event.clientX,event.clientY);
      if(event.type==="pointercancel"||(gesture.pointerType==="touch"&&event.timeStamp-gesture.started>=500)||
        hit?.closest("[data-home-project-link]")!==gesture.link||
        !coreHit(gesture.link.parentElement,event.clientX,event.clientY)||
        Math.hypot(event.clientX-gesture.x,event.clientY-gesture.y)>8)gesture.cancelled=true;
    }
    if(event.pointerType==="touch"){
      // Commit a valid touch on its own pointerup. An anchor without href
      // cannot rely on an engine-dependent compatibility mouse click.
      const accepted=gesture?.id===event.pointerId&&gesture.released&&!gesture.cancelled&&linksAvailable()?gesture.link:null;
      if(gesture?.id===event.pointerId)gesture=null;
      if(event.pointerId===touchId)leave();
      if(accepted)dispatchEvent(new CustomEvent("dofinances:home-project",{detail:{href:accepted.dataset.projectHref}}));
    }
  }
  window.addEventListener("pointerdown",down,{passive:true});
  window.addEventListener("pointermove",move,{passive:true});
  window.addEventListener("pointerup",end,{passive:true});
  window.addEventListener("pointercancel",event=>{end(event);if(event.pointerType!=="touch")leave();},{passive:true});
  window.addEventListener("pointerout",event=>{if(event.pointerType!=="touch"&&!event.relatedTarget&&touchId===null)leave();},{passive:true});
  window.addEventListener("blur",()=>leave());
  document.addEventListener("visibilitychange",()=>{if(document.hidden){gesture=null;leave();}});
  window.addEventListener("dofinances:home-dismiss",()=>{
    setOpticalPrewarmEnabled(false);gesture=null;leave();syncLinks();
  });
  window.addEventListener("dofinances:home-restore",()=>{
    // The restore event can precede the asynchronous history.back popstate.
    // Prepare the existing Home presentation now; link availability still
    // follows the actual route and existing startup readiness.
    setOpticalPrewarmEnabled(true);refresh(true);syncLinks();
  });
  window.addEventListener("dofinances:glass-startup",()=>{syncLinks();});
  window.addEventListener("dofinances:mosaic-links-changed",syncLinks);
  window.addEventListener("dofinances:studio-surface-changed",()=>{setOpticalPrewarmEnabled(home());gesture=null;leave();refresh();});
  window.addEventListener("popstate",()=>{
    if(home()){setOpticalPrewarmEnabled(true);if(!entries.length)refresh(true);}
    syncLinks();
  });
  // Native links already use percentage insets and a fixed corner radius.
  // Resize alone changes neither their border correction nor link semantics.
  // Media changes still update touch-first semantics immediately.

  for(const media of [touchOnly,finePointer,coarsePointer])media.addEventListener("change",()=>{if(navigable)for(const {tile} of entries)ensureProjectLink(tile);});
}
if(typeof document!=="undefined")mountStudioIconGlow(document.getElementById("cta6-mosaic"));
