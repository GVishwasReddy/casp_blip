# CLASP

**The smart buddy for your keys.**

CLASP is a small keychain device with a colour screen. A character called **Blip** lives on that screen. Blip wakes up when you pick up your keys, shows your phone's notifications and the song you're playing, and dozes off when you put your keys down.

![CLASP hero: the device with Blip on screen](docs/screenshots/hero.png)

> **Status: in development.** CLASP is not shipping yet. All specs are estimates and may change. The pre-order flow only takes reservations. No payment is collected, and no ship date has been set.

---

## Why CLASP

Keys are the one thing you carry every time you leave home. CLASP adds a little life to them, and something useful:

- **A pet that notices you.** Blip has moods. It perks up when the motion sensor feels you pick up your keys, gets sleepy when they sit still, and becomes alert when something needs your attention.
- **Notifications you can't miss.** Messages and calls from your phone arrive over Bluetooth Low Energy and show up on Blip's screen.
- **Now playing, on your keys.** Your phone sends the current track (Spotify, Apple Music) to CLASP, and Blip bobs along.
- **About a week per charge (estimated).** A 500 mAh battery and a sleep mode that kicks in when the keys are idle. It charges over USB-C.
- **Small enough to forget it's there.** About 48 x 38 mm and about 30 g (both estimated).

## Meet Blip

| Mood | When it happens |
|---|---|
| **Happy** | You pick up your keys, and Blip perks up. |
| **Sleepy** | The keys sit still, so Blip dozes off to save power. |
| **Alert** | A call or message comes in, and Blip lets you know. |
| **Dizzy** | You shake the keys, and Blip's eyes spin for a moment. |

You can also pet Blip by tapping it, and it reacts with a happy bounce.

![Meet Blip: moods, a notification arriving, and feature list](docs/screenshots/blip.png)

