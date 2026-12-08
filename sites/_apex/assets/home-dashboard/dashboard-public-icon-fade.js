/* Scene CSS-pixel geometry shared by GPU and fallback. */
const clamp01=v=>Math.max(0,Math.min(1,v));
// Keep touch and ultra-wide layouts; desktop switches at the actual
// full-size wordmark's fit limit, not a separate phone-only breakpoint.
export const HOME_CENTERED_QUERY="(any-pointer:coarse),(min-width:2560px)";
export const HOME_DESKTOP_LOGO_SIZE=157.5,HOME_DESKTOP_MARGIN=32,HOME_DESKTOP_CTA_WIDTH=150;
export function homeLogoBreakpoint(referenceWidth,fullSizeWidth=referenceWidth*HOME_DESKTOP_LOGO_SIZE/45){
  if(![referenceWidth,fullSizeWidth].every(v=>Number.isFinite(v)&&v>0))throw new RangeError("Positive measured wordmark widths required");
  // The original 45px extrapolation starts shrinking at this limit.
  // Also protect against optical-size variation in the actual desktop font.
  return Math.max(referenceWidth*HOME_DESKTOP_LOGO_SIZE/45,fullSizeWidth)+3*HOME_DESKTOP_MARGIN+HOME_DESKTOP_CTA_WIDTH;
}
export function homeCenteredLayout(width,breakpoint,forced=false){
  return forced||width<breakpoint;
}
const OLD_SHIFT=2.5*(950/11);
export const publicLogoOvalRadius=(width,referenceWidth)=>{
  if(!Number.isFinite(width)||!Number.isFinite(referenceWidth)||width<=0||referenceWidth<=0)throw new RangeError("Positive finite wordmark widths required");
  return 140*width/referenceWidth;
};
export function homeAperture({width,height,logoWidth,logoHeight,centered,margin=32,bottom=margin,feather=margin*2.5}){
  if(centered){
    const shift=Math.min(OLD_SHIFT,Math.max(0,height/2-logoHeight/2-12));
    return [width/2,height/2-shift,width/4,width*100/1280];
  }
  // The clear interior reaches the left and bottom scene edges; only the
  // top and right feather are visible. The feather is inside the margins.
  // Scale the original feather with the wordmark about its existing
  // bottom-left anchor. The left/bottom portion remains offscreen.
  return [logoWidth+margin+feather,height-bottom-logoHeight-feather,-feather,0];
}
export function apertureAlpha(x,y,a){
  if(a[2]<0){
    const s=-a[2],t=clamp01(Math.hypot(Math.max(0,x-(a[0]-s)),Math.max(0,a[1]+s-y))/s);
    return t*t*(3-2*t);
  }
  const t=clamp01(Math.hypot((x-a[0])/a[2],(y-a[1])/a[3]));
  return .48+.52*t*t;
}
let aperture=[0,0,320,100];
export const currentPublicLogoOvalRadius=()=>Math.abs(aperture[2]);
export const currentHomeAperture=()=>aperture;
// Independent alpha image for CSS-only browsers, using the same logical
// top/right feather (SVG gradients approximate the smoothstep).
function desktopMask(width,height,top,right,soft){
  const cx=right-soft,cy=top+soft;
  const ramp='<stop offset="0" stop-color="black"/><stop offset=".25" stop-color="#282828"/><stop offset=".5" stop-color="#808080"/><stop offset=".75" stop-color="#d7d7d7"/><stop offset="1" stop-color="white"/>';
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+width+'" height="'+height+'" viewBox="0 0 '+width+' '+height+'"><defs>'+
    '<linearGradient id="t" x1="0" y1="1" x2="0" y2="0">'+ramp+'</linearGradient>'+
    '<linearGradient id="r">'+ramp+'</linearGradient><radialGradient id="c">'+ramp+'</radialGradient>'+
    '<mask id="m" maskUnits="userSpaceOnUse" x="0" y="0" width="'+width+'" height="'+height+'">'+
    '<rect width="'+width+'" height="'+height+'" fill="white"/>'+
    '<rect x="0" y="'+cy+'" width="'+cx+'" height="'+Math.max(0,height-cy)+'" fill="black"/>'+
    '<rect x="0" y="'+top+'" width="'+cx+'" height="'+soft+'" fill="url(#t)"/>'+
    '<rect x="'+cx+'" y="'+cy+'" width="'+soft+'" height="'+Math.max(0,height-cy)+'" fill="url(#r)"/>'+
    '<svg x="'+cx+'" y="'+top+'" width="'+soft+'" height="'+soft+'" viewBox="0 0 1 1"><rect x="-1" y="0" width="2" height="2" fill="url(#c)"/></svg>'+
    '</mask></defs><rect width="'+width+'" height="'+height+'" fill="black" mask="url(#m)"/></svg>';
  return 'url("data:image/svg+xml,'+encodeURIComponent(svg)+'")';
}
export function observePublicLogoOval(){
  const title=document.getElementById("dashboard-title"),grid=document.getElementById("cta6-mosaic"),scene=title?.closest(".dashboard-home");
  if(!title||!grid||!scene)return;
  const media=matchMedia(HOME_CENTERED_QUERY),probe=document.createElement("span");
  Object.assign(probe.style,{position:"absolute",visibility:"hidden",pointerEvents:"none",display:"inline-block",width:"max-content",whiteSpace:"nowrap"});
  title.parentElement.append(probe);
  const studioClock=document.body.dataset.studioPreview==="landing-page"?
    document.querySelector("[data-studio-projects-clock]"):null;
  let previous="",lastInputs="",referenceKey="",referenceWidth=0,fullSizeWidth=0,breakpoint=0;
  let fallbackKey="";
  // GPU-ready Home never uses the CSS aperture mask. Keep its analytic
  // aperture current, but avoid generating a fresh SVG data URL on resize.
  function syncFallback(centered,next,width){
    if(centered||document.body.dataset.gpuScene==="ready"){
      if(grid.style.getPropertyValue("--public-desktop-aperture"))grid.style.removeProperty("--public-desktop-aperture");
      fallbackKey="";return;
    }
    const top=next[1]-(grid.getBoundingClientRect().top-scene.getBoundingClientRect().top);
    const h=grid.clientHeight,key=JSON.stringify([width,h,top,next[0],next[2]]);
    if(key!==fallbackKey){grid.style.setProperty("--public-desktop-aperture",desktopMask(width,h,top,next[0],-next[2]));fallbackKey=key;}
  }
  function update(force=false){
    const width=scene.clientWidth,height=scene.clientHeight;
    if(!width||!height)return;
    const style=getComputedStyle(title);
    const properties=["fontFamily","fontWeight","fontStyle","fontStretch","fontVariant","fontKerning","fontFeatureSettings","fontVariationSettings","textTransform"];
    const tracking=Number((parseFloat(style.letterSpacing)/parseFloat(style.fontSize)).toFixed(6));
    const referenceSpacing=(tracking*45)+"px";
    const fontKey=JSON.stringify([title.textContent,...properties.map(property=>style[property]),referenceSpacing]);
    // Cache font-only measurements across resize events. The probe is
    // independent of the responsive heading, so layout cannot oscillate.
    if(force||fontKey!==referenceKey){
      probe.textContent=title.textContent;
      for(const property of properties)probe.style[property]=style[property];
      probe.style.fontSize="45px";probe.style.letterSpacing=referenceSpacing;
      referenceWidth=probe.getBoundingClientRect().width;
      probe.style.fontSize=HOME_DESKTOP_LOGO_SIZE+"px";
      probe.style.letterSpacing=(tracking*HOME_DESKTOP_LOGO_SIZE)+"px";
      fullSizeWidth=probe.getBoundingClientRect().width;
      if(referenceWidth>0&&fullSizeWidth>0){
        breakpoint=homeLogoBreakpoint(referenceWidth,fullSizeWidth);
        referenceKey=fontKey;
        if(studioClock){
          // Reuse the existing font probe only when font metrics change.
          // Fit the former 320px logo, then grow the clock continuously to
          // 75% of its former desktop size (including its new rest scale).
          let minLogo=45*160/referenceWidth;
          for(let attempt=0;attempt<4;attempt++){
            probe.style.fontSize=minLogo+"px";
            probe.style.letterSpacing=(tracking*minLogo)+"px";
            const actual=probe.getBoundingClientRect().width;
            if(!(actual>0)||Math.abs(actual-160)<=.4)break;
            minLogo*=160/actual;
          }
          const minSize=minLogo*.5,maxSize=HOME_DESKTOP_LOGO_SIZE*.5*.75/1.039;
          const slope=(maxSize-minSize)/Math.max(1,breakpoint-320);
          const curve="clamp("+minSize+"px,calc("+(minSize-320*slope)+"px + "+(100*slope)+"vw),"+maxSize+"px)";
          if(studioClock.style.getPropertyValue("--studio-clock-size-curve")!==curve)
            studioClock.style.setProperty("--studio-clock-size-curve",curve);
        }
      }
    }
    if(!(referenceWidth>0&&fullSizeWidth>0&&breakpoint>0))return;
    const centered=homeCenteredLayout(width,breakpoint,media.matches);
    const layout=centered?"centered":"corner";
    // CSS, DOM measurements and GPU aperture consume one layout decision
    // in the same update, before measuring the new heading position.
    if(document.body.dataset.homeLayout!==layout)document.body.dataset.homeLayout=layout;
    if(document.body.dataset.homeLogoBreakpoint!==String(breakpoint))document.body.dataset.homeLogoBreakpoint=String(breakpoint);
    const margin=HOME_DESKTOP_MARGIN;
    const bottom=parseFloat(getComputedStyle(title.parentElement).paddingBottom)||margin;
    const inputs=()=>JSON.stringify([width,height,centered,grid.clientHeight,bottom,style.fontSize,style.width,style.height]);
    if(!force&&inputs()===lastInputs){syncFallback(centered,aperture,width);return;}
    const mobileBoost=studioClock?1+.10*clamp01((760-width)/440):1;
    let size=centered?45*(width/2*mobileBoost)/referenceWidth:HOME_DESKTOP_LOGO_SIZE;
    const applySize=value=>{const css=value+"px";if(document.body.style.getPropertyValue("--public-home-logo-size")!==css)document.body.style.setProperty("--public-home-logo-size",css);};
    const measuredWidth=()=>parseFloat(getComputedStyle(title).width)||title.offsetWidth;
    if(centered){
      // System fonts can change optical metrics with size, especially on
      // touch devices. Fit the real untransformed heading, not a 45px extrapolation.
      const target=width/2*mobileBoost,current=measuredWidth();
      if(Math.abs(current-target)<=.4)size=parseFloat(getComputedStyle(title).fontSize);
      else{
        for(let attempt=0;attempt<4;attempt++){
          applySize(size);
          const actual=measuredWidth();
          if(!(actual>0)||Math.abs(actual-target)<=.4)break;
          size*=target/actual;
        }
      }
    }
    applySize(size);
    const logoWidth=measuredWidth(),logoHeight=parseFloat(getComputedStyle(title).height)||title.offsetHeight;
    lastInputs=inputs();
    const next=homeAperture({width,height,logoWidth,logoHeight,centered,margin,bottom,feather:margin*size/63});
    if(studioClock&&centered){const t=clamp01((760-width)/280);next[1]+=.60*(950/11)*t*t*(3-2*t);}
    const key=JSON.stringify([next,grid.clientHeight]);
    if(previous===key){syncFallback(centered,next,width);return;}
    previous=key;aperture=next;
    if(centered){
      document.body.style.setProperty("--public-home-logo-shift",(height/2-next[1])+"px");
      grid.style.setProperty("--public-logo-oval-x",next[2]+"px");
      grid.style.setProperty("--public-logo-oval-y",next[3]+"px");
    }
    syncFallback(centered,next,width);
    window.dispatchEvent(new Event("dofinances:logo-oval-change"));
  }
  update();
  const onLayout=()=>update(),onFontOrText=()=>update(true);
  if(typeof ResizeObserver!=="undefined"){const ro=new ResizeObserver(onLayout);ro.observe(scene);ro.observe(title);ro.observe(grid);}
  if(media.addEventListener)media.addEventListener("change",onLayout);
  else media.addListener?.(onLayout);
  window.addEventListener("resize",onLayout,{passive:true});
  window.visualViewport?.addEventListener("resize",onLayout,{passive:true});
  new MutationObserver(onFontOrText).observe(title,{childList:true,characterData:true,subtree:true});
  // Restore the fallback aperture immediately if GPU presentation changes.
  new MutationObserver(()=>syncFallback(document.body.dataset.homeLayout==="centered",aperture,scene.clientWidth))
    .observe(document.body,{attributes:true,attributeFilter:["data-gpu-scene"]});
  document.fonts?.ready.then(onFontOrText);
  document.fonts?.addEventListener?.("loadingdone",onFontOrText);
}
export function publicIconSpatialAlpha(centerX,centerY,tileWidth,sceneWidth,sceneHeight,dpr=1,a=null){
  if([centerX,centerY,tileWidth,sceneWidth,sceneHeight,dpr].some(v=>!Number.isFinite(v))||tileWidth<=0||sceneWidth<=0||sceneHeight<=0||dpr<=0)throw new RangeError("Positive finite scene dimensions and finite coordinates required");
  const edge=.25+.75*clamp01(Math.min(centerX,sceneWidth-centerX)/Math.max(1,.75*tileWidth));
  const shape=a||[sceneWidth/dpr/2,sceneHeight/dpr/2-OLD_SHIFT,sceneWidth/dpr/4,sceneWidth/dpr*100/1280];
  return edge*apertureAlpha(centerX/dpr,centerY/dpr,shape);
}
