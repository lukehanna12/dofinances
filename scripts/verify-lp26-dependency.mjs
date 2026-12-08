import assert from "node:assert/strict";
import {readFileSync,existsSync,readdirSync,cpSync,mkdirSync} from "node:fs";
import {createHash} from "node:crypto";
import {resolve,dirname,join} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
export const root=resolve(dirname(fileURLToPath(import.meta.url)),"../studio/lp26");
export async function verifyInstalledLP26({rootDir=root}={}){
 const manifest=JSON.parse(readFileSync(join(rootDir,"package.json"),"utf8"));
 const name="@lukehanna12/liquid-plexiglass-26";
 const dir=join(rootDir,"node_modules",name);
 const pkg=JSON.parse(readFileSync(join(dir,"package.json"),"utf8"));
 const proof=JSON.parse(readFileSync(join(dir,"lp26-qualification.json"),"utf8"));
 const id=pkg.lp26Qualification;
 assert.equal(pkg.name,name);
 assert.equal(pkg.version,manifest.dependencies[name]);
 assert.equal(id.sourceRepository,"lukehanna12/liquid-plexiglass-26");
 assert.match(id.sourceCommit,/^[a-f0-9]{40}$/);
 assert.equal(id.sourceCommit,proof.manifest.sourceCommit);
 assert.equal(id.sourceCommit,proof.receipt.sourceCommit);
 assert.equal(id.workflowRun,proof.receipt.workflowRun);
 assert.equal(id.manifestSHA256,proof.receipt.artifactManifestSHA256);
 assert.equal(id.manifestSHA256,proof.originalManifestSHA256);
 assert.equal(proof.receipt.verification,"source-bound private artifact integrity passed");
 assert.equal(proof.receipt.verifiedArtifactFiles,proof.manifest.files.length);
 assert.deepEqual(proof.receipt.gateScope,["resolution-independence","evidence-consistent-fidelity","public-interface","source-provenance","parity-production","general-maintenance"]);
 const entries=proof.manifest.files.filter(f=>f.path.startsWith("browser/"));
 assert.ok(entries.length>0);
 assert.deepEqual(readdirSync(join(dir,"browser")).sort(),entries.map(e=>e.path.slice(8)).sort());
 for(const e of entries){
  assert.match(e.path,/^browser\/[A-Za-z0-9_-]+\.(?:mjs|wgsl|json)$/);
  const bytes=readFileSync(join(dir,e.path));
  assert.equal(bytes.length,e.bytes);assert.equal(createHash("sha256").update(bytes).digest("hex"),e.sha256);
 }
 const installed=await import(pathToFileURL(join(dir,"web/index.mjs")));
 const browser=await import(pathToFileURL(join(dir,"browser/index.mjs")));
 for(const k of ["Glass","ContinuousScene","glassEffect","render","createCanvasRenderer","prepareVectorPath","nativeClockGlassVibrantLayer"])assert.equal(typeof installed[k],"function",k);
 assert.deepEqual(Object.keys(installed).sort(),Object.keys(browser).sort());
 return {dir,name,version:pkg.version,sourceCommit:id.sourceCommit,workflowRun:id.workflowRun,files:entries.length};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const info=await verifyInstalledLP26();
 console.log(JSON.stringify(info));
}
