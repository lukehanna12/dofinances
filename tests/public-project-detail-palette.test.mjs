import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {PROJECT_SHOWCASE,PROJECT_DETAIL_PALETTES} from "../sites/_apex/assets/public-projects-catalog.js";
import {rgbFromHex} from "../sites/_apex/assets/home-dashboard/dashboard-tint.js";

test("dedicated project page palette covers all sixteen stable project slugs",()=>{
  const expected={
  "colosseum": {
    "bg": "#13170d",
    "text": "#FFEEE9"
  },
  "bootscript": {
    "bg": "#1d1d1a",
    "text": "#fffdd7"
  },
  "app-caviar": {
    "bg": "#181b26",
    "text": "#c4bfb6"
  },
  "hidden-functions": {
    "bg": "#0c0c0c",
    "text": "#ffffff"
  },
  "terminal-scalars": {
    "bg": "#060307",
    "text": "#fcfdfc"
  },
  "latexcel": {
    "bg": "#151b21",
    "text": "#dddbd5"
  },
  "apple-hig-reader": {
    "bg": "#3c6056",
    "text": "#eef1ef"
  },
  "ozoning-board": {
    "bg": "#080216",
    "text": "#ffffff"
  },
  "unicode-plus": {
    "bg": "#483932",
    "text": "#ffffff"
  },
  "github-readme-chrome-extension": {
    "bg": "#3f4a66",
    "text": "#ffffff"
  },
  "protocol-monitor-pruner": {
    "bg": "#453422",
    "text": "#e0dece"
  },
  "chatgpt-chat-save-chrome-extension": {
    "bg": "#6c6c78",
    "text": "#f1f2e9"
  },
  "liquid-plexiglass-26": {
    "bg": "#191b21",
    "text": "#efedd7"
  },
  "thin-airbrush": {
    "bg": "#41342b",
    "text": "#f7e7db"
  },
  "lightworks": {
    "bg": "#1d1510",
    "text": "#fcf6e3"
  },
  "3d-liquid-glass-26-swift-package": {
    "bg": "#030303",
    "text": "#e6dfdc"
  }
};
  assert.deepEqual(PROJECT_DETAIL_PALETTES,expected);
  assert.deepEqual(Object.keys(PROJECT_DETAIL_PALETTES).sort(),PROJECT_SHOWCASE.map(p=>p.slug).sort());
  for(const {bg,text} of Object.values(PROJECT_DETAIL_PALETTES)){
    assert.match(bg,/^#[0-9a-f]{6}$/i);assert.match(text,/^#[0-9a-f]{6}$/i);
    assert.equal(rgbFromHex(bg).length,3);
  }
});
test("detail fade uses its palette in both GPU capture and the exact seam",()=>{
  const read=p=>readFileSync(new URL("../sites/_apex/assets/"+p,import.meta.url),"utf8");
  const entry=read("public-projects-entry.js"),css=read("public-projects.css"),renderer=read("home-dashboard/dashboard-gpu-renderer.js"),shader=read("home-dashboard/dashboard-gpu-glass.wgsl");
  assert.ok(entry.includes('hero.dataset.projectBg=palette.bg'));
  assert.ok(entry.includes('scroll?.style.removeProperty("--project-bg")'));
  assert.ok(css.includes('background:var(--project-bg,#000)'));
  assert.ok(css.includes('color:var(--project-text-col,#f8f8f8)'));
  assert.ok(renderer.includes('if(regionData[b+5])regionData.set(rgbFromHex(node.dataset.projectBg),b+8)'));
  assert.ok(shader.includes('region.face0.rgb*fade'));
  assert.ok(shader.includes('color=mix(color,region.face0.rgb,seam)'));
  assert.ok(shader.includes('region.params.x*0.70'));
  assert.ok(shader.indexOf('color=mix(color,region.face0.rgb,seam)')<shader.indexOf('color=composeGlassSilhouette(color,'));
  assert.ok(css.includes('color-mix(in srgb,var(--project-bg,#000) 15.625%,transparent) 25%'));
});

test("dedicated detail edges match the public menu separator without changing geometry",()=>{
  const read=p=>readFileSync(new URL("../sites/_apex/assets/"+p,import.meta.url),"utf8");
  const css=read("public-projects.css"),menu=read("public-home.css");
  const rule=css.match(/\.public-projects-root\.public-project-detail::after\{([^}]+)\}/)?.[1];
  assert.ok(rule);
  const separator=menu.match(/border-bottom:(1px solid rgba\(255,255,255,\.12\))/)?.[1];
  assert.ok(separator);
  for(const side of ["left","right"])assert.ok(rule.includes("border-"+side+":"+separator));
  assert.match(rule,/position:absolute;inset:0/);
  assert.match(rule,/pointer-events:none/);
  assert.doesNotMatch(rule,/border-(?:top|bottom):/);
});
