import {prepareStudioCanvasHost} from "../scripts/studio-canvas-renderer.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync,mkdtempSync,rmSync,existsSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {prepareMosaicShader,EDITABLE_NAMES,functionBody,applyMosaicEdits,applyMosaicMaterial,materialCurve} from "../studio/previews/mosaic-shader-tools.js";
import {packageStudio} from "../scripts/package-studio-previews.mjs";
const source=readFileSync(new URL("../sites/_apex/assets/home-dashboard/dashboard-gpu-glass.wgsl",import.meta.url),"utf8");
test("Studio exposes actual clock material equations while preserving apex shader",()=>{
 const studio=prepareMosaicShader(source);
 assert.notEqual(studio,source);
 assert.equal(EDITABLE_NAMES.length,29);
 for(const name of EDITABLE_NAMES)assert.ok(functionBody(studio,name).length>0,name);
 for(const name of ["clockTintCandidate","clockTintAdd","clockTintAtScale","clockHighlightLobe","clockTextVibrancy","clockBlurDistribution"])
   assert.equal(functionBody(studio,name),functionBody(source,name));
 const edited=applyMosaicEdits(studio,{studioRetention:"return 0.3;",studioExposure:"return c*.5;"});
 assert.equal(functionBody(edited,"studioRetention"),"return 0.3;");
 assert.equal(functionBody(edited,"studioExposure"),"return c*.5;");
 assert.equal(functionBody(edited,"clockTintCandidate"),functionBody(studio,"clockTintCandidate"));
 assert.equal(applyMosaicEdits(studio,{}),studio);
 assert.equal(applyMosaicEdits(studio,{unknown:"return 0.0;"}),studio);
 assert.throws(()=>applyMosaicEdits(studio,{studioRetention:1}),/Invalid function body/);
});
test("Mosaic editor is isolated to Canvas while landing keeps the adjustable shader and interaction runtime",()=>{
 const dir=mkdtempSync(join(tmpdir(),"studio-mosaic-test-"));
 try{
  packageStudio(dir);
  const landing=readFileSync(join(dir,"landing-page.html"),"utf8");
  const canvas=readFileSync(join(dir,"canvas.html"),"utf8");
  assert.match(canvas,/mosaic-lab\.js\?v=/);assert.match(canvas,/mosaic-lab\.css\?v=/);
  assert.doesNotMatch(canvas,/src="\/assets\/studio-topbar\.js/);assert.match(landing,/src="\/assets\/studio-topbar\.js/);
  const compact=readFileSync(join(dir,"assets/mosaic-canvas-study.css"),"utf8");assert.match(compact,/#global-menu,#studio-custom-github-position,\.workspace-footer\)\{display:none!important\}/);assert.match(compact,/--global-menu-height:0px/);assert.match(readFileSync(join(dir,"assets/mosaic-lab.css"),"utf8"),/mosaic-simple-tabs/);
  assert.match(canvas,/data-studio-preview="landing-page" data-studio-canvas="true"/);
  assert.match(canvas,/data-studio-projects-clock data-canvas-specimen[^>]*>LP 26<\/button>/);
  assert.doesNotMatch(canvas,/data-studio-extra-clock=|data-studio-utility=/);
  assert.match(landing,/data-studio-extra-clock="signin"/);
  const specimenGroup=canvas.match(/<div class="cta6-bottom-action"[^>]*>([\s\S]*?)<\/div>/)[1];
  assert.equal((specimenGroup.match(/<button\b/g)||[]).length,1);assert.doesNotMatch(specimenGroup,/<a\b/);
  assert.match(canvas,/id="studio-mosaic-drawer"[^>]*inert/);
  assert.ok(canvas.indexOf('id="studio-mosaic-drawer"')<canvas.indexOf('src="/assets/studio-preview.js?'));
  assert.ok(canvas.indexOf('id="studio-mosaic-toggle"')<canvas.indexOf('src="/assets/studio-preview.js?'));
  assert.match(canvas,/id="studio-mosaic-toggle"[^>]*aria-controls="studio-mosaic-drawer"/);
  assert.doesNotMatch(landing,/mosaic-lab|id="studio-mosaic-drawer"/);
  assert.match(landing,/mosaic-interaction\.js\?v=/);
  assert.match(landing,/href="\/canvas"/);
  assert.ok(!existsSync(join(dir,"project-example.html")));
  assert.doesNotMatch(landing,/studio-topbar-lab|name="studio-topbar"/);
  assert.match(canvas,/canvas-controls\.css\?v=/);
  assert.equal(readFileSync(join(dir,"assets/home-dashboard/dashboard-gpu-glass.wgsl"),"utf8"),source);
  // Only the Studio utility resting pigment may differ from the shared shader.
  const original=prepareMosaicShader(source);
  const black="color=mix(vec3<f32>(0.0),color,clamp(region.optics.w,0.0,1.0));";
  assert.equal(original.split(black).length,2);
  assert.equal(readFileSync(join(dir,"assets/home-dashboard/studio-mosaic-glass.wgsl"),"utf8"),
    original.replace(black,"color=mix(vec3<f32>(25.0,27.0,33.0)/255.0,color,clamp(region.optics.w,0.0,1.0));\n    let utilityStroke=clamp(0.5-(silhouetteSigned+pointScale)/nativeWidth,0.0,1.0);\n    color=mix(color,vec3<f32>(1.0),(1.0-utilityStroke)*(34.0/255.0));"));
  const renderer=readFileSync(join(dir,"assets/home-dashboard/dashboard-gpu-renderer.js"),"utf8");
  assert.match(renderer,/rendererDesign\.mosaic\(document.body\)\?liveMosaicShader/);
  const design=readFileSync(join(dir,"assets/home-dashboard/dashboard-renderer-design.js"),"utf8");
  assert.match(design,/body.dataset.studioPreview==="landing-page"/);
  assert.equal(renderer,prepareStudioCanvasHost("dashboard-gpu-renderer.js",readFileSync(new URL("../sites/_apex/assets/home-dashboard/dashboard-gpu-renderer.js",import.meta.url),"utf8")));
  assert.match(renderer,/rendererDesign\.mosaic\(document.body\)\?"studio-mosaic-glass\.wgsl"/);
  assert.match(renderer,/owner===studioClock\?\.owner\?3:owner.hasAttribute/);
  assert.match(renderer,/routeScreenLanes\(routeScreen,routeReferenceScreen,dpr\)/);assert.match(renderer,/sourceScale=rendererDesign.sourceScale\(continuous,dpr\)/);assert.match(design,/sourceScale:\(continuous,dpr\)=>continuous\?Math.max\(2,dpr\):dpr/);assert.match(renderer,/title.id!=="dashboard-title"/);
  const shader=readFileSync(join(dir,"assets/home-dashboard/studio-mosaic-glass.wgsl"),"utf8");
  assert.match(shader,/let clockEdgeWidth=select\(nativeWidth,actionFootprint,glassTitle&&silhouettes\[in\.tileIndex\]\.params\.y==3\.0\)/);
  assert.match(shader,/clockTextVibrancy\(base,signed,field\.yz,pointScale,clockEdgeWidth\)/);
  assert.match(readFileSync(join(dir,"assets/home-dashboard/dashboard-glass-continuous.js"),"utf8"),/homeClockField\(title,q,d\),-1\.0/);
  assert.match(readFileSync(join(dir,"_redirects"),"utf8"),/\/landing-screen \/landing-page 302/);
 }finally{rmSync(dir,{recursive:true,force:true})}
});

test("practical controls compose with advanced edits and preserve untouched defaults",()=>{
 const base=prepareMosaicShader(source);
 assert.equal(applyMosaicMaterial(base,{}),base);
 assert.deepEqual(materialCurve({brightness:[0,1,2,8,-2]},"brightness"),[0,1,2,2,0]);
 const edited=applyMosaicEdits(base,{studioRetention:"return .3;"});
 const changed=applyMosaicMaterial(edited,{brightness:[0,1,1,1,1],intensity:.5,refractionStrength:0});
 assert.equal(functionBody(changed,"studioRetention_advanced"),"return .3;");
 assert.match(functionBody(changed,"studioRetention"),/studioControl_brightness/);
 assert.match(functionBody(changed,"clockHighlightLobe"),/0.500000/);
 assert.match(functionBody(changed,"studioRefraction"),/amount\*0.000000/);
 assert.equal(functionBody(changed,"clockTintCandidate"),functionBody(base,"clockTintCandidate"));
});

test("destination glyph region clips extreme scales to the visible optical halo",async()=>{
 const dir=mkdtempSync(join(tmpdir(),"studio-clock-screen-"));
 try{
  packageStudio(dir);
  const {clockScreenRegion,screenClockField,routeScreenLanes}=await import(new URL("file://"+join(dir,"assets/mosaic-screen-clock.js")));
  const r=clockScreenRegion({left:-10000,top:-2000},20000,4000,[-5,-3,20010,4002],2,1.2,44,2560,1800,4096);
  assert.ok(r.width<=2560+110&&r.height<=1800+110);
  assert.deepEqual(r.pixelOrigin,[-55,-55]);assert.equal(r.density,2.4);
  assert.ok(r.offset[0]>10000);
  const display={region:r,width:300,height:80,receipt:{maskDpr:2}};
  const ref={region:{...r,offset:[17,23],pixelOrigin:[5,7],width:321,height:99},receipt:{maskDpr:3}};
  const lanes=routeScreenLanes(display,ref,2);assert.deepEqual([...lanes.slice(0,7)],[17,23,300,80,2,4,1.5]);assert.deepEqual([...lanes.slice(12,16)],[5,7,...r.shift.map(Math.fround)]);assert.deepEqual([...lanes.slice(17)],[321,99,0]);
  assert.equal(clockScreenRegion({left:9000,top:0},100,100,[0,0,100,100],1,1,44,1280,900,4096),null);
  const alpha=new Uint8Array([0,0,0,0,128,255,0,255,255]);
  const f=screenClockField(alpha,3,3,2);
  assert.ok(f instanceof Float32Array);assert.ok([...f].every(Number.isFinite));
  assert.equal(f[4*4+3],Math.fround(128/255));
  assert.ok(f[0]>0&&f[8*4]<0);
 }finally{rmSync(dir,{recursive:true,force:true});}
});

test("All Mosaic targets expose independent inherited interaction states and GPU material lanes",async()=>{
 const {resolvedState,interpolateState,materialLanes,liveMosaicShader,variantId,shaderSignature}=await import("../studio/previews/mosaic-states.js");
 const cfg={downloads:{rest:{fields:{scale:1.1},material:{intensity:.8}},hover:{fields:{scale:1.2,text:"Get files"},material:{intensity:.2,edge:[0,.5,1,1.5,2]},tint:{hex:"#ff0000",enabled:true,alpha:.8},edits:{studioExposure:"return c*.5;"}},hold:{fields:{scale:.95}},click:{material:{blur:2}}}};
 const a=resolvedState(cfg,"downloads","rest"),b=resolvedState(cfg,"downloads","hover");
 assert.equal(a.fields.scale,1.1);assert.equal(b.fields.scale,1.32);assert.equal(b.fields.text,"Get files");
 assert.equal(resolvedState(cfg,"signin","hover").material.intensity,1);
 const mid=interpolateState(a,b,.5);assert.ok(Math.abs(mid.fields.scale-1.21)<1e-9);assert.equal(mid.material.intensity,.5);assert.equal(mid.rgba[3],.4);
 assert.equal(materialLanes(mid).length,40);assert.equal(materialLanes(mid)[34],variantId("downloads","hover"));assert.equal(materialLanes(mid)[39],1);
 assert.equal(materialLanes(mid)[9],.5);assert.equal(materialLanes(mid)[13],1.5);
 const shader=liveMosaicShader(prepareMosaicShader(source),cfg,{});
 assert.match(shader,/studioReadState\(in.tileIndex\)/);assert.match(shader,/arrayLength\(&silhouettes\)\/3u/);
 assert.match(shader,/studioValues\[34\]==10\.0\)\{return c\*\.5;\}/);
 assert.notEqual(shaderSignature(cfg),shaderSignature({}));
});

