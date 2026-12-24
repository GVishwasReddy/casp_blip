// Loader: the hook draws itself, clasps, the eyes pop open, then the mark flies into the nav. Sets --ld while drawing, html.is-ready + 'clasp:ready' at the end.
function loader(root, calm) {
  const el = document.getElementById('loader');
  const done = () => { root.style.setProperty('--ld', '1'); root.classList.add('is-ready'); dispatchEvent(new Event('clasp:ready')); };
  if (window.__claspIntro && !calm.matches) return window.__claspIntro(done); // alternate intro (see main.js)
  let seen = false; try { seen = sessionStorage.getItem('clasp-seen') === '1'; sessionStorage.setItem('clasp-seen', '1'); } catch {}
  if (!el || calm.matches || seen) { el?.remove(); return done(); }
  const hook = el.querySelector('.ld-hook'), tip = el.querySelector('.ld-tip'), mark = el.querySelector('.ld-mark');
  let to = null; // nav mark the loader mark flies into
  const finish = () => { if (to) to.style.visibility = ''; el.remove(); done(); };
  // Timeline (ms): draw 200-1500, clasp 1500, eyes pop 1600, look 2050, blink 2800, fly 3000-3600 (CSS delays match).
  const L = hook.getTotalLength(), D0 = 200, D = 1300;
  const ease = (k) => (k < .5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2);
  const t0 = performance.now();
  el.classList.add('go');
  const tick = (now) => {
    const k = Math.min(1, Math.max(0, (now - t0 - D0) / D)), e = ease(k);
    const pt = hook.getPointAtLength(L * e);
    hook.style.strokeDashoffset = (100 * (1 - e)).toFixed(2);
    hook.style.opacity = k > 0 ? 1 : 0;
    tip.setAttribute('cx', pt.x.toFixed(2)); tip.setAttribute('cy', pt.y.toFixed(2));    if (k < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  // Exit: page shows through, mark flies into the nav pill; falls back to a fade if the nav is not mounted yet.
  const fly = () => {
    el.classList.add('out');
    to = document.querySelector('.nav__mark');
    // Skip the nav's slide-in so the target sits at its final spot; its own mark stays hidden until ours lands.
    const bar = to?.closest('.nav__bar');
    if (bar) { bar.style.animation = 'none'; bar.animate([{ opacity: 0 }, { opacity: 1 }], 600); to.style.visibility = 'hidden'; }
    const a = mark.getBoundingClientRect(), b = to?.getBoundingClientRect();
    if (b && b.width) {
      const dx = b.left + b.width / 2 - (a.left + a.width / 2), dy = b.top + b.height / 2 - (a.top + a.height / 2);
      mark.animate([{ transform: 'none' }, { transform: `translate(${dx}px,${dy}px) scale(${b.width / a.width})` }], { duration: 600, easing: 'cubic-bezier(.7,0,.2,1)', fill: 'forwards' });
    } else mark.animate([{ opacity: 1 }, { opacity: 0, transform: 'scale(1.15)' }], { duration: 450, fill: 'forwards' });
  };
  setTimeout(() => { mark.classList.add('snap'); }, 1500);
  setTimeout(fly, 3000);
  setTimeout(finish, 3650);
}

export function initFx() {
  const root = document.documentElement;
  const calm = matchMedia('(prefers-reduced-motion:reduce)');
  loader(root, calm);
}
