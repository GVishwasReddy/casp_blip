import './explode.css';
import { secHead } from '../lib/ui.js';

// Buyer-facing facts only: no internals (chip, sensor, cell capacity, parts). See RULES.md.
const SPECS = [
  ['Screen', '1.69″', 'round, color'],
  ['Battery', '~1 week', 'estimated, per charge'],
  ['Phone link', 'Bluetooth', 'low energy'],
  ['Charging', 'USB-C', ''],
  ['Size', '48 mm', 'across, estimated'],
  ['Weight', '30 g', 'estimated'],
];

export default function mount(el) {
  el.setAttribute('aria-labelledby', 'explode-title');
  el.innerHTML = `
    <div class="explode-wrap">
      <div class="explode-copy">
        ${secHead('04', 'Specifications')}
        <h2 id="explode-title" data-rv="up">Small enough to forget. Bright enough to read.</h2>
        <dl class="explode-specs" data-rv="up">${SPECS.map(([k, v, note]) => `<div><dt>${k}</dt><dd><b>${v}</b>${note ? `<span>${note}</span>` : ''}</dd></div>`).join('')}</dl>
        <p class="explode-note">Final specifications may change before shipping.</p>
      </div>
    </div>`;
}
