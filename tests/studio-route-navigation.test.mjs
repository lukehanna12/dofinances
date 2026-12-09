import test from "node:test";import assert from "node:assert/strict";
import {studioRouteURL,isStudioShellRoute,createStudioNavigationQueue} from "../studio/previews/studio-route-navigation.js";
test("navigation retains exact renderer proof flags and discards detached controls state",()=>{
 const url=studioRouteURL("/themes","https://stu.dofinances.com/canvas?webgpu-offscreen-ci=1&glass-source-proof=1&mosaic-popout=1&release=abc&unknown=4");
 assert.equal(url.href,"https://stu.dofinances.com/themes?webgpu-offscreen-ci=1&glass-source-proof=1&release=abc");
 assert.equal(studioRouteURL("https://github.com/foo","https://stu.dofinances.com/canvas?glass-source-proof=1").href,"https://github.com/foo");
 assert.equal(isStudioShellRoute("/project-template/"),true);assert.equal(isStudioShellRoute("/canvas"),true);
});

test("in-flight Studio navigation retains the latest intent including history traversal",()=>{
 const q=createStudioNavigationQueue(),canvas=new URL("https://stu.dofinances.com/canvas"),themes=new URL("https://stu.dofinances.com/themes");
 assert.equal(q.take(),null);q.put(canvas,true);q.put(themes,false);
 assert.deepEqual(q.take(),{target:themes,push:false});assert.equal(q.take(),null);
 q.put(themes,false);q.put(canvas,true);assert.deepEqual(q.take(),{target:canvas,push:true});
});
