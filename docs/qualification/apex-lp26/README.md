# Apex LP26 hardware optimization checkpoint — 2026-12-11

**Not a release admission.** Production remains at f05ba35119e78004ebae207fee31235879664361. The isolated apex package is q.366 (559238fdf32f7313e2ac75c2d4ec0789829d4261); Studio's independent pin is unchanged.

Measurements used an Apple M2 GPU, Chrome 158, with hardware WebGPU, native f16 and GPU timestamp queries. Desktop 1280x900 DPR1 and emulated phone 390x844 DPR3. Actual GPU render passes, not physical display presentation timestamps; phone is not a physical device. Each sweep is preliminary, with one paired trial per cell. A strict three-pair, all-metric no-regression gate remains outstanding.

- full-*: initial general migration, all 19 public glass routes, both cache states and both profiles.
- optimized-*: rgb-packed, same full coverage, GPU pass timing.
- transitions-*: rgb-packed, 68 directed navigation actions per profile per variant. Some home/detail actions use route dispatch when a mosaic link is outside the viewport. Earlier feedback clock can be negative; those samples do not qualify.
- parity-desktop/phone: rgb-packed vs general LP26, 38 settled exact attachment/mip comparisons, 1,566,519,080 bytes.
- parity-joint-*: earlier specialized arithmetic/MRT experiment; mobile detail byte differences reject it.
- parity-variant-discriminator: isolate arithmetic from exact MRT.
- parity-occlusion-*: rgb-joint-occlusion vs general LP26, all 38 stationary exact comparisons pass.
- joint-*, occlusion-*, split-*: targeted timing sweeps, not full admission.
- parity-split-*: pipeline specialization experiment; auth differences reject this candidate.
- hardware-report: strict preliminary assessment, not admitted.

Compressed JSON preserves raw receipts. Manifest records compressed and original SHA256. Decompress with gzip -dc. No production integration, no claim of equality to legacy optics, and no claim of dynamic-animation byte equivalence. The exact-output reference for optimization is the unoptimized LP26 candidate.

Remaining: remove rejected experiments from any proposed production package; optimize GPU execution (particularly desktop Home/gallery and mobile auth); repeat all route and transition measurements with the same final artifact and positive feedback clock; prove dynamic parity and complete the release gate before deployment. Account verification/reset tokenless startup is separate from the 19 glass screens.

## Additional rejected variant and document coverage

The original split candidate failed visible Home/gallery startup on the unfilterable current-pixel glyph texture. Changing its shared layout to unfilterable-float for that binding and restricting specialized draws to mosaic indices restored stationary sign-in equality, but Home stationary byte equality failed on both profiles. This corrected experiment is also rejected; its source changes were reverted and four parity-guarded receipts preserve the negative results. The original split-phone timing receipt is included.

Tokenless verify and reset document startup was measured independently on both profiles with eight baseline/candidate cold/warm samples per profile and no execution failures. Neither credential submission nor account mutation occurred.

The strict report additionally rejects missing or mismatched transition-kernel identity. The initial transition sweep predates this field and cannot be used for admission. The full desktop/phone sweeps used the baseline renderer geometry path on both sides; continuous mode was not qualified (continuous icon catalog startup fallback).

## Dynamic retention and source-clipping experiments

These remain isolated, opt-in package variants. No release admission.

