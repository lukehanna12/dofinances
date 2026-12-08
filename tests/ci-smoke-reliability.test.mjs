import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {schedule,liveSuites,liveLanes,localSuites} from "../scripts/ci/suites.mjs";
test("CI smoke checks read the whole stream and retry reset connections",()=>{
 const content=["01-availability","05-wallpapers","06-auth-security"].map(id=>readFileSync(new URL("../scripts/ci/http/"+id+".sh",import.meta.url),"utf8")).join("\n");
 assert.doesNotMatch(content,/curl[^\n]*\| grep -Fq/);
 assert.match(content,/curl --retry 4 --retry-all-errors --retry-delay 2 -fsSL --max-time 20 https:\/\/dofinances\.com\/ \| grep -F 'DoFinances' >\/dev\/null/);
 assert.match(content,/curl --retry 4 --retry-all-errors --retry-delay 2 -fsSL --max-time 20 https:\/\/www\.dofinances\.com\/ \| grep -F 'DoFinances' >\/dev\/null/);
 assert.match(content,/command = \["curl", "--retry", "5", "--retry-all-errors"/);
 assert.doesNotMatch(content,/echo "\$configuration" \| grep -Fq/);
});

test("Both live browser contracts remain required on independent runners",()=>{
 const workflow=readFileSync(new URL("../.github/workflows/site.yml",import.meta.url),"utf8");
 const script=readFileSync(new URL("../scripts/verify-live-studio-previews.mjs",import.meta.url),"utf8");
 const lanes=schedule(liveSuites,liveLanes);
 const studio=lanes.find(l=>l.tasks.some(t=>t.env.DOFINANCES_SMOKE_TARGET==="studio"));
 const apex=lanes.find(l=>l.tasks.some(t=>t.env.DOFINANCES_SMOKE_TARGET==="home"));
 assert.ok(studio&&apex&&studio!==apex);
 assert.match(workflow,/smoke-browser:[\s\S]*?needs: \[deploy, deploy-host-router\][\s\S]*?runs-on: ubuntu-latest[\s\S]*?fail-fast: false[\s\S]*?node scripts\/ci\/run\.mjs live/);
 assert.doesNotMatch(workflow,/continue-on-error:\s*true/);
 assert.match(script,/if\(!process\.env\.DOFINANCES_SMOKE_TARGET\)execFileSync/);
});
