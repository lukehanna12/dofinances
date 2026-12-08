#!/usr/bin/env bash
# Verify Studio pages, Canvas, retired paths and unchanged apex login
set -euo pipefail
origin=https://stu.dofinances.com
body="$(mktemp)"
for page in landing-page; do
  curl --retry 4 --retry-all-errors --retry-delay 2 -fsSL --max-time 25 -H 'Cache-Control: no-cache' "$origin/$page?release=${GITHUB_SHA}" -o "$body"
  grep -Fq 'data-studio-preview="'$page'"' "$body"
  grep -Fq 'id="studio-preview-toggle"' "$body"
  grep -Fq '/assets/studio-preview.js' "$body"
  grep -Fq 'id="cta6-mosaic"' "$body"
  if grep -Fq 'href="/svg-editor/' "$body"; then
    echo "Unexpected forbidden content" >&2
    exit 1
  else
    test "$?" = 1
  fi
done
curl --retry 4 --retry-all-errors --retry-delay 2 -fsSL --max-time 25 "$origin/project-template?release=${GITHUB_SHA}" -o "$body"
grep -Fq '<title>Project Template | DoFinances</title>' "$body"
grep -Fq 'id="cta6-mosaic"' "$body"
curl --retry 4 --retry-all-errors --retry-delay 2 -fsSL --max-time 25 "$origin/themes?release=${GITHUB_SHA}" -o "$body"
grep -Fq '<title>Themes | DoFinances</title>' "$body"
grep -Fq 'id="cta6-mosaic"' "$body"
grep -Fq '<a href="/themes">Themes</a>' "$body"
curl --retry 4 --retry-all-errors --retry-delay 2 -fsSL --max-time 25 "$origin/canvas?release=${GITHUB_SHA}" -o "$body"
grep -Fq 'data-studio-canvas="true"' "$body"
grep -Fq 'id="studio-mosaic-drawer"' "$body"
grep -Fq 'id="studio-mosaic-toggle"' "$body"
grep -Fq '/assets/mosaic-lab.js' "$body"
grep -Fq '/assets/canvas-controls.css' "$body"
curl -fsSL --max-time 25 "$origin/landing-page?release=${GITHUB_SHA}" -o "$body"
if grep -Fq 'id="studio-mosaic-drawer"' "$body"; then
  echo "Unexpected forbidden content" >&2
  exit 1
else
  test "$?" = 1
fi
if grep -Fq '/assets/mosaic-lab.js' "$body"; then
  echo "Unexpected forbidden content" >&2
  exit 1
else
  test "$?" = 1
fi
for route in /project-example /project-example/ /project-example.html /app/ /gallery/ /gallery/assets/gallery.js /projects /jo-nah/ /unknown-studio-page /svg-editor /svg-editor/ /svg-editor/index.html /svg-editor/accept /svg-editor/config.js /svg-editor/js/page.js /svg-editor/js/svgo-worker.js /svg-editor/sw.js /svg-editor/LICENSE.md; do
  # Pages may retain a canonical slash/index redirect. Verify the
  # final resource is absent, not merely its first redirect status.
  code="$(curl --location --max-redirs 3 --retry 3 --retry-delay 2 -sS --max-time 20 -w '%{http_code}' -o /dev/null "$origin$route?release=${GITHUB_SHA}")"
  echo "Retired Studio $route -> HTTP $code"
  test "$code" = 404
done
for asset in /assets/studio-preview.js /assets/studio-preview.css /assets/public-projects-entry.js /assets/home-dashboard/dashboard-gpu-renderer.js /assets/project-art/bootscript-holsoe-still-life.v1.webp; do
  curl --retry 3 --retry-delay 2 -fsSL --max-time 20 "$origin$asset" -o /dev/null
done
rm "$body"
for url in https://dofinances.com/login https://dofinances.com/login/; do
  body="$(mktemp)"
  code="$(curl --retry 3 --retry-delay 2 -fsSL --max-time 20 -w '%{http_code}' -o "$body" "$url")"
  echo "$url -> HTTP $code ($(wc -c < "$body") bytes)"
  test "$code" = 200
  grep -Fq '<title>Sign in | DoFinances</title>' "$body"
  grep -Fq 'dofinances-app-shell' "$body"
  grep -Fq 'id="cta6-mosaic"' "$body"
  grep -Fq 'id="public-route-content"' "$body"
  if grep -Fq 'auth3-studio-preview-v1' "$body"; then
    echo "Unexpected forbidden content" >&2
    exit 1
  else
    test "$?" = 1
  fi
  rm "$body"
done
for url in https://stu.dofinances.com/login https://stu.dofinances.com/login/; do
  code="$(curl --retry 3 --retry-delay 2 -sSL --max-time 20 -w '%{http_code}' -o /dev/null "$url")"
  echo "$url -> HTTP $code (expected 404)"
  test "$code" = 404
done
