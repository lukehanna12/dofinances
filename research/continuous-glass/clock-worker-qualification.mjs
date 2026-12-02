// Compare the actual production module worker with its synchronous entry point.
export async function qualifyClockWorker(base="/assets/home-dashboard/"){
 const {prepareClockEntry}=await import(base+"dashboard-clock-geometry-pack.js");
 const {homeClockPlacement,clockReferenceSize}=await import(base+"dashboard-home-clock-vector.js");
 const worker=new Worker(base+"dashboard-clock-geometry-worker.js",{type:"module"});
 let id=0,words=0,cases=0,placements=0;
 const samples=[];
 try{
  for(const [text,detail,sizes] of [["See Projects",false,[19.8178,24,27.75,28,33.464,39.375,63]],["DoFinances",false,[25,63]],["Projects",false,[63]],["Hidden Functions",true,[63]],["Protocol\nMonitor Pruner",true,[63]]]){
   for(const size of sizes){
    const style={fontFamily:"system-ui, -apple-system, BlinkMacSystemFont, sans-serif",fontStyle:"normal",fontWeight:detail?"700":"550",fontKerning:"auto",direction:"ltr",fontSize:size+"px",letterSpacing:(-.035*size)+"px"};
    const job={id:++id,text,detail,style,referenceSize:clockReferenceSize(style,text),slot:1024,limit:3*24576*48};
    const sync=prepareClockEntry(job);
    const result=await new Promise((resolve,reject)=>{
     worker.onmessage=e=>resolve(e.data);worker.onerror=e=>reject(Error(e.message));worker.postMessage(job);
    });
    if(result.error||result.id!==job.id)throw Error("Worker qualification: "+JSON.stringify(result));
    const async=result.entry;
    if(sync.model.referenceFallback||async.model.referenceFallback)throw Error("Unexpected fallback: "+text+" "+size);
    if(JSON.stringify(sync.model)!==JSON.stringify(async.model)||sync.packed.length!==async.packed.length)throw Error("Placement metadata mismatch: "+text+" "+size);
    const a=new Uint32Array(sync.packed.buffer),b=new Uint32Array(async.packed.buffer);
    for(let i=0;i<a.length;i++)if(a[i]!==b[i])throw Error("Packed word mismatch: "+text+" "+size+" "+i);
    for(const dpr of [1,2,3]){
     const height=Math.ceil(size*1.12*dpr*(detail?text.split("\n").length:1));
     if(JSON.stringify(homeClockPlacement(sync.model,text,style,height,dpr))!==JSON.stringify(homeClockPlacement(async.model,text,style,height,dpr)))throw Error("Placement mismatch");
     placements++;
    }
    words+=a.length;cases++;samples.push({text,size,words:a.length});
   }
  }
  return {cases,words,placements,samples};
 }finally{worker.terminate();}
}
