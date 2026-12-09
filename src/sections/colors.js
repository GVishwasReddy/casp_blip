import { get, set, subscribe } from '../state.js';
import './colors.css';

// Pre-order price placeholder, incl. GST. Change here only.
const PRICE = { amount: 'Rs 4,999', note: 'incl. GST, pre-order price' };

const WAYS = [
  { id: 'charcoal', name: 'Charcoal', hex: '#2a2a2d', desc: 'Quiet and sharp.' },
  { id: 'cream', name: 'Cream', hex: '#efe6d6', desc: 'Soft and warm.' },
  { id: 'coral', name: 'Coral', hex: '#ff6b57', desc: 'Hard to lose.' },
];

export default function mount(el) {
  el.innerHTML = `
  <div class="wrap colors-wrap">
    <div class="colors-copy">
      <p class="colors-eyebrow">Pick your color</p>
      <h2 id="colors-title">Three colors. One personality.</h2>
      <div class="swatches" role="radiogroup" aria-labelledby="colors-title">
        ${WAYS.map((w) => `
        <button type="button" role="radio" class="swatch" data-way="${w.id}" aria-checked="false" tabindex="-1">
          <span class="swatch-dot" style="--c:${w.hex}" aria-hidden="true"></span>
          <span class="swatch-label">${w.name}</span>
        </button>`).join('')}
      </div>
      <div class="colorway-readout" aria-live="polite">
        <p class="colorway-name"></p>
        <p class="colorway-desc"></p>
      </div>
      <div class="buy">
        <p class="price-amount">${PRICE.amount}</p>
        <p class="price-note">${PRICE.note}</p>
        <div class="buy-actions">
          <button type="button" class="cta" data-buy></button>
          <a class="ghost" href="#explode">Compare specs</a>
        </div>
      </div>
    </div>
  </div>`;

  const group = el.querySelector('.swatches');
  const buttons = [...group.querySelectorAll('.swatch')];
  const nameEl = el.querySelector('.colorway-name');
  const descEl = el.querySelector('.colorway-desc');
  const buyEl = el.querySelector('[data-buy]');

  const current = () => {
    const c = get('colorway');
    return WAYS.some((w) => w.id === c) ? c : WAYS[0].id;
  };

  const render = (id) => {
    const way = WAYS.find((w) => w.id === id) || WAYS[0];
    buttons.forEach((b) => {
      const on = b.dataset.way === way.id;
      b.setAttribute('aria-checked', String(on));
      b.tabIndex = on ? 0 : -1;
    });
    nameEl.textContent = way.name;
    descEl.textContent = way.desc;
    buyEl.textContent = `Pre-order in ${way.name}`;
  };

  const choose = (id, focus = false) => {
    set('colorway', id);
    document.documentElement.style.setProperty('--tint', WAYS.find((w) => w.id === id).hex);
    if (focus) group.querySelector(`[data-way="${id}"]`).focus();
  };

  buttons.forEach((b) => b.addEventListener('click', () => choose(b.dataset.way)));

  // Roving tabindex: arrows/Home/End move and select, as in a native radio group.
  group.addEventListener('keydown', (e) => {
    const i = buttons.findIndex((b) => b.dataset.way === current());
    const keys = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
    let next = null;
    if (e.key in keys) next = (i + keys[e.key] + buttons.length) % buttons.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = buttons.length - 1;
    if (next === null) return;
    e.preventDefault();
    choose(buttons[next].dataset.way, true);
  });

  buyEl.addEventListener('click', () => set('drawer', true));

  subscribe((k, v) => { if (k === 'colorway') render(v); });
  render(current());
}
