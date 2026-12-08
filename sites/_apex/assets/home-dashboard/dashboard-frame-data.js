// Exact GPU storage change tracking. Compare IEEE-754 bits, not tolerances.
export function createStorageWriter(queue,{mergeGap=8,maxRanges=8}={}){
 const previous=new WeakMap();
 const stats={writes:0,bytes:0,skipped:0,partial:0};
 function write(buffer,data){
  const words=new Uint32Array(data.buffer,data.byteOffset,data.byteLength/4);
  let old=previous.get(buffer);
  const send=(start,end)=>{
   queue.writeBuffer(buffer,start*4,words,start,end-start);
   stats.writes++;stats.bytes+=(end-start)*4;
  };
  if(!words.length)return;
  if(!old||old.length!==words.length){send(0,words.length);previous.set(buffer,words.slice());return;}
  const ranges=[];
  let start=-1,end=-1;
  for(let i=0;i<words.length;i++){
   if(words[i]===old[i])continue;
   if(start<0){start=i;end=i+1;}
   else if(i-end<=mergeGap)end=i+1;
   else{ranges.push([start,end]);start=i;end=i+1;}
  }
  if(start>=0)ranges.push([start,end]);
  if(!ranges.length){stats.skipped++;return;}
  const changed=ranges.reduce((n,[a,b])=>n+b-a,0);
  if(ranges.length>maxRanges||changed>=words.length*.75)send(0,words.length);
  else{for(const [a,b] of ranges)send(a,b);stats.partial++;}
  old.set(words);
 }
 return {write,stats:()=>({...stats})};
}
// Numeric dependency records reuse their storage and preserve source identity.
export function createCaptureDependencies(initialCapacity=128){
 let current=new Float64Array(initialCapacity),previous=new Float64Array(initialCapacity),length=0,priorLength=-1;
 function grow(size){if(size<=current.length)return;const next=new Float64Array(Math.max(size,current.length*2,1));next.set(current);current=next;}
 return {
  begin(){length=0;},
  add(value){grow(length+1);current[length++]=value;},
  addRange(data,start,end){grow(length+end-start);for(let i=start;i<end;i++)current[length++]=data[i];},
  invalidate(){priorLength=-1;},
  changed(){
   let changed=length!==priorLength;
   if(!changed)for(let i=0;i<length;i++)if(!Object.is(current[i],previous[i])){changed=true;break;}
   if(changed){[current,previous]=[previous,current];priorLength=length;}
   return changed;
  }
 };
}
