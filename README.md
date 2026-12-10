# CLASP

**A connected display for your key ring.**

CLASP is a small color screen that hangs on your keys or your bag. A character called **Blip** lives on that screen. It wakes up when you pick your things up, shows phone notifications and the song that's playing, and dozes off when you leave them still.

![CLASP: a connected display for your key ring](docs/screenshots/hero.png)

> **Status: in development.** CLASP is not shipping yet. All specifications are estimates and may change. The pre-order flow takes reservations only: no payment is taken, and no ship date is set.

---

## Why CLASP

Keys and bags are the things you carry every time you leave home. CLASP gives them a little life, and something useful:

- **Blip reacts to you.** It perks up when you pick your keys up, gets sleepy when they sit still, and lets you know when something needs your attention.
- **Notifications you can't miss.** Messages and calls from your phone show on the screen over Bluetooth.
- **Now playing.** Your phone sends the current track from Spotify or Apple Music and Blip grooves along.
- **About a week per charge** (estimated), charged over USB-C.
- **Small and light.** About 48 x 38 mm and about 30 g (both estimated).

![Alive on your keys: a key ring you can swing, with Blip reacting](docs/screenshots/film.png)

## Meet Blip

Blip has twelve expressions, each tied to a moment in your day:

| Expression | When it shows |
|---|---|
| Happy | You pick up your keys |
| Sleepy | Your keys are left still |
| Alert | A call or message arrives |
| Delighted | You tap the screen |
| Dizzy | You shake it hard |
| Winking | You say hello |
| Loved | Someone special texts |
| Cool | You head out |
| Grooving | A song is playing |
| Surprised | A big update lands |
| Missed you | A call goes unanswered |
| Charging | You plug in USB-C |

![Blip's twelve expressions on the website](docs/screenshots/blip.png)

![Now playing: the current track on the screen](docs/screenshots/music.png)

## Specifications

All figures are estimates and may change before shipping.

| | |
|---|---|
| Screen | 1.69-inch color, 240 x 280 |
| Battery | About 1 week per charge |
| Phone link | Bluetooth low energy |
| Charging | USB-C |
| Size | About 48 x 38 mm |
| Weight | About 30 g |

![Specifications](docs/screenshots/specs.png)

## Colors and price

CLASP comes in **Black** and **White**.

**Pre-order price: Rs 4,999, including GST.** The price may change before launch. Accessories are still to be confirmed.

![Choosing a color](docs/screenshots/colors.png)

## Pre-order

Reserving takes a minute: **Account** (email and password, Google, or an email link where the backend supports it), then **Your CLASP** (color, quantity, shipping city and a matching pincode), **Review**, and a **Payment** step. The payment step is a placeholder. Nothing is charged. Reservations only.

<p>
  <img src="docs/screenshots/preorder.png" alt="The pre-order drawer" width="68%">
  <img src="docs/screenshots/mobile-hero.png" alt="The site on a phone" width="28%">
</p>

## Roadmap

- [x] Product concept, industrial design and the Blip character
- [x] Launch website: interactive 3D device, Blip expressions, now-playing demo, pre-order reservations
- [x] Real accounts and reservations (Supabase and Firebase, both set up)
- [ ] Device firmware: Blip animations and the notification and media features
- [ ] CLASP phone app for iOS and Android: pairing, notification filters, music linking
- [ ] Hardware prototype, battery-life testing and final specifications
- [ ] Payments for pre-orders (Razorpay is the plan)
- [ ] Final legal text (privacy, terms and shipping and returns are drafts awaiting review)
- [ ] Ship dates, warranty and returns policy

---

## The website

This repository is the CLASP launch site. Vanilla JS, Vite and three.js.

- A real-time 3D model of CLASP that you can drag. Blip's eyes follow your cursor, and you can tap or shake the device.
- Twelve Blip expressions, a spinning-record now-playing demo with distinct Spotify and Apple Music players, and a key ring you can swing.
- A color picker that recolors the 3D device, and a specifications section.
- A pre-order drawer with a progress bar, "keep me signed in", and a receipt when you finish.
- Light and dark themes, optional sound effects, and support for reduced motion and devices without WebGL.

### Run it

Requires Node.js 18 or later.

```bash
npm install
npm run dev        # http://localhost:5173
npx vite build     # production build into dist/
npm run preview    # serve the build on http://localhost:4173
```

### Backends

Accounts and reservations go through one module, `src/lib/api.js`. It validates every input, works out the total itself, and then uses one of three backends. Copy `.env.example` to `.env.local` and set `VITE_BACKEND` to pick one, or leave it empty and the first configured backend wins (Supabase, then Firebase, then the mock).

| Backend | Sign-in | Data |
|---|---|---|
| **Supabase** | Google, password, email link | Postgres with row-level security (`supabase/`) |
| **Firebase** | Google, password | Firestore `orders/{uid}` with `firestore.rules` |
| **Mock** | Password, in this browser only | localStorage. No server and no real security |

Setup for each is in [`docs/BACKEND.md`](docs/BACKEND.md). Only one backend is active per build, and nothing syncs between them yet.

### Tests

```bash
npm test                    # api.js, 3D rig and key-ring checks (the same ones CI runs)
npm run test:firebase       # Firebase rules and end-to-end checks on local emulators (needs Java 21)
npx playwright install chromium
VITE_BACKEND=mock npm run dev   # in one terminal, then in another:
node tests/qa.mjs           # smoke test: layout, themes, 3D scene, pre-order flow
```

Always start the dev server with `VITE_BACKEND=mock` before running `tests/qa.mjs`. It signs up accounts and places reservations, and it refuses to run against a real backend.

### Project layout

```
index.html                  Page shell, SEO metadata, loader
src/main.js                 Boots the sections, 3D scene, theme and scroll progress
src/state.js                Tiny store: theme, colorway, mood, user, drawer
src/scene/                  three.js device model, Blip's face and the camera rig
src/sections/<name>.js      One module and one stylesheet per section
src/lib/api.js              Accounts and reservations (the only data layer sections use)
src/lib/supabase.js         Supabase adapter
src/lib/firebase-adapter.js Firebase adapter, loaded only when Firebase is the backend
supabase/                   Schema and migrations
firestore.rules             Server-side checks for Firebase reservations
firebase.json               Rules, emulators and Hosting config
public/                     Favicon, share image, manifest, robots, sitemap, draft legal pages
docs/                       Product brief, design notes, backend setup, README screenshots
```

Prices, colors and cities are set in several places that must stay in sync: `src/lib/api.js`, `src/sections/colors.js`, `src/sections/preorder.js`, `supabase/schema.sql` and `firestore.rules`.

### Previews and going live

`npm run deploy:preview` builds the site and publishes a temporary preview URL on Firebase Hosting (it expires after 7 days). Previews are always built on the mock backend (`.env.preview`), so they never create real accounts or orders. The main address is not published yet.

Before going live:

- Replace the `https://clasp.example/` placeholder in `index.html`, `public/sitemap.xml` and `public/robots.txt` with the real domain.
- Add your own SMTP to Supabase (its built-in mailer is rate limited) and turn on email verification in Firebase.
- Choose a payment provider and build the payment step.
- Have the legal pages in `public/legal/` reviewed and remove their draft banners.
