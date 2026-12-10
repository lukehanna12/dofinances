import test from "node:test";
import assert from "node:assert/strict";
import {SQUARE_SIZE,SQUARE_GAP,MOBILE_EDGE_GAP_FRACTION,TRACK_PITCH,ROWS,OCCUPANCY,mobileDevice,trackLayout,occupied,createMosaicArrangement,createMosaicWindow,rowIdentity,streamOpacity,planMosaicFrame} from "../sites/_apex/assets/home-dashboard/dashboard-mosaic-stream.js";
import {trackPosition,trackSideOpacity} from "../sites/_apex/assets/home-dashboard/dashboard-track.js";
const ids=Array.from({length:15},(_,i)=>"project-"+i);
const near=(a,b,e=1e-9)=>assert.ok(Math.abs(a-b)<=e,JSON.stringify({a,b,e}));
test("Mobile classification is independent of viewport and generic touch emulation",()=>{
  for(const nav of [
    {userAgent:"Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X)"},
    {userAgent:"Mozilla/5.0 (Linux; Android 16; Pixel 10)"},
    {userAgent:"Mozilla/5.0 (Linux; Android 16; SM-X900)"},
    {userAgent:"Mozilla/5.0 (iPad; CPU OS 26_0 like Mac OS X)"},
    {userAgent:"Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)",platform:"MacIntel",maxTouchPoints:5},
    {userAgentData:{platform:"Android",mobile:false}}
  ])assert.equal(mobileDevice(nav),true,JSON.stringify(nav));
  for(const nav of [
    {userAgent:"Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)",platform:"MacIntel",maxTouchPoints:0},
    {userAgent:"Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)",platform:"MacIntel",maxTouchPoints:5,userAgentData:{platform:"macOS",mobile:false}},
    {userAgent:"Mozilla/5.0 (Windows NT 10.0; Win64; x64)",maxTouchPoints:10},
    {userAgent:"Mozilla/5.0 (X11; Linux x86_64)",maxTouchPoints:5},
    {userAgent:"Mozilla/5.0 (Linux; Android 12; Android TV)"},
    {userAgent:"Mozilla/5.0 (Linux; Android 9; AFTMM)"},
    {userAgent:"Mozilla/5.0 (SMART-TV; Linux; Tizen 8.0)"}
  ])assert.equal(mobileDevice(nav),false,JSON.stringify(nav));
});
test("Baseline geometry, exact 75% mobile edge gutters, no snap for desktop",()=>{
  near(SQUARE_SIZE,950/11);near(SQUARE_GAP,13);
  for(const w of [320,360,375,390,393,414,430,768,820,1024,1280,1920,3840,7680]){
    const d=trackLayout(w),m=trackLayout(w,{mobile:true});
    near(d.centerX(0),w/2);near(d.square,SQUARE_SIZE);near(d.gap,SQUARE_GAP);
    near((m.centerX(-1)+m.centerX(0))/2,w/2);
    assert.ok(m.scale>=.9&&m.scale<=1.1);
    near(m.square/m.gap,SQUARE_SIZE/SQUARE_GAP);
    assert.equal(m.visible.count%2,0);
    if(m.snapped){
      const tracks=2*Math.round(w/(2*TRACK_PITCH));
      assert.equal(m.visible.count,tracks);
      near(m.centerX(m.visible.first)-m.square/2,MOBILE_EDGE_GAP_FRACTION*m.gap);
      near(w-m.centerX(m.visible.last)-m.square/2,MOBILE_EDGE_GAP_FRACTION*m.gap);
    }
    else near(m.scale,1);
  }
  for(const n of [1,2,3,4,6,10]){
    for(const sign of [-1,1]){
      const width=2*(n*TRACK_PITCH+sign*(SQUARE_GAP/2+SQUARE_SIZE*.06));
      const p=trackLayout(width,{mobile:true});
      const expectedScale=width/(2*n*TRACK_PITCH+.5*SQUARE_GAP);
      if(Math.abs(expectedScale-1)<=.1){
        assert.equal(p.snapped,true);
        assert.equal(p.edgeCut,sign<0?"outer":"inner");
        near(p.scale,expectedScale);assert.equal(p.visible.count,2*n);
        near(p.centerX(p.visible.first)-p.square/2,.75*p.gap);
        near(width-p.centerX(p.visible.last)-p.square/2,.75*p.gap);
      }else assert.equal(p.snapped,false);
      const outside=trackLayout(2*(n*TRACK_PITCH+sign*(SQUARE_GAP/2+SQUARE_SIZE*.101)),{mobile:true});
      assert.equal(outside.snapped,false);
    }
    assert.equal(trackLayout(2*n*TRACK_PITCH,{mobile:true}).snapped,false);
  }
});
test("Viewport range is exact, symmetric and independent of width history",()=>{
  for(let width=1;width<=4000;width+=7)for(const mobile of [false,true]){
    const p=trackLayout(width,{mobile,opticalGuard:20});
    const c=p.visible;
    assert.ok(c.count>=0&&p.contributing.count>=c.count);
    near(p.centerX(c.first)+p.centerX(c.last),width);
    for(let j=c.first-2;j<=c.last+2;j++){
      const x=p.centerX(j),intersects=x+p.square/2>1e-9&&x-p.square/2<width-1e-9;
      assert.equal(j>=c.first&&j<=c.last,intersects,JSON.stringify({width,mobile,j,c}));
    }
  }
});
test("Independent 70% square hash and constrained one-third icon quota",()=>{
  assert.equal(OCCUPANCY,.70);
  const p=createMosaicArrangement(ids,{maxCachedBlocks:16});
  let n=0,iconCount=0,cellCount=0,adjacent=0,adjacentBoth=0,quotaError=0;
  const frequencies=new Map(ids.map(id=>[id,0]));
  for(let br=-80;br<80;br++)for(let bc=-80;bc<80;bc++){
    const b=p.block(br,bc),k=b.filter(Boolean).length,m=b.filter(v=>v?.icon).length;
    assert.ok(Math.abs(m-k/3)<1||k===0);
    const selected=b.filter(v=>v?.icon).map(v=>v.icon);
    assert.equal(new Set(selected).size,m);
    n+=9;cellCount+=k;iconCount+=m;quotaError+=(m-k/3)**2;
    for(const v of b)if(v?.icon)frequencies.set(v.icon,frequencies.get(v.icon)+1);
    for(let r=0;r<3;r++)for(let c=0;c<2;c++){adjacent++;if(b[3*r+c]&&b[3*r+c+1])adjacentBoth++;}
  }
  const squareRate=cellCount/n,iconRate=iconCount/cellCount;
  assert.ok(Math.abs(squareRate-.70)<.004,JSON.stringify({squareRate}));
  assert.ok(Math.abs(iconRate-1/3)<.004,JSON.stringify({iconRate}));
  assert.ok(Math.abs(adjacentBoth/adjacent-.70**2)<.006);
  assert.ok(quotaError/(160**2)<.25);
  for(const [id,freq] of frequencies)assert.ok(Math.abs(freq/iconCount-1/15)<.005,JSON.stringify({id,freq,iconCount}));
  assert.ok(p.stats().cachedBlocks<=16);
  console.log(JSON.stringify({cells:n,occupied:cellCount,icons:iconCount,squareRate,iconRate,adjacentBothRate:adjacentBoth/adjacent,quotaErrorVariance:quotaError/(160**2),frequencies:Object.fromEntries(frequencies)}));
});
test("Identical icons cannot be within three squares in any direction; cache and traversal order never change identity",()=>{
  const p=createMosaicArrangement(ids,{maxCachedBlocks:10}),q=createMosaicArrangement([...ids].reverse(),{maxCachedBlocks:0});
  let min=Infinity,comparisons=0;
  const grid=new Map();
  for(let r=-45;r<=45;r++)for(let c=-45;c<=45;c++)grid.set(r+":"+c,p.cell(r,c));
  for(let r=45;r>=-45;r--)for(let c=45;c>=-45;c--){
    const a=grid.get(r+":"+c);
    assert.deepEqual(q.cell(r,c),a);
    if(!a?.icon)continue;
    for(let dy=-8;dy<=8;dy++)for(let dx=-8;dx<=8;dx++){
      if(!dx&&!dy)continue;
      const b=grid.get((r+dy)+":"+(c+dx));
      if(!b?.icon)continue;
      comparisons++;
      if(a.icon===b.icon)min=Math.min(min,Math.max(Math.abs(dx),Math.abs(dy)));
    }
  }
  assert.ok(min>=4);assert.ok(Number.isFinite(min));assert.ok(comparisons>10000);
  assert.equal(p.stats().cachedBlocks,10);assert.equal(q.stats().cachedBlocks,0);
  console.log(JSON.stringify({minimumIdenticalIconChebyshevDistance:min,comparisons}));
});
test("Track wrap changes identity only at zero opacity and preserves legacy fade transfer",()=>{
  for(let i=0;i<ROWS;i++){
    const t=i+1;
    assert.equal(rowIdentity(i,t-1e-7),i);
    assert.equal(rowIdentity(i,t),i+7);
    near(streamOpacity(-1,5,11),0);near(streamOpacity(6,5,11),0);
  }
  for(let phase=0;phase<30;phase+=.37)for(let row=0;row<ROWS;row++)for(let col=0;col<11;col++){
    const slot=rowIdentity(row,phase)-phase,legacy=trackPosition(row,phase%7,col);
    near(slot,legacy.slot,1e-8);
    near(streamOpacity(slot,col,11),legacy.opacity*trackSideOpacity(legacy.slot,col),1e-8);
  }
});
test("Only contributing occupied cells become descriptors, warm rows are data-only, resize preserves shared identities",()=>{
  const p=createMosaicArrangement(ids,{maxCachedBlocks:64});
  for(const phase of [0,.1,.999999,1,7,111,1e6])for(const mobile of [false,true]){
    const narrow=planMosaicFrame(p,trackLayout(390,{mobile}),700,phase);
    const wide=planMosaicFrame(p,trackLayout(1400,{mobile}),700,phase);
    assert.ok(narrow.visible.length<wide.visible.length);
    const same=new Map(wide.visible.map(q=>[q.row+":"+q.col,q]));
    for(const q of narrow.visible){
      const b=same.get(q.row+":"+q.col);
      assert.ok(b);assert.equal(b.icon,q.icon);assert.equal(q.icon,p.cell(q.row,q.col).icon);
      assert.ok(q.alpha>0&&q.x+q.size>0&&q.x<390&&q.y+q.size>0&&q.y<700);
    }
    assert.ok(narrow.warm.cells.every(q=>q.row===narrow.warm.row));
    assert.ok(!narrow.visible.some(q=>q.row===narrow.warm.row));
    assert.ok(narrow.visible.length<=ROWS*trackLayout(390,{mobile}).visible.count);
  }
  const snapshot=planMosaicFrame(p,trackLayout(430,{mobile:true,opticalGuard:30}),700,1.2,{verticalGuard:30});
  assert.ok(snapshot.visible.length);
  assert.ok(p.stats().cachedBlocks<=64);
});
test("Persistent viewport window matches the reference plan and does not generate randomness every frame",()=>{
  const p=createMosaicArrangement(ids,{maxCachedBlocks:0}),w=createMosaicWindow(p);
  const l=trackLayout(390,{mobile:true,opticalGuard:15});
  let f=w.update(l,800,.1,{verticalGuard:15});
  const initial=w.stats(),arrangementStats=p.stats();
  assert.equal(f.added.length,f.visible.length);assert.equal(f.retired.length,0);
  assert.ok(f.warm.changed);
  for(let i=0;i<80;i++){
    f=w.update(l,800,.1+i*.009,{verticalGuard:15});
    assert.equal(f.added.length,0);assert.equal(f.retired.length,0);
    assert.equal(f.retained.length,f.visible.length);assert.equal(f.warm.changed,false);
  }
  assert.equal(w.stats().descriptorBuilds,initial.descriptorBuilds);
  assert.equal(p.stats().evaluations,arrangementStats.evaluations);
  const q=createMosaicArrangement(ids),reference=planMosaicFrame(q,l,800,.811,{verticalGuard:15});
  const actual=w.update(l,800,.811,{verticalGuard:15});
  assert.deepEqual(actual.visible.map(({key,...x})=>x),reference.visible);
  const resized=w.update(trackLayout(1280,{mobile:true,opticalGuard:15}),800,.811,{verticalGuard:15});
  assert.ok(resized.added.length>0);
  for(const d of resized.retained)assert.equal(d.icon,q.cell(d.row,d.col).icon);
  assert.ok(w.stats().cachedRows<=8);
  const after=w.update(l,800,1.01,{verticalGuard:15});
  assert.ok(after.warm.changed);assert.ok(after.retired.length>0);
  assert.equal(after.added.length+after.retained.length,after.visible.length);
  for(const d of after.added)assert.equal(d.icon,q.cell(d.row,d.col).icon);
  assert.ok(w.stats().cachedRows<=8);
});

