import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {clockGlyphTransform,groupClockContours,homeClockSupported,HOME_CLOCK_WGSL} from "../sites/_apex/assets/home-dashboard/dashboard-home-clock-vector.js";
const style={fontFamily:"system-ui, sans-serif",fontSize:"63px",fontWeight:"550",fontStyle:"normal",direction:"ltr",letterSpacing:"-2.205px"};
test("only the measured Home wordmark opts into the continuous clock route",()=>{
 assert.equal(homeClockSupported("DoFinances",style,"MacIntel"),true);
 assert.equal(homeClockSupported("Projects",style,"MacIntel"),false);
 assert.equal(homeClockSupported("DoFinances",style,"Linux"),false);
 assert.equal(homeClockSupported("DoFinances",{...style,letterSpacing:"0px"},"MacIntel"),false);
});
test("glyph placement maps original bounds independently at arbitrary density",()=>{
 const g={origin:[3,4],scale:4,reference:[1,2,5,6]};
 assert.deepEqual(clockGlyphTransform(g,[10,20,30,60],2),[40,80,40,80]);
 assert.deepEqual(clockGlyphTransform(g,[10,20,30,60],8),[160,320,160,320]);
 const contours=[[[[1,1],[2,1]],[[2,1],[1,1]]],[[[10,1],[11,1]],[[11,1],[10,1]]]];
 assert.deepEqual(groupClockContours(contours,[[0,0,3,3],[9,0,12,3]]),contours.map(c=>[c]));
 assert.throws(()=>groupClockContours(contours,[[0,0,12,3],[9,0,12,3]]));
});
test("direct clock path is independent of an output-sized optical texture",()=>{
 const base=new URL("../sites/_apex/assets/home-dashboard/",import.meta.url);
 const renderer=readFileSync(new URL("dashboard-gpu-renderer.js",base),"utf8");
 const continuous=readFileSync(new URL("dashboard-glass-continuous.js",base),"utf8");
 assert.match(renderer,/homeBrand&&continuous\?\.homeClock/);
 assert.match(renderer,/format:"r8unorm",usage:glyphUsage/);
 assert.match(renderer,/if\(glyphHomeContinuous\)lanes\[5\]=1/);
 assert.match(continuous,/homeSlot=titleSlot\+titleReserve/);
 assert.match(continuous,/if\(key!==homeKey\)/);
 assert.match(continuous,/if\(placementKey!==homePlacementKey\)/);
 assert.match(HOME_CLOCK_WGSL,/homeClockPath/);
 assert.doesNotMatch(HOME_CLOCK_WGSL,/textureStore|textureLoad/);
 assert.doesNotMatch(continuous.slice(continuous.indexOf("function homeClock("),continuous.indexOf("function cacheField(")),/setTimeout|setInterval|requestIdleCallback/);
});
