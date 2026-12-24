# Clasp v2 — production art direction (supersedes the look in BRIEF.md; architecture stays)

Bar: apple.com product pages / figma.com. A calm, confident hardware launch page. The product is always the hero of the frame.
Brand Clasp, character Blip. Price Rs 4,999 incl. GST (pre-order, may change). Colorways Charcoal/Cream/Coral.

## Hard rules (from the house design checker — these get machine-checked at the end)
1. No caption/description under any visual (video, render, image). Labels belong to controls only.
2. Hero alone on the first screen (100svh). Every other section is 1 or 2 screens tall at 1440x900. No next-section heading peeking into a section.
3. Equal left/right edges: everything on the `.wrap` (max 1120, --gut). No sideways scroll at 320..1440.
4. No fade-in-on-scroll of cards/rows/sections, no parallax on text, no scroll-jacking, no random blinking. Allowed: hero entrance once on load; the ONE pinned scroll-driven chapter (#explode) inside its own section; the 3D camera moving between section anchors (big scene).
5. Hover micro-animations everywhere: buttons step on hover and press (scale .97) on click, links draw an underline, linked cards lift 2px. No card tilt. Respect prefers-reduced-motion: everything rests, nothing stays hidden.
6. Copy: headings name things (noun), buttons are verb + object ("Reserve your Clasp"), 60-80 words per screen max, no slop words (revolutionary, seamless, supercharge, unlock, elevate, journey), no invented reviews/press/numbers/customers. All specs say "estimated". Never claim smartwatch, waterproof, or shipping dates.
7. No violet/lavender anywhere. Accent is Coral #FF6B57 used sparingly (CTA, active state, one highlight).
8. Both themes are first-class. Text contrast >= 4.5:1. Monochrome only (see RULES.md): this overrides every accent colour named below.
9. Tap targets >= 44px, visible focus ring, semantic landmarks, one h1.

## Look
- Light: bg #fbfbfd, surface #fff / #f5f5f7, ink #1d1d1f, muted #6e6e73. Dark: bg #000, surface #0d0d0f / #161618, ink #f5f5f7, muted #a1a1a6. Hairlines 1px.
- Type: Inter, tight tracking (-0.03em display), scale: display clamp(48px,9vw,112px) / h2 clamp(36px,6vw,72px) / lead clamp(19px,2vw,24px) / body 17px / small 13px. Large weights 600-700, body 400.
- Spacing: 8px base; section padding clamp(96px,14vw,180px); radius 24 / 16 / 999.
- Surfaces are flat. No gradients as decoration, no glassmorphism except the sticky nav, no emoji, no card-in-card.

## 3D (fixed #stage canvas behind the page, src/scene/*)
- Procedural device, higher fidelity: chamfered rounded body (real thickness 12mm-proportion), beveled bezel, glass front with clearcoat, emissive screen showing an animated Blip, metal ring + loop with a small pendulum physics (swings when the page scrolls, on drag, and on `shake`).
- Blip on screen (canvas texture, 60fps only when visible): blinks on a random 3-6s timer ONLY as a living idle (this is the one allowed blink), eyes follow the pointer, moods animate (happy bounce, sleepy droop + z, alert ping dot + wiggle), `notify` bump plays the alert + a short vibrate wiggle, `shake` bump makes Blip dizzy (spiral eyes) for 1.5s.
- Contact shadow under/behind device, studio light (RoomEnvironment + key light), ACES tone mapping, DPR cap 2, device pauses when tab hidden; dark theme uses lower exposure and a faint rim light.
- Interaction: in hero, drag to rotate with inertia (listen on window pointer events when pointer is over #hero; canvas itself is pointer-events none). Double-click or the on-page 'Shake it' button bumps `shake`.
- Section rig: scene reads `state.section` (set by an IntersectionObserver in scene code for ids hero,pip,film,explode,colors,preorder,faq) and eases camera + model transform to that section's anchor. Wide (aspect>=1.2): device occupies the RIGHT 45% where text is LEFT; narrow: device small, parked above the text (never over text). In film/preorder/faq the device scales to ~0 or moves far off-frame so it never sits behind video/forms/accordion.
- WebGL failure: body.no-3d CSS fallback (hero shows a flat device illustration). Keep total JS small: three only imports used.

## Sections (ids unchanged + #film)
hero · pip · film · explode · colors · preorder · faq. Each section module exports default mount(el), owns its css.
- hero: h1 names category + buyer ("The smart buddy for your keys."), one hard fact line, primary CTA 'Pre-order Clasp' + text link 'See how it works'. Device assembles on load (parts slide in 900ms ease-out, screen boots Blip waking up).
- pip: interactive moods (state.mood), a 'Send a notification' button (bump notify) that also slides a minimal phone-style toast in the section ('Mom: are you home?') then Blip alerts; a 'Shake it' button (bump shake).
- film: two videos with tabs (B2 owns).
- explode: tall pinned chapter, 5 steps synced to state.explode, then spec table; add 3 big stat figures w/ count-up on enter: 'about 7 days' battery (estimated), '1.69-inch' display, 'USB-C' charging — no fake numbers.
- colors: radio swatches change the 3D model live; shows live price + 'Pre-order in {color}' button that opens the drawer with that colorway.
- preorder: not a page-centre form. A section summarising the offer (price, what's included: Clasp, 500 mAh battery; accessories to be confirmed), a primary 'Reserve yours' button that opens a right-side DRAWER (state.drawer) with a 3-step flow: 1 Account (sign in / create), 2 Your Clasp (colorway, quantity 1-5, shipping city + pincode), 3 Review & reserve → confirmation with reference id CLASP-XXXXXX. Focus trap, Esc closes, aria-modal, body scroll lock. Clear 'Reservation only. No payment is taken.' line.
- faq: native details/summary.

## Data layer
src/lib/api.js is the ONLY thing sections import for accounts/orders: signUp, signIn, signOut, currentUser, saveOrder, getOrder (async, return {ok,error,...}). Default adapter = localStorage mock (salted SHA-256, validators exported). Document in a comment how to swap to Firebase/Supabase (the user has Firebase elsewhere). Mock must say so in docs/README, not in the UI.

## Production plumbing
index.html: complete head (title, description, canonical placeholder, og/twitter, theme-color for both schemes, icons), JSON-LD Product (no price claims beyond pre-order, no ratings), manifest, robots.txt, sitemap.xml, og image 1200x630 in public/, favicon svg. Legal pages in public/legal/{privacy,terms,shipping-returns}.html styled with the same tokens, with a clear 'draft, to be reviewed by counsel' banner. Footer links to them.
Perf: Lighthouse perf >= 90 mobile target, no CLS, fonts preconnected, videos lazy, scene code-split (already via dynamic import), images/videos with dimensions.

## WOW LAYER (overrides "calm" wherever they clash; the user said v1 was "super bland" — this must feel like a launch event, not a template)
Think: Nothing/Teenage-Engineering-meets-Apple launch page. Confident, playful, cinematic, still precise.
1. Hero: giant wordmark 'CLASP' set in ~28vw display type BEHIND the device (device passes in front of it, 3D canvas is above the wordmark, below the headline); wordmark is a flat tone just off the bg (very low contrast) plus a slow horizontal text-stroke shimmer on hover. A soft coral light bloom behind the device (animated radial glow, slow breathing, ~8s) and fine film grain overlay (2-3% opacity, static SVG noise). Floating dust motes (30-60 tiny points, three.js Points, drift + depth blur) in the scene. Pointer spotlight: a faint radial highlight follows the cursor in hero (CSS var --mx/--my).
2. Device is alive: Blip wakes, looks at the cursor, blinks, can be petted (click/tap the device screen area or the 'Pet Blip' button bumps state.pet → happy bounce, little hearts/sparkles on screen), shake makes it dizzy. Ring swings with a real pendulum on scroll velocity.
3. Kinetic type: section headlines in #explode scroll-fill word by word (grey -> ink, driven by scroll progress inside the pinned chapter only). Large numerals count up on enter.
4. Annotated explosion: while #explode scrolls, DOM labels with 1px leader lines are projected from the 3D parts (scene writes --part-glass-x/y, --part-screen-x/y, --part-pcb-x/y, --part-battery-x/y, --part-shell-x/y as px on :root every frame while section=explode).
5. Colorway changes the whole page: choosing a colour tints the page (a very soft wash of the colour on section backgrounds via --tint, 600ms) and the device and the glow behind it.
6. Magnetic buttons (primary CTAs pull 6px toward the cursor, spring back), underline-draw links, cursor-aware buttons (a soft light follows the pointer inside the button). All disabled under reduced motion and on touch.
7. Marquee strip between hero and #pip: a slow infinite horizontal ticker of Blip's moods as large outlined words ("HAPPY • SLEEPY • ALERT • DIZZY • …"), pauses on hover, static under reduced motion. Marked aria-hidden.
8. Theme switch is a view-transition circle reveal from the toggle button (document.startViewTransition when available, else instant).
9. Subtle sound is OFF. No auto-playing audio.
10. Loading: a 600ms clean preloader mark is NOT wanted; instead the hero entrance is the loader (device assembles from 5 parts).
11. Scroll progress: a 2px accent line at the very top.
Performance guardrails: one WebGL context, DPR<=2, pause offscreen, no layout thrash (rAF only), `will-change` sparingly. Everything degrades under prefers-reduced-motion and no-WebGL.