test("Discrete membership snapshots match full planner throughout movement and resize",()=>{
  const a=createMosaicArrangement(ids),w=createMosaicWindow(a);
  for(const mobile of [false,true])for(const width of [320,375,390,414,1280,3840])for(const height of [40,200,756,1000]){
    const l=trackLayout(width,{mobile,opticalGuard:20});
    let prior=null,priorKeys="",same=0;
    for(let i=0;i<201;i++){
      const phase=i*.037,actual=w.updateMembership(l,height,phase,{verticalGuard:20});
      const expected=planMosaicFrame(a,l,height,phase,{verticalGuard:20});
      assert.deepEqual(actual.visible.map(({key,...v})=>v),expected.visible.map(({x,y,size,alpha,...v})=>v));
      const keys=JSON.stringify([actual.visible,actual.warm.key]);
      if(keys===priorKeys&&actual===prior)same++;
      prior=actual;priorKeys=keys;
    }
    assert.ok(same>100);
  }
  const l=trackLayout(390),before=w.updateMembership(l,800,.3);
  assert.equal(w.updateMembership(l,800,.31),before);
  w.invalidateMembership();assert.notEqual(w.updateMembership(l,800,.31),before);
});

test("Randomized palettes keep every adjacent block disjoint, including negative and chunk boundaries",()=>{
  for(const count of [12,15,19])for(const seed of [0,1,0xffffffff]){
    const catalog=Array.from({length:count},(_,i)=>"p"+i);
    const p=createMosaicArrangement(catalog,{seed,maxCachedBlocks:64});
    for(let r=-12;r<=12;r++)for(let c=-12;c<=12;c++){
      const icons=new Set(p.block(r,c).filter(q=>q?.icon).map(q=>q.icon));
      for(const [dy,dx] of [[0,1],[1,0],[1,1],[1,-1]])
        for(const q of p.block(r+dy,c+dx))if(q?.icon)assert.ok(!icons.has(q.icon));
    }
    assert.ok(p.stats().rawCachedBlocks<=128);
  }
});
