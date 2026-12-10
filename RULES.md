# Project rules (read every session)

Whenever the user gives a new standing condition or preference, append it here in the same turn.

## Git and GitHub
- Repo: https://github.com/GVishwasReddy/casp_blip (public for now, do not make it private unless asked).
- Keep committing all new changes and push them to `origin main` after each batch of work.
- Never add `Co-Authored-By: Claude` or any "Generated with Claude" line to commits or PRs.
- Commit author email is the GitHub no-reply address (`219548227+GVishwasReddy@users.noreply.github.com`). Never publish the real email.
- Never commit `node_modules`, `dist`, `tests/shots`, `.claude`, `.impeccable`, secrets or `.env` files (see `.gitignore`).

## Product
- Clasp goes on bags and on keys; show both uses, not only bags.
- Product name: Clasp. Character on the screen: Blip. Visible text says Clasp and Blip (some internal names still say "pip").
- Never publish hardware internals on the site (it is a product we sell): no teardown or exploded view, no parts list, chip or sensor names, or battery capacity.
- Stack: Vite, vanilla JS, three.js. Dev server: `npm run dev`. Build check: `npx vite build`.
- Backend: Supabase (see `docs/BACKEND.md`), Razorpay for payments later. Until then no payment is taken and no card details are typed into the site.

- Look: monochrome only. Off-white page (`#F4F3EF`), black, and several layered shades of barely warm grey (tokens in `src/styles/tokens.css`); no coral or any other hue; the one exception is Google's "G" on the sign-in button. Colorways are Black and White (ids stay `charcoal` and `cream`). Still professional and attractive to customers, never plain or "AI-made". Section blocks are styled in `src/styles/pop.css`.

## Working style
- When the user says to use subagents, use them (split by file so they do not collide).
- Check UI changes in the browser (1440x900 and a phone width) before calling them done.
- Keep Rs prices, colorways and legal copy consistent across `api.js`, `colors.js` and `preorder.js`.
