#!/usr/bin/env bash
set -euo pipefail
node scripts/package-studio-previews.mjs dist
npm exec -- vite build --config vite.framecn.config.mjs
test -s dist/assets/framecn/entry.js
node scripts/package-lp26-browser.mjs dist
test ! -e dist/svg-editor
test -s dist/landing-page.html
test ! -e dist/project-example.html
test -s dist/canvas.html
test ! -e dist/app
test ! -e dist/gallery
