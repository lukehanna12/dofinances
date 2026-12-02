import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {PROJECT_SHOWCASE,PROJECT_DETAIL_PALETTES} from "../sites/_apex/assets/public-projects-catalog.js";
import {rgbFromHex} from "../sites/_apex/assets/home-dashboard/dashboard-tint.js";

test("dedicated project page palette covers all sixteen stable project slugs",()=>{
  const expected={
  "colosseum": {
    "bg": "#111915",
    "text": "#FFEEE9"
  },
  "bootscript": {
    "bg": "#262521",
    "text": "#fffeeb"
  },
  "app-caviar": {
    "bg": "#1F2125",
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
    "bg": "#30221D",
    "text": "#ffffff"
  },
  "github-readme-chrome-extension": {
    "bg": "#323F6B",
    "text": "#ffffff"
  },
  "protocol-monitor-pruner": {
    "bg": "#4D412E",
    "text": "#e0dece"
  },
  "chatgpt-chat-save-chrome-extension": {
    "bg": "#39352F",
    "text": "#f1f2e9"
  },
  "liquid-plexiglass-26": {
    "bg": "#191b21",
    "text": "#efedd7"
  },
  "thin-airbrush": {
    "bg": "#3F332A",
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


test("Requested summary and subtitle pigments remain scoped to individual detail pages; badge tones are shared",()=>{
 const css=readFileSync(new URL("../sites/_apex/assets/public-projects.css",import.meta.url),"utf8");
 const expected={
  "app-caviar": {
    "bg": "#1F2125",
    "summary": "#E4E4E4",
    "subtitle": "#77796D"
  },
  "bootscript": {
    "bg": "#262521",
    "subtitle": "#908C7C"
  },
  "chatgpt-chat-save-chrome-extension": {
    "bg": "#39352F",
    "subtitle": "#D1A56B"
  },
  "3d-liquid-glass-26-swift-package": {
    "subtitle": "#C97657"
  },
  "colosseum": {
    "bg": "#111915",
    "summary": "#F8EDE9",
    "subtitle": "#5B7D5E"
  },
  "latexcel": {
    "subtitle": "#AA9D76"
  },
  "lightworks": {
    "summary": "#FEF1E8",
    "subtitle": "#946F58"
  },
  "liquid-plexiglass-26": {
    "summary": "#F9F8EB",
    "subtitle": "#F6D17E"
  },
  "ozoning-board": {
    "subtitle": "#C6A98F"
  },
  "protocol-monitor-pruner": {
    "bg": "#4D412E",
    "summary": "#FFFCE8",
    "subtitle": "#BA7864"
  },
  "github-readme-chrome-extension": {
    "bg": "#323F6B",
    "summary": "#EAE4F6",
    "subtitle": "#D0A0CD"
  },
  "terminal-scalars": {
    "subtitle": "#69A9A0"
  },
  "thin-airbrush": {
    "bg": "#3F332A",
    "summary": "#FFFFFF",
    "subtitle": "#FFD8BB"
  },
  "unicode-plus": {
    "bg": "#30221D",
    "summary": "#FFFBEF",
    "subtitle": "#BFA77C"
  }
};
 for(const [slug,colors] of Object.entries(expected)){
  const selector='.public-project-detail[data-project-detail="'+slug+'"]{';
  const declarations=css.split(selector)[1]?.split("}")[0];assert.ok(declarations,slug);
  assert.ok(declarations.includes("--project-subtitle-color:"+colors.subtitle),slug);
  if(colors.summary)assert.ok(declarations.includes("--project-summary-color:"+colors.summary),slug);
  if(colors.bg)assert.equal(PROJECT_DETAIL_PALETTES[slug].bg,colors.bg);
 }
 assert.ok(css.includes("color:var(--project-summary-color,var(--project-text-col,#f8f8f8))"));
 assert.ok(css.includes("color:var(--project-subtitle-color,inherit)"));
 const badges={
  "app": [
    "#5995F124",
    "#70B3FF"
  ],
  "plugin": [
    "#E657A324",
    "#F4B1D4"
  ],
  "mcp": [
    "#0000ff33",
    "#7f7fff"
  ],
  "extension": [
    "#E6B43324",
    "#F2BC32"
  ],
  "size": [
    "#B8B8B81A",
    "#ABABAB"
  ],
  "requirement": [
    "#E6333324",
    "#FF5555"
  ]
};
 for(const [tone,[bg,text]] of Object.entries(badges))assert.ok(css.includes(".public-project-detail .project-detail-badge--"+tone+"{--detail-badge-bg:"+bg+";--detail-badge-color:"+text+"}"),tone);
 assert.ok(css.includes("background:#000;color:#D6D6D6;outline:1px solid rgba(255,255,255,.1);outline-offset:-1px"));
});
