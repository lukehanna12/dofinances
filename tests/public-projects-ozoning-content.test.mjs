import test from "node:test";
import {ozReachable,ozSlices,ozCaptionLines,ozHighlight} from "../sites/_apex/assets/public-projects-ozoning-content.js";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {PROJECT_DESCRIPTIONS} from "../sites/_apex/assets/public-projects-catalog.js";
const read=p=>readFileSync(new URL("../sites/_apex/assets/"+p,import.meta.url),"utf8");
test("Ozoning editorial is isolated, source-grounded and retains Overview",()=>{
 const source=read("public-projects-ozoning-content.js"),nav=read("public-project-detail-nav.js");
 assert.match(nav,/if\(index===0\)section.append\(description\);\s*if\(root.dataset.projectDetail==="ozoning-board"\)/);
 assert.match(source,/layout.append\(original\)/);
 assert.match(PROJECT_DESCRIPTIONS["ozoning-board"],/^Ozoning Board is a lightweight MCP/);
 for(const value of ["oz_capabilities","oz_build","oz_vite_project","220k","Latest qualification | v1.4.0","no live compiler trace".replace("no live","not a live")])assert.ok(source.includes(value),value);
 assert.doesNotMatch(source,/new Function\(|\beval\(|fetch\(/);
 assert.match(read("public-projects.css"),/\.public-project-detail\[data-project-detail="ozoning-board"\]/);
});

test("Ozoning editorial reflects current hosted claims and measured evidence",()=>{
 const s=read("public-projects-ozoning-content.js");
 for(const value of ["cf531b1","60918d97","33-43%","84 comparisons","8 ms","1-2 ms","agent-card-0.2","agent-card-1.0","SendMessage","ozBuildVite","Virtual Vite build arguments"])assert.ok(s.includes(value),value);
 assert.doesNotMatch(s,/v1\.0 baseline|qualification remains open|still requires full browser regression/);
 assert.match(read("public-projects.css"),/\.oz-benchmark-bars/);
});

test("Ozoning chart treatment retains exact data and removes decorative cutaway",()=>{
 const s=read("public-projects-ozoning-content.js"),css=read("public-projects.css");
 assert.doesNotMatch(s,/const layers=|class="oz-layers"/);
 assert.match(s,/What actually lives inside the HTML\?/);
 assert.match(s,/oz-benchmark-ring/);assert.match(s,/\(r.before-r.after\)\/r.before\*100/);
 for(const value of ["--oz-before:#592a91","--oz-after:#294bb3","height:24px","color:#c29873","background:#2b244c"])assert.ok(css.includes(value),value);
});

test("Reachability recomputes the export for every optional-edge combination",()=>{
 for(let mask=0;mask<8;mask++){
  const enabled=[0,1,2].map(i=>Boolean(mask&(1<<i)));
  const actual=new Set(ozReachable(enabled));
  assert.deepEqual(actual,new Set(["main","app",...["style","data","unused"].filter((_,i)=>enabled[i])]));
 }
});

test("Transport slices reconstruct the exact text without splitting surrogate pairs",()=>{
 const html="<main>🪐 test 🌍</main>";
 for(let size=1;size<=html.length+2;size++){
  const slices=ozSlices(html,size);
  assert.equal(slices.map(p=>p.text).join(""),html);
  assert.equal(slices[0].start,0);assert.equal(slices.at(-1).end,html.length);
  for(let i=0;i<slices.length;i++){
   assert.equal(slices[i].text,html.slice(slices[i].start,slices[i].end));
   assert.doesNotMatch(slices[i].text,/^[\uDC00-\uDFFF]|[\uD800-\uDBFF]$/u);
   if(i)assert.equal(slices[i-1].end,slices[i].start);
  }
 }
});

test("Paired captions find a fixed, feasible line count without losing words",()=>{
 const measure=t=>t.length;
 for(const text of ["React modules and CSS in one document","Source and pinned dependencies in one project"]){
  const lines=ozCaptionLines(text,18,measure,3);
  assert.ok(lines);assert.equal(lines.length,3);
  assert.equal(lines.map(l=>l.text).join(" "),text);
  assert.ok(lines.every(l=>l.natural<=18));
 }
 assert.equal(ozCaptionLines("oversizedword",4,measure,1),null);
});

test("Syntax coloration preserves exact source and escapes markup",()=>{
 const decode=html=>html.replace(/<\/?span[^>]*>/g,"").replace(/&quot;/g,'"').replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&amp;/g,"&");
 const cases=[
 ["javascript","const a = { key: 'x<&', value: 2 }; // comment\nreturn <App />;"],
 ["json",'{"key": true, "n": 42}'],
 ["html",'<script type="module">…</script><!-- comment -->'],
 ["shell",'secret=$(openssl rand -hex 32)\n# comment\nprintf "%s" "$secret"'],
 ["css",'body { color: #aabbcc; padding: 2px; }']
 ];
 for(const [language,source] of cases){
  const html=ozHighlight(source,language);
  assert.equal(decode(html),source);assert.match(html,/oz-token-/);
  assert.doesNotMatch(html,/<script\b/);
 }
 assert.match(ozHighlight("const x = 42;","javascript"),/oz-token-keyword/);
 assert.match(ozHighlight('{"key": true}',"json"),/oz-token-property/);
 assert.match(ozHighlight('<div id="root">',"html"),/oz-token-tag/);
});
test("Build ledger replaces the topology and retains the simplified result",()=>{
 const source=read("public-projects-ozoning-content.js"),css=read("public-projects.css");
 assert.doesNotMatch(source,/Dependency traversal|oz-topology|oz-graph-topology/);
 assert.match(source,/oz-build-ledger/);
 assert.doesNotMatch(source,/data-oz-node-detail|React runtime supplied separately/);
 assert.match(css,/\.oz-ledger-row/);
});

test("Ozoning 1.4 release distinguishes implemented features, measured results and authorization",()=>{
 const s=read("public-projects-ozoning-content.js"),css=read("public-projects.css");
 for(const value of ["1.4.0","42/42","445,372","959","99.8%","SHA-512","React Fast Refresh","OZ_NETWORK_ALLOWLIST","Google authorization","cf531b1"])assert.ok(s.includes(value),value);
 assert.doesNotMatch(s,/Deliberately not supported:.*arbitrary npm packages|Implementation note \(v1\.1\.0\)/);
 assert.match(css,/\.oz-editorial \.oz-bubble\{[^}]*border-radius:12px/);
});

test("Requested editorial removals, rounded notices and examples link",()=>{
 const s=read("public-projects-ozoning-content.js");
 for(const value of ["Development environment | 1.4.0","Compatibility, not emulation","React runtime supplied separately","All five submitted files still count","Sucrase strips TypeScript","Character counts for one production-generated","Earlier qualification | v1.1","Structural output illustrations","The MCP adapter implements application-level"])assert.ok(!s.includes(value),value);
 assert.ok(s.includes('Verify the actual Google endpoint before relying on it.</p></div></li></ol><aside class="oz-bubble oz-info"'));
 assert.match(s,/See more examples on <a href="https:\/\/github\.com\/lukehanna12\/ozoning-board\/tree\/main\/examples"[^>]*>GitHub<\/a>/);
 assert.ok(s.indexOf('class="oz-bubble oz-notice"')>s.indexOf('const examples='));
});
