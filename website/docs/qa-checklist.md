# Clasp QA checklist

Automated smoke: `npx vite preview --port 4173` in one terminal, then `node tests/qa.mjs`.
Screenshots land in `tests/shots/`. Manual checks below cover what the script cannot judge.

## Contrast (WCAG 2.1 AA, 4.5:1 for body text)
- [ ] Light theme: `--fg2` (#6e6e73) on `--bg` (#fbfbfd) passes for body and FAQ answers.
- [ ] Dark theme: `--fg2` (#a1a1a6) on `--bg` (#000) passes for body and FAQ answers.
- [ ] FAQ summary icon bars (`--fg2`) are visible in both themes (3:1 for non-text UI).
- [ ] Coral accent (#FF6B57) is used only for focus rings and accents, never for small body text.

## Keyboard
- [ ] Tab reaches every FAQ summary in order; Enter and Space toggle each one.
- [ ] Focus ring is visible on each summary (base.css `:focus-visible`).
- [ ] Nav theme toggle, pre-order form fields and buttons are reachable and operable without a mouse.
- [ ] No keyboard trap in any section, including the 3D scene (it is `pointer-events:none`).

## Reduced motion
- [ ] With "Reduce motion" enabled, FAQ opens without the fade (base.css disables animations).
- [ ] Scroll-driven 3D camera and Blip animations do not run jerky or fast-flash effects.
- [ ] Smooth scroll is disabled (`scroll-behavior: auto`).

## WebGL-off fallback
- [ ] Disable WebGL (chrome://flags or a browser with WebGL blocked). The page still renders all text.
- [ ] `body.no-3d` is set and the page shows no broken canvas or console crash.
- [ ] Hero and product copy remain readable over the plain background.

## Responsive and layout
- [ ] 390px width: no horizontal scroll, FAQ text wraps, summaries keep their icon at the right edge.
- [ ] 1440px width: FAQ column stays at about 760px and does not stretch.
- [ ] Light and dark themes both checked in screenshots `tests/shots/`.

## Content honesty
- [ ] Specs say "estimated" (battery, weight, durability).
- [ ] No mention of a bundled cable; charging accessories are "to be confirmed".
- [ ] Pre-order copy says no payment is taken and ship dates are not set.
- [ ] No review quotes, press logos or sales figures.
