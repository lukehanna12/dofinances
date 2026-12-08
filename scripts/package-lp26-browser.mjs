import {cpSync,mkdirSync,writeFileSync} from "node:fs";
import {join,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {verifyInstalledLP26} from "./verify-lp26-dependency.mjs";
export async function packageLP26(output){
 const {dir,...release}=await verifyInstalledLP26();
 const destination=join(resolve(output),"assets/lp26",release.version);
 mkdirSync(destination,{recursive:true});
 cpSync(join(dir,"browser"),destination,{recursive:true});
 writeFileSync(join(destination,"release.json"),JSON.stringify(release,null,2)+"\n");
 return release;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 console.log(JSON.stringify(await packageLP26(process.argv[2]||"dist")));
}
