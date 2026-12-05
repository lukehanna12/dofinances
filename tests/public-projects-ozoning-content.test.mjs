import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {PROJECT_DESCRIPTIONS} from "../sites/_apex/assets/public-projects-catalog.js";
const read=p=>readFileSync(new URL("../sites/_apex/assets/"+p,import.meta.url),"utf8");
test("Ozoning editorial is isolated, source-grounded and retains Overview",()=>{
 const source=read("public-projects-ozoning-content.js"),nav=read("public-project-detail-nav.js");
 assert.match(nav,/if\(index===0\)section.append\(description\);\s*if\(root.dataset.projectDetail==="ozoning-board"\)/);
 assert.match(source,/layout.append\(original\)/);
 assert.match(PROJECT_DESCRIPTIONS["ozoning-board"],/^Ozoning Board is a lightweight MCP/);
 for(const value of ["oz_capabilities","oz_build","oz_vite_project","Sucrase","Acorn","220k","Passed live","December 5, 2026","no live compiler trace".replace("no live","not a live"),"not a hosted compilation"])assert.ok(source.includes(value),value);
 assert.doesNotMatch(source,/new Function\(|\beval\(|fetch\(/);
 assert.match(read("public-projects.css"),/\.public-project-detail\[data-project-detail="ozoning-board"\]/);
});

test("Ozoning editorial reflects current hosted claims and measured evidence",()=>{
 const s=read("public-projects-ozoning-content.js");
 for(const value of ["60918d97","33-43%","84 comparisons","8 ms","1-2 ms","0.2.5","0.3.0","SendMessage","ozBuildVite","13 Google property-store checks","Playwright 1.65.1","MCP SDK 1.32.2","rendered text and CSS parity","Virtual Vite build arguments"])assert.ok(s.includes(value),value);
 assert.doesNotMatch(s,/v1\.0 baseline|qualification remains open|still requires full browser regression/);
 assert.match(read("public-projects.css"),/\.oz-benchmark-bars/);
});
