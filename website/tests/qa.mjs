// QA smoke test. Assumes the site is already served at BASE (dev server: `npm run dev`, port 5173).
// Usage: node tests/qa.mjs   (needs the `playwright` devDependency and a Chromium install)
// Start the server in MOCK mode so the pre-order flow cannot create accounts in a real Supabase or Firebase project:
//   PowerShell: $env:VITE_BACKEND='mock'; npm run dev      bash: VITE_BACKEND=mock npm run dev
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const BASE = process.env.BASE || 'http://localhost:5173';
const here = dirname(fileURLToPath(import.meta.url));

// Safety: this test signs up accounts and reserves orders. Refuse to run when the server is wired to a real backend (from .env.local).
const apiSrc = await fetch(`${BASE}/src/lib/api.js`).then((r) => r.text()).catch(() => '');
const forcedMock = /"VITE_BACKEND"\s*:\s*"mock"/.test(apiSrc);
if (!forcedMock && /[a-z0-9-]+\.supabase\.co|AIza[0-9A-Za-z_-]{20,}/.test(apiSrc)) {
  console.error('[qa] The dev server is wired to a real backend. Restart it with VITE_BACKEND=mock (see the note at the top of this file) and rerun.');
  process.exit(2);
}
const shotsDir = join(here, 'shots');
mkdirSync(shotsDir, { recursive: true });

const themes = ['light', 'dark'];
const viewports = [
  { w: 1440, h: 900 },
  { w: 390, h: 844 },
];
// Headless WebGL: try each launch arg set in order and keep the first that yields a WebGL2 context.
const GL_ARG_SETS = [
  ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'],
  ['--use-angle=swiftshader'],
  [],
];
// Offline sandboxes cannot reach Google Fonts; those load failures are not app defects.
const IGNORED_ERROR = /fonts\.(googleapis|gstatic)\.com|Failed to load resource/;

const checks = [];
const check = (name, pass, detail = '') => checks.push({ name, pass: !!pass, detail: pass ? '' : String(detail) });

async function launchWithWebGL() {
  for (const args of GL_ARG_SETS) {
    const b = await chromium.launch({ args });
    const page = await b.newPage();
    const hasGL = await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2'));
    await page.close();
    if (hasGL) return { browser: b, args };
    await b.close();
  }
  return { browser: await chromium.launch({ args: [] }), args: [] };
}

const { browser, args: glArgs } = await launchWithWebGL();
const sectionIds = ['hero', 'pip', 'music', 'film', 'explode', 'colors', 'preorder', 'faq'];

const openContexts = [];
async function newPage(theme, vp) {
  const context = await browser.newContext({ viewport: { width: vp.w, height: vp.h } });
  openContexts.push(context);
  // index.html reads localStorage 'clasp-theme' before paint
  await context.addInitScript((t) => localStorage.setItem('clasp-theme', t), theme);
  const page = await context.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error' && !IGNORED_ERROR.test(m.text())) errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  return { context, page, errors };
}

// Runs one (theme, viewport) case; retries when the page reloads under the script (dev-server HMR or dep optimizing).
async function withRetry(label, fn) {
  for (let attempt = 1; ; attempt++) {
    const mark = checks.length;
    const ctxMark = openContexts.length;
    try { return await fn(); } catch (e) {
      // Close WebGL contexts from the failed attempt; leaked 3D scenes make later attempts stall.
      await Promise.all(openContexts.splice(ctxMark).map((c) => c.close().catch(() => {})));
      const transient = /destroyed|closed|navigation|Cannot find context|Protocol error|Timeout/i.test(String(e?.message));
      if (!transient || attempt >= 4) {
        // Record the case as failed and keep going, so the report still covers every other case.
        checks.length = mark;
        check(`${label}: case completed without error`, false, String(e?.message).split('\n')[0]);
        return;
      }
      checks.length = mark;
      await new Promise((r) => setTimeout(r, 2000)); // let the dev server finish reloading
      console.error(`[qa] retrying ${label} (attempt ${attempt + 1}) after: ${e.message.split('\n')[0]}`);
    }
  }
}

