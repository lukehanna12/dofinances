import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {PROJECT_DETAIL_SECTIONS,sectionRailState} from "../sites/_apex/assets/public-project-detail-nav.js";
test("detail rail order and scroll interpolation",()=>{
  assert.deepEqual(PROJECT_DETAIL_SECTIONS,["Summary","How it Works","Download"]);
  assert.deepEqual(sectionRailState([300,600,900],160),{active:0,progress:0});
  assert.deepEqual(sectionRailState([-150,150,450],0),{active:0,progress:.25});
  assert.deepEqual(sectionRailState([-300,0,300],0),{active:1,progress:.5});
  assert.deepEqual(sectionRailState([-450,-150,150],0),{active:1,progress:.75});
  assert.deepEqual(sectionRailState([-600,-300,0],0),{active:2,progress:1});
  assert.deepEqual(sectionRailState([-600,-300,30],0,true),{active:2,progress:1});
});
test("detail rail preserves existing description, palette, history and GPU synchronization",()=>{
  const read=p=>readFileSync(new URL("../sites/_apex/assets/"+p,import.meta.url),"utf8");
  const entry=read("public-projects-entry.js"),nav=read("public-project-detail-nav.js"),css=read("public-projects.css");
  assert.ok(entry.includes("mountProjectDetailSections({root,details,description,scroll,signal:abort.signal})"));
  assert.ok(entry.includes("unmountSections()"));
  assert.ok(nav.includes("if(index===0)section.append(description)"));
  assert.ok(nav.includes("project-scroll-presented"));
  assert.ok(nav.includes("aria-current"));
  assert.ok(nav.includes("Lorem ipsum"));
  assert.doesNotMatch(nav,/history\.(?:pushState|replaceState)|location\.hash\s*=/);
  assert.ok(css.includes("position:sticky;top:24px"));
  assert.ok(css.includes('data-project-scroll-sync="true"] .public-project-detail .project-detail-nav'));
  assert.ok(css.includes("color:var(--project-text-col,#f8f8f8)"));
});
