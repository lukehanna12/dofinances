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