- rgb-fetch(-occlusion): four desktop stationary attachment comparisons exact, but Home/gallery GPU timing regressed.
- rgb-apex-only: removing otherwise unreachable Studio branches changed 9 Home and 2 BootScript phone-profile bytes. Rejected.
- rgb-retain: guarded, fixed, settled gallery dirty-region redraw with same-submission comparison against full redraw. 24 frames per profile, 374,753,280 display bytes, zero differences. Exits on geometry/source changes, active dropdowns, dismissal or incompatible render conditions. In one paired hover pilot, desktop GPU pass means across cold/warm were 2.951 -> 1.616 ms; phone 6.295 -> 5.879 ms. Interaction P95 was mixed or worse. This is a distinct hover workload and does not qualify the normal scroll benchmark.
- rgb-clip-retain: retained gallery plus guarded disjoint source scissors for all visible Home clock consumers. Source mip lattice and final display draws are preserved. 24 moving, non-emitting frames per profile, 374,753,280 display bytes, zero differences. Authored optical glow and transition states have not been qualified. Home GPU timing still regressed on both profiles; rejected for promotion.
- The report now rejects mixed or missing package identity, non-native timing, missing dynamic parity, and excludes targeted hover runs from the standard route timing matrix. New dynamic-proof receipts identify route, profile and package; earlier proofs did not record all those fields and are only diagnostic evidence.

The candidate still needs a faster LP26 optical implementation, full same-artifact dynamic qualification, repeated matched route/transition timing and a clean production package. Production is unchanged.

- rgb-unroll: preserve subtraction/branch order while making the three distribution indices explicit. Desktop and phone stationary Home tests were exact, but desktop cold/warm GPU pass time was 5.401/6.392 -> 7.450/8.420 ms. Rejected for promotion.
- transition-clip-desktop-auth: one matched desktop pilot (12 records), all six directed navigation actions completed, positive feedback clock and candidate package/kernel identity present. All six candidate settled times were lower; two feedback times were higher. This is not full transition qualification.

## Hybrid breakthrough and remaining release blockers

The experimental rgb-hybrid candidate preserves the exact dual-output Home shader in its own module, links route-specific texture dispatch in a separate module, and adds guarded gallery retention and covered-card scissoring. Home's emission now shares the square pass when its optical dependency permits; independent blending and quantization remain intact. The tinted CTA case retains separate passes. The package pin remains q.366.

- parity-hybrid-desktop/phone: 38/38 settled comparisons against general LP26, 1,566,519,080 bytes, zero differences.
- hybrid-proof-* (use desktop-projects-final for the dirty-only gate): 192 distinct frames over eight screen/profile combinations, 2,498,246,976 bytes, zero differences against independently linked general LP26. Includes active Home glow and full composite mip chains, actual gallery dirty redraw, and covered sign-in/sign-up card fragments. The initial desktop gallery receipt included one zero-dirty frame; its replacement verifies 24 nonempty dirty frames. These are targeted dynamic proofs, not all transition states.
- joint-emission-desktop-home / phone-home: one paired cold/warm pilot on the predecessor with the same Home shader and emission strategy. Mean GPU pass time 6.295 -> 5.506 ms desktop, 10.380 -> 8.572 ms phone layout. Desktop interaction P95 improved in both cells; phone mixed. Do not count these as final hybrid timings.
- hybrid-phone-routes: one paired standard pilot, Projects 7.170 -> 5.539 ms mean GPU pass time; sign-in 7.654 -> 9.317 ms; sign-up 6.215 -> 8.672 ms. Gallery P95 mixed. Authentication remains a blocker.
- stencil-phone-auth and stencil-proof-phone-signin: experimental exact coverage stencil passed 24 phone sign-in comparisons, but sign-in and sign-up GPU averages still regressed (7.576 -> 8.289 and 6.680 -> 7.989 ms). Other stencil proofs outstanding.
- form-proof-phone-signin: reject form specialization, one byte changed on the fifth dynamic frame.
- Direct source dispatch in a shared module and endpoint shortcuts each introduced seven phone Home intermediate bytes of difference; matrix and dimensions experiments were not timing wins. Preserve negative receipts, do not promote variants.
- matched-*: same-browser frozen diagnostic timings, not route/transition benchmark admission. The report excludes these from its transition matrix.
- hybrid-hardware-report: independent dynamic gate and stationary gate pass; release remains NOT ADMITTED. Full same-artifact three-pair performance/transition sweeps, remaining authentication improvement, wide/tablet and real-device validation, clean production-only packaging, and deployment remain outstanding.

