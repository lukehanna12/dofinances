// Studio-only optical accent. The original glass silhouette remains owned
// by WebGPU; this masked SVG accent rides the same animated DOM tile.
// Neighboring hues are paired deliberately (18–32 degrees apart).
// Each pair has a lighter illuminated face and a more chromatic light spill.
export const ICON_GLOW_HUES=Object.freeze([
  [347,322],[34,57],[163,187],[260,284],
  [197,222],[314,340],[65,89],[224,247],
  [14,39],[131,153],[281,307],[181,207],
  [46,23],[331,354],[242,214],[149,173]
].map(pair=>Object.freeze(pair)));
export const ICON_GLOW_PALETTES=Object.freeze(ICON_GLOW_HUES.map(([a,b])=>Object.freeze([
  "hsl("+a+" 86% 64%)","hsl("+b+" 88% 59%)"
])));
export const ICON_GLOW_COLORS=Object.freeze(ICON_GLOW_PALETTES.map(pair=>pair[0]));
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const smooth=t=>{t=clamp(t);return t*t*(3-2*t);};
// Signed distance in presented CSS pixels, including rounded corners.
export function roundedSquareDistance(x,y,r,radius){
  const hw=r.width/2,hh=r.height/2,cr=clamp(radius,0,Math.min(hw,hh));
  const qx=Math.abs(x-r.left-hw)-hw+cr,qy=Math.abs(y-r.top-hh)-hh+cr;
  return Math.hypot(Math.max(qx,0),Math.max(qy,0))+Math.min(Math.max(qx,qy),0)-cr;
}
export function iconGlowAt(x,y,tile,icon,radius){
  if(!(tile.width>0&&tile.height>0&&icon.width>0&&icon.height>0))return 0;
  const distance=roundedSquareDistance(x,y,tile,radius);
  if(distance>=0)return 0;
  const dx=Math.abs(x-icon.left-icon.width/2),dy=Math.abs(y-icon.top-icon.height/2);
  const halfX=icon.width/2,halfY=icon.height/2;
  const outside=Math.max(dx-halfX,dy-halfY,0);
  const rim=Math.max(1,Math.min((tile.width-icon.width)/2,(tile.height-icon.height)/2));
  const proximity=1-smooth(outside/rim);
  const inside=Math.min(halfX-dx,halfY-dy);
  // A continuous, steep shoulder inside the bounding box avoids a
  // discontinuous flash at its edge while still giving it a bright core.
  const boost=.27*smooth(inside/(Math.min(halfX,halfY)*.20))+
    .16*smooth(inside/(Math.min(halfX,halfY)*.65));
  // The outer ramp begins at the actual rounded perimeter; entering the
  // 49% icon rectangle adds a distinct bright core, not a tile-wide tint.
  const edge=smooth(-distance/Math.max(1,rim*.3));
  return clamp(edge*(.12+.45*proximity+boost));
}
export function mountStudioIconGlow(root){
  if(!root||document.body.dataset.studioPreview!=="landing-page")return;
  let entries=[],pointer=null,frame=0,active=null;
  const set=(tile,name,value)=>{if(tile.style.getPropertyValue(name)!==value)tile.style.setProperty(name,value);};
  function clear(){if(active){set(active.tile,"--studio-icon-glow","0");active=null;}}
  function refresh(){
    entries=[...root.querySelectorAll(".cta6-tile--icon")].map((tile,index)=>{
      const img=tile.querySelector("img.cta6-icon");if(!img)return null;
      let layer=tile.querySelector(".studio-icon-glow");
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
        for(const kind of ["shape","specular"]){
          const face=document.createElement("span");face.className="studio-icon-glow-mask studio-icon-glow-"+kind;
          layer.append(face);
        }
        tile.append(layer);
      }
      const [primary,secondary]=ICON_GLOW_PALETTES[index%ICON_GLOW_PALETTES.length];
      set(tile,"--studio-icon-color",primary);
      set(tile,"--studio-icon-color-secondary",secondary);
      return {tile,img,layer};
    }).filter(Boolean);
  }
  // Module runs after the shared mosaic may have populated; observe only
  // direct mosaic children, not renderer-owned styles or our accent layers.
  refresh();
  const observer=new MutationObserver(refresh);observer.observe(root,{childList:true});
  function tick(){
    frame=0;
    if(!pointer||document.hidden){clear();return;}
    const {x,y}=pointer;
    const hit=document.elementFromPoint(x,y);
    if(!hit||hit.closest("#studio-preview-sidebar,#studio-preview-toggle,#global-menu,.cta6-bottom-action,#public-menu-panel")){
      clear();return;
    }
    let best=null,value=0,iconRect=null;
    for(const entry of entries){
      const rect=entry.tile.getBoundingClientRect();
      if(x<=rect.left||x>=rect.right||y<=rect.top||y>=rect.bottom)continue;
      const style=getComputedStyle(entry.tile);
      const alpha=Number(style.opacity)*Number(style.getPropertyValue("--public-icon-spatial-alpha")||1);
      if(alpha<.025)continue;
      const radius=parseFloat(style.borderTopLeftRadius)||0;
      const scaledRadius=radius*rect.width/Math.max(1,entry.tile.offsetWidth);
      const ir=entry.img.getBoundingClientRect();
      const power=iconGlowAt(x,y,rect,ir,scaledRadius);
      if(power>value){best=entry;value=power;iconRect=ir;}
    }
    if(active!==best){clear();active=best;}
    if(active){
      // All radii are proportional to the icon geometry; the sharp face
      // remains on the exact SVG outline, not a blurred duplicate.
      const localX=clamp((x-iconRect.left)/iconRect.width),localY=clamp((y-iconRect.top)/iconRect.height);
      const inner=Math.min(localX,1-localX,localY,1-localY);
      set(active.tile,"--studio-icon-glow",value.toFixed(4));
      set(active.tile,"--studio-glow-inner",smooth(inner/.30).toFixed(4));
      set(active.tile,"--studio-glow-x",(localX*100).toFixed(1)+"%");
      set(active.tile,"--studio-glow-y",(localY*100).toFixed(1)+"%");
      set(active.tile,"--studio-glow-unit",Math.max(.25,active.img.offsetWidth/40).toFixed(3)+"px");
    }
    // The squares move even under a stationary cursor. Continue sampling
    // presented transforms while the pointer is on the page.
    frame=requestAnimationFrame(tick);
  }
  function move(event){
    if(event.pointerType==="touch")return;
    pointer={x:event.clientX,y:event.clientY};
    if(!frame)frame=requestAnimationFrame(tick);
  }
  function leave(){pointer=null;if(frame)cancelAnimationFrame(frame);frame=0;clear();}
  window.addEventListener("pointermove",move,{passive:true});
  window.addEventListener("pointerout",event=>{if(!event.relatedTarget)leave();},{passive:true});
  window.addEventListener("blur",leave);
  window.addEventListener("pointercancel",leave,{passive:true});
  document.addEventListener("visibilitychange",()=>{if(document.hidden)leave();});
}
if(typeof document!=="undefined"&&document.body?.dataset.studioPreview==="landing-page")mountStudioIconGlow(document.getElementById("cta6-mosaic"));
