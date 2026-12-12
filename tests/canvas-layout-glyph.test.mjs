import test from "node:test";
import assert from "node:assert/strict";
import {gridLayoutGlyph,GRID_COUNTS} from "../studio/previews/canvas-controls.js";
test("filled layout glyphs preserve square cells and correct multiplicity",()=>{for(const n of GRID_COUNTS){const svg=gridLayoutGlyph(n);assert.match(svg,/fill="currentColor" stroke="none"/);assert.equal((svg.match(/<rect /g)||[]).length,n*n);for(const m of svg.matchAll(/width="([^"]+)" height="([^"]+)" rx="([^"]+)"/g)){assert.equal(m[1],m[2]);assert.ok(+m[3]>0&&+m[3]<+m[1]/2);}}assert.throws(()=>gridLayoutGlyph(4),RangeError);});
