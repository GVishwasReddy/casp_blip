# CLASP backend

Supabase (Postgres, Auth). Without the two keys below the site runs on a local mock: no server, no Google, accounts live in the browser.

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

## Payments (later)
`startPayment()` in `src/lib/api.js` and the Payment panel in `preorder.js` are the interface; nothing is charged.
Plan: Razorpay (UPI, cards, net banking). A Supabase Edge Function creates the order from the `orders.total` in the database,
and verifies the payment signature on the server before marking anything paid. Card details stay inside Razorpay Checkout.
