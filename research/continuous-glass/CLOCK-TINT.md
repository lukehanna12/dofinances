# Adaptive clock-text tint | Round 02 fit

This is a user-calibrated color extension to the site's LP26-derived clock
material, not a recovered Apple tint operator. It leaves the original
refraction, bleed, signed distance, glyph coverage and native highlight
operators intact. The existing untinted path is unchanged.

## Input contract

Apply to a registered clock-text element with either:
- `data-clock-tint="#RRGGBBAA"` (also RGB, RGBA, RRGGBB hex)
- `data-clock-tint="0.1 0.2 0.3 0.4"` (normalized floating-point RGBA)
- `data-clock-tint="rgba(255, 0, 0, .75)"` (byte RGB, unit alpha)

Or import `setClockTextTint(element, rgba)` from
`dashboard-glass-text.js`; pass null to reset. Alpha alone determines effective tint opacity. It is color mixing, not glyph opacity. Invalid values
resolve to no tint; finite normalized inputs must lie in [0,1].
Omitted tint defaults to opaque white (exact neutral optical output). Studio Landing Page's sidebar provides live
color, hex RGBA, alpha and reset controls for See Projects and
DoFinances independently; settings persist only in that browser.

## Calibration

The Round 02 lab used 10–96 CSS px, the actual-size glyph field, HSV
display RGB (not linearized channels), no extra interaction light, and
full strength. Scale knots: 10, 31.5, 53, 74.5, 96 CSS px. Actual rendered
font size includes the same geometric scale used by the shader. Clamp
outside the tested range. At each scale use smooth interpolation across
HSV Value 0, .5, 1 and across adjacent scale knots. No categorical hue
switches; gray-axis and red-seam continuity are retained.

| Scale | Black | Mid-value | Full value |
|---|---|---|---|
| 10 | 03 | 11 | 15; cool extrapolation toward 17 |
| 31.5 | softened 26 / 25 / 13 | 17 | 17 / 30, darken indigo on bright source |
| 53 | 13 / 17 / 30 | 19 / 29 / 09 | 09 deep cool; 26 warm/pink; 27 yellow/green; 26/27 cyan |
| 74.5 | 14 | 03 structure with 09 body luminance | 25 / 29 dark; 26 cool |
| 96 | 16 / 17 | 16 | 29/26 bright; 27/19/09 dark; 28 mixed cool/cyan, 25 other mixed |

Weights within ties and extrapolation to untested colors are authored
estimates, not independently observed preferences. For near-white,
continuously return to the native material (exact at white). Nine
mip-filtered probes within the glyph rect estimate backdrop mean and
standard deviation in the vertex stage. Dark/light/mixed weights form
a continuous partition. This is a local statistical proxy for the lab's
chosen backdrops, not a native Apple classification.

The softened 26 preserves its body and reduces its lobe weight toward
25. The 03/09 hybrid retains 03's edge-minus-body delta, substituting
09's body luminance while preserving 03 chroma. The shader accumulates
candidate weights before evaluating each nonzero candidate once, and
never samples an extra backdrop for untinted geometry. No new GPU
textures or passes are needed. The authored interaction gain is
attenuated by dark-tint density, protecting the body without changing
the untinted interaction response. Partial alpha values linearly mix the
full-strength result with the existing material, including interaction.

## Qualification boundary

Native-derived optical functions remain distinct from this perceptual
fit. Complete input-domain coverage is not proof of universal visual
optimality. The user's scale positions other than endpoints were
approximate; untested colors, partial alpha, scale beyond 96,
and live backdrop classification are continuous extrapolations.
The shared shader works on existing finite and continuous glyph paths;
no claim of native compositor equivalence. Actual GPU output tests
verify black density, alpha, chromatic response, neutral
identity and no geometry rebuild on tint changes.

## Highlight refinement
The original geometric highlight mask and recipe weights are unchanged. Each recipe's signed edge-minus-body contribution is scaled using pigment darkness (85% value, 15% display luminance), pre-bias local optical-base brightness, and a weak positive mixed-backdrop compensation (up to 15% of otherwise suppressed illumination). Additional mild chromatic dye pulls complementary edge channels toward saturated pigments. No geometry or extra pass changes. Legacy Studio preferences migrate once from alpha × strength to a single precise alpha. The calibration coefficients are authored, not native evidence.
