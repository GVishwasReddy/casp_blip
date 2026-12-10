import './pip.css';
import { get, set, bump, subscribe } from '../state.js';

const eye = (x) => `<ellipse cx="${x}" cy="30" rx="9" ry="12" fill="#f5f5f7"/><circle cx="${x}" cy="31" r="4" fill="#0d0d0f"/>`;
const line = (d, color = '#ff6b57', w = 3) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round"/>`;
// `mood` stays until changed; `act` is a short reaction the device plays once
const mouth = line('M50 50q10 11 20 0');
const eyes = eye(41) + eye(79);
const FACES = [
  { id: 'happy', label: 'Happy', text: 'You pick up your keys', mood: 'happy', svg: eye(41) + eye(79) + line('M50 50q10 11 20 0') },
  { id: 'sleepy', label: 'Sleepy', text: 'Keys are left still', mood: 'sleepy', svg: line('M32 31q9 7 18 0M70 31q9 7 18 0', '#f5f5f7') + line('M53 52q7 3 14 0') + '<text x="94" y="20" fill="#f5f5f7" font-size="15" font-weight="600">z</text>' },
  { id: 'alert', label: 'Alert', text: 'A call or message arrives', mood: 'alert', svg: eye(41) + eye(79) + '<circle cx="60" cy="53" r="5" fill="none" stroke="#ff6b57" stroke-width="3"/><circle cx="104" cy="14" r="5" fill="#ff6b57"/>' },
  { id: 'love', label: 'Delighted', text: 'You tap the screen', act: 'pet', svg: line('M32 34q9-12 18 0M70 34q9-12 18 0', '#f5f5f7', 4) + line('M48 47q12 15 24 0') + '<ellipse cx="27" cy="46" rx="6" ry="3.5" fill="#ff6b57" opacity=".5"/><ellipse cx="93" cy="46" rx="6" ry="3.5" fill="#ff6b57" opacity=".5"/>' },
  { id: 'dizzy', label: 'Dizzy', text: 'You shake it hard', act: 'shake', svg: [41, 79].map((x) => line(`M${x} 30a2 2 0 0 1 4 0a4 4 0 0 1-8 0a6 6 0 0 1 12 0a8 8 0 0 1-16 0a10 10 0 0 1 20 0`, '#f5f5f7', 2)).join('') + line('M50 54q5-6 10 0t10 0') },
  { id: 'wink', label: 'Winking', text: 'You say hello', mood: 'wink', svg: eye(41) + line('M70 31q9-9 18 0', '#f5f5f7', 4) + mouth },
  { id: 'hearts', label: 'Loved', text: 'Someone special texts', mood: 'hearts', svg: [41, 79].map((x) => `<path d="M${x} 40c-18-11-9-27 0-17c9-10 18 6 0 17z" fill="#ff6b57"/>`).join('') + mouth },
  { id: 'cool', label: 'Cool', text: 'You head out', mood: 'cool', svg: '<path d="M26 22h30v8a15 12 0 0 1-30 0zM64 22h30v8a15 12 0 0 1-30 0z" fill="#f5f5f7"/>' + line('M56 25h8', '#f5f5f7') + mouth },
  { id: 'music', label: 'Grooving', text: 'A song is playing', mood: 'music', svg: line('M32 34q9-12 18 0M70 34q9-12 18 0', '#f5f5f7', 4) + mouth + '<text x="96" y="22" fill="#ff6b57" font-size="19">♫</text>' },
  { id: 'wow', label: 'Surprised', text: 'A big update lands', mood: 'wow', svg: [41, 79].map((x) => `<circle cx="${x}" cy="28" r="12" fill="#f5f5f7"/><circle cx="${x}" cy="28" r="3" fill="#0d0d0f"/>`).join('') + '<ellipse cx="60" cy="53" rx="7" ry="9" fill="none" stroke="#ff6b57" stroke-width="3"/>' },
  { id: 'sad', label: 'Missed you', text: 'A call goes unanswered', mood: 'sad', svg: eyes + line('M50 56q10-11 20 0') + '<path d="M28 40q-7 11 0 13q7-2 0-13z" fill="#7cc4ff"/>' },
  { id: 'charge', label: 'Charging', text: 'You plug in USB-C', mood: 'charge', svg: line('M32 31q9 7 18 0M70 31q9 7 18 0', '#f5f5f7', 4) + mouth + '<path d="M104 6l-9 13h6l-3 11l10-14h-6z" fill="#ffd54a"/>' },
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
        <h2>Blip, the on-screen assistant</h2>
        <p class="lead">Blip is the character on the CLASP screen. It shows the device state at a glance. Pick a moment and watch the screen.</p>

        <div class="pip-faces" role="group" aria-label="Blip’s expressions">
          ${FACES.map((f) => `<button type="button" class="pip-face" data-face="${f.id}" aria-pressed="false">
            <svg viewBox="0 0 120 68" aria-hidden="true"><rect width="120" height="68" rx="12" fill="#0d0d0f"/>${f.svg}</svg>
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
  const toast = el.querySelector('.pip-toast');
  let reaction = null, reactionTimer; // a momentary face (tap, shake) wins over the mood while it plays

  const render = () => {
    const on = reaction || get('mood');
    faces.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.face === on)));
  };
  const choose = (mood) => { reaction = null; set('mood', mood); render(); };

  faces.forEach((b) => b.addEventListener('click', () => {
    const f = FACES.find((x) => x.id === b.dataset.face);
    if (f.mood) { choose(f.mood); if (f.id === 'alert') { showToast(); bump('notify'); } return; }
    reaction = f.id;
    clearTimeout(reactionTimer);
    reactionTimer = setTimeout(() => { reaction = null; render(); }, 1500);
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
    const mood = { notify: 'alert', shake: 'happy', rest: 'sleepy' }[act];
    if (mood) choose(mood);
    if (act !== 'rest') bump(act);
  }));

  subscribe((k) => { if (k === 'mood') render(); });
  render();
}
