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
