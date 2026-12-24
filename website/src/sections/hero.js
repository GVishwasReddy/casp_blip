import './hero.css';
import { get, set, subscribe } from '../state.js';
import { mountKao } from '../lib/kao.js';

const WAYS = [['charcoal', 'Black', '#1c1c1c'], ['cream', 'White', '#f2f2f2']];
const CHIPS = [['01', 'Dot', '#pip'], ['02', 'Now playing', '#music'], ['03', 'On your keys', '#film'], ['04', 'Specifications', '#explode']];

export default function mount(el) {
  el.setAttribute('aria-labelledby', 'hero-title');
  el.innerHTML = `
    <div class="hero-top">
      <h1 id="hero-title" class="hero-h1">${['A small screen', 'for your keys,', 'with a face.'].map((l, i) => `<span class="mask"><span style="--d:${i}">${l}</span></span>`).join(' ')}</h1>
      <p class="hero-fact hero-in" style="--d:3">Phone notifications and the song you are playing, on a 1.69-inch color screen. About a week per charge, estimated.</p>
      <div class="hero-actions hero-in" style="--d:4">
        <a class="btn btn-primary btn-lg" href="#preorder" data-preorder>Pre-order CLASP</a>
        <a class="btn btn-ghost btn-lg" href="#explode">View specifications</a>
      </div>
      <p class="hero-price hero-in" style="--d:5">Rs 4,999 incl. GST. No payment is taken now.</p>
    </div>
    <div class="hero-ways hero-in" style="--d:5" role="group" aria-label="Device color">
      ${WAYS.map(([id, name, hex]) => `<button type="button" data-way="${id}" style="--c:${hex}"><i aria-hidden="true"></i>${name}</button>`).join('')}
    </div>
    <div class="hero-foot">
      <nav class="hero-chips hero-in" style="--d:6" aria-label="Chapters">
        ${CHIPS.map(([n, t, h]) => `<a href="${h}"><b>${n}</b><span>${t}</span></a>`).join('')}
      </nav>
    </div>
    <div class="hero-device" aria-hidden="true"><canvas class="kao"></canvas></div>`;

  el.querySelector('[data-preorder]').addEventListener('click', (e) => { e.preventDefault(); set('drawer', true); });

  // swatches recolour the 3D device; the lit disc behind it changes shade so either colour stands out
  const bg = document.getElementById('hero-bg');
  const ways = [...el.querySelectorAll('[data-way]')];
  const paint = (way) => {
    ways.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.way === way)));
    bg.dataset.way = way;
  };
  ways.forEach((b) => b.addEventListener('click', () => set('colorway', b.dataset.way)));
  subscribe((k, v) => { if (k === 'colorway') paint(v); });
  paint(get('colorway') || 'charcoal');

  mountKao(el.querySelector('.hero-device canvas')); // no-WebGL fallback

  // the backdrop is fixed, so it drifts and fades out as the first chapter arrives
  const onScroll = () => {
    const p = Math.min(1, scrollY / (innerHeight * 0.8));
    bg.style.setProperty('--hs', p.toFixed(3));
    bg.style.visibility = p < 1 ? '' : 'hidden';
  };
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', onScroll);
  onScroll();
}
