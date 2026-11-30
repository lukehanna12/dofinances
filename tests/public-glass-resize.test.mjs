import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {glassPaneIntersectsViewport as visible} from "../sites/_apex/assets/home-dashboard/dashboard-glass-model.js";
const renderer=readFileSync(new URL("../sites/_apex/assets/home-dashboard/dashboard-gpu-renderer.js",import.meta.url),"utf8");
test("SVG coverage culls only wholly invisible quads including optical underlay and dismissal bloom",()=>{
 assert.equal(visible([0,601,100,100],800,600),false);
 assert.equal(visible([0,600,100,100],800,600),true);
 assert.equal(visible([0,-101,100,100],800,600),false);
 assert.equal(visible([0,-101,100,100],800,600,-20,600),true);
 assert.equal(visible([0,601,100,100],800,600,0,600,1),true);
 assert.equal(visible([801,0,100,100],800,600,0,600,1),true);
 assert.equal(visible([810,0,100,100],800,600,0,600,1),false);
});
test("public resize coalesces notifications on the existing RAF and keeps a complete GPU submission",()=>{
 const handler=renderer.slice(renderer.indexOf("const onSize=()=>{"),renderer.indexOf("function flushResize()"));
 assert.match(handler,/if\(audit.resizePending\)/);
 assert.match(handler,/requestRender\(\)/);
 assert.doesNotMatch(handler,/engine\.(?:render|rebuild)\(/);
 assert.match(renderer,/const resized=resizing\?engine.flushResize\(\):null/);
 assert.match(renderer,/engine.rebuild\(\{deferDismissedMosaic:true\}\);\s*const animating=engine.render\(\)/);
 assert.match(renderer,/if\(mosaicLayoutDirty&&!mosaicCanDefer\(\)\)rebuild\(\)/);
 assert.match(renderer,/if\(previous\?\.size===size\)return previous/);
 assert.match(renderer,/glassPaneIntersectsViewport\(Array.from\(tileData.subarray\(p,p\+4\)\)/);
});

test("renderer-owned dimension mutations cannot schedule a duplicate route frame",()=>{
 const observer=renderer.slice(renderer.indexOf("const authObserver=routeOutlet?"),renderer.indexOf("if(routeOutlet)authObserver.observe"));
 assert.match(observer,/records\.every\(record=>record\.type==="attributes"&&record\.attributeName==="style"/);
 assert.match(observer,/record\.target===authCanvas\|\|record\.target===projectScrollSpacer/);
 assert.match(observer,/redundantInternalMutations[\s\S]*?return;[\s\S]*?requestRender\(\)/);
 assert.match(renderer,/fixedProjectRoot\(\)&&routeSizeKey\(\)===submittedRouteSize/);
 assert.match(renderer,/if\(authCanvas\.width!==physicalWidth\)authCanvas\.width=physicalWidth/);
 assert.match(renderer,/if\(authCanvas\.height!==height\)authCanvas\.height=height/);
});
test("settled Projects uses the original half mip chain, with full capture retained for artwork and expanded fades",()=>{
 assert.match(renderer,/projectRegionBaseView=scene\.createView\(\{baseMipLevel:halfBase\}\)/);
 const rebuild=renderer.slice(renderer.indexOf("function rebuild("),renderer.indexOf("function buildScene("));
 assert.doesNotMatch(rebuild,/projectRegionScene=rgba16Texture/);
 const capture=renderer.slice(renderer.indexOf("function renderProjectRegionCapture("),renderer.indexOf("function paintTrack("));
 assert.match(capture,/regionData\[b\+3\]<=0&&regionData\[b\+4\]<=0/);
 assert.match(capture,/if\(!visibleSources\.length\)\{[\s\S]*?projectRegionSceneView=projectRegionBaseView[\s\S]*?return;/);
 assert.match(capture,/if\(!projectRegionScene\)\{[\s\S]*?projectRegionScene=rgba16Texture/);
 assert.match(capture,/projectRegionSceneView=projectRegionArtView/);
 assert.match(capture,/pass\.setPipeline\(projectRegionCapturePipeline\)/);
});

test("position-only title updates retain the exact existing finite glyph field",()=>{
 const fn=renderer.slice(renderer.indexOf("function syncGlassTextMask("),renderer.indexOf("function paintAuthPanes("));
 assert.ok(fn.indexOf("!glyphVectorIndex&&geometrySignature===glyphMaskGeometryKey")<fn.indexOf("makeLayoutData(title"));
 assert.match(fn,/glyphMaskGeometryKey=geometrySignature/);
 assert.match(fn,/glyphVectorIndex&&glyphAlphaTexture&&glyphAlphaKey===geometrySignature/);
});

test("Home never builds an unused secondary title reference field",()=>{
 const fn=renderer.slice(renderer.indexOf("function syncGlassTextMask("),renderer.indexOf("function paintAuthPanes("));
 assert.match(fn,/if\(continuous&&!homeBrand\)\{const rw=/);
 assert.match(renderer,/primeHomeTitleContours\(getComputedStyle\(title\)\)/);
});

test("large Home field compute retains the same glyph and material binding",()=>{
 const fn=renderer.slice(renderer.indexOf("function syncGlassTextMask("),renderer.indexOf("function paintAuthPanes("));
 assert.match(fn,/homeBrand&&text==="DoFinances"&&homeClockGpu&&homeClockGpuEligible/);
 assert.match(fn,/gpuClock\?rasterClockAlpha/);assert.match(fn,/homeClockGpu.render\(raster.alpha,width,height,dpr,texture\)/);
 assert.match(fn,/glyphMaskTexture=vector\?\.texture\|\|texture/);
});
