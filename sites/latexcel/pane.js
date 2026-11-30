/* Shared accessible task pane; only explicit user actions write to a workbook. */
(() => {
 "use strict";
 const $=id=>document.getElementById(id), host=globalThis.LatexcelHost;
 const tex=$("tex"), preview=$("preview"), status=$("status");
 const specs=Latexcel.definitions.filter(s=>s.category!=="External rendering");
 let result=null,revision=0,busy=false,hostReady=false,connecting=false,formulaValid=false;
 const connection=$("connection-status"),retry=$("retry-host");
 function connectionState(message,error=false){
   connection.textContent=message;connection.dataset.error=String(error);
 }
 async function connect(){
   if(connecting||host.kind==="demo")return;
   connecting=true;hostReady=false;retry.hidden=true;syncButtons();
   connectionState("Connecting to "+host.label+"...");
   let timer;
   try{
     // Do not time out or replay writes: an in-flight host mutation may
     // succeed even if its response is lost. Only readiness is bounded.
     await Promise.race([Promise.resolve().then(()=>host.ready()),new Promise((_,reject)=>{
       timer=setTimeout(()=>reject(Error("Workbook connection timed out. Check the host and network, then retry.")),12000);
     })]);
     hostReady=true;connectionState("Connected to "+host.label+".");
     if(!host.canInsertImage)$("image-hint").textContent="Local image insertion is unavailable on this Excel client. Export PNG instead.";
   }catch(error){
     connectionState(error?.message||String(error),true);retry.hidden=false;
   }finally{clearTimeout(timer);connecting=false;syncButtons();}
 }
 function say(message,error=false){status.textContent=message;status.dataset.error=String(error);}
 function invalidate(){revision++;result=null;syncButtons();preview.replaceChildren(Object.assign(document.createElement("p"),{textContent:"Render the current expression to preview it."}));}
 function syncButtons(){
   // A pending operation owns its captured payload and confirmation.
   // Do not allow controls to mutate the payload until it settles.
   tex.readOnly=busy;
   for(const id of ["template","function-search","function","density","consent","source-reference"])$(id).disabled=busy;
   for(const field of $("arguments").querySelectorAll("input,select"))field.disabled=busy;
   $("formula-host").disabled=busy||host.kind!=="demo";
   retry.disabled=busy||connecting;
   $("render").disabled=busy;
   $("compose").disabled=busy||!$("function").value||args().some(a=>typeof a==="object");
   $("copy").disabled=busy;
   for(const id of ["svg","png"])$(id).disabled=busy||!result;
   $("read").disabled=busy||!hostReady;
   $("insert-source").disabled=busy||!hostReady||!tex.value.trim();
   $("compose-formula").disabled=busy||!hostReady||!formulaValid;
   $("copy-formula").disabled=busy||!formulaValid;
   $("insert-image").disabled=busy||!hostReady||!result||!host.canInsertImage;
   $("insert-url").disabled=busy||!hostReady||!$("consent").checked||!($("source-reference").value.trim()||tex.value.trim());
 }
 async function perform(fn){
   if(busy)return;
   busy=true;syncButtons();say("Working...");
   try{await fn();}catch(e){say(e?.message||String(e),true);}
   finally{busy=false;syncButtons();}
 }
 async function render(){
   const token=++revision;result=null;syncButtons();
   preview.replaceChildren(Object.assign(document.createElement("p"),{textContent:"Rendering equation..."}));
   try{
     const r=await LatexcelRenderer.render(tex.value);
     if(token!==revision)return;
     result=r;preview.replaceChildren(r.svg);say("Equation ready.");
   }catch(e){if(token!==revision)return;preview.replaceChildren(Object.assign(document.createElement("p"),{textContent:"Preview unavailable."}));throw e;}
   finally{syncButtons();}
 }
 function choose(name){
   const spec=specs.find(s=>s.name===name);if(!spec)return;
   $("function-description").textContent=spec.description;
   $("arguments").replaceChildren();
   spec.args.forEach((arg,i)=>{
     const wrap=document.createElement("div"),label=document.createElement("label"),input=document.createElement("input");
     input.id="argument-"+i;input.value=spec.example[i]??"";input.maxLength=Latexcel.MAX;input.spellcheck=false;
     const mode=document.createElement("select");mode.id="arg-mode-"+i;mode.setAttribute("aria-label",arg+" input type");
     mode.append(new Option("Literal","literal"),new Option("Cell reference","reference"));
     mode.addEventListener("change",()=>{input.placeholder=mode.value==="reference"?"A1":"";if(mode.value==="reference")input.value="A1";else input.value=spec.example[i]??"";showExample();});
     label.htmlFor=input.id;label.textContent=arg;wrap.append(label,mode,input);$("arguments").append(wrap);input.addEventListener("input",showExample);
   });
   showExample();
 }
 function args(){return [...$("arguments").querySelectorAll("input")].map((x,i)=>$("arg-mode-"+i).value==="reference"?{kind:"reference",address:x.value}:x.value);}
 function showExample(){
   try{const mode=$("formula-host").value;$("function-example").textContent=Latexcel.functionFormula(mode,$("function").value,args());formulaValid=true;}
   catch(e){$("function-example").textContent=e.message;formulaValid=false;}
   syncButtons();
   $("compose").disabled=busy||!$("function").value||args().some(a=>typeof a==="object");
 }
 function listFunctions(){
   const query=$("function-search").value.toLowerCase().trim(), previous=$("function").value;
   $("function").replaceChildren();
   for(const group of [...new Set(specs.map(s=>s.category))]){
     const matches=specs.filter(s=>s.category===group&&(s.name+" "+s.description+" "+s.category).toLowerCase().includes(query));
     if(!matches.length)continue;
     const opt=document.createElement("optgroup");opt.label=group;
     matches.forEach(s=>opt.append(new Option(s.name+" | "+s.description,s.name)));
     $("function").append(opt);
   }
   if([...$("function").options].some(o=>o.value===previous))$("function").value=previous;
   if(!$("function").value){$("arguments").replaceChildren();$("function-description").textContent="No matching functions."; $("function-example").textContent="";formulaValid=false;syncButtons();return;}
   choose($("function").value);
 }
 async function select(){
   try{
     const s=await host.read();
     $("target").textContent=s.address;
     $("selected-formula").textContent=s.formula||"No formula in selected cell.";
     return s;
   }catch(error){
     $("target").textContent="Selection unavailable";
     $("selected-formula").textContent="Read a valid single-cell selection.";
     throw error;
   }
 }
 function confirmReplace(address){
   const dialog=$("confirm-dialog");
   $("confirm-text").textContent="Replace the existing contents of "+address+"?";
   return new Promise(resolve=>{
     dialog.returnValue="cancel";
     dialog.addEventListener("close",()=>resolve(dialog.returnValue==="replace"),{once:true});
     dialog.showModal();
   });
 }
 async function write(mode,payload,snapshot){
   const s=snapshot||await select();
   let overwrite=false;
   if(mode!=="png"&&s.occupied){
     overwrite=await confirmReplace(s.address);
     if(!overwrite){say("Insertion canceled. Nothing changed.");return;}
   }
   await host.write({mode,payload,target:s.token,overwrite});
   say(mode==="png"?"Image inserted at "+s.address+".":"Inserted at "+s.address+".");
 }
 function download(blob,filename){
   const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
 }
 async function copy(){
   if(!tex.value)throw Error("Enter an expression first.");
   if(navigator.clipboard?.writeText){try{await navigator.clipboard.writeText(tex.value);say("LaTeX copied.");return;}catch{}}
   tex.focus();tex.select();if(!document.execCommand("copy"))throw Error("Copy manually from the selected editor text.");say("LaTeX copied.");
 }
 const templates={
   fraction:"\\frac{a}{b}",regression:"\\widehat{y}=\\beta_0+\\sum_{j=1}^{p}\\beta_j x_j",matrix:"\\begin{pmatrix}a&b\\\\c&d\\end{pmatrix}",calculus:"\\int_0^1 x^2\\,\\mathrm{d}x",probability:"\\mathbb{P}(X\\leq x)",piecewise:"\\begin{cases}x&x>0\\\\0&x\\leq0\\end{cases}"
 };
 $("template").addEventListener("change",()=>{const key=$("template").value;if(!templates[key])return;const next=templates[key];if(tex.value!==next){tex.value=next;invalidate();perform(render);} $("template").value="";});
 $("formula-host").value=host.kind==="excel"?"excel":"sheets";
 $("formula-host").disabled=host.kind!=="demo";
 $("formula-host").addEventListener("change",showExample);
 $("copy-formula").onclick=()=>perform(async()=>{
   const value=$("function-example").textContent;
   if(!formulaValid)throw Error("Enter valid arguments first.");
   if(navigator.clipboard?.writeText){try{await navigator.clipboard.writeText(value);say("Workbook formula copied.");return;}catch{}}
   const field=document.createElement("textarea");field.value=value;field.setAttribute("readonly","");field.style.position="fixed";field.style.opacity="0";document.body.append(field);field.select();
   try{if(!document.execCommand("copy"))throw Error("Select and copy the formula manually.");say("Workbook formula copied.");}finally{field.remove();$("copy-formula").focus();}
 });
 $("render").onclick=()=>perform(render);
 $("copy").onclick=()=>perform(copy);
 tex.addEventListener("input",()=>{invalidate();say("Source changed. Render to refresh the preview.");});
 tex.addEventListener("keydown",event=>{if(event.key==="Enter"&&(event.ctrlKey||event.metaKey)){event.preventDefault();perform(render);}});
 $("function-search").addEventListener("input",listFunctions);
 $("function").addEventListener("change",()=>choose($("function").value));
 $("compose").onclick=()=>perform(async()=>{tex.value=Latexcel.call($("function").value,...args());invalidate();await render();});
 $("compose-formula").onclick=()=>perform(()=>write("function",{name:$("function").value,args:args()}));
 $("read").onclick=()=>perform(async()=>{
   const s=await select();invalidate();
   if(s.imageUrl){tex.value="";const img=document.createElement("img");img.alt=s.alt||"Selected cell image";img.src=s.imageUrl;img.style.maxWidth="100%";preview.replaceChildren(img);say("Existing cell image preview. Source is unchanged.");return;}
   if(typeof s.value!=="string"&&!["number","boolean"].includes(typeof s.value))throw Error("The selected cell does not contain a scalar expression.");
   const raw=String(s.value??"");
   tex.value=Latexcel.decodeLegacyURL(raw)??raw;
   if(!tex.value){preview.replaceChildren();say("Selected cell is empty.");return;}
   await render();
 });
 $("insert-source").onclick=()=>perform(()=>write("source",{tex:Latexcel.sourceText(tex.value)}));
 $("insert-image").onclick=()=>perform(async()=>{if(!result)throw Error("Render the expression first.");const captured=result,density=Number($("density").value);const s=await select(),payload=await LatexcelRenderer.png(captured,density);try{Latexcel.pngPayload(payload);}catch(error){throw Error(error.message+" Try a lower PNG density or export the image.");}await write("png",payload,s);});
 $("consent").onchange=syncButtons;
 $("source-reference").addEventListener("input",syncButtons);
 $("insert-url").onclick=()=>perform(()=>write("external",$("source-reference").value.trim()?{reference:Latexcel.cellReference($("source-reference").value),consent:$("consent").checked}:{tex:Latexcel.renderInput(tex.value),consent:$("consent").checked}));
 $("svg").onclick=()=>perform(async()=>{if(!result)throw Error("Render first.");download(LatexcelRenderer.svgBlob(result),"latexcel-equation.svg");say("SVG export prepared.");});
 $("png").onclick=()=>perform(async()=>{if(!result)throw Error("Render first.");const p=await LatexcelRenderer.png(result,Number($("density").value));const bytes=Uint8Array.from(atob(p.base64),c=>c.charCodeAt(0));download(new Blob([bytes],{type:"image/png"}),"latexcel-equation.png");say("PNG export prepared.");});
 $("version").textContent=Latexcel.version;
 $("function-count").textContent=Latexcel.definitions.length+" functions";
 $("host-badge").textContent=host.label;
 const prefix=host.kind==="excel"?"LATEXCEL.":"LATEXCEL_";
 $("syntax").textContent="Use "+prefix+"NAME(...) in your workbook. External URL functions do not fetch images themselves.";
 for(const group of [...new Set(Latexcel.definitions.map(s=>s.category))]){
   const details=document.createElement("details"),summary=document.createElement("summary");summary.textContent=group;details.append(summary);
   Latexcel.definitions.filter(s=>s.category===group).forEach(s=>{const p=document.createElement("p"),code=document.createElement("code");code.textContent=prefix+s.name+"("+s.args.join(", ")+")";p.append(code,document.createElement("br"),document.createTextNode(s.description));details.append(p);});$("reference").append(details);
 }
 listFunctions();syncButtons();
 retry.onclick=connect;
 if(host.kind==="demo"){
   connectionState("Standalone preview | No workbook connected");
   $("image-hint").textContent="This preview is not connected to a workbook. Install the relevant add-on to insert equations.";
 }else void connect();
 perform(render);
})();
