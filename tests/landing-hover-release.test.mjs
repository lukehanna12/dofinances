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
  test(name+" moving track release and pointer cancellation fade in place",()=>{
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
