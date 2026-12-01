// Studio-only optical accent. The original glass silhouette remains owned
// by WebGPU; this masked SVG accent rides the same animated DOM tile.
export const ICON_GLOW_COLORS=Object.freeze([
  "#ff506f","#ffac52","#55e5c2","#b39aff",
  "#4bc7ff","#f476de","#e0e957","#7294ff",
  "#ff805a","#79f0a0","#dd85ff","#5df0f5",
  "#ffc86a","#ff78a8","#a0b3ff","#46d5a0"
]);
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
  const boost=inside>=0?.27+.16*smooth(inside/(Math.min(halfX,halfY)*.65)):0;
  // The outer ramp begins at the actual rounded perimeter; entering the
  // 49% icon rectangle adds a distinct bright core, not a tile-wide tint.
  const edge=smooth(-distance/Math.max(1,rim*.3));
  return clamp(edge*(.12+.45*proximity+boost));
}
export function mountStudioIconGlow(root){
  if(!root||document.body.dataset.studioPreview!=="landing-page")return;
  let entries=[],pointer=null,frame=0,active=null;
  function clear(){if(active){active.tile.style.setProperty("--studio-icon-glow","0");active=null;}}
  function refresh(){
    entries=[...root.querySelectorAll(".cta6-tile--icon")].map((tile,index)=>{
      const img=tile.querySelector("img.cta6-icon");if(!img)return null;
      let layer=tile.querySelector(".studio-icon-glow");
      if(!layer){
        layer=document.createElement("span");layer.className="studio-icon-glow";
        layer.setAttribute("aria-hidden","true");
        const mask=document.createElement("span");mask.className="studio-icon-glow-shape";
        mask.style.setProperty("--studio-icon-mask","url("+JSON.stringify(img.getAttribute("src"))+")");
        layer.append(mask);tile.append(layer);
      }
      tile.style.setProperty("--studio-icon-color",ICON_GLOW_COLORS[index%ICON_GLOW_COLORS.length]);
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
    let best=null,value=0;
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
      if(power>value){best=entry;value=power;}
    }
    if(active!==best){clear();active=best;}
    if(active){
      active.tile.style.setProperty("--studio-icon-glow",value.toFixed(4));
      // Scale the halo with the source icon, including responsive sizes.
      active.tile.style.setProperty("--studio-glow-unit",Math.max(1,active.img.offsetWidth/40).toFixed(3)+"px");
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
