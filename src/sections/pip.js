import './pip.css';
import { get, set, bump, subscribe } from '../state.js';
import { mountKao } from '../lib/kao.js';
import { secHead } from '../lib/ui.js';

// `mood` stays until changed; `act` is a short reaction the device plays once. `kao` is the face on the tile.
const FACES = [
  { id: 'happy', label: 'Happy', text: 'You pick up your keys', kao: 'happy', mood: 'happy' },
  { id: 'sleepy', label: 'Sleepy', text: 'Keys are left still', kao: 'sleepy', mood: 'sleepy' },
  { id: 'alert', label: 'Alert', text: 'A call or message arrives', kao: 'alert', mood: 'alert' },
  { id: 'love', label: 'Delighted', text: 'You tap the screen', kao: 'petted', act: 'pet' },
  { id: 'dizzy', label: 'Dizzy', text: 'You shake it hard', kao: 'dizzy', act: 'shake' },
  { id: 'wink', label: 'Winking', text: 'You say hello', kao: 'wink', mood: 'wink' },
  { id: 'hearts', label: 'Loved', text: 'Someone special texts', kao: 'hearts', mood: 'hearts' },
  { id: 'cool', label: 'Cool', text: 'You head out', kao: 'cool', mood: 'cool' },
  { id: 'music', label: 'Grooving', text: 'A song is playing', kao: 'music', mood: 'music' },
  { id: 'wow', label: 'Surprised', text: 'A big update lands', kao: 'wow', mood: 'wow' },
  { id: 'sad', label: 'Missed you', text: 'A call goes unanswered', kao: 'sad', mood: 'sad' },
  { id: 'charge', label: 'Charging', text: 'You plug in USB-C', kao: 'charge', mood: 'charge' },
];

const FEATURES = [
  { act: 'shake', cta: 'Shake it', title: 'Motion aware', text: 'Blip wakes up when you move.', icon: '<path d="M3 12h4l2.5-6 4 12 2.5-6H21"/>' },
  { act: 'notify', cta: 'Send one', title: 'Notifications over Bluetooth', text: 'Messages from your phone show on Blip’s screen.', icon: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>' },
  { act: 'rest', cta: 'Let it rest', title: 'About a week of battery', text: 'Estimated, on a single charge.', icon: '<rect x="3" y="8" width="16" height="8" rx="2"/><path d="M21 11v2M6 11h7"/>' },
];

export default function mount(el) {
  el.innerHTML = `
    <div class="wrap pip">
      <div class="pip-copy">
        ${secHead('01', 'Blip')}
        <h2 data-rv="up">Blip types what it feels.</h2>
        <p class="lead" data-rv="up">Blip lives on the CLASP screen and talks in kaomoji, one character at a time. Pick a moment and watch the device.</p>

        <div class="pip-faces" role="group" aria-label="Blip’s expressions">
          ${FACES.map((f) => `<button type="button" class="pip-face" data-face="${f.id}" aria-pressed="false">
            <canvas class="kao" aria-hidden="true"></canvas>
            <b>${f.label}</b><span>${f.text}</span></button>`).join('')}
        </div>

        <ul class="pip-features">
          ${FEATURES.map((f) => `<li>
            <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${f.icon}</svg>
            <div><h3><button type="button" data-act="${f.act}">${f.title}</button></h3><p>${f.text}</p>
              <span class="pip-cta" aria-hidden="true">${f.cta} →</span></div></li>`).join('')}
        </ul>
      </div>
      <div class="pip-toast" role="status" aria-live="polite">
        <span class="pip-toast-app">Messages</span>
        <p>New message from your phone</p>
      </div>
    </div>`;

  const faces = [...el.querySelectorAll('[data-face]')];
  // tiles rest on a settled face and only animate while hovered, focused or chosen
  const tiles = faces.map((b) => {
    const kao = mountKao(b.querySelector('canvas'), { mood: FACES.find((f) => f.id === b.dataset.face).kao, live: false, width: 240 });
    const st = { b, over: false, sync: () => kao.play(st.over || b.getAttribute('aria-pressed') === 'true') };
    for (const [ev, on] of [['pointerenter', true], ['pointerleave', false], ['focus', true], ['blur', false]]) b.addEventListener(ev, () => { st.over = on; st.sync(); });
    return st;
  });
  const toast = el.querySelector('.pip-toast');
  let reaction = null, reactionTimer; // a momentary face (tap, shake) wins over the mood while it plays

  const render = () => {
    const on = reaction || get('mood');
    faces.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.face === on)));
    tiles.forEach((t) => t.sync());
  };
  const choose = (mood) => { reaction = null; set('mood', mood); render(); };

  faces.forEach((b) => b.addEventListener('click', () => {
    const f = FACES.find((x) => x.id === b.dataset.face);
    if (f.mood) {
      if (!reaction && get('mood') === f.mood) return choose('idle'); // tap again to let Blip rest
      choose(f.mood); if (f.id === 'alert') { showToast(); bump('notify'); }
      return;
    }
    reaction = f.id;
    clearTimeout(reactionTimer);
    reactionTimer = setTimeout(() => { reaction = null; render(); }, 1800);
    bump(f.act);
    render();
  }));

  let toastTimer;
  const showToast = () => {
    clearTimeout(toastTimer);
    toast.classList.add('is-on');
    toastTimer = setTimeout(() => toast.classList.remove('is-on'), 3000);
  };

  el.querySelectorAll('[data-act]').forEach((b) => b.addEventListener('click', () => {
    const act = b.dataset.act;
    if (act === 'notify') showToast();
    // the mood changes too, so every tap shows on the screen and in the caption
    const mood = { notify: 'alert', shake: 'idle', rest: 'sleepy' }[act];
    if (mood) choose(mood);
    if (act !== 'rest') bump(act);
  }));

  subscribe((k) => { if (k === 'mood') render(); });
  render();
}