Manifest now explicitly records compressed bytes and uncompressedBytes. All compressed and decompressed SHA256 values were reverified; historical receipts were not rewritten.

## Authentication exact retained controls

The opt-in rgb-hybrid-cache candidate extends the prior hybrid. The card stays on the original exact LP26 route shader; unchanged disjoint child panes retain unblended rgba32float fragment values. Changed panes draw directly to the original display; only controls with matching complete dependency keys refresh the cache. An unchanged idle form can copy its exact completed display. No reduced precision, sampling or blend change. The cache has a 64 MiB raw texture limit, requires settled fixed authentication without active source layers or dismissal, invalidates on scene, atlas, geometry, material, interaction and source changes, and releases its textures when leaving authentication. Optional cache pipelines share the linked route module and compile asynchronously after actual auth entry. The captured variant identity survives SPA URL changes.

Earlier candidate receipts remain diagnostic (not interchangeable with final artifact):
- integer-LOD route specialization: stationary/dynamic parity but performance regression; discarded.
- first unblended-cache pilot: 24 exact phone sign-in frames, actual control reuse; cold/warm GPU timing near parity on sign-in and sign-up.
- full final-frame retention, then selective direct draw: exact targeted frames, but initial GPU pass results excluded transfer cost. Do not cite those as total GPU time.
- retained display as a render blit: exact output, but the full-screen blit regressed sign-up. Rejected.
- timestamped transfers: empty compute timestamp markers returned all zero-duration transfer readings. Replaced with actual one-workgroup GPU markers, timestamping the interval between marker passes. All retained copies in the measured pilot had positive durations. The original wall-time workload remains uninstrumented.
- cache6-phone-auth (3 pairs per route/cache, 24 samples): phone sign-in cold/warm GPU median 9.76 -> 8.92 / 10.60 -> 9.76 ms; sign-up 7.26 -> 2.02 / 8.67 -> 3.00 ms, including timestamped transfers. Mixed startup and interaction results remain. cache7 adds asynchronous pipeline preparation and shares the route module; its separate three-pair diagnostic also shows GPU wins, with mixed end-to-end latency.
- Every final receipt must identify the exact artifact tree and shared artwork digests; the gate rejects mixed artifacts, missing independent general-reference proofs or unmeasured copies. The frozen navigation-safe final candidate SHA256 is 5110f2756451b86e6ebd6d66fc64f79b3a788b7fbd6c0f92f12c36ff0f2222b0. It is NOT production-admitted. Existing release gates remain intact.

The frozen 5110f2 artifact passed all 38 stationary comparisons (1,566,519,080 bytes) plus 192 independent general-reference dynamic comparisons and 24 exact retained idle-sign-up comparisons. Total: 254 comparisons, 4,334,334,056 bytes, zero differences. All eight dynamic cells actually exercise the targeted optimization; the idle proof records positive stable-frame reuse. The original authentication copy timing has been superseded by the marker-based transfer measurement. The first-frame interaction clock now captures the completion fence at the actual rendered submission and retains the previous late-fence observation separately; old and new interaction clocks are not interchangeable for release admission.

## Frozen complete screen sweep and release-candidate experiments

The frozen 5110f2 artifact now has 216 native performance samples across all 19 screens, both profiles and cold/warm caches (three pairs for the four main screens, one pair per detail/cache/profile), and 272 transition samples across 68 directed actions on each profile. No execution failures. Exact-reference parity remains 254 comparisons, 4,334,334,056 bytes, zero differences. These are desktop and phone-layout measurements on native Apple GPU hardware, not separate physical phone validation.

The full diagnostic report identifies 244 regressing performance metric cells (including 44 GPU-pass-time cells) and 383 regressing transition metric cells. Counts include single-pair diagnostic cells, not established statistical regressions. The release gate is NOT ADMITTED. A method mismatch was found in one phone home/detail shortcut pair. Transition admission now additionally requires matched triggering methods and the v2 actual first-destination-submission fence clock; the older complete transition sweep remains diagnostic. The v2 phone authentication pilot completed all 12 samples without errors. All 3-pair detail and transition qualification remains outstanding.

