// Architecture tests inspect the actual executable CI sources even when
// a check moves out of YAML. Do not mistake a shell script for an absent gate.
import {readFileSync,readdirSync} from "node:fs";
import {resolve} from "node:path";
import {root} from "./suites.mjs";
export function readCISource(){
 const files=[".github/workflows/site.yml","scripts/ci/suites.mjs",
  ...["scripts/ci/steps","scripts/ci/http"].flatMap(dir=>readdirSync(resolve(root,dir)).filter(f=>f.endsWith(".sh")).sort().map(f=>dir+"/"+f))];
 return files.map(f=>readFileSync(resolve(root,f),"utf8")).join("\n");
}
