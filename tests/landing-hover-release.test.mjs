import assert from "node:assert/strict";
import {test} from "node:test";
import {createInteractionController as authenticated,TILE_FLOATS} from "../sites/_apex/app/assets/dashboard-interaction.js";
import {createInteractionController as publicHome} from "../sites/_apex/assets/home-dashboard/dashboard-interaction.js";

// Both actual square shaders apply this Gaussian pointer-light term.
// Sample the uploaded float32 lanes, not merely the controller's target.
function field(controller,size){
  const data=new Float32Array(TILE_FLOATS);
  controller.writeTo(data);
  const [hover,press,x,y]=data.subarray(12,16);
  assert.equal(press,0,"No press event or press contribution during hover");
  const reach=Math.max(24,size*.8);
  const samples=[];
  for(let j=0;j<=10;j++)for(let i=0;i<=10;i++)
    samples.push(.075*hover*Math.exp(-((i*size/10-x)**2+(j*size/10-y)**2)/reach**2));
  return {samples,hover,x,y};
}
function descending(c,size,dt,label){
  let previous=field(c,size),increases=0,maxRise=0;
  for(let t=0;t<1.5;t+=Math.min(dt,.05)){
    c.advance(dt);
    const next=field(c,size);
    for(let i=0;i<next.samples.length;i++){
      const rise=next.samples[i]-previous.samples[i];
      if(rise>1e-7){increases++;maxRise=Math.max(maxRise,rise);}
    }
    previous=next;
  }
  assert.equal(increases,0,label+" renewed light samples; peak rise "+maxRise);
  assert.ok(previous.hover<.000001,label+" did not settle");
}
for(const [name,create] of [["authenticated",authenticated],["public",publicHome]]){
  for(const size of [40,100,200])for(const hz of [30,60,120]){
    test(name+" slow sweep has only one light exposure at "+size+"px / "+hz+"Hz",()=>{
      const c=create(),dt=1/hz;
      c.configure([[0,0,size,size]]);
      for(let i=0;i<=hz;i++){c.move(size*i/hz,size*.5);c.advance(dt);}
      assert.ok(field(c,size).hover>.95,"Preserve full ordinary hover");
      assert.equal(c.move(size+1,size*.5),-1);
      descending(c,size,dt,"slow pointer exit");
      assert.equal(c.move(size*.25,size*.5),0,"Genuine re-entry remains possible");
      for(let i=0;i<hz;i++)c.advance(dt);
      assert.ok(field(c,size).hover>.95);
    });
  }
  test(name+" partial hover cannot rise after a no-click exit",()=>{
    const c=create();c.configure([[0,0,100,100]]);
    c.move(90,50);c.advance(1/60);
    assert.ok(field(c,100).hover>0);
    c.move(101,50);descending(c,100,1/60,"short hover");
  });
  test(name+" moving track release and pointer cancellation extinguish without a rebound",()=>{
    const c=create();c.configure([[0,0,100,100]]);
    c.move(95,50);for(let i=0;i<60;i++)c.advance(1/60);
    const data=new Float32Array(TILE_FLOATS);data.set([-120,0,100,100]);
    c.retargetRects(data);
    assert.equal(c.focusedTile,-1);
    descending(c,100,1/30,"moving track exit");
    c.retargetRects(new Float32Array(TILE_FLOATS).map((_,i)=>i===2||i===3?100:0));
    c.move(90,50);for(let i=0;i<60;i++)c.advance(1/60);
    c.clear();descending(c,100,.18,"delayed frames following cancellation");
  });
}

// These timing requirements distinguish the former fixed, long release from
// the new one. Inspect actual uploaded light AND UV-displacement inputs.
for(const [name,create] of [["authenticated",authenticated],["public",publicHome]]){
  for(const hz of [24,30,60,120,144]){
    test(name+" edge/corner releases return inward and extinguish within 160ms at "+hz+"Hz",()=>{
      const size=100,dt=1/hz;
      for(const [x,y] of [[1,1],[1,50],[50,1],[99,50],[50,99],[99,99],[1,99],[99,1]]){
        const c=create();c.configure([[0,0,size,size]]);
        c.move(x,y);for(let i=0;i<120;i++)c.advance(dt);
        const peak=field(c,size);assert.ok(peak.hover>.98);
        c.move(101,101);c.advance(dt);
        const first=field(c,size);
        assert.ok(first.hover<peak.hover*Math.exp(-44*dt));
        assert.ok(Math.hypot(first.x-50,first.y-50)<Math.hypot(peak.x-50,peak.y-50),"Hotspot must not remain pinned to exit edge");
        let elapsed=dt,prior=peak;
        for(let k=0;k<first.samples.length;k++)assert.ok(first.samples[k]<=prior.samples[k]+1e-7);
        prior=first;
        while(elapsed<.16){
          c.advance(dt);elapsed+=dt;
          const next=field(c,size);
          for(let k=0;k<next.samples.length;k++)assert.ok(next.samples[k]<=prior.samples[k]+1e-7,"No corner rebound during recenter");
          prior=next;
        }
        const data=new Float32Array(TILE_FLOATS);c.writeTo(data);
        assert.deepEqual(Array.from(data.subarray(12,18)),[0,0,50,50,0,0],"All pointer-driven shader inputs are inactive");
        descending(c,size,dt,"No delayed reillumination");
      }
    });
  }
  test(name+" slow GPU cannot stretch a release into a delayed glow",()=>{
    const c=create();c.configure([[0,0,100,100]]);
    c.move(99,50);for(let i=0;i<60;i++)c.advance(1/60);
    c.move(101,50);c.advance(.5);
    assert.equal(field(c,100).hover,0,"First post-stall frame must already be dark");
  });
}

for(const [name,create] of [["authenticated",authenticated],["public",publicHome]]){
  test(name+" immediate re-entry resumes the normal rising spring",()=>{
    const c=create();c.configure([[0,0,100,100]]);
    c.move(95,50);for(let i=0;i<60;i++)c.advance(1/60);
    c.move(101,50);c.advance(1/60);
    const before=field(c,100).hover;
    c.move(95,50);c.advance(1/60);
    assert.ok(field(c,100).hover>before,"Re-entry must rise on the first frame");
  });
}