Minimal explicit release-candidate packaging retains only the general reference, direct route and hybrid-cache variants. The default optimized entry works without a query parameter; the authenticated, verify and reset document trees were byte-identical to the baseline. The separate minimal startup pilot has 48 samples, no failures, and mixed timings. It is not the frozen artifact and its results cannot be combined with frozen proofs.

Further opt-in experiments are preserved separately: stable-frame skipping (phone signup cold input latency improved, but GPU per-rendered-frame timing regressed); binding reuse (two phone detail screens, mixed GPU and interaction timing); early route shader prefetch (phone Home GPU improved, mixed startup and sign-in timing); prefetch plus route-frame gating (six phone auth action pairs, mixed transition timing). None is admitted. No experimental options are enabled by the normal packager. Do not deploy any artifact on the strength of these pilots.

The current frozen candidate improves phone signup median GPU time from 8.32 to 2.12 ms cold and 8.26 to 2.40 ms warm; desktop Projects cold 5.96 to 3.34 ms; phone Projects cold 10.03 to 7.58 ms. These are genuine GPU wins but do not establish overall readiness or input-latency equality. Production remains unchanged. The remaining work requires eliminating measured latency and shader regressions, then independent same-artifact three-pair qualification without relaxed gates.

## Continuation: isolated resource experiments and strengthened admission (2026-12-11)

No release admission. The frozen 5110f2 artifact, baseline f05ba35, Studio and authenticated application remain unmodified. q.366 local package integrity was independently reverified (24 browser files); the current remote registry latest-qualified tag could not be independently fetched. All measurements were on the M2 with Chrome native hardware WebGPU; phone denotes emulation.

Six isolated host-only experiments are preserved as exact patches in resume-experiments/ with source and artifact digests and receipt associations. Apply only to a copy of the frozen candidate, not the production tree. None is promoted:

- Resource reuse (persistent texture views and invalidated raw bind-group reuse): 48 exact targeted comparisons; 24 paired performance samples. Phone sign-in cold/warm GPU median 8.28 -> 8.65 / 9.32 -> 8.48 ms; P95 84.0 -> 54.5 / 83.5 -> 67.7 ms. Sign-up GPU 7.73 -> 1.97 / 7.33 -> 2.66 ms, but interaction P95 regresses.
- Exact buffer uploads (existing bitwise storage writer): 72 exact targeted comparisons on phone Home, gallery, and sign-in; 60 performance samples across Home, gallery, App Caviar, sign-in, sign-up. GPU gains in Home/gallery/signup; mixed startup, CPU and interaction; App Caviar GPU regression.
- Concurrent route shader preparation: 64 startup-only samples on four screens and two profiles, mixed results; no dynamic parity claim.
- Deferred auth-cache compilation until ready, settled route: 48 exact comparisons, 24 performance samples. Phone sign-in GPU 8.26 -> 8.06 / 8.73 -> 8.25 ms and P95 78.3 -> 62.1 / 83.9 -> 79.7 ms; sign-up GPU 7.26 -> 2.15 / 7.75 -> 2.53 ms. Cold GPU-ready regression remains (sign-up 329.8 -> 465.5 ms).
- Bitwise immutable auth key reuse: 48 exact comparisons, 24 performance samples. Mixed CPU and latency results; rejected for promotion.
- Exact covered-card base copy experiment: 48 zero-difference comparisons and 24 performance samples, but none of the comparison frames exercised the new card-base path and no card-base build pass was recorded in the GPU pilot. Not qualified as a new optimization.

Fresh frozen-candidate auth transitions: 12 initial timestamped samples, then 72 uninstrumented wall and 72 separate GPU-diagnostic records with three independent paired trials and fresh-shell/replay conditions. All completed without execution failures. Phone replay sign-in -> sign-up settled median 125.4 -> 50.2 ms; reverse 129.2 -> 80.7 ms. Fresh Home -> sign-in total GPU pass time 247.17 -> 290.72 ms; reverse 254.06 -> 302.16 ms. These are not full per-edge cold-cache or physical pointer latency qualifications.

