import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
test("CI smoke checks read the whole stream and retry reset connections",()=>{
 const content=readFileSync(new URL("../.github/workflows/site.yml",import.meta.url),"utf8");
 assert.doesNotMatch(content,/curl[^\n]*\| grep -Fq/);
 assert.match(content,/curl --retry 4 --retry-all-errors --retry-delay 2 -fsSL --max-time 20 https:\/\/dofinances\.com\/ \| grep -F 'DoFinances' >\/dev\/null/);
 assert.match(content,/curl --retry 4 --retry-all-errors --retry-delay 2 -fsSL --max-time 20 https:\/\/www\.dofinances\.com\/ \| grep -F 'DoFinances' >\/dev\/null/);
 assert.match(content,/command = \["curl", "--retry", "5", "--retry-all-errors"/);
 assert.doesNotMatch(content,/echo "\$configuration" \| grep -Fq/);
});

test("Both live browser contracts remain required on independent runners",()=>{
 const workflow=readFileSync(new URL("../.github/workflows/site.yml",import.meta.url),"utf8");
 const script=readFileSync(new URL("../scripts/verify-live-studio-previews.mjs",import.meta.url),"utf8");
 assert.match(workflow,/DOFINANCES_SMOKE_TARGET=studio node scripts\/verify-live-studio-previews\.mjs/);
 assert.match(workflow,/smoke-home-browser:[\s\S]*?needs: \[deploy, deploy-host-router\][\s\S]*?runs-on: ubuntu-latest[\s\S]*?DOFINANCES_SMOKE_TARGET=home node scripts\/verify-live-studio-previews\.mjs/);
 assert.doesNotMatch(workflow,/continue-on-error:\s*true/);
 assert.match(script,/if\(!process\.env\.DOFINANCES_SMOKE_TARGET\)execFileSync/);
});
