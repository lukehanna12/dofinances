# Studio Themes direct release adapter

This page only uses the independently qualified LP26 browser distribution.
The bootstrap includes a verified initial release. The explicit Update LP26
button calls the exact apex owner-authenticated update route. No release lookup,
polling, service worker, or update request occurs during page startup.

The updater requires a signed-in DoFinances account with the owner's existing
GitHub project connection (Actions: read for liquid-plexiglass-26). It retrieves
successful quality-workflow artifacts, validates the source-bound receipt and
manifest plus each browser asset, and publishes immutable commit-addressed
browser files to the dedicated THEMES_LP26 KV namespace. Only the browser assets
are served; neither credentials nor private Rust/npm/diagnostic packages are
served. The selected commit is kept in the current browser's localStorage.
A failed update retains the current selection. The page can be reloaded without
checking GitHub. A new browser starts from the packaged verified baseline.

The adapter uses LP26 ContinuousScene, glassEffect, createCanvasRenderer and
render. The site's DOM remains responsible for layout, decoded artwork and
browser-local title/icon outlines. Title and icon outlines are finite geometry
reconstructions, not exact native CoreText outlines or native capture; their
optics are evaluated by LP26. The release qualification is not a promise of
unrestricted native equivalence. The renderer does not precompute optical
sample textures. It retains geometry and current presented frames as needed.
Browser/device-specific cold-start timing must be measured separately.

The Cloudflare Pages production binding and apex Worker binding must point to
the dedicated namespace. No LP26 source/workflow changes are required.


## Visual parity repair

Use the original viewport-covered wallpaper and 12% authored veil, the original
hero rectangle as the geometry of both upper Clear and lower inactive Clear
regions, the pre-glass raw backdrop fade and the lower join to the body color.
The source artwork remains unrevealed at rest, matching the independently
observed pre-migration Themes route whose artwork attachment was absent.

LP26 vector path coordinates are relative to the center of the effect rectangle,
not absolute viewport coordinates. Require nonempty foreground pixels before
replacing visible DOM glyphs. Complex title/icon GPU path samples may still
trigger LP26's precision guard. The bounded host projection then uses the
library's directly rendered optical carrier and browser glyph alpha; the title
also uses the library's native settled clock-gradient vibrancy operation.
This is not a claim of full native clock-material or silhouette equivalence.
The old optical shader is not loaded. The original design is the visual
reference, not exact pixel equivalence. The release update remains manual.

## Pass 30 release and resource lifecycle

The initial bundle is now the independently verified be6d1b75 release
(run 48013650907). This is a one-time bootstrap update in this corrective
deployment; future release resolution remains exclusively button-triggered.
Use one shared offscreen LP26 canvas renderer for the three analytic surfaces,
with direct LP26 readback and ordinary final pixel presentation. Vector
evaluators remain library-owned and transient. Validate all advertised
browser files before switching to a newly selected release. No stale painted
marker is retained for a failed foreground. No original optical shader is
used as a fallback.
