// "Alive on your keys": a bunch of keys you can grab and swing, with Blip reacting. All SVG, no video.
import './film.css';
import { step, mood } from './film-swing.js';

const SAYS = {
  awake: 'Blip is watching you.',
  held: 'Got you. Blip is holding on.',
  happy: 'Wheee. Blip likes that.',
  dizzy: 'Too fast. Blip is dizzy.',
  asleep: 'All still. Blip dozed off.',
};
const PY = 70; // ring pivot height in viewBox units
const MAX = 1.35; // rad

const key = (cls, len) => `
  <g class="k ${cls}">
    <path class="k-metal" fill-rule="evenodd" d="M0 28a34 34 0 1 1-.1 0zm0 14a11 11 0 1 0 .1 0z"/>
    <path class="k-metal" d="M-11 92h22v${len}l-11 14-11-12v-18h-12v-14h12v-16h-9v-12h9z"/>
  </g>`;
const eye = (x) => `
  <g transform="translate(${x} 0)">
    <g class="e-open"><g class="e-lid"><ellipse rx="25" ry="33" fill="#f5f5f7"/><circle class="e-pupil" r="10" fill="#0b0b0c"/></g></g>
    <path class="e-happy" d="M-24 8q24-30 48 0"/>
    <path class="e-shut" d="M-23 4q23 14 46 0"/>
    <path class="e-dizzy" d="M0 0a5 5 0 0 1 10 0a11 11 0 0 1-22 0a17 17 0 0 1 34 0a23 23 0 0 1-46 0"/>
  </g>`;

