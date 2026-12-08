import test from "node:test";
import assert from "node:assert/strict";
import {inspectorPresentation} from "../studio/previews/canvas-controls.js";
test("original expand glyph is reserved for mobile and tablet device classes",()=>{
 assert.equal(inspectorPresentation({}).icon,"popout");
 assert.equal(inspectorPresentation({userAgent:"Mozilla iPhone"}).icon,"expand");
 assert.equal(inspectorPresentation({platform:"MacIntel",maxTouchPoints:5}).icon,"expand");
 assert.equal(inspectorPresentation({userAgent:"Mozilla Android"}).label,"Expand inspector");
 assert.equal(inspectorPresentation({coarse:true}).icon,"expand");
 assert.equal(inspectorPresentation({userAgent:"Mozilla Macintosh",platform:"MacIntel",maxTouchPoints:0}).label,"Pop out inspector");
});