![Now playing: the current track on Blip's screen](docs/screenshots/music.png)

## Inside the device

![Exploded view: glass, screen, board, battery, shell](docs/screenshots/explode.png)

From front to back, CLASP has five layers: a glass window, a 1.69-inch colour screen, a board with the motion sensor and Bluetooth chip, a 500 mAh battery, and the shell with its key ring.

| | Specification (estimated, may change) |
|---|---|
| Display | 1.69-inch, 240 x 280, colour |
| Chip | Dual-core ESP32-S3 with Bluetooth LE |
| Motion | 6-axis sensor (accelerometer + gyroscope) |
| Battery | About 500 mAh, about a week of mixed use |
| Charging | USB-C |
| Size | About 48 x 38 mm |
| Weight | About 30 g |
| Phones | Designed for iPhone and Android over Bluetooth LE |
| Water resistance | Not rated yet |

![Spec sheet with headline figures](docs/screenshots/specs.png)

## Colours and price

CLASP comes in three colourways:

- **Charcoal**: quiet and sharp.
- **Cream**: soft and warm.
- **Coral**: hard to lose.

**Pre-order price: Rs 4,999, including GST.** The price may change before launch. The box includes CLASP with its built-in 500 mAh battery. Accessories are still to be confirmed.

![Colour picker with the Coral device and price](docs/screenshots/colors.png)

## How it works

```
 Phone (CLASP app)  --Bluetooth LE-->  CLASP device
  - notifications                        - ESP32-S3 runs Blip
  - now playing                          - 6-axis sensor sets the mood
  - settings, pairing                    - 1.69" screen shows Blip and alerts
```

1. **Pair** CLASP with the CLASP phone app (planned for launch) over Bluetooth LE.
2. **Choose** which apps can send notifications to your keys, and link your music app.
3. **Carry** it. The motion sensor wakes Blip when you move and puts it to sleep when you don't, which is how the battery lasts.

## Roadmap

- [x] Product concept, industrial design and the Blip character
- [x] Launch website with an interactive 3D device, pre-order reservations, and light and dark themes
- [ ] Device firmware: Blip animations, mood engine, BLE notification and media profiles
- [ ] CLASP phone app for iOS and Android: pairing, notification filters, music linking
- [ ] Hardware prototype, battery-life testing, and final specs
- [x] Real accounts and reservations on Firebase (Auth and Firestore, with server-side rules)
- [ ] Payments for pre-orders
- [ ] Final legal text (privacy, terms, shipping and returns are drafts awaiting review by counsel)
- [ ] Ship dates, warranty and returns policy

---

## The website

This repository holds the CLASP launch site. It is the product's storefront, and its live demo works like a working prototype of Blip's behaviour.

<p>
  <img src="docs/screenshots/hero-dark.png" alt="Dark theme" width="68%">
  <img src="docs/screenshots/mobile-hero.png" alt="Phone layout" width="28%">
</p>

**What's on the page**

- A real-time 3D model of CLASP (three.js) that you can drag to rotate. Blip's eyes follow your cursor, and you can pet the device or shake it.
- An interactive Blip demo: switch moods, send a test notification, pet or shake it.
- A now-playing demo using sample tracks.
- A scroll-driven exploded view with labelled parts, then the spec sheet.
- A colour picker that recolours the 3D device and tints the page.
- A three-step pre-order drawer (Account, Your CLASP, Review) that ends with a `CLASP-XXXXXX` reservation reference.
- An FAQ, light and dark themes, optional synthesized sound effects, and support for reduced motion and devices without WebGL.

### Run it locally

Requires Node.js 18 or later.

```bash
npm install
npm run dev        # http://localhost:5173
npx vite build     # production build into dist/
npm run preview    # serve the build on http://localhost:4173
```

QA smoke test (Playwright; start the dev server first):

```bash
npx playwright install chromium
node tests/qa.mjs  # light and dark, 1440x900 and 390x844; screenshots go to tests/shots/
```

### Project layout

```
index.html               Page shell, SEO metadata, JSON-LD product, loader
src/main.js              Boots sections, scene, theme, scroll progress
src/state.js             Tiny store: theme, colorway, mood, explode, user, drawer
src/scene/               three.js device model, Blip's face, camera rig, background tiles
src/sections/<name>.js   One module and one stylesheet per section (hero, pip, music, explode, colors, preorder, faq, ...)
src/lib/api.js           Accounts and reservations (the only data layer the sections use)
src/lib/firebase-adapter.js  Firebase Auth + Firestore backend, loaded only when configured
src/lib/sfx.js           WebAudio sound effects
src/styles/              Design tokens (the only place colours live) and base styles
firestore.rules          Server-side checks for reservations
firebase.json            Emulators, rules and Hosting config
public/                  Favicon, OG image, manifest, robots, sitemap, draft legal pages
docs/                    Product brief, art direction, QA notes, README screenshots
```

### Backend

`src/lib/api.js` is the only data layer the sections use: `signUp`, `signIn`, `signOut`, `currentUser`, `saveOrder` and `getOrder`. It validates every input (email, password length, 6-digit Indian PIN code, quantity 1 to 5, colourway) and computes the total itself. It then hands off to one of two backends, chosen at build time:

| Backend | When | What it does |
|---|---|---|
| **Firebase** | `VITE_FIREBASE_*` values are set | Firebase Auth (email and password) and one Firestore document per account at `orders/{uid}`. The SDK is code-split (about 70 kB gzipped) and only loads in this mode. |
| **Mock** | Nothing is configured (default) | Stores data in localStorage only. No server, no real security, no payment. A production build logs a warning in this mode. |

`firestore.rules` checks everything again on the server. Users can read only their own reservation, `total` must equal `qty x 4999`, and quantity, colourway, PIN code, city and the `CLASP-XXXXXX` reference format are validated. Timestamps come from the server, and editing a reservation keeps its reference. Deletes and every other collection are closed. Payments are not part of this yet.

**The CLASP Firebase project**

The project is `clasp-preorders` (committed in `.firebaserc`). It has Email/Password sign-in enabled (declared in `firebase.json`) and a Firestore database in `asia-south1` (Mumbai), with `firestore.rules` published. The website has not been deployed to Firebase Hosting yet.

To use it locally, copy `.env.example` to `.env.local` and fill in the four `VITE_FIREBASE_*` values from Firebase console > Project settings > Your apps > "CLASP site". These are public client identifiers, not secrets. `.env.local` is gitignored.

- `npm run deploy:rules` publishes `firestore.rules`.
- `npx firebase deploy --only auth` applies the sign-in settings in `firebase.json`.
- `npm run deploy` builds the site and publishes it on Firebase Hosting together with the rules (this makes the site public).

To set up a different project, create it, enable Authentication > Email/Password, create a Firestore database, point `.firebaserc` at it and fill in `.env.local`.

**Run against the local emulators** (requires Java 21 or later)

```bash
npm run emulators          # Auth on :9099, Firestore on :8080, emulator UI on :4000
# .env.local: VITE_FIREBASE_API_KEY=demo-key, VITE_FIREBASE_PROJECT_ID=demo-clasp, VITE_FIREBASE_EMULATOR_HOST=127.0.0.1
npm run dev
```

**Tests**

```bash
npm test                   # api.js on the mock: validation, accounts, reservations
npm run test:backend       # starts the emulators, runs the Firestore rules tests and api.js on Firebase end to end
```

Prices and colourways are set in four places that must stay in sync: `src/lib/api.js`, `src/sections/colors.js`, `src/sections/preorder.js` and `firestore.rules`.

### Before going live

- Replace the `https://clasp.example/` placeholder in `index.html`, `public/sitemap.xml` and `public/robots.txt` with the real domain.
- Connect the Firebase project (see above) and choose a payment provider.
- In Firebase Auth, consider turning on email verification and email enumeration protection.
- Have the legal pages in `public/legal/` reviewed and remove their draft banners.
