# Project rules (read every session)

Whenever the user gives a new standing condition or preference, append it here in the same turn.

## Git and GitHub
- Repo: https://github.com/GVishwasReddy/casp_blip (public for now, do not make it private unless asked).
- Keep committing all new changes and push them to `origin main` after each batch of work.
- Never add `Co-Authored-By: Claude` or any "Generated with Claude" line to commits or PRs.
- Commit author email is the GitHub no-reply address (`219548227+GVishwasReddy@users.noreply.github.com`). Never publish the real email.
- Never commit `node_modules`, `dist`, `tests/shots`, `.claude`, `.impeccable`, secrets or `.env` files (see `.gitignore`).

## Product
- Product name: Clasp. Character on the screen: Blip. Visible text says Clasp and Blip (some internal names still say "pip").
- Stack: Vite, vanilla JS, three.js. Dev server: `npm run dev`. Build check: `npx vite build`.

## Working style
- When the user says to use subagents, use them (split by file so they do not collide).
- Check UI changes in the browser (1440x900 and a phone width) before calling them done.
- Keep Rs prices, colorways and legal copy consistent across `api.js`, `colors.js`, `preorder.js` and `firestore.rules`.
- Backend: Firebase (Auth + Firestore) via `src/lib/firebase-adapter.js`, used only when `VITE_FIREBASE_*` env vars are set; otherwise the localStorage mock. Run `npm test` and `npm run test:backend` after changing `api.js`, the adapter or the rules.
- Run `tests/qa.mjs` only against a dev server started in mock mode (`VITE_FIREBASE_API_KEY= npm run dev`). It signs up accounts and reserves orders, and refuses to run if the server uses the live Firebase project from `.env.local`.
- Never deploy the site (Firebase Hosting) without the user saying so; it makes the site public.
