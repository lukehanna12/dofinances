/* Ozoning Board editorial, source review: 60918d97b9a9840c88a6eff457012ed29c17deb1 (qualified implementation 467196c6).
 * Only trusted, authored markup is inserted. No private service endpoint,
 * credentials, external scripts, source evaluation, or remote requests. */
const esc=s=>String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
// Small, source-preserving lexical highlighter for the authored examples.
const jsWords=new Set("import from export default const let var function return if else for while new throw try catch async await typeof class extends this null undefined true false".split(" "));
const token=(kind,text)=>'<span class="oz-token-'+kind+'">'+esc(text)+'</span>';
export function ozHighlight(source,language="text"){
 source=String(source);
 if(language==="text")return esc(source);
 const markup=language==="html",css=language==="css",shell=language==="shell",json=language==="json";
 const lex=markup? /<!--[\s\S]*?(?:-->|$)|<![^>]*>|<\/?[A-Za-z][^>]*>|[^<]+|</g :
 shell? /#[^\n]*|'[^']*'|"(?:\\.|[^"\\])*"|\$\{[^}]*\}|\$[A-Za-z_]\w*|[A-Za-z_][\w-]*|\d+|[=|;()$]+|[\s\S]/g :
 css? /\/\*[\s\S]*?(?:\*\/|$)|#[\da-fA-F]{3,8}\b|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|-?\d+(?:\.\d+)?(?:[a-z%]+)?|[-a-zA-Z_][\w-]*|[{}:;,]|[\s\S]/g :
 /\/\*[\s\S]*?(?:\*\/|$)|\/\/[^\n]*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\x60(?:\\.|[^\x60\\])*\x60|\b\d+(?:\.\d+)?\b|[A-Za-z_$][\w$]*|=>|===|!==|==|!=|&&|\|\||[{}[\](),.;:=+*/<>!?-]|[\s\S]/g;
 let out="",inTag=false,tagName=false;
 for(const m of source.matchAll(lex)){
  const t=m[0],tail=source.slice(m.index+t.length);let k="";
  if(markup){
   if(t.startsWith("<!--")){out+=token("comment",t);continue;}
   if(/^<\/?[A-Za-z]|^<!/.test(t)){
    const parts=t.match(/<\/?!?[A-Za-z][\w:-]*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|[\w:-]+|[=/>]+|[\s\S]/g)||[];
    out+=parts.map((v,i)=>i===0?token("tag",v):/^["']/.test(v)?token("string",v):/^[\w:-]+$/.test(v)?token("property",v):/^[=/>]+$/.test(v)?token("punctuation",v):esc(v)).join("");continue;
   }
  }else if(shell){
   if(t.startsWith("#"))k="comment";
   else if(/^["']/.test(t))k="string";
   else if(/^\$[{\w]/.test(t)||/^\w+$/.test(t)&&tail.startsWith("="))k="property";
   else if(/^(npm|openssl|printf|shasum|unset)$/.test(t))k="function";
   else if(/^\d+$/.test(t))k="number";
   else if(/^[=|;()$]+$/.test(t))k="punctuation";
  }else if(css){
   if(t.startsWith("/*"))k="comment";
   else if(/^["']/.test(t))k="string";
   else if(/^#|^-?\d/.test(t))k="number";
   else if(/^[\w-]+$/.test(t))k=/^\s*:/.test(tail)?"property":"tag";
   else if(/^[{}:;,]$/.test(t))k="punctuation";
  }else{
   if(t.startsWith("//")||t.startsWith("/*"))k="comment";
   else if(/^["'\x60]/.test(t))k=/^\s*:/.test(tail)?"property":"string";
   else if(/^\d/.test(t)||/^(true|false|null|undefined)$/.test(t))k="number";
   else if(!json&&t==="<"&&/^\/?[A-Za-z]/.test(tail)){inTag=true;tagName=true;k="punctuation";}
   else if(inTag&&t===">"){inTag=false;tagName=false;k="punctuation";}
   else if(/^[A-Za-z_$]/.test(t)){
    if(inTag&&tagName){k="tag";tagName=false;}
    else if(jsWords.has(t))k="keyword";
    else if(/^\s*[:=]/.test(tail)&&!tail.trimStart().startsWith("=>"))k="property";
    else if(/^\s*\(/.test(tail))k="function";
    else if(/^[A-Z]/.test(t))k="type";
   }else if(/^[^\w\s]+$/.test(t))k="punctuation";
  }
  out+=k?token(k,t):esc(t);
 }
 return out;
}
const sourceLanguage=name=>name.endsWith(".json")?"json":name.endsWith(".css")?"css":"javascript";
const code=(title,source,language="text")=>'<div class="oz-code"><div class="oz-code-head"><span>'+esc(title)+'</span><button type="button" data-oz-copy aria-label="Copy '+esc(title)+'"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><g class="oz-copy-glyph"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></g><path class="oz-check-glyph" d="m5 12 4 4L19 6"/></svg></button></div><pre tabindex="0" aria-label="'+esc(title)+'"><code data-language="'+language+'">'+ozHighlight(source,language)+'</code></pre></div>';
const figure=(markup,caption,cls="")=>'<figure class="oz-figure '+cls+'">'+markup+'<figcaption>'+caption+'</figcaption></figure>';
const overviewGraphic=figure('<svg viewBox="0 0 320 275" role="img" aria-label="A React application passes through an in-memory compiler in Google Apps Script and leaves as an HTML file; source is not stored"><defs><linearGradient id="oz-cloud" x2="0" y2="1"><stop stop-color="#332846"/><stop offset="1" stop-color="#171022"/></linearGradient></defs><path d="M14 185Q4 163 27 150Q25 120 58 120Q73 91 107 105Q130 77 159 104Q195 79 224 110Q260 99 277 124Q309 122 308 153Q332 178 305 196H34Q18 196 14 185Z" fill="url(#oz-cloud)" stroke="#8c7b9c" stroke-opacity=".55"/><g fill="none" stroke="#c6a98f" stroke-dasharray="4 5" stroke-width="1.2"><path d="M51 70 111 130M113 62 145 122M169 78 173 122M221 125Q232 110 240 97"/></g><g font-family="ui-monospace,monospace" font-size="10" text-anchor="middle"><g transform="translate(31 12) rotate(-8 22 28)"><path d="M0 0h28l14 14v45H0Z" fill="#292139" stroke="#b2a3d0"/><path d="M28 0v14h14" fill="none" stroke="#b2a3d0"/><text x="21" y="36" fill="#e2d6f2">TSX</text><path d="M8 44h26M8 49h19" stroke="#b2a3d0"/></g><g transform="translate(92 7) rotate(5 22 28)"><path d="M0 0h28l14 14v45H0Z" fill="#382a2d" stroke="#c6a98f"/><path d="M28 0v14h14" fill="none" stroke="#c6a98f"/><text x="21" y="36" fill="#f0dac7">CSS</text><path d="M8 44h26M8 49h19" stroke="#c6a98f"/></g><g transform="translate(151 23) rotate(11 22 28)"><path d="M0 0h28l14 14v45H0Z" fill="#233638" stroke="#94bdb4"/><path d="M28 0v14h14" fill="none" stroke="#94bdb4"/><text x="21" y="36" fill="#cae5dc">JSON</text></g></g><g stroke="#b4a2ca" stroke-linejoin="round"><path d="M89 140l72-32 72 32-72 33Z" fill="#4a3b5b"/><path d="M89 140v15l72 33v-15Z" fill="#2a2037"/><path d="M161 173l72-33v15l-72 33Z" fill="#1c182b"/><path d="M111 140l50-22 50 22-50 23Z" fill="#21192f"/><path d="M161 126l-30 14 30 15 30-15Z M131 140h60M161 126v29" fill="none"/></g><g fill="#d0b9e5"><circle cx="161" cy="126" r="3"/><circle cx="131" cy="140" r="3"/><circle cx="191" cy="140" r="3"/><circle cx="161" cy="155" r="3"/></g><g transform="translate(222 10)"><rect width="88" height="63" rx="5" fill="#273736" stroke="#9ec5b3"/><path d="M0 13h88" stroke="#9ec5b3"/><g fill="#9ec5b3"><circle cx="8" cy="7" r="2"/><circle cx="15" cy="7" r="2"/><circle cx="22" cy="7" r="2"/><rect x="9" y="21" width="70" height="8" rx="2"/><rect x="9" y="36" width="30" height="18" rx="2" opacity=".5"/><path d="M47 38h31v2H47zm0 6h25v2H47zm0 6h29v2H47z"/></g></g><g font-family="system-ui,sans-serif" text-anchor="middle"><text x="266" y="88" fill="#c6e2d3" font-size="10">HTML artifact</text><text x="160" y="208" fill="#e0cbb9" font-size="11">In-memory compilation</text><path d="M29 224h262" stroke="#c6a98f" stroke-opacity=".35" stroke-dasharray="3 5"/><text x="160" y="244" fill="#f1e7df" font-size="12" font-weight="600">Google Apps Script V8</text><text x="160" y="261" fill="#c6a98f" font-size="9" letter-spacing=".9">STATELESS BUILDS BY DEFAULT</text></g></svg>','The default build boundary: source goes in, a portable artifact comes out. Remembered source snapshots are a separate, opt-in operation.','oz-overview-graphic');
const artifactGraphic=figure('<div class="oz-artifact-fork"><div class="oz-origin"><span class="oz-folded-file" aria-hidden="true"></span><strong>Virtual project</strong><small>entry or Vite HTML + file map</small></div><div class="oz-fork-stem" aria-hidden="true"></div><div class="oz-artifacts"><div><div class="oz-mini-browser" aria-hidden="true"><span></span><span></span><span></span><i></i><b></b><em></em></div><h4>Executable HTML</h4><p>React runtime, modules and CSS in one HTML file. Open the artifact directly.</p></div><div><div class="oz-mini-folder" aria-hidden="true"><span>src/</span><span>package.json</span><span>index.html</span><span>vite.config.mjs</span></div><h4>Editable Vite project</h4><p>Reachable source with pinned dependencies in Vite format. Edit the project locally.</p></div></div></div>','One source graph, two genuinely different deliverables.');
const feature='<p class="oz-lead">A build tool should give you more than a screenshot. Here, the output is an application you can actually take with you.</p>'+artifactGraphic+
'<div class="oz-split-text"><div><h3>Author it yourself, or hand it to an agent.</h3><p>The browser studio has a virtual file editor, JSON import and export, a build button, an isolated preview and two download options. Editing a file invalidates the previous artifact so an old build cannot be mistaken for the current source.</p></div><div><h3>Same compiler, different doors.</h3><p>Native Apps Script calls, MCP tool calls and A2A structured messages all reach the same builder. An agent can discover capabilities, submit a project, and receive a result without needing a persistent workspace. Synchronous structured A2A messages are supported across versions 0.2.5, 0.3.0 and 1.0. For longer projects, a deployment owner can enable remembered source snapshots, with owner, editor and viewer roles and revision checks that prevent silent overwrites.</p></div></div>'+
'<h3>Start with a conventional Vite project.</h3><p>Submit a virtual <code>index.html</code> with a root element and one local module entry, its source files, optional pinned React/Vite dependencies in <code>package.json</code>, and public environment values. The hosted compiler resolves the entry and builds the application directly in memory. Actual Vite 8.4.0 and the hosted virtual build rendered matching text and computed CSS on the qualification fixture.</p><h3>What can go into a project?</h3><dl class="oz-definition"><div><dt>Modules</dt><dd>JS, JSX, TS, TSX and MJS; relative imports, extension lookup and index resolution.</dd></div><div><dt>Assets</dt><dd>CSS, JSON, SVG and text, with <code>?raw</code> and <code>?url</code> asset imports.</dd></div><div><dt>Runtime</dt><dd>Five fixed React module names, including <code>react-dom/client</code> and the JSX runtimes. Explicitly public <code>VITE_</code> strings are supported.</dd></div></dl>'+
'<p class="oz-aside oz-limitations"><strong>Deliberately not supported:</strong> arbitrary npm packages, Node APIs, Vite plugins and configuration execution, HMR, unrestricted React SSR, binary assets or CSS URL rewriting. Export to local Vite when you need that wider ecosystem.</p>';
const graphNodes=[
 {id:"main",name:"main.tsx",kind:"Entry",imports:["app","style","react"],detail:"The entry starts the traversal. Its import of App resolves to App.tsx; the CSS side-effect import becomes a module that inserts a style element. React imports resolve against the bundled runtime."},
 {id:"app",name:"App.tsx",kind:"Component",imports:["data","react"],detail:"Sucrase transforms TypeScript and JSX, then Acorn inspects the resulting literal require calls. App depends on data.json and React’s JSX runtime."},
 {id:"style",name:"style.css",kind:"Stylesheet",imports:[],detail:"The CSS loader serializes the text into a browser-side style insertion. This is not a CSS module or a general-purpose CSS bundler."},
 {id:"data",name:"data.json",kind:"Data",imports:[],detail:"JSON is validated during compilation. The emitted module parses its encoded text in the browser."},
 {id:"unused",name:"unused.txt",kind:"Not imported",imports:[],detail:"The submitted path and text still count toward input limits. Because the file is disconnected from the entry, it is not compiled or included in the reachable Vite export."},
 {id:"react",name:"React",kind:"Bundled runtime",imports:[],detail:"The fixed React module names are resolved from the embedded production runtime, rather than fetched from npm during a hosted build."}
];
const graphOptions=[{from:"main",to:"style",label:"main.tsx imports style.css"},{from:"app",to:"data",label:"App.tsx imports data.json"},{from:"main",to:"unused",label:"main.tsx imports unused.txt"}];
// Show the actual reachability result as a compact source listing and module
// ledger. No decorative node diagram; the editable statements are the controls.
const importLine=(index,statement)=>'<button type="button" class="oz-import-line" data-oz-edge="'+index+'" aria-pressed="'+(index<2)+'" aria-label="'+esc(graphOptions[index].label)+'"><span class="oz-import-mark" aria-hidden="true"></span><code>'+ozHighlight(statement,"javascript")+'</code></button>';
const graph=figure('<div class="oz-build-ledger" data-oz-graph><div class="oz-ledger-columns"><div class="oz-ledger-source"><div class="oz-ledger-heading">Source imports</div><div class="oz-ledger-file"><code>main.tsx</code></div><div class="oz-import-fixed"><span aria-hidden="true"></span><code>'+ozHighlight("import App from './App';","javascript")+'</code></div>'+importLine(0,"import './style.css';")+importLine(2,"import './unused.txt?raw';")+'<div class="oz-ledger-file"><code>App.tsx</code></div>'+importLine(1,"import data from './data.json';")+'<p class="oz-ledger-note">Select an optional import to include or omit it.</p></div><div class="oz-ledger-result"><div class="oz-ledger-heading">Reachable modules <span data-oz-reachable aria-live="polite">4 / 5</span></div><div class="oz-ledger-table"><div class="oz-ledger-table-head"><span>File</span><span>Result</span></div><div data-oz-output></div></div><p class="oz-ledger-note">React runtime supplied separately.</p></div></div><p class="oz-ledger-summary" data-oz-node-detail aria-live="polite"></p></div>','An illustrative file map and its reachable module set. The controls recompute reachability locally; this is not a live compiler trace.');
export function ozReachable(enabled=[true,true,false]){
 const edges=new Map(graphNodes.map(n=>[n.id,n.imports.filter(to=>!graphOptions.some(o=>o.from===n.id&&o.to===to))]));
 graphOptions.forEach((o,i)=>{if(enabled[i])edges.get(o.from).push(o.to);});
 const visited=new Set(),visit=id=>{if(visited.has(id))return;visited.add(id);for(const to of edges.get(id)||[])visit(to);};
 visit("main");return [...visited].filter(id=>id!=="react");
}
const how='<p class="oz-lead">The server validates, transforms and packages the application without executing arbitrary submitted JavaScript. With SSR enabled, it also interprets a bounded JSX component tree to produce initial HTML; the browser runs the original client bundle.</p><h3>Start with a graph, not a directory.</h3><p>A request is a map of relative paths to strings, plus an entry file or a supported conventional Vite HTML entry shell. In Vite mode, the entry is resolved from that shell and dependency declarations are validated before the same graph traversal. Every submitted path is validated, but compilation visits only modules reachable from the entry. Local imports resolve against the virtual map, never a remote package registry or the host filesystem.</p>'+graph+
'<p>Sucrase strips TypeScript syntax, transforms JSX and converts module imports. Acorn then parses the transformed code, replaces supported <code>import.meta.env</code> expressions and collects literal <code>require</code> edges. Dynamic imports and require expressions that cannot be resolved are rejected. The module cache is populated before executing each module, allowing cycles in the graph.</p>'+
'<h3>Initial HTML, before the application runs.</h3><p>Choose a reachable component and supply JSON props. The optional server renderer interprets a bounded set of JSX expressions, function components, data imports, state initializers and array operations. A trusted, self-contained WebAssembly kernel accelerates escape-dense strings; ordinary text and unsupported native environments use an equivalent JavaScript path. The SSR path normalizes the project once and hashes only the final artifact, avoiding an unnecessary hash of the intermediate HTML. The original client bundle is still included and replaces the pre-rendered root on execution.</p><h3>What actually lives inside the HTML?</h3><p>The document contains its initial root markup, security policy, embedded production React runtime, compiled modules and styles. The builder sorts module definitions and encodes the resulting script before inserting it into the document. The exact UTF-8 HTML is hashed with SHA-256. In the studio, an iframe with <code>sandbox="allow-scripts"</code> (without same-origin privileges) and a restrictive content security policy separates the generated app from the editor.</p><p class="oz-aside">The preview is not a complete containment mechanism for hostile JavaScript. It does not prevent every navigation, resource-exhaustion or browser-level attack. Inspect source before running generated HTML or installing an exported project.</p>';
const shellKey="secret=$(openssl rand -hex 32)\nprintf '%s' \"$secret\" | shasum -a 256\n# Save the named key securely; do not log it.\nunset secret";
const nativeExample="ozCapabilities(privateKey)\nozBuild(privateKey, project)\nozRender(privateKey, project, { path: 'src/App.jsx' })\nozBuildVite(privateKey, viteProject)\nozViteProject(privateKey, project)";
const getting='<p class="oz-lead">You host the builder yourself. A Google account authorized to create Apps Script projects is the only hosting prerequisite; platform policies and execution quotas still apply.</p><ol class="oz-steps"><li><div><h3>Set up an Apps Script project.</h3><p>Create a standalone project at <a href="https://script.google.com/home/start" target="_blank" rel="noopener noreferrer">script.google.com</a>. Copy the supplied <code>src/</code> files (including the generated compiler and React runtime) into the editor under their original names. Enable manifest editing and replace <code>appsscript.json</code> with the supplied manifest.</p></div></li><li><div><h3>Give each client its own credential.</h3><p>Generate a random 256-bit secret in a private terminal. Store its SHA-256 digest as a Script Property named <code>OZ_CLIENT_studio</code>; the full key for that client is <code>studio.SECRET</code>. Record the secret securely before clearing the shell variable.</p>'+code("Private terminal",shellKey,"shell")+'<p>Separate labels allow you to revoke one client without disturbing the others. Never put keys in a source file, shareable URL or an application artifact.</p></div></li><li><div><h3>Deploy and verify.</h3><p>Run the supplied qualification functions from an editor-visible wrapper, inspect both the build and SSR results, then create a Web app deployment with the narrowest access setting compatible with your clients. Open the private <code>/exec</code> URL, enter the studio key and build the starter. Verify the actual Google endpoint before relying on it.</p></div></li></ol>'+
'<h3>Pick an interface</h3><dl class="oz-definition oz-interfaces"><div><dt>Studio</dt><dd>Root <code>/exec</code> web app. Edit, compile and export in the browser.</dd></div><div><dt>MCP</dt><dd>JSON-RPC POST to <code>/exec/mcp</code> if accepted by Google, otherwise <code>/exec</code>. Discover <code>oz_capabilities</code>, <code>oz_build</code> and <code>oz_vite_project</code>.</dd></div><div><dt>A2A</dt><dd>Agent cards at <code>/exec?mode=agent-card-0.2</code>, <code>agent-card</code> (0.3) and <code>agent-card-1.0</code>. Send a structured <code>message/send</code> request for 0.2/0.3 or <code>SendMessage</code> for 1.0 to the root route.</dd></div><div><dt>Native</dt><dd>Authenticated Apps Script functions share the compiler and export implementation.</dd></div></dl>'+code("Native Apps Script API",nativeExample,"javascript")+
'<p class="oz-aside">Google controls redirects, authorization, HTTP status codes and path routing. Use the root compatibility route if the native paths are unavailable. The MCP adapter implements application-level JSON-RPC compatibility, not universal Streamable HTTP/OAuth conformance. A2A supports synchronous structured build messages, not persistent tasks or streaming.</p>';
const rebuild=figure('<div class="oz-rebuild"><div class="oz-rebuild-requests">'+[0,1,2].map((i)=>'<div><div class="oz-chunk-paper" aria-hidden="true">'+[0,1,2].map(j=>'<i class="'+(i===j?"is-picked":"")+'" style="--chunk:'+["#bb91f4","#e0ab79","#7ed8c0"][j]+'"></i>').join("")+'</div><span>Request '+(i+1)+'</span></div>').join("")+'</div><svg class="oz-rebuild-lines" viewBox="0 0 300 54" preserveAspectRatio="none" aria-hidden="true"><g fill="none" stroke-width="1.5"><path d="M50 0v12l100 42" stroke="#a18bc9"/><path d="M150 0v54" stroke="#c6a98f"/><path d="M250 0v12L150 54" stroke="#78aeab"/><g class="oz-flow-pulses"><path d="M50 0v12l100 42" stroke="#e6ccff" pathLength="100"/><path d="M150 0v54" stroke="#ffe3ad" pathLength="100"/><path d="M250 0v12L150 54" stroke="#b5fff0" pathLength="100"/></g></g></svg><div class="oz-rebuilt" aria-hidden="true"><i></i><i></i><i></i></div><strong>Reconstructed HTML</strong><small>Same SHA-256 for all requests</small></div>','Each request independently rebuilds from the same project, then returns only its requested slice. The diagram shows three illustrative slices, not a measured transfer.');
const ssrTimings=Object.freeze([{name:"Small component",before:12,after:8,p90Before:18,p90After:12},{name:"Dense escaping",before:13,after:8,p90Before:14,p90After:10},{name:"100-item list",before:13,after:8,p90Before:15,p90After:9},{name:"Dense + list",before:14,after:8,p90Before:16,p90After:9}]);
const ssrBenchmark=figure('<div class="oz-benchmark"><div class="oz-benchmark-legend"><span><i></i>Previous</span><span><i></i>Optimized</span></div><div class="oz-benchmark-scale" aria-hidden="true"><span>0</span><span>7</span><span>14 ms</span></div>'+ssrTimings.map(r=>{const saved=(r.before-r.after)/r.before*100,percent=saved.toFixed(1);return '<div class="oz-benchmark-row"><div class="oz-benchmark-label"><strong>'+r.name+'</strong><small>90th percentile: '+r.p90Before+' to '+r.p90After+' ms</small></div><div class="oz-benchmark-comparison"><div class="oz-benchmark-bars"><div><span class="oz-benchmark-track"><i style="--oz-bar:'+r.before/14*100+'%"></i></span><span aria-label="Previous '+r.before+' milliseconds">'+r.before+' ms</span></div><div><span class="oz-benchmark-track"><i style="--oz-bar:'+r.after/14*100+'%"></i></span><span aria-label="Optimized '+r.after+' milliseconds">'+r.after+' ms</span></div></div><div class="oz-benchmark-reduction"><svg class="oz-benchmark-ring" viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="19" fill="none" stroke="#30253f" stroke-width="7"/><circle cx="24" cy="24" r="19" fill="none" stroke="#91afff" stroke-width="8.5" pathLength="100" stroke-dasharray="'+saved+' 100" transform="rotate(-90 24 24)"/><circle cx="24" cy="24" r="19" fill="none" stroke="#294bb3" stroke-width="6.5" pathLength="100" stroke-dasharray="'+saved+' 100" transform="rotate(-90 24 24)"/></svg><div><strong>'+percent+'%</strong><small>less time</small></div></div></div></div>';}).join("")+'</div>','Median complete build and SSR execution in Google Apps Script V8. 21 paired warm runs per fixture, 84 comparisons total, all with byte-identical output. Rings show the percentage reduction relative to the previous median. The chart excludes network, browser, cold-start and concurrent-load timings.');
const performance='<p class="oz-lead">The main optimization is a design choice: keep the scope of the build small enough to run inside Apps Script, rather than trying to reproduce a general-purpose cloud machine.</p><div class="oz-metrics"><div><strong>64</strong><span>virtual files</span></div><div><strong>512</strong><span>import edges</span></div><div><strong>220k</strong><span>source code units</span></div></div><p class="oz-caption">Hard ceilings in version 1.1.0, not benchmarks. Individual file limit: 80,000 UTF-16 code units. Request limit: 400,000; output limit: 750,000. The request handler additionally checks the platform-reported content length.</p>'+
'<h3>Server rendering with less redundant work.</h3><div class="oz-metrics"><div><strong>8 ms</strong><span>median build + SSR</span></div><div><strong>33-43%</strong><span>median time reduction</span></div><div><strong>1-2 ms</strong><span>extra median SSR time</span></div></div><p>The updated renderer computes one final artifact digest rather than two, and reuses the normalized project. Native WASM is selected for dense escaping while ordinary text uses the JavaScript path. The two paths preserve identical output.</p>'+ssrBenchmark+'<h3>Stateless retrieval trades compute for storage.</h3><p>Clients can request the complete HTML, gzip-compressed bytes encoded in base64, a manifest without the document, or successive chunks. A chunk request compiles again, rather than looking up a cached artifact. This saves persistent storage but spends execution quota every time.</p>'+rebuild+
'<p>Offsets count UTF-16 code units, and slices do not split surrogate pairs. The SHA-256 always covers the original UTF-8 HTML. Matching digests allow the client to check that its chunks belong to the same build; they are not signatures.</p>'+
'<h3>What has actually been verified?</h3><div class="oz-evidence"><div class="oz-evidence-head"><span>Evidence record</span><span>December 5, 2026</span></div><dl><div><dt>Source and determinism</dt><dd><span class="oz-proof">Passed pinned CI</span> Original compiler parity, exact digests, validation, cycles, output reconstruction, bounded SSR and revisioned snapshots.</dd></div><div><dt>Browser and studio</dt><dd><span class="oz-proof">Passed pinned CI</span> Playwright 1.65.1 and Chrome for Testing 159.0.8154.6; compilation, React interaction, downloads, responsive layout and expanded studio regressions using a test Google bridge.</dd></div><div><dt>Vite and MCP SDK</dt><dd><span class="oz-proof">Passed pinned CI</span> Actual Vite 8.4.0 production build, rendered text and CSS parity with the virtual Vite fixture, and official MCP SDK 1.32.2 integration.</dd></div><div><dt>Hosted endpoint</dt><dd><span class="oz-proof">Passed live</span> Google-hosted v1.1 build, server-rendered HTML with native WASM, manifest, gzip and exact six-chunk reconstruction, plus Vite export. Conventional Vite input and native WASM SSR verified through the authenticated production connection.</dd></div><div><dt>A2A messaging</dt><dd><span class="oz-proof">Passed qualification</span> Legacy and modern synchronous build handlers return identical artifact digests. Versioned discovery covers 0.2.5, 0.3.0 and 1.0; pinned tests cover authentication and unsupported operations.</dd></div><div><dt>Collaborative storage</dt><dd><span class="oz-proof">Passed live</span> 13 Google property-store checks, including compressed readback, access controls, revisions, revocation, deletion and cleanup. Disabled by default.</dd></div></dl></div>'+
'<p class="oz-caption">The paired benchmark compares the previous and optimized Ozoning Board implementations, not other hosting providers. No general competitive throughput or memory claim is established. Google quotas and real client interoperability are independent deployment considerations.</p>';
const sampleFiles={
 "src/main.jsx":"import React from 'react';\nimport { createRoot } from 'react-dom/client';\nimport { Counter } from './Counter';\nimport './style.css';\n\nconst root = document.getElementById('root');\ncreateRoot(root).render(<Counter />);",
 "src/Counter.jsx":"import { useState } from 'react';\nimport data from './data.json';\n\nexport function Counter() {\n  const [count, setCount] = useState(data.start);\n  return (\n    <main>\n      <h1>{count}</h1>\n      <button onClick={() => setCount(n => n + 1)}>\n        Increment\n      </button>\n    </main>\n  );\n}",
 "src/data.json":'{ "start": 0 }',
 "src/style.css":"body {\n  background: #171120;\n  color: #f2e9df;\n  font: 16px system-ui;\n}\nmain { padding: 32px; text-align: center; }\nh1 { font-size: 48px; font-weight: 500; }\nbutton { border-radius: 8px; padding: 12px 18px; }"
};
const exampleProject=JSON.stringify({entry:"src/main.jsx",files:sampleFiles},null,2);
const mcpSample="const request = {\n  jsonrpc: '2.0', id: 1,\n  method: 'tools/call',\n  params: {\n    name: 'oz_build',\n    arguments: { ...project, output: 'manifest' }\n  }\n};";
const viteShell='<!doctype html>\\n<html lang="en">\\n  <head>\\n    <meta charset="utf-8">\\n    <title>Counter</title>\\n  </head>\\n  <body>\\n    <div id="root"></div>\\n    <script type="module" src="/src/main.jsx"></script>\\n  </body>\\n</html>'.replaceAll("\\n","\n");
const viteSample="const viteProject = {\n  vite: true,\n  files: {\n    ...project.files,\n    'index.html': indexHTML,\n    'package.json': JSON.stringify({\n      name: 'counter', private: true,\n      dependencies: {\n        react: '19.3.1', 'react-dom': '19.3.1'\n      },\n      devDependencies: { vite: '8.4.0' }\n    })\n  },\n  ssr: { path: 'src/Counter.jsx', exportName: 'Counter' },\n  output: 'manifest'\n};";
const a2aSample="const request = {\n  jsonrpc: '2.0', id: 1,\n  method: 'SendMessage',\n  params: { message: {\n    role: 'ROLE_USER', messageId: 'build-1',\n    parts: [{ data: {\n      action: 'build',\n      project: { ...project, output: 'manifest' }\n    } }]\n  } }\n};";
const artifactViews={
 html:{name:"Executable HTML",description:"A single browser document contains the runtime, compiled modules and injected CSS. This structural view deliberately omits the runtime bytes.",text:"<!doctype html>\\n<html>\\n  <head>… policy and metadata …</head>\\n  <body>\\n    <div id=\"root\"></div>\\n    <script>… embedded runtime …</script>\\n    <script>… compiled module table …</script>\\n  </body>\\n</html>"},
 vite:{name:"Vite export",description:"The same reachable source stays editable. The export contains the module files and the generated project configuration.",text:"counter/\\n  index.html\\n  package.json\\n  vite.config.mjs\\n  src/\\n    main.jsx\\n    Counter.jsx\\n    data.json\\n    style.css"},
 manifest:{name:"Manifest",description:"The manifest reports the artifact identity and size without returning its HTML. Actual values come from the hosted build.",text:"Build digest: SHA-256\\nModule list: reachable modules\\nCharacters: HTML length\\nHTML body: omitted"}
};
const transportDocument='<!doctype html>\n<html lang="en">\n<head><title>Example</title></head>\n<body><main id="root">Hello, 🌐</main></body>\n</html>';
export function ozSlices(text,size){
 if(!Number.isInteger(size)||size<1)throw new RangeError("Slice size must be a positive integer");
 const result=[];for(let start=0;start<text.length;){
  let end=Math.min(start+size,text.length);
  const high=text.charCodeAt(end-1),low=text.charCodeAt(end);
  if(end<text.length&&high>=0xD800&&high<=0xDBFF&&low>=0xDC00&&low<=0xDFFF)end--;
  if(end===start)end=Math.min(start+2,text.length);
  result.push({start,end,text:text.slice(start,end)});start=end;
 }return result;
}
const transport='<div class="oz-transport" data-oz-transport><div class="oz-transport-heading"><span class="oz-kicker">Transport lab | illustrative HTML</span><span data-oz-chunk-total></span></div><div class="oz-transport-control-pane"><div class="oz-transport-controls"><label for="oz-chunk-size">Requested slice size <span><output data-oz-size-value>32</output> code units</span></label><input id="oz-chunk-size" type="range" min="16" max="64" step="4" value="32" data-oz-size aria-label="Requested slice size in UTF-16 code units"></div><div class="oz-chunk-strip" data-oz-chunks role="group" aria-label="Select a returned slice"></div><small data-oz-reconstructed aria-live="polite"></small></div><div class="oz-transport-result"><div class="oz-transport-meta"><span data-oz-offset></span><span>Returned slice</span></div><pre><code data-oz-chunk-text></code></pre></div></div>';
const examples='<p class="oz-lead">Follow a small React application from its editable source to the three output representations. The same file map is used by every request below.</p><div class="oz-example" data-oz-example><div class="oz-example-editor"><div class="oz-example-heading"><span class="oz-kicker">Source files</span><button type="button" data-oz-project-copy>Copy project JSON</button></div><div class="oz-example-filebar" role="group" aria-label="Example files">'+Object.keys(sampleFiles).map((name,i)=>'<button type="button" data-oz-file="'+esc(name)+'" aria-pressed="'+(i===0)+'">'+esc(name.replace("src/",""))+'</button>').join("")+'</div><pre tabindex="0" aria-label="Selected example source"><code data-oz-example-code>'+ozHighlight(sampleFiles["src/main.jsx"],"javascript")+'</code></pre></div><div class="oz-example-preview"><span class="oz-kicker">Output representation</span><div class="oz-example-filebar" role="group" aria-label="Output representation">'+Object.entries(artifactViews).map(([key,v])=>'<button type="button" data-oz-artifact="'+key+'" aria-pressed="'+(key==="html")+'">'+v.name+'</button>').join("")+'</div><pre><code data-oz-artifact-code>'+ozHighlight(artifactViews.html.text.replaceAll("\\n","\n"),"html")+'</code></pre><p data-oz-artifact-detail aria-live="polite">'+artifactViews.html.description+'</p></div>'+transport+'</div><p class="oz-caption">Structural output illustrations, not a hosted compilation. Copy project JSON to use the complete source in a real request. The following JavaScript examples assume <code>project</code> is that parsed JSON object.</p>'+
'<h3>Ask for the manifest first.</h3><p>After authentication and protocol initialization, construct the MCP tool call and serialize <code>request</code> with <code>JSON.stringify</code>.</p>'+code("MCP tools/call request",mcpSample,"javascript")+
'<h3>Build a conventional Vite project in memory.</h3><p>Save the following HTML as the string <code>indexHTML</code>. Use the constructed arguments with <code>oz_build</code>; the optional SSR selection renders the counter before the client bundle runs.</p>'+code("index.html",viteShell,"html")+code("Virtual Vite build arguments",viteSample,"javascript")+'<h3>Send the same project to an A2A agent.</h3><p>This constructs the 1.0 synchronous message. Serialize the request before sending. For legacy 0.2/0.3 clients, use <code>message/send</code>, lowercase <code>user</code>, and explicit <code>kind</code> fields on the message and data part. Authenticate independently.</p>'+code("A2A 1.0 SendMessage",a2aSample,"javascript")+'<p>For a browser-ready application, omit <code>output</code> or set it to <code>html</code>. For further development, export the Vite project from the studio, inspect its files, then run:</p>'+code("Inside the exported Vite project","npm install\nnpm run dev\n# To produce a production bundle:\nnpm run build","shell")+'<p>That final command invokes real Vite locally, including its broader tooling. The hosted virtual compiler does not require a local installation for supported projects.</p>';
// Pick matching line counts for the paired artifact descriptions. The
// available width is the actual artwork width, not a viewport breakpoint.
// A line is only justified when the required added word spacing is subtle.
export function ozCaptionLines(text,width,measure,lineCount){
 const words=text.trim().split(/\s+/),memo=new Map();
 const solve=(start,left)=>{
   const key=start+":"+left;if(memo.has(key))return memo.get(key);
   if(!left)return start===words.length?{cost:0,lines:[]}:null;
   if(words.length-start<left)return null;
   let best=null;
   for(let end=start+1;end<=words.length-left+1;end++){
     const line=words.slice(start,end).join(" "),natural=measure(line);
     if(natural>width)break;
     const rest=solve(end,left-1);if(!rest)continue;
     const gap=(width-natural)/width;
     const cost=rest.cost+gap*gap+(end-start===1&&left>1?.15:0);
     if(!best||cost<best.cost)best={cost,lines:[{text:line,natural,spaces:end-start-1},...rest.lines]};
   }
   memo.set(key,best);return best;
 };
 return solve(0,lineCount)?.lines||null;
}
function balanceOzCaptions(body,signal){
 const pair=[...body.querySelectorAll(".oz-artifacts p")];
 if(pair.length!==2)return;
 const originals=pair.map(p=>p.textContent);
 let lastKey="",frame=0;
 const balance=()=>{
   frame=0;if(signal.aborted)return;
   const geometry=pair.map(p=>{const style=getComputedStyle(p);return{width:p.getBoundingClientRect().width-1,font:style.fontWeight+" "+style.fontSize+" "+style.fontFamily};});
   if(geometry.some(g=>g.width<1))return;
   const key=JSON.stringify(geometry);if(key===lastKey)return;lastKey=key;
   const probes=pair.map(p=>{const probe=document.createElement("span");probe.className="oz-caption-probe";probe.setAttribute("aria-hidden","true");p.append(probe);return probe;});
   const measures=probes.map(probe=>{const cache=new Map();return text=>{if(!cache.has(text)){probe.textContent=text;cache.set(text,probe.getBoundingClientRect().width);}return cache.get(text);};});
   let chosen=null;
   for(let count=1;count<=Math.min(...originals.map(t=>t.trim().split(/\s+/).length));count++){
     const lines=originals.map((t,i)=>ozCaptionLines(t,geometry[i].width,measures[i],count));
     if(lines.every(Boolean)){chosen=lines;break;}
   }
   probes.forEach(probe=>probe.remove());
   if(!chosen){pair.forEach((p,i)=>{p.textContent=originals[i];delete p.dataset.ozBalanced;});return;}
   pair.forEach((p,i)=>{
     const lines=chosen[i],fragment=document.createDocumentFragment();
     lines.forEach((line,j)=>{
       const span=document.createElement("span");span.className="oz-caption-line";
       const spacing=(geometry[i].width+1-line.natural)/Math.max(1,line.spaces);
       if(j<lines.length-1&&line.spaces&&spacing<=2.9)span.classList.add("is-justified");
       span.textContent=line.text+(j<lines.length-1?" ":"");fragment.append(span);
     });
     p.replaceChildren(fragment);p.dataset.ozBalanced=String(lines.length);
   });
 };
 const schedule=()=>{if(!frame&&!signal.aborted)frame=requestAnimationFrame(balance);};
 balance();
 const observer=typeof ResizeObserver==="function"?new ResizeObserver(schedule):null;
 observer?.observe(body.querySelector(".oz-artifacts"));
 document.fonts?.ready.then(()=>{lastKey="";schedule();});
 signal.addEventListener("abort",()=>{observer?.disconnect();if(frame)cancelAnimationFrame(frame);},{once:true});
}
const sectionContent=Object.freeze({1:feature,2:how,3:getting,4:performance,5:examples});
export function mountOzoningContent(section,index,signal){
 if(index===0){
   // Preserve the original paragraph node and its footnote byte for byte.
   const original=section.querySelector(".project-showcase-description");
   if(!original)return;
   const layout=document.createElement("div");layout.className="oz-overview";
   original.before(layout);layout.append(original);
   layout.insertAdjacentHTML("beforeend",overviewGraphic);
   const note=document.createElement("p");note.className="oz-aside oz-current-scope";
   note.textContent="Implementation note (v1.1.0): the live Google deployment builds supported conventional Vite projects in memory, supports synchronous A2A 0.2.5, 0.3.0 and 1.0 messaging, and performs bounded JSX SSR with native WASM acceleration. Remembered revisioned workspaces are optional. See Performance for the measured results and qualification scope.";
   section.append(note);return;
 }
 if(!sectionContent[index])return;
 const body=document.createElement("div");body.className="oz-editorial";body.innerHTML=sectionContent[index];section.append(body);
 if(index===1)balanceOzCaptions(body,signal);
 const refreshGraph=()=>{
   const enabled=[...body.querySelectorAll("[data-oz-edge]")].sort((a,b)=>Number(a.dataset.ozEdge)-Number(b.dataset.ozEdge)).map(n=>n.getAttribute("aria-pressed")==="true");
   const active=ozReachable(enabled);
   body.querySelector("[data-oz-reachable]").textContent=active.length+" / 5";
   const result={main:"Entry module",app:"JSX → JS",style:"CSS loader",data:"JSON loader",unused:"Raw text"};
   body.querySelector("[data-oz-output]").innerHTML=graphNodes.filter(n=>n.id!=="react").map(n=>{
     const included=active.includes(n.id);
     return '<div class="oz-ledger-row '+(included?'is-included':'is-excluded')+'"><code>'+esc(n.name)+'</code><span>'+ (included?result[n.id]:"Not emitted")+'</span></div>';
   }).join("");
   const omitted=graphNodes.filter(n=>n.id!=="react"&&!active.includes(n.id)).map(n=>n.name);
   body.querySelector("[data-oz-node-detail]").textContent=omitted.length?omitted.join(", ")+(omitted.length===1?" is":" are")+" not compiled or included in the reachable export. All five submitted files still count toward input limits.":"All five local files are reachable and included in the export.";
 };
 if(index===2)refreshGraph();
 if(index===4&&typeof IntersectionObserver==="function"){
   const observer=new IntersectionObserver(entries=>{for(const e of entries)e.target.classList.toggle("is-visible",e.isIntersecting);},{threshold:.08});
   body.querySelectorAll(".oz-rebuild,.oz-benchmark").forEach(n=>observer.observe(n));
   signal.addEventListener("abort",()=>observer.disconnect(),{once:true});
 }
 let sliceIndex=0;
 const showSlices=()=>{
   const size=Number(body.querySelector("[data-oz-size]").value),slices=ozSlices(transportDocument,size);
   sliceIndex=Math.min(sliceIndex,slices.length-1);
   const current=slices[sliceIndex];
   body.querySelector("[data-oz-size-value]").textContent=String(size);
   body.querySelector("[data-oz-chunks]").innerHTML=slices.map((part,i)=>'<button type="button" data-oz-chunk="'+i+'" aria-pressed="'+(i===sliceIndex)+'" aria-label="Slice '+(i+1)+'" style="--oz-weight:'+(part.end-part.start)+'">'+(i+1)+'</button>').join("");
   body.querySelector("[data-oz-offset]").textContent="Offsets "+current.start+"–"+current.end;
   body.querySelector("[data-oz-chunk-total]").textContent=slices.length+" modeled requests";
   body.querySelector("[data-oz-chunk-text]").textContent=current.text;
   const same=slices.map(part=>part.text).join("")===transportDocument;
   body.querySelector("[data-oz-reconstructed]").textContent=transportDocument.length+" UTF-16 code units reconstructed "+(same?"exactly":"with a mismatch")+". Each slice models an independent request.";
 };
 if(index===5){showSlices();body.addEventListener("input",event=>{if(event.target.matches("[data-oz-size]")){sliceIndex=0;showSlices();}},{signal});}
 const copyTimers=new Map();
 const copyText=async(b,text,pre)=>{
   try{await navigator.clipboard.writeText(text);if(signal.aborted)return;
     b.dataset.copied="true";const label=b.getAttribute("aria-label")||b.textContent;b.dataset.copyLabel||=label;
     b.setAttribute("aria-label","Copied");
     if(b.hasAttribute("data-oz-project-copy"))b.textContent="Copied";
     clearTimeout(copyTimers.get(b));copyTimers.set(b,setTimeout(()=>{if(signal.aborted)return;delete b.dataset.copied;b.setAttribute("aria-label",b.dataset.copyLabel);if(b.hasAttribute("data-oz-project-copy"))b.textContent="Copy project JSON";},1600));
   }catch{if(signal.aborted)return;
     if(pre){const range=document.createRange();range.selectNodeContents(pre);const selection=getSelection();selection.removeAllRanges();selection.addRange(range);b.setAttribute("aria-label","Code selected; copy using your keyboard");}
     else{const box=b.closest(".oz-example-editor").querySelector(".oz-copy-fallback")||document.createElement("textarea");box.value=text;box.setAttribute("aria-label","Complete project JSON; copy using your keyboard");box.className="oz-copy-fallback";b.closest(".oz-example-editor").append(box);box.focus();box.select();}
   }
 };
 signal.addEventListener("abort",()=>{for(const timer of copyTimers.values())clearTimeout(timer);},{once:true});
 body.addEventListener("click",async event=>{
   const b=event.target.closest("button");if(!b||!body.contains(b))return;

   if(b.hasAttribute("data-oz-edge")){b.setAttribute("aria-pressed",String(b.getAttribute("aria-pressed")!=="true"));refreshGraph();}
   if(b.hasAttribute("data-oz-file")){
     const name=b.dataset.ozFile;if(!Object.hasOwn(sampleFiles,name))return;
     body.querySelectorAll("[data-oz-file]").forEach(n=>n.setAttribute("aria-pressed",String(n===b)));
     body.querySelector("[data-oz-example-code]").innerHTML=ozHighlight(sampleFiles[name],sourceLanguage(name));
   }
   if(b.hasAttribute("data-oz-chunk")){sliceIndex=Number(b.dataset.ozChunk);showSlices();body.querySelector("[data-oz-chunk='"+sliceIndex+"']").focus({preventScroll:true});}
   if(b.hasAttribute("data-oz-artifact")){
     const view=artifactViews[b.dataset.ozArtifact];if(!view)return;
     body.querySelectorAll("[data-oz-artifact]").forEach(n=>n.setAttribute("aria-pressed",String(n===b)));
     body.querySelector("[data-oz-artifact-code]").innerHTML=ozHighlight(view.text.replaceAll("\\n","\n"),b.dataset.ozArtifact==="html"?"html":"text");
     body.querySelector("[data-oz-artifact-detail]").textContent=view.description;
     body.querySelector("[data-oz-transport]").hidden=b.dataset.ozArtifact!=="html";
   }
   if(b.hasAttribute("data-oz-project-copy"))await copyText(b,exampleProject);
   if(b.hasAttribute("data-oz-copy")){const pre=b.closest(".oz-code").querySelector("pre");await copyText(b,pre.textContent,pre);}
 },{signal});
}
