#!/usr/bin/env bash
set -euo pipefail
mkdir -p sites/_apex/login sites/_apex/projects sites/_apex/assets
cp -R dist/assets/. sites/_apex/assets/
node scripts/promote-studio-landing.mjs sites/_apex
sed -e 's/<body class="public-home" /<body class="public-home" data-public-route="leaving" data-direct-login="true" /' -e 's/<title>DoFinances<\/title>/<title>Sign in | DoFinances<\/title>/' sites/_apex/index.html > sites/_apex/login/index.html
sed -e 's/<body class="public-home" /<body class="public-home" data-public-route="leaving" data-direct-login="true" /' -e 's/<title>DoFinances<\/title>/<title>Projects | DoFinances<\/title>/' sites/_apex/index.html > sites/_apex/projects/index.html
test -s sites/_apex/login/index.html
test -s sites/_apex/projects/index.html
test -s sites/_apex/assets/public-login-manifest.json
test -s sites/_apex/assets/public-projects-entry.js
test -s sites/_apex/assets/public-projects-catalog.js
test -s sites/_apex/assets/project-icons/latexcel.svg
test -s sites/_apex/assets/project-icons/apple-higs-reader.v4.svg
test -s sites/_apex/app/assets/project-icons/apple-higs-reader.v4.svg
cmp sites/_apex/assets/project-icons/apple-higs-reader.v4.svg sites/_apex/app/assets/project-icons/apple-higs-reader.v4.svg
test -s sites/_apex/assets/project-art/terminal-scalars-liquid-symmetry.v3.webp
test -s public/assets/project-art/terminal-scalars-liquid-symmetry.v3.webp
cmp sites/_apex/assets/project-art/terminal-scalars-liquid-symmetry.v3.webp public/assets/project-art/terminal-scalars-liquid-symmetry.v3.webp
test -s public/assets/project-icons/apple-higs-reader.v4.svg
cmp sites/_apex/assets/project-icons/apple-higs-reader.v4.svg public/assets/project-icons/apple-higs-reader.v4.svg
test -s dist/assets/project-art/terminal-scalars-liquid-symmetry.v3.webp
test -s dist/assets/project-art/bootscript-holsoe-still-life.v1.webp
cmp sites/_apex/assets/project-art/bootscript-holsoe-still-life.v1.webp public/assets/project-art/bootscript-holsoe-still-life.v1.webp
test -s dist/assets/project-art/ozoning-board-el-khasne.v1.webp
cmp sites/_apex/assets/project-art/ozoning-board-el-khasne.v1.webp public/assets/project-art/ozoning-board-el-khasne.v1.webp
test -s dist/assets/project-art/liquid-plexiglass-26-rembrandt-storm.v2.webp
cmp sites/_apex/assets/project-art/liquid-plexiglass-26-rembrandt-storm.v2.webp public/assets/project-art/liquid-plexiglass-26-rembrandt-storm.v2.webp
test -s dist/assets/project-art/3d-liquid-glass-cotan-cardo.v2.webp
cmp sites/_apex/assets/project-art/3d-liquid-glass-cotan-cardo.v2.webp public/assets/project-art/3d-liquid-glass-cotan-cardo.v2.webp
test -s dist/assets/project-art/readme-glp-monet-misty-seine-blue.v1.webp
cmp sites/_apex/assets/project-art/readme-glp-monet-misty-seine-blue.v1.webp public/assets/project-art/readme-glp-monet-misty-seine-blue.v1.webp
test -s dist/assets/project-art/chatstore-hiroshige-writing-table.v2.webp
cmp sites/_apex/assets/project-art/chatstore-hiroshige-writing-table.v2.webp public/assets/project-art/chatstore-hiroshige-writing-table.v2.webp
test -s dist/assets/project-art/thin-airbrush-yoshida-nakabusa-river.v1.webp
cmp sites/_apex/assets/project-art/thin-airbrush-yoshida-nakabusa-river.v1.webp public/assets/project-art/thin-airbrush-yoshida-nakabusa-river.v1.webp
test -s sites/_apex/app/assets/project-icons/latexcel.svg
cmp sites/_apex/assets/project-icons/latexcel.svg sites/_apex/app/assets/project-icons/latexcel.svg
test -s sites/_apex/assets/public-projects-controls.js
test -s sites/_apex/assets/home-dashboard/dashboard-glass-geometry.js
test -s sites/_apex/assets/public-projects.css
grep -Fq 'dofinances-app-shell' sites/_apex/login/index.html
grep -Fq 'dofinances-app-shell' sites/_apex/projects/index.html
grep -Fq '<title>Sign in | DoFinances</title>' sites/_apex/login/index.html
grep -Fq '<title>Projects | DoFinances</title>' sites/_apex/projects/index.html
if grep -Fq 'auth3-studio-preview-v1' sites/_apex/login/index.html; then
  echo "Unexpected forbidden content" >&2
  exit 1
else
  test "$?" = 1
fi
