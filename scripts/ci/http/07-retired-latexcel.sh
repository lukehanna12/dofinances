#!/usr/bin/env bash
# Verify retired LaTeXceL subdomain returns 404
set -euo pipefail
for path in / /taskpane.html /manifest.xml /functions.js /functions.json /help.html /logo.svg; do
  code="$(curl -sS --max-time 20 -o /dev/null -w '%{http_code}' "https://latexcel.dofinances.com$path?retired=${GITHUB_SHA}")"
  test "$code" = 404
done
