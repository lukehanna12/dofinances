import test from "node:test";
import assert from "node:assert/strict";
import {createChangedFloatWriter} from "../sites/_apex/assets/home-dashboard/dashboard-gpu-uploads.js";

test("GPU upload suppression preserves the exact original float bit patterns",()=>{
 const calls=[],gpu=new WeakMap();
 const queue={writeBuffer(buffer,offset,data,start,count){
  const copy=new Uint32Array(data.buffer,data.byteOffset,data.length).slice(start,start+count);
  let dest=gpu.get(buffer);if(!dest){dest=new Uint32Array(data.length);gpu.set(buffer,dest);}
  dest.set(copy,offset/4);calls.push([offset,start,count]);
 }};
 const writer=createChangedFloatWriter(queue),buffer={},replacement={};
 const data=new Float32Array([1,2,3,4,5,6]);
 writer.write(buffer,data);writer.write(buffer,data);
 assert.deepEqual(calls,[[0,0,6]]);
 data[2]=-0;data[3]=Math.fround(.1);writer.write(buffer,data);
 assert.deepEqual(calls[1],[8,2,2]);
 assert.deepEqual(gpu.get(buffer),new Uint32Array(data.buffer));
 data[2]=0;writer.write(buffer,data);
 assert.deepEqual(calls[2],[8,2,1]);
 const bits=new Uint32Array(data.buffer);bits[4]=0x7fc00001;writer.write(buffer,data);
 bits[4]=0x7fc00002;writer.write(buffer,data);
 assert.deepEqual(gpu.get(buffer),bits);
 writer.write(replacement,data);
 assert.deepEqual(calls.at(-1),[0,0,6]);
 assert.equal(writer.stats().skipped,1);
 assert.ok(writer.stats().avoidedBytes>0);
});
