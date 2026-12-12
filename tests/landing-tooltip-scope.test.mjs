import test from "node:test";
import assert from "node:assert/strict";
import {createTintControls} from "../sites/_apex/assets/home-dashboard/dashboard-tint.js";
test("landing tint changes never regenerate native titles; authenticated Dashboard retains them",()=>{
 const previous=globalThis.document;
 try{
  const tile={title:"Untinted clear glass",dataset:{dashboardTintTitle:"true"},style:{setProperty(){}},removeAttribute(k){if(k==="title")this.title="";}};
  let landing=true;
  globalThis.document={body:{classList:{contains:c=>c==="public-home"&&landing}},getElementById:()=>({querySelectorAll:()=>[tile]})};
  const controls=createTintControls();
  assert.equal(tile.title,"");assert.equal(tile.dataset.dashboardTintTitle,undefined);
  controls.setTint("red");assert.equal(tile.title,"");assert.equal(tile.dataset.glassTint,"red");
  controls.setShowcase();assert.equal(tile.title,"");
  landing=false;controls.setTint("red");
  assert.match(tile.title,/Red/);assert.equal(tile.dataset.dashboardTintTitle,"true");
 }finally{if(previous===undefined)delete globalThis.document;else globalThis.document=previous;}
});
test("delegated tooltip exclusions cover both landing square types and only Project Template detail navigation",async()=>{
 const previous={document:globalThis.document,window:globalThis.window,MutationObserver:globalThis.MutationObserver};
 try{
  globalThis.document={body:{dataset:{},append(){}},createElement:()=>({setAttribute(){}}),addEventListener(){},querySelectorAll:()=>[]};
  globalThis.window={addEventListener(){}};
  globalThis.MutationObserver=class{observe(){}};
  const {studioTooltipDisabled}=await import("../studio/previews/studio-tooltips.js");
  const node=selector=>({closest:s=>s.split(",").includes(selector)?{}:null});
  for(const s of ["#cta6-mosaic .cta6-tile",".studio-utility-square","[data-home-project-link]","[data-studio-tooltip-disabled]",'#studio-preview-sidebar nav a[href^="/"]'])assert.equal(studioTooltipDisabled(node(s),undefined),true,s);
  for(const s of ["[data-project-detail-back]",".project-detail-nav-button",".project-detail-badge","#global-menu","#studio-custom-github-position"]){
   assert.equal(studioTooltipDisabled(node(s),"project-template"),true,s);
   assert.equal(studioTooltipDisabled(node(s),"themes"),false,s);
  }
  assert.equal(studioTooltipDisabled(node("#canvas-tool-rail button"),"project-template"),false);
 }finally{for(const [key,value] of Object.entries(previous)){if(value===undefined)delete globalThis[key];else globalThis[key]=value;}}
});
