#!/usr/bin/env bash
# Check public HTTPS, Git-managed homepage, studio and wildcard
set -euo pipefail
passed=false
for attempt in 1 2 3 4 5; do
  if curl --retry 4 --retry-all-errors --retry-delay 2 -fsSL --max-time 20 https://dofinances.com/ | grep -F 'DoFinances' >/dev/null &&
     curl --retry 4 --retry-all-errors --retry-delay 2 -fsSL --max-time 20 https://www.dofinances.com/ | grep -F 'DoFinances' >/dev/null &&
     curl -fsSL --max-time 20 https://stu.dofinances.com/ >/dev/null &&
     test "$(curl -sS -o /dev/null -w '%{http_code}' --max-time 20 https://ci-probe.dofinances.com/)" = 404; then
    passed=true
    break
  fi
  sleep 4
done
test "$passed" = true
echo 'Git-managed apex, www, studio and wildcard checks passed'
