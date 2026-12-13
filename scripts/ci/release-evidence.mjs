// Content-addressed release identity. The public marker is only an identity
// receipt; the full local inventory is hashed and verified before publication.
import {createHash} from "node:crypto";
import {lstatSync,readdirSync,readFileSync,writeFileSync,appendFileSync,renameSync,existsSync} from "node:fs";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {setTimeout as delay} from "node:timers/promises";
export const RELEASE_FILE="ci-release.json";
const SHA=/^[a-f0-9]{64}$/;
const COMMIT=/^[a-f0-9]{40}$/;
const hash=value=>createHash("sha256").update(value).digest("hex");
export function artifactInventory(root){
 const entries=[];
 function visit(dir,prefix=""){
  for(const name of readdirSync(dir).sort()){
   const relative=prefix+name,abs=join(dir,name);
   const st=lstatSync(abs);
   if(relative===RELEASE_FILE){if(!st.isFile())throw Error("Non-regular release marker");continue;}
   if(st.isDirectory())visit(abs,relative+"/");
   else if(st.isFile()){
    const bytes=readFileSync(abs);entries.push([relative,bytes.length,hash(bytes)]);
   }else throw Error("Non-regular release artifact: "+relative);
  }
 }
 if(!lstatSync(root).isDirectory())throw Error("Artifact root must be a directory");
 visit(root);
 entries.sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0);
 if(!entries.length)throw Error("Empty release artifact");
 return {files:entries.length,digest:hash(JSON.stringify(["dofinances-static-v1",entries])),entries};
}
export function validateRelease(marker,{origin,commit,digest}){
 if(!["studio","apex"].includes(origin)||!COMMIT.test(commit)||!SHA.test(digest))throw Error("Invalid expected release identity");
 if(!marker||marker.schema!==1||marker.origin!==origin||marker.commit!==commit||marker.digest!==digest||!Number.isInteger(marker.files)||marker.files<1)throw Error("Release identity mismatch: "+JSON.stringify({expected:{origin,commit,digest},observed:marker}));
 return marker;
}
export function stampRelease(root,origin,commit){
 const {files,digest}=artifactInventory(root);
 const marker={schema:1,origin,commit,digest,files};
 validateRelease(marker,{origin,commit,digest});
 const file=join(root,RELEASE_FILE),temp=file+".tmp";
 if(existsSync(temp))throw Error("Unexpected temporary release marker");
 writeFileSync(temp,JSON.stringify(marker)+"\n",{flag:"wx"});renameSync(temp,file);
 return marker;
}
export function verifyRelease(root,origin,commit){
 const inventory=artifactInventory(root),marker=JSON.parse(readFileSync(join(root,RELEASE_FILE),"utf8"));
 validateRelease(marker,{origin,commit,digest:inventory.digest});
 if(marker.files!==inventory.files)throw Error("Release file count mismatch");
 return marker;
}
export async function waitForRelease(url,expected,{attempts=12,intervalMs=2000,fetcher=fetch,pause=delay}={}){
 if(!Number.isInteger(attempts)||attempts<1)throw Error("Invalid release observation budget");
 validateRelease({...expected,schema:1,files:1},expected);
 let last;
 for(let i=0;i<attempts;i++){
  try{
   const target=new URL(RELEASE_FILE,url);target.searchParams.set("release",expected.commit);target.searchParams.set("probe",String(i));
   const response=await fetcher(target,{cache:"no-store",headers:{"Cache-Control":"no-cache"},signal:AbortSignal.timeout(8000)});
   if(!response.ok)throw Error("Release marker HTTP "+response.status);
   return validateRelease(await response.json(),expected);
  }catch(error){last=error;}
  if(i+1<attempts)await pause(intervalMs);
 }
 throw Object.assign(new Error("CI_RELEASE_IDENTITY: "+expected.origin+" did not serve the expected release: "+last?.message,{cause:last}),{kind:"deployment-identity"});
}
async function main(){
 const [action,root,origin]=process.argv.slice(2),commit=process.env.GITHUB_SHA;
 if(action==="stamp"||action==="verify"){
  const result=action==="stamp"?stampRelease(root,origin,commit):verifyRelease(root,origin,commit);
  console.log("CI_RELEASE "+JSON.stringify(result));
  if(process.env.GITHUB_OUTPUT)appendFileSync(process.env.GITHUB_OUTPUT,"digest="+result.digest+"\n");
 }else if(action==="live"||action==="live-once"){
  for(const [origin,url,digest,releaseCommit] of [["studio","https://stu.dofinances.com/",process.env.CI_STUDIO_DIGEST,process.env.CI_STUDIO_COMMIT||commit],["apex","https://dofinances.com/",process.env.CI_APEX_DIGEST,process.env.CI_APEX_COMMIT||commit]]){
   const result=await waitForRelease(url,{origin,commit:releaseCommit,digest},{attempts:action==="live-once"?1:12});
   console.log("CI_LIVE_RELEASE "+JSON.stringify(result));
  }
 }else throw Error("Expected stamp, verify, live, or live-once");
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)await main();
