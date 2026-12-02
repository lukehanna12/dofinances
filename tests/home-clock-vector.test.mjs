import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {clockGlyphTransform,groupClockContours,homeClockSupported,HOME_CLOCK_WGSL,clockGridCandidates,clockReferenceSize,clockUnionGroups} from "../sites/_apex/assets/home-dashboard/dashboard-home-clock-vector.js";
const style={fontFamily:"system-ui, sans-serif",fontSize:"63px",fontWeight:"550",fontStyle:"normal",direction:"ltr",letterSpacing:"-2.205px"};
test("both authored clock headings opt into the continuous clock route",()=>{
 assert.equal(homeClockSupported("DoFinances",style,"MacIntel"),true);
 assert.equal(homeClockSupported("Projects",style,"MacIntel"),true);
 assert.equal(homeClockSupported("See Projects",style,"MacIntel"),true);
 assert.equal(homeClockSupported("Other",style,"MacIntel"),false);
 assert.equal(homeClockSupported("DoFinances",style,"Linux"),false);
 assert.equal(homeClockSupported("DoFinances",{...style,letterSpacing:"0px"},"MacIntel"),false);
 assert.equal(homeClockSupported("DoFinances",{...style,fontVariationSettings:"\"opsz\" 24"},"MacIntel"),false);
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
 assert.match(renderer,/continuous\?\.homeClock\(text,style,width,height,dpr,detailClock\)/);
 assert.match(renderer,/Clock route reference coverage only/);
 assert.match(renderer,/format:"r8unorm",usage:glyphUsage/);
 assert.match(renderer,/if\(glyphHomeContinuous\)lanes\[5\]=1/);
 assert.match(continuous,/homeSlot=titleSlot\+titleReserve/);
 assert.match(continuous,/if\(key!==state.key\)/);
 assert.match(continuous,/slot=action\?homeSlot\+5\*homeReserve:homeSlot\+\(detail\?2\*homeReserve:text==="Projects"\?homeReserve:0\)/);
 assert.match(continuous,/if\(placementKey!==state.placementKey\)/);
 assert.match(continuous,/homeClockField\(title,local,d\),-1.0/);
 assert.match(HOME_CLOCK_WGSL,/homeClockPath/);
 assert.doesNotMatch(HOME_CLOCK_WGSL,/textureStore|textureLoad/);
 assert.doesNotMatch(continuous.slice(continuous.indexOf("function homeClock("),continuous.indexOf("function cacheField(")),/setTimeout|setInterval|requestIdleCallback/);
});

test("clock geometric cells retain every possible crossing and closest segment under affine scale",()=>{
 const g={lo:[0,0],hi:[1,1],items:[[0,0,0,0,0,0,1,0],[1,0,0,0,0,0,1,1],[1,1,0,0,0,0,0,1],[0,1,0,0,0,0,0,0]]};
 const cells=clockGridCandidates(g,8),lo=-.125,step=1.25/8;
 const distance=(c,p,s)=>{const a=[(c[0]-p[0])*s[0],(c[1]-p[1])*s[1]],d=[(c[6]-c[0])*s[0],(c[7]-c[1])*s[1]],t=Math.max(0,Math.min(1,-(a[0]*d[0]+a[1]*d[1])/(d[0]**2+d[1]**2)));return Math.hypot(a[0]+t*d[0],a[1]+t*d[1]);};
 for(let j=0;j<8;j++)for(let i=0;i<8;i++)for(const x of [.01,.25,.5,.99])for(const y of [.01,.25,.5,.99]){
  const p=[lo+(i+x)*step,lo+(j+y)*step],ids=cells[j*8+i];
  for(const scale of [[1,1],[1.25,1],[1,1.25]])assert.equal(Math.min(...ids.map(k=>distance(g.items[k],p,scale))),Math.min(...g.items.map(c=>distance(c,p,scale))));
  for(let k=0;k<g.items.length;k++){const c=g.items[k];if((c[1]<=p[1]&&c[7]>p[1]||c[7]<=p[1]&&c[1]>p[1])&&c[0]+(p[1]-c[1])*(c[6]-c[0])/(c[7]-c[1])>p[0])assert.ok(ids.includes(k));}
 }
});

test("detail clock supports explicit wrapped bold catalog headings and reuses glyph control geometry",()=>{
 const detail={...style,fontWeight:"700"};
 assert.equal(homeClockSupported("Protocol\nMonitor Pruner",detail,"MacIntel",true),true);
 assert.equal(homeClockSupported("COE",detail,"MacIntel",true),true);
 assert.equal(homeClockSupported("COE",detail,"MacIntel"),false);
 const base=new URL("../sites/_apex/assets/home-dashboard/",import.meta.url);
 const vector=readFileSync(new URL("dashboard-home-clock-vector.js",base),"utf8");
 const renderer=readFileSync(new URL("dashboard-gpu-renderer.js",base),"utf8");
 assert.match(vector,/const detailGlyphCache=new Map/);
 assert.match(vector,/model.detail\?detailMetrics/);
 assert.match(renderer,/title.querySelectorAll\("\.project-showcase-title-line"\)/);
});

test("small clock reference follows the current size in the measured optical domain",()=>{
 const at=size=>({...style,fontSize:size+"px"});
 assert.equal(clockReferenceSize(at(19.8178),"See Projects"),19.8178);
 assert.equal(clockReferenceSize(at(33.464),"See Projects"),33.464);
 assert.equal(clockReferenceSize(at(40),"See Projects"),63);
 assert.equal(clockReferenceSize(at(39.6356),"DoFinances"),63);
 assert.equal(clockReferenceSize(at(27),"DoFinances"),27);
 assert.equal(clockReferenceSize(at(28),"Projects"),63);
});
test("filled-outline partition keeps holes and transitive touching bounds together",()=>{
 const rect=(x,y,w,h)=>{const a=[x,y],b=[x+w,y],c=[x+w,y+h],d=[x,y+h];return [[a,b],[b,c],[c,d],[d,a]];};
 const a=rect(0,0,10,10),hole=rect(2,2,2,2),b=rect(14,0,4,10),bridge=rect(10,4,4,2),far=rect(21,0,4,4);
 const groups=clockUnionGroups([a,hole,b,far,bridge]);
 assert.equal(groups.length,2);
 assert.ok(groups.some(g=>g.length===4&&g.includes(a)&&g.includes(hole)&&g.includes(b)&&g.includes(bridge)));
 assert.ok(groups.some(g=>g.length===1&&g[0]===far));
});
test("clock optics consume the native content distance interval without quantizing geometry",()=>{
 const shader=readFileSync(new URL("../sites/_apex/assets/home-dashboard/dashboard-gpu-glass.wgsl",import.meta.url),"utf8");
 assert.match(shader,/let d=nativeHalf1\(clamp\(signed\/pointScale,-24\.0,1\.0\)\)/);
 assert.match(shader,/native stops \[-1,0,0\]/);
 assert.doesNotMatch(HOME_CLOCK_WGSL,/1023|round\(/);
});
