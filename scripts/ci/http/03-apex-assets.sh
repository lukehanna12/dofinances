#!/usr/bin/env bash
# Verify public homepage, Sign in link, and isolated rendering assets
set -euo pipefail
home="$(mktemp)"
trap 'rm -f "$home"' EXIT
curl --retry 3 --retry-all-errors --retry-delay 2 --connect-timeout 8 -fsSL --max-time 20 https://dofinances.com/ -o "$home"
grep -Fq 'id="cta6-mosaic"' "$home"
grep -Fq 'id="dashboard-title" data-glass-text="clock-text" data-glass-material="clock-text">DoFinances' "$home"
grep -Fq 'data-public-landing-design="mosaic"' "$home"
grep -Fq 'data-studio-extra-clock="signin" data-public-target="/login"' "$home"
grep -Fq 'public-landing-design.css?v=' "$home"
if grep -Fq 'id="studio-preview-sidebar"' "$home"; then
  echo "Unexpected forbidden content" >&2
  exit 1
else
  test "$?" = 1
fi
if grep -Fq 'id="studio-mosaic-drawer"' "$home"; then
  echo "Unexpected forbidden content" >&2
  exit 1
else
  test "$?" = 1
fi
grep -Fq 'href="/login">Sign in' "$home"
for path in \
  /assets/public-home.css \
  /assets/public-home-menu.js \
  /assets/home-dashboard/dashboard-home.css \
  /assets/home-dashboard/dashboard-home-loader.js \
  /assets/public-projects-entry.js \
  /assets/public-projects-catalog.js \
  /assets/public-projects-controls.js \
  /assets/home-dashboard/dashboard-glass-geometry.js \
  /assets/public-projects.css \
  /assets/project-icons/colosseum-lucide.v2.svg \
  /assets/project-icons/latexcel.svg \
  /assets/project-icons/apple-higs-reader.v4.svg \
  /assets/project-art/liquid-plexiglass-26-rembrandt-storm.v2.webp \
  /assets/project-art/3d-liquid-glass-cotan-cardo.v2.webp \
  /assets/project-art/readme-glp-monet-misty-seine-blue.v1.webp \
  /assets/project-art/chatstore-hiroshige-writing-table.v2.webp \
  /assets/project-art/bootscript-holsoe-still-life.v1.webp \
  /assets/project-art/thin-airbrush-yoshida-nakabusa-river.v1.webp \
  /assets/project-art/terminal-scalars-liquid-symmetry.v3.webp \
  /assets/home-dashboard/dashboard-gpu-renderer.js \
  /assets/home-dashboard/dashboard-mosaic.js \
  /assets/home-dashboard/dashboard-gpu-glass.wgsl \
  /assets/home-dashboard/dashboard-cloud-veiled-colorful-fields.avif; do
  curl --retry 3 --retry-all-errors --retry-delay 2 --connect-timeout 8 -fsSL --max-time 20 "https://dofinances.com$path" -o /dev/null
done
projects_page="$(mktemp)"
curl --retry 3 --retry-all-errors --retry-delay 2 --connect-timeout 8 -fsSL --max-time 20 https://dofinances.com/projects > "$projects_page"
grep -Fq '<title>Projects | DoFinances</title>' "$projects_page"
grep -Fq 'data-direct-login="true"' "$projects_page"
grep -Fq 'dofinances-app-shell' "$projects_page"
rm "$projects_page"
test "$(curl -sS --max-time 20 -o /dev/null -w '%{http_code}' https://dofinances.com/app/assets/dashboard-gpu-renderer.js)" = 302
echo "Public mosaic assets and sign-in navigation verified; private workspace assets remain protected"