try {
  // 1. Layout, sections, screenshots, 3D canvas, theme toggle (per theme x viewport)
  for (const theme of themes) {
    for (const vp of viewports) {
      const label = `${theme}-${vp.w}`;
      await withRetry(label, async () => {
      const { context, page, errors } = await newPage(theme, vp);
      await page.goto(BASE, { waitUntil: 'load' });
      // The Vite dev server can reload the page once while it optimizes deps; let that settle first.
      await page.waitForTimeout(2500);
      await page.waitForLoadState('load');
      await page.waitForFunction(() => document.querySelector('#hero')?.innerHTML.trim().length > 0, null, { timeout: 15000 }).catch(() => {});
      await page.waitForTimeout(1500);

      // Scroll once through the page so scroll-driven scenes and reveals settle before capture.
      const total = await page.evaluate(() => document.documentElement.scrollHeight);
      for (let y = 0; y < total; y += 400) {
        await page.evaluate((yy) => window.scrollTo(0, yy), y);
        await page.waitForTimeout(120);
      }
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.waitForTimeout(800);
      await page.screenshot({ path: join(shotsDir, `${label}-full.png`), fullPage: true, timeout: 30000, animations: 'allow' });

      // Per-section captures: used to judge text vs canvas-device overlap by eye (check 1).
      for (const id of sectionIds) {
        const loc = page.locator(`section#${id}`);
        if (await loc.count()) {
          await loc.scrollIntoViewIfNeeded();
          await page.waitForTimeout(300);
          // Clip capture, not loc.screenshot: element screenshots wait for animations to stop, which never happens with the 3D scene running.
          const box = await loc.boundingBox();
          if (box) await page.screenshot({ path: join(shotsDir, `${label}-${id}.png`), clip: { x: 0, y: box.y, width: vp.w, height: Math.min(box.height, 4000) }, fullPage: true, timeout: 15000, animations: 'allow' }).catch(() => {});
        }
      }

      const info = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth,
        noThreeD: document.body.classList.contains('no-3d'),
        canvas: (() => { const c = document.getElementById('stage'); return c ? { w: c.width, h: c.height } : null; })(),
        sections: [...document.querySelectorAll('section')].map((s) => ({ id: s.id, empty: s.innerHTML.trim().length === 0 })),
      }));

      check(`${label}: no horizontal scroll`, info.scrollWidth <= info.innerWidth, `scrollWidth ${info.scrollWidth} > ${info.innerWidth}`);
      check(`${label}: all sections present`, sectionIds.every((id) => info.sections.some((s) => s.id === id)));
      for (const s of info.sections) check(`${label}: section #${s.id} not empty`, !s.empty);
      check(`${label}: 3D scene active (no no-3d fallback)`, !info.noThreeD);
      check(`${label}: canvas has size`, info.canvas && info.canvas.w > 0 && info.canvas.h > 0, JSON.stringify(info.canvas));
      check(`${label}: no console errors`, errors.length === 0, errors.join(' | '));

      // 2. Theme toggle flips data-theme (and persists)
      const before = await page.evaluate(() => document.documentElement.dataset.theme);
      // The nav hides on scroll-down and returns on scroll-up. The section captures above end at the FAQ, so scroll back up first, like a visitor would.
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.waitForFunction(() => !document.getElementById('nav').classList.contains('is-hidden'), null, { timeout: 5000 });
      await page.waitForTimeout(600); // let the slide-in transition finish so the button is stable
      await page.locator('.nav__theme').click();
      await page.waitForTimeout(200);
      const after = await page.evaluate(() => document.documentElement.dataset.theme);
      const stored = await page.evaluate(() => localStorage.getItem('clasp-theme'));
      check(`${label}: theme toggle flips data-theme`, before !== after && after === (before === 'dark' ? 'light' : 'dark'), `${before} -> ${after}`);
      check(`${label}: theme toggle persists to localStorage`, stored === after, `stored ${stored}`);
      await page.screenshot({ path: join(shotsDir, `${label}-toggled.png`) });
      await context.close();
      });
    }
  }

  // 3 and 4. Pre-order flows (per theme x viewport). The reservation UI is a drawer opened from the CTA.
  for (const theme of themes) {
    for (const vp of viewports) {
      const label = `flow-${theme}-${vp.w}`;
      await withRetry(label, async () => {
      const { context, page, errors } = await newPage(theme, vp);
      await page.goto(`${BASE}#preorder`, { waitUntil: 'load' });
      await page.waitForTimeout(2500);
      await page.waitForLoadState('load');
      await page.locator('#preorder').scrollIntoViewIfNeeded();
      await page.locator('#preorder .po-btn', { hasText: 'Reserve your Clasp' }).click();
      await page.locator('.po-sheet').waitFor({ state: 'visible', timeout: 5000 }).catch(() => {});

      // 4. Invalid email and short password show errors (before any account exists)
      await page.locator('#po-tab-signup').click();
      await page.fill('#po-name', 'QA Tester');
      await page.fill('#po-email', 'not-an-email');
      await page.fill('#po-password', 'testpass123');
      await page.locator('#po-auth button[type=submit]').click();
      const emailErr = await page.locator('#po-err-email').textContent().catch(() => '');
      check(`${label}: invalid email shows error`, /valid email/i.test(emailErr || ''), `got "${emailErr}"`);
      await page.fill('#po-email', 'qa+short@example.com');
      await page.fill('#po-password', 'short');
      await page.locator('#po-auth button[type=submit]').click();
      const pwErr = await page.locator('#po-err-password').textContent().catch(() => '');
      check(`${label}: short password shows error`, /8 characters/i.test(pwErr || ''), `got "${pwErr}"`);
      await page.screenshot({ path: join(shotsDir, `${label}-validation.png`) });

      // 3. Create account, reserve 1 Charcoal, check reference id, sign out
      await page.fill('#po-name', 'QA Tester');
      await page.fill('#po-email', 'qa+1@example.com');
      await page.fill('#po-password', 'testpass123');
      await page.locator('#po-auth button[type=submit]').click();
      await page.locator('#po-city').waitFor({ timeout: 5000 }).catch(() => {});
      check(`${label}: account created, order step shown`, await page.locator('#po-city').isVisible().catch(() => false));
      await page.screenshot({ path: join(shotsDir, `${label}-order.png`) });

      await page.locator('input[name=colorway][value=charcoal]').check({ force: true });
      await page.fill('#po-qty', '1');
      await page.selectOption('#po-city', 'Bengaluru');
      await page.fill('#po-pincode', '560001');
      await page.locator('#po-order button[type=submit]').click();
      await page.locator('#po-ack').waitFor({ timeout: 5000 }).catch(() => {});
      await page.screenshot({ path: join(shotsDir, `${label}-review.png`) });
      await page.locator('#po-ack').check({ force: true });
      await page.locator('#po-review button[type=submit]').click();
      const ref = page.locator('.po-ref');
      await ref.waitFor({ timeout: 5000 }).catch(() => {});
      const refText = ((await ref.textContent().catch(() => '')) || '').trim();
      check(`${label}: reference id /CLASP-[A-Z0-9]{6}/ shown`, /CLASP-[A-Z0-9]{6}/.test(refText), `got "${refText}"`);
      await page.screenshot({ path: join(shotsDir, `${label}-reserved.png`) });

      await page.locator('.po-foot button', { hasText: 'Sign out' }).click();
      const signinTab = page.locator('#po-tab-signin');
      await signinTab.waitFor({ timeout: 5000 }).catch(() => {});
      check(`${label}: sign out returns to sign-in`, await signinTab.isVisible().catch(() => false));
      check(`${label}: no console errors`, errors.length === 0, errors.join(' | '));
      await context.close();
      });
    }
  }
} finally {
  await browser.close();
}

const failed = checks.filter((c) => !c.pass);
const summary = { total: checks.length, passed: checks.length - failed.length, failed: failed.length, glArgs };
console.log(JSON.stringify({ summary, failures: failed }, null, 2));
process.exitCode = failed.length === 0 ? 0 : 1;
