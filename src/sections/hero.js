import './hero.css';
import { get, set, subscribe } from '../state.js';

const WAYS = [['charcoal', 'Charcoal', '#2a2a2d'], ['cream', 'Cream', '#efe6d6'], ['coral', 'Coral', '#ff6b57']];
const FACTS = [['1.69"', 'color screen'], ['7 days', 'per charge, estimated'], ['USB-C', 'charging']];

export default function mount(el) {
  el.setAttribute('aria-labelledby', 'hero-title');
  el.innerHTML = `
    <div class="hero-inner">
      <div class="hero-text">
        <h1 id="hero-title" class="hero-h1 hero-in" style="--d:1">A connected display for your <em>key ring</em></h1>
        <div class="hero-low">
        <p class="hero-fact hero-in" style="--d:2">Phone notifications and now-playing details on a 1.69-inch color screen. About a week per charge, estimated.</p>
        <div class="hero-actions hero-in" style="--d:3">
          <a class="btn btn-primary btn-lg" href="#preorder" data-preorder>Pre-order CLASP</a>
          <a class="btn btn-ghost btn-lg" href="#explode">View specifications</a>
        </div>
        <p class="hero-price hero-in" style="--d:4">Rs 4,999 incl. GST. No payment is taken now.</p>
        </div>
        <dl class="hero-facts hero-in" style="--d:5">${FACTS.map(([v, k]) => `<div><dt>${v}</dt><dd>${k}</dd></div>`).join('')}</dl>
      </div>
      <div class="hero-ways hero-in" style="--d:5" role="group" aria-label="Device color">
        ${WAYS.map(([id, name, hex]) => `<button type="button" data-way="${id}" style="--c:${hex}"><i aria-hidden="true"></i>${name}</button>`).join('')}
      </div>
      <div class="hero-device" aria-hidden="true">
        <div class="hero-screen"><div class="hero-eyes"><span></span><span></span></div><div class="hero-mouth"></div></div>
      </div>
    </div>`;

  el.querySelector('[data-preorder]').addEventListener('click', (e) => { e.preventDefault(); set('drawer', true); });

  // swatches recolour the 3D device, and the backdrop picks a colour that contrasts with it
  const bg = document.getElementById('hero-bg');
  const ways = [...el.querySelectorAll('[data-way]')];
  const paint = (way) => {
    ways.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.way === way)));
    if (bg) bg.dataset.way = way;
  };
  ways.forEach((b) => b.addEventListener('click', () => set('colorway', b.dataset.way)));
  subscribe((k, v) => { if (k === 'colorway') paint(v); });
  paint(get('colorway') || 'charcoal');

  // the device is fixed on screen, so a stage that scrolled would slice it: fade stage and swatches instead
  const group = el.querySelector('.hero-ways');
  const fade = (node, range) => {
    const o = Math.max(0, 1 - scrollY / (innerHeight * range));
    node.style.opacity = o;
    node.style.visibility = o ? '' : 'hidden';
  };
  const onScroll = () => { if (bg) fade(bg, 0.45); fade(group, 0.15); };
  addEventListener('scroll', onScroll, { passive: true });
  onScroll();

}
