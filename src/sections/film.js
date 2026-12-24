// "Alive on your keys": a bunch of keys you can grab and swing, with Blip reacting. All SVG, no video.
import './film.css';
import { step, mood } from './film-swing.js';
import { mountKao } from '../lib/kao.js';
import { secHead } from '../lib/ui.js';

const SAYS = {
  awake: 'Blip is watching you.',
  held: 'Got you. Blip is holding on.',
  happy: 'Wheee. Blip likes that.',
  dizzy: 'Too fast. Blip is dizzy.',
  asleep: 'All still. Blip dozed off.',
};
const PY = 70; // ring pivot height in viewBox units
const MAX = 1.35; // rad

// Origin of each key is its hole, so it swings on the ring. evenodd cuts the hole out of the head.
const HOLE = 'M0-10a10 10 0 1 0 .1 0z';
const KEY_BRASS = `<g class="k k-l">
  <path fill="url(#fk-brass)" fill-rule="evenodd" d="M-15-17H15Q36-15 36 12Q36 40 17 51V62H21V74H10V86L18 93L10 101L16 109V115L10 120L19 130L10 139V145L16 152L3 167L-9 156V74H-21V62H-17V51Q-36 40-36 12Q-36-15-15-17z${HOLE}"/>
  <path class="k-cut" d="M-2 78V154M-24 34Q0 46 24 34"/>
</g>`;
const KEY_NICKEL = `<g class="k k-r">
  <path fill="url(#fk-metal)" fill-rule="evenodd" d="M0-16a32 32 0 0 1 9 63V55H15V65H8V80H14V90H8V97L15 103V112L8 116V122L13 128L0 142L-8 134V65H-15V55H-9V47A32 32 0 0 1 0-16z${HOLE}"/>
  <path class="k-cut" d="M-1 70V132"/>
  <circle class="k-cut" cy="16" r="24"/>
</g>`;
const FACE = { awake: 'idle', held: 'wow', happy: 'happy', dizzy: 'dizzy', asleep: 'sleepy' }; // swing mood -> Kao mood
const SCREEN = { x: -170, y: 175, w: 340, h: 170 }; // Blip's screen inside the fob, in viewBox units

// a moment on your keys: [Kao mood, title, text]
const MOMENTS = [
  ['alert', 'A message lands', 'Blip perks up and shows it, so your phone can stay in your pocket.'],
  ['music', 'Your song is on', 'See the track from Spotify or Apple Music at a glance.'],
  ['happy', 'You grab your keys', 'Move it and Blip wakes up to say hello.'],
  ['petted', 'You give it a tap', 'Blip bounces and grins right back at you.'],
];

