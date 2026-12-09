import './explode.css';
import { set } from '../state.js';

const HEAD = 'Everything in a thumb-sized shell.'.split(' ');
const STEPS = ['Glass window', '1.69-inch color screen', 'Motion sensor and Bluetooth chip', '500 mAh battery', 'Shell'];
// Scene part keys, in STEPS order. Scene writes --part-<key>-x / -y on :root.
const PARTS = ['glass', 'screen', 'pcb', 'battery', 'shell'];
const SPECS = [
  ['Display', '1.69-inch 240x280 color'],
  ['Chip', 'dual-core ESP32-S3 with Bluetooth LE'],
  ['Motion', '6-axis sensor'],
  ['Battery', 'about 500 mAh (estimated about a week)'],
  ['Charging', 'USB-C'],
  ['Size', 'about 48 x 38 mm (estimated)'],
  ['Weight', 'about 30 g (estimated)'],
];
// Progress thresholds: words fill 0-0.3, steps run 0.3-0.8, specs swap in at 0.8, stats at 0.9.
const T_WORDS = 0.3, T_STEP0 = 0.3, T_STEP1 = 0.8, T_SPECS = 0.8, T_STATS = 0.9;

const stepAt = (p) => (p < T_STEP0 ? 0 : Math.min(STEPS.length - 1, Math.floor((p - T_STEP0) / ((T_STEP1 - T_STEP0) / STEPS.length))));

export default function mount(el) {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const root = document.documentElement;
  el.setAttribute('aria-labelledby', 'explode-title');
  el.innerHTML = `
    <div class="explode-sticky">
      <div class="explode-wrap">
        <div class="explode-copy">
          <h2 id="explode-title" class="explode-title">${HEAD.map((w) => `<span class="w">${w}</span>`).join(' ')}</h2>
          <div class="explode-swap">
            <ol class="explode-steps">
              ${STEPS.map((s, i) => `<li><span class="explode-num">${i + 1}</span><span>${s}</span></li>`).join('')}
            </ol>
            <div class="explode-specs">
              <dl>${SPECS.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
              <p class="explode-note">Final specifications may change before shipping.</p>
            </div>
          </div>
          <div class="explode-stats">
            <div class="explode-stat"><span class="explode-figure"><span data-count="7" data-dec="0">7</span></span><span class="explode-cap">days per charge (estimated)</span></div>
            <div class="explode-stat"><span class="explode-figure"><span data-count="1.69" data-dec="2">1.69</span>"</span><span class="explode-cap">color screen</span></div>
            <div class="explode-stat"><span class="explode-figure">USB-C</span><span class="explode-cap">charging</span></div>
          </div>
        </div>
        ${PARTS.map((k, i) => `<span class="explode-label" data-part="${k}" aria-hidden="true"><span class="explode-t">${STEPS[i]}</span></span>`).join('')}
        <div class="explode-fallback" aria-hidden="true">
          <ol>${STEPS.map((s, i) => `<li><span class="explode-num">${i + 1}</span><span>${s}</span></li>`).join('')}</ol>
        </div>
      </div>
    </div>`;

  const words = [...el.querySelectorAll('.explode-title .w')];
  const steps = [...el.querySelectorAll('.explode-steps li')];
  const fbItems = [...el.querySelectorAll('.explode-fallback li')];
  const labels = [...el.querySelectorAll('.explode-label')];
  const swap = el.querySelector('.explode-swap');
  const stats = el.querySelector('.explode-stats');
  const counts = [...el.querySelectorAll('[data-count]')];
  let litCount = -1, active = -1, specsOn = null, statsOn = false, counted = false;

  const countUp = () => {
    if (counted || reduce.matches) return;
    counted = true;
    counts.forEach((node) => {
      const to = Number(node.dataset.count), dec = Number(node.dataset.dec);
      const t0 = performance.now();
      const frame = (now) => {
        const k = Math.min(1, (now - t0) / 1000);
        node.textContent = (to * (1 - Math.pow(1 - k, 3))).toFixed(dec);
        if (k < 1) requestAnimationFrame(frame);
      };
      node.textContent = (0).toFixed(dec);
      requestAnimationFrame(frame);
    });
  };

  const paint = (p) => {
    const lit = Math.min(words.length, Math.ceil((p / T_WORDS) * words.length));
    if (lit !== litCount) {
      litCount = lit;
      words.forEach((w, i) => w.classList.toggle('is-lit', i < lit));
    }
    const idx = reduce.matches ? -1 : stepAt(p);
    if (idx !== active) {
      active = idx;
      [steps, fbItems, labels].forEach((list) => list.forEach((li, i) => {
        li.classList.toggle('is-active', i === idx);
        if (i === idx) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current');
      }));
    }
    const on = reduce.matches || p > T_SPECS;
    if (on !== specsOn) {
      specsOn = on;
      swap.classList.toggle('is-specs', on);
    }
    const showStats = reduce.matches || p > T_STATS;
    if (showStats !== statsOn) {
      statsOn = showStats;
      stats.classList.toggle('is-on', showStats);
      if (showStats) countUp();
    }
  };

  const partsReady = () => {
    const cs = getComputedStyle(root);
    return PARTS.every((k) => cs.getPropertyValue(`--part-${k}-x`).trim() !== '' && cs.getPropertyValue(`--part-${k}-y`).trim() !== '');
  };

  // Leaders run out to one column just right of the model, so pills never sit on the parts; clamped to stay on screen.
  const layoutLabels = () => {
    const cs = getComputedStyle(root);
    const px = PARTS.map((k) => parseFloat(cs.getPropertyValue(`--part-${k}-x`)));
    const col = Math.max(...px) + 90;
    labels.forEach((l, i) => {
      const w = l.firstElementChild.offsetWidth;
      const lead = Math.round(Math.max(28, Math.min(col - px[i], innerWidth - 16 - w - 12 - px[i])));
      if (l.dataset.lead !== String(lead)) { l.dataset.lead = lead; l.style.setProperty('--lead', `${lead}px`); }
    });
  };

  const update = () => {
    const r = el.getBoundingClientRect();
    const out = r.bottom <= 0 || r.top >= innerHeight;
    const isStatic = reduce.matches;
    let p = 0;
    if (!out) p = isStatic ? 1 : Math.min(1, Math.max(0, -r.top / (r.height - innerHeight)));
    p = Math.round(p * 1000) / 1000;
    // Labels only while the sticky panel is actually pinned, so they never leak onto neighbouring sections.
    const pinned = !isStatic && !out && r.top <= 0 && r.bottom > innerHeight;
    el.classList.toggle('is-pinned', pinned);
    if (pinned) { const ok = partsReady(); el.classList.toggle('has-parts', ok); if (ok) layoutLabels(); }
    set('explode', p);
    paint(p);
  };

  let queued = false;
  const schedule = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; update(); });
  };

  el.classList.toggle('is-static', reduce.matches);
  reduce.addEventListener('change', () => { el.classList.toggle('is-static', reduce.matches); schedule(); });
  addEventListener('scroll', schedule, { passive: true });
  addEventListener('resize', schedule);
  update();
}
