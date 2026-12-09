import './hero.css';
import { set, bump } from '../state.js';

const words = (t, o = 0) => t.split(' ').map((w, i) => `<span class="hw"><span style="--i:${i + o}">${w}</span></span>`).join(' ');

export default function mount(el) {
  el.setAttribute('aria-labelledby', 'hero-title');
  el.innerHTML = `
    <div class="hero-inner">
      <div class="hero-text">
        <h1 id="hero-title" class="hero-h1"><span class="hl hl-a">${words('The smart buddy')}</span> <span class="hl hl-b">${words('for your keys.', 3)}</span></h1>
        <div class="hero-low">
        <p class="hero-fact hero-in" style="--d:6">1.69-inch color screen. Motion aware. About a week per charge, estimated.</p>
        <div class="hero-actions hero-in" style="--d:7">
          <a class="btn btn-primary btn-lg" href="#preorder" data-preorder>Pre-order CLASP</a>
          <a class="link" href="#explode">See how it works</a>
        </div>
        <div class="hero-play hero-in" style="--d:8">
          <button class="btn btn-ghost" type="button" data-pet>Pet Blip</button>
          <button class="btn btn-ghost" type="button" data-shake>Shake it</button>
        </div>
        </div>
      </div>
      <div class="hero-device" aria-hidden="true">
        <div class="hero-screen"><div class="hero-eyes"><span></span><span></span></div><div class="hero-mouth"></div></div>
      </div>
    </div>`;

  el.querySelector('[data-preorder]').addEventListener('click', (e) => { e.preventDefault(); set('drawer', true); });
  el.querySelector('[data-pet]').addEventListener('click', () => bump('pet'));
  el.querySelector('[data-shake]').addEventListener('click', () => bump('shake'));

  // wordmark shimmer runs only while the pointer is over the hero
  const bg = document.getElementById('hero-bg');
  if (bg) { el.addEventListener('pointerenter', () => bg.classList.add('is-hot')); el.addEventListener('pointerleave', () => bg.classList.remove('is-hot')); }
}
