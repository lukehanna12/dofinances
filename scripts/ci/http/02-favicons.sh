#!/usr/bin/env bash
# Verify shared transparent SVG favicon and preview copies
set -euo pipefail
icon="$(mktemp)"
page="$(mktemp)"
trap 'rm -f "$icon" "$page"' EXIT
for host in dofinances.com www.dofinances.com ci-probe.dofinances.com; do
  curl --retry 3 --retry-all-errors --retry-delay 2 --connect-timeout 8 -fsSL --max-time 20 "https://$host/favicon.svg" -o "$icon"
  cmp sites/_apex/favicon.svg "$icon"
  curl --retry 3 --retry-all-errors --retry-delay 2 --connect-timeout 8 -fsSI --max-time 20 "https://$host/favicon.svg" | grep -i '^content-type: image/svg+xml'
done
for path in / /login /projects /projects/bootscript /projects/apple-higs-reader /reset/ /verify/; do
  curl --retry 3 --retry-all-errors --retry-delay 2 --connect-timeout 8 -fsSL --max-time 20 "https://dofinances.com$path" -o "$page"
  grep -Fq 'href="/favicon.svg"' "$page"
done
for path in /landing-page /canvas; do
  curl --retry 4 --retry-all-errors --retry-delay 2 -fsSL --max-time 25 "https://stu.dofinances.com$path?release=${GITHUB_SHA}" -o "$page"
  grep -Fq 'href="/favicon.svg"' "$page"
done
