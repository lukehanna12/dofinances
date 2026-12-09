import test from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,readFileSync,writeFileSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {studioGlowSurface,studioIconGlow} from "../studio/previews/studio-landing-controls.mjs";
import * as sourceGlow from "../sites/_apex/assets/public-home-icon-glow.js";
import * as sourceSurface from "../sites/_apex/assets/public-home-glow-surface.js";

// Both deployed landing builds use the Studio transformation. Exercise
// those exact optical equations as well as the canonical source module.
test("Departing icon light cannot reignite during a slow sweep or skipped worker frames",async()=>{
 const dir=mkdtempSync(join(tmpdir(),"icon-release-"));
 try{
  const surface=studioGlowSurface(readFileSync(new URL("../sites/_apex/assets/public-home-glow-surface.js",import.meta.url),"utf8"));
  const glow=studioIconGlow(readFileSync(new URL("../sites/_apex/assets/public-home-icon-glow.js",import.meta.url),"utf8"))
    .replace(/^import .*$/gm,"").replace(/^export \{.*$/gm,"");
  writeFileSync(join(dir,"surface.mjs"),surface);writeFileSync(join(dir,"focus.mjs"),glow);
  const builtSurface=await import(pathToFileURL(join(dir,"surface.mjs")));
  const builtGlow=await import(pathToFileURL(join(dir,"focus.mjs")));
  for(const [label,g,s] of [["source",sourceGlow,sourceSurface],["promoted and Studio",builtGlow,builtSurface]]){
   const tile={left:0,top:0,width:100,height:100},icon={left:15,top:15,width:70,height:70};
   const mesh=s.buildOpticalMesh([[.2,.5,.8,.5],[.5,.2,.5,.8]],.17,[[.5,.7,.9],[.9,.4,.7]],[50,50,90,80,70,40,75,70,50,60]);
   const make=()=>({...mesh,values:new Float32Array(mesh.peak.length),uniformStrength:0,perimeterStrength:0,ready:true,maximum:0,time:0,size:43});
   for(const [duration,angle] of [[600,0],[1200,0],[1800,Math.PI/2],[2400,Math.PI/4]]){
    const state=make(),reach=g.glowInteractionRect(tile).width/2;
    let power=0,oldTarget=0,focus=null,previous=null,releases=0,checks=0,peakPower=0,seenLive=false;
    const extent=reach+10;
    for(let t=0;t<=duration+3200;t+=20){
     const offset=-extent+2*extent*t/duration;
     const x=50+offset*Math.cos(angle),y=50+offset*Math.sin(angle);
     const target=g.iconGlowAt(x,y,tile,icon,17);
     power=g.advanceGlowDisplay(power,oldTarget,target,20);oldTarget=target;peakPower=Math.max(peakPower,power);
     if(target>0){
      seenLive=true;const next=g.glowFocusGeometry(x,y,tile,icon);
      next.core=g.glowCoreDistance(x,y,tile,17)<=0?1:0;
      if(!focus)focus=next;
      else for(const k of Object.keys(next))focus[k]=k==="core"?next[k]:focus[k]+(next[k]-focus[k])*(-Math.expm1(-20/42));
      focus.freeRelease=false;
     }else focus=g.releaseGlowFocus(focus,power);
     // Deliberately skip a subset of worker input frames. The actual
     // release boundary must not brighten the last completed field.
     if(t%60!==0&&target>0&&t>duration*.7)continue;
     s.renderSurfaceLight(state,power,target,focus,1000+t);
     const f=s.sampleOpticalPresentation(state,43,true);
     if(seenLive&&target===0&&previous&&power>0){
      releases++;for(let j=0;j<f.rendered.length;j++){
       assert.ok(f.rendered[j]<=previous[j]+1e-6,label+" RGB rebound at "+duration+"ms, frame "+t+" channel "+j+" rise "+(f.rendered[j]-previous[j]));checks++;
      }
     }
     previous=f.rendered;
    }
    assert.ok(peakPower>.97,label+" original full illumination");
    assert.ok(releases>20&&checks>10000,label+" exercised actual release");
    assert.equal(state.maximum,0,label+" exact final darkness");
   }
   // A real second exposure is still allowed, not suppressed by a latch.
   const state=make(),edge={...g.glowFocusGeometry(136,50,tile,icon),freeRelease:false};
   s.renderSurfaceLight(state,.7,.2,edge,1000);
   const first=s.sampleOpticalPresentation(state,43,true).rendered;
   const retained=g.releaseGlowFocus({...edge},.68);
   assert.equal(retained.sourceX,edge.sourceX);
   s.renderSurfaceLight(state,.68,0,retained,1060);
   const fading=s.sampleOpticalPresentation(state,43,true).rendered;
   assert.ok(fading.every((v,i)=>v<=first[i]+1e-6));
   s.renderSurfaceLight(state,1,1,{sourceX:.5,sourceY:.5,proximity:1,core:1,freeRelease:false},1200);
   const lit=s.sampleOpticalPresentation(state,43,true).rendered;
   assert.ok(lit.some((v,i)=>v>fading[i]+.1),label+" genuine reentry restores light");
   assert.equal(g.releaseGlowFocus(retained,0).sourceX,.5,label+" neutral reset only in darkness");
  }
 }finally{rmSync(dir,{recursive:true,force:true});}
});
