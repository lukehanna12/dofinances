# Home clock continuous geometry

Scope: the public Home wordmark and Projects heading, with the existing clock-text material, backdrop, alpha coverage, and dismissal. Both use the same persistent vector implementation, with separate geometry slots. Squares, capsules, cards, artwork, sign-in controls, all other glass, and CSS layouts retain their existing material and geometry paths.

## Implementation

The exact source of vector preparation is Liquid Plexiglass 26 commit `f3dd3134d27ff57381cffa9c041fa1c4835a2bbf`, `web/vector-field.mjs`. The site uses its normalized original curve controls, transformed per-glyph distances, and a persistent geometry-only acceleration index. The 63 CSS pixel reference is recovered from the current browser at initialization with independently sampled 8x and 16x contour convergence. The resulting line contours are a finite browser-local approximation to the font outline, not an exact extraction of CoreText's private glyph controls. No system font or font outlines are distributed. The browser's own current-size word shaping, glyph bounds, and antialiased alpha are retained.

Each resize writes at most ten glyph placement rows and updates the actual-size one-channel coverage texture. The signed-distance and normal stencil is evaluated directly at final samples, not reconstructed in a framebuffer-sized optical texture. The fixed 16 by 16 per-glyph spatial index stores conservative original segment identifiers, not field samples. Its triangle-inequality bound admits anisotropic scales up to 1.25; queries beyond the bounded cells or ratio use the same exact segment geometry via the control-hull hierarchy. No delay, debounce, idle warm-up, or timer participates in the clock path.

Default activation is limited to the measured Mac Chromium system font and compatible continuous WebGPU route. Other platforms or unsupported typography retain the existing path. The query `glass-home-clock=legacy` is an explicit diagnostic rollback.

## Hardware receipt (2026-11-30)

Mac Chromium, connected Mac, DPR 1, 2, 3. Independently reconstructed word outlines at ten CSS sizes from 25 to 157.5: maximum sampled bidirectional boundary deviation 0.090682 CSS px. Reference convergence 0.073578 CSS px. Prepared path segments: 1070. Across 22,950 field probes, maximum GPU vs independent CPU signed-distance error 0.000032 CSS px, normal component error 0.000054. One geometry build and 30 placement writes. The test compares against the prepared vector geometry; it does not prove universal native compositor or font-outline equivalence. See `home-clock-qualification.mjs`.

Live Retina viewport tests at 650, 900, 1000, 1100 CSS px reported 11.3, 15.9, 27.9, 26.4 ms CPU submission respectively after initialization (uncontrolled browser timing, not a guaranteed frame rate). Earlier trials of the prior path reported about 70-200 ms during size changes. The full scene's sustained cadence remains constrained by its existing GPU backdrop and moving tiles. Initial geometry preparation is one-time synchronous browser-local work; it is not a scheduled background task.

The original Home qualification verified navigation to the then-existing Projects `local-reuse` route and back to the same Home geometry build. No reported WebGPU errors. The finite glyph producer remains available where this qualified domain does not apply.

Projects uses independent reference-lattice alpha for route compositing and direct distance evaluation during heading scale transitions. Both words retain independent geometry across navigation. The legacy diagnostic override applies to both words.

## Projects extension qualification (2026-11-30)

Mac Chromium hardware: six font sizes (51.75 to 69.75 CSS px) at DPR 1, 2 and 3, 13,770 independent field queries, 855 original prepared segments. Maximum measured contour deviation 0.041547 CSS px, maximum distance error 0.000010 CSS px, maximum normal component error 0.000018. One geometry build, 18 placement writes. Live local testing confirmed the independent Projects slot across filter dropdown composition, expanded card with heading scale 0.7, collapse, and Home/Projects navigation at DPR 1 and 2. Both words retained one geometry build and no reported WebGPU errors. No other glass material, layout or interaction implementation was changed. Non-Mac Chromium and unsupported fonts retain the previously qualified fallback.
