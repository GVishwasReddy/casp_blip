# CLASP Dot

**Your keys have feelings now.**

CLASP Dot is a connected display for your key ring: a small round color screen that hangs on your keys or your bag. A character called **Dot** lives on that screen. It wakes up when you pick your things up, shows phone notifications and the song that's playing, and dozes off when you leave them still.

![The CLASP website: your keys have feelings now](website/docs/screenshots/hero.png)

> **Status: in development.** CLASP is not shipping yet. All specifications are estimates and may change. The pre-order flow takes reservations only: no payment is taken, and no ship date is set.

---

## Why CLASP

Keys and bags are the things you carry every time you leave home. CLASP gives them a little life, and something useful:

- **Dot reacts to you.** It perks up when you pick your keys up, gets sleepy when they sit still, and lets you know when something needs your attention.
- **Notifications you can't miss.** Messages and calls from your phone show on the screen over Bluetooth.
- **Now playing.** Your phone sends the current track from Spotify or Apple Music and Dot grooves along.
- **About a week per charge** (estimated), charged over USB-C.
- **Small and light.** About 48 mm across and about 30 g (both estimated).

![Alive on your keys: a key ring you can swing, with Dot reacting](website/docs/screenshots/film.png)

## Meet Dot

Dot has twelve expressions, each tied to a moment in your day:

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

