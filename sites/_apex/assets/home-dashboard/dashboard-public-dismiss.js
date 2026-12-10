/* The macOS 26 X-close optical dissipation fallback.
 * Native-only investigation of NotificationCenter.app confirms a dismissal
 * action and opacity/transition interfaces but NOT their exact curve.
 * The binary/Assets.car expose no poof/smoke asset; public CGWindow alpha
 * remains 1 and an 18s SwiftUI trace had no data. These observations do NOT
 * rule out private compositor effects. User prohibits screen capture.
 *
 * Authored browser approximation: remove the old fake gray smoke and instead
 * lose coherence inside each refracting tile, locally and simultaneously.
 * Do not confuse X-close with a swipe or timed banner expiry.
 */
export const DISMISS_MS=440;
// The cold wordmark follows the exact dismissal time domain in reverse.
// A null entry clock represents the first, fully dissolved GPU frame.
export function clockEntryDismissElapsed(elapsed,reducedMotion=false){
  if(reducedMotion)return 0;
  if(elapsed===null)return DISMISS_MS;
  if(!Number.isFinite(elapsed))throw new RangeError("Invalid clock entrance time");
  return Math.max(0,Math.min(DISMISS_MS,DISMISS_MS-elapsed));
}
const clamp01=v=>Math.max(0,Math.min(1,v));
const ease=v=>{const t=clamp01(v);return t*t*(3-2*t)};
export function tileDismissProgress(ms,row,col){
  if(!Number.isFinite(ms)||!Number.isInteger(row)||row<0||row>6||
    !Number.isInteger(col)||col<0||col>10)
    throw new RangeError("Invalid dismissal time or lattice location");
  const delay=((row*7+col*3)%5)*3; // 0-12ms, no diagonal wipe
  return clamp01((ms-delay)/(DISMISS_MS-delay));
}
export function tileDismissIconOpacity(p){
  if(!Number.isFinite(p))throw new RangeError("Invalid progress");
  return 1-ease((clamp01(p)-0.08)/0.74);
}
export function tileDismissScale(p){
  if(!Number.isFinite(p))throw new RangeError("Invalid progress");
  const t=ease(clamp01(p));return {x:1+0.085*t,y:1+0.065*t};
}
export function tileDismissDrift(p,row,col,x,width,viewport,dpr=1){
  if(!Number.isFinite(p)||!Number.isInteger(row)||row<0||row>6||
    !Number.isInteger(col)||col<0||col>10||
    !Number.isFinite(x)||!Number.isFinite(width)||width<=0||
    !Number.isFinite(viewport)||viewport<=0||
    !Number.isFinite(dpr)||dpr<=0)
    throw new RangeError("Invalid tile geometry");
  const t=ease(clamp01(p));
  if(t===0)return {x:0,y:0};
  return {x:((col-5)/5)*0.9*t,y:-1.15*t};
}
export function tileDismissBlur(p){
  if(!Number.isFinite(p))throw new RangeError("Invalid progress");
  return 1.4*ease(clamp01(p));
}

// Streamed tracks have signed world columns and a possibly even mobile
// fade domain. Keep the original transfer on the eleven-column desktop;
// no clamped edge columns share a phase merely because the view is wide.
export function streamDismissProgress(ms,row,col,offset,count){
 if(!Number.isFinite(ms)||!Number.isInteger(row)||row<0||row>6||!Number.isInteger(col)||
    ![0,.5].includes(offset)||!Number.isInteger(count)||count<2)throw RangeError("Invalid streamed dismissal");
 const index=col+offset+(count-1)/2;
 const delay=(((row*7+Math.round(index)*3)%5+5)%5)*3;
 return clamp01((ms-delay)/(DISMISS_MS-delay));
}
export function streamDismissDrift(p,col,offset,count){
 if(!Number.isFinite(p)||!Number.isInteger(col)||![0,.5].includes(offset)||!Number.isInteger(count)||count<2)throw RangeError("Invalid streamed drift");
 const t=ease(clamp01(p)),x=Math.max(-1,Math.min(1,2*(col+offset)/(count-1)));
 if(t===0)return {x:0,y:0};
 return {x:x*.9*t,y:-1.15*t};
}
