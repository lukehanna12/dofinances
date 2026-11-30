/* Byte-exact GPU upload deduplication. No quantization or tolerance:
 * signed zero, subnormals and all IEEE-754 bit patterns are retained. */
export function createChangedFloatWriter(queue){
 const snapshots=new WeakMap();
 let writes=0,skipped=0,bytes=0,avoidedBytes=0;
 function write(buffer,data){
  if(!(data instanceof Float32Array))throw TypeError("Expected float32 GPU lanes");
  if(!data.length)return;
  const current=new Uint32Array(data.buffer,data.byteOffset,data.length);
  let previous=snapshots.get(buffer),first=0,last=data.length-1;
  if(previous?.length===current.length){
   while(first<current.length&&current[first]===previous[first])first++;
   if(first===current.length){skipped++;avoidedBytes+=data.byteLength;return;}
   while(last>first&&current[last]===previous[last])last--;
  }else previous=new Uint32Array(current.length);
  const count=last-first+1;
  queue.writeBuffer(buffer,first*4,data,first,count);
  previous.set(current.subarray(first,last+1),first);snapshots.set(buffer,previous);
  writes++;bytes+=count*4;avoidedBytes+=data.byteLength-count*4;
 }
 return {write,stats(){return {writes,skipped,bytes,avoidedBytes};}};
}
