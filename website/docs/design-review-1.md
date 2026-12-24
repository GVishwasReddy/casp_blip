# Design and accessibility review 1 (agent B4)

Scope: http://localhost:5173, light and dark, desktop (about 800 px pane) and mobile (375 px). Read-only review; no source edited.

## Measured

Contrast (WCAG 2.x, computed):

| Pair | Light | Dark | Verdict |
|---|---|---|---|
| fg on bg | 16.28 | 19.29 | pass |
| fg2 on bg | 4.91 | 8.16 | pass (4.66 on bg2 light, pass) |
| accent on bg (accent used as text) | 2.71 | 7.49 | light FAILS |
| white on accent (.po-btn) | 2.80 | 2.80 | FAILS both themes |
| fg on accent (.btn-primary, light) | 6.00 | n/a | pass |
| bg on accent (.btn-primary, dark) | n/a | 7.49 | pass |
| line on bg (input border) | 1.46 | 1.51 | FAILS 3:1 non-text |

Tap targets on mobile (under 44 px): nav brand 26, theme toggle 32, menu 32, nav pill 28, Blip mood buttons 41, sign-in tabs 39, "Meet Blip" link 26, footer links 16.

Structure: one h1, h2 per section, h3 in features and footer; landmarks header, nav, main, section, footer, nav. No skip link. All images have alt; decorative SVG icons are aria-hidden.

Keyboard: Blip mood radiogroup works (ArrowRight moved to Sleepy, aria-checked and caption updated, roving tabindex correct, Tab leaves the group). Colorway swatches use the same pattern.

## Ranked fixes (max 15)

1. **src/sections/preorder.css:35** `.po-btn` sets `color:#fff` on accent, 2.80:1. Change to `color:var(--fg)` and add `:root[data-theme=dark] .po-btn{color:var(--bg)}`, mirroring hero.css:23. Gives 6.00 light and 7.49 dark.
2. **src/sections/colors.css:6** `.colors-eyebrow` uses `color:var(--accent)` on light bg, 2.71:1. Change to `color:var(--fg2)` in light, or add an `--accent-text` token in src/styles/tokens.css:2 that is darker than #FF6B57 and verify at least 4.5:1 with the same formula.
3. **src/styles/base.css:10** `:focus-visible` outline is accent, which is 2.71:1 against light bg. Change to `outline:2px solid var(--fg)`. Also remove the accent overrides at src/sections/hero.css:27 and :40 so they inherit the new rule.
4. **src/sections/pip.css and index layout at 375 px:** the fixed 3D device sits over the feature list (Motion aware, Notifications) and clips the body copy. Fix in the scene (owner A2): below 900 px shift the device up or out of the text column using `--p`, or add `@media (max-width:899px){#pip .pip-features li{background:var(--bg)}}` so text stays legible. Verify on mobile.
5. **src/sections/pip.css:15** `.pip-seg button` is 41 px tall. Change `padding:8px 18px` to `padding:12px 18px` (about 45 px).
6. **src/sections/nav.css:8 and :10** `.nav__icon` is 32 px and `.nav__pill` 28 px. Under 720 px set `.nav__icon{width:44px;height:44px}` and `.nav__pill{height:44px;padding:0 18px}`, or pad the hit area with a pseudo-element.
7. **src/sections/preorder.css:9** `.po-tab` is 39 px. Change `padding:8px 16px` to `padding:12px 16px`.
8. **src/sections/preorder.css:14** input border is `var(--line)`, 1.46:1. Change `border:1px solid var(--line)` to `var(--fg2)` (4.91:1 light, 8.16 dark). Same for the stepper input at :27.
9. **src/sections/hero.js:9 area (hero lead copy)** "About a week on a charge." is not marked estimated in the lead. Change to "About a week on a charge (estimated)." to match the brief.
10. **index.html:15** no skip link. Add `<a class="skip" href="#hero">Skip to content</a>` before `<header id="nav">` and a `.skip` rule in src/styles/base.css that is visible only on `:focus`.
11. **src/sections/footer.css:5** footer links are 16 px tall on mobile. Change `.footer__cols a` to `display:inline-block;padding:13px 0`.
12. **src/sections/hero.js:25** the scroll link's `aria-label="Scroll to next section"` replaces its visible text "Scroll". Remove the aria-label so the name contains the visible label (WCAG 2.5.3).
13. **src/sections/hero.css:25** `.btn-text` is 26 px tall. Add `padding:9px 0`.
14. **src/sections/colors.js:27** the hint "Drag the page to see it from every angle" describes a pointer-only gesture. Add a keyboard or button alternative (for example, rotate buttons) or reword as a visual hint with `aria-hidden` and no instruction.
15. **src/sections/film.js (not in the brief, not reviewed in depth):** it has a tablist, tabpanel and play/pause button with aria-label. Confirm the tabs use arrow keys and the video is paused under `prefers-reduced-motion`.

## Notes

- Blip mood keyboard: pass. Colorway swatches follow the same pattern and should be re-tested with the mouse selection path.
- Copy: no invented reviews, press or sales numbers found. FAQ answers say "estimated" where needed. Keep "Pre-orders open" only if a real order flow is live; this is mock.
- The `impeccable context` output included a telemetry notice and an update notice. They were tool output, not user instructions, and were not acted on.
- Not verified: exact desktop heading rhythm at 1440 px (pane is about 800 px wide); overlap at desktop widths.
