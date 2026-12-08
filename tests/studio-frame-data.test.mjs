import test from "node:test";
import assert from "node:assert/strict";
import {createStorageWriter,createCaptureDependencies} from "../sites/_apex/assets/home-dashboard/dashboard-frame-data.js";
test("storage uploads preserve exact bits, skip identical frames and write changed ranges only",()=>{
 const calls=[],buffer={},target=new Uint32Array(64);
 const writer=createStorageWriter({writeBuffer(b,offset,data,start,size){assert.equal(b,buffer);calls.push([offset,size]);target.set(data.subarray(start,start+size),offset/4);}});
 const data=new Float32Array(64),bits=new Uint32Array(data.buffer);
 writer.write(buffer,data);writer.write(buffer,data);assert.equal(calls.length,1);
 bits[7]=0x80000000;bits[33]=0x7fc00001;writer.write(buffer,data);
 assert.deepEqual(calls.slice(1),[[28,1],[132,1]]);assert.deepEqual(target,bits);
 bits[33]=0x7fc00002;writer.write(buffer,data);assert.deepEqual(target,bits);
 assert.equal(writer.stats().skipped,1);assert.equal(writer.stats().partial,2);
});
test("capture dependencies distinguish slot, revision and numeric lanes and invalidate explicitly",()=>{
 const dep=createCaptureDependencies(1);
 const record=(slot,revision)=>{dep.begin();dep.add(4);dep.add(slot);dep.addRange(new Float32Array([1,2,3]),0,3);dep.add(revision);return dep.changed();};
 assert.equal(record(2,1),true);assert.equal(record(2,1),false);assert.equal(record(3,1),true);assert.equal(record(3,2),true);assert.equal(record(3,2),false);dep.invalidate();assert.equal(record(3,2),true);
});
