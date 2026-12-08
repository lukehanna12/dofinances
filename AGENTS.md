# DoFinances engineering instructions

## CI/CD

Read [docs/ci.md](docs/ci.md) before changing CI, introducing a test, or changing a deployment package.

- Put ordinary Node tests in `tests/*.test.mjs`; `npm run check` discovers them.
- Put independent browser fixtures in `scripts/verify-<name>-browser.mjs`; they are automatically discovered. If they require the built login distribution, register the stage in `scripts/ci/suites.mjs`.
- Register new live browser targets in `scripts/ci/suites.mjs`, with a measured or conservative duration estimate. Add detail viewports in `scripts/ci/detail-cases.mjs` only; these are automatically scheduled. Live HTTP probes in `scripts/ci/http/*.sh` are automatically discovered.
- Keep tests mandatory, independently reproducible, and free from ordering dependencies. Do not disable GPU qualification, weaken assertions, add blanket retries, or skip coverage to improve timing.
- Use `node scripts/ci/run.mjs plan` to review scheduling. Rebalance from successful run timings, not speculative estimates. Keep GPU-heavy processes serial within a runner.
- Keep deployment commands, environment restrictions, and qualified LP26 verification intact. Test before deploying; deploy the exact staged artifacts rather than installing or rebuilding in deployment jobs.
