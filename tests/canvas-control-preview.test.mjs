import test from "node:test";
import assert from "node:assert/strict";
import {CONTROL_CHOICES,CONTROL_CATEGORIES,normalizeControl,controlCategory,selectControlCategory,selectControlVariant,controlConfig,sourceGeometry,normalizeControlSettings,controlSettingsFromGlass,controlSourceSupported,decodeControlBackdrop} from "../studio/previews/canvas-control-preview.js";
test("native control gallery covers package control kinds, including all three button appearances",()=>{
 assert.deepEqual([...new Set(CONTROL_CHOICES.map(c=>c.kind))],["button","segmented","glass-segmented","toolbar-segmented","slider","dropdown","toggle","glass-toggle","command-menu"]);
 assert.equal(new Set(CONTROL_CHOICES.map(c=>c.id)).size,11);
 assert.equal(normalizeControl("bad"),"button");
 assert.deepEqual(["button","clear-button","prominent-button"].map(id=>controlConfig(id).style),["regular","clear","prominent"]);
 for(const c of CONTROL_CHOICES){const config=controlConfig(c.id,400);assert.equal(config.kind,c.kind);assert.equal(config.scheme,"dark");assert.ok(c.icon.includes("<"));assert.equal(config.ariaLabel,c.label);}
 assert.equal(controlConfig("slider",150).sliderWidth,126);
 assert.equal(controlConfig("glass-segmented",400).segmentLensProfile,"uikit-motion-preview");
 assert.deepEqual(controlConfig("glass-segmented",400).size,[300,48]);
 assert.deepEqual(controlConfig("glass-segmented",200).size,[176,48]);
 for(const id of ["segmented","toolbar-segmented"])assert.equal(controlConfig(id).segmentLensProfile,undefined);
 assert.deepEqual(sourceGeometry(100,50,100,100,"cover"),{origin:[-49,1],step:[2,2]});
 assert.deepEqual(sourceGeometry(100,50,100,100,"fill"),{origin:[.5,1],step:[1,2]});
});

test("six inspector categories partition all eleven native control variants without changing persisted IDs",()=>{
 assert.deepEqual(CONTROL_CATEGORIES.map(c=>c.id),["button","segmented","slider","dropdown","toggle","command-menu"]);
 assert.deepEqual(CONTROL_CATEGORIES.flatMap(c=>c.variants.map(([id])=>id)),CONTROL_CHOICES.map(c=>c.id));
 for(const category of CONTROL_CATEGORIES){
  for(const [id] of category.variants){
   assert.equal(controlCategory(id),category);
   assert.equal(selectControlCategory(id,category.id),id);
   assert.equal(selectControlVariant(category.id,id),id);
  }
 }
 assert.equal(selectControlCategory("clear-button","segmented"),"segmented");
 assert.equal(selectControlVariant("clear-button","glass-toggle"),"clear-button");
 assert.equal(selectControlCategory("glass-toggle","invalid"),"glass-toggle");
 assert.equal(controlCategory("invalid").id,"button");
});

