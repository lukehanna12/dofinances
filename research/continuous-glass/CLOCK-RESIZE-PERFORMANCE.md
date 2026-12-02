# Clock resize performance follow-up

The exact-size reconstruction introduced at 399ea04 created synchronous main-thread stalls during resizing. The first optimization preserves every alpha value, contour, and grid candidate: direct RGBA scan, numeric shared-edge keys, exact AABB-pruned convergence, invariant-hoisted grid generation and byte-bounded exact-size LRU.

The second optimization uses the same contour preparation and pack algorithm in a dedicated module worker on the qualified Mac Chromium backend. A single active request and one latest queued request per word bound work and stale results are discarded. The worker has no GPU access; only the matching current key is installed by the render thread. The packed controls own the geometry; only compact placement metadata is retained on the main thread. Settled geometry and optics are unchanged. On transient frames while a previously unseen size is being prepared, the old 63px reference (with current-size browser alpha coverage) is used if available; otherwise the existing native-clock raster fallback is used. This is deliberately not a claim of lossless optical output on every intermediate resizing frame. A worker failure returns to the synchronous qualified path. The diagnostic query glass-clock-worker=off retains the synchronous path for comparison.

No sampling-density reduction, font-size quantization, tolerance relaxation or optical coefficient changes are introduced. No native font data is shipped or persisted.

## Connected Mac M2 measurements

The same packaged Studio page, Apple hardware WebGPU, Chrome headless, DPR 1, two alternating pairs of 57 CDP viewport resize requests with 20 ms requested spacing. Sync is this optimized algorithm with `glass-clock-worker=off`; worker is the default. These are browser scheduling measurements, not a physical display input-to-photon benchmark. No promise of zero GPU stalls.

| Metric | Sync runs | Worker runs |
|---|---|---|
| Median animation frame gap | 66.6 / 66.7 ms | 16.7 / 16.7 ms |
| P95 animation frame gap | 116.6 / 150 ms | 66.7 / 83.3 ms |
| Maximum gap | 183.4 / 216.7 ms | 83.3 / 83.4 ms |
| Main-thread long tasks | 22 / 19 | 0 / 1 |
| Maximum CTA preparation | 180.2 / 190.7 ms | 2.7 / 8.9 ms |
| Input sweep elapsed | 3527 / 3200 ms | 1548 / 1467 ms |
| Worker builds discarded as obsolete | 0 / 0 | 12 / 13 |

Both worker runs ended on a current-size, non-pending, non-fallback vector at 23.0763 CSS px. Local Studio logo, hover, press, rapid hover, resize and touch smoke passed. The original 399ea04, optimized sync, and shared-packer synchronous qualification have identical maximum field errors at all three headings, and the existing 78 size/density cases passed. The production worker is independently qualified by `run-home-clock-qualification.mjs` against the synchronous prepared GPU words and placements. Run `node research/continuous-glass/run-clock-resize-benchmark.mjs` after `npm run build` and `node scripts/package-studio-previews.mjs dist`.
