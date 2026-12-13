import {observeFixtureNetwork} from "./ci/fixture-network.mjs";
/*
 * Real-browser regression for in-place README Markdown input rules.
 * Uses an isolated localhost fixture, never account credentials or production.
 */
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFileSync,mkdtempSync,existsSync,rmSync} from "node:fs";
import {spawn,execFileSync} from "node:child_process";
import {tmpdir} from "node:os";
import {join} from "node:path";
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const binaries=["google-chrome-stable","google-chrome","chromium","chromium-browser"];
let executable;
for(const name of binaries){
 try{executable=execFileSync("which",[name],{encoding:"utf8"}).trim();break;}catch{}
}
assert.ok(executable,"Chromium is required for actual README input checks");
const moduleFile=new URL("../sites/_apex/app/assets/readme-markdown-input-rules.js",import.meta.url);
const historyFile=new URL("../sites/_apex/app/assets/readme-edit-history.js",import.meta.url);
const editorFile=new URL("../sites/_apex/app/assets/readme-editor-interactions.js",import.meta.url);
const fixture=[
 '<!doctype html><html><head><meta charset="utf-8"></head><body>',
 '<article id="readme" contenteditable="true"><p><br></p></article>',
 '<script type="module">',
 'import {installReadmeEditorInteractions} from "/assets/readme-editor-interactions.js";',
 'const root=document.getElementById("readme");',
 'const history=installReadmeEditorInteractions(root);window.__history=history;',
 'window.__rulesReady=true;',
 '</script></body></html>'
].join("\n");
// A separate browser fixture checks the production CSS cascade for the
// authenticated Docs route, without contacting an account or a private API.
const canvasCSSFiles=new Map([
 ["/canvas/dashboard.css",new URL("../sites/_apex/app/assets/dashboard.css",import.meta.url)],
 ["/canvas/site-foundation.css",new URL("../sites/_apex/assets/site-foundation.css",import.meta.url)],
 ["/canvas/workspace-theme.css",new URL("../sites/_apex/app/assets/workspace-theme.css",import.meta.url)],
 ["/canvas/workspace-wallpapers.css",new URL("../sites/_apex/app/assets/workspace-wallpapers.css",import.meta.url)],
 ["/canvas/workspace-enhancements.css",new URL("../sites/_apex/app/assets/workspace-enhancements.css",import.meta.url)],
 ["/canvas/workspace-title.css",new URL("../sites/_apex/app/assets/workspace-title.css",import.meta.url)],
 ["/canvas/project-readme.css",new URL("../sites/_apex/app/assets/project-readme.css",import.meta.url)]
]);
const productionHtml=readFileSync(new URL("../sites/_apex/app/index.html",import.meta.url),"utf8");
const docsStart=productionHtml.indexOf('<section class="view project-view rm-view" data-view="project/readme"');
const docsEnd=productionHtml.indexOf('<section class="view project-view" data-view="colosseum/utilities"',docsStart);
assert.ok(docsStart>=0&&docsEnd>docsStart,"Docs markup fixture boundaries");
const docsFixture=productionHtml.slice(docsStart,docsEnd)
 .replace('data-view="project/readme" hidden','data-view="project/readme"');
