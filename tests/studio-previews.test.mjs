import test from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,readFileSync,readdirSync,existsSync,rmSync} from "node:fs";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {ICON_GLOW_COLORS,ICON_GLOW_PALETTES,ICON_GLOW_HUES,ICON_GLOW_FIELDS,ICON_GLOW_LIGHTNESS,glowLinearRGB,iconGlowGradient,roundedSquareDistance,iconGlowAt,ICON_GLOW_REACH,glowInteractionRect,ICON_GLOW_CORE,glowCoreRect,glowCoreDistance,glowCoreStrength,glassDiffusion,GLOW_DECAY_MS,advanceGlowStrength,glowFocusGeometry,glowFocusOptics,advanceGlowDisplay,GLOW_PEAK_SPREAD_MS} from "../sites/_apex/assets/public-home-icon-glow.js";
import {packageStudio} from "../scripts/package-studio-previews.mjs";
import {prepareLandingOptics,versionLandingOptics} from "../scripts/package-public-home-optics.mjs";
test("Studio deploy contains only the requested previews and public assets",()=>{
  const dir=mkdtempSync(join(tmpdir(),"studio-package-"));
  try{
    packageStudio(dir);
    assert.deepEqual(readdirSync(dir).sort(),["404.html","_headers","_redirects","_routes.json","assets","canvas.html","favicon.svg","index.html","landing-page.html","project-template.html","themes.html"]);
    for(const page of ["landing-page"]){
      const html=readFileSync(join(dir,page+".html"),"utf8");
      assert.ok(html.includes('data-studio-preview="'+page+'"'));
      assert.ok(html.includes('id="cta6-mosaic"'));
      const squares=[...html.matchAll(/<button class="cta6-action studio-utility-square"[^>]*>/g)].map(m=>m[0]);
      assert.equal(squares.length,2);
      for(const square of squares){assert.match(square,/aria-label="(?:Downloads|Settings)"/);assert.match(square,/data-studio-tooltip-disabled/);assert.doesNotMatch(square,/\btitle=/);}

      assert.ok(html.includes('href="/favicon.svg"'));
      assert.equal(html.includes('/assets/public-home-icon-glow.js'),page==="landing-page");
      assert.match(html,/public-home-icon-glow\.css\?v=[a-f0-9]{16}/);
      if(page==="landing-page")assert.match(html,/public-home-icon-glow\.js\?v=[a-f0-9]{16}/);
      assert.ok(html.includes('id="studio-preview-toggle" class="public-projects-back" data-public-project-glass="back"'));
      assert.ok(html.includes('id="studio-preview-collapse" class="public-projects-back"'));
      assert.equal((html.match(/M9 4v16m5-11 3 3-3 3/g)||[]).length,2);
      assert.match(html,/public-projects\.css\?v=[a-f0-9]{16}/);
      assert.ok(!html.includes('href="/svg-editor/'));
      assert.ok(!html.includes('SVG Editor'));
    }
    assert.deepEqual(readdirSync(join(dir,"assets/project-icons")).sort(),readdirSync(new URL("../sites/_apex/assets/project-icons/",import.meta.url)).sort());
    const filaments=readdirSync(join(dir,"assets/project-filaments")).sort();
    assert.equal(filaments.length,15);
    for(const filename of filaments){
      const original=readFileSync(join(dir,"assets/project-icons",filename),"utf8");
      assert.equal(readFileSync(join(dir,"assets/project-filaments",filename),"utf8"),
        original.replace('stroke-width="2"','stroke-width="0.62"').replace('stroke="currentColor"','stroke="white"'));
    }
    const router=readFileSync(join(dir,"assets/public-home-transition.js"),"utf8");
    assert.match(router,/\["\/project-template",\{module:"\/assets\/studio-framecn-entry.js"/);
    assert.match(readFileSync(join(dir,"assets/studio-framecn-entry.js"),"utf8"),/mountFrameCNProject/);
    assert.match(router,/requestStudioNavigation\(new URL\("\/project-template"\+location.search,location.origin\)\)/);
    assert.match(router,/installStudioNavigation\(document.getElementById\("studio-preview-sidebar"\),requestStudioNavigation\)/);
    assert.doesNotMatch(router,/\["\/(?:login|projects)",\{/);
    assert.match(router,/history.replaceState\(\{dofinancesPublic:true\},"","\/landing-page"\)/);
    for(const page of ["landing-page","canvas","project-template","themes"]){
      const html=readFileSync(join(dir,page+".html"),"utf8");
      assert.equal((html.match(/<a href="\/project-template">Project Template<\/a>/g)||[]).length,1);
      assert.equal((html.match(/<a href="\/themes">Themes<\/a>/g)||[]).length,1);
    }
    const utilityCss=readFileSync(join(dir,"assets/studio-utility-rest.css"),"utf8");
    assert.match(utilityCss,/background-color:#191b21/);
    assert.match(utilityCss,/grid-template-columns:54px 100px 54px/);
    assert.match(utilityCss,/border:1px solid #ffffff22/);
    assert.match(utilityCss,/transform:scale\(1\.08\)/);
    assert.match(utilityCss,/transform:scale\(1\.0476\)/);
    assert.match(utilityCss,/\[data-studio-utility-held\]/);
    const studioPreview=readFileSync(join(dir,"assets/studio-preview.js"),"utf8");
    assert.match(studioPreview,/node\.dataset\.studioUtilityHeld=""/);
    assert.match(studioPreview,/function openSidebar\(\)\{void dismissNotification\(button\);\}/);
    assert.match(studioPreview,/lp\.notificationDuration\(state.reason\)/);
    assert.match(studioPreview,/lp\.notificationPose\(state,progress,rect.width,rect.height\)/);
    assert.doesNotMatch(studioPreview,/studioNavDismissAt|studio-sidebar-dismissed|DISMISS_MS/);
    assert.doesNotMatch(readFileSync(join(dir,"assets/studio-preview.css"),"utf8"),/data-studio-nav-dismiss-at/);
    assert.match(readFileSync(join(dir,"assets/canvas-controls.js"),"utf8"),/b\.dataset\.studioTooltipDisabled=""/);
    assert.match(readFileSync(join(dir,"assets/home-dashboard/dashboard-gpu-renderer.js"),"utf8"),/panes\.some\(node=>node\.hasAttribute\("data-home-cta-glass"\)&&node\.getAnimations\(\)/);
    assert.match(utilityCss,/not\(\[data-home-layout="corner"\]\)/);
    assert.match(readFileSync(join(dir,"landing-page.html"),"utf8"),/<polyline points="7 10 12 15 17 10"/);
    assert.match(readFileSync(join(dir,"assets/home-dashboard/studio-mosaic-glass.wgsl"),"utf8"),/utilityStroke=clamp/);
    assert.match(utilityCss,/rgb\(25 27 33 \/ calc\(1 - var\(--home-cta-tint\)\)\)/);
    assert.match(utilityCss,/not\(\[data-home-cta-paint="gpu"\]\)/);
    assert.match(readFileSync(join(dir,"landing-page.html"),"utf8"),/studio-utility-rest\.css\?v=[a-f0-9]{16}/);
    assert.doesNotMatch(readFileSync(join(dir,"canvas.html"),"utf8"),/studio-utility-rest\.css/);
    assert.match(readFileSync(join(dir,"assets/home-dashboard/studio-mosaic-glass.wgsl"),"utf8"),/color=mix\(vec3<f32>\(25\.0,27\.0,33\.0\)\/255\.0,color,clamp\(region\.optics\.w,0\.0,1\.0\)\);/);
    const template=readFileSync(join(dir,"project-template.html"),"utf8");
    assert.match(template,/data-studio-detail-route="project-template"/);
    assert.ok(template.includes('href="/assets/project-art/bootscript-holsoe-still-life.v1.webp"'));
    assert.match(readFileSync(join(dir,"themes.html"),"utf8"),/data-studio-detail-route="themes"/);
    assert.ok(readFileSync(join(dir,"assets/home-dashboard/dashboard-glass-artwork.js"),"utf8").includes("dataset.studioArtworkOwner||card.dataset.projectSlug"));
    assert.match(router,/\["\/themes",\{module:"\/assets\/public-projects-entry.js"/);
    const detail=readFileSync(join(dir,"assets/public-projects-entry.js"),"utf8");
    assert.match(detail,/const unmountBody=presentation\?\.mountBody\?\.\(details\);\n  unmountSections\.syncHash\(\);/);
    assert.match(detail,/unmountBody\?\.\(\);\n      unmountSections\(\);/);
    assert.match(detail,/export function mountStudioThemes/);
    assert.match(detail,/if\(project.slug==="project-template"\)back.dataset.studioTooltipDisabled="";/);
    assert.match(detail,/else back.title=back.getAttribute\("aria-label"\);/);

    assert.match(detail,/slug:"themes",name:"Themes"/);
    assert.match(detail,/mountStudioDetail\(host,options,\{slug:"themes"/);
    assert.doesNotMatch(detail,/enhanceStudioThemes|theme-workbench/);
    assert.match(router,/css:\["\/assets\/public-projects.css"\],mount:"mountStudioThemes"/);
    for(const name of ["studio-themes.js","studio-themes.css","studio-themes-space-grotesk.ttf","studio-themes-space-grotesk-OFL.txt"])assert.equal(existsSync(join(dir,"assets",name)),false);
    assert.doesNotMatch(template,/studio-themes\.css/);
    assert.match(detail,/export function mountStudioProjectTemplate/);
    assert.match(detail,/mountProjectDetail\(host,project,\{onBack:\(\)=>window.dispatchEvent/);
    assert.match(detail,/slug:"project-template",name:"Project Template"/);
    assert.match(detail,/mountProjectDetailSections\(\{root,details,description,scroll,signal:abort.signal\}\)/);
    assert.ok(!existsSync(join(dir,"project-example.html")));
    assert.ok(!existsSync(join(dir,"assets/project-example")));
    assert.ok(!readFileSync(join(dir,"landing-page.html"),"utf8").includes('href="/project-example"'));
    assert.deepEqual(JSON.parse(readFileSync(join(dir,"_routes.json"),"utf8")).include,["/login","/login/"]);
    assert.ok(!existsSync(join(dir,"svg-editor")));
    assert.ok(!readFileSync(join(dir,"404.html"),"utf8").includes('href="/svg-editor/'));
    assert.ok(!existsSync(join(dir,"app")));
    assert.ok(!existsSync(join(dir,"gallery")));
  }finally{rmSync(dir,{recursive:true,force:true})}
});

test("Studio glow uses the rounded interaction perimeter and central rounded glass core",()=>{
  assert.equal(new Set(ICON_GLOW_COLORS).size,15);
  assert.equal(new Set(ICON_GLOW_PALETTES.map(pair=>pair.join("|"))).size,15);
  for(const [a,b] of ICON_GLOW_HUES){
    const delta=Math.min(Math.abs(a-b),360-Math.abs(a-b));
    assert.ok(delta>=58&&delta<=95,"wider neighboring palette");
  }
  const css=readFileSync(new URL("../sites/_apex/assets/public-home-icon-glow.css",import.meta.url),"utf8");
  const optics=css.slice(css.indexOf("/* Shared landing optical accent:"));
  assert.doesNotMatch(optics,/drop-shadow\(|linear-gradient\(/);
  assert.equal(new Set(ICON_GLOW_FIELDS.map(f=>f.join(","))).size,15);
  const gradients=ICON_GLOW_FIELDS.map((_,i)=>iconGlowGradient(i));
  assert.equal(new Set(gradients).size,15);
  for(const [i,gradient] of gradients.entries()){
    assert.equal((gradient.match(/radial-gradient\(/g)||[]).length,2);
    assert.match(gradient,/in oklch shorter hue/);
    assert.ok(ICON_GLOW_PALETTES[i].every(color=>gradient.includes(color)));
  }
  for(const layer of ["spill","rim","shape","specular"])assert.ok(optics.includes("studio-icon-glow-"+layer));
  assert.ok(optics.includes("var(--studio-icon-color-secondary"));
  assert.doesNotMatch(optics,/--studio-glow-unit\s*:/,"inherit the geometry-scaled optical radius from the tile");
  const tile={left:0,top:0,width:100,height:100},icon={left:25.5,top:25.5,width:49,height:49};
  assert.ok(roundedSquareDistance(1,1,tile,17)>0);
  assert.equal(ICON_GLOW_REACH,2.25);
  assert.deepEqual(glowInteractionRect(tile),{left:-62.5,top:-62.5,width:225,height:225,right:162.5,bottom:162.5});
  assert.ok(iconGlowAt(1,1,tile,icon,17)>0);
  assert.ok(iconGlowAt(-1,50,tile,icon,17)>0);
  assert.ok(iconGlowAt(-24,50,tile,icon,17)>0);
  assert.ok(iconGlowAt(-40,50,tile,icon,17)>.1);
  assert.ok(iconGlowAt(-62,50,tile,icon,17)>0);
  assert.equal(iconGlowAt(-62.5,50,tile,icon,17),0);
  assert.equal(iconGlowAt(-62,-62,tile,icon,17),0);
  assert.equal(iconGlowAt(163,50,tile,icon,17),0);
  assert.ok(iconGlowAt(2,50,tile,icon,17)>0);
  assert.ok(iconGlowAt(20,50,tile,icon,17)>iconGlowAt(2,50,tile,icon,17));
  assert.equal(ICON_GLOW_CORE,.60);
  assert.deepEqual(glowCoreRect(tile),{left:20,top:20,width:60,height:60,right:80,bottom:80});
  assert.equal(glowCoreDistance(20,50,tile,17),0);
  assert.ok(glowCoreDistance(20.5,20.5,tile,17)>0,"rounded corner excludes rectangular corner");
  assert.equal(glowCoreStrength(20.5,20.5,tile,17),0);
  assert.equal(glowCoreStrength(19.9,50,tile,17),0);
  for(const [x,y] of [[23,50],[77,50],[50,23],[50,77]]){
    assert.ok(iconGlowAt(x,y,tile,icon,17)>.84,"bright core outside old icon bounding box");
    assert.ok(glowCoreStrength(x,y,tile,17)>.49);
    assert.equal(iconGlowAt(x,y,tile,icon,17),iconGlowAt(x,y,tile,{left:49,top:49,width:2,height:2},17),"independent of SVG size");
  }
  assert.ok(iconGlowAt(19,50,tile,icon,17)<.57);
  assert.ok(iconGlowAt(20.5,20.5,tile,icon,17)<.57);
  assert.ok(iconGlowAt(23,50,tile,icon,17)>iconGlowAt(19,50,tile,icon,17)+.25);
  assert.ok(iconGlowAt(50,50,tile,icon,17)>.98);
  const scale=r=>Object.fromEntries(Object.entries(r).map(([k,v])=>[k,v*2]));
  assert.equal(iconGlowAt(100,100,scale(tile),scale(icon),34),iconGlowAt(50,50,tile,icon,17));
});

test("Studio touch input preserves pinch zoom and releases illumination",()=>{const js=readFileSync(new URL("../sites/_apex/assets/public-home-icon-glow.js",import.meta.url),"utf8");const css=readFileSync(new URL("../sites/_apex/assets/public-home-icon-glow.css",import.meta.url),"utf8");assert.ok(js.includes('window.addEventListener("pointerdown",down'));assert.ok(js.includes('window.addEventListener("pointerup",end'));assert.ok(js.includes('if(!event.isPrimary){leave();return;}'));assert.match(css,/touch-action:pinch-zoom/);assert.match(css,/\[data-glow-release\]/);});

test("every glow endpoint is equally light in OKLCH and inside sRGB",()=>{
  for(const color of ICON_GLOW_PALETTES.flat()){
    const match=color.match(/^oklch\(([\d.]+) ([\d.]+) (\d+)\)$/);
    assert.ok(match,color);
    const [,l,c,h]=match.map(Number);
    assert.equal(l,ICON_GLOW_LIGHTNESS);
    assert.ok(c>.05&&c<=.20,color);
    assert.ok(glowLinearRGB(l,c,h).every(v=>v>=0&&v<=1),color);
  }
});
test("desktop and touch share the 1500ms fade with immediate re-entry",()=>{
  const js=readFileSync(new URL("../sites/_apex/assets/public-home-icon-glow.js",import.meta.url),"utf8");
  const css=readFileSync(new URL("../sites/_apex/assets/public-home-icon-glow.css",import.meta.url),"utf8");
  assert.ok(js.includes('active.layer.dataset.glowRelease=""'));
  assert.ok(js.includes("delete active.layer.dataset.glowRelease"));
  assert.match(css,/transition:opacity 1500ms/);
});

test("square receives a clipped optical accent and synchronized afterglow",()=>{
  const css=readFileSync(new URL("../sites/_apex/assets/public-home-icon-glow.css",import.meta.url),"utf8");
  const js=readFileSync(new URL("../sites/_apex/assets/public-home-icon-glow.js",import.meta.url),"utf8");
  for(const kind of ["transmission","scatter","reflection"])assert.ok(css.includes("studio-square-glow-"+kind));
  assert.ok(js.includes('active.glass.dataset.glowRelease=""'));
  assert.ok(js.includes("delete active.glass.dataset.glowRelease"));
  assert.match(css,/border-radius:inherit;\s*overflow:hidden;pointer-events:none/);
});

test("touch begins sampling synchronously, including the enlarged region and fast taps",()=>{
  const js=readFileSync(new URL("../sites/_apex/assets/public-home-icon-glow.js",import.meta.url),"utf8");
  const down=js.slice(js.indexOf("  function down(event)"),js.indexOf("  function move(event)"));
  assert.ok(down.includes("pointer={x:event.clientX,y:event.clientY}"));
  assert.ok(down.includes("if(frame)cancelAnimationFrame(frame)"));
  assert.ok(down.includes("tick();"));
  assert.ok(down.includes("getComputedStyle(active.layer).opacity"));
  assert.ok(down.includes("getComputedStyle(active.glass).opacity"));
  const tile={left:0,top:0,width:100,height:100},icon={left:25.5,top:25.5,width:49,height:49};
  for(const [x,y] of [[50,-40],[50,140],[-40,50],[140,50]]){
    assert.ok(iconGlowAt(x,y,tile,icon,17)>.1);
  }
});

test("the live shell and Studio share glow assets, but only the live home has project links",()=>{
  const read=p=>readFileSync(new URL(p,import.meta.url),"utf8");
  const shell=read("../sites/_apex/index.html"),glow=read("../sites/_apex/assets/public-home-icon-glow.js");
  const router=read("../sites/_apex/assets/public-home-transition.js"),detail=read("../sites/_apex/assets/public-projects-entry.js");
  assert.ok(shell.includes('/assets/public-home-icon-glow.js'));
  assert.ok(shell.includes('/assets/public-home-icon-glow.css'));
  assert.ok(glow.includes("const navigable=!preview"));
  assert.ok(glow.includes("glowCoreDistance(x,y,rect,radius)<=0"));
  assert.ok(glow.includes("link.href=publicProjectHref(project)"));
  assert.ok(glow.includes("gesture.cancelled=true"));
  assert.ok(router.includes("dofinancesProjectFromHome:true"));
  assert.ok(detail.includes("if(backToHome){onBack();return;}"));
});

test("Home project links are exposed to accessibility only when the glass is available",()=>{
  const glow=readFileSync(new URL("../sites/_apex/assets/public-home-icon-glow.js",import.meta.url),"utf8");
  assert.ok(glow.includes('root.removeAttribute("aria-hidden")'));
  assert.ok(glow.includes('root.setAttribute("aria-hidden","true")'));
  assert.ok(glow.includes('dofinances:glass-startup'));
  assert.ok(glow.includes('root.dataset.glassStartup!=="unavailable"'));
});

test("Studio optical source has white core and bloom, screen light, and weaker distant glass scatter",()=>{
  const css=readFileSync(new URL("../sites/_apex/assets/public-home-icon-glow.css",import.meta.url),"utf8");
  const js=readFileSync(new URL("../sites/_apex/assets/public-home-icon-glow.js",import.meta.url),"utf8");
  assert.ok(js.includes('linearDecay?["shape","white-bloom","white-core","specular"]'));
  const study=css.slice(css.indexOf("/* Studio lighting study:"));
  assert.match(study,/studio-icon-glow-white-core\{[\s\S]*?#fff 0%,#fff 24%/);
  assert.match(study,/studio-icon-glow-white-bloom\{\s*background:#fff/);
  assert.match(study,/mix-blend-mode:screen/);
  assert.match(study,/opacity:calc\(var\(--studio-icon-glow,0\) \* var\(--studio-icon-glow,0\)/);
});
test("touch-first project shortcuts avoid detached native link snapshots while preserving routing",()=>{
  const css=readFileSync(new URL("../sites/_apex/assets/public-home-icon-glow.css",import.meta.url),"utf8");
  const js=readFileSync(new URL("../sites/_apex/assets/public-home-icon-glow.js",import.meta.url),"utf8");
  assert.ok(js.includes('window.matchMedia("(hover: none) and (pointer: coarse)")'));
  assert.ok(js.includes('if(link.hasAttribute("href"))link.removeAttribute("href")'));
  assert.ok(js.includes('if(link.getAttribute("role")!=="link")link.setAttribute("role","link")'));
  assert.ok(js.includes('detail:{href:link.dataset.projectHref}'));
  assert.ok(js.includes('link.href=link.dataset.projectHref'));
  assert.ok(js.includes('event.timeStamp-gesture.started>=500'));
  assert.ok(js.includes('if(accepted)dispatchEvent(new CustomEvent("dofinances:home-project"'));
  assert.ok(js.includes('if(gesture?.id===event.pointerId)gesture=null;'));
  assert.match(css,/-webkit-touch-callout:none/);
});

test("Studio thin vector emitter precedes the full glass illumination and vanishes at the identical peak",()=>{
  assert.equal(glassDiffusion(0),0);
  assert.equal(glassDiffusion(1),1);
  assert.ok(glassDiffusion(.25)<.03);
  assert.ok(glassDiffusion(.5)<.17);
  assert.ok(glassDiffusion(.85)>.6);
  for(let i=1;i<=100;i++)assert.ok(glassDiffusion(i/100)>glassDiffusion((i-1)/100));
  const css=readFileSync(new URL("../sites/_apex/assets/public-home-icon-glow.css",import.meta.url),"utf8");
  assert.match(css,/mask:var\(--studio-filament-mask\)/);
  assert.match(css,/opacity:calc\(1 - var\(--studio-glow-diffusion,0\)\)/);
});

test("Studio glow decreases at one absolute rate for all endpoints, durations and input cadences",()=>{
  assert.equal(GLOW_DECAY_MS,3000);
  for(const [start,end] of [[1,0],[.8,.2],[.5,0],[.25,.15],[.1,0]]){
    const duration=(start-end)*GLOW_DECAY_MS;
    for(const interval of [4,16.667,55,119]){
      let value=start,t=0;
      while(t<duration){const dt=Math.min(interval,duration-t);value=advanceGlowStrength(value,end,dt);t+=dt;assert.ok(Math.abs(value-Math.max(end,start-t/3000))<1e-9);}
      assert.ok(Math.abs(value-end)<1e-9);
    }
  }
  for(const [label,interval,travel] of [["fast touch",8,120],["slow touch",33,1800],["fast mouse",4,80],["slow mouse",17,2400]]){
    let value=1,target=1,time=0;
    for(let elapsed=interval;elapsed<=travel+3100;elapsed+=interval){
      const nextTarget=Math.max(0,1-elapsed/travel);
      const next=Math.max(nextTarget,advanceGlowStrength(value,target,elapsed-time));
      assert.ok(next>=value-(elapsed-time)/3000-1e-9,label);
      if(next>target+1e-8&&nextTarget<next)assert.ok(Math.abs((value-next)/(elapsed-time)-1/3000)<1e-9,label);
      value=next;target=nextTarget;time=elapsed;
    }
    assert.equal(value,0,label);
  }
  assert.equal(advanceGlowStrength(.2,.8,10),.8);
});

test("Studio focal light broadens nonlinearly near glass and loses all directional dependence at peak",()=>{
  const tile={left:0,top:0,width:100,height:100},icon={left:25.5,top:25.5,width:49,height:49};
  const near=glowFocusGeometry(50,26,tile,icon),mid=glowFocusGeometry(50,0,tile,icon),far=glowFocusGeometry(50,-50,tile,icon);
  assert.ok(near.proximity>mid.proximity&&mid.proximity>far.proximity);
  assert.ok(Math.abs((near.proximity-mid.proximity)-(mid.proximity-far.proximity))>.02);
  assert.ok(glowFocusOptics(near,.6).rx>glowFocusOptics(mid,.6).rx);
  assert.ok(glowFocusOptics(mid,.6).rx>glowFocusOptics(far,.6).rx);
  const left=glowFocusGeometry(-20,50,tile,icon),right=glowFocusGeometry(120,50,tile,icon);
  assert.ok(glowFocusOptics(left,.6).x<.2&&glowFocusOptics(right,.6).x>.8);
  assert.notEqual(glowFocusOptics(left,.6).field,glowFocusOptics(right,.6).field);
  assert.deepEqual(glowFocusOptics(left,1),glowFocusOptics(right,1));
  assert.deepEqual(glowFocusOptics(near,1),glowFocusOptics(far,1));
  for(let i=82;i<100;i++)assert.ok(glowFocusOptics(left,(i+1)/100).uniform>glowFocusOptics(left,i/100).uniform);
  assert.ok(Math.abs(glowFocusOptics(left,.999).x-.5)<.0001);
  assert.ok(Math.abs(glowFocusOptics(left,.999).rx-glowFocusOptics(left,1).rx)<.02);
  const scaled={left:0,top:0,width:200,height:200},scaledIcon={left:51,top:51,width:98,height:98};
  assert.deepEqual(glowFocusGeometry(-40,100,scaled,scaledIcon),left);
  // Focus has no authority over the power controller.
  for(const focus of [near,mid,far,left,right]){
    const p=advanceGlowStrength(1,.1,450);
    assert.equal(p,.85);assert.equal(glowFocusOptics(focus,p).uniform,glowFocusOptics(left,.85).uniform);
  }
});

test("Rapid saturation spreads over 90ms without altering downward slope",()=>{
  assert.equal(GLOW_PEAK_SPREAD_MS,90);
  let p=advanceGlowDisplay(0,0,1,0);
  assert.equal(p,.82);
  for(let i=0;i<3;i++)p=advanceGlowDisplay(p,1,1,30);
  assert.ok(Math.abs(p-1)<1e-9);
  // A falling target must never be treated as a fresh rise or a jump.
  assert.ok(Math.abs(advanceGlowDisplay(1,1,.4,0)-1)<1e-9);
  // First frame after the target change held the previous target.
  // The decay begins on the next elapsed interval.
  assert.ok(Math.abs(advanceGlowDisplay(1,.4,.4,300)-.9)<1e-9);
});

test("Final spatial emission has the same absolute decay even when the target relocates",async()=>{
  const {advanceSurfaceEmission,tubeSurfaceNormal,roundedTileSurface,surfaceLighting}=await import("../sites/_apex/assets/public-home-glow-surface.js");
  for(const cadence of [4,16.667,33,117]){
    let v=[1,.72,.15,.95,.45,0],t=0;
    for(let i=0;i<Math.ceil(3000/cadence)+1;i++){
      const dt=Math.min(cadence,3000-t);t+=dt;
      const next=v.map((p,j)=>advanceSurfaceEmission(p,0,dt));
      for(let j=0;j<v.length;j++)assert.ok(Math.abs(next[j]-Math.max(0,v[j]-dt/3000))<1e-10);
      v=next;
    }
    assert.ok(v.every(x=>x<1e-9));
  }
  let v=[.9,.2,.7,.1];
  for(const dt of [1,16,50,90,150]){
    const target=[.1,.95,.05,.8];
    const next=v.map((p,j)=>advanceSurfaceEmission(p,target[j],dt));
    assert.ok(next.every((n,j)=>n>=v[j]-dt/3000-1e-10));
    v=next;
  }
  const center=tubeSurfaceNormal(0,0,1),left=tubeSurfaceNormal(-.8,0,1),right=tubeSurfaceNormal(.8,0,1);
  assert.deepEqual(center,[0,0,1]);assert.ok(left[0]<0&&right[0]>0&&left[2]>0&&left[2]<1);
  assert.ok(surfaceLighting(...left,-1,0,1).specular>surfaceLighting(...right,-1,0,1).specular);
  assert.ok(surfaceLighting(...right,1,0,1).specular>surfaceLighting(...left,1,0,1).specular);
  assert.ok(roundedTileSurface(.01,.5).nx<0&&roundedTileSurface(.99,.5).nx>0);
  const corner=roundedTileSurface(.04,.04);assert.ok(corner.nx<0&&corner.ny<0);
  const flat=roundedTileSurface(.5,.5);assert.equal(flat.nz,1);
});


test("Studio distributed circular source spans one square and has a broad balanced field",async()=>{
  const {AREA_LIGHT_DIAMETER,diskSurfaceLighting}=await import("../sites/_apex/assets/public-home-glow-surface.js");
  assert.equal(AREA_LIGHT_DIAMETER,1);
  const field=(x,y)=>diskSurfaceLighting(0,0,1,0,0,1,x,y,.30);
  assert.ok(field(.25,0).beam>.60,"quarter-square remains strongly illuminated");
  assert.ok(field(.5,0).beam>field(1,0).beam,"finite disk has a broad shoulder");
  assert.ok(Math.abs(field(.3,0).beam-field(-.3,0).beam)<1e-9);
  assert.ok(Math.abs(field(.3,0).beam-field(.15,.3*Math.sqrt(3)/2).beam)<1e-9,"60-degree symmetry");
  const tile={left:0,top:0,width:100,height:100},icon={left:25.5,top:25.5,width:49,height:49};
  assert.equal(glowFocusGeometry(-20,50,tile,icon).sourceX,-.2);
  assert.equal(glowFocusGeometry(120,50,tile,icon).sourceX,1.2);
  assert.equal(glowFocusGeometry(50,50,tile,icon).sourceY,.5);
});


test("Stroke edge is an inward quarter-circle tangent to a raised planar face",async()=>{
  const {strokeEdgeSurface,STROKE_EDGE_RADIUS_RATIO,diskSurfaceLighting}=await import("../sites/_apex/assets/public-home-glow-surface.js");
  const r=1,b=r*STROKE_EDGE_RADIUS_RATIO,a=r-b;
  assert.equal(STROKE_EDGE_RADIUS_RATIO,.75);
  assert.deepEqual(strokeEdgeSurface(0,0,r).normal,[0,0,1]);
  assert.equal(strokeEdgeSurface(a,0,r).height,b);
  assert.deepEqual(strokeEdgeSurface(a,0,r).normal,[0,0,1]);
  assert.equal(strokeEdgeSurface(r,0,r).height,0);
  assert.deepEqual(strokeEdgeSurface(r,0,r).normal,[1,0,0]);
  assert.equal(strokeEdgeSurface(r+.01,0,r).inside,false);
  for(let i=0;i<=90;i++){
    const angle=i*Math.PI/180,d=a+b*Math.sin(angle);
    const f=strokeEdgeSurface(d,0,r);
    assert.ok(Math.abs((d-a)**2+f.height**2-b*b)<1e-12);
    assert.ok(Math.abs(f.normal[0]-Math.sin(angle))<1e-7);
    assert.ok(Math.abs(f.normal[2]-Math.cos(angle))<1e-7);
    assert.ok(Math.abs(Math.hypot(...f.normal)-1)<1e-12);
    const scaled=strokeEdgeSurface(d*2,0,r*2);
    assert.ok(Math.abs(scaled.height-2*f.height)<1e-12);
    assert.deepEqual(scaled.normal,f.normal);
  }
  const right=strokeEdgeSurface(a+b/Math.sqrt(2),0,r),left=strokeEdgeSurface(-a-b/Math.sqrt(2),0,r);
  assert.ok(Math.abs(right.height-left.height)<1e-12&&right.normal[0]===-left.normal[0]);
  const raised=diskSurfaceLighting(...right.normal,0,0,1,.3,0,.3,.015);
  const flat=diskSurfaceLighting(...right.normal,0,0,1,.3,0,.3,0);
  assert.notEqual(raised.specular,flat.specular);
  assert.ok(Math.abs(raised.tileSpecular-flat.tileSpecular)<1e-12);
  assert.ok(Math.abs(raised.tileBeam-flat.tileBeam)<1e-12);
});


test("Optical work is coalesced and skips only provably irrelevant disk solves",async()=>{
  const {mergeOpticalInput,canSkipOpticalSolve,advanceSurfaceEmission}=await import("../sites/_apex/assets/public-home-glow-surface.js");
  let pending=null;
  for(const [now,power,target] of [[1,.8,.8],[2,1,1],[3,.9,.3],[4,.7,0]])
    pending=mergeOpticalInput(pending,{now,power,target});
  assert.equal(pending.peak.now,2,"brief maximum survives queue pressure");
  assert.equal(pending.latest.now,4,"latest release supersedes stale input");
  assert.equal(Object.keys(pending).length,2);
  const peak=[1,.8,.6],values=[.95,.91,.93],fall=.02,upper=.8;
  assert.equal(canSkipOpticalSolve(values,peak,0,upper,fall),true);
  for(let i=0;i<3;i++)for(const goal of [0,.2,.6,upper])
    assert.equal(advanceSurfaceEmission(values[i],goal,fall*3000),values[i]-fall);
  assert.equal(canSkipOpticalSolve([.95,.79,.93],peak,0,upper,fall),false);
  assert.equal(canSkipOpticalSolve([.95,0,.93],[1,0,1],0,upper,fall),true);
  const source=readFileSync(new URL("../sites/_apex/assets/public-home-glow-surface.js",import.meta.url),"utf8");
  assert.match(source,/new Worker\(import\.meta\.url/);
  assert.match(source,/if\(!opticalWorker\|\|workerBusy\|\|initInFlight!==null\)return/);
});


test("Studio optical history is a conforming adaptive material-space mesh, independent of presentation resolution",async()=>{
  const {buildOpticalMesh,buildPresentationMap,sampleOpticalPresentation,OPTICAL_MESH_LATTICE}=await import("../sites/_apex/assets/public-home-glow-surface.js");
  const mesh=buildOpticalMesh([[.3,.5,.7,.5]],.17,[[.5,.7,.9],[.9,.4,.7]],[50,50,90,80,70,40,75,70,50,60]);
  assert.equal(mesh.meshAudit.model,"continuous-adaptive-triangles");
  assert.equal(OPTICAL_MESH_LATTICE,512);
  assert.ok(mesh.meshAudit.vertices<256*256/2,"adaptive geometry avoids a dense display raster");
  const values=new Float32Array(mesh.peak.length).fill(.72),state={...mesh,values};
  const original=values.slice();
  for(const size of [31,97,211,403]){
    const map=buildPresentationMap(mesh,size);
    assert.ok(map.faces.every(i=>i!==0xffffffff),"conforming mesh covers the entire output");
    const frame=sampleOpticalPresentation(state,size,true);
    assert.equal(frame.pixels.length,size*size*4);
    assert.ok(frame.values.every((v,i)=>frame.peak[i]===0?v===0:Math.abs(v-.72)<1e-6));
    assert.equal(state.values,values,"display resizing never replaces simulation history");
    assert.deepEqual(values,original);
  }
  assert.ok(mesh.bevelAudit.curvedSamples>0);
  assert.ok(mesh.materialData instanceof Float32Array&&mesh.pointIndices instanceof Uint16Array);
  assert.ok(mesh.triangles instanceof Uint16Array);
  assert.equal(mesh.materialData.length,mesh.pointIndices.length*19);
  const sampled=sampleOpticalPresentation({...mesh,values,uniformStrength:.72},97,true);
  const general=sampleOpticalPresentation({...mesh,values},97,true);
  assert.ok(sampled.values.every((v,i)=>Math.abs(v-general.values[i])<1e-6));
  assert.ok(sampled.pixels.every((v,i)=>Math.abs(v-general.pixels[i])<=1));
});


test("Perimeter band releases in the same 90ms as its appearance without altering the three-second optical history",async()=>{
  const {PERIMETER_FADE_MS,perimeterTarget,advancePerimeterStrength,advanceSurfaceEmission,buildOpticalMesh,sampleOpticalPresentation}=await import("../sites/_apex/assets/public-home-glow-surface.js");
  assert.equal(PERIMETER_FADE_MS,GLOW_PEAK_SPREAD_MS);
  assert.equal(perimeterTarget(1),1);assert.equal(perimeterTarget(.57),0);
  assert.equal(advancePerimeterStrength(0,1,45),.5);
  assert.equal(advancePerimeterStrength(1,0,45),.5);
  assert.equal(advancePerimeterStrength(1,0,90),0);
  assert.equal(advanceSurfaceEmission(1,0,90),.97);
  const mesh=buildOpticalMesh([[.3,.5,.7,.5]],.17,[[.5,.7,.9],[.9,.4,.7]],[50,50,90,80,70,40,75,70,50,60]);
  const state={...mesh,values:new Float32Array(mesh.peak.length).fill(.97),uniformStrength:.97,perimeterStrength:1};
  const on=sampleOpticalPresentation(state,211,true);
  state.perimeterStrength=0;
  const off=sampleOpticalPresentation(state,211,true);
  assert.deepEqual(on.values,off.values,"Only the rim may bypass slow decay");
  assert.ok(on.rendered.some((v,i)=>v-off.rendered[i]>.02),"Perimeter disappears in the actual optical output");
  const center=(105*211+105)*3;
  assert.ok(Math.abs(on.rendered[center]-off.rendered[center])<1e-6,"Icon center is unchanged");
  assert.ok(off.rendered.every((v,i)=>v<=on.rendered[i]+1e-7));
});


test("Production and Studio use one material-space emitter and one content-versioned asset pipeline",()=>{
  const read=p=>readFileSync(new URL(p,import.meta.url),"utf8");
  const js=read("../sites/_apex/assets/public-home-icon-glow.js");
  const css=read("../sites/_apex/assets/public-home-icon-glow.css");
  const workflow=read("../.github/workflows/site.yml");
  assert.ok(js.includes('const linearDecay=!preview||preview==="landing-page"'));
  assert.ok(js.includes("const navigable=!preview"));
  assert.ok(js.includes("if(linearDecay){"));
  assert.match(css,/body\.public-home:is\(:not\(\[data-studio-preview\]\),\[data-studio-preview="landing-page"\]\) \.cta6-tile--icon \.studio-surface-light\{/);
  assert.match(workflow,/bash scripts\/ci\/steps\/package-apex\.sh/);
  assert.match(read("../scripts/ci/steps/package-apex.sh"),/node scripts\/promote-studio-landing\.mjs sites\/_apex/);
  assert.match(read("../scripts/promote-studio-landing.mjs"),/versionLandingOptics\(html,prepareLandingOptics\(assets\)\)/);
  const dir=mkdtempSync(join(tmpdir(),"shared-optics-"));
  try{
    packageStudio(dir);
    const assets=join(dir,"assets"),versions=prepareLandingOptics(assets);
    const apex=versionLandingOptics(read("../sites/_apex/index.html"),versions);
    const studio=readFileSync(join(dir,"landing-page.html"),"utf8");
    for(const name of ["public-home-icon-glow.js","public-home-icon-glow.css"]){
      const v=name.endsWith(".js")?versions.scriptVersion:versions.cssVersion;
      assert.ok(apex.includes("/assets/"+name+"?v="+v));
      assert.ok(studio.includes("/assets/"+name+"?v="+v));
    }
    assert.ok(!apex.includes('data-studio-preview="landing-page"'));
    assert.equal(readdirSync(join(assets,"project-filaments")).length,15);
  }finally{rmSync(dir,{recursive:true,force:true})}
});


test("Both public landing logos sample authored emission without enabling other Studio previews",async()=>{
  const {studioLogoSampling,emissionPlacement,screenEmissionBlend}=await import("../sites/_apex/assets/home-dashboard/dashboard-studio-logo-emission.js");
  assert.equal(studioLogoSampling({dataset:{studioPreview:"landing-page"}}),true);
  assert.equal(studioLogoSampling({dataset:{}}),false);
  const publicBody=preview=>({dataset:preview?{studioPreview:preview}:{},classList:{contains:name=>name==="public-home"},hasAttribute:name=>name==="data-studio-preview"&&!!preview});
  assert.equal(studioLogoSampling(publicBody()),true);
  assert.equal(studioLogoSampling(publicBody("landing-page")),true);
  assert.equal(studioLogoSampling(publicBody("project-example")),false);
  assert.equal(studioLogoSampling({dataset:{studioPreview:"project-example"}}),false);
  assert.deepEqual(emissionPlacement({left:25,top:64,width:130,height:130},44,500,400,.5),[.05,.05,.26,.325,.5,0,0,0]);
  assert.equal(emissionPlacement({left:600,top:64,width:130,height:130},44,500,400,1),null);
  assert.equal(screenEmissionBlend.color.dstFactor,"one-minus-src");
  const read=p=>readFileSync(new URL(p,import.meta.url),"utf8");
  const gpu=read("../sites/_apex/assets/home-dashboard/dashboard-gpu-renderer.js");
  assert.ok(gpu.includes('studioEmission?.draw(pass,"display")'));
  assert.ok(gpu.includes('studioEmission.draw(underlay,"underlay")'));
  assert.ok(gpu.includes('brand.setPipeline(glassPipeline);brand.setBindGroup(0,homeCapsuleGroup)'));
  assert.ok(gpu.includes('brandVisible&&!studioBrand'));
  assert.ok(gpu.includes('studioLogoSampling(document.body)?await createStudioLogoEmission'));
  assert.match(read("../sites/_apex/assets/public-home-icon-glow.css"),/body\.public-home:is\(:not\(\[data-studio-preview\]\),\[data-studio-preview="landing-page"\]\)\[data-gpu-scene="ready"\] \.studio-surface-light\[data-studio-gpu-emission\]\{visibility:hidden\}/);
});

test("Studio top bar study is local to landing, lightweight and Custom-only",async()=>{
  const {TOPBAR_STYLES}=await import("../studio/previews/studio-topbar.js");
  assert.deepEqual(TOPBAR_STYLES,["custom"]);
  const dir=mkdtempSync(join(tmpdir(),"studio-topbar-"));
  try{
    packageStudio(dir);
    const home=readFileSync(join(dir,"landing-page.html"),"utf8");
    assert.doesNotMatch(home,/name="studio-topbar"|id="studio-topbar-lab"/);
    assert.match(home,/data-studio-topbar="custom"/);
    const canvas=readFileSync(join(dir,"canvas.html"),"utf8");
    assert.match(canvas,/mosaic-lab\.js\?v=[a-f0-9]{16}/);
    assert.match(canvas,/mosaic-lab\.css\?v=[a-f0-9]{16}/);
    assert.doesNotMatch(home,/mosaic-lab/);
    assert.match(home,/mosaic-interaction\.js\?v=[a-f0-9]{16}/);
    assert.ok(!existsSync(join(dir,"project-example.html")));
    assert.match(readFileSync(join(dir,"_headers"),"utf8"),/\/landing-page\n  Cache-Control: no-store/);
    assert.equal((home.match(/class="studio-custom-text"/g)||[]).length,8);
    assert.match(home,/studio-topbar\.css\?v=[a-f0-9]{16}/);
    assert.match(home,/studio-topbar\.js\?v=[a-f0-9]{16}/);
    assert.match(home,/studio-topbar-editor\.js\?v=[a-f0-9]{16}/);
    assert.match(home,/studio-topbar-editor\.css\?v=[a-f0-9]{16}/);
    assert.doesNotMatch(canvas,/studio-topbar-editor/);
    const {TOPBAR_EDITOR_DEFAULTS,normalizeTopbarHex}=await import("../studio/previews/studio-topbar-editor.js");
    assert.deepEqual(TOPBAR_EDITOR_DEFAULTS,{weight:700,rest:"#4B4B4B",hover:"#FFFFFF",background:"#676B71"});
    assert.equal(normalizeTopbarHex(" #123abc80 "),"#123ABC80");
    assert.equal(normalizeTopbarHex("#bad"),null);
    for(const file of ["404.html","index.html"])assert.doesNotMatch(readFileSync(join(dir,file),"utf8"),/studio-topbar/);
    const css=readFileSync(join(dir,"assets/studio-topbar.css"),"utf8");
    assert.match(css,/color:#4b4b4b;background:transparent/);
    assert.match(css,/border-top:0;/);
    assert.doesNotMatch(css,/studio-topbar-lower-inset|text-shadow:/);
    assert.doesNotMatch(readFileSync(join(dir,"assets/studio-topbar.js"),"utf8"),/mountLowerInset|studio-topbar-lower-inset/);
    assert.match(css,/background:transparent;color:#fff;box-shadow:none;transform:none/);
    assert.doesNotMatch(css,/url\(|@import|blur\(/);
    assert.doesNotMatch(css,/data-(?:studio-topbar|style)="(?:rule|mosaic|ribbon|split|orbit)"/i);
    assert.doesNotMatch(home,/name="studio-topbar" value="(?:rule|mosaic|ribbon|split|orbit)"/i);
    assert.doesNotMatch(readFileSync(join(dir,"assets/studio-topbar.js"),"utf8"),/["\x27](?:rule|mosaic|ribbon|split|orbit)["\x27]/i);
    assert.doesNotMatch(readFileSync(join(dir,"assets/studio-topbar.js"),"utf8"),/requestAnimationFrame|setInterval|fetch\(/);
    assert.doesNotMatch(readFileSync(new URL("../sites/_apex/index.html",import.meta.url),"utf8"),/studio-topbar/);
  }finally{rmSync(dir,{recursive:true,force:true})}
});

test("Custom GitHub curves hit every calibration point, are monotone, bounded and continuous",async()=>{
  const {customGithubValues}=await import("../studio/previews/studio-topbar.js");
  const samples=[[500,1.95,9,14,.9],[957,2.05,12,16,.95],[1640,3,15,16,.99],[3041,3,16,16,1]];
  for(const [width,scale,top,right,opacity] of samples)assert.deepEqual(customGithubValues(width),{scale,top,right,opacity});
  assert.deepEqual(customGithubValues(320),customGithubValues(500));
  assert.deepEqual(customGithubValues(4096),customGithubValues(3041));
  let previous=customGithubValues(320);
  for(let width=321;width<=4096;width++){
    const value=customGithubValues(width);
    for(const key of Object.keys(value)){assert.ok(value[key]>=previous[key]-1e-12);assert.ok(value[key]-previous[key]<.02);}
    previous=value;
  }
  for(const [width] of samples){
    const left=customGithubValues(width-.001),center=customGithubValues(width),right=customGithubValues(width+.001);
    for(const key of Object.keys(center))assert.ok(Math.abs((center[key]-left[key])-(right[key]-center[key]))<1e-8);
  }
  assert.doesNotMatch(readFileSync(new URL("../studio/previews/studio-topbar.js",import.meta.url),"utf8"),/studio-custom-controls|customClipboard|normalizeCustomValues/);
  assert.doesNotMatch(readFileSync(new URL("../studio/previews/studio-topbar.css",import.meta.url),"utf8"),/studio-custom-controls|studio-custom-copy/);
});

test("Custom overflow packs only whole labels and reserves the menu only when necessary",async()=>{
  const {fitCustomLabels}=await import("../studio/previews/studio-topbar.js");
  assert.deepEqual(fitCustomLabels([180,90,50,100],420,380),[true,true,true,true]);
  assert.deepEqual(fitCustomLabels([180,90,50,100],250,210),[true,false,false,false]);
  assert.deepEqual(fitCustomLabels([180,90,50,100],170,130),[false,true,false,false]);
  assert.deepEqual(fitCustomLabels([180,90,50,100],40,0),[false,false,false,false]);
});

test("Canvas compact theme picker is independent and Canvas-only",()=>{
 const dir=mkdtempSync(join(tmpdir(),"studio-canvas-color-"));
 try{
  packageStudio(dir);
  const source=readFileSync(new URL("../studio/previews/canvas-controls.js",import.meta.url),"utf8");
  assert.equal(readFileSync(join(dir,"assets/canvas-controls.js"),"utf8"),source);
  assert.match(readFileSync(join(dir,"canvas.html"),"utf8"),/canvas-controls\.css\?v=[a-f0-9]{16}/);
  assert.match(readFileSync(join(dir,"assets/mosaic-lab.js"),"utf8"),/import \{mountCanvasControls/);
  for(const file of ["landing-page.html","404.html","index.html"])assert.doesNotMatch(readFileSync(join(dir,file),"utf8"),/canvas-controls/);
  assert.ok(!existsSync(join(dir,"project-example.html")));
  assert.ok(!existsSync(join(dir,"assets/project-example")));
 }finally{rmSync(dir,{recursive:true,force:true})}
});

test("Project color database replaces one property, preserves other projects and reports only differences",async()=>{
  const {saveColor,readColors,propertyFor,recordKey,formatDifferences,colorHex,parsePalettes}=await import("../studio/previews/project-example/color-database.js");
  const data=new Map(),storage={getItem:k=>data.get(k)||null,setItem:(k,v)=>data.set(k,v)};
  const record=(slug,name,property,hex)=>({slug,name,property,hex});
  const a=record("a","A",propertyFor("badge-bg","app"),"#70a9ff17");
  const b=record("a","A",propertyFor("badge-text","app"),"#ffffff");
  const c=record("b","B",propertyFor("subtitle"),"#112233");
  [a,b,c,{...b,hex:"#123456"}].forEach(r=>saveColor(r,storage));
  const records=readColors(storage);assert.equal(records.length,3);
  const baseline=new Map([[recordKey(a),"#70a9ff17"],[recordKey(b),"#ffffff"],[recordKey(c),"#ffffff"]]);
  assert.equal(formatDifferences(records,baseline),"- A project-detail-badge--app#color: #123456\n- B project-detail-section-title#color: #112233");
  assert.equal(colorHex([112,169,255],.09),"#70a9ff17");
  assert.equal(colorHex([255,255,255],1),"#ffffff");
  assert.throws(()=>formatDifferences(records,new Map()),/unavailable/);
  assert.equal(parsePalettes(readFileSync(new URL("../sites/_apex/assets/public-projects-catalog.js",import.meta.url),"utf8")).size,15);
});

test("Studio project selection and production content feed remain independent",async()=>{
  const {chooseRememberedProject,rememberProject,SELECTION_KEY}=await import("../studio/previews/project-example/selection-state.js");
  const {publicProjectPreviewCatalog}=await import("../edge/project-preview-catalog.mjs");
  const {PROJECT_SHOWCASE,PROJECT_DESCRIPTIONS,PROJECT_DETAIL_PALETTES,projectDetailBadges}=await import("../sites/_apex/assets/public-projects-catalog.js");
  const feed=publicProjectPreviewCatalog();assert.equal(feed.projects.length,PROJECT_SHOWCASE.length);
  for(const project of feed.projects){
    assert.equal(project.description,PROJECT_DESCRIPTIONS[project.slug]);assert.deepEqual(project.palette,PROJECT_DETAIL_PALETTES[project.slug]);
    assert.deepEqual(project.badges,projectDetailBadges(project.slug));assert.match(project.artwork,/^\//);
  }
  const values=new Map(),storage={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)};
  assert.equal(chooseRememberedProject(feed.projects,storage).slug,"bootscript");
  assert.equal(rememberProject("lightworks",storage),true);assert.equal(values.get(SELECTION_KEY),"lightworks");
  assert.equal(chooseRememberedProject(feed.projects,storage).slug,"lightworks");
  assert.equal(chooseRememberedProject(feed.projects,storage,"github-readme-chrome-extension").slug,"github-readme-chrome-extension");
  assert.equal(rememberProject("x",{setItem(){throw Error("disabled")}}),false);
  const dir=mkdtempSync(join(tmpdir(),"studio-project-selector-"));
  try{
    packageStudio(dir);
    assert.ok(!existsSync(join(dir,"project-example.html")));
    assert.ok(!existsSync(join(dir,"assets/project-example")));
    for(const file of ["landing-page.html","canvas.html","404.html","index.html"])assert.doesNotMatch(readFileSync(join(dir,file),"utf8"),/project-selector/);
  }finally{rmSync(dir,{recursive:true,force:true})}
});

test("Offscreen optical timing isolation is explicitly gated and cannot pause normal visible glass",()=>{
  const renderer=readFileSync(new URL("../sites/_apex/assets/home-dashboard/dashboard-gpu-renderer.js",import.meta.url),"utf8");
  assert.ok(renderer.includes('OFFSCREEN_CI&&studioLogoSampling(document.body)&&new URLSearchParams(location.search).has("glass-source-proof")'));
  assert.ok(renderer.includes("if(!reducedMotion.matches)throw Error("));
  assert.ok(renderer.includes("await device.queue.onSubmittedWorkDone();"));
  const smoke=readFileSync(new URL("../scripts/verify-live-studio-previews.mjs",import.meta.url),"utf8");
  assert.ok(smoke.includes("fieldAudit.frames>15"));
  assert.ok(smoke.includes("result.reverseError<.00001"));
  assert.ok(smoke.includes("free release retains departing focus"));
  assert.ok(smoke.includes("fieldAudit.maxReleaseRise<.00001"));
  assert.ok(smoke.includes("trace.length>15"));
});


test("Home resize submission is GPU-paced and shares coincident reference lattices",()=>{
  const gpu=readFileSync(new URL("../sites/_apex/assets/home-dashboard/dashboard-gpu-renderer.js",import.meta.url),"utf8");
  assert.match(gpu,/if\(gated&&homeFrameGate\.defer\(\)\)/);
  assert.match(gpu,/homeFrameGate\.submit\(engine\.device\.queue\.onSubmittedWorkDone\(\)/);
  assert.match(gpu,/const sharedReference=referenceActive&&\(sameHomeLattice\|\|sameRouteLattice\)/);
  assert.match(gpu,/if\(homeComposite&&separateReference\)/);
  assert.match(gpu,/canvas\.width!==w\)canvas\.width=w/);
  assert.match(gpu,/sourceScale=rendererDesign.sourceScale\(continuous,dpr\)/);
  assert.match(readFileSync(new URL("../sites/_apex/assets/home-dashboard/dashboard-renderer-design.js",import.meta.url),"utf8"),/sourceScale:\(continuous,dpr\)=>continuous\?2:dpr/);
});


test("Dark lighting surfaces are removed from layout and scalar release reuses exact native samples",async()=>{
  const {buildOpticalMesh,sampleOpticalPresentation}=await import("../sites/_apex/assets/public-home-glow-surface.js");
  const mesh=buildOpticalMesh([[.3,.5,.7,.5]],.17,[[.5,.7,.9],[.9,.4,.7]],[50,50,90,80,70,40,75,70,50,60]);
  const state={...mesh,values:new Float32Array(mesh.peak.length),uniformStrength:1,perimeterStrength:.5};
  for(const size of [97,211,403]){
    for(const strength of [1,.91,.42,.003]){
      state.uniformStrength=strength;
      const actual=sampleOpticalPresentation(state,size),cache=state.presentationUniform;
      const exact=sampleOpticalPresentation({...state},size,true);
      assert.deepEqual(actual.pixels,exact.pixels,"No output approximation in scalar release");
      assert.equal(state.presentationUniform,cache);
    }
    state.perimeterStrength=.2;
    assert.deepEqual(sampleOpticalPresentation(state,size).pixels,sampleOpticalPresentation({...state},size,true).pixels);
  }
  const source=readFileSync(new URL("../sites/_apex/assets/public-home-glow-surface.js",import.meta.url),"utf8");
  const css=readFileSync(new URL("../sites/_apex/assets/public-home-icon-glow.css",import.meta.url),"utf8");
  assert.match(css,/\.studio-surface-light:not\(\[data-surface-lit\]\)\{display:none\}/);
  assert.match(source,/setSurfaceVisible\(state\.canvas,true\)/);
  assert.match(source,/setSurfaceVisible\(state\.canvas,false\)/);
  assert.match(source,/surfaceResizeObserver\?\?=new ResizeObserver/);
});


test("Studio lower-layer composition retains exact mip sequence and merges display only when safe",()=>{
  const gpu=readFileSync(new URL("../sites/_apex/assets/home-dashboard/dashboard-gpu-renderer.js",import.meta.url),"utf8");
  assert.match(gpu,/const studioLateEmission=!canvasStudy&&studioBrand&&homeCompositeActive&&Boolean\(emission.active\)/);
  assert.match(gpu,/if\(studioBrand&&!studioLateEmission\)\{\s*pass.setBindGroup\(0,homeCapsuleGroup\);\s*pass.draw\(6,1,0,tileCount\+brandSlot\)/);
  assert.match(gpu,/if\(studioLateEmission\)\{[\s\S]*?studioEmission.draw\(glow,"underlay"\);glow.end\(\);\s*mipStudioLowerLayer/);
  const fade=readFileSync(new URL("../sites/_apex/assets/home-dashboard/dashboard-public-icon-fade.js",import.meta.url),"utf8");
  assert.match(fade,/centered\|\|document.body.dataset.gpuScene==="ready"/);
  assert.match(fade,/attributeFilter:\["data-gpu-scene"\]/);
});


test("Studio wordmark dependency clip contains every sampled source texel and mip footprint",async()=>{
  const {studioLogoUnderlayClip}=await import("../sites/_apex/assets/home-dashboard/dashboard-studio-logo-emission.js");
  for(const [vw,vh,dpr] of [[1440,856,1],[2880,1712,2],[4320,2568,3],[2401,1631,2]]){
    const sw=Math.round(vw*2/dpr),sh=Math.round(vh*2/dpr);
    const rect=[vw*.18,vh*.31,vw*.50,vh*.12];
    for(const dismiss of [0,.2,.7,1]){
      const clip=studioLogoUnderlayClip({rect,dismiss,dpr,viewport:[vw,vh],source:[sw,sh]});
      if(!clip)continue;
      const [x,y,w,h]=rect,[l,t,cw,ch]=clip,b=dismiss*dismiss*(3-2*dismiss),g=dismiss>0?8*dpr:0;
      for(const [center,radius,extent,size,start,end] of [[x+w/2,(w/2+g)*(1+.085*b),vw,sw,l,l+cw],[y+h/2,(h/2+g)*(1+.065*b),vh,sh,t,t+ch]]){
        for(let level=0;level<=6;level++){
          const stride=2**level,dim=Math.max(1,Math.floor(size/stride));
          for(const sign of [-1,1]){
            const q=Math.max(0,Math.min(dim-1,(center+sign*(radius+64*dpr))/extent*dim-.5));
            const first=Math.floor(q),last=Math.min(dim-1,first+1);
            assert.ok(start<=Math.min(size-1,first*stride));
            assert.ok(end>=Math.min(size,(last+1)*stride));
          }
        }
      }
    }
  }
  assert.ok(studioLogoUnderlayClip({rect:[600,500,1200,200],dismiss:0,dpr:2,viewport:[2400,1600],source:[2400,1600]}));
  assert.equal(studioLogoUnderlayClip({rect:[0,0,500,500],dismiss:0,dpr:2,viewport:[500,500],source:[500,500]}),null);
});


test("Home orchestration omits only identically transparent draw instances and defers native resize layout",()=>{
 const gpu=readFileSync(new URL("../sites/_apex/assets/home-dashboard/dashboard-gpu-renderer.js",import.meta.url),"utf8");
 assert.match(gpu,/visible=!\(tileData\[p\+18\]<=0\|\|tileData\[p\+19\]>=1\)/);
 assert.match(gpu,/pass\.draw\(6,count,0,first\)/);
 assert.match(gpu,/drawHomeRuns\(underlay,homeRuns\)/);
 assert.match(gpu,/drawHomeRuns\(pass,homeRuns\)/);
 assert.match(gpu,/if\(native!==true&&layoutKey\(\)===lastLayoutKey\)return/);
});


test("Cold optical meshes yield between jobs and actual input promotes its emitter",async()=>{
 const {chooseOpticalInit}=await import("../sites/_apex/assets/public-home-glow-surface.js");
 const inits=new Map([[1,{}],[2,{}],[3,{}]]);
 assert.equal(chooseOpticalInit(inits,new Map()),null);
 assert.equal(chooseOpticalInit(inits,new Map([[4,{}],[3,{peak:{target:1},latest:{target:0}}]])),3);
 assert.equal(chooseOpticalInit(inits,new Map([[2,{}],[1,{}]])),2);
 const source=readFileSync(new URL("../sites/_apex/assets/public-home-glow-surface.js",import.meta.url),"utf8");
 assert.match(source,/if\(!batch.length\)\{scheduleIdleInit\(\);return;\}/);
 assert.match(source,/if\(m.kind==="ready"&&initInFlight===m.id\)initInFlight=null/);
 assert.match(source,/pendingInits.delete\(state.id\)/);
});


test("Persistent non-Home routes never prewarm invisible optical emitters",()=>{
 const glow=readFileSync(new URL("../sites/_apex/assets/public-home-icon-glow.js",import.meta.url),"utf8");
 const surface=readFileSync(new URL("../sites/_apex/assets/public-home-glow-surface.js",import.meta.url),"utf8");
 assert.match(glow,/function refresh\(prepare=home\(\)\)\{[\s\S]*?if\(!prepare\)\{[\s\S]*?syncLinks\(\);return;/);
 assert.match(glow,/setOpticalPrewarmEnabled\(home\(\)\);\s*refresh\(\)/);
 assert.match(glow,/if\(!home\(\)\)return;\s*sample\(event\)/);
 assert.match(glow,/setOpticalPrewarmEnabled\(false\);gesture=null;leave\(\)/);
 assert.match(glow,/setOpticalPrewarmEnabled\(true\);refresh\(true\)/);
 assert.match(surface,/if\(!prewarmEnabled\|\|idleInitQueued\|\|!pendingInits.size\)return/);
 // A real exposure remains eligible regardless of the cold-warm policy.
 const flush=surface.slice(surface.indexOf("function flushRemoteInputs"),surface.indexOf("function queueFlush"));
 assert.doesNotMatch(flush,/prewarmEnabled/);
 assert.match(flush,/chooseOpticalInit\(pendingInits,pendingInputs\)/);
});


test("Nonuniform optical presentation skips only exact zero-peak pixels",async()=>{
  const {buildOpticalMesh,sampleOpticalPresentation}=await import("../sites/_apex/assets/public-home-glow-surface.js");
  const mesh=buildOpticalMesh([[.3,.5,.7,.5]],.17,[[.5,.7,.9],[.9,.4,.7]],[50,50,90,80,70,40,75,70,50,60]);
  const values=new Float32Array(mesh.peak.length).map((_,i)=>(i%113)/113);
  const state={...mesh,values,uniformStrength:null,perimeterStrength:.5};
  // 64 and 128 deliberately share the same native subpixel map size.
  for(const size of [64,128,97,224,403]){
    for(let i=0;i<3;i++){
      state.perimeterStrength=i*.4;
      const actual=sampleOpticalPresentation(state,size),exact=sampleOpticalPresentation({...state},size,true);
      assert.deepEqual(actual.pixels,exact.pixels,"Every native RGBA byte must match");
    }
    assert.equal(state.presentation.activeSize,size);
    assert.ok(state.presentation.activePixels.length<size*size);
  }
});

test("Studio optical source memo reuses only identical texture views and dependency inputs",async()=>{
  const {createStudioLogoSourceMemo,studioLogoUnderlayClip}=await import("../sites/_apex/assets/home-dashboard/dashboard-studio-logo-emission.js");
  const memo=createStudioLogoSourceMemo();let calls=0;
  const make=()=>({createView(options){calls++;return {options};}});
  const a=make(),b=make(),view=memo.baseView(a);
  assert.equal(memo.baseView(a),view);
  assert.notEqual(memo.baseView(b),view);assert.equal(calls,2);
  assert.deepEqual(view.options,{baseMipLevel:0,mipLevelCount:1});
  const input={rect:[600,500,1200,200],dismiss:0,dpr:2,viewport:[2400,1600],source:[2400,1600]};
  const clip=memo.clip(input);
  assert.deepEqual(clip,studioLogoUnderlayClip(input));
  assert.equal(memo.clip({...input,rect:[...input.rect]}),clip);
  const changed={...input,dismiss:.9};
  assert.deepEqual(memo.clip(changed),studioLogoUnderlayClip(changed));
});


test("Both landing hosts wake the logo compositor on each authored emission revision",()=>{
  const source=readFileSync(new URL("../sites/_apex/assets/public-home-glow-surface.js",import.meta.url),"utf8");
  const note=source.slice(source.indexOf("function noteEmissionFrame("),source.indexOf("function receiveOptical("));
  const run=new Function("canvas","window",note+"\nnoteEmissionFrame(canvas);");
  for(const [preview,publicHome,expected] of [[null,true,1],["landing-page",true,1],["project-example",true,0],[null,false,0]]){
    const body={dataset:preview?{studioPreview:preview}:{},classList:{contains:name=>publicHome&&name==="public-home"},hasAttribute:name=>name==="data-studio-preview"&&preview!==null};
    const canvas={ownerDocument:{body}},events=[];
    run(canvas,{dispatchEvent:e=>events.push(e.type)});
    assert.equal(canvas.__dofEmissionRevision,1);
    assert.deepEqual(events,expected?["dofinances:studio-emission-frame"]:[]);
  }
});

test("Studio See Projects uses a separate natural-size clock glyph on landing only",()=>{
  const dir=mkdtempSync(join(tmpdir(),"studio-projects-clock-"));
  try{
    packageStudio(dir);
    const home=readFileSync(join(dir,"landing-page.html"),"utf8");
    assert.match(home,/data-studio-projects-clock data-glass-text="clock-text" data-glass-material="clock-text" data-public-target="\/projects">Projects/);
    assert.ok(!existsSync(join(dir,"project-example.html")));
    assert.doesNotMatch(readFileSync(new URL("../sites/_apex/index.html",import.meta.url),"utf8"),/data-studio-projects-clock/);
    const css=readFileSync(join(dir,"assets/studio-preview.css"),"utf8");
    assert.match(css,/font-size:var\(--studio-clock-size-curve,clamp\(/);
    assert.match(css,/@media\(max-width:320px\)[\s\S]*font-size:var\(--studio-clock-size-curve,16\.1622px\)/);
    assert.match(css,/--studio-clock-glow:1;\s*transform:scale\(1\.039\)/);
    assert.match(css,/transform:scale\(1\.039\);\s*transform-origin:center center/);
    assert.match(css,/--studio-clock-glow:1\.4;transform:scale\(1\.08056\)/);
    assert.match(css,/:active\{transform:scale\(1\.0481432\)/);
    const logo=readFileSync(join(dir,"assets/home-dashboard/dashboard-public-icon-fade.js"),"utf8");
    assert.match(logo,/maxSize=HOME_DESKTOP_LOGO_SIZE\*\.5\*\.75\/1\.039/);
    assert.match(logo,/breakpoint-320/);
    assert.match(css,/background:transparent!important;box-shadow:none!important/);
    const gpu=readFileSync(join(dir,"assets/home-dashboard/dashboard-gpu-renderer.js"),"utf8");
    assert.match(gpu,/function syncStudioProjectsClock/);
    assert.match(gpu,/if\(studioClock\?\.key===key\)/);
    assert.match(gpu,/studioClockCompositeGroup/);
    assert.match(gpu,/studioClock\.width\*scale/);
    const shader=readFileSync(join(dir,"assets/home-dashboard/dashboard-gpu-glass.wgsl"),"utf8");
    assert.match(shader,/let titleScale=select\(1\.0,max\(tile\.properties\.x,0\.7\),glassTitle\)/);
    assert.match(shader,/scaledTitleGlyphField\(in.local\/titleScale,in.tileIndex\)/);
    assert.match(shader,/glyph.x\*titleScale/);
  }finally{rmSync(dir,{recursive:true,force:true})}
});

test("Studio clock touch press is explicit and cancellation does not depend on synthetic hover",()=>{
 const js=readFileSync(new URL("../studio/previews/mosaic-interaction.js",import.meta.url),"utf8");
 assert.match(js,/r.pointer=e.pointerId;r.touch=e.pointerType==="touch"/);
 assert.match(js,/\["pointerup","pointercancel","lostpointercapture"\]/);
 assert.match(js,/delete node.dataset.studioClockTouchPressed;cancel\(r\)/);
});

test("Studio-only navigation and directional perimeter histories preserve independent three-second release",async()=>{
 const dir=mkdtempSync(join(tmpdir(),"studio-rim-"));
 try{
  packageStudio(dir);
  const html=readFileSync(join(dir,"landing-page.html"),"utf8");
  for(const label of ["Home","About","Work","Contact"])assert.equal((html.match(new RegExp('class="studio-custom-text">'+label+'</span>',"g"))||[]).length,2);
  assert.doesNotMatch(html,/data-home-cta-glass>About/);
  for(const utility of ["downloads","settings"])assert.match(html,new RegExp('data-studio-utility="'+utility+'"'));
  const m=await import(new URL("file://"+join(dir,"assets/public-home-glow-surface.js")));
  assert.equal(m.PERIMETER_FADE_MS,3000);assert.equal(m.PERIMETER_RISE_MS,90);
  const state={vertices:new Float32Array([.15/1.3,.5,(1+.15)/1.3,.5]),rimPeak:new Float32Array([1,1,1,1,1,1])};
  const left={sourceX:0,sourceY:.5,core:1},right={sourceX:1,sourceY:.5,core:1};
  m.updateDirectionalRim(state,1,left,100,100);
  const [a,b]=state.rimHistory;assert.ok(a>b*2);
  m.updateDirectionalRim(state,1,right,110,10);assert.ok(state.rimHistory[0]>=a-1e-6,"Direction changes do not erase the previous exposure");
  m.updateDirectionalRim(state,1,right,210,100);assert.ok(state.rimHistory[1]>b);
  const initial=state.rimHistory.slice();
  m.updateDirectionalRim(state,0,right,220,10);
  m.updateDirectionalRim(state,0,right,1720,1500);
  assert.ok(state.rimHistory[1]>=initial[1]*.4999&&state.rimHistory[1]<=initial[1]*.5001);
  m.updateDirectionalRim(state,0,right,3220,1500);
  assert.equal(Math.max(...state.rimHistory),0);
 }finally{rmSync(dir,{recursive:true,force:true})}
});

test("Studio landing enlarges glyphs, core, and matches its neighboring lattice",async()=>{
 const dir=mkdtempSync(join(tmpdir(),"studio-geometry-"));
 try{
  packageStudio(dir);
  const css=readFileSync(join(dir,"assets/studio-preview.css"),"utf8");
  assert.match(css,/--studio-sign-width:calc\(\(var\(--public-home-cta-width\) - var\(--studio-utility-gap\)\) \* \.4\)/);
  assert.match(css,/width:52%;height:52%/);
  assert.match(css,/width:calc\(70% \+ 1\.4px\);height:calc\(70% \+ 1\.4px\)/);
  const html=readFileSync(join(dir,"landing-page.html"),"utf8");
  assert.match(html,/data-studio-utility="downloads"[^>]*><svg[^>]*stroke-width="2"[^>]*><path d="M21 15v4/);
  assert.match(html,/data-studio-utility="settings"[^>]*><svg[^>]*stroke-width="2"[^>]*><path d="M12.22 2/);
  const glow=await import(new URL("file://"+join(dir,"assets/public-home-icon-glow.js")));
  const tile={left:0,top:0,width:950/11,height:950/11};
  const reach=glow.glowInteractionRect(tile),core=glow.glowCoreRect(tile);
  assert.ok(Math.abs(core.width/tile.width-.8)<1e-12);
  assert.ok(Math.abs(reach.right-tile.width-13-tile.width*.25)<1e-12);
  assert.ok(glow.iconGlowAt(tile.width+13+tile.width*.24,tile.height/2,tile,null,17)>0);
  assert.equal(glow.iconGlowAt(tile.width+13+tile.width*.26,tile.height/2,tile,null,17),0);
  const surface=readFileSync(join(dir,"assets/public-home-glow-surface.js"),"utf8");
  assert.match(surface,/ICON=\.70,R=ICON\/24/);
  assert.match(readFileSync(join(dir,"assets/home-dashboard/dashboard-public-icon-fade.js"),"utf8"),/next\[1\]\+=\.60\*\(950\/11\)\*t\*t\*\(3-2\*t\)/);
 }finally{rmSync(dir,{recursive:true,force:true});}
});

test("Studio project squares and icons preserve track geometry during pointer interactions",()=>{
 const dir=mkdtempSync(join(tmpdir(),"studio-fixed-square-"));
 try{
  packageStudio(dir);
  const pointer=readFileSync(join(dir,"assets/public-home-icon-glow.js"),"utf8");
  const renderer=readFileSync(join(dir,"assets/home-dashboard/dashboard-gpu-renderer.js"),"utf8");
  assert.doesNotMatch(pointer,/studioIconScale|studioTileScale|studioIconPress/);
  assert.doesNotMatch(renderer,/studioTileBase|studioTileScale|studioIconScale/);
  assert.match(pointer,/next\.core=entry===best&&core\?1:0/);
  assert.match(pointer,/updateSurfaceLight\(entry\.surface,state\.power,target,state\.focus,now\)/);
 }finally{rmSync(dir,{recursive:true,force:true});}
});

test("Icon optical dissipation reverses the same spatial white/chromatic response at retained power",async()=>{
  const {buildOpticalMesh,renderSurfaceLight,sampleOpticalPresentation}=await import("../sites/_apex/assets/public-home-glow-surface.js");
  const mesh=buildOpticalMesh([[.3,.5,.7,.5]],.17,[[.5,.7,.9],[.9,.4,.7]],[50,50,90,80,70,40,75,70,50,60]);
  const make=()=>({...mesh,values:new Float32Array(mesh.peak.length),uniformStrength:0,perimeterStrength:0,ready:true,maximum:0,time:0,size:43});
  const neutral={sourceX:.5,sourceY:.5,proximity:1};
  const rise=make(),fall=make(),samples=new Map();
  for(const p of [.1,.25,.5,.75,.82,.88,.94,1]){
    renderSurfaceLight(rise,p,p,neutral,1000+p*1000);
    samples.set(p,sampleOpticalPresentation(rise,43,true).values);
  }
  renderSurfaceLight(fall,1,1,neutral,1000);
  for(const p of [.94,.88,.82,.75,.5,.25,.1]){
    renderSurfaceLight(fall,p,0,null,1000+(1-p)*3000);
    const actual=sampleOpticalPresentation(fall,43,true).values;
    const expected=samples.get(p);
    assert.ok(actual.every((v,i)=>Math.abs(v-expected[i])<1e-6),"same optical field at power "+p);
    assert.ok(fall.maximum>0);
  }
  renderSurfaceLight(fall,.5,.2,{sourceX:.12,sourceY:.5,proximity:.5},4200);
  const left=fall.values.slice();
  renderSurfaceLight(fall,.5,.2,{sourceX:.88,sourceY:.5,proximity:.5},4210);
  assert.ok(fall.values.some((v,i)=>Math.abs(v-left[i])>.01),"retained light responds to live focus");
  renderSurfaceLight(fall,0,0,null,5000);
  assert.equal(fall.maximum,0);
});

 test("Template search uses the catalog morph and matches the mounted section content",async()=>{
  const source=readFileSync(new URL("../studio/previews/project-template-search.js",import.meta.url),"utf8");
  assert.match(source,/createProjectSearchControl/);
  const {templateSearchMatches}=await import("data:text/javascript,"+encodeURIComponent(source.replace('import {createProjectSearchControl} from "./public-projects-controls.js";','')));
  const entries=[{label:"Overview",text:"About the project"},{label:"Performance",text:"Fast rendering"}];
  assert.deepEqual(templateSearchMatches(entries,"fast render"),[entries[1]]);
  assert.deepEqual(templateSearchMatches(entries,"not found"),[]);
 });