test("Studio destination texture capacity is independent of the exact uploaded glyph extent",async()=>{
 const dir=mkdtempSync(join(tmpdir(),"studio-clock-capacity-"));
 try{
  packageStudio(dir);
  const {studioClockTextureExtent}=await import(new URL("file://"+join(dir,"assets/mosaic-screen-clock.js")));
  const limit=4096,format="rgba32float",old={format,texture:{width:320,height:128}};
  assert.deepEqual(studioClockTextureExtent(291,91,format,null,limit,true),[320,128]);
  assert.deepEqual(studioClockTextureExtent(305,96,format,old,limit,true),[320,128]);
  assert.deepEqual(studioClockTextureExtent(289,89,format,old,limit,true),[320,128]);
  assert.deepEqual(studioClockTextureExtent(321,96,format,old,limit,true),[384,128]);
  assert.deepEqual(studioClockTextureExtent(40,30,format,old,limit,true),[64,64]);
  assert.deepEqual(studioClockTextureExtent(305,96,format,old,limit,false),[305,96]);
  assert.deepEqual(studioClockTextureExtent(1000,100,format,null,1000,true),[1000,128]);
  const shader=readFileSync(join(dir,"assets/home-dashboard/studio-mosaic-glass.wgsl"),"utf8");
  assert.match(shader,/min\(vec2<i32>\(textureDimensions\(titleGlyphAlpha,0\)\),vec2<i32>\(title.coverageMeta.yz\)\)/);
  const {liveMosaicShader}=await import("../studio/previews/mosaic-states.js");
  const fragment=liveMosaicShader(shader,{},{}).split("fn fsGlass(")[1];
  assert.ok(fragment.indexOf("{discard;}")<fragment.indexOf("studioReadState(in.tileIndex)"));
  const renderer=readFileSync(join(dir,"assets/home-dashboard/dashboard-gpu-renderer.js"),"utf8");
  assert.match(renderer,/event.detail\?\.urgent\)pointerPressFramePending=true/);
 }finally{rmSync(dir,{recursive:true,force:true})}
});