export default function mount(el) {
  el.innerHTML = `
    <div class="wrap">${secHead('03', 'On your keys')}</div>
    <div class="wrap film">
      <div class="film-copy">
        <h2 data-rv="up">Grab it. Give it a swing.</h2>
        <p class="lead">CLASP knows when it moves. Drag the key ring around and see what Blip has to say.</p>
        <button type="button" class="film-go">Give it a swing</button>
        <p class="film-say" aria-live="polite">${SAYS.awake}</p>
      </div>
      <div class="film-stage">
      <svg class="film-keys" viewBox="-300 0 600 600" role="img" aria-label="Clasp hanging on a key ring with two keys" data-mood="awake">
        <defs>
          <linearGradient id="fk-metal" x1="0" x2="1"><stop offset="0" stop-color="#8f8f8f"/><stop offset=".45" stop-color="#eaeaea"/><stop offset="1" stop-color="#797979"/></linearGradient>
          <linearGradient id="fk-brass" x1="0" x2="1"><stop offset="0" stop-color="#7a7a7a"/><stop offset=".45" stop-color="#dbdbdb"/><stop offset="1" stop-color="#6c6c6c"/></linearGradient>
          <linearGradient id="fk-ring" gradientUnits="userSpaceOnUse" x1="-46" x2="46"><stop offset="0" stop-color="#797979"/><stop offset=".4" stop-color="#eaeaea"/><stop offset="1" stop-color="#878787"/></linearGradient>
          <linearGradient id="fk-shell" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#464646"/><stop offset="1" stop-color="#202020"/></linearGradient>
        </defs>
        <circle cx="0" cy="${PY}" r="40" fill="none" stroke="url(#fk-ring)" stroke-width="10"/>
        ${KEY_BRASS}${KEY_NICKEL}
        <path class="ring-over" d="M-29.7 96.8A40 40 0 0 1-38.6 59.6M29.7 96.8A40 40 0 0 0 38.6 59.6"/>
        <g class="fob">
          <rect class="k-metal" x="-9" y="38" width="18" height="108" rx="9"/>
          <circle cx="0" cy="150" r="15" fill="none" stroke="url(#fk-metal)" stroke-width="8"/>
          <rect x="-188" y="157" width="376" height="206" rx="46" fill="url(#fk-shell)"/>
          <rect x="${SCREEN.x - 4}" y="${SCREEN.y - 4}" width="${SCREEN.w + 8}" height="${SCREEN.h + 8}" rx="32" fill="#0b0706"/>
        </g>
      </svg>
      <canvas class="film-kao" aria-hidden="true"></canvas>
      </div>
    </div>
    <ul class="wrap moments">${MOMENTS.map(([face, title, text]) => `
      <li data-rv="up"><canvas class="kao" data-kao="${face}" aria-hidden="true"></canvas><h3>${title}</h3><p>${text}</p></li>`).join('')}
    </ul>`;

  const svg = el.querySelector('.film-keys');
  const say = el.querySelector('.film-say');
  const screen = el.querySelector('.film-kao');
  const kao = mountKao(screen, { width: 480 });
  el.querySelectorAll('[data-kao]').forEach((c) => {
    const k = mountKao(c, { mood: c.dataset.kao, live: false, width: 280 }), li = c.parentElement;
    li.addEventListener('pointerenter', () => k.play(true)); li.addEventListener('pointerleave', () => k.play(false));
  });
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');

  const fob = { x: 0, y: PY, a: 0, w: 0, rest: 0, k: 14, c: 0.8, node: svg.querySelector('.fob') };
  const parts = [
    fob,
    { x: -29.7, y: PY + 26.8, a: 0.72, w: 0, rest: 0.72, k: 22, c: 1.1, node: svg.querySelector('.k-l') },
    { x: 29.7, y: PY + 26.8, a: -0.68, w: 0, rest: -0.68, k: 27, c: 1.2, node: svg.querySelector('.k-r') },
  ];
  const s = { held: false, dizzy: 0, speed: 0, idle: 0 };
  let ptr = null, shown = 'awake', raf = 0, last = 0, stirred = 0;

  // the screen is a canvas laid over the SVG: k = CSS px per viewBox unit, ox/oy = where viewBox 0,0 lands in the stage
  let k = 1, ox = 0, oy = 0;
  const fit = () => {
    const w = svg.clientWidth, h = svg.clientHeight;
    k = Math.min(w, h) / 600; ox = w / 2; oy = (h - 600 * k) / 2;
    screen.style.width = `${SCREEN.w * k}px`; screen.style.height = `${SCREEN.h * k}px`; screen.style.borderRadius = `${28 * k}px`;
    draw();
  };
  const draw = () => {
    parts.forEach((p) => p.node.setAttribute('transform', `translate(${p.x} ${p.y}) rotate(${(p.a * 180) / Math.PI})`));
    screen.style.transform = `translate(${ox}px, ${oy + PY * k}px) rotate(${fob.a}rad) translate(${SCREEN.x * k}px, ${SCREEN.y * k}px)`;
  };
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
    if (m !== shown) { shown = m; svg.dataset.mood = m; say.textContent = SAYS[m]; kao.setMood(FACE[m]); }
    if (ptr) kao.look(ptr.x / 260, (ptr.y - 320) / 220);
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

  new ResizeObserver(fit).observe(svg);
  fit();
  new IntersectionObserver(([en]) => {
    if (en.isIntersecting && !raf) { last = performance.now(); raf = requestAnimationFrame(tick); if (!reduce.matches) kick(2.5); }
    else if (!en.isIntersecting && raf) { cancelAnimationFrame(raf); raf = 0; s.held = false; }
  }, { threshold: 0.3 }).observe(svg);
}
