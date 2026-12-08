# CI/CD: full coverage, bounded cumulative work

The production workflow is `.github/workflows/site.yml`. It orchestrates the stages below; the executable checks live in scripts, rather than repeated YAML blocks. Manual verification and LP26 update/consumer workflows retain their independent entry points and permissions.

## Dependency graph

```text
Test/build + built login browser checks ───┐
Standalone browser fixture checks ────────┤
                                          ├─ Pages deployment ────┐
                                          └─ apex Worker deployment ┤
                                                                    ├─ HTTP/assets/security
                                                                    └─ five balanced live browser lanes
```

Both pre-deploy jobs must pass before **either** deployment. Production remains limited to non-PR runs on main with DEPLOY_ENABLED=true and the existing production environment. The apex login distribution is saved before Studio packaging replaces dist/. Studio Pages is assembled from the same verified registry installation, archived, checksummed, and downloaded from this run; deployment does not rebuild it. The Worker still packages its persistent shell from the exact login artifact and retains every asset, route, and isolation assertion. Both deployments must succeed before the live checks start. No live matrix lane cancels its siblings when it fails.

## Adding coverage

| Test type | Add it here | Registration |
| --- | --- | --- |
| Unit/contract | tests/*.test.mjs | Automatic, Node test runner |
| Standalone browser | scripts/verify-<name>-browser.mjs | Automatic |
| Built browser | same convention; set stage to built in suites.mjs | Explicit dependency |
| Live browser | script target and scripts/ci/suites.mjs | Explicit target, timeout/retry policy, duration estimate |
| Project detail viewport | scripts/ci/detail-cases.mjs | Automatic case registration and balancing |
| Live HTTP/security | scripts/ci/http/<number>-<name>.sh | Automatic, lexical order |

New fixtures must clean up their own browser/profile/server, assert the real behavior, return nonzero on failure, and avoid fixed delays where a precise readiness condition exists. Use isolated profiles and ports. A test must not require another task in its lane to have executed. Do not couple independent checks into one retry block.

A newly discovered standalone browser fixture must work against source-only checkout and Node 22, without the npm installation or dist artifact. Fixtures that actually need the built assets belong in the built lane. Prefer no new package installs, no new runner for a short test, and no unneeded network requests.

```sh
npm run check
node scripts/ci/run.mjs plan
node scripts/ci/run.mjs local
# after building and packaging login:
node scripts/ci/run.mjs built
# against the deployed sites, GITHUB_SHA identifies the exact revision:
GITHUB_SHA="$(git rev-parse HEAD)" node scripts/ci/run.mjs http
GITHUB_SHA="$(git rev-parse HEAD)" node scripts/ci/run.mjs live 0
```

Use `run.mjs plan` for all lane memberships. The deterministic longest-processing-time-first scheduler places the longest estimated task in the least-loaded lane. Five runner lanes reuse checkouts while never competing for the same software GPU within a runner. A new live test rebalances the schedule automatically. The registry and matrix size are guarded by tests. Increase the lane count only after comparing measured queue/setup overhead, wall time and summed runner duration. Keep the original home and Studio navigation on independent runners.

## Qualification, failure and timing

Every lane runs its entire assigned suite even after a test fails; a persistent failure makes the lane and workflow fail. Individual retries preserve existing retry allowances but no longer re-execute preceding successful tasks. Detail-artwork viewports have their own fresh Chrome process and a second attempt only on explicit Chrome/GPU startup failures, not failed image/coordinate/geometry assertions. Standalone and built browser fixtures, Themes and Canvas permit a second attempt only when Chrome itself fails to publish its DevTools port or exits during launch. Newly discovered fixtures inherit the same policy; use the explicit error prefix `CI_BROWSER_STARTUP:` only for a failure before fixture execution begins. All functional assertions and the real GPU qualification remain mandatory. Offscreen WebGPU still proves actual GPU output, not a synthetic readiness or DOM-only fallback.

The runner emits a grouped log, attempts, duration, and pass/fail table in each GitHub Actions job summary. Use these measured timings for weight updates; keep the actual assertions and GPU evidence fixed. The shell checks are fail-closed, including forbidden-content checks. Their required content/status/byte comparisons are unchanged from the previous workflow.

### Baseline and optimization rationale

The successful site workflow 48172267524 (42ca61c, Dec 8, 2026) took 478 seconds elapsed and 968 summed job-seconds. Test/build took 130s. The slowest live job took 298s, including 102s Studio navigation, 126s fixed-artwork checks and 51s Themes. The combined logo job took 241s. These are observed historical values, not forecasts. The current weights model independent detail cases and split logo/optics targets, updated using the first reorganized run’s per-test durations. The five planned live lanes are roughly 127/123/122/121/122 seconds before runner setup or retries, versus a serial 298-second bottleneck. Pre-build standalone browser fixtures previously took approximately 52 seconds inside the build job. They now overlap the build, and Studio packaging uses the same already-verified package install instead of a duplicate registry install on deployment. Independent retries reduce repeated successful work, especially the expensive logo pairs. Actual cumulative runner time and billed minute rounding depend on runner conditions; fresh browser processes and artifact transfers have overhead. Compare successful exact-commit runs rather than claiming the modeled improvement as an observed result.

Do not optimize by filtering tests by changed paths, removing a viewport, sharing stale results between commits, disabling WebGPU, or making failures advisory. If adding a large test, profile the test itself before increasing concurrency. Use the existing exact same-run artifacts and verified library pin, not a cache for correctness.
