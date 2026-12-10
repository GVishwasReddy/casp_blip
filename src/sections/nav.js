import './nav.css';
import { get, set, subscribe } from '../state.js';

const calm = matchMedia('(prefers-reduced-motion:reduce)');

const SUN_MOON = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor" stroke="none"><mask id="nav-moon"><rect x="-6" y="-6" width="36" height="36" fill="#fff"/><circle class="nav__cut" cx="12" cy="12" r="6" fill="#000"/></mask><circle class="nav__core" cx="12" cy="12" r="5" mask="url(#nav-moon)"/><g class="nav__rays" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M12 2v2.2M12 19.8V22M4.93 4.93l1.55 1.55M17.52 17.52l1.55 1.55M2 12h2.2M19.8 12H22M4.93 19.07l1.55-1.55M17.52 6.48l1.55-1.55"/></g></svg>';

const LINKS = [['Blip', '#pip'], ['Music', '#music'], ['Inside', '#explode'], ['Colors', '#colors'], ['Pre-order', '#preorder']];

export default function mount(el) {
  el.classList.add('nav');
  const links = (cls = '') => LINKS.map(([t, h]) => `<a href="${h}" ${cls}>${t}</a>`).join('');
  el.innerHTML = `
    <div class="nav__bar wrap">
      <a class="nav__brand" href="#hero" aria-label="CLASP, back to top"><svg class="nav__mark" viewBox="0 0 64 64" aria-hidden="true"><path d="M49.5 17.5A22.5 22.5 0 1 0 49.5 46.5"/><rect  x="25.25" y="24.5" width="7.5" height="15" rx="3.75"/><rect  x="38.25" y="24.5" width="7.5" height="15" rx="3.75"/></svg>CLASP</a>
      <nav class="nav__links" aria-label="Sections"><span class="nav__ind" aria-hidden="true"></span>${links()}</nav>
      <div class="nav__actions">
        <button class="nav__icon nav__theme" type="button">${SUN_MOON}</button>
        <a class="nav__pill" href="#preorder"><i class="nav__dot" aria-hidden="true"></i><span class="nav__av" aria-hidden="true" hidden></span><span class="nav__pt">Pre-order</span></a>
        <button class="nav__icon nav__menu" type="button" aria-expanded="false" aria-controls="nav-sheet" aria-label="Open menu"><span></span><span></span><span></span></button>
      </div>
      <i class="nav__prog" aria-hidden="true"></i>
    </div>
    <nav class="nav__sheet" id="nav-sheet" aria-label="Sections menu" hidden>
      ${links()}
      <a class="nav__cta" href="#preorder" data-cta>Pre-order CLASP</a>
    </nav>`;

  const theme = el.querySelector('.nav__theme');
  const pill = el.querySelector('.nav__pill');
  const menu = el.querySelector('.nav__menu');
  const sheet = el.querySelector('.nav__sheet');
  const bar = el.querySelector('.nav__bar');
  const linkBox = el.querySelector('.nav__links');
  const ind = el.querySelector('.nav__ind');

  const render = () => {
    const dark = get('theme') === 'dark';
    theme.classList.toggle('is-moon', !dark); // light theme shows the moon (action: go dark)
    theme.setAttribute('aria-label', dark ? 'Switch to light theme' : 'Switch to dark theme');
    const u = get('user');
    const nm = u ? (u.name || '').split(' ')[0] || u.email : '';
    pill.querySelector('.nav__pt').textContent = u ? nm : 'Pre-order';
    const av = pill.querySelector('.nav__av');
    av.hidden = !u; av.textContent = nm.charAt(0).toUpperCase();
    pill.setAttribute('aria-label', u ? `Signed in as ${u.name || u.email}. Open reservation` : 'Pre-order CLASP');
  };
  render();

  // sliding indicator follows the active section link (hidden when no link matches, e.g. hero)
  const place = () => {
    const a = linkBox.querySelector('a[aria-current]');
    if (!a || !linkBox.offsetWidth) return ind.classList.remove('on');
    ind.style.setProperty('--ix', a.offsetLeft + 'px');
    ind.style.setProperty('--iw', a.offsetWidth + 'px');
    ind.classList.add('on');
  };
  const all = [...el.querySelectorAll('.nav__links a, .nav__sheet a:not(.nav__cta)')];
  const mark = (id) => { all.forEach((a) => (a.getAttribute('href') === '#' + id ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current'))); place(); };
  mark(get('section'));
  new ResizeObserver(place).observe(linkBox);
  document.fonts?.ready.then(place);
  subscribe((k, v) => { if (k === 'theme' || k === 'user') render(); if (k === 'section') mark(v); });

  // in-page links: move focus to the target so keyboard users land in the section (scrolling stays with CSS, which honours reduced motion)
  el.addEventListener('click', (e) => {
    const t = e.target.closest('a[href^="#"]');
    const target = t && t.hash && document.getElementById(t.hash.slice(1));
    if (!target || e.defaultPrevented) return; // pill/CTA open the order drawer instead
    target.tabIndex = -1;
    target.focus({ preventScroll: true });
  });

  const openOrder = (e) => { e.preventDefault(); setOpen(false); set('drawer', true); };
  pill.addEventListener('click', openOrder);
  el.querySelector('[data-cta]').addEventListener('click', openOrder);

  // theme: circle reveal from the toggle via View Transitions, instant where unsupported
  theme.addEventListener('click', () => {
    const next = get('theme') === 'dark' ? 'light' : 'dark';
    if (!document.startViewTransition || calm.matches) return set('theme', next);
    const b = theme.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2;
    const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    const root = document.documentElement;
    root.classList.add('vt');
    const t = document.startViewTransition(() => set('theme', next));
    t.ready.then(() => root.animate({ clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] }, { duration: 750, easing: 'cubic-bezier(.22,1,.36,1)', pseudoElement: '::view-transition-new(root)' })).catch(() => {});
    t.finished.finally(() => root.classList.remove('vt'));
  });

  // phone menu: aria-expanded, Esc, outside click, Tab trapped inside the header while open
  function setOpen(open) {
    sheet.hidden = !open;
    menu.setAttribute('aria-expanded', String(open));
    menu.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    if (open) show();
  }
  const isOpen = () => !sheet.hidden;
  menu.addEventListener('click', () => setOpen(!isOpen()));
  sheet.addEventListener('click', (e) => { if (e.target.closest('a')) setOpen(false); });
  document.addEventListener('pointerdown', (e) => { if (isOpen() && !el.contains(e.target)) setOpen(false); });
  addEventListener('keydown', (e) => {
    if (!isOpen()) return;
    if (e.key === 'Escape') { setOpen(false); menu.focus(); return; }
    if (e.key !== 'Tab') return;
    const f = [...el.querySelectorAll('a[href],button')].filter((n) => n.offsetParent !== null || n === document.activeElement);
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });
  matchMedia('(min-width:721px)').addEventListener('change', (e) => { if (e.matches) setOpen(false); });

  // hide on scroll down, back on scroll up; always shown near the top, while the menu is open or focus is inside
  const show = () => el.classList.remove('is-hidden');
  let lastY = scrollY, tick = false;
  const onScroll = () => {
    if (tick) return; tick = true;
    requestAnimationFrame(() => {
      tick = false;
      const y = scrollY, dy = y - lastY;
      if (y < 80 || isOpen() || calm.matches || el.querySelector(':focus-visible')) show();
      else if (dy > 6) el.classList.add('is-hidden');
      else if (dy < -4) show();
      if (Math.abs(dy) > 4) lastY = y;
    });
  };
  addEventListener('scroll', onScroll, { passive: true });
  el.addEventListener('focusin', show);
  bar.addEventListener('pointerenter', show);
}
