// Selective publication never substitutes a test pass. It avoids publishing
// byte-identical, previously qualified deploy inputs only when the provider
// independently confirms the same production deployment is still active.
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
import {readFileSync,writeFileSync,appendFileSync,mkdirSync,rmSync} from "node:fs";
import {join,resolve} from "node:path";
import {tmpdir} from "node:os";
import {mkdtempSync} from "node:fs";
import {pathToFileURL} from "node:url";
import {artifactInventory,verifyRelease,validateRelease,waitForRelease} from "./release-evidence.mjs";
const HEX=/^[a-f0-9]{64}$/,SHA=/^[a-f0-9]{40}$/,UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const hash=x=>createHash("sha256").update(x).digest("hex");
const urls={studio:"https://stu.dofinances.com/",apex:"https://dofinances.com/"};
const paths={studio:"pages/projects/dofinances-studio",apex:"workers/scripts/dofinances-host-router/deployments"};
// This is an admission guard, not a path-based guess. The reviewed code
// closure contains only the checked edge modules, local asset modules and
// the single standalone wallpaper module. Unknown/new code forces publication.
const edgeAudit={
 "edge/auth-core.mjs":"7e2f0d6543fa9ca6366ef1d801aec6dfc322db82",
 "edge/auth-federation-routes.mjs":"d6d9850faf6f780e8ed9fc2a70cf698d1a8acf9a",
 "edge/auth-federation.mjs":"d72824e20afa41972cc79d588d97c4d29226e37e",
 "edge/auth-mail.mjs":"a10d0ca313a673b78d1aced4cb81e5392b0cd483",
 "edge/auth-mfa.mjs":"ccdcaae266f10a088a101c3b3fc7566b5d6d1d4c",
 "edge/auth-store-federated.mjs":"24186c05df525f9e0a4b5ab9b68c56e63603ab2d",
 "edge/auth-store-projects.mjs":"b31a8281ab2ba9ffcd22ca7e6b88a3b8f1156e69",
 "edge/auth-store-secure.mjs":"a72234f49a0fa66876c361f05cf9933bd8287477",
 "edge/auth-store.mjs":"b85bca92713c2a6e093bdb359fce9b6efcf51f8f",
 "edge/cloudflare-connection.mjs":"b7923adfa499eb93a96509cb4c0b89cddafd2c8b",
 "edge/colosseum-owner.mjs":"08ba9eb6e2c70f015c979a977d8fb9929b89b65d",
 "edge/pages.mjs":"0f4d371af2cb8acfd6f94f1ab6ea44b4072798e4",
 "edge/project-api.mjs":"1246a7b8b4f56ed26c3c9a824a3b9111ca3a2c45",
 "edge/project-artwork.mjs":"c6a84ae67d51ea9743d10fd9d66e1b3855dc9c7f",
 "edge/project-files.mjs":"c5b46443f81556c051bc6820f1391113c10f5e8d",
 "edge/project-preview-catalog.mjs":"c8240762d03adc30c918031d7789297a5ec710a0",
 "edge/project-readme.mjs":"f56f7ce758cd9a6e4e2c829f7921cee5f2f49622",
 "edge/router.mjs":"dee4a2acbac851eb61e47f5f9c0e87d28df1a575",
 "edge/studio-grants.mjs":"39ba25a8f318231b29a2b28560a5374e72559dd6",
 "edge/worker.mjs":"25eb71c564537b891e18fbcbbcfec44290a4249f",
 "edge/wrangler.jsonc":"2ddfdf1ee45ae95a87f72b4b27b32b8664f8e226"
};
const externalAudit={
 "studio/previews/canvas-wallpapers.js":"71f53dc1a3426a9150ea6f320f375831ca5c2640",
 "sites/_apex/assets/public-projects-catalog.js":"444e49bead3667fe2000c749cfb0fe246cb4348d",
 "sites/_apex/app/assets/workspace-wallpapers.js":"1caa6280e83fb43664ea4a48159a4c89526ab141",
 "sites/_apex/assets/project-icon-revisions.js":"538d06f22d92c28d4bc8f38e8008910188ba43e7",
 "sites/_apex/assets/public-projects-title.js":"8ab80f6e6b3236d6efff51a266292969c1b8da4c"
};
const pagesAudit={"functions/login.js":"4f5497b79241e8a5dc9165a50f9809c1f0800fc1"};
const gitBlob=bytes=>createHash("sha1").update("blob "+bytes.length+"\0").update(bytes).digest("hex");
function auditDirectory(root,dir,audit,exclude=[]){
 const inventory=artifactInventory(join(root,dir)).entries.filter(([p])=>!exclude.includes(p));
 const actual=inventory.map(([p])=>dir+"/"+p).sort(),expected=Object.keys(audit).sort();
 if(JSON.stringify(actual)!==JSON.stringify(expected))return false;
 return expected.every(path=>gitBlob(readFileSync(join(root,path)))===audit[path]);
}
export function publicationFingerprint(root,origin){
 if(!Object.hasOwn(urls,origin))throw Error("Unknown publication origin");
 const common=["package.json","package-lock.json",".github/workflows/site.yml","scripts/ci/publication-evidence.mjs","scripts/ci/release-evidence.mjs"];
 let assets,code;
 if(origin==="studio"){
  if(!auditDirectory(root,"functions",pagesAudit))return null;
  assets=artifactInventory(join(root,"dist")).entries;
  code=Object.keys(pagesAudit);
 }else{
  if(!auditDirectory(root,"edge",edgeAudit,["README.md"]))return null;
  if(!Object.entries(externalAudit).every(([p,blob])=>gitBlob(readFileSync(join(root,p)))===blob))return null;
  assets=artifactInventory(join(root,"sites")).entries.filter(([p])=>p!=="_apex/ci-release.json");
  code=[...Object.keys(edgeAudit),...Object.keys(externalAudit)];
 }
 const sources=[...new Set([...common,...code])].sort().map(p=>[p,hash(readFileSync(join(root,p)))]);
 return hash(JSON.stringify(["dofinances-publication-v1",origin,process.version,"wrangler@4.173.1",assets,sources]));
}
export function providerIdentity(origin,result){
 if(origin==="studio"){
  const d=result?.canonical_deployment;
  return UUID.test(d?.id||"")&&d.environment==="production"?{deploymentId:d.id,versionId:d.id}:null;
 }
 const d=result?.deployments?.[0],versions=d?.versions;
 return UUID.test(d?.id||"")&&versions?.length===1&&versions[0].percentage===100&&UUID.test(versions[0].version_id||"")?{deploymentId:d.id,versionId:versions[0].version_id}:null;
}
async function provider(origin,{fetcher=fetch,token=process.env.CF_TOKEN,account=process.env.CF_ACCOUNT_ID}={}){
 if(!token||!/^[a-f0-9]{32}$/i.test(account||""))return null;
 try{
  const r=await fetcher("https://api.cloudflare.com/client/v4/accounts/"+account+"/"+paths[origin],{headers:{Authorization:"Bearer "+token},signal:AbortSignal.timeout(8000)});
  if(!r.ok)return null;
  const body=await r.json();
  return body.success===true?providerIdentity(origin,body.result):null;
 }catch{return null;}
}
const sameProvider=(a,b)=>!!a&&!!b&&a.deploymentId===b.deploymentId&&a.versionId===b.versionId;
export function matchesPublication(receipt,run,candidate,fingerprint,identity){
 if(!HEX.test(fingerprint||"")||!receipt||receipt.schema!==1||receipt.mode!=="published"||receipt.origin!==candidate.origin||receipt.fingerprint!==fingerprint||!sameProvider(receipt.provider,identity))return false;
 if(run?.conclusion!=="success"||run.head_branch!=="main"||!["push","workflow_dispatch"].includes(run.event)||String(run.id)!==receipt.runId||run.run_attempt!==receipt.runAttempt||run.head_sha!==receipt.commit)return false;
 try{validateRelease(receipt.marker,{origin:candidate.origin,commit:run.head_sha,digest:candidate.digest});return receipt.marker.files===candidate.files;}catch{return false;}
}
function gh(args){return execFileSync("gh",args,{encoding:"utf8",timeout:10000,maxBuffer:4*1024*1024,stdio:["ignore","pipe","ignore"]});}
async function findRetained(origin,candidate,fingerprint,identity){
 if(!fingerprint||!identity||!process.env.GH_TOKEN||!process.env.GITHUB_REPOSITORY)return null;
 const repo=process.env.GITHUB_REPOSITORY,dir=mkdtempSync(join(tmpdir(),"publication-evidence-"));
 try{
  const runs=JSON.parse(gh(["api","repos/"+repo+"/actions/workflows/site.yml/runs?branch=main&status=success&per_page=5"])).workflow_runs;
  for(const run of runs||[]){
   if(run.head_repository?.full_name!==repo||!Number.isSafeInteger(run.id)||String(run.id)===process.env.GITHUB_RUN_ID||!Number.isInteger(run.run_attempt))continue;
   const name="ci-publication-"+origin+"-attempt-"+run.run_attempt;
   const dest=join(dir,String(run.id));
   try{
    gh(["run","download",String(run.id),"--repo",repo,"--name",name,"--dir",dest]);
    const receipt=JSON.parse(readFileSync(join(dest,"publication.json"),"utf8"));
    if(!matchesPublication(receipt,run,candidate,fingerprint,identity))continue;
    await waitForRelease(urls[origin],receipt.marker,{attempts:1});
    if(sameProvider(identity,await provider(origin)))return receipt;
   }catch{}
  }
 }catch{}finally{rmSync(dir,{recursive:true,force:true});}
 return null;
}
function output(values){for(const [key,value] of Object.entries(values)){if(typeof value!=="string"||/[\r\n]/.test(value))throw Error("Invalid output "+key);appendFileSync(process.env.GITHUB_OUTPUT,key+"="+value+"\n");}}
async function main(){
 const [mode,origin,directory]=process.argv.slice(2),root=process.cwd(),commit=process.env.GITHUB_SHA;
 if(!Object.hasOwn(urls,origin)||!SHA.test(commit||"")||!directory)throw Error("Invalid publication request");
 const candidate=verifyRelease(join(root,origin==="studio"?"dist":"sites/_apex"),origin,commit);
 let fingerprint=null;
 try{fingerprint=publicationFingerprint(root,origin);}catch{console.log("CI_PUBLICATION: input closure unavailable; publish normally");}
 const decisionPath=join(directory,"decision.json");
 mkdirSync(directory,{recursive:true});
 if(mode==="decide"){
  const identity=await provider(origin);
  const retained=process.env.CI_FORCE_PUBLISH==="true"?null:await findRetained(origin,candidate,fingerprint,identity);
  const decision={fingerprint,candidate,retained};
  writeFileSync(decisionPath,JSON.stringify(decision));
  output({skip:retained?"true":"false"});
  console.log("CI_PUBLICATION "+JSON.stringify({origin,mode:retained?"retained":"publish",fingerprint,previousRun:retained?.runId||null}));
 }else if(mode==="finish"){
  const decision=JSON.parse(readFileSync(decisionPath,"utf8"));
  if(decision.candidate.digest!==candidate.digest||decision.fingerprint!==fingerprint)throw Error("Publication inputs changed after decision");
  const retained=decision.retained,marker=retained?retained.marker:candidate;
  await waitForRelease(urls[origin],marker);
  const identity=await provider(origin);
  if(retained&&!sameProvider(identity,retained.provider))throw Error("Retained provider identity drifted");
  // Bind fresh evidence to the version ID returned by the actual deploy
  // action, not merely to an observation of some active provider version.
  const actualVersion=origin==="studio"?process.env.CI_PAGES_DEPLOYMENT_ID:(process.env.CI_WRANGLER_OUTPUT||"").match(/Current Version ID:\s*([a-f0-9-]{36})/i)?.[1];
  if(!retained&&fingerprint&&identity&&actualVersion===identity.versionId){
   const receipt={schema:1,mode:"published",origin,fingerprint,provider:identity,marker,commit,runId:process.env.GITHUB_RUN_ID,runAttempt:Number(process.env.GITHUB_RUN_ATTEMPT)};
   writeFileSync(join(directory,"publication.json"),JSON.stringify(receipt)+"\n");
  }else if(!retained)console.log("CI_PUBLICATION: fresh deployment verified; provider receipt unavailable, future publication will not be skipped");
  output({commit:marker.commit,digest:marker.digest});
  console.log("CI_PUBLICATION "+JSON.stringify({origin,mode:retained?"retained":"published",marker,provider:identity}));
 }else throw Error("Invalid publication action");
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)await main();
