import test from "node:test";
import assert from "node:assert/strict";
import {providerIdentity,matchesPublication,publicationFingerprint} from "../scripts/ci/publication-evidence.mjs";
import {readFileSync,mkdtempSync,cpSync,mkdirSync,rmSync,writeFileSync} from "node:fs";
import {join} from "node:path";
import {tmpdir} from "node:os";
const id="497f6eca-6276-4993-bfeb-53cbbbba6f08",version="023e105f-2a42-4f8b-a1c1-73f6a2a30c0f",commit="a".repeat(40),digest="b".repeat(64),fingerprint="c".repeat(64);
test("provider retention requires canonical production Pages or one active 100% Worker version",()=>{
 assert.equal(providerIdentity("studio",{canonical_deployment:{id,environment:"preview"}}),null);
 assert.deepEqual(providerIdentity("studio",{canonical_deployment:{id,environment:"production"}}),{deploymentId:id,versionId:id});
 assert.deepEqual(providerIdentity("apex",{deployments:[{id,versions:[{version_id:version,percentage:100}]}]}),{deploymentId:id,versionId:version});
 assert.equal(providerIdentity("apex",{deployments:[{id,versions:[{version_id:version,percentage:50},{version_id:id,percentage:50}]}]}),null);
});
test("retention requires fresh matching publication evidence from successful trusted main run",()=>{
 const marker={schema:1,origin:"apex",commit,digest,files:42};
 const candidate={...marker,commit:"d".repeat(40)},provider={deploymentId:id,versionId:version};
 const run={id:123,run_attempt:1,head_sha:commit,head_branch:"main",event:"push",conclusion:"success"};
 const receipt={schema:1,origin:"apex",mode:"published",marker,provider,commit,runId:"123",runAttempt:1,fingerprint};
 assert.equal(matchesPublication(receipt,run,candidate,fingerprint,provider),true);
 for(const changed of [{...receipt,mode:"retained"},{...receipt,fingerprint:"e".repeat(64)},{...receipt,runAttempt:2},{...receipt,marker:{...marker,digest:"f".repeat(64)}}])assert.equal(matchesPublication(changed,run,candidate,fingerprint,provider),false);
 for(const changed of [{...run,conclusion:"failure"},{...run,head_branch:"feature"},{...run,head_sha:candidate.commit},{...run,event:"pull_request"}])assert.equal(matchesPublication(receipt,changed,candidate,fingerprint,provider),false);
 assert.equal(matchesPublication(receipt,run,candidate,fingerprint,{...provider,versionId:id}),false);
 assert.equal(matchesPublication(receipt,run,candidate,null,provider),false);
});
test("Studio full artifact identity excludes only generated marker; unknown Pages function invalidates retention",t=>{
 const root=mkdtempSync(join(tmpdir(),"ci-publish-"));t.after(()=>rmSync(root,{recursive:true,force:true}));
 for(const p of ["package.json","package-lock.json",".github/workflows/site.yml","scripts/ci/publication-evidence.mjs","scripts/ci/release-evidence.mjs","functions/login.js"]){
  mkdirSync(join(root,p,".."),{recursive:true});cpSync(new URL("../"+p,import.meta.url),join(root,p));
 }
 mkdirSync(join(root,"dist"));writeFileSync(join(root,"dist/index.html"),"site");writeFileSync(join(root,"dist/ci-release.json"),"old");
 const fingerprint=publicationFingerprint(root,"studio");assert.match(fingerprint,/^[a-f0-9]{64}$/);
 writeFileSync(join(root,"dist/ci-release.json"),"new");assert.equal(publicationFingerprint(root,"studio"),fingerprint);
 writeFileSync(join(root,"dist/index.html"),"different");assert.notEqual(publicationFingerprint(root,"studio"),fingerprint);
 writeFileSync(join(root,"functions/new.js"),"export const x=1;");assert.equal(publicationFingerprint(root,"studio"),null);
});
