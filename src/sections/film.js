import './film.css';

const CLIPS = [
  { id: 'moods', label: 'Blip’s moods', src: '/videos/pip-moods.mp4', poster: '/videos/pip-moods.jpg' },
  { id: 'up', label: 'CLASP, up close', src: '/videos/hero-loop.mp4', poster: '/videos/hero-loop.jpg' },
  { id: 'assemble', label: 'How it comes together', src: '/videos/assemble.mp4', poster: '/videos/assemble.jpg' },
  { id: 'notify', label: 'Notifications', src: '/videos/notify.mp4', poster: '/videos/notify.jpg' },
];
const ICON_PLAY = '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13l11-6.5z"/></svg>';
const ICON_PAUSE = '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>';
const reduce = matchMedia('(prefers-reduced-motion: reduce)');

export default function mount(el) {
  el.innerHTML = `
    <div class="wrap film">
      <div class="film-head">
        <p class="film-eyebrow">See it move</p>
        <h2>Alive on your keys.</h2>
      </div>
      <div class="film-frame" role="tabpanel" id="film-panel" aria-labelledby="film-tab-moods">
        <video muted playsinline preload="none" poster="${CLIPS[0].poster}"></video>
        <button type="button" class="film-play" aria-label="Pause video">${ICON_PAUSE}</button>
      </div>
      <div class="film-tabs" role="tablist" aria-label="Film clips">
        ${CLIPS.map((c, i) => `<button type="button" role="tab" id="film-tab-${c.id}" aria-controls="film-panel" aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}"><span class="film-bar" aria-hidden="true"></span>${c.label}</button>`).join('')}
      </div>
    </div>`;

  const video = el.querySelector('video');
  const panel = el.querySelector('.film-frame');
  const playBtn = el.querySelector('.film-play');
  const tabs = [...el.querySelectorAll('[role=tab]')];
  let current = 0;
  let playing = !reduce.matches; // user intent; reduced motion starts paused on the poster
  let inView = false;

  const setPlayBtn = () => {
    playBtn.innerHTML = playing ? ICON_PAUSE : ICON_PLAY;
    playBtn.setAttribute('aria-label', playing ? 'Pause video' : 'Play video');
  };

  // Source is only attached once the frame is >40% visible and the user wants playback.
  const sync = () => {
    if (playing && inView) {
      if (video.getAttribute('src') !== CLIPS[current].src) video.src = CLIPS[current].src;
      video.play().catch(() => {});
    } else {
      video.pause();
    }
  };

  const select = (i, focus = false) => {
    current = i;
    tabs.forEach((t, j) => { t.setAttribute('aria-selected', j === i); t.tabIndex = j === i ? 0 : -1; });
    panel.setAttribute('aria-labelledby', tabs[i].id);
    video.poster = CLIPS[i].poster;
    tabs.forEach((t) => t.style.removeProperty('--clip'));
    video.removeAttribute('src');
    video.load();
    sync();
    if (focus) tabs[i].focus();
  };

  tabs.forEach((t, i) => t.addEventListener('click', () => select(i)));
  el.querySelector('.film-tabs').addEventListener('keydown', (e) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!step && e.key !== 'Home' && e.key !== 'End') return;
    e.preventDefault();
    const next = e.key === 'Home' ? 0 : e.key === 'End' ? CLIPS.length - 1 : (current + step + CLIPS.length) % CLIPS.length;
    select(next, true);
  });

  // The selected chapter's line fills with the clip, then the next one starts.
  const tick = () => {
    tabs[current].style.setProperty('--clip', video.currentTime / video.duration || 0);
    if (!video.paused) requestAnimationFrame(tick);
  };
  video.addEventListener('play', tick);
  video.addEventListener('ended', () => select((current + 1) % CLIPS.length));

  playBtn.addEventListener('click', () => { playing = !playing; setPlayBtn(); sync(); });
  reduce.addEventListener?.('change', (e) => { playing = !e.matches; setPlayBtn(); sync(); });

  if ('IntersectionObserver' in window) {
    const thresholds = Array.from({ length: 21 }, (_, i) => i / 20);
    new IntersectionObserver(([entry]) => { inView = entry.intersectionRatio > 0.4; sync(); }, { threshold: thresholds }).observe(panel);
  } else {
    inView = true;
    sync();
  }
  setPlayBtn();
}
