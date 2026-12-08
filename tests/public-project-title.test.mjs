import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {PROJECT_SHOWCASE} from "../sites/_apex/assets/public-projects-catalog.js";
import {projectTitleLength,validateProjectTitle,projectTitleLines,projectDetailTitleLines,projectTitleWidthShare,projectTitleRatio} from "../sites/_apex/assets/public-projects-title.js";
test("title limits: 30 graphemes and 15 per word, inclusive",()=>{
 const valid="123456789012345 12345678901234";
 assert.equal(projectTitleLength(valid),30);
 assert.equal(validateProjectTitle(valid),valid);
 assert.throws(()=>validateProjectTitle("123456789012345 123456789012345"),/30 characters/);
 assert.throws(()=>validateProjectTitle("1234567890123456"),/15 characters/);
 assert.throws(()=>validateProjectTitle(""),TypeError);
 assert.equal(projectTitleLength("e\u0301"),1);
 for(const p of PROJECT_SHOWCASE)assert.equal(validateProjectTitle(p.name),p.name);
});
test("titles are greedily wrapped only at word boundaries",()=>{
 assert.deepEqual(projectTitleLines("3D Liquid Glass"),["3D Liquid Glass"]);
 assert.deepEqual(projectTitleLines("Liquid Plexiglass 26"),["Liquid","Plexiglass 26"]);
 assert.deepEqual(projectTitleLines("Protocol Monitor Pruner"),["Protocol","Monitor Pruner"]);
 assert.deepEqual(projectTitleLines("Terminal Scalars"),["Terminal","Scalars"]);
 assert.deepEqual(projectTitleLines("abcdefghij abcdefghij abcdefgh"),["abcdefghij","abcdefghij","abcdefgh"]);
 for(const p of PROJECT_SHOWCASE){
  const lines=projectTitleLines(p.name);
  assert.equal(lines.join(" "),p.name);
  assert.ok(lines.every(x=>projectTitleLength(x)<=15));
  if(projectTitleLength(p.name)>15)assert.ok(lines.length>1);
 }
});
test("width targets are anchored to 9 and 15 characters and use measured glyphs",()=>{
 assert.ok(Math.abs(projectTitleWidthShare(9)-.55)<1e-12);
 assert.ok(Math.abs(projectTitleWidthShare(15)-.8)<1e-12);
 assert.ok(projectTitleWidthShare(12)>.55&&projectTitleWidthShare(12)<.8);
 assert.ok(Math.abs(projectTitleRatio(["Colosseum"],[550])-.1)<1e-12);
 assert.ok(Math.abs(projectTitleRatio(["3D Liquid Glass"],[800])-.1)<1e-12);
 assert.ok(Math.abs(projectTitleRatio(["Protocol","Monitor Pruner"],[420,700])-100*projectTitleWidthShare(14)/700)<1e-12);
});
test("public cards retain artwork and status, omit footer rows and pin the bold title to equal insets",()=>{
 const entry=readFileSync(new URL("../sites/_apex/assets/public-projects-entry.js",import.meta.url),"utf8");
 const css=readFileSync(new URL("../sites/_apex/assets/public-projects.css",import.meta.url),"utf8");
 assert.match(entry,/upper\.append\(top,title\)/);
 assert.match(entry,/if\(!detail\)details\.append\(action\)/);
 assert.doesNotMatch(entry,/project-showcase-(details|row)/);
 assert.doesNotMatch(css,/project-showcase-(details|row)/);
 assert.match(css,/font-weight:700;\s*\/\* 100cqw/);
 assert.match(css,/padding:var\(--project-card-inset\)/);
 assert.match(css,/100cqw - var\(--project-card-inset\)/);
 assert.match(css,/margin:auto 0 0;color:#fff/);
});

test("four requested projects use single-line detail titles without changing gallery wrapping",()=>{
 const requested=new Set(["terminal-scalars","apple-hig-reader","protocol-monitor-pruner","liquid-plexiglass-26"]);
 for(const p of PROJECT_SHOWCASE){
  const lines=projectDetailTitleLines(p.name,p.slug);
  assert.deepEqual(lines,requested.has(p.slug)?[p.name]:projectTitleLines(p.name));
  if(requested.has(p.slug)){
   assert.ok(projectTitleLines(p.name).length>1);
   assert.ok(Math.abs(projectTitleRatio(lines,[800],100,{detail:true})-.1)<1e-12);
  }
 }
});

test("detail geometry publishes current measurements and preserves both ink guards",async()=>{
 const {projectDetailInkLineHeight}=await import("../sites/_apex/assets/public-projects-title.js");
 for(const size of [30,40,96,115]){
  const metrics={fontBoundingBoxAscent:.8*size,fontBoundingBoxDescent:.2*size,actualBoundingBoxAscent:.78*size,actualBoundingBoxDescent:.22*size};
  const h=projectDetailInkLineHeight(size,[metrics]);
  const baseline=(h-metrics.fontBoundingBoxAscent-metrics.fontBoundingBoxDescent)/2+metrics.fontBoundingBoxAscent;
  assert.ok(baseline-metrics.actualBoundingBoxAscent>=1-1e-9);
  assert.ok(h-baseline-metrics.actualBoundingBoxDescent>=1-1e-9);
 }
 const source=readFileSync(new URL("../sites/_apex/assets/public-projects-title.js",import.meta.url),"utf8");
 assert.match(source,/publish\("projectDetailMeasuredFont",String\(size\)\)/);
 assert.match(source,/publish\("projectDetailMeasuredViewport",String\(window.innerWidth\)\)/);
 const smoke=readFileSync(new URL("../scripts/verify-public-login-transition-browser.mjs",import.meta.url),"utf8");
 assert.match(smoke,/Number\(title.dataset.projectDetailMeasuredFont\)===parseFloat\(getComputedStyle\(title\).fontSize\)/);
 assert.match(smoke,/ink.top>=1&&ink.bottom<ink.h-1/);
});
