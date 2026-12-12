// Exact host geometry proof: independently evaluate the immutable legacy
// projection and the memoized projection on identical changing DOM inputs.
import assert from "node:assert/strict";
import {writeFileSync,readFileSync} from "node:fs";
import {resolve,join} from "node:path";
import {pathToFileURL} from "node:url";
import {createHash} from "node:crypto";
const root=resolve(process.env.APEX_PERF_PAIR_DIR),file="assets/home-dashboard/dashboard-renderer-layout.js";
const old=await import(pathToFileURL(join(root,"baseline",file))),next=await import(pathToFileURL(join(root,"candidate",file)));
let seed=0x716ca908,count=0,bytes=0;
const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2**32;};
for(let k=0;k<128;k++){
 const data={role:k%4===0?"search-field":k%4===1?"card":k%4===2?"title":"filter-dropdown",material:k%2?"regular":"clear",text:"",icon:false,flat:false,attrs:new Set(),width:1,height:1};
 const node={get dataset(){return {publicProjectGlass:data.role}},get textContent(){return data.text},get offsetWidth(){return data.width},get offsetHeight(){return data.height},
  hasAttribute:n=>data.attrs.has(n),querySelector:q=>q.includes("svg")?data.icon?q:null:data.flat?q:null,matches:()=>false,
  closest:q=>q==="[data-glass-material]"?{getAttribute:()=>data.material}:null,style:{width:"1"}};
 for(let t=0;t<96;t++){
  if(t%8===0){data.width=24+Math.floor(rand()*850);data.height=24+Math.floor(rand()*510);data.material=t%16?"regular":"clear";}
  if(t%3===0){data.text=t%2?"Dynamic text":"";data.icon=!data.icon;data.flat=!data.flat;}
  const radius=t%8<4?"999px":String(Math.floor(data.height/3))+"px";
  const style={borderTopLeftRadius:radius,borderTopRightRadius:radius,borderBottomLeftRadius:radius,borderBottomRightRadius:t%8<4?radius:"8px",getPropertyValue:k=>k==="--cta6-delay"?".125":k==="--project-heading-scale"?".88":"",transform:"none"};
  const rect={left:rand()*1200-200,top:rand()*900-150,width:data.width*(t%8<4?1:.87),height:data.height*(t%8<4?1:.92)};
  const scale=[1,2,3,1.25][Math.floor(t/16)%4],origin=44+rand()*.2,geometry={rect,style};
  const a=new Float64Array(old.makeLayoutData(node,scale,origin,geometry)),b=new Float64Array(next.makeLayoutData(node,scale,origin,geometry));
  assert.ok(Buffer.from(a.buffer).equals(Buffer.from(b.buffer)),JSON.stringify({k,t,a:[...a],b:[...b]}));
  count++;bytes+=a.byteLength;
 }
}
const hash=p=>createHash("sha256").update(readFileSync(p)).digest("hex");
const result={count,bytes,differences:0,reference:hash(join(root,"baseline",file)),candidate:hash(join(root,"candidate",file))};
writeFileSync(resolve(process.env.APEX_PERF_OUTPUT),JSON.stringify(result,null,2)+"\n");console.log(result);
