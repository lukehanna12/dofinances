#!/usr/bin/env bash
# Verify authentication boundaries and new account security routes
set -euo pipefail
base=https://dofinances.com
check() {
  local method="$1" path="$2" expected="$3"
  local code
  code="$(curl -sS --max-time 20 -o /dev/null -w '%{http_code}' -X "$method" "$base$path")"
  echo "$method $path -> $code (expected $expected)"
  test "$code" = "$expected"
}
check GET /app 302
check GET /api/auth/me 401
check GET /api/auth/mfa/status 401
check GET /verify 200
check GET /reset 200
configuration="$(curl -fsS --max-time 20 "$base/api/auth/config")"
[[ "$configuration" == *'"mfaAvailable":true'* ]]
[[ "$configuration" == *'"emailAvailable":'* ]]
code="$(curl -sS --max-time 20 -o /dev/null -w '%{http_code}' \
  -X POST -H 'Content-Type: application/json' -H 'Origin: https://evil.example' \
  -d '{}' "$base/api/auth/password/forgot")"
test "$code" = 403
code="$(curl -sS --max-time 20 -o /dev/null -w '%{http_code}' \
  -X POST -H 'Content-Type: application/json' -H 'Origin: https://dofinances.com' \
  -d '{"token":"invalid"}' "$base/api/auth/verification/confirm")"
test "$code" = 400
echo "Authentication access boundaries verified; sending is tested separately after email provider activation"
