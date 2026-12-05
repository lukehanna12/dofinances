import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createHash} from "node:crypto";
import {assetCandidates, handleRequest, siteFolder} from "../edge/router.mjs";

const mock = {
  ASSETS: {fetch:async request => {
    const path = new URL(request.url).pathname;
    const contents = {
      "/_apex/index.html":"<h1>DoFinances</h1>",
      "/_apex/app/index.html":"<h1>Dashboard - DoFinances</h1>",
      "/_apex/app/assets/dashboard.js":"dashboard-script",
      "/_apex/login/index.html":"<h1>Sign in - DoFinances</h1>",
      "/_apex/projects/index.html":"<h1>Projects - DoFinances</h1>",
      "/_apex/assets/app-compiled.js":"compiled-preview",
      "/_apex/assets/site-foundation.css":"--ui-canvas: #000000",
      "/_apex/assets/account-security.css":".panel{background:var(--ui-elevated)}",
      "/_apex/notes/2026/index.html":"<h1>Notes</h1>",
      "/_www/independent.html":"<h1>Independent www page</h1>",
      "/ci-probe/index.html":"<h1>Probe works</h1>",
      "/ci-probe/assets/status.txt":"probe-marker",
    };
    return Object.hasOwn(contents,path)
      ? new Response(contents[path],{status:200,headers:{"Content-Type":path.endsWith(".html")?"text/html":"text/plain"}})
      : new Response("missing",{status:404});
  }},
};
test("host classification keeps studio and service domains separate",()=>{
  assert.equal(siteFolder("dofinances.com"),"_apex");
  assert.equal(siteFolder("www.dofinances.com"),"_www");
  assert.equal(siteFolder("portfolio.dofinances.com"),"portfolio");
  for(const host of ["stu.dofinances.com","pay.dofinances.com","a.b.dofinances.com","evil.com"])
    assert.equal(siteFolder(host),null,host);
});
test("nested pages and static assets map to hostname-specific files",()=>{
  assert.deepEqual(assetCandidates("_apex","/"),["/_apex/index.html"]);
  assert.deepEqual(assetCandidates("_apex","/notes/2026"),["/_apex/notes/2026","/_apex/notes/2026.html","/_apex/notes/2026/index.html"]);
  assert.deepEqual(assetCandidates("portfolio","/assets/site.css"),["/portfolio/assets/site.css"]);
});
test("apex and wildcard pages use the assets binding",async()=>{
  for(const [url,text] of [
    ["https://dofinances.com/","DoFinances"],
    ["https://dofinances.com/notes/2026?sort=desc","Notes"],
    ["https://ci-probe.dofinances.com/","Probe works"],
    ["https://ci-probe.dofinances.com/assets/status.txt","probe-marker"],
  ]){
    const result=await handleRequest(new Request(url),mock);
    assert.equal(result.status,200,url);
    assert.match(await result.text(),new RegExp(text));
  }
});
test("apex /login resolves the built preview without changing hostname",async()=>{
  for(const path of ["/login","/login/"]){
    const response=await handleRequest(new Request("https://dofinances.com"+path),mock);
    assert.equal(response.status,200,path);
    assert.match(await response.text(),/Sign in - DoFinances/);
  }
  const asset=await handleRequest(new Request("https://dofinances.com/assets/app-compiled.js"),mock);
  assert.equal(asset.status,200);
  assert.equal(await asset.text(),"compiled-preview");
});
test("anonymous recovery links receive public dark CSS without exposing protected app assets",async()=>{
  for(const [path,content] of [
    ["/assets/site-foundation.css","--ui-canvas: #000000"],
    ["/assets/account-security.css","var(--ui-elevated)"]]){
    const res=await handleRequest(new Request("https://dofinances.com"+path),mock);
    assert.equal(res.status,200,path);
    assert.ok((await res.text()).includes(content),path);
  }
  const denied=await handleRequest(new Request("https://dofinances.com/app/assets/dashboard.css"),authed);
  assert.equal(denied.status,302);
  assert.equal(denied.headers.get("Location"),"/login");
});
test("www can have independent files or redirect to apex",async()=>{
  const page=await handleRequest(new Request("https://www.dofinances.com/independent.html"),mock);
  assert.equal(page.status,200);
  const redirect=await handleRequest(new Request("https://www.dofinances.com/other?x=1"),mock);
  assert.equal(redirect.status,301);
  assert.equal(redirect.headers.get("location"),"https://dofinances.com/other?x=1");
});
test("deleted and unconfigured pages produce 404",async()=>{
  for(const url of ["https://dofinances.com/removed","https://portfolio.dofinances.com/","https://ci-probe.dofinances.com/removed"]){
    assert.equal((await handleRequest(new Request(url),mock)).status,404,url);
  }
});
test("HEAD and POST are handled safely",async()=>{
  const head=await handleRequest(new Request("https://dofinances.com/",{method:"HEAD"}),mock);
  assert.equal(head.status,200);
  assert.equal(await head.text(),"");
  assert.equal((await handleRequest(new Request("https://dofinances.com/",{method:"POST"}),mock)).status,405);
});
test("shared favicon preserves the exact approved transparent SVG on every Git-managed host",async()=>{
  const svg=await readFile(new URL("../sites/_apex/favicon.svg",import.meta.url));
  assert.equal(createHash("sha256").update(svg).digest("hex"),"56c205096eb9931009032a94fdad94201306a477fc8b13d056ceb71115d6e120");
  assert.doesNotMatch(svg.toString(),/#b7b9be|<image\b/i);
  const seen=[];
  const env={ASSETS:{fetch:async req=>{
    seen.push(new URL(req.url).pathname);
    return new Response(svg,{headers:{"Content-Type":"image/svg+xml"}});
  }}};
  for(const host of ["dofinances.com","www.dofinances.com","ci-probe.dofinances.com"]){
    const url="https://"+host+"/favicon.svg";
    const res=await handleRequest(new Request(url),env);
    assert.equal(res.status,200);
    assert.equal(res.headers.get("Content-Type"),"image/svg+xml");
    assert.deepEqual(Buffer.from(await res.arrayBuffer()),svg);
    const head=await handleRequest(new Request(url,{method:"HEAD"}),env);
    assert.equal(head.status,200);
    assert.equal(await head.text(),"");
    const legacy=await handleRequest(new Request("https://"+host+"/favicon.ico"),env);
    assert.equal(legacy.status,302);
    assert.equal(legacy.headers.get("Location"),"/favicon.svg");
  }
  assert.equal(seen.length,6);
  assert.ok(seen.every(x=>x==="/_apex/favicon.svg"));
  for(const host of ["stu.dofinances.com","pay.dofinances.com","evil.com"]){
    assert.equal((await handleRequest(new Request("https://"+host+"/favicon.svg"),env)).status,404);
  }
  assert.equal(seen.length,6);
});
test("repository includes initial Git-owned homepage files",async()=>{
  const html=await readFile(new URL("../sites/_apex/index.html",import.meta.url),"utf8");
  assert.match(html,/DoFinances/);
});

const VALID_TOKEN="A".repeat(43);
const authed={
  ...mock,
  AUTH_STORE:{idFromName:()=>({}),get:()=>({
    session:async token=>token===VALID_TOKEN?{id:"user-test",email:"account@example.invalid"}:null,
  })},
};
test("protected dashboard redirects unauthenticated visitors to /login",async()=>{
  for(const pathname of ["/app","/app/","/dashboard","/app/assets/dashboard.js"]){
    const response=await handleRequest(new Request("https://dofinances.com"+pathname),authed);
    assert.equal(response.status,302,pathname);
    assert.equal(response.headers.get("Location"),"/login");
    assert.equal(response.headers.get("Cache-Control"),"no-store");
  }
});
test("a valid session serves app HTML and assets privately",async()=>{
  for(const [path,word] of [["/app","Dashboard"],["/dashboard","Dashboard"],["/app/assets/dashboard.js","dashboard-script"]]){
    const response=await handleRequest(new Request("https://dofinances.com"+path,{
      headers:{"Cookie":"__Host-dofinances_session="+VALID_TOKEN},
    }),authed);
    assert.equal(response.status,200,path);
    assert.match(await response.text(),new RegExp(word));
    assert.equal(response.headers.get("Cache-Control"),"no-store");
  }
});
test("nested workspace pages remain authenticated and serve the same app document",async()=>{
  const routes=["/app/dashboard","/app/projects","/app/settings","/app/account",
    "/app/colosseum","/app/colosseum/readme","/app/colosseum/utilities","/app/colosseum/capabilities","/app/colosseum/collections",
    "/app/colosseum/providers","/app/colosseum/permissions",
    "/app/colosseum/diagnostics","/app/colosseum/settings",
    "/app/apple-hig-reader","/app/apple-hig-reader/readme","/app/apple-hig-reader/overview"];
  for(const path of routes){
    const unauthenticated=await handleRequest(
      new Request("https://dofinances.com"+path),authed);
    assert.equal(unauthenticated.status,302,path);
    assert.equal(unauthenticated.headers.get("Location"),"/login",path);
    const authenticated=await handleRequest(new Request("https://dofinances.com"+path,{
      headers:{"Cookie":"__Host-dofinances_session="+VALID_TOKEN},
    }),authed);
    assert.equal(authenticated.status,200,path);
    assert.match(await authenticated.text(),/Dashboard/);
    assert.equal(authenticated.headers.get("Cache-Control"),"no-store");
    assert.equal(authenticated.headers.get("Vary"),"Cookie");
    assert.equal(authenticated.headers.get("X-Frame-Options"),"DENY");
  }
  const unknown=await handleRequest(new Request("https://dofinances.com/app/colosseum/missing",{
    headers:{"Cookie":"__Host-dofinances_session="+VALID_TOKEN},
  }),authed);
  assert.equal(unknown.status,404);
});
test("www login and app routes redirect to canonical apex",async()=>{
  for(const path of ["/login","/app","/api/auth/me"]){
    const response=await handleRequest(new Request("https://www.dofinances.com"+path),mock);
    assert.equal(response.status,301,path);
    assert.equal(response.headers.get("Location"),"https://dofinances.com"+path);
  }
});
test("auth endpoints fail closed and reject cross-origin mutations",async()=>{
  assert.equal((await handleRequest(new Request("https://dofinances.com/api/auth/me"),mock)).status,503);
  const denial=await handleRequest(new Request("https://dofinances.com/api/auth/signup",{
    method:"POST",headers:{"Origin":"https://evil.example","Content-Type":"application/json"},
    body:JSON.stringify({email:"x@example.com",password:"examplepassword"}),
  }),{...mock,AUTH_STORE:{idFromName:()=>({}),get:()=>({})}});
  assert.equal(denial.status,403);
});

test("Colosseum owner endpoints fail closed if session or Access configuration is missing",async()=>{
  const missing=await handleRequest(new Request("https://dofinances.com/api/colosseum/status"),mock);
  assert.equal(missing.status,401);
  const valid=new Request("https://dofinances.com/api/colosseum/status",{
    headers:{"Cookie":"__Host-dofinances_session="+VALID_TOKEN}});
  const unconfigured=await handleRequest(valid,authed);
  assert.equal(unconfigured.status,503);
  assert.equal((await unconfigured.json()).error,"Colosseum owner authentication is not configured.");
  const forbidden=await handleRequest(new Request("https://dofinances.com/api/colosseum/connect",{
    method:"POST",headers:{"Cookie":"__Host-dofinances_session="+VALID_TOKEN,
      "Origin":"https://evil.invalid"}}),authed);
  assert.equal(forbidden.status,403);
  const method=await handleRequest(new Request("https://dofinances.com/api/colosseum/status",{
    method:"POST",headers:{"Cookie":"__Host-dofinances_session="+VALID_TOKEN}}),authed);
  assert.equal(method.status,405);
  const other=await handleRequest(new Request("https://dofinances.com/api/colosseum/dangerous",{
    headers:{"Cookie":"__Host-dofinances_session="+VALID_TOKEN}}),authed);
  assert.equal(other.status,404,"unimplemented administrative operations cannot be invoked");
  const redirect=await handleRequest(new Request("https://www.dofinances.com/api/colosseum/connect"),mock);
  assert.equal(redirect.status,301);
});


test("Colosseum catalog API does not expose mutation access without site sign-in",async()=>{
  const req=new Request("https://dofinances.com/api/colosseum/catalog/add",{
    method:"POST",headers:{"Content-Type":"application/json","Origin":"https://dofinances.com"},body:'{"uid":"0001cc"}'
  });
  const result=await handleRequest(req,mock);
  assert.equal(result.status,401);
});
test("Colosseum catalog API rejects an invalid origin before calling the router",async()=>{
  const req=new Request("https://dofinances.com/api/colosseum/catalog/remove",{
    method:"POST",headers:{"Content-Type":"application/json","Origin":"https://untrusted.invalid",
      "Cookie":"__Host-dofinances_session="+VALID_TOKEN},body:'{"uid":"0001cc"}'
  });
  const result=await handleRequest(req,authed);
  assert.equal(result.status,403);
});
test("DoFinances catalog proxy does not accept unrecognized operation paths",async()=>{
  const req=new Request("https://dofinances.com/api/colosseum/catalog/escalate",{
    method:"POST",headers:{"Content-Type":"application/json"},body:"{}"
  });
  const result=await handleRequest(req,mock);
  assert.equal(result.status,404);
});

test("Retired LaTeXceL subdomain no longer serves the hosted add-in",async()=>{
  for(const path of ["/","/taskpane.html","/manifest.xml","/functions.js","/functions.json","/help.html","/logo.svg"]){
    const r=await handleRequest(new Request("https://latexcel.dofinances.com"+path),mock);
    assert.equal(r.status,404,path);
  }
  const r=await handleRequest(new Request("https://dofinances.com/"),mock);
  assert.equal(r.status,200);
  assert.equal(r.headers.get("Cache-Control"),"no-store");
});

test("HTTP is redirected before static assets or account APIs are reached",async()=>{
 for(const path of ["/","/projects?mobile=1","/api/auth/me"]){
  const res=await handleRequest(new Request("http://dofinances.com"+path),{});
  assert.equal(res.status,308);
  assert.equal(res.headers.get("Location"),"https://dofinances.com"+path);
 }
 const secure=await handleRequest(new Request("https://dofinances.com/"),mock);
 assert.equal(secure.headers.get("Strict-Transport-Security"),"max-age=31536000");
});


test("Only content-matched public project icon revisions receive immutable caching",async()=>{
 const {PROJECT_ICON_REVISIONS}=await import("../sites/_apex/assets/project-icon-revisions.js");
 const name="apple-higs-reader.v4",revision=PROJECT_ICON_REVISIONS[name];
 const svg=await readFile(new URL("../sites/_apex/assets/project-icons/"+name+".svg",import.meta.url),"utf8");
 assert.equal(createHash("sha256").update(svg).digest("hex"),revision);
 const env={ASSETS:{fetch:async()=>new Response(svg,{headers:{"Content-Type":"image/svg+xml","Cache-Control":"public, max-age=0, must-revalidate"}})}};
 const url="https://dofinances.com/assets/project-icons/"+name+".svg";
 for(const [suffix,immutable] of [["?v="+revision,true],["",false],["?v=old",false],["?v="+revision+"&v=old",false]]){
  const response=await handleRequest(new Request(url+suffix),env);
  assert.equal(response.status,200);
  assert.equal(response.headers.get("Cache-Control").includes("immutable"),immutable);
  assert.equal(await response.text(),svg);
 }
 const html=await handleRequest(new Request("https://dofinances.com/"),env);
 assert.equal(html.headers.get("Cache-Control"),"no-store");
});

test("allowlisted public project paths serve the shared shell, not unknown or cross-host routes",async()=>{
 for(const path of ["/projects/bootscript","/projects/apple-higs-reader","/projects/coe/"]){
  const response=await handleRequest(new Request("https://dofinances.com"+path),mock);
  assert.equal(response.status,200,path);assert.match(await response.text(),/Projects - DoFinances/);
 }
 for(const path of ["/projects/unknown","/projects/bootscript/private","/projects/bootscript.js"]){
  assert.equal((await handleRequest(new Request("https://dofinances.com"+path),mock)).status,404,path);
 }
 assert.equal((await handleRequest(new Request("https://ci-probe.dofinances.com/projects/bootscript"),mock)).status,404);
});
