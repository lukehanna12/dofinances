import test from "node:test";
import assert from "node:assert/strict";
import {CONTROL_CHOICES,CONTROL_CATEGORIES,normalizeControl,controlCategory,selectControlCategory,selectControlVariant,controlConfig,sourceGeometry} from "../studio/previews/canvas-control-preview.js";
test("native control gallery covers package control kinds, including all three button appearances",()=>{
 assert.deepEqual([...new Set(CONTROL_CHOICES.map(c=>c.kind))],["button","segmented","glass-segmented","toolbar-segmented","slider","dropdown","toggle","glass-toggle","command-menu"]);
 assert.equal(new Set(CONTROL_CHOICES.map(c=>c.id)).size,11);
 assert.equal(normalizeControl("bad"),"button");
 assert.deepEqual(["button","clear-button","prominent-button"].map(id=>controlConfig(id).style),["regular","clear","prominent"]);
 for(const c of CONTROL_CHOICES){const config=controlConfig(c.id,400);assert.equal(config.kind,c.kind);assert.equal(config.scheme,"dark");assert.ok(c.icon.includes("<"));assert.equal(config.ariaLabel,c.label);}
 assert.equal(controlConfig("slider",150).sliderWidth,126);
 assert.deepEqual(sourceGeometry(100,50,100,100,"cover"),{origin:[-49,1],step:[2,2]});
 assert.deepEqual(sourceGeometry(100,50,100,100,"fill"),{origin:[.5,1],step:[1,2]});
});

test("six inspector categories partition all eleven native control variants without changing persisted IDs",()=>{
 assert.deepEqual(CONTROL_CATEGORIES.map(c=>c.id),["button","segmented","slider","dropdown","toggle","command-menu"]);
 assert.deepEqual(CONTROL_CATEGORIES.flatMap(c=>c.variants.map(([id])=>id)),CONTROL_CHOICES.map(c=>c.id));
 for(const category of CONTROL_CATEGORIES){
  for(const [id] of category.variants){
   assert.equal(controlCategory(id),category);
   assert.equal(selectControlCategory(id,category.id),id);
   assert.equal(selectControlVariant(category.id,id),id);
  }
 }
 assert.equal(selectControlCategory("clear-button","segmented"),"segmented");
 assert.equal(selectControlVariant("clear-button","glass-toggle"),"clear-button");
 assert.equal(selectControlCategory("glass-toggle","invalid"),"glass-toggle");
 assert.equal(controlCategory("invalid").id,"button");
});
