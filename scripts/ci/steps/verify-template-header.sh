#!/usr/bin/env bash
set -euo pipefail
python3 -u - <<'PY' >/tmp/dofinances-template-http.log 2>&1 &
import os
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from urllib.parse import urlsplit
os.chdir("dist")
class Handler(SimpleHTTPRequestHandler):
    def do_GET(self):
        path=urlsplit(self.path).path
        if path in ("/project-template","/landing-page","/canvas","/themes"):
            self.path=path+".html"
        super().do_GET()
ThreadingHTTPServer(("127.0.0.1",18761),Handler).serve_forever()
PY
server=$!
trap 'kill "$server" 2>/dev/null || true' EXIT
for i in {1..50}; do
 if curl -fsS http://127.0.0.1:18761/project-template >/dev/null 2>&1; then break; fi
 sleep .1
done
export STUDIO_PREVIEW_ORIGIN=http://127.0.0.1:18761
export DOFINANCES_SMOKE_TARGET=template-header
# Reuse the existing per-fixture Chrome-startup-only retry policy.
# Both GPU and CPU checks remain required, on the same exact artifact.
node --input-type=module - <<'JS'
import {liveSuites} from "./scripts/ci/suites.mjs";
import {runTasks} from "./scripts/ci/runner.mjs";
const tasks=["template-header","template-header-cpu"].map(id=>{
 const task=liveSuites.find(t=>t.id===id);
 if(!task||task.retry!=="chrome-startup")throw Error("Missing required template fixture: "+id);
 return task;
});
const results=await runTasks(tasks);
if(results.some(r=>r.status!==0))process.exitCode=1;
JS

# Independent default-streaming checks use the exact same Studio distribution.
node scripts/ci/run.mjs built-studio
