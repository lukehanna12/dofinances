#!/usr/bin/env bash
set -euo pipefail
test -s dist/index.html
test -s dist/404.html
test -s dist/_routes.json
test ! -e dist/login/index.html
test ! -e dist/projects/index.html
grep -Fq 'await fetch' src/components/Auth3.jsx
test -s sites/_apex/app/index.html
test -s sites/_apex/assets/site-foundation.css
test -s sites/_apex/assets/account-security.css
grep -Fq -- '--ui-canvas: #171717' sites/_apex/assets/site-foundation.css
# Shared font tokens live in the persistent apex shell; login
# bundle owns only its scoped card styles, not the site foundation.
grep -R -Fq -- '.auth3-root' dist/assets
test -s sites/_apex/app/assets/dashboard.js
test -s sites/_apex/app/assets/workspace-scroll.js
grep -Fq 'id="workspace-scroll"' sites/_apex/app/index.html
grep -Fq '© 2026 DoFinances' sites/_apex/app/index.html
grep -Fq 'https://send.api.mailtrap.io/api/send' edge/auth-mail.mjs
if grep -Fq 'api.sendgrid.com' edge/auth-mail.mjs; then
  echo "Unexpected forbidden content" >&2
  exit 1
else
  test "$?" = 1
fi
grep -Fq 'Sign in | DoFinances' dist/index.html
test -d dist/assets
test -s dist/assets/public-login-manifest.json
