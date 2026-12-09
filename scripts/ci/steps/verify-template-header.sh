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
DOFINANCES_SMOKE_GPU_MODE=offscreen node scripts/verify-live-studio-previews.mjs
DOFINANCES_SMOKE_NO_GPU=1 node scripts/verify-live-studio-previews.mjs
