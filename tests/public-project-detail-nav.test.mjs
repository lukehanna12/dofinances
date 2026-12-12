import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {PROJECT_DETAIL_SECTIONS,sectionSlug,sectionRailState,sectionNavContrast,sectionNavOpacity,sectionHash,sectionIndex,validSectionScroll} from "../sites/_apex/assets/public-project-detail-nav.js";
import {compactSectionTargets,prepareTemplateNavigation} from "../studio/previews/project-template.mjs";
import {PROJECT_DETAIL_PALETTES} from "../sites/_apex/assets/public-projects-catalog.js";
test("detail rail order and scroll interpolation",()=>{
  assert.deepEqual(PROJECT_DETAIL_SECTIONS,["Overview","Features","How It Works","Getting Started","Performance","Examples"]);
  assert.deepEqual(PROJECT_DETAIL_SECTIONS.map(sectionSlug),["overview","features","how-it-works","getting-started","performance","examples"]);
  assert.deepEqual(sectionRailState([300,600,900],160),{active:0,progress:0});
  assert.deepEqual(sectionRailState([-150,150,450],0),{active:0,progress:.25});
  assert.deepEqual(sectionRailState([-300,0,300],0),{active:1,progress:.5});
  assert.deepEqual(sectionRailState([-450,-150,150],0),{active:1,progress:.75});
  assert.deepEqual(sectionRailState([-600,-300,0],0),{active:2,progress:1});
  assert.deepEqual(sectionRailState([-600,-300,30],0,true),{active:2,progress:1});
  const six=[0,300,600,900,1200,1500];
  for(let i=0;i<six.length;i++)assert.deepEqual(sectionRailState(six,six[i]),{active:i,progress:i/5});
  assert.deepEqual(sectionRailState(six,1050),{active:3,progress:.7});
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
  assert.ok(nav.includes("commitPosition(sectionHash(active))"));
  assert.ok(nav.includes("history.replaceState({...history.state"));
  assert.ok(nav.includes("syncHash"));
  assert.ok(nav.includes('beginScroll(top,"instant")'));
  assert.ok(nav.includes('beginScroll(targetFor(index),matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth")'));
  assert.ok(nav.includes('history.scrollRestoration="manual"'));
  assert.ok(nav.includes('if(pending&&(pending.settled||Math.abs(scroll.scrollTop-pending.target)<=2))'));
  assert.ok(nav.includes('window.addEventListener("pagehide",saveBeforeLeave'));
  assert.ok(nav.includes('if(ready&&matchingEntry()&&presented)'));
  assert.doesNotMatch(nav,/history\.pushState/);
  assert.ok(css.includes("position:sticky;top:24px"));
  assert.ok(css.includes('data-project-scroll-sync="true"] .public-project-detail .project-detail-nav'));
  assert.ok(css.includes("color:var(--project-text-col,#f8f8f8)"));
});

test("each theme preserves at least 4.5:1 label and 3:1 marker contrast",()=>{
  for(const [slug,{bg,text}] of Object.entries(PROJECT_DETAIL_PALETTES)){
    const alpha=sectionNavOpacity(text,bg);
    assert.ok(alpha>=.58&&alpha<=1,slug);
    assert.ok(sectionNavContrast(text,bg,alpha)>=4.5,slug);
    assert.ok(sectionNavContrast(text,bg,Math.max(.88,alpha))>=4.5,slug);
    assert.ok(sectionNavContrast(text,bg,sectionNavOpacity(text,bg,.48,3.05))>=3,slug);
  }
  assert.equal(sectionNavOpacity("#ffffff","#000000"),.58);
  assert.ok(sectionNavOpacity("#f1f2e9","#6c6c78")>=.98);
});
test("compact rail uses full-width reading column and compensates for sticky navigation",()=>{
  const read=p=>readFileSync(new URL("../sites/_apex/assets/"+p,import.meta.url),"utf8");
  const css=read("public-projects.css"),nav=read("public-project-detail-nav.js");
  assert.match(css,/grid-template-columns:minmax\(0,1fr\);column-gap:0;row-gap:20px/);
  assert.match(css,/transform:scaleX\(var\(--section-progress,0\)\)/);
  assert.ok(nav.includes("nav.offsetHeight+16"));
  assert.ok(nav.includes('"--section-count",String(PROJECT_DETAIL_SECTIONS.length)'));
  assert.ok(css.includes("repeat(var(--section-count,6),minmax(0,1fr))"));
  assert.ok(css.includes("left:calc(50% / var(--section-count,6))"));
  assert.ok(css.includes("white-space:normal;overflow-wrap:anywhere;text-wrap:balance"));
  assert.ok(nav.includes("details.getBoundingClientRect().top+nav.offsetTop"));
});

test("canonical section hashes and reading positions are scoped to the matching history entry",()=>{
  assert.equal(sectionHash(0),"");
  assert.equal(sectionIndex(""),0);
  assert.equal(sectionIndex("#overview"),0);
  assert.equal(sectionIndex("#unknown"),-1);
  for(let i=1;i<PROJECT_DETAIL_SECTIONS.length;i++)assert.equal(sectionIndex(sectionHash(i)),i);
  assert.equal(sectionIndex("#HOW-IT-WORKS"),2);
  const record={id:"entry-a",path:"/projects/ozoning-board?demo=1",hash:"#features",top:315.5};
  assert.ok(validSectionScroll(record,record.path,record.hash));
  for(const bad of [null,{}, {...record,top:NaN},{...record,top:-1},{...record,top:Infinity},{...record,id:null}])assert.equal(validSectionScroll(bad,record.path,record.hash),false);
  assert.equal(validSectionScroll(record,"/projects/bootscript",record.hash),false);
  assert.equal(validSectionScroll(record,"/projects/ozoning-board",record.hash),false);
  assert.equal(validSectionScroll(record,record.path,"#performance"),false);
});

test("compact Template section targets remain reachable without a trailing spacer",()=>{
  assert.deepEqual(compactSectionTargets([100,400,700],24,900),[76,376,676]);
  const targets=compactSectionTargets([100,400,700,1000,1300,1600],24,1250);
  assert.equal(targets[3],976);assert.equal(targets[5],1250);
  assert.ok(targets.every((t,i)=>i===0||t>targets[i-1]));
  targets.forEach((t,i)=>assert.equal(sectionRailState(targets,t+2).active,i));
});

test("Template navigation adaptation stays outside the shared apex source",()=>{
 const source=readFileSync(new URL("../sites/_apex/assets/public-project-detail-nav.js",import.meta.url),"utf8");
 assert.doesNotMatch(source,/compactSectionTargets|compactTemplate/);
 const adapted=prepareTemplateNavigation(source);
 assert.ok(adapted.includes("export "+compactSectionTargets.toString()));
 assert.match(adapted,/root\.dataset\.projectDetail==="project-template"/);
 assert.throws(()=>prepareTemplateNavigation(adapted),/Studio project template source changed/);
});
