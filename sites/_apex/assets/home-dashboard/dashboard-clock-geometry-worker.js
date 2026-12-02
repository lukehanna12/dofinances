import {prepareClockEntry} from "./dashboard-clock-geometry-pack.js";
self.onmessage=({data:job})=>{
 try{const entry=prepareClockEntry(job);self.postMessage({id:job.id,entry},[entry.packed.buffer]);}
 catch(error){self.postMessage({id:job.id,error:String(error)});}
};
