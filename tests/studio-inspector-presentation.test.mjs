import test from "node:test";
import assert from "node:assert/strict";
import {inspectorPresentation,popoutGlyphGeometry} from "../studio/previews/canvas-controls.js";
test("original expand glyph is reserved for mobile and tablet device classes",()=>{
 assert.equal(inspectorPresentation({}).icon,"popout");
 assert.equal(inspectorPresentation({userAgent:"Mozilla iPhone"}).icon,"expand");
 assert.equal(inspectorPresentation({platform:"MacIntel",maxTouchPoints:5}).icon,"expand");
 assert.equal(inspectorPresentation({userAgent:"Mozilla Android"}).label,"Expand inspector");
 assert.equal(inspectorPresentation({coarse:true}).icon,"expand");
 assert.equal(inspectorPresentation({userAgent:"Mozilla Macintosh",platform:"MacIntel",maxTouchPoints:0}).label,"Pop out inspector");
});

test("Popout arrow fits existing icon bounds and centers actual glyph ink",()=>{
 const m={actualBoundingBoxLeft:-3,actualBoundingBoxRight:22,actualBoundingBoxAscent:21,actualBoundingBoxDescent:-2};
 const g=popoutGlyphGeometry(m),s=g.size/32;
 assert.ok(Math.abs(g.x+(m.actualBoundingBoxRight-m.actualBoundingBoxLeft)*s/2-12)<1e-9);
 assert.ok(Math.abs(g.y+(m.actualBoundingBoxDescent-m.actualBoundingBoxAscent)*s/2-12)<1e-9);
 assert.equal(Math.max(m.actualBoundingBoxLeft+m.actualBoundingBoxRight,m.actualBoundingBoxAscent+m.actualBoundingBoxDescent)*s,18);
});