const canvasFixture=[
 '<!doctype html><html><head><meta charset="utf-8">',
 ...Array.from(canvasCSSFiles.keys(),path=>'<link rel="stylesheet" href="'+path+'">'),
 '</head><body data-wallpaper-route="project/example/readme">',
 '<div class="shell" id="workspace-shell"><div class="main"><div class="workspace-scroll"><main class="content">',
 '<section class="view" data-view="projects" hidden></section>',
 docsFixture,
 '</main></div></div></div><footer class="workspace-footer">© 2026 DoFinances</footer>',
 '</body></html>'
].join("\n");
const server=createServer((request,response)=>{
 const files=new Map([
  ["/assets/readme-edit-history.js",historyFile],
  ["/assets/readme-markdown-input-rules.js",moduleFile],
  ["/assets/readme-editor-interactions.js",editorFile]
 ]);
 if(canvasCSSFiles.has(request.url)){
  response.writeHead(200,{"Content-Type":"text/css","Cache-Control":"no-store"});
  response.end(readFileSync(canvasCSSFiles.get(request.url)));return;
 }
 if(request.url==="/docs-canvas"){
  response.writeHead(200,{"Content-Type":"text/html","Cache-Control":"no-store"});
  response.end(canvasFixture);return;
 }
 if(files.has(request.url)){
  response.writeHead(200,{"Content-Type":"text/javascript","Cache-Control":"no-store"});
  response.end(readFileSync(files.get(request.url)));return;
 }
 response.writeHead(200,{"Content-Type":"text/html","Cache-Control":"no-store"});
 response.end(fixture);
});
await new Promise((resolve,reject)=>{server.once("error",reject);server.listen(0,"127.0.0.1",resolve);});
const profile=mkdtempSync(join(tmpdir(),"readme-markdown-browser-"));
const chrome=spawn(executable,[
 "--headless=new","--no-sandbox","--disable-dev-shm-usage",
 "--no-first-run","--no-default-browser-check","--remote-debugging-port=0",
 "--window-size=1050,850","--user-data-dir="+profile,"about:blank"
],{stdio:["ignore","ignore","pipe"]});
let chromeErrors="";
chrome.stderr?.on("data",chunk=>{chromeErrors=(chromeErrors+String(chunk)).slice(-7000);});
let socket;
try{
 let port;
 for(let attempt=0;attempt<120;attempt++){
  if(existsSync(join(profile,"DevToolsActivePort"))){
   port=Number(readFileSync(join(profile,"DevToolsActivePort"),"utf8").split("\n")[0]);break;
  }
  if(chrome.exitCode!==null)throw Error("Chrome exited before debugging was ready.");
  await pause(100);
 }
 assert.ok(port,"Chrome remote debugging port unavailable; executable="+executable+
  "; exit="+chrome.exitCode+"; stderr="+chromeErrors);
 const tab=await fetch("http://127.0.0.1:"+port+"/json/new?about:blank",{method:"PUT"}).then(r=>r.json());
 socket=new WebSocket(tab.webSocketDebuggerUrl);
 await new Promise((resolve,reject)=>{socket.onopen=resolve;socket.onerror=reject;});
 let seq=0;const pending=new Map();
 socket.onmessage=event=>{
  const message=JSON.parse(event.data);if(!message.id)return;
  const waiter=pending.get(message.id);if(!waiter)return;
  pending.delete(message.id);
  message.error?waiter.reject(Error(JSON.stringify(message.error))):waiter.resolve(message.result);
 };
 const command=(method,params={})=>new Promise((resolve,reject)=>{
  const id=++seq;pending.set(id,{resolve,reject});socket.send(JSON.stringify({id,method,params}));
 });
 const evaluate=async expression=>{
  const result=await command("Runtime.evaluate",{expression,returnByValue:true,awaitPromise:true});
  if(result.exceptionDetails)throw Error("Browser evaluation failed: "+JSON.stringify(result.exceptionDetails));
  return result.result.value;
 };
 const until=async(expression,label)=>{
  for(let i=0;i<75;i++){
   if(await evaluate(expression))return;
   await pause(60);
  }
  throw Error("README Markdown did not format: "+label+"; DOM="+
    JSON.stringify(await evaluate('document.getElementById("readme").outerHTML')));
 };
 const reset=()=>evaluate('(()=>{'+
  'const e=document.getElementById("readme");e.replaceChildren();'+
  'const p=document.createElement("p");p.append(document.createElement("br"));e.append(p);'+
  'e.focus();const range=document.createRange();range.setStart(p,0);range.collapse(true);'+
  'const s=getSelection();s.removeAllRanges();s.addRange(range);'+
  'window.__history.reset();return document.activeElement===e;})()');
 const type=async(text,{interval=25}={})=>{
  // Dispatch real keydown/keyup pairs, not IME-style Input.insertText.
  // The latter can clear a contenteditable selection after preventDefault.
  for(const char of text){
   const code=/^[A-Za-z]$/.test(char)?"Key"+char.toUpperCase():
    char===" "?"Space":/^[0-9]$/.test(char)?"Digit"+char:"";
   const keyCode=/^[A-Za-z]$/.test(char)?char.toUpperCase().charCodeAt(0):
    /^[0-9]$/.test(char)?char.charCodeAt(0):char===" "?32:0;
   await command("Input.dispatchKeyEvent",{type:"keyDown",key:char,code,
    text:char,unmodifiedText:char,windowsVirtualKeyCode:keyCode,nativeVirtualKeyCode:keyCode});
   await command("Input.dispatchKeyEvent",{type:"keyUp",key:char,code,
    windowsVirtualKeyCode:keyCode,nativeVirtualKeyCode:keyCode});
   // CDP dispatches keystrokes faster than any physical keyboard. Allow the
   // one-shot Markdown DOM replacement to settle before the next keystroke.
   if(interval)await pause(interval);
  }
 };
 const pressShortcut=async(key,{meta=true,ctrl=false,shift=false}={})=>{
  const modifiers=(meta?4:0)|(ctrl?2:0)|(shift?8:0);
  const windowsVirtualKeyCode=key.toUpperCase().charCodeAt(0);
  await command("Input.dispatchKeyEvent",{type:"rawKeyDown",key,code:"Key"+key.toUpperCase(),
   windowsVirtualKeyCode,nativeVirtualKeyCode:windowsVirtualKeyCode,modifiers});
  await command("Input.dispatchKeyEvent",{type:"keyUp",key,code:"Key"+key.toUpperCase(),
   windowsVirtualKeyCode,nativeVirtualKeyCode:windowsVirtualKeyCode,modifiers});
  await pause(35);
 };
 const pressEnter=async()=>{
  await command("Input.dispatchKeyEvent",{type:"keyDown",key:"Enter",code:"Enter",text:"\r",unmodifiedText:"\r",windowsVirtualKeyCode:13,nativeVirtualKeyCode:13});
  await command("Input.dispatchKeyEvent",{type:"keyUp",key:"Enter",code:"Enter",windowsVirtualKeyCode:13,nativeVirtualKeyCode:13});
 };
 await command("Runtime.enable");await command("Page.enable");
 const finishNetwork=await observeFixtureNetwork(socket,command,"http://127.0.0.1:"+server.address().port);
 await command("Page.navigate",{url:"http://127.0.0.1:"+server.address().port+"/"});
 await until('window.__rulesReady===true',"module load");
 assert.equal(await reset(),true,"README must be focused");
 await type("# ");await until('!!document.querySelector("#readme > h1")',"heading marker");
 const caretDiagnostics='(()=>{const s=getSelection(),a=s?.anchorNode;return {active:document.activeElement?.id,anchor:a?.nodeName,anchorParent:a?.parentElement?.outerHTML?.slice(0,200),offset:s?.anchorOffset,collapsed:s?.isCollapsed,rangeCount:s?.rangeCount,focus:s?.focusNode?.nodeName,editable:document.querySelector("#readme h1")?.isContentEditable};})()';
 console.log("After heading shortcut:",JSON.stringify(await evaluate(caretDiagnostics)));
 await type("Header");
 console.log("After typed heading text:",JSON.stringify(await evaluate(caretDiagnostics)),JSON.stringify(await evaluate('document.getElementById("readme").outerHTML')));
 await until('document.querySelector("#readme h1")?.textContent==="Header"',"heading text");
 await reset();await type("> ");await until('!!document.querySelector("#readme > blockquote > p")',"quote marker");
 await type("Quote");await until('document.querySelector("#readme blockquote p")?.textContent==="Quote"',"quote text");
 await reset();await type("- ");await until('!!document.querySelector("#readme > ul > li")',"bullet list");
 await reset();await type("2. ");await until('document.querySelector("#readme > ol")?.start===2',"numbered list");
 await reset();await type("- [x] ");
 await until('document.querySelector("#readme li input[type=checkbox]")?.checked===true',"task checkbox");
 await reset();await type(String.fromCharCode(96)+"word"+String.fromCharCode(96));
 await until('document.querySelector("#readme code")?.textContent==="word"',"inline code");
 await reset();await type("**bold**");
 await until('document.querySelector("#readme strong")?.textContent==="bold"',"strong emphasis");
 await reset();await type("*italic*");
 await until('document.querySelector("#readme em")?.textContent==="italic"',"italic emphasis");
 await reset();await type("~~removed~~");
 await until('document.querySelector("#readme del")?.textContent==="removed"',"strikethrough");
 await reset();await type("[docs](https://example.com)");
 await until('document.querySelector("#readme a")?.getAttribute("href")==="https://example.com"',"link");
 await reset();await type(String.fromCharCode(96).repeat(3)+"js");await pressEnter();
 await until('!!document.querySelector("#readme pre > code.language-js")',"fenced code");
 await reset();await type("---");await pressEnter();
 await until('!!document.querySelector("#readme > hr")',"horizontal rule");
 // Undo must cross a DOM-changing autoformat boundary, restore its literal
 // Markdown marker and then keep stepping back through ordinary keystrokes.
 await reset();await type("# ");
 await until('!!document.querySelector("#readme > h1")',"history autoformat heading");
 await pressShortcut("z");
 await until('document.querySelector("#readme > p")?.textContent==="# "',"undo autoformat to Markdown marker");
 await pressShortcut("z");
 await until('document.querySelector("#readme > p")?.textContent==="#"',"undo earlier typing past formatting");
 await pressShortcut("z",{meta:true,shift:true});
 await until('document.querySelector("#readme > p")?.textContent==="# "',"redo literal marker");
 await pressShortcut("z",{meta:true,shift:true});
 await until('!!document.querySelector("#readme > h1")',"redo formatted heading");
 await type("more");
 await pressShortcut("z");
 await until('document.querySelector("#readme > h1")?.textContent.replace(/\u200b/g,"")===""',"undo grouped typing after autoformat");
 await pressShortcut("z",{meta:true,shift:true});
 await until('document.querySelector("#readme > h1")?.textContent==="more"',"redo grouped typing after autoformat");

 await reset();await type("`word`");
 await until('document.querySelector("#readme code")?.textContent==="word"',"history inline code");
 await pressShortcut("z");
 await until('document.querySelector("#readme > p")?.textContent==="`word`"',"undo backticks to literal Markdown");
 await pressShortcut("z",{ctrl:true,meta:false,shift:true});
 await until('document.querySelector("#readme code")?.textContent==="word"',"Ctrl+Shift+Z redo inline formatting");
 await pressShortcut("z",{meta:false,ctrl:true});
 await until('document.querySelector("#readme > p")?.textContent==="`word`"',"Ctrl+Z alternate undo");
 await type("!");
 assert.equal(await evaluate("window.__history.canRedo"),false,"New edit must invalidate redo branch");
 await pressShortcut("z");
 await until('document.querySelector("#readme > p")?.textContent==="`word`"',"undo new edit");
 await pressShortcut("y",{meta:false,ctrl:true});
 await until('document.querySelector("#readme > p")?.textContent==="`word`!"',"Ctrl+Y alternate redo");

 await reset();await type("> ");
 await until('!!document.querySelector("#readme > blockquote")',"quote before undo");
 await pressShortcut("z");
 await until('document.querySelector("#readme > p")?.textContent==="> "',"undo quote to literal marker");
 await pressShortcut("z",{meta:true,shift:true});
 await until('!!document.querySelector("#readme > blockquote")',"redo quote formatting");

 // Consecutive typing is one transaction, not a separate undo per glyph.
 await reset();await type("An ordinary paragraph with many words");
 assert.ok(await evaluate("window.__history.length<=3"),"native typing is grouped");
 await pressShortcut("z");
 await until('document.querySelector("#readme > p")?.textContent===""',"grouped paragraph undo");
 await pressShortcut("z",{shift:true});
 await until('document.querySelector("#readme > p")?.textContent==="An ordinary paragraph with many words"',"grouped paragraph redo");

 // Microtask formatting must run before fast subsequent native keystrokes.
 await reset();await type("## Rapid heading",{interval:0});
 await until('document.querySelector("#readme > h2")?.textContent.replace(/\u200b/g,"")==="Rapid heading"',"rapid heading conversion");
 await pressShortcut("z");
 await until('document.querySelector("#readme > h2")?.textContent.replace(/\u200b/g,"")===""',"rapid typing group undo");
 await pressShortcut("z");
 await until('document.querySelector("#readme > p")?.textContent==="## "',"rapid heading formatting undo");
 await pressShortcut("z",{shift:true});
 await until('!!document.querySelector("#readme > h2")',"rapid heading formatting redo");
 await pressShortcut("z",{shift:true});
 await until('document.querySelector("#readme > h2")?.textContent.replace(/\u200b/g,"")==="Rapid heading"',"rapid heading typing redo");

 await reset();await type("hello *world* after");
 await until('document.querySelector("#readme em")?.textContent==="world"',"inline emphasis");
 await pressShortcut("z");
 await until('document.querySelector("#readme > p")?.textContent.replace(/\u200b/g,"").trim()==="hello world"',"undo trailing typed burst");
 await pressShortcut("z");
 await until('document.querySelector("#readme > p")?.textContent==="hello *world*"',"undo inline format checkpoint");
 await pressShortcut("z");
 await until('document.querySelector("#readme > p")?.textContent==="hello *world"',"undo inline delimiter");
 await pressShortcut("z",{shift:true});
 await until('document.querySelector("#readme > p")?.textContent==="hello *world*"',"redo inline delimiter");
 await pressShortcut("z",{shift:true});
 await until('document.querySelector("#readme em")?.textContent==="world"',"redo inline emphasis");

 // Moving the caret creates a new transaction boundary.
 await reset();await type("abc");
 await evaluate('(()=>{const p=document.querySelector("#readme p"),t=p.firstChild,r=document.createRange();r.setStart(t,0);r.collapse(true);const s=getSelection();s.removeAllRanges();s.addRange(r);})()');
 await type("X");await pressShortcut("z");
 await until('document.querySelector("#readme p")?.textContent==="abc"',"caret movement isolates undo");
 await pressShortcut("z");
 await until('document.querySelector("#readme p")?.textContent===""',"prior typing remains undoable");

 // Programmatic plaintext paste has one history checkpoint even when
 // execCommand dispatches nested native input events.
 await reset();
 await evaluate('(()=>{const d=new DataTransfer();d.setData("text/plain","Pasted words");document.getElementById("readme").dispatchEvent(new ClipboardEvent("paste",{bubbles:true,cancelable:true,clipboardData:d}));})()');
 await until('document.querySelector("#readme p")?.textContent==="Pasted words"',"plaintext paste");
 await pressShortcut("z");
 await until('document.querySelector("#readme p")?.textContent===""',"atomic paste undo");
 await pressShortcut("z",{shift:true});
 await until('document.querySelector("#readme p")?.textContent==="Pasted words"',"atomic paste redo");

 // Three provisional IME inputs produce one committed composition checkpoint.
 await reset();
 await evaluate('(()=>{const root=document.getElementById("readme"),p=root.querySelector("p");root.dispatchEvent(new CompositionEvent("compositionstart",{bubbles:true}));for(const word of ["に","日本","日本語"]){p.textContent=word;p.dispatchEvent(new InputEvent("input",{bubbles:true,inputType:"insertCompositionText",isComposing:true,data:word}));}root.dispatchEvent(new CompositionEvent("compositionend",{bubbles:true,data:"日本語"}));})()');
 await until('window.__history.length===2',"single composition checkpoint");
 await pressShortcut("z");
 await until('document.querySelector("#readme p")?.textContent===""',"single composition undo");

 // Checkbox property state and its historical checked attribute are restored.
 await reset();
 await evaluate('(()=>{const root=document.getElementById("readme");root.innerHTML="<ul><li><input type=checkbox> Task</li></ul>";window.__history.reset();const b=root.querySelector("input");b.checked=true;b.dispatchEvent(new Event("change",{bubbles:true}));})()');
 assert.equal(await evaluate('document.querySelector("#readme input").checked'),true);
 await pressShortcut("z");
 await until('document.querySelector("#readme input")?.checked===false',"checkbox undo");
 await pressShortcut("z",{shift:true});
 await until('document.querySelector("#readme input")?.checked===true',"checkbox redo");
 // The exact real stylesheet cascade must paint Docs blue, not just declare
 // that variable in a source file. Also check the shell's full-page backdrop.
 await command("Page.navigate",{url:"http://127.0.0.1:"+server.address().port+"/docs-canvas"});
 await pause(300);
 const docsCanvas=await evaluate('(()=>{const root=document.documentElement,shell=document.getElementById("workspace-shell");return {variable:getComputedStyle(root).getPropertyValue("--ui-canvas").trim(),html:getComputedStyle(root).backgroundColor,body:getComputedStyle(document.body).backgroundColor,layer:getComputedStyle(shell,"::after").backgroundColor,document:getComputedStyle(document.querySelector(".rm-reading")).backgroundColor};})()');
 assert.deepEqual(docsCanvas,{
  variable:"#070c13",
  html:"rgb(7, 12, 19)",
  body:"rgb(7, 12, 19)",
  layer:"rgb(7, 12, 19)",
  document:"rgb(13, 17, 23)"
 },"Docs canvas, full-page background layer and document must have the intended computed colors");
 const otherCanvas=await evaluate('(()=>{document.querySelector(".rm-view").hidden=true;document.querySelector(\'[data-view="projects"]\').hidden=false;return getComputedStyle(document.documentElement).getPropertyValue("--ui-canvas").trim();})()');
 assert.equal(otherCanvas,"#0a0a0a","The Docs override must not change other workspace screens");
 // Show dirty edit controls and check actual production markup/stylesheet geometry.
 await evaluate('(()=>{document.querySelector(\'[data-view="projects"]\').hidden=true;document.querySelector(\'[data-view="project/readme"]\').hidden=false;document.getElementById("rm-more-files").hidden=true;document.getElementById("rm-confirm").hidden=false;document.getElementById("rm-diff").hidden=false;document.getElementById("rm-visibility-badge").hidden=false;document.getElementById("rm-repository-label").textContent="lukehanna12/colosseum";return true;})()');
 const docsGeometry=await evaluate('(()=>{const rect=selector=>{const r=document.querySelector(selector).getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,bottom:r.bottom,width:r.width,height:r.height}},style=selector=>getComputedStyle(document.querySelector(selector));return {heading:rect(".rm-heading-text"),subtitle:rect("#rm-project-label"),repository:rect("#rm-repository-label"),toolbar:rect(".rm-toolbar"),edit:rect(".rm-edit-surround"),editButton:rect("#rm-edit"),confirm:rect("#rm-confirm"),confirmOuter:rect("#rm-confirm").width,diff:rect("#rm-diff"),diffOuter:rect(".rm-diff-control"),document:rect("#rm-reading"),labelColor:style("#rm-project-label").color,subtitleSize:style("#rm-project-label").fontSize,repoColor:style("#rm-repository-label").color,surroundBlue:style(".rm-edit-surround").backgroundColor,surroundBorder:style(".rm-edit-surround").boxShadow,confirmWhite:style("#rm-confirm").backgroundColor,confirmInk:style("#rm-confirm").color,badgeColor:style("#rm-visibility-badge").color,badgeBackground:style("#rm-visibility-badge").backgroundColor}})()');
 assert.equal(docsGeometry.labelColor,"rgb(255, 255, 255)","README.md should be white");
 assert.equal(docsGeometry.subtitleSize,"19px","README.md should read as a screen subtitle");
 assert.ok(docsGeometry.subtitle.height>docsGeometry.repository.height,"Subtitle line must exceed repository text in size");
 assert.equal(docsGeometry.surroundBlue,"rgb(17, 25, 35)","Circular controls should be subdued slate blue");
 assert.ok(docsGeometry.surroundBorder.includes("rgba(100, 124, 150, 0.2)"),
   "Circular control outlines should be gently tinted");
 assert.equal(docsGeometry.confirmWhite,"rgb(244, 247, 252)","Confirm must be a nearly white, cool-tinted blue");
 assert.equal(docsGeometry.confirmInk,"rgb(16, 36, 59)","Confirm ink must be deep blue");
 assert.equal(docsGeometry.repoColor,"rgb(61, 68, 77)","Repository matches document outline");
 assert.equal(docsGeometry.badgeColor,"rgb(239, 195, 152)");
 assert.equal(docsGeometry.badgeBackground,"rgb(75, 51, 37)");
 assert.ok(Math.abs(docsGeometry.edit.x-docsGeometry.heading.x)<1,"Cancel aligned with text");
 assert.ok(docsGeometry.confirm.x>=docsGeometry.edit.right+4,"Confirm follows Cancel");
 assert.ok(Math.abs(docsGeometry.diffOuter.right-docsGeometry.toolbar.right)<1,"Diff at far right");
 assert.ok(Math.abs(docsGeometry.diff.y-docsGeometry.confirm.y)<1,"Buttons share baseline");
 const buttonCenter=docsGeometry.edit.y+docsGeometry.edit.height/2;
 const repoCenter=docsGeometry.repository.y+docsGeometry.repository.height/2;
 const aboveGap=buttonCenter-repoCenter,belowGap=docsGeometry.document.y-buttonCenter;
 assert.ok(aboveGap>belowGap,"Document should be slightly closer to button center than repository text");
 assert.ok(aboveGap-belowGap>=1&&aboveGap-belowGap<=8,
   "Vertical balance should be close (1-8px shorter below); got "+JSON.stringify({aboveGap,belowGap}));
 assert.ok(Math.abs(docsGeometry.document.y-docsGeometry.toolbar.bottom-20)<1,"20px under-button spacing");
 assert.equal(docsGeometry.edit.width,50);
 assert.equal(docsGeometry.diffOuter.width,50);
 for(const action of ["editButton","confirm","diff"]){
  assert.equal(docsGeometry[action].width,42,action+" width");
  assert.equal(docsGeometry[action].height,42,action+" height");
 }
 // Repeat spacing geometry at the mobile breakpoint, where controls shrink.
 await command("Emulation.setDeviceMetricsOverride",{width:390,height:844,deviceScaleFactor:1,mobile:false});
 const mobileSpacing=await evaluate('(()=>{const rect=s=>document.querySelector(s).getBoundingClientRect();const edit=rect(".rm-edit-surround"),repo=rect("#rm-repository-label"),doc=rect("#rm-reading"),center=edit.y+edit.height/2,above=center-(repo.y+repo.height/2),below=doc.y-center;return {above,below,buttonWidth:edit.width}})()');
 assert.equal(mobileSpacing.buttonWidth,46,"Mobile controls retain their 46px size");
 assert.ok(mobileSpacing.above>mobileSpacing.below&&mobileSpacing.above-mobileSpacing.below<=8,
   "Mobile Docs spacing should retain the same visual balance; got "+JSON.stringify(mobileSpacing));
 await command("Emulation.clearDeviceMetricsOverride");
 console.log("Docs subtitle, subdued blue controls and desktop/mobile spacing browser checks passed.");
 console.log("Docs canvas computed-color and route-scope browser tests passed.");
 console.log("README live Markdown typing plus undo/redo browser tests passed.");
 finishNetwork();
}finally{
 try{socket?.close();}catch{}
 chrome.kill("SIGTERM");
 await new Promise(resolve=>server.close(resolve));
 // Chrome can still be flushing profile files after SIGTERM. Do not let
 // cleanup override the original browser assertion or test result.
 try{rmSync(profile,{recursive:true,force:true,maxRetries:12,retryDelay:120});}
 catch(error){console.warn("Chrome temporary-profile cleanup:",error.message);}
}
