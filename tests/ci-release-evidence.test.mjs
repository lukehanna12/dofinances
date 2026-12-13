import test from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,rmSync,mkdirSync,writeFileSync,symlinkSync,readFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {artifactInventory,stampRelease,verifyRelease,validateRelease,waitForRelease,RELEASE_FILE} from "../scripts/ci/release-evidence.mjs";
const commit="a".repeat(40);
function fixture(t){
 const dir=mkdtempSync(join(tmpdir(),"dofinances-release-"));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 mkdirSync(join(dir,"assets"));writeFileSync(join(dir,"index.html"),"page");writeFileSync(join(dir,"assets","style.css"),"style");
 return dir;
}
test("release fingerprints are deterministic, independent of marker, sensitive to bytes and paths",t=>{
 const dir=fixture(t),before=artifactInventory(dir),marker=stampRelease(dir,"studio",commit);
 assert.equal(marker.digest,before.digest);
 assert.equal(marker.files,2);
 assert.deepEqual(verifyRelease(dir,"studio",commit),marker);
 assert.deepEqual(artifactInventory(dir),before);
 assert.throws(()=>verifyRelease(dir,"studio","b".repeat(40)),/identity mismatch/);
 writeFileSync(join(dir,"assets","style.css"),"changed");
 assert.throws(()=>verifyRelease(dir,"studio",commit),/identity mismatch/);
 assert.notEqual(artifactInventory(dir).digest,before.digest);
});
test("artifact marker and any symlink fail closed",t=>{
 const dir=fixture(t);
 symlinkSync(join(dir,"index.html"),join(dir,"alias"));
 assert.throws(()=>artifactInventory(dir),/Non-regular release artifact/);
 rmSync(join(dir,"alias"));
 symlinkSync(join(dir,"index.html"),join(dir,RELEASE_FILE));
 assert.throws(()=>stampRelease(dir,"studio",commit),/Non-regular release marker/);
 assert.equal(readFileSync(join(dir,"index.html"),"utf8"),"page");
});
test("empty or invalid release identities cannot be admitted",t=>{
 const dir=fixture(t);
 assert.throws(()=>stampRelease(dir,"unknown",commit),/Invalid expected release identity/);
 assert.throws(()=>stampRelease(dir,"apex","missing"),/Invalid expected release identity/);
 const empty=join(dir,"empty");mkdirSync(empty);
 assert.throws(()=>artifactInventory(empty),/Empty release artifact/);
});
test("rollout retries only release visibility and rejects wrong origin, commit or digest",async t=>{
 const marker=stampRelease(fixture(t),"studio",commit);
 const expected={origin:marker.origin,commit:marker.commit,digest:marker.digest};
 assert.throws(()=>validateRelease({...marker,origin:"apex"},expected),/identity mismatch/);
 let calls=0,pauses=0;
 const fetcher=async (url,options)=>{
  assert.equal(url.searchParams.get("release"),commit);
  assert.equal(options.cache,"no-store");calls++;
  return Response.json(calls===1?{...marker,commit:"b".repeat(40)}:marker);
 };
 assert.deepEqual(await waitForRelease("https://example.test/",expected,{fetcher,pause:async()=>{pauses++;},attempts:3}),marker);
 assert.equal(calls,2);assert.equal(pauses,1);
 await assert.rejects(waitForRelease("https://example.test/",expected,{fetcher:async()=>Response.json({...marker,digest:"0".repeat(64)}),attempts:1}),e=>e.kind==="deployment-identity");
});
