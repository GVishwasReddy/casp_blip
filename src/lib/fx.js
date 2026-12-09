// Page-wide polish: scroll progress, pointer spotlight vars, cursor-light + magnetic buttons.
// Loader: 0-100 count, then a quick reveal. Sets --ld (0..1) while counting, html.is-ready + 'clasp:ready' when done (scene can sharpen/settle on it).
function loader(root, calm) {
  const el = document.getElementById('loader'), num = document.getElementById('ld-num');
  const done = () => { root.style.setProperty('--ld', '1'); root.classList.add('is-ready'); dispatchEvent(new Event('clasp:ready')); };
  if (window.__claspIntro && !calm.matches) return window.__claspIntro(done); // alternate intro (see main.js)
  let seen = false; try { seen = sessionStorage.getItem('clasp-seen') === '1'; sessionStorage.setItem('clasp-seen', '1'); } catch {}
  if (!el || !num || calm.matches || seen) { el?.remove(); return done(); }
  const T = 2600; let t0;
  // Teasers: short lines that make the visitor want to see what's inside.
  const LINES = ['Something small is in here.', 'It has a screen.', 'It has a personality.', 'Open it.'];
  const tease = el.querySelector('.ld-teaser'); let li = 0;
  const tick = (t) => {
    const k = Math.min(1, (t - t0) / T), e = k < .5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
    const n = Math.min(LINES.length - 1, Math.floor(e * LINES.length));
    if (tease && n !== li) { li = n; tease.classList.add('swap'); setTimeout(() => { tease.firstElementChild.textContent = LINES[n]; tease.classList.remove('swap'); }, 300); }
    num.textContent = Math.round(e * 100); root.style.setProperty('--ld', e.toFixed(3));
    if (k < 1) return requestAnimationFrame(tick);
    Promise.race([document.fonts?.ready, new Promise((r) => setTimeout(r, 1200))]).then(() => {
      setTimeout(() => { el.classList.add('done'); done(); setTimeout(() => el.remove(), 1100); }, 160);
    });
  };
  // Wait (briefly) for the wordmark font so the letters never swap mid-fill.
  Promise.race([document.fonts?.load('600 100px Fredoka'), new Promise((r) => setTimeout(r, 900))]).catch(() => {}).then(() => { t0 = performance.now(); requestAnimationFrame(tick); });
}

export function initFx() {
  const root = document.documentElement;
  const calm = matchMedia('(prefers-reduced-motion:reduce)');
  loader(root, calm);
  const fine = matchMedia('(hover:hover) and (pointer:fine)');

  const prog = () => { const m = root.scrollHeight - innerHeight; root.style.setProperty('--sp', m > 0 ? (scrollY / m).toFixed(4) : '0'); };
  addEventListener('scroll', prog, { passive: true }); addEventListener('resize', prog); prog();

  if (!fine.matches) return;
  let raf = 0, last = null, magnet = null;
  const reset = (b) => { b.style.removeProperty('--tx'); b.style.removeProperty('--ty'); };

  addEventListener('pointermove', (e) => {
    last = e;
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      root.style.setProperty('--mx', last.clientX + 'px');
      root.style.setProperty('--my', last.clientY + 'px');
      const b = last.target.closest?.('.btn');
      if (magnet && magnet !== b) { reset(magnet); magnet = null; }
      if (!b) return;
      const r = b.getBoundingClientRect();
      b.style.setProperty('--bx', last.clientX - r.left + 'px');
      b.style.setProperty('--by', last.clientY - r.top + 'px');
      if (b.classList.contains('btn-primary') && !calm.matches) {
        magnet = b; // 6px max pull toward the cursor; CSS spring eases back on leave
        const k = (v, d) => Math.max(-1, Math.min(1, v / (d / 2))) * 6;
        b.style.setProperty('--tx', k(last.clientX - r.left - r.width / 2, r.width).toFixed(1) + 'px');
        b.style.setProperty('--ty', k(last.clientY - r.top - r.height / 2, r.height).toFixed(1) + 'px');
      }
    });
  }, { passive: true });
  document.addEventListener('pointerleave', () => { if (magnet) { reset(magnet); magnet = null; } });
}
