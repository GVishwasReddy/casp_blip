# Clasp — Smart buddy for your keys
Product: ESP32-S3 keychain companion (pet "Blip" lives on a 1.69" color screen). Reacts to motion (IMU), shows phone notifications over BLE, ~7 days battery (500 mAh), USB-C. Pre-order price Rs 4,999 incl. GST (placeholder). Colorways: Charcoal, Cream, Coral. Moods: happy, sleepy, alert (notification).
Do NOT use LILYGO / TTGO / M5 / Waveshare names. Do not call it a smartwatch. Do not invent reviews, press logos, or sales numbers. Specs are estimates: say "estimated".

## Look
Apple-like: huge calm type, generous whitespace, one accent (Coral #FF6B57), no gradients-as-decoration, no emoji, no card-in-card. Font: Inter (system fallback -apple-system). Light AND dark theme, equally polished, toggle in nav + respects prefers-color-scheme. Motion: ease-out, 400-700ms, honor prefers-reduced-motion.

## Architecture (vanilla JS + Vite + three.js, no framework)
- index.html: nav + <main> with one <section id=...> per module + footer
- src/styles/tokens.css  (theme variables; ONLY place colors live)  src/styles/base.css
- src/state.js  tiny store: get/set/subscribe. Keys: theme('light'|'dark'), colorway('charcoal'|'cream', shown as Black and White), mood('happy'|'sleepy'|'alert'), explode(0..1), user(null|{email,name})
- src/scene/index.js  ONE shared fixed full-viewport three.js canvas (#stage) behind the page. Procedural keychain model (rounded body, screen plane w/ canvas-texture face of Blip, ring, lanyard loop). Reads state; scroll-driven camera via CSS var --p (0..1 page progress) set in main.js. Must degrade to a static image/CSS if WebGL fails.
- Each section = src/sections/<name>.js exporting default mount(el) + its own src/sections/<name>.css imported by the module. Sections only touch their own files + state.js.
- Auth/pre-order is MOCK ONLY: localStorage, no backend, no real payment. Show a clear "Pre-order reservation, no payment taken" note. Validate email, password >= 8 chars. Never log passwords; store a salted SHA-256 via crypto.subtle (still mock).
- Accessibility: semantic landmarks, focus rings, 4.5:1 contrast both themes, buttons are <button>, forms have labels.
- Videos live in public/videos (mp4 + poster jpg), <video muted playsinline loop preload=none>, lazy.

## Ownership (agents)
A1 theme/tokens/base/nav/footer  A2 3D scene  A3 hero  A4 pip-moods + sensors section  A5 explode/specs section  A6 colorway configurator
A7 auth + preorder  A8 remotion videos  A9 AI-video prompt pack + posters  A10 QA (playwright, light/dark/mobile, a11y) + faq/pricing section
