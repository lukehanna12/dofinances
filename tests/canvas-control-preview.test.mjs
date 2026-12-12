import test from "node:test";
import assert from "node:assert/strict";
import {CONTROL_CHOICES,normalizeControl,controlConfig,sourceGeometry} from "../studio/previews/canvas-control-preview.js";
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
