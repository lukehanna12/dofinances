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
