#!/usr/bin/env bash
set -euo pipefail
mode="${1:-all}"
case "$mode" in
  stream) exec node scripts/ci/run.mjs built-studio ;;
  all|gpu|gpu-geometry|gpu-docking|gpu-search|gpu-notification|cpu) ;;
  *) echo "Unknown template qualification shard: $mode" >&2; exit 2 ;;
esac
export CI_TEMPLATE_SHARD="$mode"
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
ready=false
for i in {1..50}; do
 if curl -fsS http://127.0.0.1:18761/project-template >/dev/null 2>&1; then ready=true; break; fi
 kill -0 "$server" 2>/dev/null || { cat /tmp/dofinances-template-http.log >&2; exit 1; }
 sleep .1
done
if [[ "$ready" != true ]]; then
 cat /tmp/dofinances-template-http.log >&2
 echo "Exact-artifact HTTP server unavailable" >&2
 exit 1
fi
export STUDIO_PREVIEW_ORIGIN=http://127.0.0.1:18761
export DOFINANCES_SMOKE_TARGET=template-header
# Reuse the existing per-fixture Chrome-startup-only retry policy.
# Both GPU and CPU checks remain required, on the same exact artifact.
node --input-type=module - <<'JS'
import {liveSuites} from "./scripts/ci/suites.mjs";
import {runTasks} from "./scripts/ci/runner.mjs";
const shards={geometry:"template-header",docking:"template-header-docking",search:"template-header-search",notification:"template-header-notification"};
const mode=process.env.CI_TEMPLATE_SHARD;
const ids=mode==="cpu"?["template-header-cpu"]:mode==="gpu"?Object.values(shards):mode==="all"?[...Object.values(shards),"template-header-cpu"]:[shards[mode.slice(4)]];
if(ids.some(id=>!id))throw Error("Unknown Template GPU shard "+mode);
const tasks=ids.map(id=>{
 const task=liveSuites.find(t=>t.id===id);
 if(!task||task.retry!=="chrome-startup")throw Error("Missing required template fixture: "+id);
 return task;
});
const results=await runTasks(tasks);
if(results.some(r=>r.status!==0))process.exitCode=1;
JS

# Independent default-streaming checks use the exact same Studio distribution.
if [[ "$mode" == all ]]; then node scripts/ci/run.mjs built-studio; fi
