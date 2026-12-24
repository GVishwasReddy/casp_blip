// Page furniture: scroll reveals, the progress rail and the cursor ring.
import { get, subscribe } from '../state.js';

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const RAIL = [['hero', 'Top'], ['pip', 'Dot'], ['music', 'Now playing'], ['film', 'On your keys'], ['explode', 'Specifications'], ['colors', 'Colors'], ['faq', 'Questions'], ['preorder', 'Pre-order']];

const io = calm ? null : new IntersectionObserver((entries) => {
  for (const en of entries) if (en.isIntersecting) { en.target.classList.add('rv-in'); io.unobserve(en.target); }
}, { rootMargin: '0px 0px -8% 0px' });

// [data-rv] rises or fades in once. Without motion nothing is ever hidden (see night.css).
export function reveal(root) {
  if (!io || !root) return;
  root.querySelectorAll('[data-rv]').forEach((n) => io.observe(n));
}

// Resizing changes the height of every section, which would leave the reader in another chapter.
// Remember the section being read and put it back in the same place.
export function keepPlace() {
  const main = document.getElementById('main'), parts = [...main.children, document.getElementById('footer')];
  let at = null, goal = null; // goal: the link target the page is still scrolling to
  addEventListener('click', (e) => { const a = e.target.closest?.('a[href^="#"]'); goal = a && !e.defaultPrevented ? document.getElementById(a.hash.slice(1)) : null; });
  for (const k of ['scrollend', 'wheel', 'touchstart', 'pointerdown', 'keydown']) addEventListener(k, () => { goal = null; }, { passive: true });
  const mark = () => {
    for (const el of parts) {
      const r = el.getBoundingClientRect();
      if (at && r.top >= innerHeight / 2) break;
      at = { el, top: r.top, y: r.top + scrollY, h: r.height };
    }
  };
  addEventListener('scroll', mark, { passive: true });
  new ResizeObserver(mark).observe(main); // sections mounting, answers opening
  addEventListener('resize', () => {
    if (goal) return goal.scrollIntoView({ behavior: 'instant' });
    if (!at) return;
    const r = at.el.getBoundingClientRect();
    if (Math.abs(r.top + scrollY - at.y) < 1 && Math.abs(r.height - at.h) < 1) return; // nothing moved, e.g. a phone toolbar sliding away
    const top = at.top > 0 ? Math.min(at.top, innerHeight / 3) : (at.top * r.height) / (at.h || 1);
    scrollBy({ top: r.top - top, behavior: 'instant' });
  });
}

export function initChrome() {
  const rail = document.getElementById('rail');
  rail.innerHTML = RAIL.map(([id, name]) => `<a href="#${id}" aria-label="${name}"><i></i></a>`).join('');
  const links = [...rail.children];
  const mark = (id) => links.forEach((a) => (a.hash === '#' + id ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')));
  mark(get('section'));
  subscribe((k, v) => { if (k === 'section') mark(v); });

  if (calm || !matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  const ring = document.createElement('div');
  ring.id = 'cursor'; ring.setAttribute('aria-hidden', 'true');
  document.body.append(ring);
  let x = 0, y = 0, tx = 0, ty = 0, raf = 0;
  const step = () => {
    x += (tx - x) * 0.22; y += (ty - y) * 0.22;
    ring.style.transform = `translate(${x}px, ${y}px)`;
    raf = Math.abs(tx - x) + Math.abs(ty - y) > 0.2 ? requestAnimationFrame(step) : 0;
  };
  addEventListener('pointermove', (e) => {
    if (!ring.classList.contains('on')) { x = e.clientX; y = e.clientY; ring.classList.add('on'); }
    tx = e.clientX; ty = e.clientY;
    ring.classList.toggle('act', !!e.target.closest?.('a,button,summary,.fob,[role=radio]'));
    if (!raf) raf = requestAnimationFrame(step);
  }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => ring.classList.remove('on'));
}
