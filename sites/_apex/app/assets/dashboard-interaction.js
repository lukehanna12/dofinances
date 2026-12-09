/*
 * Browser-only interaction dynamics for the isolated Dashboard preview.
 * NOT a recovered Apple Glass input/response law. Static SDF/LOD shader
 * equations are kept separate from these reversible, bounded effects.
 * Pure functions: no DOM, timers, network, or native-provider dependency.
 */
export const TILE_FLOATS=20;
const clamp=(v,min,max)=>Math.min(max,Math.max(min,v));
const finite=v=>Number.isFinite(v)?v:0;
const makeState=()=>({
  hover:0,hoverVelocity:0,press:0,pressVelocity:0,
  x:0,y:0,vx:0,vy:0
});
function spring(value,velocity,target,dt,rate){
  const offset=value-target;
  const j=velocity+rate*offset;
  const decay=Math.exp(-rate*dt);
  return [target+(offset+j*dt)*decay,(velocity-rate*j*dt)*decay];
}
export function createInteractionController(){
  let bounds=[],state=[],inert=new Uint8Array(0),focus=-1,pressed=false,px=-1,py=-1,hasPointer=false;
  // A release must not turn into a second long-lived exposure.
  // Keep the original active spring; after exit use a short, wall-clock
  // monotone envelope for the pointer-light AND its UV perturbation.
  function setFocus(next){
    if(next===focus)return;
    const outgoing=state[focus];
    if(outgoing){
      outgoing.hoverVelocity=Math.min(0,outgoing.hoverVelocity);

    }
    focus=next;pressed=false;
    // Re-entry is a new light input, not the continuation of an exit
    // derivative. Never let the fast outgoing envelope delay the rise.
    const incoming=state[focus];
    if(incoming)incoming.hoverVelocity=Math.max(0,incoming.hoverVelocity);
  }
  function hit(x,y){
    for(let i=bounds.length-1;i>=0;i--){
      if(inert[i])continue;
      const b=bounds[i];
      if(x>=b[0]&&x<=b[0]+b[2]&&y>=b[1]&&y<=b[1]+b[3])return i;
    }
    return -1;
  }
  function configure(rects){
    const previous=state;
    inert=new Uint8Array(rects.length);
    bounds=rects.map(b=>{
      if(!Array.isArray(b)||b.length!==4||b.some(v=>!Number.isFinite(v)))
        throw new TypeError("Four finite tile bounds required");
      return [...b];
    });
    state=bounds.map((b,i)=>{
      const v=previous[i]||makeState();
      if(!previous[i]){v.x=b[2]*.5;v.y=b[3]*.5;}
      return v;
    });
    setFocus(hasPointer?hit(px,py):-1);
  }
  // Update moving GPU hit regions without rebuilding the hover springs.
  function retargetRects(data,cornerInert=null){
    if(!(data instanceof Float32Array)||data.length!==bounds.length*TILE_FLOATS)
      throw new TypeError("Translated 20-float tile data required");
    if(cornerInert!==null&&(!(cornerInert instanceof Uint8Array)||cornerInert.length!==bounds.length))
      throw new TypeError("Full-length corner-only hit mask required");
    // Never disable entire edge columns. Only the renderer's effectively
    // invisible upper/lower corner portions may opt out of hit-testing.
    inert=cornerInert||new Uint8Array(bounds.length);
    for(let i=0;i<bounds.length;i++){
      const p=i*TILE_FLOATS,b=bounds[i];
      b[0]=data[p];b[1]=data[p+1];b[2]=data[p+2];b[3]=data[p+3];
    }
    setFocus(hasPointer?hit(px,py):-1);
  }
  function move(x,y){
    if(!Number.isFinite(x)||!Number.isFinite(y)){clear();return -1;}
    const previous=focus, oldX=px, oldY=py;
    px=x;py=y;hasPointer=true;setFocus(hit(px,py));
    if(focus>=0){
      const b=bounds[focus],s=state[focus];
      if(previous===focus && Number.isFinite(oldX) && Number.isFinite(oldY)){
        s.vx=clamp(s.vx+(x-oldX)/Math.max(1,b[2])*3,-1,1);
        s.vy=clamp(s.vy+(y-oldY)/Math.max(1,b[3])*3,-1,1);
      }
    }
    return focus;
  }
  function setPressed(value){pressed=!!value && focus>=0;}
  function clear(){hasPointer=false;setFocus(-1);pressed=false;px=-1;py=-1;}
  function advance(seconds,reducedMotion=false){
    const elapsed=Math.max(0,finite(seconds));
    const dt=clamp(elapsed,0,0.05);
    let changing=false;
    for(let i=0;i<state.length;i++){
      const s=state[i],b=bounds[i],hoverTarget=i===focus?1:0;
      const pressTarget=i===focus&&pressed?1:0;
      if(reducedMotion){
        s.hover=hoverTarget;s.press=pressTarget;
        s.hoverVelocity=0;s.pressVelocity=0;s.vx=0;s.vy=0;
      }else{
        if(hoverTarget){
          [s.hover,s.hoverVelocity]=spring(s.hover,s.hoverVelocity,1,dt,26);
        }else{
          // Unlike the old 18/s spring, the exit has no delayed shoulder
          // or frame-rate-dependent tail. 45/s reaches <1% in 103ms and
          // is exactly dark by 154ms, even after a skipped GPU frame.
          s.hover=Math.max(0,s.hover)*Math.exp(-45*elapsed);
          if(s.hover<=.001)s.hover=0;
          s.hoverVelocity=-45*s.hover;
        }
        [s.press,s.pressVelocity]=spring(s.press,s.pressVelocity,pressTarget,dt,pressTarget?34:23);
        s.hover=clamp(s.hover,-0.01,1.01);
        s.press=clamp(s.press,-0.01,1.01);
        const decay=Math.exp(-14*(hoverTarget?dt:elapsed));s.vx*=decay;s.vy*=decay;
      }
      // Return the local hotspot toward rest DURING exit, rather than
      // pinning a visible light at the trailing edge. For a square the
      // maximum logarithmic Gaussian gain during 12/s recentering is
      // 37.5/s (two corner axes, radius >= .8*side), less than the 45/s
      // attenuation. Thus no pixel's authored light can rise on exit.
      // A real click retains its separate press spring.
      if(!pressTarget&&Math.abs(s.press)<=.0007&&Math.abs(s.pressVelocity)<=.001){
        s.press=0;s.pressVelocity=0;
      }
      const dark=!hoverTarget&&s.hover===0&&s.press===0;
      const targetX=hoverTarget?clamp(px-b[0],0,b[2]):b[2]*.5;
      const targetY=hoverTarget?clamp(py-b[1],0,b[3]):b[3]*.5;
      const follow=reducedMotion||dark?1:hoverTarget?1-Math.exp(-25*dt):1-Math.exp(-12*elapsed);
      if(dark){s.vx=0;s.vy=0;}
      s.x+=(targetX-s.x)*follow;s.y+=(targetY-s.y)*follow;
      if(Math.abs(s.hover-hoverTarget)>0.0007 ||
         Math.abs(s.press-pressTarget)>0.0007 ||
         Math.abs(s.hoverVelocity)+Math.abs(s.pressVelocity)>0.001 ||
         Math.abs(s.vx)+Math.abs(s.vy)>0.001 ||
         Math.abs(s.x-targetX)+Math.abs(s.y-targetY)>0.08)changing=true;
    }
    return changing;
  }
  function writeTo(data){
    if(!(data instanceof Float32Array)||data.length!==state.length*TILE_FLOATS)
      throw new TypeError("Full tile buffer with 20 floats per tile required");
    for(let i=0;i<state.length;i++){
      const s=state[i],p=i*TILE_FLOATS+12;
      data[p]=clamp(s.hover,0,1);data[p+1]=clamp(s.press,0,1);
      data[p+2]=s.x;data[p+3]=s.y;
      data[p+4]=s.vx;data[p+5]=s.vy;
      // motion.z (compositor opacity) and motion.w (dismissal progress)
      // belong to the renderer. Resetting them here made the route glass
      // pass fully transparent even though the GPU device was "ready".
    }
  }
  return {
    configure,retargetRects,move,setPressed,clear,advance,writeTo,
    get focusedTile(){return focus;},
    get isPressed(){return pressed;},
    get count(){return state.length;},
    snapshot(){return state.map(s=>({...s}));}
  };
}
