
## R3

Owned: src/sections/pip, film, colors, faq, preorder (.js/.css). Checked in the browser at the dev server.

| Viewport | Layout | Overflow | Targets < 44px | Notes |
|---|---|---|---|---|
| 3840x2160 | wide, copy left (<= 50vw) | none | none | copy capped at 70ch, type scaled up |
| 2560x1440 | wide | none | none | copy right edge 46% |
| 3440x1440 | wide | none | none | |
| 1440x900 | wide | none | none | drawer = 480px right panel |
| 1024x768 | wide | none | none | copy right edge 50% |
| 834x1194 | narrow, device band 38svh | none | none | |
| 768x1024 | narrow | none | none | |
| 430x932 | narrow | none | none | |
| 360x640 | narrow | none | none | drawer = bottom sheet, fully on screen |
| 320x568 | narrow | none | none | |
| 844x390 | wide (aspect > 1.2), short landscape | none | none | film frame 240px high; drawer = full-width bottom sheet, scrolls |
| 667x375 | wide, short landscape | none | none | film frame 225px high |

Not checked: 1920x1080, 1280x800, 1280 and 1920 widths in between, screen-reader output, keyboard-open behaviour on a real iOS device (visualViewport handling is untested), dark theme contrast at each size, mood and palette changes by R1 (tokens use fallbacks until they land).

## R2 (3D rig, src/scene/rig.js)

Rig solves device size and position in CSS px from the canvas size (ResizeObserver), fixed camera. Tested in `tests/rig.check.mjs` (16 sizes x 7 sections).

| Layout | When | Device box | Notes |
|---|---|---|---|
| wide | w >= 900 | between copy column and .wrap right edge (+6%), width capped 640px | tile ring only here; explode reserves 170px for leader labels |
| stack | w < 900 | top band: below nav (68px) to 38% of height, <= 60% width | hero, pip, colors |
| land | aspect > 1.6 and h < 500 | right 40%, <= 30% width | small |
| off | film, preorder, faq everywhere; explode when not wide | scale 0.0001, x far outside | explode copy is full width when stacked, no free band |

Other: DPR = min(dpr, 2) (1.5 low power) with an 8.5MP budget; `--part-*-x/y` use canvas size; tiles/dust/rim tinted from `--c-*` tokens (re-read on theme change).

## R1 (tokens, base, nav, hero, marquee, footer)

Scale: `--u` (tokens.css) is 1 below 1800px wide, then steps 1.2 / 1.5 / 1.8 / 2.1 / 2.4 at 1800 / 2300 / 2800 / 3300 / 3800px, capped by height steps (1.2 at <=1100px tall, 1.5 <=1300, 1.8 <=1500) so 3440x1440 does not outgrow its height. `--max`, `--gut`, `--nav-h`, `--section-pad`, `--fs-*`, radii all use it; other sections should write `calc(24px*var(--u))` for fixed px. `--gut` includes safe-area insets. Hero switches layout on aspect ratio (6/5), same as scene/rig.js.
New tokens: `--u --uw --uh --nav-top --c-yellow --c-mint --c-sky --c-pink --mood-happy --mood-sleepy --mood-alert`.

| Size | Result |
|---|---|
| 3840x2160, 2560x1440, 3440x1440, 1920x1080, 1280x720, 1024x768 | hero text inside left 54vw, no h-scroll, CTAs/Pet/Shake inside the first screen |
| 768x1024, 834x1194, 430x932, 360x640, 320x568 | text below the top 38svh, no h-scroll, all buttons visible |
| 844x390, 667x375 | one screen, nav 52px; 667x375 has about 12px bottom slack |
| Nav | pill + sliding indicator verified at 1100; phone menu sheet, Esc, hide/show on scroll verified at 390 |

Known gaps: sections owned by others still use fixed px (will look small on 4K until they adopt `--u`); head needs `viewport-fit=cover` for safe-area insets to be non-zero (index.html head not mine); `meta theme-color` still old greys; below 360px the nav pill is hidden (CTA lives in the menu sheet); film/faq have no nav link so the indicator hides there; no real-device or Safari/Firefox check; focus-trap tested by reading, not by Tab key presses.