Benchmark/report changes: distinct fresh-shell and same-document replay phases, separate timestamped GPU and uninstrumented wall metrics, three unique document pairs, no duplicate receipts, actual accessible mosaic-link activation required for shortcut admission (link-only mode waits for a naturally eligible link; programmatic click is not a physical pointer test), copy-inclusive GPU measurements, additional per-screen pipeline compilation span, validated GPU-ready boot time, P99 pacing, script/task/layout time and reported storage allocation. The reported storage is renderer storage, not a measurement of complete GPU memory. The fresh traversal is a fresh browser shell, not an independently cold destination for each edge. Older receipts lacking the new fields remain diagnostic. Separate wall and GPU receipts must be supplied for all edges; dynamic transition parity and physical pointer/display timing remain unqualified.

resume-frozen-report-v3 evaluates only the immutable frozen screen/proof receipts and corrected auth wall/GPU replay receipts. Artifact, package, native hardware, corrected clock, matched methods and earlier independent LP26 exact-output gates pass. Admission is false: 244 prior performance regression cells, 37 corrected phase/mode-specific auth transition regression cells, incomplete extended metrics and full transition coverage. No mixed experimental artifact has been admitted. All archived receipts remain diagnostic and retain both raw and compressed hashes.

Validation: targeted qualification tests 3/3 pass; full npm run check: 913 total, 912 passed, zero failed, one skipped. All 172 compressed receipts and raw digests independently verified. No production deploy, no change to Studio, no promotion of an experimental candidate.

## q.367 continuation: current registry pin, artifact safety, and detail underlay retention

Registry latest-qualified was verified as 0.1.0-rc.6.q.367.ge079e8544be1.r2; publication run 48904382636 and qualification run 48903672023, source e079e8544be1dd94803c40686a2be7308331edef. All 24 browser and 123 web files match q.366 byte-for-byte. Only the independent apex pin changed. The clean minimal q.367 candidate tree is af94333e669851fb385fb3cb65e9b05235efb76e83bae5dfb6ecb1a52de3fe31. Its differences from the minimal q.366 tree are release metadata only.

A symlink-preserving copy accidentally aliased a local experimental output with the shared local baseline. The benchmark detected the incorrect optical identity and stopped. The original baseline was restored from a separate identical tree and verified against its pre-existing digest 060785f2da16c1571473727f8cb6ccfdc69f6eb703931159faa603fc51e508dd. The original frozen q.366 candidate still matches 5110f2756451b86e6ebd6d66fc64f79b3a788b7fbd6c0f92f12c36ff0f2222b0. The aborted q367-shared-invalid-baseline receipt is retained for transparency, excluded from all qualification. The candidate-only independent reference proofs collected during that error do not depend on the baseline. No remote production mutation occurred. The packager now rejects symlinks before writing; paired benchmarks reject overlapping real roots and any changed baseline digest. Hosted software diagnostics use their own baseline digest from the verified immutable CI artifact; the M2 gate uses the previously frozen digest.