![Dot's twelve expressions on the website](website/docs/screenshots/dot.png)

![Now playing: the current track on the screen](website/docs/screenshots/music.png)

## Specifications

All figures are estimates and may change before shipping.

| | |
|---|---|
| Screen | 1.69-inch round color |
| Battery | About 1 week per charge |
| Phone link | Bluetooth low energy |
| Charging | USB-C |
| Size | About 48 mm across |
| Weight | About 30 g |

![Specifications](website/docs/screenshots/specs.png)

## Colors and price

CLASP comes in **Black** and **White**.

**Pre-order price: Rs 4,999, including GST.** The price may change before launch. Accessories are still to be confirmed.

![CLASP Dot in black and in white](website/docs/screenshots/model.png)

![Choosing a color](website/docs/screenshots/colors.png)

## Pre-order

Reserving takes a minute: **Account** (email and password, Google, or an email link where the backend supports it), then **Your CLASP** (color, quantity, shipping city and a matching pincode), **Review**, and a **Payment** step. The payment step is a placeholder. Nothing is charged. Reservations only.

<p>
  <img src="website/docs/screenshots/preorder.png" alt="The pre-order drawer" width="68%">
  <img src="website/docs/screenshots/mobile-hero.png" alt="The site on a phone" width="28%">
</p>

## Roadmap

- [x] Product concept, industrial design and the Dot character
- [x] Launch website: interactive 3D device, Dot expressions, now-playing demo, pre-order reservations
- [x] Real accounts and reservations (Supabase and Firebase, both set up)
- [x] Dot's behaviour in a PC simulator: faces, notifications, music, clock, sleep and wake, focus time, a game, phone finder and friends ([`simulator/`](simulator/))
- [ ] Device firmware: the same behaviour running on the device
- [ ] CLASP phone app for iOS and Android: pairing, notification filters, music linking
- [ ] Hardware prototype, battery-life testing and final specifications
- [ ] Payments for pre-orders (Razorpay is the plan)
- [ ] Final legal text (privacy, terms and shipping and returns are drafts awaiting review)
- [ ] Ship dates, warranty and returns policy

---

## What is in this repository

| Folder | What it is |
|---|---|
| [`website/`](website/) | The CLASP launch site |
| [`simulator/`](simulator/) | Dot's behaviour, running on a Windows PC with a pretend phone beside it |

![Dot in the simulator, playing a song](simulator/docs/music.png)

New in the simulator: put Dot face down to focus, shake it for an answer, lean it to play catch, ring your phone from your keys, and let two Dots say hi. These are ideas being tried out, not promised features.

![New things Dot can do](simulator/docs/features.png)

To try the simulator you need g++ (MinGW-w64). It opens at http://localhost:5190. More in [`simulator/README.md`](simulator/README.md).

```powershell
cd simulator
.\build.ps1 -Test -Run
```

## The website

Vanilla JS, Vite and three.js. Everything below is in `website/`.

- A realistic 3D model of CLASP, made in Blender and lit like a studio photo, that you can drag. Dot's eyes follow your cursor, and you can tap or shake the device.
- Twelve Dot expressions, a spinning-record now-playing demo with distinct Spotify and Apple Music players, and a key ring you can swing.
- A color picker that recolors the 3D device, and a specifications section.
- A pre-order drawer with a progress bar, "keep me signed in", and a receipt when you finish.
- Light and dark themes, and support for reduced motion and devices without WebGL.

### Run it

Requires Node.js 18 or later.

```bash
cd website
npm install
npm run dev        # http://localhost:5173
npx vite build     # production build into dist/
npm run preview    # serve the build on http://localhost:4173
```

### The 3D model

The device is built in Blender by a script, so anyone can change it and rebuild it. The files are in [`website/tools/device/`](website/tools/device/):

| File | What it is |
|---|---|
| [`build.py`](website/tools/device/build.py) | Builds the model. Edit this one |
| [`clasp.blend`](website/tools/device/clasp.blend) | The built model, to open in Blender |
| [`src/scene/clasp.glb`](website/src/scene/clasp.glb) | The file the website loads |

To rebuild it you need Blender 5.2. Run this in `website/`:

```bash
blender --background --factory-startup --python tools/device/build.py
```

On a slow connection the site shows a simpler device first and swaps in the realistic one when it arrives. If the file can't be loaded, the simpler one stays.

### Backends

Accounts and reservations go through one module, `src/lib/api.js`. It validates every input, works out the total itself, and then uses one of three backends. Copy `.env.example` to `.env.local` and set `VITE_BACKEND` to pick one, or leave it empty and the first configured backend wins (Supabase, then Firebase, then the mock).

| Backend | Sign-in | Data |
|---|---|---|
| **Supabase** | Google, password, email link | Postgres with row-level security (`supabase/`) |
| **Firebase** | Google, password | Firestore `orders/{uid}` with `firestore.rules` |
| **Mock** | Password, in this browser only | localStorage. No server and no real security |

Setup for each is in [`website/docs/BACKEND.md`](website/docs/BACKEND.md). Only one backend is active per build, and nothing syncs between them yet.

### Tests

```bash
npm test                    # api.js, 3D rig and key-ring checks (the same ones CI runs)
npm run test:firebase       # Firebase rules and end-to-end checks on local emulators (needs Java 21)
npx playwright install chromium
VITE_BACKEND=mock npm run dev   # in one terminal, then in another:
node tests/qa.mjs           # smoke test: layout, themes, 3D scene, pre-order flow
```

Always start the dev server with `VITE_BACKEND=mock` before running `tests/qa.mjs`. It signs up accounts and places reservations, and it refuses to run against a real backend.

### Website layout

```
index.html                  Page shell, SEO metadata, loader
src/main.js                 Boots the sections, 3D scene, theme and scroll progress
src/state.js                Tiny store: theme, colorway, mood, user, drawer
src/scene/                  three.js device model, Dot's face and the camera rig
src/scene/clasp.glb         The device model the scene loads (src/scene/model.js stands in if it is late or fails)
tools/device/               Blender source of that model, and how to rebuild it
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

`npm run deploy:preview` builds the site and publishes a temporary preview URL on Firebase Hosting (it expires after 30 days). Previews are always built on the mock backend (`.env.preview`), so they never create real accounts or orders. The main address is not published yet.

Before going live:

- Replace the `https://clasp.example/` placeholder in `index.html`, `public/sitemap.xml` and `public/robots.txt` with the real domain.
- Add your own SMTP to Supabase (its built-in mailer is rate limited) and turn on email verification in Firebase.
- Choose a payment provider and build the payment step.
- Have the legal pages in `public/legal/` reviewed and remove their draft banners.
