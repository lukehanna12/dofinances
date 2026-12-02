// Exact CPU geometry preparation, shared by the main thread and worker.
// All indices are absolute GPU rows; no GPU access or raster field here.
import {HOME_CLOCK_GRID,HOME_CLOCK_REFERENCE_SIZE,clockGridCandidates,prepareHomeClock,prepareDetailClock} from "./dashboard-home-clock-vector.js";
export function packClockModel(model,slot,limit){
 const rows=[[0,0,0,0,slot+1,model.glyphs.length,0,0,0,0,0,0]],boxes=new WeakMap();
 const bounds=c=>{let b=boxes.get(c);if(!b){b=[Math.min(c[0],c[2],c[4],c[6]),Math.min(c[1],c[3],c[5],c[7]),Math.max(c[0],c[2],c[4],c[6]),Math.max(c[1],c[3],c[5],c[7])];boxes.set(c,b);}return b;};
 const next=()=>slot+rows.length;
 function build(items){
  const id=rows.length;rows.push(null);
  const bb=items.map(bounds),lo=[Math.min(...bb.map(b=>b[0])),Math.min(...bb.map(b=>b[1]))],hi=[Math.max(...bb.map(b=>b[2])),Math.max(...bb.map(b=>b[3]))];
  if(items.length<=4){const from=next();rows.push(...items);rows[id]=[...lo,...hi,0,0,from,items.length,-2,0,0,0];}
  else{const a=hi[0]-lo[0]>=hi[1]-lo[1]?0:1;items.sort((x,y)=>{const b=bounds(x),c=bounds(y);return (b[a]+b[a+2])-(c[a]+c[a+2]);});const m=items.length>>1,l=build(items.slice(0,m)),r=build(items.slice(m));rows[id]=[...lo,...hi,l,r,0,0,-1,0,0,0];}
  return slot+id;
 }
 for(const g of model.glyphs)rows.push(Array(12).fill(0));
 const glyphs=[];
 for(const g of model.glyphs){
  const start=rows.length,root=build(g.items.slice()),indices=new Map();
  for(let i=start;i<rows.length;i++)indices.set(rows[i],slot+i);
  const cells=clockGridCandidates(g),pointers=[],gridStart=next(),gridSize=HOME_CLOCK_GRID;
  for(const cell of cells){
   rows.push([pointers.length,cell.length,0,0,0,0,0,0,0,0,0,0]);
   for(const i of cell){const row=indices.get(g.items[i]);if(row===undefined)throw Error("Missing clock curve index");pointers.push(row);}
  }
  const pointerStart=next();
  for(let i=0;i<pointers.length;i+=12){const row=pointers.slice(i,i+12);while(row.length<12)row.push(0);rows.push(row);}
  // Packed buffer owns the controls; placement needs only these metadata.
  const {items,...placement}=g;glyphs.push({...placement,root,gridStart,gridSize,pointerStart});
 }
 const packed=Float32Array.from(rows.flat());
 if(packed.byteLength>limit)throw Error("Home clock geometry budget exceeded");
 return {model:{...model,glyphs},packed};
}
export function prepareClockEntry({text,style,referenceSize,detail,slot,limit}){
 const prepare=detail?prepareDetailClock:prepareHomeClock;
 let model;
 try{model=prepare(text,style,referenceSize);}
 catch(error){
  if(referenceSize===HOME_CLOCK_REFERENCE_SIZE)throw error;
  console.warn("Current-size clock fallback:",String(error));
  model={...prepare(text,style,HOME_CLOCK_REFERENCE_SIZE),referenceFallback:true};
 }
 return packClockModel(model,slot,limit);
}
