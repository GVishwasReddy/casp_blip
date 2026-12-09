import './pip.css';
import { get, set, bump, subscribe } from '../state.js';

const MOODS = {
  happy: { label: 'Happy', caption: 'Blip perks up when you pick up your keys.' },
  sleepy: { label: 'Sleepy', caption: 'Set them down and Blip dozes to save power.' },
  alert: { label: 'Alert', caption: 'A call or message? Blip lets you know.' },
};
const KEYS = Object.keys(MOODS);

const FEATURES = [
  { title: 'Motion aware', text: 'An accelerometer wakes Blip when you move.', icon: '<path d="M3 12h4l2.5-6 4 12 2.5-6H21"/>' },
  { title: 'Notifications over Bluetooth', text: 'Messages from your phone show on Blip’s screen.', icon: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>' },
  { title: 'About a week of battery', text: 'Estimated, from a 500 mAh cell.', icon: '<rect x="3" y="8" width="16" height="8" rx="2"/><path d="M21 11v2M6 11h7"/>' },
];

const clamp = (n) => Math.max(0, Math.min(100, n));

export default function mount(el) {
  el.innerHTML = `
    <div class="wrap pip">
      <div class="pip-copy">
        <h2>Meet Blip.</h2>
        <p class="lead">A pet that notices you.</p>

        <div class="pip-seg" role="radiogroup" aria-label="Blip’s mood">
          ${KEYS.map((k) => `<button type="button" role="radio" data-mood="${k}" aria-checked="false" tabindex="-1">
            <span class="dot" aria-hidden="true"></span>${MOODS[k].label}</button>`).join('')}
        </div>
        <p class="pip-caption" aria-live="polite"></p>

        <div class="pip-actions">
          <button type="button" class="pip-btn" data-act="notify">Send a notification</button>
          <button type="button" class="pip-btn" data-act="pet">Pet Blip</button>
          <button type="button" class="pip-btn" data-act="shake">Shake it</button>
        </div>

        <div class="pip-meters">
          <p class="pip-demo">Demo</p>
          <div class="pip-meter" role="meter" aria-label="Happy" aria-valuemin="0" aria-valuemax="100" data-meter="happy">
            <span>Happy</span><i><b></b></i>
          </div>
          <div class="pip-meter" role="meter" aria-label="Energy" aria-valuemin="0" aria-valuemax="100" data-meter="energy">
            <span>Energy</span><i><b></b></i>
          </div>
        </div>

        <ul class="pip-features">
          ${FEATURES.map((f) => `<li>
            <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${f.icon}</svg>
            <div><h3>${f.title}</h3><p>${f.text}</p></div></li>`).join('')}
        </ul>
      </div>
      <div class="pip-toast" role="status" aria-live="polite">
        <span class="pip-toast-app">Messages</span>
        <p>Mom - are you home?</p>
      </div>
    </div>`;

  const group = el.querySelector('[role=radiogroup]');
  const buttons = [...group.querySelectorAll('[role=radio]')];
  const caption = el.querySelector('.pip-caption');
  const toast = el.querySelector('.pip-toast');

  const render = (mood) => {
    const m = MOODS[mood] ? mood : 'happy';
    buttons.forEach((b) => {
      const on = b.dataset.mood === m;
      b.setAttribute('aria-checked', on);
      b.tabIndex = on ? 0 : -1;
    });
    caption.textContent = MOODS[m].caption;
    group.dataset.mood = m;
  };

  const choose = (mood, focus = false) => {
    set('mood', mood);
    if (focus) buttons.find((b) => b.dataset.mood === mood).focus();
  };

  buttons.forEach((b) => b.addEventListener('click', () => choose(b.dataset.mood)));
  group.addEventListener('keydown', (e) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!step && e.key !== 'Home' && e.key !== 'End') return;
    e.preventDefault();
    const i = KEYS.indexOf(get('mood'));
    const next = e.key === 'Home' ? 0 : e.key === 'End' ? KEYS.length - 1 : (i + step + KEYS.length) % KEYS.length;
    choose(KEYS[next], true);
  });

  // Demo meters: not sensor data. Pet raises both, idle slowly drains them.
  const meters = { happy: 62, energy: 80 };
  const meterEls = Object.fromEntries([...el.querySelectorAll('[data-meter]')].map((m) => [m.dataset.meter, m]));
  const drawMeters = () => {
    for (const k in meters) {
      const m = meterEls[k];
      m.setAttribute('aria-valuenow', Math.round(meters[k]));
      m.querySelector('b').style.transform = `scaleX(${meters[k] / 100})`;
    }
  };
  setInterval(() => {
    meters.happy = clamp(meters.happy - 1);
    meters.energy = clamp(meters.energy - 1);
    drawMeters();
  }, 3000);

  let toastTimer;
  const showToast = () => {
    clearTimeout(toastTimer);
    toast.classList.add('is-on');
    toastTimer = setTimeout(() => toast.classList.remove('is-on'), 3000);
  };

  el.querySelectorAll('[data-act]').forEach((b) => b.addEventListener('click', () => {
    const act = b.dataset.act;
    if (act === 'pet') {
      meters.happy = clamp(meters.happy + 12);
      meters.energy = clamp(meters.energy + 8);
      drawMeters();
    }
    if (act === 'notify') showToast();
    bump(act === 'pet' ? 'pet' : act === 'notify' ? 'notify' : 'shake');
  }));

  subscribe((k, v) => { if (k === 'mood') render(v); });
  render(get('mood'));
  drawMeters();
}
