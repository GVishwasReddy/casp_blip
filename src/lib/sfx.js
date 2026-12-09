// Tiny synthesized sound effects (WebAudio, no files). Browsers only allow audio after a first tap, so the context starts then.
// Preference is remembered; the toggle sits bottom-left.
import { get, subscribe } from '../state.js';

let ctx, on = true;
try { on = localStorage.getItem('clasp-sfx') !== 'off'; } catch {}

const tone = (f, dur = .12, { type = 'sine', vol = .12, to = f, at = 0 } = {}) => {
  if (!on || !ctx) return;
  const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + .01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + dur + .02);
};

const SFX = {
  click: () => tone(560, .07, { to: 380, vol: .08 }),
  notify: () => { tone(880, .18, { vol: .1 }); tone(1320, .28, { vol: .09, at: .12 }); },
  pet: () => { tone(300, .22, { type: 'triangle', to: 520, vol: .12 }); tone(420, .2, { type: 'triangle', to: 700, vol: .09, at: .1 }); },
  shake: () => [0, .06, .12, .18].forEach((at) => tone(180 + at * 400, .05, { type: 'square', vol: .05, at })),
  open: () => tone(380, .22, { to: 760, vol: .1 }),
  close: () => tone(760, .2, { to: 380, vol: .08 }),
  ding: () => tone(1046, .35, { vol: .09 }),
};
export const play = (n) => SFX[n]?.();

export function initSfx() {
  const wake = () => { ctx ||= new (window.AudioContext || window.webkitAudioContext)(); ctx.state === 'suspended' && ctx.resume(); };
  addEventListener('pointerdown', wake, { passive: true }); addEventListener('keydown', wake);

  const btn = document.createElement('button');
  btn.type = 'button'; btn.className = 'sfx-btn';
  const paint = () => {
    btn.setAttribute('aria-pressed', on); btn.setAttribute('aria-label', on ? 'Sound effects on' : 'Sound effects off');
    btn.innerHTML = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.5v5h4l5 4v-13l-5 4z"/>${on ? '<path d="M16.5 9a4 4 0 0 1 0 6M18.8 6.5a7.5 7.5 0 0 1 0 11"/>' : '<path d="M17 9.5l4 5M21 9.5l-4 5"/>'}</svg>`;
  };
  btn.addEventListener('click', () => {
    on = !on; try { localStorage.setItem('clasp-sfx', on ? 'on' : 'off'); } catch {}
    paint(); wake(); play('click');
  });
  paint(); document.body.append(btn);

  // Buttons with their own sound (notify/pet/shake) are skipped here; everything else gets a click.
  document.addEventListener('click', (e) => {
    const b = e.target.closest('button, a.po-btn');
    if (b && b !== btn && !b.closest('[data-act=notify],[data-act=pet],[data-act=shake]')) play('click');
  });
  subscribe((k) => {
    if (k === 'notify' || k === 'pet' || k === 'shake') play(k);
    else if (k === 'drawer') play(get('drawer') ? 'open' : 'close');
  });
  addEventListener('clasp:ready', () => setTimeout(() => play('ding'), 0));
}
