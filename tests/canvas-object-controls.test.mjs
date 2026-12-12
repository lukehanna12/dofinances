import test from "node:test";
import assert from "node:assert/strict";
import {paddedObjectBounds,objectDragBounds,containsPoint,cornerResize,resizeObject,rotatePoint,snapRotation,measureObjectInk,projectObjectInk,unionObjectInk} from "../studio/previews/canvas-object-geometry.js";
import {CANVAS_WALLPAPERS} from "../studio/previews/canvas-wallpapers.js";

test("selection uses constant equal eight pixel screen-space clearance",()=>{
 const rect={left:100,top:50,right:220,bottom:90,width:120,height:40};
 const b=paddedObjectBounds(rect);
 assert.deepEqual(b,{left:92,top:42,right:228,bottom:98,width:136,height:56});
 assert.equal(containsPoint(b,{x:92,y:42}),true);
 assert.equal(containsPoint(b,{x:91.99,y:42}),false);
 assert.equal(containsPoint(b,{x:228,y:98.01}),false);
});

test("drag hit target extends seven screen pixels beyond the unchanged selection on every side",()=>{
 const b=paddedObjectBounds({left:100,top:50,right:220,bottom:90,width:120,height:40});
 const d=objectDragBounds(b);
 assert.deepEqual(b,{left:92,top:42,right:228,bottom:98,width:136,height:56});
 assert.deepEqual(d,{left:85,top:35,right:235,bottom:105,width:150,height:70});
 for(const [x,y] of [[85,70],[235,70],[160,35],[160,105],[85,35],[235,105]])assert.equal(containsPoint(d,{x,y}),true);
 for(const [x,y] of [[84.99,70],[235.01,70],[160,34.99],[160,105.01]])assert.equal(containsPoint(d,{x,y}),false);
});

test("corner resize preserves the opposing corner and clamps authored scale",()=>{
 const r={left:100,top:50,right:220,bottom:90,width:120,height:40},origin={x:160,y:70};
 for(const c of ["nw","ne","sw","se"]){
  const start={x:c.endsWith("w")?r.left:r.right,y:c.startsWith("n")?r.top:r.bottom};
  const fixed={x:c.endsWith("w")?r.right:r.left,y:c.startsWith("n")?r.bottom:r.top};
  const end={x:start.x+(start.x-fixed.x)*.5,y:start.y+(start.y-fixed.y)*.5};
  const result=cornerResize(r,origin,c,start,end,1);
  assert.equal(result.scale,1.5);
  assert.equal(origin.x+result.x+(fixed.x-origin.x)*result.scale,fixed.x);
  assert.equal(origin.y+result.y+(fixed.y-origin.y)*result.scale,fixed.y);
  assert.equal(cornerResize(r,origin,c,start,fixed,1).scale,.25);
  assert.equal(cornerResize(r,origin,c,start,{x:start.x+10*(start.x-fixed.x),y:start.y+10*(start.y-fixed.y)},1).scale,3);
 }
});

test("ink bounds cover all replicas without including full line-height whitespace",()=>{
 const ctx={measureText:()=>({width:80,actualBoundingBoxLeft:-2,actualBoundingBoxRight:78,actualBoundingBoxAscent:24,actualBoundingBoxDescent:4,fontBoundingBoxAscent:35,fontBoundingBoxDescent:10})};
 const style={fontStyle:"normal",fontWeight:"500",fontSize:"40px",fontFamily:"sans-serif",columnGap:"20px",rowGap:"10px"};
 const ink=measureObjectInk(ctx,"Test",style,220,110,2);
 assert.equal(ink.length,4);
 const rect=unionObjectInk(projectObjectInk({left:0,top:0,width:440,height:220},220,110,ink));
 assert.equal(rect.width,392);
 assert.equal(rect.height,176);
});

test("gallery exposes exactly the selected half of original wallpapers, with default first",()=>{
 assert.equal(CANVAS_WALLPAPERS.length,35);
 assert.equal(new Set(CANVAS_WALLPAPERS.map(w=>w.sha)).size,35);
 assert.match(CANVAS_WALLPAPERS[0].url,/cloud-veiled-colorful-fields/);
 for(const w of CANVAS_WALLPAPERS){
  assert.match(w.sha,/^[a-f0-9]{64}$/);
  assert.ok(w.width>0&&w.height>0);
 }
 for(const w of CANVAS_WALLPAPERS.slice(1))assert.equal(w.url,"https://dofinances.com/wallpapers/"+w.sha+"."+w.ext);
 for(let i=2;i<CANVAS_WALLPAPERS.length;i++){const a=CANVAS_WALLPAPERS[i-1],b=CANVAS_WALLPAPERS[i];assert.ok(a.width*a.height>=b.width*b.height);}
});

test("edge and free corner resize independently anchor the opposing side; Shift preserves ratio",()=>{
 const r={left:100,top:50,right:220,bottom:90,width:120,height:40},o={x:160,y:70},t={scale:1,stretchX:1,stretchY:1,rotation:0};
 const e=resizeObject(r,o,"e",{x:220,y:70},{x:280,y:90},t);
 assert.deepEqual([e.stretchX,e.stretchY,e.x,e.y],[1.5,1,30,0]);
 const c=resizeObject(r,o,"se",{x:220,y:90},{x:280,y:100},t);
 assert.deepEqual([c.stretchX,c.stretchY],[1.5,1.25]);
 const p=resizeObject(r,o,"se",{x:220,y:90},{x:280,y:110},t,true);
 assert.deepEqual([p.scale,p.stretchX,p.stretchY],[1.5,1,1]);
 const rot={...t,rotation:90},start=rotatePoint({x:220,y:70},o,90),end=rotatePoint({x:280,y:70},o,90),q=resizeObject(r,o,"e",start,end,rot);
 assert.ok(Math.abs(q.x)<1e-8&&Math.abs(q.y-30)<1e-8&&q.stretchX===1.5);
 for(const [a,b] of [[-3,0],[87,90],[184,180],[274,270],[357,0],[42,42]])assert.equal(snapRotation(a),b);
});