test("Middle Mosaic controls use 90ms hover and normal enabled hold and click interactions",async()=>{
 const {timing,resolvedState,normalizeMiddleInteraction}=await import("../studio/previews/mosaic-states.js");
 for(const name of ["action","signin","downloads","settings"]){
  assert.deepEqual(timing({},name,"hover"),{enabled:true,start:90,end:90});
  assert.deepEqual(timing({},name,"hold"),{enabled:true,start:45,end:85});
  assert.deepEqual(timing({},name,"click"),{enabled:true,start:35,end:85});
  const rest=resolvedState({},name,"rest").fields.scale;
  assert.equal(resolvedState({},name,"hover").fields.scale,rest*1.04);
  for(const state of ["hold","click"])assert.equal(resolvedState({},name,state).fields.scale,rest*1.04*.97);
 }
 assert.deepEqual(timing({},"brand","hover"),{enabled:true,start:180,end:180});
 assert.deepEqual(timing({},"brand","click"),{enabled:false,start:180,end:180});
 const config={action:{rest:{fields:{scale:1.1}},hover:{fields:{scale:1,gain:.8},material:{intensity:.7}},hold:{fields:{scale:1}},click:{fields:{scale:1},tint:{hex:"#ffaa00"}},timings:{hover:{start:0},hold:{enabled:false},click:{enabled:false}}},brand:{timings:{hover:{start:10}}}};
 const legacy={action:{hover:false,press:false,hoverScale:1,pressScale:1,hoverGain:1.2,font:"Custom"},brand:{hover:false}};
 const out=normalizeMiddleInteraction(config,legacy);
 assert.deepEqual(out.config.action.timings,{});
 assert.deepEqual(out.config.action.hover,{fields:{gain:.8},material:{intensity:.7}});
 assert.deepEqual(out.config.action.rest,{fields:{scale:1.1}});
 assert.deepEqual(out.config.action.click,{fields:{},tint:{hex:"#ffaa00"}});
 assert.deepEqual(out.legacy.action,{hoverGain:1.2,font:"Custom"});
 assert.deepEqual(out.config.brand,{timings:{hover:{start:10}}});
 assert.deepEqual(out.legacy.brand,{hover:false});
 assert.equal(timing({action:{timings:{hover:{start:150}}}},"action","hover").start,150);
 assert.equal(resolvedState({action:{click:{fields:{scale:.8}}}},"action","click").fields.scale,1.039*.8);
});