Four isolated host experiments are archived in q367-experiments/ with file and artifact hashes. None is admitted. All measurements are native Apple M2 with a phone viewport emulation:
- shared: 24 standard samples, 48 independent targeted byte comparisons. Sign-in cold/warm GPU median 8.84 -> 7.85 / 8.73 -> 8.78 ms; sign-up 7.06 -> 1.90 / 7.38 -> 2.56 ms. Startup and interaction mixed. The invalid-baseline receipt is not included in these counts.
- parallel-init: 48 startup-only samples, independent pipeline and image preparation. Mixed readiness, not promoted.
- route-cull: 48 standard samples, 48 independent targeted comparisons. Sign-in interaction P95 79.2 -> 40.2 / 94.0 -> 82.8 ms. Sign-up GPU median 6.46 -> 2.22 / 7.28 -> 2.24 ms, interaction mixed/worse. App Caviar GPU regressed. Not promoted.
- underlay: 24 standard samples for App Caviar and Protocol Monitor Pruner. Only settled fixed detail screens with exactly one upper layer, no scroll offset, no continuous variant, and matching lower optical input bits, source revisions, texture identities and artwork revision can reuse the entire completed lower attachment and its mip chain. Full renders and binding changes invalidate retention. The independent general LP26 proof actually exercises reuse: App Caviar phone, 24 frames, 718,756,800 attachment bytes, zero differences, 39 hits and 43 builds over the proof run. App Caviar cold/warm GPU median 3.626 -> 3.272 / 3.467 -> 2.378 ms; Protocol Monitor Pruner 3.844 -> 4.257 / 3.458 -> 3.995 ms. Mixed/worse interaction and GPU-ready startup. The cache is not promoted.

All 144 valid new timing samples completed without execution failures; the 120 targeted byte comparisons passed, but their distinct candidate artifacts cannot be mixed into final release admission. Remaining work: lower detail/transition optical cost, startup and interaction regressions, complete dynamic proof and three-pair all-screen/all-edge qualification on a single final q.367 artifact, then deploy. Production main, Studio and authenticated application are unchanged.

## Bounded upper-pane source and exact opaque artwork occlusion

The independent q.367 pin is still latest-qualified. New experiments eliminate lower-layer shading outside the mathematical texture dependency of a single Clear upper back/close control. Guard admission checks the actual tile, material, region, icon, viewport, source lattice, interaction and scroll state. The first proof did not exercise the path because the normal apex region tag is 1; this inactive receipt is retained but not counted. The corrected clipping proof compares the complete display against a separately rendered full general-LP26 optical underlay. The next variant clips the wallpaper copy too and limits mip dispatch to the required prefix of levels 1–4, preserving the original texture dimensions and reduction arithmetic. Full non-admitted paths still rebuild all levels. The combined variant additionally skips only optical fragments overwritten by an exactly opaque artwork sample, using the same artwork sampling, seam, coverage, silhouette and dismissal operations. It modifies only the direct route shader, not the Home module.

The combined candidate is reproducible from the unmodified frozen baseline copy with `APEX_LP26_RELEASE_CANDIDATE=1 APEX_LP26_DETAIL_CLIP=1 APEX_LP26_DETAIL_OCCLUSION=1 node scripts/package-apex-lp26.mjs <owned-apex-tree>`. Rebuild SHA256 matches the measured artifact exactly: 3d6544fc3e95c95a3ad952c694e2ba427425e81eb12e802be5aff1fba9d8080a. The opt-in host and both direct shader inputs/outputs are source-digest guarded; ordinary packaging remains unchanged and mixing with other opt-in experiments is rejected. This is not a production-admitted candidate. See q367-detail-experiments/index.json and the raw receipts.

Three-pair median GPU pass milliseconds, original baseline -> combined:
- App Caviar desktop cold 2.09 -> 1.00, warm 2.55 -> 1.84; phone cold 4.07 -> 2.07, warm 3.26 -> 2.24.
- Protocol Monitor Pruner desktop cold 2.79 -> 1.64, warm 2.62 -> 1.28; phone cold 3.65 -> 2.19, warm 3.23 -> 2.07.

All eight cells improve GPU time. Across the clipping/mip and combined candidates 96 standard samples completed without execution failures. The five active proof receipts cover 120 distinct same-frame full-display comparisons against general LP26 (targeted detail/profile combinations), all zero byte differences. The initial inactive proof is excluded. The combined candidate does not satisfy the strict release gate: all four cold GPU-ready medians are higher; App Caviar desktop cold interaction P95 84.9 -> 125.3 ms and task time 121.22 -> 172.61 ms. Other startup/interaction cells also remain mixed. Full screen/transition qualification and physical-device validation are incomplete. Do not promote on these pilots alone.
