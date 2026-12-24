import './music.css';
import { secHead } from '../lib/ui.js';

// Demo only: sample tracks, no streaming-service login. On the real device the phone app reads the current track and sends it over Bluetooth.
const SERVICES = {
  spotify: { label: 'Spotify', hint: 'Spotify on your phone' },
  apple: { label: 'Apple Music', hint: 'Apple Music on your iPhone' },
};
const TRACKS = [
  { title: 'Paper Lanterns', artist: 'The Slow Hours', len: 214, art: ['#dcdcdc', '#8a8a8a', '#262626', 20] },
  { title: 'Night Bus Home', artist: 'Mira Vale', len: 187, art: ['#ebebeb', '#3a3a3a', '#b0b0b0', 200] },
  { title: 'Small Orbit', artist: 'Kettle & Moon', len: 246, art: ['#cfcfcf', '#2a2a2a', '#f4f4f4', 120] },
  { title: 'Static Bloom', artist: 'Odd Harbor', len: 201, art: ['#c4c4c4', '#555555', '#ffffff', 300] },
];
const KEYS = Object.keys(SERVICES);
// drawn icons: the media-control characters turn into coloured emoji on Apple devices
const icon = (d) => `<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><path d="${d}"/></svg>`;
const ICONS = { prev: 'M6 5h2.5v14H6zM19 5v14L9.500 12z', next: 'M15.500 5H18v14h-2.500zM5 5v14l9.500-7z', play: 'M8 5v14l11-7z', pause: 'M7 5h3.500v14H7zM13.500 5H17v14h-3.500z' };
const mmss = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

export default function mount(el) {
  el.innerHTML = `
    <div class="wrap mu">
      ${secHead('02', 'Now playing')}
      <div class="split-head">
        <h2 data-rv="up">The song you are on, on your keys.</h2>
        <p class="lead" data-rv="up">Your phone sends the current track over Bluetooth. Pick a service and a song to see the screen change.</p>
      </div>
      <div class="mu-device" role="group" aria-label="Now playing demo" data-rv="up">
        <div class="mu-screen">
          <span class="mu-src"></span>
          <div class="mu-deck" aria-hidden="true">
            <div class="mu-disc"><div class="mu-art"></div></div>
            <div class="mu-sleeve"></div>
            <span class="mu-arm"></span>
          </div>
          <div class="mu-now">
            <b class="mu-title"></b>
            <span class="mu-artist"></span>
            <i class="mu-bar" role="progressbar" aria-label="Track progress" aria-valuemin="0"><b></b></i>
            <span class="mu-time"></span>
          </div>
        </div>
        <div class="mu-plate">
          <div class="mu-seg" role="radiogroup" aria-label="Music service">
            ${KEYS.map((k) => `<button type="button" role="radio" data-svc="${k}" aria-checked="false" tabindex="-1">${SERVICES[k].label}</button>`).join('')}
          </div>
          <p class="mu-hint" aria-live="polite"></p>
          <ul class="mu-list">
            ${TRACKS.map((t, i) => `<li><button type="button" data-track="${i}" style="--a:${t.art[0]}"><i aria-hidden="true"></i><b>${t.title}</b><span>${t.artist}</span></button></li>`).join('')}
          </ul>
        </div>
        <div class="mu-plate mu-play-plate">
          <span class="mu-wave" aria-hidden="true">${'<i></i>'.repeat(24)}</span>
          <div class="mu-ctl">
            <button type="button" class="mu-btn" data-act="prev" aria-label="Previous track">${icon(ICONS.prev)}</button>
            <button type="button" class="mu-btn mu-play" data-act="play" aria-label="Pause">${icon(ICONS.pause)}</button>
            <button type="button" class="mu-btn" data-act="next" aria-label="Next track">${icon(ICONS.next)}</button>
          </div>
          <p class="mu-demo">Demo with sample tracks. Linking happens in the CLASP phone app at launch.</p>
        </div>
      </div>
    </div>`;

  const $ = (s) => el.querySelector(s);
  const buttons = [...el.querySelectorAll('[role=radio]')];
  const bar = $('.mu-bar');
  let svc = 'spotify', idx = 0, pos = 0, playing = true, timer;

  const draw = () => {
    const t = TRACKS[idx];
    buttons.forEach((b) => { const on = b.dataset.svc === svc; b.setAttribute('aria-checked', on); b.tabIndex = on ? 0 : -1; });
    $('.mu').dataset.svc = svc; // each service has its own look (music.css)
    $('.mu-hint').textContent = `Showing the track from ${SERVICES[svc].hint}.`;
    const [a, b, c, ang] = t.art, art = $('.mu-device').style;
    art.setProperty('--a', a); art.setProperty('--b', b); art.setProperty('--c', c); art.setProperty('--ang', `${ang}deg`);
    el.querySelectorAll('[data-track]').forEach((n) => n.setAttribute('aria-pressed', +n.dataset.track === idx));
    $('.mu-src').textContent = SERVICES[svc].label;
    $('.mu-title').textContent = t.title;
    $('.mu-artist').textContent = t.artist;
    $('.mu-time').textContent = `${mmss(pos)} / ${mmss(t.len)}`;
    bar.setAttribute('aria-valuemax', t.len); bar.setAttribute('aria-valuenow', pos);
    bar.firstElementChild.style.transform = `scaleX(${pos / t.len})`;
    const play = $('.mu-play');
    // redraw only on change, so the button is not rebuilt under the pointer every second
    const label = playing ? 'Pause' : 'Play';
    if (play.getAttribute('aria-label') !== label) { play.innerHTML = icon(playing ? ICONS.pause : ICONS.play); play.setAttribute('aria-label', label); }
    $('.mu-device').classList.toggle('is-playing', playing);
  };
  const go = (d) => { idx = (idx + d + TRACKS.length) % TRACKS.length; pos = 0; draw(); };

  buttons.forEach((b) => b.addEventListener('click', () => { svc = b.dataset.svc; draw(); }));
  $('[role=radiogroup]').addEventListener('keydown', (e) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    svc = KEYS[(KEYS.indexOf(svc) + step + KEYS.length) % KEYS.length];
    draw(); buttons.find((b) => b.dataset.svc === svc).focus();
  });
  el.querySelectorAll('[data-track]').forEach((n) => n.addEventListener('click', () => { idx = +n.dataset.track; pos = 0; playing = true; draw(); }));
  $('[data-act=prev]').addEventListener('click', () => go(-1));
  $('[data-act=next]').addEventListener('click', () => go(1));
  $('[data-act=play]').addEventListener('click', () => { playing = !playing; draw(); });

  timer = setInterval(() => {
    if (!playing || document.hidden) return;
    if (++pos >= TRACKS[idx].len) return go(1);
    draw();
  }, 1000);
  draw();
}
