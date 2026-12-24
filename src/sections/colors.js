import { get, set, subscribe } from '../state.js';
import './colors.css';
import { secHead } from '../lib/ui.js';

const WAYS = [
  { id: 'charcoal', name: 'Black', hex: '#1c1c1c' },
  { id: 'cream', name: 'White', hex: '#f2f2f2' },
];

export default function mount(el) {
  el.innerHTML = `
  <div class="wrap colors-wrap">
    <div class="colors-copy">
      ${secHead('05', 'Colors')}
      <h2 id="colors-title" data-rv="up">Black or white.</h2>
      <div class="swatches" role="radiogroup" aria-labelledby="colors-title">
        ${WAYS.map((w) => `
        <button type="button" role="radio" class="swatch" data-way="${w.id}" aria-checked="false" tabindex="-1">
          <span class="swatch-dot" style="--c:${w.hex}" aria-hidden="true"></span>
          <span class="swatch-label">${w.name}</span>
        </button>`).join('')}
      </div>
    </div>
  </div>`;

  const group = el.querySelector('.swatches');
  const buttons = [...group.querySelectorAll('.swatch')];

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
    el.dataset.way = way.id;
  };

  const choose = (id, focus = false) => {
    set('colorway', id);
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

  subscribe((k, v) => { if (k === 'colorway') render(v); });
  render(current());
}
