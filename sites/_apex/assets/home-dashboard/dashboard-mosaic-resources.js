// Stable per-occurrence coverage lanes, separate from shared SVG identity.
export function createMosaicCoverageSlots(){
 let assigned=new Map();
 function reconcile(keys,reserved,limit){
  if(!Number.isInteger(limit)||limit<1||new Set(keys).size!==keys.length)throw new RangeError("Invalid coverage lane request");
  const occupied=new Set([...reserved].filter(i=>Number.isInteger(i)&&i>=0&&i<limit));
  if(keys.length+occupied.size>limit)throw RangeError("Visible mosaic coverage capacity exceeded");
  const next=new Map();
  // Compact high layers only after sufficient contraction. Keep surviving
  // low bindings and every route reservation, avoiding resize oscillation.
  const compact=keys.length+occupied.size<=16;
  for(const key of keys){
   const prior=assigned.get(key);
   if(prior!==undefined&&prior<limit&&(!compact||prior<32)&&!occupied.has(prior)){
    occupied.add(prior);next.set(key,prior);
   }
  }
  let free=0;
  for(const key of keys)if(!next.has(key)){
   while(occupied.has(free))free++;
   if(free>=limit)throw RangeError("No free coverage lane");
   occupied.add(free);next.set(key,free);
  }
  assigned=next;
  return next;
 }
 return {reconcile,clear:()=>{assigned=new Map();}};
}

// Keyboard and native shortcut eligibility uses the actual visible core,
// not the larger optical guard. The rounded-corner hit remains DOM-owned.
export function mosaicCoreContributes(rect,width,height,alpha,scaleX=1,scaleY=1){
 const [x,y,w,h]=rect;
 if(!(alpha>=.025&&w>0&&h>0&&width>0&&height>0&&scaleX>0&&scaleY>0))return false;
 const hw=.3*w*scaleX,hh=.3*h*scaleY,cx=x+w/2,cy=y+h/2;
 return cx+hw>0&&cx-hw<width&&cy+hh>0&&cy-hh<height;
}
