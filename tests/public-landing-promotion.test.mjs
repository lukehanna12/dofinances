import test from "node:test";
import assert from "node:assert/strict";
import {cpSync,existsSync,mkdirSync,mkdtempSync,readFileSync,rmSync} from "node:fs";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {fileURLToPath} from "node:url";
import {execFileSync} from "node:child_process";
import {promoteLanding} from "../scripts/promote-studio-landing.mjs";
const apex=fileURLToPath(new URL("../sites/_apex/",import.meta.url));
test("Production promotes Studio visuals without its preview routing or editor state",()=>{
 const root=mkdtempSync(join(tmpdir(),"public-landing-promotion-"));
 try{
  mkdirSync(join(root,"assets"),{recursive:true});
  for(const p of ["index.html","assets/project-icons","assets/public-home-icon-glow.css","assets/public-home-transition.js"])cpSync(join(apex,p),join(root,p),{recursive:true});
  promoteLanding(root);
  const read=p=>readFileSync(join(root,p),"utf8");
  const html=read("index.html");
  assert.match(html,/data-public-landing-design="mosaic"/);
      const squares=[...html.matchAll(/<button class="cta6-action studio-utility-square"[^>]*>/g)].map(m=>m[0]);
      assert.equal(squares.length,2);
      for(const square of squares){assert.match(square,/aria-label="(?:Downloads|Settings)"/);assert.match(square,/data-studio-tooltip-disabled/);assert.doesNotMatch(square,/\btitle=/);}

  assert.match(html,/data-studio-extra-clock="signin" data-public-target="\/login"/);
  assert.match(html,/href="\/login">Sign in/);
  assert.match(html,/data-studio-nav="home"/);
  assert.doesNotMatch(html,/public-home-desert\.(?:js|css)/);
  assert.doesNotMatch(read("assets/studio-topbar.js"),/studio-custom-mountain|public-desert-button/);
  assert.doesNotMatch(html,/data-studio-preview=|id="studio-preview-sidebar"|id="studio-mosaic-drawer"|mosaic-lab|studio-project-template/);
  assert.equal(existsSync(join(root,"assets/studio-project-template.css")),false);
  assert.equal(existsSync(join(root,"assets/studio-utility-rest.css")),false);
  assert.doesNotMatch(html,/studio-utility-rest\.css/);
  assert.match(read("assets/home-dashboard/studio-mosaic-glass.wgsl"),/color=mix\(vec3<f32>\(0\.0\),color,clamp\(region\.optics\.w,0\.0,1\.0\)\);/);
  for(const file of ["studio-themes.js","studio-themes.css","studio-themes-space-grotesk.ttf","studio-themes-space-grotesk-OFL.txt"])assert.equal(existsSync(join(root,"assets",file)),false);
  assert.doesNotMatch(read("assets/public-landing-design.css"),/data-project-detail="project-template"/);
  for(const file of ["studio-preview.js","mosaic-lab.js","mosaic-lab.css","project-example/live-project-catalog.js","studio-topbar-editor.js","studio-topbar-editor.css"])assert.equal(existsSync(join(root,"assets",file)),false);
  const renderer=read("assets/home-dashboard/dashboard-gpu-renderer.js");
  assert.match(renderer,/rendererDesign\.mosaic\(document.body\)\?"studio-mosaic-glass\.wgsl"/);
  assert.match(read("assets/home-dashboard/dashboard-renderer-design.js"),/body.dataset.publicLandingDesign==="mosaic"/);
  assert.equal(renderer,readFileSync(join(apex,"assets/home-dashboard/dashboard-gpu-renderer.js"),"utf8"));
  assert.equal(read("assets/home-dashboard/dashboard-renderer-options.js"),"export const utilityRestColor=false;\n");
  assert.match(renderer,/liveMosaicShader\(sources\[2\]\)/);
  assert.match(read("assets/mosaic-states.js"),/export function readStates\(\)\{return \{\};\}/);
  const interaction=read("assets/mosaic-interaction.js");
  assert.doesNotMatch(interaction,/BroadcastChannel|mosaic-popout|addEventListener\("storage"/);
  assert.match(interaction,/publicLandingDesign==="mosaic"/);
  assert.match(read("assets/public-home-glow-surface.js"),/PERIMETER_FADE_MS=3000/);
  const glow=read("assets/public-home-icon-glow.js");
  assert.match(glow,/const navigable=!preview/);
  assert.match(glow,/scaledGlowRect\(rect,\.60\)/);
  const router=read("assets/public-home-transition.js");
  assert.match(router,/void openRoute\(trigger\.dataset\.publicTarget,\{push:true\}\)/);
  assert.doesNotMatch(router,/if\(push\|\|path!==/);
  for(const p of ["home-dashboard/dashboard-gpu-renderer.js","home-dashboard/dashboard-public-icon-fade.js","home-dashboard/dashboard-glass-continuous.js","home-dashboard/dashboard-glass-text.js","public-home-menu.js","public-home-glow-surface.js","public-home-icon-glow.js","mosaic-screen-clock.js","mosaic-states.js","mosaic-interaction.js","studio-topbar.js","public-home-transition.js"])execFileSync(process.execPath,["--check",join(root,"assets",p)]);
 }finally{rmSync(root,{recursive:true,force:true});}
});