test("Middle CTA feedback accelerates immediately and presses from the visible scale",async()=>{
 const {middleEase,middlePressScale}=await import("../studio/previews/mosaic-interaction.js");
 assert.equal(middleEase(0),0);assert.equal(middleEase(1),1);
 assert.ok(middleEase(1/6)>.4);assert.ok(middleEase(.5)>.85);
 const rest=1.039,hover=rest*1.04,held=hover*.97;
 assert.equal(middlePressScale(hover,held),held);
 assert.equal(middlePressScale(rest,held),rest*.97);
 assert.ok(middlePressScale(rest*1.01,held)<rest*1.01);
});


test("Canvas evaluation backdrops are deterministic authored sources",async()=>{
 const {BACKDROPS,backdropSVG}=await import("../studio/previews/mosaic-canvas-study.js");
 assert.equal(backdropSVG("photo"),null);assert.deepEqual(BACKDROPS,["photo","color","gradient","bands","checker"]);assert.ok(!BACKDROPS.some(n=>["detail","white","black","charcoal","gray"].includes(n)));assert.equal(backdropSVG("detail"),null);assert.equal(backdropSVG("spectrum"),null);
 for(const name of BACKDROPS.filter(n=>n!=="photo")){const image=backdropSVG(name);assert.match(image,/^<svg xmlns=/);assert.equal(image,backdropSVG(name));assert.match(image,/<\/svg>$/);}
 assert.match(backdropSVG("white"),/#ffffff/);assert.match(backdropSVG("black"),/#000000/);
 assert.match(backdropSVG("color","#123456"),/#123456/);assert.doesNotMatch(backdropSVG("color",'<script>'),/<script>/);
 const dir=mkdtempSync(join(tmpdir(),"studio-canvas-study-"));
 try{packageStudio(dir);const canvas=readFileSync(join(dir,"canvas.html"),"utf8"),landing=readFileSync(join(dir,"landing-page.html"),"utf8");
 assert.match(canvas,/mosaic-canvas-study\.css\?v=/);assert.doesNotMatch(landing,/mosaic-canvas-study/);
 const renderer=readFileSync(join(dir,"assets/home-dashboard/dashboard-gpu-renderer.js"),"utf8");assert.match(renderer,/mosaicLayoutDirty\|\|canvasStudy\?\[\]/);assert.match(renderer,/!canvasStudy\)studioEmission\?\.draw/);
 }finally{rmSync(dir,{recursive:true,force:true})}
});

test("Standalone Canvas material starts independently of landing target states",async()=>{const {freshSpecimen,CANVAS_MATERIAL_KEY}=await import("../studio/previews/mosaic-lab.js");const a=freshSpecimen(),b=freshSpecimen();assert.equal(a.fields.text,"LP 26");assert.equal(a.fields.scale,1);assert.equal(a.fields.size,96);a.material.edge[0]=0;assert.equal(b.material.edge[0],1);assert.notEqual(CANVAS_MATERIAL_KEY,"dofinances.studio.mosaic.states.v1");});

test("Adaptive Canvas uses one vertical curve editor and preserves the fixed shader knots",async()=>{
 const {ADAPTIVE_AXES,adaptiveDragValue,freshSpecimen}=await import("../studio/previews/mosaic-lab.js");
 assert.deepEqual(ADAPTIVE_AXES.map(a=>a[0]),["edge","brightness","busyness","darkness","scale"]);
 for(const [start,delta,height,expected] of [[1,-50,100,2],[1,50,100,0],[1,-12.5,100,1.25],[.5,100,100,0],[1.8,-100,100,2],[1.23,0,100,1.23]])assert.equal(adaptiveDragValue(start,delta,height),expected);
 const model=freshSpecimen();for(const [key] of ADAPTIVE_AXES)assert.deepEqual(model.material[key],[1,1,1,1,1]);
 const read=p=>readFileSync(new URL("../studio/previews/"+p,import.meta.url),"utf8");
 const lab=read("mosaic-lab.js"),css=read("mosaic-lab.css"),study=read("mosaic-canvas-study.js");
 assert.doesNotMatch(lab,/mosaic-description|Changes apply directly to the specimen|el\("details"|mosaic-curve-grid/);
 assert.match(lab,/aria-orientation":"vertical"/);
 assert.match(lab,/l\+i\*\(r-l\)\/4/);
 assert.match(css,/grid-template-columns:108px minmax\(0,1fr\)/);
 assert.doesNotMatch(study,/mosaic-study-receipt/);assert.match(study,/ariaLabel:"Reset backdrop"/);
 const colors=ADAPTIVE_AXES.map(([key])=>css.match(new RegExp('\\.mosaic-adaptive-editor\\[data-curve="' + key + '"\\][^\\n]*?\\{--curve-accent:(#[0-9A-Fa-f]{6})\\}'))?.[1]);
 assert.ok(colors.every(Boolean));assert.equal(new Set(colors).size,5);
});

test("Canvas inspector is collapsible independently of the tool rail selection",()=>{
 const read=p=>readFileSync(new URL("../studio/previews/"+p,import.meta.url),"utf8");
 const lab=read("mosaic-lab.js"),css=read("mosaic-lab.css"),study=read("mosaic-canvas-study.css");
 assert.match(lab,/toggle\.hidden=true/);assert.match(lab,/current===key&&railSelected&&drawer\.dataset\.open==="true"/);assert.match(lab,/collapse\.onclick=\(\)=>\{setOpen\(false\);syncNav\(\);\}/);assert.match(lab,/panel\.hidden=panel\.inert=!open/);assert.match(lab,/drawer\.inert=false/);assert.match(lab,/canvas-tool-rail/);
 assert.match(css,/#studio-mosaic-toggle\[hidden\]\{display:none!important\}/);
 assert.doesNotMatch(css,/#studio-mosaic-drawer\[data-section=adaptive\]\{height:auto\}/);
 assert.match(css,/\.mosaic-adaptive-fields input\{position:absolute;top:-4px/);
 assert.match(css,/\.mosaic-adaptive-heading\{[^}]*padding:0 2px 12px/);
 assert.match(study,/background-position:right 10px center/);
 assert.match(study,/appearance:none;-webkit-appearance:none;padding-right:29px/);
});

test("Canvas compact controls expose exact grid counts and discrete weight values",async()=>{
 const {GRID_COUNTS,FONT_WEIGHTS,rgbToHSV,hsvToRGB}=await import("../studio/previews/canvas-controls.js");
 assert.deepEqual(GRID_COUNTS.map(n=>n*n),[1,4,9]);
 assert.deepEqual(FONT_WEIGHTS,[100,200,300,400,500,600,700,800,900,950]);
 for(const c of [[0,0,0],[255,255,255],[18,58,188],[255,0,0],[60,99,122]])assert.deepEqual(hsvToRGB(...rgbToHSV(c)),c);
 const {freshSpecimen}=await import("../studio/previews/mosaic-lab.js");
 assert.equal(freshSpecimen().fields.grid,1);
 assert.equal(freshSpecimen().fields.italic,false);
 assert.equal(freshSpecimen().fields.underline,false);
});

test("Canvas perimeter bounds reclaim space when the inspector closes",async()=>{
 const {canvasStageBounds}=await import("../studio/previews/mosaic-canvas-study.js");
 const base={width:1280,height:844,headerBottom:56,footerTop:786,railRight:62,mobile:false};
 const closed=canvasStageBounds(base),open=canvasStageBounds({...base,inspector:{left:936,top:64}});
 assert.equal(closed.width,1194);assert.equal(open.width,850);assert.equal(closed.height,open.height);
 assert.ok(closed.x>open.x);
 const mobile={width:390,height:844,headerBottom:100,footerTop:740,railRight:56,mobile:true};
 const mc=canvasStageBounds(mobile),mo=canvasStageBounds({...mobile,inspector:{left:64,top:410}});
 assert.equal(mc.width,mo.width);assert.ok(mc.height>mo.height&&mc.y>mo.y);
});

test("Canvas captured touch range uses endpoint insets and exact quantized steps",async()=>{
 const {rangeValueAt}=await import("../studio/previews/canvas-controls.js");
 for(const [x,min,max,step,expected] of [[0,0,2,.01,0],[100,0,2,.01,1],[200,0,2,.01,2],[100,-8,8,.1,0],[100,.25,3,.01,1.63],[100,0,255,1,128],[100,0,9,1,5]])assert.equal(rangeValueAt(x,0,200,min,max,step),expected);
 const css=readFileSync(new URL("../studio/previews/canvas-controls.css",import.meta.url),"utf8");
 assert.match(css,/touch-action:none;min-width:0;min-height:36px/);
 assert.match(css,/height:48px;min-height:48px;flex-wrap:nowrap/);
});

test("Canvas shared control styles do not override selected or specialized controls",()=>{
 const css=readFileSync(new URL("../studio/previews/canvas-controls.css",import.meta.url),"utf8");
 assert.ok(css.includes(":is(.canvas-control-panel,#mosaic-canvas-study,#studio-mosaic-lab,#canvas-tool-rail) :where(button,select,input:not([type=range]):not([type=color]):not([type=checkbox]))"));
 assert.ok(!css.includes(":is(.canvas-control-panel,#mosaic-canvas-study,#studio-mosaic-lab,#canvas-tool-rail) :is(button,select,input:not([type=range]):not([type=color]):not([type=checkbox]))"));
});


test("Canvas zoom preserves its pointer anchor and bounds its movable center",async()=>{
 const {zoomCanvasView,limitCanvasView,VIEW_MIN,VIEW_MAX}=await import("../studio/previews/mosaic-canvas-study.js");
 const center={x:300,y:200},anchor={x:450,y:250},v={x:10,y:-10,zoom:1};
 assert.deepEqual(zoomCanvasView(v,center,anchor,2),{x:-130,y:-70,zoom:2});
 assert.deepEqual(zoomCanvasView(zoomCanvasView(v,center,anchor,2),center,anchor,.5),v);
 assert.equal(zoomCanvasView(v,center,anchor,100).zoom,VIEW_MAX);
 assert.equal(zoomCanvasView(v,center,anchor,.001).zoom,VIEW_MIN);
 assert.deepEqual(limitCanvasView({x:1000,y:-1000,zoom:2},{width:300,height:200}),{x:150,y:-100,zoom:2});
});

test("Canvas checkerboard keeps square cells at the actual viewport aspect ratio",async()=>{
 const {backdropSVG}=await import("../studio/previews/mosaic-canvas-study.js");
 const svg=backdropSVG("checker","#ffffff",390,844);
 assert.match(svg,/width="390" height="844" viewBox="0 0 390 844"/);
 assert.match(svg,/pattern id="p" width="100" height="100"/);
 assert.match(svg,/width="50" height="50"/);
});

 test("Canvas perimeter toolbar exposes the requested controls without redundant tint or close buttons",()=>{
 const read=p=>readFileSync(new URL("../studio/previews/"+p,import.meta.url),"utf8");
 const controls=read("canvas-controls.js"),lab=read("mosaic-lab.js"),study=read("mosaic-canvas-study.js");
 assert.match(controls,/canvas-bottom-tint/);assert.match(study,/canvas-backdrop-color/);assert.match(study,/label.prepend\(colorGroup\)/);assert.doesNotMatch(controls,/saveButton/);
 assert.doesNotMatch(lab,/slider\(tint,"Tint strength"/);assert.match(lab,/popped\?reset:collapse,inspectorActions/);
 assert.match(study,/document\.body\.append\(surface,tools\)/);assert.match(study,/canvas-header-reset/);assert.doesNotMatch(lab,/canvas-review-all/);assert.doesNotMatch(lab,/canvas-secondary-tools/);assert.match(study,/canvas-backdrop-segments/);assert.match(study,/segments\.forEach/);assert.match(controls,/textHost\.prepend\(toolbar,mobileDetails\)/);assert.match(study,/footerTop=Math\.min\(tools\.getBoundingClientRect\(\)\.top,!mobile&&!expanded&&inspector\?inspector\.top:Infinity\)/);assert.match(controls,/picker-rows/);assert.match(controls,/\["R","G","B"\]\.map/);assert.match(controls,/field\("Alpha",0,1,\.01/);assert.doesNotMatch(controls,/canvas-color-channels/);assert.match(lab,/group\("tint","Style"\)/);assert.match(lab,/group\("text","Shape"\)/);assert.match(lab,/CANVAS_STYLES\.map/);assert.match(lab,/\["Activity","active"/);assert.match(lab,/\["Appearance","scheme"/);
 });

 test("Canvas controls preserve compact icon sizing, a semantic tint switch and the three grid choices",()=>{const read=p=>readFileSync(new URL("../studio/previews/"+p,import.meta.url),"utf8");const c=read("canvas-controls.js"),css=read("canvas-controls.css"),s=read("mosaic-canvas-study.js");assert.match(c,/setAttribute\("role","switch"\)/);assert.match(c,/tintSwitch\.setAttribute\("aria-checked",String\(d.enabled===true\)\)/);assert.match(css,/--canvas-rail-inset:5px/);assert.match(css,/--canvas-rail-inset:2px/);assert.match(css,/stroke-width:1\.9;/);assert.match(s,/colorGroup.hidden=color.disabled=inspectorColorLabel.hidden=!\["color","gradient","bands","checker"\].includes\(cfg.backdrop\)/);});

test("Canvas header uses a shared chip geometry and a stable midpoint with an out-of-flow color extension",()=>{
 const read=p=>readFileSync(new URL("../studio/previews/"+p,import.meta.url),"utf8");
 const nav=read("studio-preview.css"),css=read("canvas-controls.css"),study=read("mosaic-canvas-study.js");
 assert.match(nav,/--studio-nav-button-size:36px;--studio-nav-button-radius:10px;--studio-nav-icon-size:18px;--studio-nav-icon-stroke:1\.75/);
 assert.match(css,/grid-template-columns:var\(--studio-nav-button-size\) minmax\(0,1fr\) var\(--studio-nav-button-size\)/);
 assert.match(css,/right:calc\(var\(--canvas-edge\) \+ var\(--canvas-inspector-width\) \+ var\(--studio-nav-left\)\)/);
 assert.match(css,/top:var\(--canvas-console-top\)/);
 assert.match(css,/position:absolute;right:100%;top:-1px/);
 assert.match(css,/transition:transform 160ms var\(--ease-out,cubic-bezier\(\.23,1,\.32,1\)\)/);
 assert.match(study,/e\.detail===0\|\|reducedMotion\.matches/);
 assert.match(study,/turn-=360/);
 assert.match(read("canvas-controls.js"),/refresh:'<path d="M4\.39154787 14\.47213595A8 8 0 1 0 12 4a8\.66666667 8\.66666667 0 0 0-5\.99111111 2\.43555556L4 8\.44444444"\/><path d="M4 4v4\.44444444h4\.44444444"\/>/);
 assert.match(read("mosaic-lab.js"),/iconButton\(popped\?"reset":"refresh","Reset specimen settings"\)/);
 assert.doesNotMatch(study,/setAttribute\("d",/);
 assert.match(study,/reducedMotion\.addEventListener\("change"/);
});

test("Canvas swatches use a single two-pixel border on the visible chip",()=>{
 const css=readFileSync(new URL("../studio/previews/canvas-controls.css",import.meta.url),"utf8");
 assert.ok(css.includes("--canvas-swatch-edge:2px;--canvas-swatch-radius:4px;"));
 assert.ok(css.includes("border:0;border-radius:0;background:transparent;padding:0;cursor:pointer"));
 assert.ok(css.includes("border-radius:var(--canvas-swatch-radius);border:var(--canvas-swatch-edge) solid var(--canvas-line)"));
 assert.ok(css.includes(".canvas-tint-swatch:is(:active,:focus-within)>span{border-color:#fff}"));
 assert.ok(css.includes("--canvas-swatch-radius:5.5px;"));
 assert.ok(css.includes("width:100%;height:100%;place-items:end"));
 assert.ok(!css.includes(".canvas-tint-swatch:focus-within{outline:2px solid"));
});

test("Docked inspector collapse preserves width and separates rail selection",()=>{
 const read=p=>readFileSync(new URL("../studio/previews/"+p,import.meta.url),"utf8"),lab=read("mosaic-lab.js"),css=read("canvas-controls.css");
 assert.match(lab,/panel.hidden=panel.inert=!open/);
 assert.match(lab,/drawer.inert=false/);
 assert.match(lab,/railSelected=false;syncNav\(\)/);
 assert.match(lab,/drawer.animate\(\[\{height:from\+"px"\},\{height:to\+"px"\}\],\{duration:240,easing:"cubic-bezier\(\.22,\.75,\.25,1\)"\}\)/);
 assert.doesNotMatch(lab,/heading.textContent=groups/);
 assert.match(css,/--canvas-inspector-collapsed-height:39px/);
 assert.match(css,/translateX\(-50%\);width:58px/);
});

test("Canvas backdrop modes use authored palette values",async()=>{const {backdropSVG}=await import("../studio/previews/mosaic-canvas-study.js");
 assert.match(backdropSVG("gradient","#123456",1600,900,{gradientFirst:"#123456",gradientSecond:"#abcdef"}),/#123456.*#abcdef/);
 const anchors=["#17131b","#a72a42","#f6bc39","#f4f3e7","#247d58","#2d73c7","#6744b2","#1b1a22"];
 const gradient=backdropSVG("gradient","#ffffff",1600,900,{gradientRainbow:true});
 assert.deepEqual([...gradient.matchAll(/<stop offset="([^"]+)" stop-color="([^"]+)"\/>/g)].map(m=>[Number(m[1]),m[2]]),anchors.map((c,i)=>[i/7,c]));
 assert.match(backdropSVG("bands","#ffffff",1600,900,{stepsColor:"#ff0000"}),/#000000.*#ff0000/);
 const steps=backdropSVG("bands","#ffffff",1600,900,{stepsRainbow:true});
 const originalBoundaries=`<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900" viewBox="0 0 1600 900" preserveAspectRatio="none">${anchors.map((c,i)=>`<rect x="${i*200}" y="0" width="200" height="900" fill="${c}"/>`).join("")}</svg>`;
 assert.equal(steps,originalBoundaries);
 const {migrateCanvasBackdrop}=await import("../studio/previews/mosaic-canvas-study.js");
 assert.deepEqual(migrateCanvasBackdrop({backdrop:"spectrum",stepsRainbow:false,gradientRainbow:true}),{backdrop:"bands",stepsRainbow:true,gradientRainbow:true});
 assert.deepEqual(migrateCanvasBackdrop({backdrop:"gradient",gradientRainbow:false}),{backdrop:"gradient",gradientRainbow:false});
 const checker=backdropSVG("checker","#ffffff",390,844,{checkerFirst:"#123456",checkerSecond:"#abcdef"});
 assert.match(checker,/#123456/);assert.match(checker,/#abcdef/);assert.equal(new Set(checker.match(/#[0-9a-f]{6}/g)).size,2);
});

test("Canvas restores the original Typography glyph and its shared stroke weight",async()=>{
 const {TYPOGRAPHY_GLYPH,CANVAS_ICON_STROKE}=await import("../studio/previews/canvas-controls.js");
 assert.equal(TYPOGRAPHY_GLYPH,"<polyline points=\"4 7 4 4 20 4 20 7\" /> <line x1=\"9\" x2=\"15\" y1=\"20\" y2=\"20\" /> <line x1=\"12\" x2=\"12\" y1=\"4\" y2=\"20\" />");
 assert.equal(CANVAS_ICON_STROKE,1.7);
});

test("Inspector reset resets all owned settings without changing other views",async()=>{
 const {freshSpecimen,resetInspectorModel}=await import("../studio/previews/mosaic-lab.js");
 const m=freshSpecimen(),d=freshSpecimen();
 m.material.intensity=.55;m.material.refractionStrength=2;m.material.edge=[.5,1,1,1,1];m.material.brightness=[1,1,1,1,2];m.fields.gain=.2;
 m.fields.text="Keep this";m.fields.font="Arial";m.fields.scale=2;m.fields.grid=3;m.tint.hex="#ff0000";
 resetInspectorModel(m,"optics");
 assert.deepEqual(m.material,d.material);assert.equal(m.fields.gain,d.fields.gain);
 assert.equal(m.fields.text,"Keep this");assert.equal(m.fields.font,"Arial");assert.equal(m.fields.scale,2);assert.equal(m.tint.hex,"#ff0000");
 resetInspectorModel(m,"text");assert.deepEqual(m.shape,d.shape);assert.equal(m.fields.font,d.fields.font);assert.equal(m.fields.text,"Keep this");assert.equal(m.fields.scale,2);
 resetInspectorModel(m,"tint");assert.equal(m.glass.style,d.glass.style);assert.equal(m.fields.scale,2);assert.equal(m.fields.grid,3);assert.equal(m.tint.hex,"#ff0000");
 resetInspectorModel(m,"tint",{includeTint:true});assert.deepEqual(m.tint,d.tint);
 m.control="other";m.glass.scheme="light";m.glass.active=false;resetInspectorModel(m,"controls");assert.equal(m.control,d.control);assert.equal(m.glass.scheme,"light");assert.equal(m.glass.active,false);assert.ok(!Object.hasOwn(m,"controlSettings"));
});

test("Canvas scale uses a stronger physical detent with drag hysteresis",async()=>{
 const {snapCanvasScale}=await import("../studio/previews/canvas-controls.js");
 for(const n of [.85,.95,1,1.05,1.15])assert.equal(snapCanvasScale(n,120),1);
 for(const n of [.25,.77,1.23,3])assert.equal(snapCanvasScale(n,120),n);
 assert.equal(snapCanvasScale(1.25,120,true),1);
 assert.equal(snapCanvasScale(1.35,120,true),1.35);
 assert.equal(snapCanvasScale(1.2,64),1);
 assert.equal(snapCanvasScale(1.3,64),1.3);
});

test("Canvas rail uses official Shapes, Opacity and Box Dashed glyphs",()=>{const read=p=>readFileSync(new URL("../studio/previews/"+p,import.meta.url),"utf8");const lab=read("mosaic-lab.js"),controls=read("canvas-controls.js");assert.ok(lab.includes("({text:\"shapes\",tint:\"opacity\",controls:\"controls\",optics:\"lens\",coe:\"box-dashed\",shine:\"lamp\",backdrop:\"image\"})"));for(const [name,glyph] of Object.entries({"box-dashed":"<path d=\"M12 12v3\"/> <path d=\"M12 22v-3\"/> <path d=\"m18.268 18.732 1.732-1a2 2 0 0 0 1-1.733V14\"/> <path d=\"M20.7 7 18 8.552\"/> <path d=\"M21 10V8a2 2 0 0 0-1-1.73l-1.732-1\"/> <path d=\"M3 10V8a2 2 0 0 1 1-1.73l1.732-1\"/> <path d=\"M3.3 7 6 8.552\"/> <path d=\"m5.732 18.732-1.732-1A2 2 0 0 1 3 16v-2\"/> <path d=\"m9.268 20.732 1.732 1a2 2 0 0 0 2-.002l1.732-.998\"/> <path d=\"m9.268 3.27 1.732-1a2 2 0 0 1 2 0l1.732 1\"/> <path d=\"m9.468 10.54 2.533 1.462 2.533-1.463\"/>","shapes":"<path d=\"M8.3 10a.7.7 0 0 1-.626-1.079L11.4 3a.7.7 0 0 1 1.198-.043L16.3 8.9a.7.7 0 0 1-.572 1.1Z\"/> <rect x=\"3\" y=\"14\" width=\"7\" height=\"7\" rx=\"1\"/> <circle cx=\"17.5\" cy=\"17.5\" r=\"3.5\"/>","opacity":"<path d=\"M12 3h.01\"/> <path d=\"M12 9h.01\"/> <path d=\"M15 6h.01\"/> <path d=\"M18 3h.01\"/> <path d=\"M21 6v13a2 2 0 0 1-2 2H6\"/> <path d=\"M3 12h.01\"/> <path d=\"M3 18h.01\"/> <path d=\"M3 6h.01\"/> <path d=\"M6 15h.01\"/> <path d=\"M6 3h.01\"/> <path d=\"M6 9h.01\"/> <path d=\"M9 12h.01\"/> <path d=\"M9 6h.01\"/>"}))assert.ok(controls.includes(JSON.stringify(name)+":'"+glyph+"'"),name);});

test("Material choice captions sit outside centered icon-only buttons",()=>{const read=p=>readFileSync(new URL("../studio/previews/"+p,import.meta.url),"utf8");const lab=read("mosaic-lab.js"),css=read("canvas-controls.css");assert.match(lab,/choice\(label,glyphs\[value\],false\)/);assert.match(lab,/return el\("div",\{className:"canvas-material-choice"\},b,caption\)/);assert.match(css,/\.canvas-material-choice>button\.canvas-choice>svg\{\s*display:block;width:48px;height:48px;max-width:100%;max-height:100%;margin:0;stroke-width:2;/);});