test("shared Canvas appearance and activity are admitted by package layout",()=>{
 assert.deepEqual(controlSettingsFromGlass({style:"clock",scheme:"light",active:false}),{scheme:"light",windowActive:false});
 assert.deepEqual(normalizeControlSettings(),{scheme:"dark",windowActive:true});
 assert.deepEqual(normalizeControlSettings({scheme:"invalid",windowActive:0}),{scheme:"dark",windowActive:true});
 for(const c of CONTROL_CHOICES){
  const q=controlConfig(c.id,240,{scheme:"light",windowActive:false});
  assert.equal(q.scheme,"light");assert.deepEqual(q.layout,{windowActive:false});
  assert.equal(q.style,c.style??"regular");
 }
});
test("source geometry retains authored crop and nonzero scene origin",()=>{
 assert.deepEqual(sourceGeometry(100,50,100,100,"cover",12,27),{origin:[-37,28],step:[2,2]});
 assert.deepEqual(sourceGeometry(100,50,100,100,"fill",12,27),{origin:[12.5,28],step:[1,2]});
});
test("default authored veil is applied in encoded color before LP26 linear decoding",()=>{
 const decode=x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4;
 const bytes=Uint8ClampedArray.of(0,128,255,255,255,12,0,128);
 assert.deepEqual([...decodeControlBackdrop(bytes,decode)],[decode(0),decode(128/255),decode(1),1,decode(1),decode(12/255),decode(0),128/255]);
 const veil={opacity:Math.fround(.12),rgb:[19,20,21]};
 const expected=Array.from(bytes,(v,i)=>i%4===3?v/255:decode(v/255*(1-veil.opacity)+veil.rgb[i%4]/255*veil.opacity));
 assert.deepEqual([...decodeControlBackdrop(bytes,decode,veil)],expected);
});
test("all 35 wallpapers fit the Controls budget with only the authorized fjord resized",async()=>{
 const {CANVAS_WALLPAPERS}=await import("../studio/previews/canvas-wallpapers.js");
 const unsupported=CANVAS_WALLPAPERS.filter(w=>!controlSourceSupported(w.width,w.height));
 assert.equal(CANVAS_WALLPAPERS.length,35);
 assert.deepEqual(unsupported.map(w=>[w.name,w.width,w.height]),[["Misty fjord coastal village",3856,3474]]);
 const {controlBackdropSize}=await import("../studio/previews/dashboard-canvas-control-source.js");
 const changed=[];
 for(const w of CANVAS_WALLPAPERS){
  const size=controlBackdropSize(w.url,w.width,w.height);
  assert.ok(controlSourceSupported(...size),w.name);
  if(size[0]!==w.width||size[1]!==w.height)changed.push([w.name,...size]);
 }
 assert.deepEqual(changed,[["Misty fjord coastal village",3700,3333]]);
 assert.equal(12_582_912-3700*3333,250812);
 assert.ok(Math.abs(3700/3333/(3856/3474)-1)<.00015);
 assert.deepEqual(controlBackdropSize("https://example.com/other.jpg",3856,3474),[3856,3474]);
 assert.deepEqual(controlBackdropSize(unsupported[0].url,3856,3473),[3856,3473]);
 assert.equal(controlSourceSupported(2400,1600),true);
 assert.equal(controlSourceSupported(4097,1),false);
 assert.equal(controlSourceSupported(4096,3072),true);
 assert.equal(controlSourceSupported(4096,3073),false);
});

test("compositor maps full original cover and fill lattices without a viewport raster",async()=>{
 const {controlBackdropRect}=await import("../studio/previews/dashboard-canvas-control-source.js");
 assert.deepEqual(controlBackdropRect([12,27,100,100],100,50,"cover"),[-38,27,200,100]);
 assert.deepEqual(controlBackdropRect([12,27,100,100],100,50,"fill"),[12,27,100,100]);
 assert.deepEqual(controlBackdropRect([12,27,100,100],100,50,"cover",[.5,1]),[-38,27,200,100]);
 assert.throws(()=>controlBackdropRect([0,0,100,100],100,50,"cover",[0,1]),/Invalid cover/);
 assert.throws(()=>decodeControlBackdrop(Uint8Array.of(0,0,0,128),x=>x,null,true),/opaque/);
});

test("Studio Canvas transforms leave the authorized apex host untouched",async()=>{
 const {readFileSync}=await import("node:fs");
 const {createHash}=await import("node:crypto");
 const {prepareStudioCanvasHost}=await import("../scripts/studio-canvas-renderer.mjs");
 const canonical=readFileSync(new URL("../sites/_apex/assets/home-dashboard/dashboard-gpu-renderer.js",import.meta.url),"utf8");
 // The later optimized-host digest remains independently gated by apex packaging.
 assert.equal(createHash("sha256").update(canonical).digest("hex"),"0302f64cc83c685b62901a2b183a3785b4dcadaaba98abe5de6ae0b4a7da5071");
 assert.ok(!canonical.includes("createCanvasControlSource"));
 assert.ok(prepareStudioCanvasHost("dashboard-gpu-renderer.js",canonical).includes("createCanvasControlSource"));
});
