// Descriptor generation only. This is not a browser/WebGPU benchmark.
import {performance} from "node:perf_hooks";
import {createMosaicArrangement,createMosaicWindow,trackLayout} from "../sites/_apex/assets/home-dashboard/dashboard-mosaic-stream.js";
const ids=Array.from({length:15},(_,i)=>"project-"+i);
const percentile=(a,p)=>[...a].sort((a,b)=>a-b)[Math.ceil(a.length*p)-1];
for(const [width,height,mobile] of [[375,768,true],[390,800,true],[414,850,true],[820,1100,true],[390,800,false],[1280,900,false],[3840,2160,false]]){
  const layout=trackLayout(width,{mobile}),cold=[],frames=[];
  for(let i=0;i<200;i++){
    const t=performance.now();
    createMosaicWindow(createMosaicArrangement(ids,{seed:i})).update(layout,height,0);
    cold.push(performance.now()-t);
  }
  const p=createMosaicArrangement(ids),window=createMosaicWindow(p);
  let max=0,total=0,reused=0;
  for(let i=0;i<6000;i++){
    const t=performance.now(),f=window.update(layout,height,i/60);
    frames.push(performance.now()-t);max=Math.max(max,f.visible.length);total+=f.visible.length;reused+=f.retained.length;
  }
  console.log(JSON.stringify({width,height,mobile,square:layout.square,scale:layout.scale,snap:layout.edgeCut,tracks:layout.visible.count,
    coldP95ms:percentile(cold,.95),frameP95ms:percentile(frames,.95),maxInstances:max,avgInstances:total/6000,
    retainedFraction:reused/total,window:window.stats(),cache:p.stats()}));
}
