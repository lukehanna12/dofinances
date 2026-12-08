import test from "node:test";import assert from "node:assert/strict";
import {createOpticsVariants} from "../sites/_apex/assets/home-dashboard/dashboard-optics-variants.js";
test("optics variants compile only on activation, cache and select the newest route",async()=>{
 let desired=false,resolve,builds=0,wakes=0,failures=[],activated=[];
 const controller=createOpticsVariants({initial:false,initialPair:"home",desired:()=>desired,build:()=>{builds++;return new Promise(r=>resolve=r);},activate:(p,k)=>activated.push([p,k]),wake:()=>wakes++,fail:e=>failures.push(e)});
 assert.equal(controller.ensure(),true);assert.equal(builds,0);
 desired=true;assert.equal(controller.ensure(),false);assert.equal(controller.ensure(),false);
 await Promise.resolve();assert.equal(builds,1);
 desired=false;resolve("lp");await new Promise(r=>setImmediate(r));
 assert.equal(controller.active(),false);assert.equal(activated.length,0);
 desired=true;assert.equal(controller.ensure(),true);assert.deepEqual(activated,[["lp",true]]);
 desired=false;assert.equal(controller.ensure(),true);assert.deepEqual(activated,[["lp",true],["home",false]]);
 assert.equal(builds,1);assert.equal(wakes,1);assert.deepEqual(failures,[]);
});
