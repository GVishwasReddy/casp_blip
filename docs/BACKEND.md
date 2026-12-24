# CLASP backend

The site supports two real backends, both already set up, plus a local mock. `src/lib/api.js` picks one when the page loads:

| `VITE_BACKEND` | Needs | Sign-in | Data |
|---|---|---|---|
| `supabase` | `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | Google, password, email link | Postgres with row-level security (`supabase/`) |
| `firebase` | `VITE_FIREBASE_API_KEY`, `_AUTH_DOMAIN`, `_PROJECT_ID`, `_APP_ID` | Google, password | Firestore `orders/{uid}` with `firestore.rules` |
| `mock` | nothing | password only, in this browser | localStorage, no server and no real security |

Leave `VITE_BACKEND` empty and it picks Supabase if its keys are set, otherwise Firebase if its keys are set, otherwise the mock. Only one backend is active at a time, so a reservation is stored in one place. Nothing syncs between them yet (see "Using both" below). The Firebase code only downloads when Firebase is the chosen backend.

## Supabase

## Connect it (once)
1. Create a project at https://supabase.com (region: Mumbai).
2. SQL Editor: paste `supabase/schema.sql` and run it. Database already set up from an older schema? Run the files in `supabase/migrations/` instead.
3. Create `.env.local` in the project root (git ignores it), then restart `npm run dev`:
   ```
   VITE_SUPABASE_URL=https://YOUR-REF.supabase.co
   VITE_SUPABASE_ANON_KEY=your anon / publishable key
   ```
   Only ever the anon (publishable) key. The `service_role` key must never be in this site.
4. Google: in Google Cloud Console create an OAuth client (Web), redirect URI `https://YOUR-REF.supabase.co/auth/v1/callback`.
   Paste its client ID and secret into Supabase, Authentication, Providers, Google.
5. Supabase, Authentication, URL Configuration: set the site URL and add `http://localhost:5173/` and the live URL to Redirect URLs.
6. Set the same two variables wherever the site is built for production.

Email confirmation is on by default; new email accounts must click the link before signing in.
Supabase's built-in mailer is rate limited, so add your own SMTP before launch.

## Firebase
The project is `clasp-preorders` (linked in `.firebaserc`). It has Email/Password and Google sign-in enabled, and a Firestore database in `asia-south1` (Mumbai).

1. Copy `.env.example` to `.env.local` and fill in the four `VITE_FIREBASE_*` values from Firebase console > Project settings > Your apps > "CLASP site". They are public web identifiers, not secrets.
2. `npm run deploy:rules` publishes `firestore.rules`. The rules re-check the total (`qty x 4999`), quantity, colourway, that the city is on the shipping list and the pincode matches it, owner-only access and server timestamps. The city list in the rules is generated from `CITIES` in `src/lib/api.js`: after changing it run `npm run rules:cities` (`npm test` fails if they drift apart).
3. Auth settings live in `firebase.json` (`auth.providers`). To change the Google sign-in contact email, use a temporary config file that is not committed.
4. Test against the local emulators (needs Java 21): `npm run emulators`, or run `npm run test:firebase` for the rules tests and an end-to-end run of `api.js` on Firebase.

Firebase Hosting serves previews of the built site: `npm run deploy:preview` publishes a temporary preview URL that expires after 30 days. It is always built in mock mode (`.env.preview`), so it never touches real accounts or orders. The main address stays unpublished until you decide to deploy.

## Using both
Today each visitor's account and reservation lives in whichever backend the build was configured for. To have orders land in both, a sync is needed, for example a Supabase Edge Function that receives each Firestore reservation. Firebase Cloud Functions need a paid plan, so a scheduled script that copies from Firestore into Supabase is the cheaper start. Neither exists yet.

## Payments (later)
`startPayment()` in `src/lib/api.js` and the Payment panel in `preorder.js` are the interface; nothing is charged.
Plan: Razorpay (UPI, cards, net banking). A Supabase Edge Function creates the order from the `orders.total` in the database,
and verifies the payment signature on the server before marking anything paid. Card details stay inside Razorpay Checkout.
