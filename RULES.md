# Project rules (read every session)

Whenever the user gives a new standing condition or preference, append it here in the same turn.

## Git and GitHub
- Layout on `main`: the site lives in `website/`, Dot's behaviour and the PC simulator in `simulator/`. Only project-wide files stay at the top level. Paths and commands for the site below are inside `website/`.
- Repos (both public for now, do not make either private unless asked): `origin` = https://github.com/meghmavani/CLASP and `parent` = https://github.com/GVishwasReddy/casp_blip.
- Keep committing all new changes and push `main` to BOTH `origin` and `parent` after each batch of work, and keep both up to date. Never force-push.
- Phone app work goes on the `phone-app` branch: commit it and push that branch to `GVishwasReddy/casp_blip` after each batch, without asking each time. Merging it into `main` is a separate decision.
- Never add `Co-Authored-By: Claude` or any "Generated with Claude" line to commits or PRs.
- Commit author email is the GitHub no-reply address (`219548227+GVishwasReddy@users.noreply.github.com`). Never publish the real email.
- Never commit `node_modules`, `dist`, `tests/shots`, `.claude`, `.impeccable`, secrets or `.env` files (see `.gitignore`).

## Product
- Clasp goes on bags and on keys; show both uses, not only bags.
- Product name: Clasp. Character on the screen: Dot (it was called Blip before). The full product name is "CLASP Dot". Visible text says Clasp and Dot (some internal names still say "pip").
- The device and its screen are round, everywhere they are shown (3D model, key ring, close-ups, tiles).
- Never publish hardware internals on the site (it is a product we sell): no teardown or exploded view, no parts list, chip or sensor names, or battery capacity.
- Stack: Vite, vanilla JS, three.js. Dev server: `npm run dev`. Build check: `npx vite build`.
- Backends: Supabase AND Firebase are both set up and both supported (see `docs/BACKEND.md`); `VITE_BACKEND` picks one, Supabase wins when both are configured. Razorpay for payments later. Until then no payment is taken and no card details are typed into the site.

- Look: a dark, cinematic page built on the layout of ThreeUI's "Kage" landing page, without its temple theme or imagery: giant CLASP wordmark behind the device, ruled chapter lines, uppercase light headings, atlas plates, pill buttons. The page is black, white and neutral grey only (R=G=B), including Google's "G" on the sign-in button. The one colour on the page is Dot's screen (Kao's coral phosphor). Dark is the default theme; the light theme stays supported. Colorways are Black and White (ids stay `charcoal` and `cream`).
- Dot's face is **Kao**, a tiny terminal that types kaomoji. `src/lib/kao.js` is the only place a face is drawn: use it wherever Dot appears, and do not restyle its colours, glow, scanlines or timing (approved as is).
- Layout: the 3D device never sits over or under another section; no repeated price or Pre-order blocks back to back.
- Music: shows as a spinning record, and Spotify and Apple Music must look clearly different (shape and light/dark, not just the name).

- Phone app (`app/`): Kotlin, one codebase for Android and iPhone, in the same design language as the site and device. It must work well on slab phones, and also on folds and flips (open, half-folded and cover screen).

## Working style
- When the user says to use subagents, use them (split by file so they do not collide).
- Check UI changes in the browser (1440x900 and a phone width) before calling them done.
- Keep Rs prices, colorways, cities and legal copy consistent across `api.js`, `colors.js`, `preorder.js`, `supabase/schema.sql` (plus its migrations) and `firestore.rules`.
- Run `node tests/auth.check.mjs`, `node tests/rig.check.mjs` and `node tests/swing.check.mjs` (CI runs the same; `npm test` runs all three) after changing `api.js`, the rig or the swing. After changing the Firebase adapter or `firestore.rules`, run `npm run test:firebase` (needs Java 21).
- Run `tests/qa.mjs` only against a dev server started in mock mode (`VITE_BACKEND=mock npm run dev`). It signs up accounts and reserves orders, and refuses to run if the server is wired to a real backend from `.env.local`.
- Never deploy the site (Firebase Hosting, `clasp-preorders`) without the user saying so; a deploy makes the site public. Temporary preview channels (`npm run deploy:preview`) are fine when asked. 
- README, docs and everything in `simulator/` (comments included) are public too: apply the same hardware-internals rule to them (no chip or sensor names, battery capacity, parts list or teardown images).
- Keep `CONTEXT.md` current: after any batch of work that changes a decision, open item, live infrastructure or gotcha, edit the hand-written parts in the same turn, run `npm run context`, and commit both. It is public, so no keys, passwords, hosts, email addresses or hardware internals in it.
