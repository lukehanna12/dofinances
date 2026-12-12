import test from "node:test";
import assert from "node:assert/strict";
import {CANVAS_STYLES,CANVAS_SHAPES,CANVAS_SHAPE_CATEGORIES,CANVAS_SHAPE_VARIANTS,canvasShapeCategory,changeCanvasShapeVariant,defaultCanvasShape,normalizeCanvasShape,canvasShapeSize,canvasShapePath,isCapturedCapsule} from "../studio/previews/canvas-shapes.js";
import {canvasGlassTag} from "../studio/previews/mosaic-lab.js";
test("Canvas shape and material selections are independent and old specimens migrate",()=>{
 assert.equal(CANVAS_STYLES.length,8);
 assert.equal(CANVAS_SHAPES.length,11);
 assert.equal(normalizeCanvasShape(undefined,"clear").kind,"capsule-circular");
 assert.equal(normalizeCanvasShape(undefined,"clock").kind,"text");
 assert.equal(normalizeCanvasShape({kind:"triangle",width:120},"regular").kind,"triangle");
 assert.deepEqual(canvasShapeSize({...defaultCanvasShape("circle"),width:80,height:160}),[80,80]);
 assert.equal(isCapturedCapsule(defaultCanvasShape("capsule-circular"),"clock"),false);
 assert.equal(isCapturedCapsule(defaultCanvasShape("capsule-circular"),"clear"),true);
 assert.equal(isCapturedCapsule(defaultCanvasShape("capsule-circular"),"regular"),true);
 assert.equal(isCapturedCapsule(defaultCanvasShape("capsule-circular"),"window"),false);
 assert.equal(canvasShapePath(()=>{throw Error("No path for text");},defaultCanvasShape("text")),"");
 assert.equal(canvasShapePath(()=>{throw Error("Triangle uses explicit path");},defaultCanvasShape("triangle")),"M120 0 L240 120 L0 120 Z");
 let args;const api=(...a)=>{args=a;return [{kind:0,points:[[0,0]]},{kind:4,points:[]}]};
 canvasShapePath(api,defaultCanvasShape("equalUneven"));assert.deepEqual(args,["uneven-continuous",[0,0,240,120],[24,24,24,24]]);
 canvasShapePath(api,defaultCanvasShape("uneven-circular"));assert.deepEqual(args,["uneven-circular",[0,0,240,120],[36,12,30,6]]);
 for(const [style,base] of Object.entries({clear:3,regular:7,widget:11,dock:15,notification:19,window:23}))for(const [ai,active] of [false,true].entries())for(const [si,scheme] of ["dark","light"].entries())assert.equal(canvasGlassTag({style,active,scheme}),base+ai*2+si);
 assert.equal(canvasGlassTag({style:"identity"}),27);
});

test("Five categories retain all native geometries and variant changes preserve parameters",()=>{
 assert.deepEqual(CANVAS_SHAPE_CATEGORIES.map(([k])=>k),["text","rectangle","circle","capsule","triangle"]);
 const represented=CANVAS_SHAPE_CATEGORIES.flatMap(([key])=>CANVAS_SHAPE_VARIANTS[key]?.map(([k])=>k)||[key]);
 assert.deepEqual(represented.slice().sort(),CANVAS_SHAPES.map(([k])=>k).sort());
 for(const [category,variants] of Object.entries(CANVAS_SHAPE_VARIANTS))for(const [kind] of variants)assert.equal(canvasShapeCategory(kind),category);
 const shape={...defaultCanvasShape("rectangle"),width:333,height:111,radius:29,tl:17};
 assert.deepEqual(changeCanvasShapeVariant(shape,"uneven-continuous"),{...shape,kind:"uneven-continuous"});
 assert.equal(changeCanvasShapeVariant(shape,"capsule"),shape);
});
