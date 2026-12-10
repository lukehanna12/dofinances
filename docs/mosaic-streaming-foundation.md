# Viewport-aware deterministic mosaic: generation foundation

Status: independently tested arrangement and viewport planner; **not wired into the deployed renderer**. Existing Home, Studio, authenticated Dashboard and optical qualification remain unchanged.

## Contracts

- Baseline square: 950/11 CSS px; gap: 13 CSS px; preserve the existing seven-lane vertical fade transfer and row-pitch motion. Track count derives from viewport intersection rather than a fixed 11 columns. Wider viewports may expose additional tracks.
- Desktop center coincides with logical column zero. Mobile center coincides with the gap between columns -1 and 0. The device classification uses explicit phone/tablet platform signals (including iPadOS desktop UA and multitouch), not viewport width or generic touch/coarse pointer. Browser-provided identity can be spoofed; physical hardware cannot be authenticated by these APIs.
- Mobile seam snapping: only when an edge intersects the inner or outer 10% of a square, retain 75% of the scaled inter-track gutter outside the outermost full square on each side, uniformly scale square, gap and pitch by viewportWidth/(2*n*baselinePitch+0.5*baselineGap), bounded to [0.9,1.1], where n is the number of retained tracks on each side. Edges already in the gutter do not trigger scaling. Desktop geometry is unscaled.
- Counter-based 32-bit hashing, independently domain-separated occupancy/quota/ranking/identity. 75% occupancy probability per logical coordinate; deterministic fixed default seed. Resizing, eviction and traversal order never change logical identities.
- Icon quota: stochastic rounding of occupiedCount/3 within each disjoint 3x3 block, absolute count error <1. Choose positions by hash-prioritized maximin separation inside each block. Assign distinct identities from shuffled, disjoint palettes across neighboring blocks. With 15 icons, five palettes of three and oblique block coloring guarantee a minimum Chebyshev separation of four grid coordinates between identical icons.
- The window manager maintains only current contributing descriptors plus the next row's data-only warm descriptors. It does not evaluate new randomness during ordinary within-row animation. Stable logical keys reconcile live resources independently of position, resize, or row recycling. The default cache is bounded to 128 blocks; row cache is bounded to seven current rows plus one prospective row.
- LP26 is deliberately not a dependency of this layer. The consumer should provide real optical footprint guards; pure square intersection is not sufficient for the existing 130% icon emission support, dismissal expansion and shader sample footprint.

## Observed validation

Node tests: 230,400 logical positions, 74.938368% occupied, 33.355535% of occupied positions icon-bearing; 134,592 local icon-pair comparisons, minimum identical-icon Chebyshev separation four. Exact legacy fade equivalence, mobile snap boundaries, desktop classification, signed-coordinate stability, zero-opacity wrap, bounded cache, and resize continuity are asserted.

Run `node --test tests/dashboard-mosaic-stream.test.mjs` and `node scripts/benchmark-mosaic-stream.mjs`. The benchmark is intentionally descriptor-only, not DOM/GPU/frame-presentation timing.

## Integration still required

The current renderer must not simply be switched to these descriptors. It assumes seven fixed rows and eleven fixed columns in DOM indexing, dismissal, material lanes, and interaction buffers; its icon coverage and continuous sample atlases assume 32 layers. Its icon glow worker creates surfaces and per-instance optical meshes; those must be recycled or shared by immutable identity/geometry, while individual emission history is reset only when the logical square retires. The prior fixed-mosaic and navigation tests also assert the old counts. Integrate the bounded live pool and readiness path with these real dependencies, preserve all existing optical/route behavior, replace fixed count assertions with stronger generated-layout contracts, and qualify actual browser frames before enabling on production. No invisible tile should receive interaction or material/coverage/emission work merely to maintain a warm descriptor; retain genuine support intersections and shared cached assets. Do not weaken or skip the existing CI gates.