export default function mount(el) {
  el.innerHTML = `
    <div class="wrap film">
      <div class="film-copy">
        <h2>Alive on your keys.</h2>
        <p class="lead">Go on, grab it. Swing it around and see what Blip thinks.</p>
        <button type="button" class="film-go">Give it a swing</button>
        <p class="film-say" aria-live="polite">${SAYS.awake}</p>
      </div>
      <svg class="film-keys" viewBox="-300 0 600 600" role="img" aria-label="Clasp hanging on a key ring with two keys" data-mood="awake">
        <defs>
          <linearGradient id="fk-metal" x1="0" x2="1"><stop offset="0" stop-color="#8d8f96"/><stop offset=".45" stop-color="#e9eaee"/><stop offset="1" stop-color="#777980"/></linearGradient>
          <linearGradient id="fk-shell" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#46464c"/><stop offset="1" stop-color="#202024"/></linearGradient>
        </defs>
        ${key('k-l', 100)}${key('k-r', 70)}
        <g class="fob">
          <rect class="k-metal" x="-9" y="38" width="18" height="108" rx="9"/>
          <circle cx="0" cy="150" r="15" fill="none" stroke="url(#fk-metal)" stroke-width="8"/>
          <rect x="-190" y="160" width="380" height="196" rx="58" fill="url(#fk-shell)"/>
          <rect x="-170" y="180" width="340" height="156" rx="42" fill="#0b0b0e"/>
          <g class="face" transform="translate(0 243)">
            ${eye(-62)}${eye(62)}
            <path class="m m-smile" d="M-18 46q18 18 36 0"/>
            <circle class="m m-o" cy="54" r="10"/>
            <path class="m m-wobble" d="M-24 54q8-10 16 0t16 0t16 0"/>
          </g>
          <g class="zzz" fill="#f5f5f7"><text x="104" y="232" font-size="24">z</text><text x="128" y="212" font-size="32">z</text></g>
        </g>
        <circle cx="0" cy="${PY}" r="40" fill="none" stroke="url(#fk-metal)" stroke-width="11"/>
      </svg>
    </div>`;

  const svg = el.querySelector('.film-keys');
  const say = el.querySelector('.film-say');
  const lid = [...svg.querySelectorAll('.e-lid')];
  const pupils = [...svg.querySelectorAll('.e-pupil')];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');

  const fob = { a: 0, w: 0, rest: 0, k: 14, c: 0.8, node: svg.querySelector('.fob') };
  const parts = [
    fob,
    { a: 0.75, w: 0, rest: 0.75, k: 22, c: 1.1, node: svg.querySelector('.k-l') },
    { a: -0.7, w: 0, rest: -0.7, k: 27, c: 1.2, node: svg.querySelector('.k-r') },
  ];
  const s = { held: false, dizzy: 0, speed: 0, idle: 0 };
  let ptr = null, shown = 'awake', raf = 0, last = 0, blink = 3, stirred = 0;

  const draw = () => parts.forEach((p) => p.node.setAttribute('transform', `translate(0 ${PY}) rotate(${(p.a * 180) / Math.PI})`));
  const kick = (w) => { fob.w += w; parts[1].w += w * 0.7; parts[2].w += w * 1.15; s.idle = 0; };
  // pointer position in viewBox units
  const local = (e) => new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse());
  // SVG rotate() is clockwise, so a pointer to the right of the ring is a negative angle
  const angleTo = (q) => Math.max(-MAX, Math.min(MAX, Math.atan2(-q.x, Math.max(1, q.y - PY))));

  function tick(now) {
    raf = requestAnimationFrame(tick);
    const dt = Math.min(0.033, (now - last) / 1000 || 0.016);
    last = now;
    if (!s.held) step(fob, dt);
    parts.slice(1).forEach((p) => step(p, dt));
    // moving the pointer, holding or swinging keeps Blip awake
    s.speed = Math.max(Math.abs(fob.w), s.speed * 0.94); // decays so the face does not flicker at each turn
    s.idle = s.held || s.speed > 0.15 || now - stirred < 100 ? 0 : s.idle + dt;
    s.dizzy = Math.abs(fob.w) > 8 ? 1.8 : Math.max(0, s.dizzy - dt);

    const m = mood(s);
    if (m !== shown) { shown = m; svg.dataset.mood = m; say.textContent = SAYS[m]; }
    blink -= dt;
    if (blink < -0.12) blink = 2 + Math.random() * 3;
    lid.forEach((n) => n.classList.toggle('is-blink', blink < 0));
    if (ptr) {
      const x = Math.max(-1, Math.min(1, ptr.x / 260)), y = Math.max(-1, Math.min(1, (ptr.y - 320) / 220));
      pupils.forEach((n) => n.setAttribute('transform', `translate(${x * 11} ${y * 16})`));
    }
    draw();
  }

  addEventListener('pointermove', (e) => {
    if (!raf) return;
    ptr = local(e); stirred = performance.now();
    if (!s.held) return;
    const next = angleTo(ptr), dt = Math.max(0.008, (e.timeStamp - s.t) / 1000), w = Math.max(-11, Math.min(11, (next - fob.a) / dt));
    parts[1].w += (w - fob.w) * 0.25; parts[2].w += (w - fob.w) * 0.35; // keys jostle
    fob.a = next; fob.w = w; s.t = e.timeStamp;
  }, { passive: true });
  fob.node.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    s.held = true; s.t = e.timeStamp; fob.w = 0;
    svg.setPointerCapture(e.pointerId);
  });
  const drop = (e) => {
    if (!s.held) return;
    s.held = false;
    if (e.timeStamp - s.t > 100) fob.w = 0; // held still before letting go: no throw
  };
  svg.addEventListener('pointerup', drop);
  svg.addEventListener('pointercancel', drop);
  el.querySelector('.film-go').addEventListener('click', () => kick(reduce.matches ? 1 : 5));

  draw();
  new IntersectionObserver(([en]) => {
    if (en.isIntersecting && !raf) { last = performance.now(); raf = requestAnimationFrame(tick); if (!reduce.matches) kick(2.5); }
    else if (!en.isIntersecting && raf) { cancelAnimationFrame(raf); raf = 0; s.held = false; }
  }, { threshold: 0.3 }).observe(svg);
}
